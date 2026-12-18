# TraceLoop: requirements traceability for engineering teams

TraceLoop connects the requirements your team writes in Confluence with the Jira work that implements and verifies them.

Hardware, aerospace, automotive and medical-device teams must show that every requirement is covered by work and verified by evidence. Today that "trace matrix" usually lives in a spreadsheet that is out of date the day after a design review. TraceLoop builds it live from the pages and issues the team already uses.

## What it does

- **Confluence macro "TraceLoop traceability matrix"**: put it on a requirements page. It finds every requirement ID (`REQ-001`, configurable prefix), searches Jira for issues that mention each ID, and shows:
  - coverage per requirement: *Verified* (a verification issue is done), *Not verified* (work done, no closed verification), *In progress*, *No issue*
  - a donut chart and the traced / verified percentages
  - wording checks on every requirement (no "shall", vague words such as "fast" or "user-friendly", TBD, quantities without units, more than one "shall")
  - Jira issues that point to IDs that are no longer on the page (deleted, renumbered or mistyped requirements)
  - one click to create verification tasks for every uncovered requirement
- **Jira issue panel "Requirements (TraceLoop)"**: on any issue, shows the requirements it traces to, their text, the source page and wording warnings, or warns that the issue is untraced.
- **Rovo agent "Traceability Agent"** with three actions (`get-trace-report`, `create-verification-issues`, `get-issue-requirements`). Ask it "Are we ready for the design review?" or "Rewrite the vague requirements so they are testable". The coverage numbers come from deterministic code, and the agent adds the engineering judgement: rewrites that are singular, measurable and verifiable, a suggested verification method, and creation of the missing tasks after you confirm.

## Conventions

- A requirement is a table row whose first cell starts with an ID, or a paragraph, list item or heading that starts with an ID (`REQ-012: The battery shall ...`).
- A Jira issue traces to a requirement when its summary, description or labels mention the ID.
- An issue counts as verification when its type contains Test/Verification/Validation/Qualification, it has the label `verification`, or its summary starts with "Verify", "Test" or "Validate".

## Architecture

```
manifest.yml               macro + jira:issuePanel (UI Kit, native render), rovo:agent, 3 actions
src/core.js                pure logic: parsing, ID matching, coverage, wording checks (unit tested)
src/data.js                Confluence v2 pages, Confluence CQL search, Jira /search/jql, issue create
src/index.js               UI resolvers + Rovo action handlers
src/frontend/macro.jsx     matrix UI (DynamicTable, DonutChart, Lozenge, SectionMessage)
src/frontend/panel.jsx     issue panel UI
test/                      unit tests + integration test against a fake Atlassian API
demo/                      demo requirements page and Jira issues
```

All API calls run `asUser()`, so people only see the pages and issues they already have access to. No data leaves Atlassian: the app has no external egress and stores nothing.

Scopes: `read:page:confluence`, `search:confluence`, `read:jira-work`, `write:jira-work` (only for creating verification tasks).

## Develop

```sh
npm install
npm test                          # unit tests
npm run test:integration          # backend against a fake Atlassian API
forge register                    # first time only, writes your app id into manifest.yml
forge deploy
forge install --site <your-site>.atlassian.net --product confluence
forge install --site <your-site>.atlassian.net --product jira
```

Rovo must be enabled on the site to use the agent. A Forge demo site (`forge site provision`) includes Rovo.

## Demo data

`demo/demo-requirements.html` is a ten-requirement CubeSat baseline with a few deliberately weak requirements. `demo/jira-issues.csv` lists seven issues, including one that points to a deleted requirement.
