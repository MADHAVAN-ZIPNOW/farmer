import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuthRouter } from './auth.js';
import { sendError } from './errors.js';
import { requireCamelCaseBody } from './camel-case.js';
import { ValidationError, estimateHarvest, irrigationAdvice } from './crops.js';
import { createFamilyHistoryStore, parseListQuery as parseHistoryQuery, parseNewEntry } from './family-history.js';
import { AuthError, requireUser } from './auth.js';
import { ForbiddenError, NotFoundError, checkId, createFarmRecordStore, parseListQuery as parseRecordQuery, parseRecord } from './farm-records.js';
import { communityLearning, parseLearningQuery } from './community-learning.js';
import { aggregateRecords, parseAggregateQuery } from './research-aggregates.js';
import { parsePlanQuery, weatherPlan } from './weather-plans.js';
import { createKnowledgePostStore, parseListQuery, parseNewPost } from './knowledge-posts.js';

/** Builds the Express application. Kept separate from listen() so tests can call it directly. No listening, no config access. */
export function createApp({
  knowledgePosts = createKnowledgePostStore(),
  familyHistory = createFamilyHistoryStore(),
  farmRecords = createFarmRecordStore(),
  jwtAccessSecret,
  auth,
} = {}) {
  const app = express();
  const signedIn = requireUser(jwtAccessSecret ?? auth?.jwt?.accessSecret);
  app.disable('x-powered-by');
  app.use(express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public')));   // the web version of the mobile app
  app.use(express.json({ limit: '10kb' }));
  app.use('/api/v1', requireCamelCaseBody);
  if (auth) app.use('/api/v1/auth', createAuthRouter(auth));

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.post('/api/irrigation/advice', (req, res, next) => {
    try {
      res.json(irrigationAdvice(req.body ?? {}));
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/harvest/estimate', (req, res, next) => {
    try {
      const { crop, plantingDate } = req.body ?? {};
      res.json(estimateHarvest(crop, plantingDate));
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/v1/knowledge-posts', (req, res, next) => {
    try {
      res.status(201).json(knowledgePosts.add(parseNewPost(req.body)));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/knowledge-posts', (req, res, next) => {
    try {
      res.json(knowledgePosts.list(parseListQuery(req.query)));
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/v1/family-history', (req, res, next) => {
    try {
      res.status(201).json(familyHistory.add(parseNewEntry(req.body)));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/family-history', (req, res, next) => {
    try {
      res.json(familyHistory.list(parseHistoryQuery(req.query)));
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/v1/farm-records', signedIn, (req, res, next) => {
    try {
      res.status(201).json(farmRecords.add(parseRecord(req.body), req.userId));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/farm-records', signedIn, (req, res, next) => {
    try {
      res.json(farmRecords.list(parseRecordQuery(req.query), req.userId));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/farm-records/:id', signedIn, (req, res, next) => {
    try {
      res.json(farmRecords.get(checkId(req.params.id), req.userId));
    } catch (e) {
      next(e);
    }
  });

  app.put('/api/v1/farm-records/:id', signedIn, (req, res, next) => {
    try {
      res.json(farmRecords.replace(checkId(req.params.id), parseRecord(req.body), req.userId));
    } catch (e) {
      next(e);
    }
  });

  app.delete('/api/v1/farm-records/:id', signedIn, (req, res, next) => {
    try {
      farmRecords.remove(checkId(req.params.id), req.userId);
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/research/aggregates', (req, res, next) => {
    try {
      res.json(aggregateRecords(farmRecords.all(), parseAggregateQuery(req.query)));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/community/learning', (req, res, next) => {
    try {
      res.json(communityLearning(farmRecords.all(), parseLearningQuery(req.query)));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/v1/weather-plans', (req, res, next) => {
    try {
      res.json(weatherPlan(farmRecords.all(), parsePlanQuery(req.query)));
    } catch (e) {
      next(e);
    }
  });

  app.use((_req, res) => sendError(res, 404, 'not_found', 'Not found'));

  // Express recognises error handlers by their four arguments.
  app.use((err, _req, res, _next) => {
    if (err instanceof ValidationError) return sendError(res, 400, 'validation_error', err.message);
    if (err instanceof AuthError) return sendError(res.set('WWW-Authenticate', 'Bearer'), 401, 'unauthorized', err.message);
    if (err instanceof ForbiddenError) return sendError(res, 403, 'forbidden', err.message);
    if (err instanceof NotFoundError) return sendError(res, 404, 'not_found', err.message);
    if (err.type === 'entity.parse.failed') return sendError(res, 400, 'invalid_json', 'Request body must be valid JSON');
    if (err.type === 'entity.too.large') return sendError(res, 413, 'payload_too_large', 'Request body too large');
    return sendError(res, 500, 'internal_error', 'Internal server error');
  });

  return app;
}
