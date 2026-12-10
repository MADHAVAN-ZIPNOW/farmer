import { DEMO_FARMERS, DEMO_HISTORY, DEMO_LOGIN_PHRASE, DEMO_POSTS } from '../src/demo-data.js';

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/+$/, '');

async function call(method, path, body, token) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function signIn(email) {
  const credentials = { email, password: DEMO_LOGIN_PHRASE };
  const created = await call('POST', '/api/v1/auth/register', credentials);
  if (created.status === 201) return { token: created.data.accessToken, isNew: true };
  if (created.status !== 409) throw new Error(`Register ${email} failed with status ${created.status}`);
  const login = await call('POST', '/api/v1/auth/login', credentials);
  if (login.status !== 200) throw new Error(`Login ${email} failed with status ${login.status}`);
  return { token: login.data.accessToken, isNew: false };
}

async function post(path, body, token) {
  const { status } = await call('POST', path, body, token);
  if (status !== 201) throw new Error(`POST ${path} failed with status ${status}`);
}

// Runs the work one item at a time, in order, without awaiting inside a loop.
const inOrder = (items, work) => items.reduce((chain, item) => chain.then(() => work(item)), Promise.resolve());

async function main() {
  const health = await call('GET', '/health').catch(() => ({ status: 0 }));
  if (health.status !== 200) throw new Error(`No FarmerApp API answering at ${base}; start it with "npm start" first`);
  let added = 0;
  await inOrder(DEMO_FARMERS, async (farmer) => {
    const { token, isNew } = await signIn(farmer.email);
    // Records are only added for a new account, so running the script twice does not duplicate them.
    if (!isNew) return;
    await inOrder(farmer.records, (record) => post('/api/v1/farm-records', { ...record, region: farmer.region }, token));
    added += farmer.records.length;
  });
  const existing = await call('GET', '/api/v1/knowledge-posts');
  if (existing.status === 200 && existing.data.total === 0) {
    await inOrder(DEMO_POSTS, (item) => post('/api/v1/knowledge-posts', item));
    await inOrder(DEMO_HISTORY, (item) => post('/api/v1/family-history', item));
  }
  console.log(`Demo data ready at ${base}: ${DEMO_FARMERS.length} accounts, ${added} new farm records.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
