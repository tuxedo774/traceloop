import React, { useEffect, useState, useCallback } from 'react';
import ForgeReconciler, {
  useConfig, Text, Heading, Lozenge, DynamicTable, Stack, Inline, Box, Link, Spinner,
  SectionMessage, Button, Textfield, Badge, DonutChart, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const COVERAGE = {
  verified: { label: 'Verified', appearance: 'success' },
  implemented: { label: 'Not verified', appearance: 'moved' },
  'in-progress': { label: 'Open work', appearance: 'inprogress' },
  missing: { label: 'No issue', appearance: 'removed' },
};
const STATUS_APPEARANCE = { done: 'success', indeterminate: 'inprogress', new: 'default' };

const cardStyle = xcss({ padding: 'space.150', borderRadius: 'border.radius.200', backgroundColor: 'color.background.neutral.subtle', borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width' });

const Config = () => (
  <>
    <Textfield name="projectKey" label="Jira project key (optional, e.g. SAT)" />
    <Textfield name="prefix" label="Requirement ID prefix (default REQ)" />
    <Textfield name="issueType" label="Issue type for new verification tasks (default Task)" />
  </>
);

const Stat = ({ value, label }) => (
  <Box xcss={cardStyle}>
    <Stack space="space.050">
      <Heading size="large">{value}</Heading>
      <Text size="small">{label}</Text>
    </Stack>
  </Box>
);

const App = () => {
  const config = useConfig() || {};
  const projectKey = (config.projectKey || '').trim();
  const prefix = (config.prefix || 'REQ').trim() || 'REQ';
  const issueType = (config.issueType || 'Task').trim() || 'Task';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setData(await invoke('getMatrix', { projectKey, prefix }));
    setLoading(false);
  }, [projectKey, prefix]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) return <Inline space="space.100" alignBlock="center"><Spinner size="medium" /><Text>Tracing requirements to Jira…</Text></Inline>;
  if (data?.error) return <SectionMessage appearance="error" title="TraceLoop could not build the matrix"><Text>{data.error}</Text></SectionMessage>;
  if (!data?.total) {
    return (
      <SectionMessage appearance="information" title="No requirements found on this page">
        <Text>Start a table row or paragraph with an ID like {prefix}-001, then reload. Jira issues that mention the same ID are traced automatically.</Text>
      </SectionMessage>
    );
  }

  const gaps = data.rows.filter((r) => r.coverage === 'missing').map((r) => r.id);

  const createTasks = async () => {
    setCreating(true);
    const res = await invoke('createVerification', { ids: gaps, projectKey, prefix, issueType });
    setCreating(false);
    if (res.error) setNotice({ appearance: 'error', text: res.error });
    else setNotice({
      appearance: res.failed.length ? 'warning' : 'success',
      text: `Created ${res.created.length} verification task(s)${res.created.length ? `: ${res.created.map((c) => c.key).join(', ')}` : ''}.${res.failed.length ? ` ${res.failed.length} failed: ${res.failed[0].error}` : ''}`,
    });
    load();
  };

  const chartData = [
    { label: 'Verified', value: data.counts.verified, color: 'Verified' },
    { label: 'Not verified', value: data.counts.implemented, color: 'Not verified' },
    { label: 'Open work', value: data.counts['in-progress'], color: 'Open work' },
    { label: 'No issue', value: data.counts.missing, color: 'No issue' },
  ].filter((d) => d.value > 0);

  const head = {
    cells: [
      { key: 'id', content: 'ID', isSortable: true, width: 10 },
      { key: 'text', content: 'Requirement', width: 38 },
      { key: 'issues', content: 'Jira issues', width: 22 },
      { key: 'coverage', content: 'Coverage', isSortable: true, width: 12 },
      { key: 'quality', content: 'Wording check', width: 18 },
    ],
  };
  const order = { missing: 0, 'in-progress': 1, implemented: 2, verified: 3 };
  const rows = data.rows.map((r) => ({
    key: r.id,
    cells: [
      { key: r.id, content: <Text weight="bold">{r.id}</Text> },
      { key: 'text', content: <Text>{r.text || '(no text)'}</Text> },
      {
        key: 'issues',
        content: r.issues.length ? (
          <Stack space="space.050">
            {r.issues.map((i) => (
              <Inline key={i.key} space="space.050" alignBlock="center" shouldWrap>
                <Link href={`/browse/${i.key}`} openNewTab>{i.key}</Link>
                <Lozenge appearance={STATUS_APPEARANCE[i.statusCategory] || 'default'}>{i.status}</Lozenge>
                {i.isVerification ? <Badge appearance="primary">V</Badge> : null}
              </Inline>
            ))}
          </Stack>
        ) : <Text color="color.text.subtlest">—</Text>,
      },
      { key: order[r.coverage], content: <Lozenge appearance={COVERAGE[r.coverage].appearance} isBold>{COVERAGE[r.coverage].label}</Lozenge> },
      {
        key: 'quality',
        content: r.quality.length ? (
          <Stack space="space.050">{r.quality.map((q) => <Text key={q.code} size="small" color="color.text.warning">⚠ {q.message}</Text>)}</Stack>
        ) : <Text size="small" color="color.text.success">OK</Text>,
      },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="medium">Requirements traceability</Heading>
        <Inline space="space.100" alignBlock="center">
          <Text size="small">{projectKey ? `Jira project ${projectKey}` : 'All Jira projects'} · prefix {data.prefix}</Text>
          <Button appearance="subtle" onClick={load} isDisabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</Button>
        </Inline>
      </Inline>

      <Inline space="space.200" alignBlock="center" shouldWrap>
        <Box xcss={xcss({ width: '260px' })}>
          <DonutChart data={chartData} labelAccessor="label" valueAccessor="value" colorAccessor="color" height={220} width={260} showMarkLabels hideMenu />
        </Box>
        <Stat value={`${data.tracedPct}%`} label="traced to a Jira issue" />
        <Stat value={`${data.verifiedPct}%`} label="verified (closed verification task)" />
        <Stat value={data.qualityFlagged} label="requirements with wording issues" />
      </Inline>

      {notice ? <SectionMessage appearance={notice.appearance}><Text>{notice.text}</Text></SectionMessage> : null}

      {gaps.length ? (
        <SectionMessage appearance="warning" title={`${gaps.length} requirement(s) have no Jira issue`}>
          <Stack space="space.100">
            <Text>{gaps.join(', ')}</Text>
            {projectKey ? (
              <Inline><Button appearance="primary" onClick={createTasks} isDisabled={creating}>{creating ? 'Creating…' : `Create ${Math.min(gaps.length, 20)} verification task(s) in ${projectKey}`}</Button></Inline>
            ) : (
              <Text size="small">Set a Jira project key in the macro settings to create verification tasks in one click.</Text>
            )}
          </Stack>
        </SectionMessage>
      ) : null}

      <DynamicTable head={head} rows={rows} rowsPerPage={25} defaultSortKey="coverage" defaultSortOrder="ASC" />

      {data.orphans.length ? (
        <SectionMessage appearance="error" title="Jira issues point to requirements that are not on this page">
          <Stack space="space.050">
            {data.orphans.map((o) => (
              <Inline key={o.id} space="space.100" shouldWrap>
                <Text weight="bold">{o.id}</Text>
                <Text>←</Text>
                {o.issues.map((k) => <Link key={k} href={`/browse/${k}`} openNewTab>{k}</Link>)}
              </Inline>
            ))}
            <Text size="small">The ID may be deleted, renumbered or mistyped. Ask the Traceability Agent in Rovo to help fix them.</Text>
          </Stack>
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
ForgeReconciler.addConfig(<Config />);
