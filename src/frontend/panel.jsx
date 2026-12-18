import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, Stack, Inline, Link, Spinner, SectionMessage, Lozenge, Box, xcss } from '@forge/react';
import { invoke } from '@forge/bridge';

const item = xcss({ padding: 'space.100', borderRadius: 'border.radius.100', backgroundColor: 'color.background.neutral.subtle' });

const App = () => {
  const [data, setData] = useState(null);
  useEffect(() => { invoke('getIssueRequirements', {}).then(setData); }, []);

  if (!data) return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text>Looking up requirements…</Text></Inline>;
  if (data.error) return <SectionMessage appearance="error"><Text>{data.error}</Text></SectionMessage>;
  if (!data.requirements.length) {
    return (
      <SectionMessage appearance="warning" title="Not traced to any requirement">
        <Text>Mention a requirement ID such as REQ-001 in the summary, description or labels to trace this issue.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100">
      {data.issue.isVerification ? <Inline><Lozenge appearance="success">Verification task</Lozenge></Inline> : null}
      {data.requirements.map((r) => (
        <Box key={r.id} xcss={item}>
          <Stack space="space.050">
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Text weight="bold">{r.id}</Text>
              {r.page ? <Link href={`/wiki${r.page.webui}`} openNewTab>{r.page.title}</Link> : <Lozenge appearance="removed">Not found in Confluence</Lozenge>}
            </Inline>
            {r.text ? <Text>{r.text}</Text> : <Text size="small">This ID is not on any requirements page. It may have been deleted, renumbered or mistyped.</Text>}
            {r.quality.map((q) => <Text key={q.code} size="small" color="color.text.warning">⚠ {q.message}</Text>)}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
