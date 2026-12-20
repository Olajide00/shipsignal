# ShipSignal

**Know if you can ship, before you ship.**

ShipSignal turns the Teamwork Graph's cross-product context — linked pull requests, deployments — into a deterministic, explainable release-readiness verdict on every Jira issue, exposed four ways: an **issue panel**, a **project radar page**, a **Rovo agent** you can ask in chat, and **MCP tools** any agent can call.

Entry for **Atlassian Codegeist 2026** — category **Apps for Software Teams**. The issue panel and project radar were exercised live on a Jira site, and the Rovo agent on an Atlassian Forge demo site (Rovo is not enabled on every site). The MCP module deploys and installs with the app; I did not test it with an external MCP client.

---

## Why

"Is it done?" and "can we ship it?" are different questions. Jira tells you the first. The second needs evidence that lives outside Jira: is the code merged, did the deployment go green. That evidence exists in the Teamwork Graph — but nobody aggregates it into a decision. ShipSignal does exactly that, and shows its work: every verdict lists the reasons and the checks behind it, so it can be quoted by a human, an agent, or an MCP client with zero interpretation.

## The verdict

| Verdict | Meaning |
| --- | --- |
| **READY** | Issue done, no pull requests open, at least one linked deployment succeeded. |
| **BLOCKED** | Hard evidence of failure: a linked deployment failed, or the issue is done while a linked pull request is still open. |
| **UNVERIFIED** | Issue done, but the graph links no successful deployment — shipped on trust, not on verified evidence. |
| **IN_PROGRESS** | The issue is still open; evidence is reported honestly without pretending an open issue can be ready. |
| **UNKNOWN** | No Teamwork Graph data reached ShipSignal (missing scope, no connector, rate limit). Missing data is never dressed up as a pass. |

Rules are deterministic and ordered: failed deployments first, then open-PR-on-done, then no-evidence, then done-but-unverified, then in-progress. The engine is a pure function (`src/readiness.ts`) with unit tests covering every path.

## The four surfaces

1. **Issue panel** (`jira:issuePanel`) — verdict banner, reasons, a checks table (pull requests merged / deployment evidence / issue status), clickable evidence links, and a data-source status line.
2. **Project radar** (`jira:projectPage`) — the most recently updated issues of the project with per-issue verdicts, counts per verdict, an aggregate banner, and a blockers list with evidence links. The window (default 8 issues, max 25) keeps a scan inside the resolver time budget and the graph's rate limits.
3. **Rovo agent** (`rovo:agent`) — ask "Is WEB-123 ready to ship?" or "what is blocking this project?". The agent picks the narrowest tool, quotes the verdict word first, and never softens a BLOCKED.
4. **MCP server** (`rovo:mcp`) — the same three actions (`get-issue-readiness`, `get-project-radar`, `list-release-blockers`) exposed as MCP tools for third-party clients.

One implementation serves all three agent surfaces — the Rovo actions, the agent and the MCP tools call the identical service layer the UI resolver uses, so answers are byte-identical across surfaces.

## Architecture

```
manifest.yml                  modules: issuePanel, projectPage, rovo:agent, rovo:mcp, 3x action, 4x function
src/
  resolver.ts                 Custom UI resolver entrypoint (thin)
  actions.ts                  Rovo action entrypoints (thin)
  service.ts                  Validation + orchestration shared by every surface
  context.ts                  Fact gathering: Jira REST + Teamwork Graph -> ReadinessFacts
  readiness.ts                Pure verdict engine (no imports, fully unit-tested)
  teamwork-graph.ts           Graph client: operation naming, clamped first (25),
                              rate-limit backoff, fail-closed semantics
  twg-queries.ts              The GraphQL documents (single place to fix schema drift)
  dev-status.ts               Fallback evidence: reads the issue's Development field
                              (Jira's own record of linked PRs and deployments)
  jira.ts                     Jira REST client (validated keys, POST /search/jql)
  runtime.ts                  Real transports (@forge/api asUser)
static/frontend/              React 19 + Vite 8 Custom UI (panel + radar)
```

Design choices worth knowing:

- **Fail closed.** The Teamwork Graph omits rows silently when scopes are missing and degrades to empty results when rate-limited. ShipSignal distinguishes "the graph answered and found nothing" (drives UNVERIFIED / IN_PROGRESS) from "the graph never answered" (drives UNKNOWN with a human-readable cause), and retries rate limits with backoff (800 ms, 1600 ms).
- **Two evidence sources, graph first.** The Teamwork Graph is the preferred source. On a real site we found it can list a link whose details it cannot return (`edges[n].node` comes back null, so the whole call reports an error), and that it lags behind Jira for new data. ShipSignal then falls back to Jira's own Development field, the record behind the issue's Development panel, read with `read:jira-work` only (Forge apps cannot call the internal `dev-status` endpoint). If neither source answers, the verdict is UNKNOWN, never a pass.
- **Single-deployment queries.** One graph call per issue (two fields in one document, no aliases) keeps radars cheap.
- **Strict TypeScript everywhere** (`noUncheckedIndexedAccess`, `noUnusedLocals`), plus the manifest is validated in CI-style with Atlassian's own `@forge/manifest` validator.

## Verify locally

```bash
npm install                # root (backend + CLI + vitest)
npm run typecheck          # tsc --noEmit, strict
npm test                   # engine, graph client, Development-field fallback, service layer
npm run build              # typecheck + tests + frontend build
```

Manifest validation (no login needed):

```bash
node ../scripts/forge-validate.cjs manifest.yml   # expect only the "id" error pre-register
```

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md) — register, deploy, install, grant the Teamwork Graph scopes, connect a repository, and check each surface. The Teamwork Graph section also explains how to verify the curated-query field names against your site's SDL and where to fix them if Atlassian renames one (`src/twg-queries.ts`, one constant).

## Scopes

Read-only, minimal: `read:jira-work` plus three Teamwork Graph scopes (`read:graph:issue:jira`, `read:graph:pull-request:external`, `read:graph:deployment:external`). No incidents, no users, no teams — nothing ShipSignal does not consume.

## Security notes

- All Atlassian calls run `asUser()`, so a user never sees graph rows their permissions do not cover.
- Issue and project keys are strictly validated before they reach a REST path or a JQL string.
- The app never stores data: no storage module, no outbound data, nothing to breach.

## License

MIT — see [LICENSE](LICENSE).
