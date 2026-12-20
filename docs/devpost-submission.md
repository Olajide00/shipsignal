# Devpost submission copy — ShipSignal

Paste-ready text for the Codegeist 2026 Devpost form. Replace the three bracketed placeholders before submitting; everything else is final copy.

---

**App name:** ShipSignal

**Tagline (short):** Know if you can ship, before you ship.

**Installation link:** `[INSTALL LINK — production install URL from forge install --production]`

**Video:** `[VIDEO LINK — YouTube, ≤5 min, script in docs/demo-video-script.md]`

**Repository:** `[REPO LINK — GitHub/GitLab URL of this code]`

**Category:** Apps for Software Teams

**Bonus prizes (check all that apply):**
- ✅ Rovo agents — the app ships a `rovo:agent` module (ShipSignal agent) wired to three `rovo:action` tools, plus a reusable `rovo:mcp` server.
- ✅ Best app with Atlassian MCP — the app exposes an MCP server via `rovo:mcp` with three tools other agents/clients can invoke.
- ✅ Teamwork Graph integration — the app consumes the Teamwork Graph API (`requestTeamworkGraph`, curated queries) for cross-product pull-request and deployment context.
- ⬜ Marketplace published app — complete only after the listing is submitted (DEPLOY.md §8).

---

## Elevator pitch (100 words)

Jira says a ticket is "Done." Nobody tells you whether it actually shipped. ShipSignal answers the real question — *can we ship this?* — by reading the Teamwork Graph: every pull request and deployment linked to a Jira issue, across products. A deterministic, explainable engine turns that evidence into one of five verdicts — READY, BLOCKED, UNVERIFIED, IN_PROGRESS, UNKNOWN — shown on every issue panel, rolled up in a project radar, and answerable in chat through a Rovo agent or any MCP client. It fails closed: missing evidence is reported as missing, never dressed up as a green light.

## Inspiration

Every failed release post-mortem contains the same sentence: "the change was marked done." Done is a ticket state; shipped is evidence — merged code, a green deployment — that lives outside Jira, scattered across GitHub and Bitbucket. The Teamwork Graph finally joins that evidence to the work items, but it joins it quietly: omit rows on missing scopes, return empties when throttled, answer HTTP 200 with an errors array. The inspiration was to build the decision layer on top — and to be honest about the seams.

## What it does

- **Issue panel:** a ShipSignal banner on every issue — verdict, the reasons in plain sentences, a three-row checks table, clickable PR/deployment evidence, and a data-source status line that names exactly why the graph gave nothing when it gives nothing.
- **Project radar:** a project page that scans the most recently updated issues, shows counts per verdict, an aggregate banner ("Hard blockers present — resolve before shipping"), and a blockers list with evidence links.
- **Rovo agent:** ask `Is WEB-123 ready to ship?` or `What is blocking this project?`. The agent picks the narrowest tool, quotes the verdict word first and the reasons verbatim, and never softens a BLOCKED.
- **MCP server:** the same three tools for third-party clients, so release readiness becomes infrastructure any agent can call.

Verdicts are deterministic with a documented precedence (failed deployment > open-PR-on-done > no-evidence > done-but-unverified > in-progress) — the same input always yields the same answer, on every surface.

## How we built it

- Forge Custom UI (React 19 + Vite 8) for the panel and radar; `@forge/resolver` behind one thin entrypoint.
- A pure verdict engine (`src/readiness.ts`) with no platform imports — 39 unit tests cover every rule, precedence and edge case.
- A Teamwork Graph client built around the documented failure modes: operation-name rules, `first` clamped at 25, rate-limit backoff with injected sleeps, and a strict distinction between "the graph answered" and "the graph was unreachable".
- One GraphQL document file (`src/twg-queries.ts`) so any upstream schema drift is a one-constant fix; the deploy guide includes an SDL check for it.
- One service layer shared by the UI resolver, the Rovo actions and the MCP tools — byte-identical answers everywhere.
- Minimal read-only scopes (4), `asUser()` only, no storage, strictly validated keys.

## Challenges we ran into

The Teamwork Graph's silent failure modes are the story: missing scopes drop rows with no error, throttling turns into empty results at exactly the moment a demo bursts, and the operation-name rule fails only inside the response body. ShipSignal turns each of those into an explicit, displayed state instead of a wrong verdict. Function-key limits (23 characters), the 255-character action description cap and the exact `rovo:mcp` manifest shape were all caught by validating the manifest with Atlassian's own `@forge/manifest` validator before ever deploying.

## Accomplishments we're proud of

- A verdict you can quote: every answer carries its reasons and evidence, by design, so agents repeat it without interpreting it.
- Fail-closed honesty: UNKNOWN is a first-class verdict, and the UI says exactly why it happened.
- 39 passing tests over the rules the product promises, plus a clean strict-TypeScript bill of health.

## What we learned

Cross-product context is only as trustworthy as its worst failure mode; designing for the seams is the product. And a competition app benefits most from one clear decision surface, four ways.

## What's next

- Release-level radar: verdicts per Jira fixVersion, aggregating every issue a release ships.
- A `read:graph:build:external` check for CI evidence when PRs and deployments are not enough.
- Subscription webhooks: post a verdict change back to the issue as a comment when a deployment fails.
