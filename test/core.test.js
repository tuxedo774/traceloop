import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRequirements, findIds, adfToText, simplifyIssue, buildMatrix, checkQuality, jqlForIds, matrixToText, normalizeId } from '../src/core.js';

const storage = `<h2>System requirements</h2>
<table><tbody>
<tr><th>ID</th><th>Requirement</th><th>Verification</th></tr>
<tr><td><p>REQ-001</p></td><td><p>The CubeSat shall survive a random vibration of 14.1 g<sub>rms</sub> for 60 s per axis.</p></td><td>Test</td></tr>
<tr><td>REQ-2</td><td>The battery shall provide at least 20 Wh at end of life.</td><td>Analysis</td></tr>
<tr><td>REQ-003</td><td>The ground software should be fast and user-friendly.</td><td>Demo</td></tr>
<tr><td>REQ-004</td><td>Pointing error shall be less than 2 deg and attitude knowledge shall be TBD.</td><td></td></tr>
</tbody></table>
<p>REQ-005: The downlink shall be at least 9.6 kbps.</p>
<ul><li>REQ-006 &ndash; The OBC shall reboot within 5.</li></ul>
<p>Note that REQ-001 is critical.</p>`;

test('parse requirements from tables and paragraphs', () => {
  const r = parseRequirements(storage);
  assert.deepEqual(r.map((x) => x.id), ['REQ-001', 'REQ-002', 'REQ-003', 'REQ-004', 'REQ-005', 'REQ-006']);
  assert.match(r[0].text, /14\.1 g rms/);
  assert.equal(r[4].text, 'The downlink shall be at least 9.6 kbps.');
  assert.match(r[5].text, /^The OBC/);
});

test('normalize and find ids', () => {
  assert.equal(normalizeId('req-7'), 'REQ-007');
  assert.deepEqual(findIds('fixes REQ-1 and REQ-001, see SYS-REQ-12'), ['REQ-001', 'REQ-012']);
  assert.deepEqual(findIds('SR-4 SR-04', 'SR'), ['SR-004']);
});

test('adf to text', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Covers' }, { type: 'text', text: 'REQ-005' }] }] };
  assert.equal(adfToText(adf), 'Covers REQ-005');
});

const mk = (key, summary, type, cat, labels = [], description = null) => simplifyIssue({ key, fields: { summary, issuetype: { name: type }, status: { name: cat, statusCategory: { key: cat } }, labels, description } });

test('matrix coverage levels, orphans', () => {
  const reqs = parseRequirements(storage);
  const issues = [
    mk('SAT-1', 'Vibration test REQ-001', 'Test', 'done'),
    mk('SAT-2', 'Battery sizing', 'Task', 'done', [], { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'for REQ-002' }] }] }),
    mk('SAT-3', 'Build GS UI', 'Story', 'indeterminate', ['REQ-003']),
    mk('SAT-4', 'Old thing REQ-099', 'Task', 'new'),
    mk('SAT-5', 'Verify REQ-002 capacity', 'Task', 'indeterminate'),
  ];
  const m = buildMatrix(reqs, issues);
  const cov = Object.fromEntries(m.rows.map((r) => [r.id, r.coverage]));
  assert.deepEqual(cov, { 'REQ-001': 'verified', 'REQ-002': 'implemented', 'REQ-003': 'in-progress', 'REQ-004': 'missing', 'REQ-005': 'missing', 'REQ-006': 'missing' });
  assert.equal(m.tracedPct, 50);
  assert.deepEqual(m.orphans, [{ id: 'REQ-099', issues: ['SAT-4'] }]);
  assert.ok(issues[4].isVerification);
  const txt = matrixToText(m, { onlyGaps: true });
  assert.ok(!txt.includes('- REQ-001'));
  assert.ok(txt.includes('REQ-099 <- SAT-4'));
});

test('quality checks', () => {
  const codes = (t) => checkQuality(t).map((x) => x.code);
  assert.deepEqual(codes('The battery shall provide at least 20 Wh at end of life.'), []);
  assert.ok(codes('The ground software should be fast and user-friendly.').includes('no-shall'));
  assert.ok(codes('The ground software should be fast and user-friendly.').includes('vague'));
  assert.ok(codes('Pointing error shall be less than 2 deg and attitude knowledge shall be TBD.').includes('tbd'));
  assert.ok(codes('Pointing error shall be less than 2 deg and attitude knowledge shall be TBD.').includes('compound'));
  assert.ok(codes('The OBC shall reboot within 5.').includes('no-unit'));
  assert.deepEqual(codes('The downlink shall be at least 9.6 kbps.'), []);
});

test('jql', () => {
  assert.equal(jqlForIds(['REQ-001', 'REQ-002'], 'SAT'), 'project = "SAT" AND (text ~ "\\"REQ-001\\"" OR text ~ "\\"REQ-002\\"")');
});
