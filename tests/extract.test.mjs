const VALID_ENV = {"INPUT_URLS": "https://example.com"};
const EMPTY_ENV = {"INPUT_URLS": "", "INPUT_URL": ""};
const MISSING_RE = /urls or url/;
const BAD_ENV = {"INPUT_URLS": "file:///etc/passwd"};
const EXPECT_MARKDOWN = '';
const MOCK_SOURCE = "const rows = [{ name: 'ok', charged: true }, { name: 'bad', error: 'failed', charged: false }];\nglobalThis.fetch = async (url, options = {}) => {\n  const u = String(url);\n  if (!u.startsWith('https://api.apify.com/')) throw new Error('unexpected host ' + u);\n  if (options.headers.Authorization !== 'Bearer dummy') return new Response('{}', { status: 401 });\n  if (u.includes('/acts/xsi~x402-payment-requirements-verifier/runs?')) {\n    if (!u.includes('maxTotalChargeUsd=0.5')) return new Response(JSON.stringify({ error: { message: 'missing charge cap' } }), { status: 400 });\n    const body = JSON.parse(options.body);\n    if (!Array.isArray(body.urls) || body.urls[0] !== 'https://example.com' || body.method !== 'GET') return new Response('{}', { status: 400 });\n    return Response.json({ data: { id: 'run123', status: 'RUNNING', defaultDatasetId: 'ds123' } });\n  }\n  if (u.includes('/actor-runs/')) return Response.json({ data: { id: 'run123', status: 'SUCCEEDED', defaultDatasetId: 'ds123' } });\n  if (u.includes('/datasets/')) return Response.json(rows);\n  return new Response('{}', { status: 404 });\n};";
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'extract.mjs');

function run(env, preload) {
  return new Promise((resolve) => {
    const args = preload ? ['--import', preload, script] : [script];
    const child = spawn(process.execPath, args, { env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
  });
}

test('missing token fails before any network call', async () => {
  const r = await run({ APIFY_TOKEN: '', ...VALID_ENV });
  assert.equal(r.code, 1);
  assert.match(r.out, /apify-token is required/);
});

test('missing required input fails', async () => {
  const r = await run({ APIFY_TOKEN: 'dummy', ...EMPTY_ENV });
  assert.equal(r.code, 1);
  assert.match(r.out, MISSING_RE);
});

test('non-http url fails', async () => {
  if (!BAD_ENV) return;
  const r = await run({ APIFY_TOKEN: 'dummy', ...BAD_ENV });
  assert.equal(r.code, 1);
  assert.match(r.out, /HTTP|unsupported|domain/);
});

test('charge cap below 0.01 fails', async () => {
  const r = await run({ APIFY_TOKEN: 'dummy', ...VALID_ENV, INPUT_MAX_CHARGE_USD: '0' });
  assert.equal(r.code, 1);
  assert.match(r.out, /max-charge-usd/);
});

test('mocked successful run writes results and caps the charge', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'action-'));
  const preload = path.join(dir, 'mock.mjs');
  await writeFile(preload, MOCK_SOURCE);
  const outFile = path.join(dir, 'gh_output');
  const r = await run({
    APIFY_TOKEN: 'dummy',
    ...VALID_ENV,
    INPUT_OUTPUT_DIR: 'out',
    GITHUB_WORKSPACE: dir,
    GITHUB_OUTPUT: outFile,
    INPUT_MAX_CHARGE_USD: '0.5',
  }, preload);
  assert.equal(r.code, 0, r.out);
  const files = await readdir(path.join(dir, 'out'));
  assert.ok(files.includes('results.json'), files.join(','));
  const results = JSON.parse(await readFile(path.join(dir, 'out', 'results.json'), 'utf8'));
  assert.equal(results.length, 2);
  const outputs = await readFile(outFile, 'utf8');
  assert.match(outputs, /row-count=2/);
  assert.match(outputs, /error-count=1/);
  assert.doesNotMatch(r.out, /dummy/);
  if (EXPECT_MARKDOWN) {
    assert.ok(files.includes(EXPECT_MARKDOWN), files.join(','));
    assert.match(await readFile(path.join(dir, 'out', EXPECT_MARKDOWN), 'utf8'), /# /);
  }
});
