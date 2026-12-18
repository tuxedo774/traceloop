# Devpost submission text (English)

**Project name:** TraceLoop

**Tagline:** A live requirements trace matrix for engineering teams, built from the Confluence pages and Jira issues they already use.

**Category:** Specialized Industries
**Bonus prize:** Best Agents (rovo:agent with three actions)

---

## Inspiration

I study aerospace engineering. In this field, and in automotive, medical devices or rail, a design review asks one question again and again: is every requirement covered, and how do you know it was verified? The answer is a traceability matrix. In most teams it is a spreadsheet that someone rebuilds by hand before each review, and it is wrong a week later.

The requirements are already in Confluence and the work is already in Jira. The links between them just aren't visible. TraceLoop makes them visible without asking anyone to change how they write.

## What it does

TraceLoop has three parts.

**A Confluence macro.** Drop it on a requirements page. It reads every requirement ID on the page (REQ-001 by default, the prefix is configurable), finds the Jira issues that mention each ID, and shows a matrix with four coverage levels: verified, done but not verified, in progress, and no issue at all. A donut chart and two percentages give the overall status. Requirements without any issue get a one-click button that creates verification tasks in the chosen project. If a Jira issue points to an ID that is no longer on the page, because the requirement was deleted or renumbered, the macro flags it.

**Wording checks.** Every requirement is checked against common requirements-writing rules: is there a "shall", are there vague words like "fast" or "user-friendly", is anything still TBD, does a number come without a unit, does one sentence hold two requirements. These are the problems that make a requirement impossible to verify later.

**A Jira issue panel.** On any issue, engineers see which requirements it implements, with the text and a link to the source page. An issue that traces to nothing is called out.

**The Traceability Agent in Rovo.** It uses three actions: get the trace report, get the requirements behind an issue, and create verification tasks. You can ask "Are we ready for the design review?" and get a short status with the gaps in order of importance. Or ask it to rewrite the vague requirements, and it proposes measurable wording plus a verification method (test, analysis, inspection or demonstration). When a value is unknown it leaves a placeholder instead of inventing a number. It only creates Jira tasks after you confirm the list.

## How we built it

TraceLoop is a Forge app on the Node.js runtime. The UI is UI Kit with native rendering (DynamicTable, DonutChart, Lozenge, SectionMessage). The backend uses the Confluence v2 pages API, Confluence CQL search, the Jira `/rest/api/3/search/jql` endpoint and issue creation. All calls run as the current user, so nobody sees a page or issue they couldn't open already. The app has no external egress and stores no data.

The coverage logic is plain, deterministic code with unit tests, and the agent's actions return that same report as text. The numbers are always the same whether you look at the macro or ask Rovo. The LLM is used for what it is good at: explaining the status and improving the wording.

## Challenges we ran into

Requirements are written in many shapes. Some are table rows, some are paragraphs starting with the ID, and IDs show up as REQ-1 or REQ-001. The parser normalises IDs and reads both tables and paragraphs from Confluence storage format. Another challenge was deciding what counts as "verified". We settled on a rule people can follow without configuration: a verification issue (type Test, label "verification", or a summary that starts with "Verify") that is done.

## Accomplishments that we're proud of

The matrix stays current on its own. Writing "REQ-004" in a Jira ticket is enough to trace it. Stale references are also caught, which is a failure spreadsheets can't show.

## What we learned

How Rovo actions and Forge UI modules can share one backend, and how much a small amount of structure (a stable ID) is worth when you want an agent to give reliable answers.

## What's next

Support for Jira issue links and custom fields as trace sources, coverage history over time for audits, export of the matrix to PDF or CSV for certification packages, and support for standards-based templates such as ECSS or DO-178C.

## How it meets the technology requirement

TraceLoop is a Forge app that integrates with Confluence (macro module), Jira (issue panel module) and Rovo (rovo:agent plus three action modules). The manifest, all modules and the code were written during the submission period.

## Testing instructions for judges

Source code: https://github.com/tuxedo774/traceloop (the demo data is in the `demo/` folder).

1. Install the app with the installation link on a site with Confluence, Jira and Rovo. Install it for both Confluence and Jira.
2. Create a Jira project with the key SAT. Add a few issues whose summary mentions a requirement ID, for example "Verify REQ-001 random vibration" or "Implement REQ-003 downlink". The full list we used is in `demo/jira-issues.csv`, which you can also import with Jira's CSV importer.
3. Create a Confluence page and paste the requirements table from `demo/demo-requirements.html`.
4. Insert the macro "TraceLoop traceability matrix" and set the Jira project key to SAT in its settings.
5. Open a Jira issue and open "Requirements (TraceLoop)" from the issue's app actions.
6. In Rovo chat, choose "Traceability Agent" and try the conversation starters while viewing the requirements page or a Jira issue.
