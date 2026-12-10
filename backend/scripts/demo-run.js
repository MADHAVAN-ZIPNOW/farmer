// Runs docs/demo-script.md end to end against a running API (after `npm run seed:demo`) and stops at the first step that fails.
import { DEMO_FARMERS, DEMO_LOGIN_PHRASE } from '../src/demo-data.js';

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/+$/, '');
const [gurpreet, sunita] = DEMO_FARMERS;

async function call(method, path, body, token) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

function expect(step, condition, detail) {
  if (!condition) throw new Error(`Step ${step} failed: ${detail}`);
  console.log(`ok   step ${step}: ${detail}`);
}

const login = (email, password = DEMO_LOGIN_PHRASE) => call('POST', '/api/v1/auth/login', { email, password });
const names = (data) => data.items.map((record) => record.crop);
const mentions = (data, word) => JSON.stringify(data).toLowerCase().includes(word);

async function main() {
  const health = await call('GET', '/health').catch(() => ({ status: 0 }));
  if (health.status !== 200) throw new Error(`No FarmerApp API answering at ${base}; start it and run "npm run seed:demo" first`);

  const wrong = await login(gurpreet.email, 'not-the-phrase');
  expect(1, wrong.status === 401 && wrong.data.error?.message === 'Invalid email or password', 'a wrong phrase is rejected');
  const session = await login(gurpreet.email);
  expect(1, session.status === 200 && Boolean(session.data.accessToken), 'Gurpreet signs in');
  const token = session.data.accessToken;

  const list = await call('GET', '/api/v1/farm-records', undefined, token);
  expect(2, list.status === 200 && ['wheat', 'rice'].every((c) => names(list.data).includes(c)), 'wheat and rice records are listed');
  const wheat = list.data.items.find((record) => record.crop === 'wheat');
  const edited = await call('PUT', `/api/v1/farm-records/${wheat.id}`, { ...wheat, notes: 'Notes changed during the demo.' }, token);
  expect(2, edited.status === 200 && edited.data.notes === 'Notes changed during the demo.', 'a record is edited and saved');

  const maize = { crop: 'maize', productionQuantity: 20, productionUnit: 'quintal', landSize: 2, landUnit: 'acre', income: 40000, problems: ['drought'] };
  const invalid = await call('POST', '/api/v1/farm-records', { ...maize, landSize: 0 }, token);
  expect(3, invalid.status === 400, 'a land size of 0 is rejected');
  const added = await call('POST', '/api/v1/farm-records', maize, token);
  expect(3, added.status === 201, 'the corrected maize record is added');
  // Removed again so the demo can be run repeatedly.
  const removed = await call('DELETE', `/api/v1/farm-records/${added.data.id}`, undefined, token);
  expect(3, removed.status === 204, 'the maize record is removed to keep the seed data unchanged');

  const other = await login(sunita.email);
  const otherList = await call('GET', '/api/v1/farm-records', undefined, other.data.accessToken);
  expect(4, otherList.status === 200 && names(otherList.data).sort().join() === 'soybean,tomato', 'Sunita sees only her own records');
  const hidden = await call('GET', `/api/v1/farm-records/${wheat.id}`, undefined, other.data.accessToken);
  expect(4, hidden.status === 404, "Gurpreet's record is not found for Sunita");

  const learning = await call('GET', '/api/v1/community/learning?region=punjab&problem=drought');
  expect(5, learning.status === 200 && mentions(learning.data, 'rice'), 'community learning returns the rice record');
  const research = await call('GET', '/api/v1/research/aggregates?top=3');
  expect(6, research.status === 200 && mentions(research.data, 'urea'), 'research aggregates list common fertilizers');
  const plan = await call('GET', '/api/v1/weather-plans?region=maharashtra&date=2026-07-15');
  expect(7, plan.status === 200 && mentions(plan.data, 'kharif'), 'the kharif season plan is returned');
  const posts = await call('GET', '/api/v1/knowledge-posts?problem=leaf%20curl');
  expect(8, posts.status === 200 && mentions(posts.data, 'neem'), 'the neem oil post is returned');
  const history = await call('GET', '/api/v1/family-history?crop=rice');
  expect(9, history.status === 200 && mentions(history.data, '1985'), 'the 1985 rice lesson is returned');

  const { refreshToken } = session.data;
  const loggedOut = await call('POST', '/api/v1/auth/logout', { refreshToken });
  expect(10, loggedOut.status === 204, 'logout revokes the refresh token');
  const reused = await call('POST', '/api/v1/auth/refresh', { refreshToken });
  expect(10, reused.status === 401, 'reusing the revoked refresh token returns 401');
  // New farmer walkthrough: sign up, add and view a record, share a method, read the feed, add a history entry, view the plan.
  const email = `new.farmer.${Date.now()}@farmerapp.test`;
  const signup = await call('POST', '/api/v1/auth/register', { email, password: DEMO_LOGIN_PHRASE });
  expect(11, signup.status === 201 && Boolean(signup.data.accessToken), 'a new farmer signs up');
  const again = await call('POST', '/api/v1/auth/register', { email, password: DEMO_LOGIN_PHRASE });
  expect(11, again.status === 409, 'signing up twice with the same email is rejected');
  const fresh = await login(email);
  expect(11, fresh.status === 200, 'the new farmer logs in');
  const mine = fresh.data.accessToken;
  const chickpea = await call('POST', '/api/v1/farm-records', { crop: 'chickpea', productionQuantity: 8, productionUnit: 'quintal', landSize: 1, landUnit: 'acre', income: 36000 }, mine);
  expect(12, chickpea.status === 201, 'the new farmer adds a chickpea record');
  const own = await call('GET', '/api/v1/farm-records', undefined, mine);
  expect(12, own.status === 200 && names(own.data).join() === 'chickpea', 'the new farmer sees only the chickpea record');
  const shared = await call('POST', '/api/v1/knowledge-posts', { title: 'Wood ash dusting for aphids on chickpea', problem: 'aphids', replaces: 'pesticide', crop: 'chickpea', description: 'Dust dry wood ash over the plants early in the morning while the dew is on the leaves.' });
  expect(13, shared.status === 201, 'a natural method is shared');
  const feed = await call('GET', '/api/v1/knowledge-posts?problem=aphids');
  expect(14, feed.status === 200 && mentions(feed.data, 'wood ash'), 'the shared method shows in the community feed');
  const entry = await call('POST', '/api/v1/family-history', { type: 'practice', title: 'Sowing chickpea after the first cool nights', crop: 'chickpea', year: 1990, description: 'My father waited for the first cool nights in October before sowing chickpea.', rememberedBy: 'New farmer' });
  expect(15, entry.status === 201, 'a family history entry is added');
  const entries = await call('GET', '/api/v1/family-history?crop=chickpea');
  expect(15, entries.status === 200 && mentions(entries.data, 'cool nights'), 'the family history entry is listed');
  const winter = await call('GET', '/api/v1/weather-plans?region=punjab&date=2026-12-01');
  expect(16, winter.status === 200, 'the weather plan for Punjab is shown');
  await call('DELETE', `/api/v1/farm-records/${chickpea.data.id}`, undefined, mine);
  console.log('Demo script finished with no errors.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
