import api, { route } from '@forge/api';
import { parseRequirements, simplifyIssue, buildMatrix, jqlForIds, chunk, findIds, checkQuality, DEFAULT_PREFIX } from './core.js';

const ISSUE_FIELDS = ['summary', 'status', 'issuetype', 'labels', 'description'];

async function asJson(res, what) {
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${what} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  return res.json();
}

export async function getPage(pageId) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, { headers: { Accept: 'application/json' } });
  const j = await asJson(res, 'Reading the Confluence page');
  return {
    id: j.id,
    title: j.title,
    storage: j.body?.storage?.value || '',
    webui: j._links?.webui || '',
    url: j._links?.base && j._links?.webui ? j._links.base + j._links.webui : '',
  };
}

async function searchJql(jql, maxPages = 5) {
  const out = [];
  let nextPageToken;
  for (let p = 0; p < maxPages; p++) {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jql, fields: ISSUE_FIELDS, maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) }),
    });
    const j = await asJson(res, 'Searching Jira');
    out.push(...(j.issues || []));
    if (!j.nextPageToken || j.isLast) break;
    nextPageToken = j.nextPageToken;
  }
  return out;
}

export async function findIssuesFor(ids, projectKey, prefix = DEFAULT_PREFIX) {
  const seen = new Map();
  for (const part of chunk(ids, 40)) {
    for (const raw of await searchJql(jqlForIds(part, projectKey))) seen.set(raw.key, raw);
  }
  // Issues in the project that mention any ID with this prefix (finds stale references)
  if (projectKey) {
    const key = String(projectKey).replace(/"/g, '');
    try {
      for (const raw of await searchJql(`project = "${key}" AND text ~ "${prefix}*"`, 2)) seen.set(raw.key, raw);
    } catch (e) {
      console.warn('prefix search skipped', e.message);
    }
  }
  return [...seen.values()].map((r) => simplifyIssue(r, prefix));
}

export async function traceReport({ pageId, projectKey, prefix }) {
  const pfx = (prefix || DEFAULT_PREFIX).trim() || DEFAULT_PREFIX;
  const page = await getPage(pageId);
  const reqs = parseRequirements(page.storage, pfx);
  const issues = reqs.length ? await findIssuesFor(reqs.map((r) => r.id), projectKey, pfx) : [];
  const matrix = buildMatrix(reqs, issues, pfx);
  return { page: { id: page.id, title: page.title, webui: page.webui, url: page.url }, projectKey: projectKey || null, ...matrix };
}

function adfParagraphs(lines) {
  return { type: 'doc', version: 1, content: lines.map((t) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] })) };
}

export async function createVerificationIssues({ projectKey, requirements, issueType = 'Task', pageTitle }) {
  if (!projectKey) throw new Error('A Jira project key is needed to create issues.');
  const created = [];
  const failed = [];
  for (const r of requirements.slice(0, 20)) {
    const summary = `Verify ${r.id}: ${r.text || ''}`.slice(0, 250);
    const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          project: { key: String(projectKey).trim() },
          summary,
          issuetype: { name: issueType || 'Task' },
          labels: ['verification', r.id],
          description: adfParagraphs([
            `Verification task for ${r.id}${pageTitle ? ` (from "${pageTitle}")` : ''}.`,
            `Requirement: ${r.text || '(no text)'}`,
            'Define the method (test, analysis, inspection or demonstration), the pass criteria, and attach the evidence before closing.',
          ]),
        },
      }),
    });
    if (res.ok) created.push({ id: r.id, key: (await res.json()).key });
    else failed.push({ id: r.id, error: `${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}` });
  }
  return { created, failed };
}

export async function getIssue(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS.join(',')}`, { headers: { Accept: 'application/json' } });
  return asJson(res, 'Reading the Jira issue');
}

// Find the requirement text for IDs mentioned in a Jira issue, by searching Confluence
export async function requirementsForIssue(issueKey, prefix = DEFAULT_PREFIX) {
  const raw = await getIssue(issueKey);
  const issue = simplifyIssue(raw, prefix);
  const pageCache = new Map();
  const found = [];
  for (const id of issue.reqIds.slice(0, 15)) {
    const cql = `type = page AND text ~ "\\"${id}\\""`;
    const res = await api.asUser().requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=5`, { headers: { Accept: 'application/json' } });
    const j = res.ok ? await res.json() : { results: [] };
    let hit = null;
    for (const r of j.results || []) {
      const pid = r.id || r.content?.id;
      if (!pid) continue;
      if (!pageCache.has(pid)) {
        try {
          const page = await getPage(pid);
          pageCache.set(pid, { page, reqs: parseRequirements(page.storage, prefix) });
        } catch (e) {
          pageCache.set(pid, null);
        }
      }
      const entry = pageCache.get(pid);
      const req = entry?.reqs.find((x) => x.id === id);
      if (req) {
        hit = { id, text: req.text, quality: checkQuality(req.text), page: { id: pid, title: entry.page.title, webui: entry.page.webui, url: entry.page.url } };
        break;
      }
    }
    found.push(hit || { id, text: null, quality: [], page: null });
  }
  return { issue: { key: issue.key, summary: issue.summary, status: issue.status, isVerification: issue.isVerification }, requirements: found };
}

export { findIds };
