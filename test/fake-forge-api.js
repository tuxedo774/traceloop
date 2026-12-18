// Minimal stand-in for @forge/api used only in local tests.
export const calls = [];
export const db = { pages: {}, issues: [], created: [] };
export const route = (strings, ...vals) => strings.reduce((a, s, i) => a + s + (i < vals.length ? encodeURIComponent(vals[i]) : ''), '');
const json = (obj, status = 200) => ({ ok: status < 300, status, json: async () => obj, text: async () => JSON.stringify(obj) });
function matchJql(jql, issue) {
  const ids = [...jql.matchAll(/\\"([A-Z]+-\d+)\\"/g)].map((m) => m[1]);
  const proj = /project = "([^"]+)"/.exec(jql)?.[1];
  if (proj && !issue.key.startsWith(proj + '-')) return false;
  const hay = JSON.stringify(issue.fields);
  if (ids.length) return ids.some((id) => hay.includes(id));
  const pre = /text ~ "([A-Z]+)\*"/.exec(jql)?.[1];
  return pre ? hay.includes(pre + '-') : false;
}
const client = {
  async requestConfluence(path) {
    calls.push(['C', path]);
    let m = /^\/wiki\/api\/v2\/pages\/(\d+)/.exec(path);
    if (m) { const p = db.pages[m[1]]; return p ? json({ id: m[1], title: p.title, body: { storage: { value: p.storage } }, _links: { webui: `/spaces/ENG/pages/${m[1]}` } }) : json({}, 404); }
    if (path.startsWith('/wiki/rest/api/content/search')) {
      const cql = decodeURIComponent(path.split('cql=')[1].split('&')[0]);
      const id = /\\"([A-Z]+-\d+)\\"/.exec(cql)?.[1];
      return json({ results: Object.entries(db.pages).filter(([, p]) => p.storage.includes(id)).map(([pid]) => ({ id: pid })) });
    }
    return json({}, 404);
  },
  async requestJira(path, opts = {}) {
    calls.push(['J', path, opts.body]);
    if (path === '/rest/api/3/search/jql') { const { jql } = JSON.parse(opts.body); return json({ issues: db.issues.filter((i) => matchJql(jql, i)), isLast: true }); }
    if (path === '/rest/api/3/issue') { const b = JSON.parse(opts.body); if (b.fields.issuetype.name === 'Bogus') return json({ errors: { issuetype: 'invalid' } }, 400); const key = `${b.fields.project.key}-${100 + db.created.length}`; db.created.push({ key, ...b }); return json({ key }, 201); }
    const m = /^\/rest\/api\/3\/issue\/([A-Z]+-\d+)/.exec(path);
    if (m) { const i = db.issues.find((x) => x.key === m[1]); return i ? json(i) : json({}, 404); }
    return json({}, 404);
  },
};
export default { asUser: () => client, asApp: () => client };
