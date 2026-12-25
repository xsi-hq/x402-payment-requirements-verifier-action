import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const token = process.env.APIFY_TOKEN ?? '';

function safe(value) {
  return String(value ?? '').replaceAll(token || '\0', '[REDACTED]').replace(/[\r\n]+/g, ' ');
}

function fail(message) {
  console.log('::error::' + safe(message));
  process.exit(1);
}

function parseNumber(value, name, min, max, integer = false) {
  const number = Number(value);
  if (!String(value).trim() || !Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
    fail(name + ' must be ' + (integer ? 'an integer' : 'a number') + ' from ' + min + ' to ' + max);
  }
  return number;
}

function lines(value) {
  return String(value || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

function parseBool(value, name, fallback) {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === '') return fallback;
  if (v === 'true') return true;
  if (v === 'false') return false;
  fail(name + ' must be true or false');
}

function checkEntry(line, label) {
  if (/\s/.test(line)) fail('not a valid ' + label + ': ' + line);
  if (line.includes('://')) {
    let url;
    try { url = new URL(line); } catch { fail('not a valid URL: ' + line); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      fail('links must be public HTTP(S) URLs without credentials: ' + line);
    }
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(line) && !line.includes(':')) {
    fail('not a valid ' + label + ': ' + line);
  }
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    signal: AbortSignal.timeout(60000),
  });
  const text = await response.text();
  if (!response.ok) {
    let detail = '';
    try { detail = JSON.parse(text)?.error?.message || ''; } catch {}
    fail('Apify API returned HTTP ' + response.status + (detail ? ': ' + detail : ''));
  }
  try { return JSON.parse(text); } catch { fail('Apify API returned invalid JSON'); }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TERMINAL = ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'];

async function datasetItems(datasetId) {
  const rows = [];
  const limit = 1000;
  let offset = 0;
  for (;;) {
    const page = await api('https://api.apify.com/v2/datasets/' + datasetId + '/items?format=json&clean=true&limit=' + limit + '&offset=' + offset);
    if (!Array.isArray(page)) fail('Apify dataset response was not an array');
    rows.push(...page);
    if (page.length < limit) break;
    offset += page.length;
    if (offset > 2000000) fail('dataset is larger than the Action will download');
  }
  return rows;
}

async function runActor(actor, input, maxCharge, timeoutSecs) {
  const base = 'https://api.apify.com/v2';
  const started = await api(base + '/acts/' + actor + '/runs?maxTotalChargeUsd=' + encodeURIComponent(maxCharge) + '&timeout=' + timeoutSecs, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  let run = started?.data;
  if (!run?.id) fail('Apify did not return a run ID');
  console.log('Actor run started: https://console.apify.com/actors/runs/' + run.id);
  const deadline = Date.now() + (timeoutSecs + 120) * 1000;
  while (!TERMINAL.includes(run.status)) {
    if (Date.now() > deadline) fail('Actor run did not finish within ' + (timeoutSecs + 120) + ' seconds');
    await sleep(5000);
    run = (await api(base + '/actor-runs/' + run.id))?.data;
    if (!run || typeof run.status !== 'string') fail('Apify returned an invalid run status');
  }
  if (run.status !== 'SUCCEEDED') fail('Actor run ended with status ' + run.status);
  if (!run.defaultDatasetId) fail('Apify run did not return a dataset ID');
  return datasetItems(run.defaultDatasetId);
}

function cell(value) {
  return safe(value ?? '').replaceAll('|', '&#124;') || '-';
}

const ACTOR = "xsi~x402-payment-requirements-verifier";
const DEFAULT_DIR = "x402-requirements";
const SUMMARY_TITLE = "x402 Payment Requirements Verifier";
const STORE = "https://apify.com/xsi/x402-payment-requirements-verifier";
const WRITE_MARKDOWN = false;
const MARKDOWN_NAME = "";

function checkList(items, label) {
  for (const line of items) checkEntry(line, label);
}

function buildInput() {
  const urls = lines(process.env.INPUT_URLS);
  const url = (process.env.INPUT_URL || '').trim();
  if (!urls.length && !url) fail('urls or url must contain at least one entry');
  checkList(urls, 'urls');
  if (url) checkEntry(url, 'url');
  const method = (process.env.INPUT_METHOD || 'GET').trim().toUpperCase();
  if (!/^[A-Z]+$/.test(method)) fail('method must be an HTTP method');
  const input = { method };
  if (urls.length) input.urls = urls;
  if (url) input.url = url;
  return input;
}


async function main() {
  if (!token.trim()) fail('apify-token is required');
  const input = buildInput();
  const maxCharge = parseNumber(process.env.INPUT_MAX_CHARGE_USD || '1', 'max-charge-usd', 0.01, 1000);
  const timeoutSecs = parseNumber(process.env.INPUT_TIMEOUT_SECONDS || '600', 'timeout-seconds', 30, 3600, true);
  const outDir = path.resolve(process.env.GITHUB_WORKSPACE || process.cwd(), (process.env.INPUT_OUTPUT_DIR || DEFAULT_DIR).trim() || DEFAULT_DIR);
  const rows = await runActor(ACTOR, input, maxCharge, timeoutSecs);
  await mkdir(outDir, { recursive: true });
  const resultsPath = path.join(outDir, 'results.json');
  await writeFile(resultsPath, JSON.stringify(rows, null, 2) + '\n');
  const errors = rows.filter((row) => row && (row.error || row.errorType)).length;
  const cards = rows.map((row) => (row && typeof row.markdown === 'string' ? row.markdown.trim() : '')).filter(Boolean);
  let markdownPath = '';
  if (WRITE_MARKDOWN) {
    markdownPath = path.join(outDir, MARKDOWN_NAME);
    await writeFile(markdownPath, cards.length ? cards.join('\n\n') + '\n' : '');
  }
  const summary = [
    '## ' + SUMMARY_TITLE,
    '',
    'Wrote ' + rows.length + ' dataset row(s), ' + errors + ' with an error, with [' + ACTOR.replace('~', '/') + '](' + STORE + ') on Apify.',
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
  if (process.env.GITHUB_OUTPUT) {
    const out = [
      'row-count=' + rows.length,
      'error-count=' + errors,
      'results-json=' + resultsPath,
      'output-dir=' + outDir,
    ];
    if (WRITE_MARKDOWN) out.push('markdown-file=' + markdownPath);
    await appendFile(process.env.GITHUB_OUTPUT, out.join('\n') + '\n');
  }
}

main().catch((error) => fail(error?.message || String(error)));
