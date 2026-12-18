// Pure logic: parsing, matching, coverage, requirement quality checks.
// No Forge imports here so it can be unit-tested with plain Node.

export const DEFAULT_PREFIX = 'REQ';

export function idRegex(prefix = DEFAULT_PREFIX) {
  const p = String(prefix || DEFAULT_PREFIX).trim().replace(/[^A-Za-z0-9_-]/g, '') || DEFAULT_PREFIX;
  // e.g. REQ-1, REQ-012, SYS-REQ-12 (only the REQ-xxx part is captured)
  return new RegExp(`\\b${p}-\\d{1,5}\\b`, 'g');
}

export function normalizeId(id) {
  const m = /^(.*-)(\d+)$/.exec(id);
  if (!m) return id.toUpperCase();
  return (m[1] + String(parseInt(m[2], 10)).padStart(3, '0')).toUpperCase();
}

export function findIds(text, prefix) {
  if (!text) return [];
  const out = new Set();
  for (const m of String(text).matchAll(idRegex(prefix))) out.add(normalizeId(m[0]));
  return [...out];
}

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&le;': '≤', '&ge;': '≥', '&plusmn;': '±', '&deg;': '°', '&micro;': 'µ' };

export function stripTags(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&[a-z]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Parse requirements from Confluence storage-format XHTML.
// Supports (1) table rows whose first cell holds an ID, (2) paragraphs / list items / headings starting with an ID.
export function parseRequirements(storage, prefix) {
  const reqs = new Map();
  const add = (id, text) => {
    const nid = normalizeId(id);
    const t = String(text || '').replace(/^[\s:.\-–—)]+/, '').trim();
    if (!reqs.has(nid) || (!reqs.get(nid).text && t)) reqs.set(nid, { id: nid, text: t });
  };
  const body = String(storage || '');
  const startRe = new RegExp(`^\\s*(${idRegex(prefix).source.replace(/^\\b|\\b$/g, '')})\\b`);

  // Tables
  for (const row of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => stripTags(c[1]));
    if (!cells.length) continue;
    const m = startRe.exec(cells[0]);
    if (m) {
      const rest = cells[0].slice(m[0].length).trim();
      add(m[1], rest || cells.slice(1).find((c) => c && !startRe.test(c)) || '');
    }
  }
  // Paragraph-like blocks (skip those inside tables, already handled)
  const noTables = body.replace(/<table[\s\S]*?<\/table>/gi, ' ');
  for (const blk of noTables.matchAll(/<(p|li|h[1-6])[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = stripTags(blk[2]);
    const m = startRe.exec(text);
    if (m) add(m[1], text.slice(m[0].length));
  }
  return [...reqs.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

// Atlassian Document Format -> plain text
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join(' ');
  let s = node.text || '';
  if (node.type === 'inlineCard' || node.type === 'blockCard') s += ' ' + (node.attrs?.url || '');
  if (node.content) s += ' ' + adfToText(node.content);
  return s.replace(/\s+/g, ' ').trim();
}

export function simplifyIssue(raw, prefix) {
  const f = raw.fields || {};
  const desc = typeof f.description === 'string' ? f.description : adfToText(f.description);
  const labels = f.labels || [];
  const typeName = f.issuetype?.name || '';
  const summary = f.summary || '';
  const isVerification =
    /test|verif|validat|qualif/i.test(typeName) ||
    labels.some((l) => /^(verification|test|validation)$/i.test(l)) ||
    /^\s*(verify|test|validate)\b/i.test(summary);
  return {
    key: raw.key,
    summary,
    type: typeName,
    status: f.status?.name || '',
    statusCategory: f.status?.statusCategory?.key || 'new', // new | indeterminate | done
    isVerification,
    reqIds: findIds([summary, desc, labels.join(' ')].join(' '), prefix),
  };
}

// Coverage levels, best to worst
export const LEVELS = ['verified', 'implemented', 'in-progress', 'missing'];

export function coverageFor(issues) {
  if (!issues.length) return 'missing';
  const doneV = issues.some((i) => i.isVerification && i.statusCategory === 'done');
  if (doneV) return 'verified';
  const doneAny = issues.some((i) => !i.isVerification && i.statusCategory === 'done');
  if (doneAny) return 'implemented';
  return 'in-progress';
}

// Requirement wording checks, loosely based on common requirements-writing guidance (e.g. INCOSE).
const VAGUE = ['fast', 'quick', 'quickly', 'slow', 'easy', 'easily', 'user-friendly', 'user friendly', 'adequate', 'appropriate', 'sufficient', 'reasonable', 'robust', 'reliable', 'reliably', 'efficient', 'flexible', 'minimal', 'maximize', 'minimize', 'optimal', 'approximately', 'about', 'as soon as possible', 'asap', 'etc', 'and/or', 'if possible', 'as appropriate', 'state of the art', 'high', 'low', 'large', 'small', 'several', 'some', 'many', 'few', 'normal', 'typical', 'best'];
const UNIT_RE = /\d\s*(%|°c?|ms|µs|us|ns|s|sec|secs|seconds?|min|minutes?|h|hrs?|hours?|days?|years?|hz|khz|mhz|ghz|nm|µm|um|mm|cm|m|km|g|kg|t|n|kn|nm|pa|kpa|mpa|gpa|w|kw|mw|wh|kwh|mah|ah|v|mv|kv|a|ma|j|kj|db|dbm|dbw|bar|mbar|psi|rpm|k|lbf|lb|ft|in|kbps|mbps|gbps|bps|kb|mb|gb|tb|px|fps|deg|degrees?|rad|mrad|µrad|arcsec|arcmin|lux|l|ml|ppm|m\/s|m\/s2|m\/s²|km\/h|km\/s|g0|grms|cycles?|times)\b/i;

export function checkQuality(text) {
  const t = String(text || '');
  const lower = ' ' + t.toLowerCase().replace(/[.,;:()]/g, ' ') + ' ';
  const issues = [];
  if (!t.trim()) return [{ code: 'empty', message: 'Requirement has no text.' }];
  if (!/\b(shall|must)\b/i.test(t)) issues.push({ code: 'no-shall', message: 'No "shall"/"must": unclear if this is binding.' });
  const vague = VAGUE.filter((w) => lower.includes(' ' + w + ' '));
  if (vague.length) issues.push({ code: 'vague', message: `Vague wording: ${vague.slice(0, 4).join(', ')}.` });
  if (/\b(tbd|tbc|tba|to be determined)\b/i.test(t)) issues.push({ code: 'tbd', message: 'Contains TBD/TBC.' });
  const hasNumber = /\d/.test(t);
  if (hasNumber && !UNIT_RE.test(t) && /\d+(\.\d+)?\s*[a-zA-Z]?/.test(t) && !/\b(REQ|ISO|IEC|MIL|ECSS|DO)-?\s?\d/i.test(t)) {
    // number present but no recognised unit: soft warning only when the number looks like a quantity
    if (/\b(within|less than|more than|at least|at most|up to|below|above|minimum|maximum|≤|≥|<|>)\b/i.test(t)) issues.push({ code: 'no-unit', message: 'Quantity without a recognised unit.' });
  }
  if (!hasNumber && /\b(shall|must)\b/i.test(t) && vague.length) issues.push({ code: 'untestable', message: 'No measurable value: hard to verify.' });
  if ((t.match(/\b(shall|must)\b/gi) || []).length > 1) issues.push({ code: 'compound', message: 'More than one "shall": consider splitting.' });
  return issues;
}

export function buildMatrix(requirements, issues, prefix) {
  const byReq = new Map(requirements.map((r) => [r.id, []]));
  const orphanMap = new Map();
  for (const is of issues) {
    for (const id of is.reqIds) {
      if (byReq.has(id)) byReq.get(id).push(is);
      else {
        if (!orphanMap.has(id)) orphanMap.set(id, []);
        orphanMap.get(id).push(is.key);
      }
    }
  }
  const rows = requirements.map((r) => {
    const linked = byReq.get(r.id) || [];
    return {
      id: r.id,
      text: r.text,
      coverage: coverageFor(linked),
      issues: linked.map(({ key, summary, status, statusCategory, isVerification, type }) => ({ key, summary, status, statusCategory, isVerification, type })),
      quality: checkQuality(r.text),
    };
  });
  const counts = Object.fromEntries(LEVELS.map((l) => [l, rows.filter((r) => r.coverage === l).length]));
  const total = rows.length;
  const untraced = issues.filter((i) => i.reqIds.length === 0).map((i) => ({ key: i.key, summary: i.summary }));
  return {
    prefix: prefix || DEFAULT_PREFIX,
    total,
    counts,
    verifiedPct: total ? Math.round((counts.verified / total) * 100) : 0,
    tracedPct: total ? Math.round(((total - counts.missing) / total) * 100) : 0,
    qualityFlagged: rows.filter((r) => r.quality.length).length,
    rows,
    orphans: [...orphanMap.entries()].map(([id, keys]) => ({ id, issues: keys })),
    untraced,
  };
}

// JQL helpers
export function jqlForIds(ids, projectKey) {
  const parts = ids.map((id) => `text ~ "\\"${id}\\""`);
  const scope = projectKey ? `project = "${String(projectKey).replace(/"/g, '')}" AND ` : '';
  return `${scope}(${parts.join(' OR ')})`;
}

export function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

// A short plain-text report the Rovo agent can reason over
export function matrixToText(m, { onlyGaps = false } = {}) {
  const lines = [
    `Requirements: ${m.total}. Verified: ${m.counts.verified}, implemented (not verified): ${m.counts.implemented}, in progress: ${m.counts['in-progress']}, missing: ${m.counts.missing}.`,
    `Traced: ${m.tracedPct}%. Verified: ${m.verifiedPct}%. Requirements with wording issues: ${m.qualityFlagged}.`,
  ];
  for (const r of m.rows) {
    if (onlyGaps && r.coverage === 'verified' && !r.quality.length) continue;
    const iss = r.issues.map((i) => `${i.key}(${i.isVerification ? 'verification, ' : ''}${i.status})`).join(', ') || 'none';
    const q = r.quality.length ? ` | wording: ${r.quality.map((x) => x.message).join(' ')}` : '';
    lines.push(`- ${r.id} [${r.coverage}] "${r.text}" | issues: ${iss}${q}`);
  }
  if (m.orphans.length) lines.push(`Jira issues pointing to requirement IDs not in the document: ${m.orphans.map((o) => `${o.id} <- ${o.issues.join(', ')}`).join('; ')}`);
  return lines.join('\n');
}
