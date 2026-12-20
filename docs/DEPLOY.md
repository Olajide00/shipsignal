# ShipSignal — deployment and verification guide

Everything needed to go from this repository to a working app on a Jira site, plus the Teamwork Graph setup that gives it real evidence to judge. Total time: roughly 20–30 minutes, most of it waiting on scope grants.

## 0. Prerequisites

- Node.js 20+ (the app targets the Forge `nodejs22.x` runtime).
- An Atlassian cloud site where you are (or can ask) an **organization admin** — the Teamwork Graph scopes need an admin to grant them.
- npm.

```bash
npm install                       # root: backend deps, @forge/cli, vitest
npm run build                     # typecheck + 39 tests + frontend build (static/frontend/build)
```

## 1. Register the app

The shipped `manifest.yml` intentionally has **no `app.id`** — `forge register` generates it and writes it in:

```bash
forge register
```

Pick any unique app name (for example `ship-signal-<your-handle>`). After this, `forge lint` passes clean.

> Already have an id? Fine — but `forge register` fails on a manifest that already carries one. Replace the `app.id` line with yours and skip register.

## 2. Deploy and install (development environment)

```bash
forge deploy
forge install --product jira --site <your-site>.atlassian.net
```

Open any issue → the right panel shows **ShipSignal**. Open a project → left sidebar → **ShipSignal Radar**.

## 3. Grant the scopes (admin step)

The manifest declares four read-only scopes; after install, an org admin may need to grant the Teamwork Graph ones under **Administration → Apps → [ShipSignal] → Permissions**:

- `read:jira-work`
- `read:graph:issue:jira`
- `read:graph:pull-request:external`
- `read:graph:deployment:external`

Scope changes take about a minute to propagate. Missing scopes **never error** — the graph just omits rows, which is why ShipSignal reports UNKNOWN instead of pretending.

## 4. Feed the graph (evidence setup)

ShipSignal reads evidence from the Teamwork Graph; it needs a connected source:

1. Connect a repository: Jira → **Settings → Integrations** (or the repo's own integration: Bitbucket Cloud is automatic for the same account; GitHub via the GitHub for Jira app). Install the **deployments** feature of that integration so build/deployment data lands in the graph.
2. Link pull requests to issues the usual ways: mention `WEB-123` in the PR title/body, or the Jira development panel.
3. Make at least one deployment per demo issue (Bitbucket deployments or a GitHub deployment) with one **successful** and one **failed** — that exercises READY, BLOCKED and UNVERIFIED in one demo.

## 5. Verify each surface

- **Issue panel:** open a done issue with a merged PR and a green deployment → **Ready to ship**; an issue with a failed deployment → **No-go** with the environment named.
- **Radar:** open the project page → counts row, per-issue verdicts, blockers with links.
- **Rovo agent:** open Rovo chat (top-right ⌗ or the agent switcher) → **ShipSignal** → ask `Is WEB-123 ready to ship?`.
- **MCP tools:** the `rovo:mcp` module exposes the three actions to custom agents in Rovo Studio; third-party MCP clients connect via the app's MCP endpoint (Atlassian's MCP preview).

Diagnostic: `forge logs tail` while re-scanning. If the graph call fails, the panel's footer shows the exact cause (rate limit, HTTP status, or graph errors) — that same string is what the agent quotes.

## 6. Teamwork Graph field check (one-time)

ShipSignal's GraphQL lives in exactly one file: `src/twg-queries.ts`. The curated fields used are `jiraWorkItemLinkedExternalPullRequests` and `jiraWorkItemLinkedExternalDeployments`, with the starting-object argument named `id` (constant `WORK_ITEM_ARG`, per Atlassian's curated-query catalog).

To confirm against your site's live schema (signed-in browser session):

```
GET https://<your-site>.atlassian.net/gateway/api/graphql/twg/schema
```

Search that SDL for the two field names and the argument name. If Atlassian renamed anything, edit the three exported constants in `src/twg-queries.ts` — no other file touches the query text — then `npm run build && forge deploy`. Symptom if a name drifts: every verdict is UNKNOWN and `forge logs tail` shows the GraphQL error naming the rejected field/argument.

## 7. Production build for the submission

```bash
forge deploy -e production
forge install --product jira --site <your-site>.atlassian.net --production
```

Use the production **installation link** from `forge install` output as the judges' link.

## 8. Marketplace bonus (optional)

The Marketplace bonus requires submitting the app for listing:

1. `forge deploy -e production` with your final version.
2. Forge Developer console → your app → **Marketplace listing** → fill the listing form and submit for review.
3. Put either the listing URL or the review ticket URL into the Devpost form's bonus field.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Every issue shows UNKNOWN, footer says `graph reported errors: …` | Curated field or argument name drifted from the schema — see §6. |
| Every issue shows UNKNOWN, footer says `rate limited…` | Too many scans in a burst; wait a few seconds. The client already backs off twice. |
| Panel shows "no cloud id …" | The Custom UI context lacked `cloudId`; re-open the panel, and confirm you run a current @forge/bridge. |
| Radar is slow | It scans 8 issues sequentially by design (one graph call each). Lower the window with `window` in the payload or accept ~3–4 s. |
| Graph answers but finds nothing | No connector/feature installed (§4) or scopes not yet granted (§3) — the panel distinguishes this (UNVERIFIED/IN_PROGRESS vs UNKNOWN). |
| `forge lint` fails on `app.id` before register | Expected: run `forge register` first. |
