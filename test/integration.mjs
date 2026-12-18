// Bundled by esbuild with @forge/api and @forge/resolver replaced by fakes (see run-integration.sh).
import assert from 'node:assert/strict';
import { db } from '@forge/api';
import { handler, getTraceReportAction, createVerificationAction, getIssueRequirementsAction } from '../src/index.js';

const st = (cat, name) => ({ name, statusCategory: { key: cat } });
db.pages['111'] = { title: 'CubeSat system requirements', storage: `<table><tbody><tr><th>ID</th><th>Requirement</th></tr>
<tr><td>REQ-001</td><td>The structure shall survive 14.1 grms random vibration for 60 s per axis.</td></tr>
<tr><td>REQ-002</td><td>The battery shall provide at least 20 Wh at end of life.</td></tr>
<tr><td>REQ-003</td><td>The ground software should be fast and user-friendly.</td></tr>
<tr><td>REQ-004</td><td>Pointing error shall be less than 2 deg.</td></tr></tbody></table>` };
db.issues = [
  { key: 'SAT-1', fields: { summary: 'Random vibration test for REQ-001', issuetype: { name: 'Test' }, status: st('done', 'Done'), labels: [], description: null } },
  { key: 'SAT-2', fields: { summary: 'Battery sizing', issuetype: { name: 'Task' }, status: st('done', 'Done'), labels: ['REQ-002'], description: null } },
  { key: 'SAT-3', fields: { summary: 'GS dashboard', issuetype: { name: 'Story' }, status: st('indeterminate', 'In Progress'), labels: [], description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Implements REQ-003' }] }] } } },
  { key: 'SAT-4', fields: { summary: 'Thermal model (REQ-010)', issuetype: { name: 'Task' }, status: st('new', 'To Do'), labels: [], description: null } },
];

const m = await handler.getMatrix({ payload: { projectKey: 'SAT' }, context: { extension: { content: { id: '111' } } } });
assert.equal(m.total, 4);
assert.deepEqual(m.rows.map((r) => r.coverage), ['verified', 'implemented', 'in-progress', 'missing']);
assert.deepEqual(m.orphans, [{ id: 'REQ-010', issues: ['SAT-4'] }]);
console.log('macro matrix OK:', m.tracedPct + '% traced,', m.verifiedPct + '% verified, quality flagged', m.qualityFlagged);

const c = await handler.createVerification({ payload: { ids: ['REQ-004'], projectKey: 'SAT', issueType: 'Task' }, context: { extension: { content: { id: '111' } } } });
assert.deepEqual(c.created, [{ id: 'REQ-004', key: 'SAT-100' }]);
assert.deepEqual(db.created[0].fields.labels, ['verification', 'REQ-004']);
console.log('create OK:', db.created[0].fields.summary);

const bad = await handler.createVerification({ payload: { ids: ['REQ-003'], projectKey: 'SAT', issueType: 'Bogus' }, context: { extension: { content: { id: '111' } } } });
assert.equal(bad.failed.length, 1);

const p = await handler.getIssueRequirements({ payload: {}, context: { extension: { issue: { key: 'SAT-3' } } } });
assert.equal(p.requirements[0].id, 'REQ-003');
assert.equal(p.requirements[0].page.title, 'CubeSat system requirements');
assert.ok(p.requirements[0].quality.length >= 2);
const p4 = await handler.getIssueRequirements({ payload: {}, context: { extension: { issue: { key: 'SAT-4' } } } });
assert.equal(p4.requirements[0].page, null);
console.log('panel OK');

const r1 = await getTraceReportAction({ context: { confluence: { contentId: '111' } }, onlyGaps: true });
assert.match(r1, /REQ-003 \[in-progress\]/);
assert.ok(!r1.includes('- REQ-001'));
console.log('--- agent report ---\n' + r1);
assert.match(await getTraceReportAction({ pageId: 'https://x.atlassian.net/wiki/spaces/ENG/pages/111/CubeSat' }), /CubeSat system requirements/);
assert.match(await getTraceReportAction({}), /No requirements page/);
const r2 = await createVerificationAction({ requirementIds: 'req-3, REQ-999', projectKey: 'SAT', pageId: '111' });
assert.match(r2, /Created: SAT-101 for REQ-003/);
assert.match(r2, /Not found on the page: REQ-999/);
console.log('--- agent create ---\n' + r2);
const r3 = await getIssueRequirementsAction({ context: { jira: { issueKey: 'SAT-4' } } });
assert.match(r3, /REQ-010: not found/);
console.log('--- agent issue ---\n' + r3);
console.log('\nALL INTEGRATION CHECKS PASSED');
