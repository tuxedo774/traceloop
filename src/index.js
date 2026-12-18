import Resolver from '@forge/resolver';
import { traceReport, createVerificationIssues, requirementsForIssue, getPage } from './data.js';
import { matrixToText, parseRequirements, findIds, DEFAULT_PREFIX } from './core.js';

// ---------- UI resolvers (Confluence macro + Jira issue panel) ----------
const resolver = new Resolver();

resolver.define('getMatrix', async ({ payload, context }) => {
  const pageId = context.extension?.content?.id || payload.pageId;
  if (!pageId) return { error: 'This macro needs to be on a saved Confluence page.' };
  try {
    return await traceReport({ pageId, projectKey: payload.projectKey, prefix: payload.prefix });
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('createVerification', async ({ payload, context }) => {
  const pageId = context.extension?.content?.id;
  try {
    const page = await getPage(pageId);
    const prefix = payload.prefix || DEFAULT_PREFIX;
    const wanted = new Set(payload.ids || []);
    const reqs = parseRequirements(page.storage, prefix).filter((r) => wanted.has(r.id));
    return await createVerificationIssues({ projectKey: payload.projectKey, requirements: reqs, issueType: payload.issueType, pageTitle: page.title });
  } catch (e) {
    return { error: e.message };
  }
});

resolver.define('getIssueRequirements', async ({ payload, context }) => {
  const issueKey = context.extension?.issue?.key || payload.issueKey;
  try {
    return await requirementsForIssue(issueKey, payload.prefix || DEFAULT_PREFIX);
  } catch (e) {
    return { error: e.message };
  }
});

export const handler = resolver.getDefinitions();

// ---------- Rovo agent actions ----------
function pick(v) {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function pageIdFrom(payload) {
  const explicit = pick(payload.pageId);
  if (explicit) {
    // accept a full page URL too
    const m = /pages\/(\d+)/.exec(explicit);
    return m ? m[1] : explicit.replace(/\D/g, '') || undefined;
  }
  return payload.context?.confluence?.contentId;
}

export async function getTraceReportAction(payload) {
  const pageId = pageIdFrom(payload);
  if (!pageId) return 'No requirements page was given. Ask the user to open the requirements page in Confluence, or to share its URL or page ID.';
  try {
    const m = await traceReport({ pageId, projectKey: pick(payload.projectKey), prefix: pick(payload.prefix) });
    if (!m.total) return `The page "${m.page.title}" has no requirement IDs with prefix ${m.prefix}- (for example ${m.prefix}-001 at the start of a table row or paragraph).`;
    return `Requirements page: "${m.page.title}" (id ${m.page.id}${m.page.url ? `, ${m.page.url}` : ''})${m.projectKey ? `, Jira project ${m.projectKey}` : ', all Jira projects'}.\n` + matrixToText(m, { onlyGaps: payload.onlyGaps === true || payload.onlyGaps === 'true' });
  } catch (e) {
    return `Could not build the trace report: ${e.message}`;
  }
}

export async function createVerificationAction(payload) {
  const pageId = pageIdFrom(payload);
  const projectKey = pick(payload.projectKey);
  const ids = findIds(String(payload.requirementIds || '').toUpperCase(), pick(payload.prefix));
  if (!projectKey) return 'A Jira project key is required. Ask the user which project the verification tasks should go to.';
  if (!pageId) return 'The requirements page is unknown. Ask the user for the page URL or ID.';
  if (!ids.length) return 'No valid requirement IDs were given.';
  try {
    const page = await getPage(pageId);
    const reqs = parseRequirements(page.storage, pick(payload.prefix)).filter((r) => ids.includes(r.id));
    const missing = ids.filter((id) => !reqs.some((r) => r.id === id));
    const res = await createVerificationIssues({ projectKey, requirements: reqs, issueType: pick(payload.issueType), pageTitle: page.title });
    const lines = [];
    if (res.created.length) lines.push(`Created: ${res.created.map((c) => `${c.key} for ${c.id}`).join(', ')}.`);
    if (res.failed.length) lines.push(`Failed: ${res.failed.map((f) => `${f.id} (${f.error})`).join('; ')}.`);
    if (missing.length) lines.push(`Not found on the page: ${missing.join(', ')}.`);
    return lines.join('\n') || 'Nothing was created.';
  } catch (e) {
    return `Could not create issues: ${e.message}`;
  }
}

export async function getIssueRequirementsAction(payload) {
  const issueKey = pick(payload.issueKey)?.toUpperCase() || payload.context?.jira?.issueKey;
  if (!issueKey) return 'No Jira issue was given. Ask the user for the issue key.';
  try {
    const r = await requirementsForIssue(issueKey, pick(payload.prefix) || DEFAULT_PREFIX);
    if (!r.requirements.length) return `${issueKey} ("${r.issue.summary}") does not mention any requirement ID, so it is not traced to a requirement.`;
    return [`${issueKey} ("${r.issue.summary}", ${r.issue.status}${r.issue.isVerification ? ', verification task' : ''}) traces to:`]
      .concat(r.requirements.map((q) => (q.text ? `- ${q.id}: "${q.text}" (page "${q.page.title}"${q.page.url ? `, ${q.page.url}` : ''})${q.quality.length ? ` | wording: ${q.quality.map((x) => x.message).join(' ')}` : ''}` : `- ${q.id}: not found on any Confluence page (stale or mistyped ID?)`)))
      .join('\n');
  } catch (e) {
    return `Could not read the issue: ${e.message}`;
  }
}
