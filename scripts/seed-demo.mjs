#!/usr/bin/env node
// Creates the demo data on an Atlassian site: Jira project SAT with 7 issues,
// and a Confluence page with the ORBIT-1 requirements.
// Usage: node scripts/seed-demo.mjs <your-site>.atlassian.net
// Auth: FORGE_EMAIL and FORGE_API_TOKEN from the environment (never printed).
import { readFileSync } from 'node:fs';

const site = (process.argv[2] || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const { FORGE_EMAIL, FORGE_API_TOKEN } = process.env;
if (!site || !FORGE_EMAIL || !FORGE_API_TOKEN) {
  console.error('Usage: node scripts/seed-demo.mjs <site>.atlassian.net  (needs FORGE_EMAIL / FORGE_API_TOKEN)');
  process.exit(1);
}
const base = `https://${site}`;
const auth = 'Basic ' + Buffer.from(`${FORGE_EMAIL}:${FORGE_API_TOKEN}`).toString('base64');

async function api(method, path, body, { ok404 = false } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (ok404 && res.status === 404) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

const KEY = 'SAT';
const adf = (t) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });

function parseCsv(src) {
  const lines = src.trim().split(/\r?\n/).slice(1);
  return lines.map((l) => {
    const [summary, type, labels, description] = l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    return { summary, type, labels: labels ? labels.split(/\s+/).filter(Boolean) : [], description };
  });
}

async function ensureProject(me) {
  const existing = await api('GET', `/rest/api/3/project/${KEY}`, null, { ok404: true });
  if (existing) { console.log(`Jira project ${KEY} already exists`); return existing; }
  const templates = [
    ['software', 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic'],
    ['software', 'com.pyxis.greenhopper.jira:gh-simplified-scrum-classic'],
    ['business', 'com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking'],
  ];
  let lastErr;
  for (const [projectTypeKey, projectTemplateKey] of templates) {
    try {
      await api('POST', '/rest/api/3/project', {
        key: KEY, name: 'ORBIT-1 Satellite', projectTypeKey, projectTemplateKey,
        leadAccountId: me.accountId, assigneeType: 'UNASSIGNED',
      });
      console.log(`Created Jira project ${KEY} (${projectTemplateKey})`);
      return await api('GET', `/rest/api/3/project/${KEY}`);
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

async function moveTo(key, category) {
  const { transitions } = await api('GET', `/rest/api/3/issue/${key}/transitions`);
  const t = transitions.find((x) => x.to?.statusCategory?.key === category);
  if (!t) { console.log(`  (no transition to ${category} for ${key})`); return; }
  await api('POST', `/rest/api/3/issue/${key}/transitions`, { transition: { id: t.id } });
  console.log(`  ${key} -> ${t.to.name}`);
}

async function seedJira() {
  const me = await api('GET', '/rest/api/3/myself');
  const project = await ensureProject(me);
  const search = await api('POST', '/rest/api/3/search/jql', { jql: `project = ${KEY}`, maxResults: 1, fields: ['summary'] });
  if ((search.issues || []).length) { console.log('Issues already exist, skipping issue creation'); return; }
  const types = (project.issueTypes || []).filter((t) => !t.subtask).map((t) => t.name);
  const pick = (want) => types.find((n) => n.toLowerCase() === want.toLowerCase()) || types.find((n) => /task/i.test(n)) || types[0];
  const rows = parseCsv(readFileSync(new URL('../demo/jira-issues.csv', import.meta.url), 'utf8'));
  const target = { 0: 'done', 1: 'done', 2: 'indeterminate', 4: 'done' };
  for (const [i, r] of rows.entries()) {
    const created = await api('POST', '/rest/api/3/issue', {
      fields: { project: { key: KEY }, summary: r.summary, issuetype: { name: pick(r.type) }, labels: r.labels, description: adf(r.description) },
    });
    console.log(`Created ${created.key}: ${r.summary}`);
    if (target[i]) await moveTo(created.key, target[i]);
  }
}

async function seedConfluence() {
  const html = readFileSync(new URL('../demo/demo-requirements.html', import.meta.url), 'utf8');
  const body = html.slice(html.indexOf('<hr>') + 4, html.indexOf('</body>')).trim();
  const spaces = await api('GET', '/wiki/api/v2/spaces?limit=25&type=global');
  let space = (spaces.results || []).find((s) => s.key === 'ORBIT') || (spaces.results || [])[0];
  if (!space) {
    space = await api('POST', '/wiki/api/v2/spaces', { name: 'ORBIT-1', key: 'ORBIT' })
      .catch(() => api('POST', '/wiki/rest/api/space', { key: 'ORBIT', name: 'ORBIT-1' }));
    console.log(`Created Confluence space ${space.key}`);
  }
  const title = 'ORBIT-1 CubeSat system requirements';
  const found = await api('GET', `/wiki/api/v2/pages?space-id=${space.id}&title=${encodeURIComponent(title)}`);
  if ((found.results || []).length) {
    const p = found.results[0];
    console.log(`Page already exists: ${base}/wiki${p._links?.webui || ''}`);
    return;
  }
  const page = await api('POST', '/wiki/api/v2/pages', {
    spaceId: space.id, status: 'current', title, body: { representation: 'storage', value: body },
  });
  console.log(`Created page: ${base}/wiki${page._links?.webui || ''}`);
}

await seedJira();
await seedConfluence();
console.log('Demo data ready. Now open the page, type /TraceLoop at the top, and set Jira project key to SAT.');
