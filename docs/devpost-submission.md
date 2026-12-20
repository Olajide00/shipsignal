# Devpost submission copy — ShipSignal

Paste-ready text for the Codegeist 2026 Devpost form. Replace the one bracketed placeholder (video link) before submitting; everything else is final copy.

---

**App name:** ShipSignal

**Tagline (short):** Know if you can ship, before you ship.

**Installation link:** https://developer.atlassian.com/console/install/015412dc-fc15-4519-bcf0-bd0c5848ba75?signature=AYABeO8%2BMcGqObBEczNNgwaKXLkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBQfXg1d%2FeK1ZR2hNBHn2qIAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDF1IZhIqLPO1UW6C5QIBEIA77rN7tUJrJ9vOQ7K%2Fq97qeUCerMoaSTtDa7bStINErQDmrzt3E%2FVxcjvmV%2FhFbxyaEz%2FrHI9wFXnMjCgAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgENcxGqnt%2FeYJ2XgxYe3NHuAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMBgblo5hZvVkNLZ1eAgEQgDtqYAppa2LlQoRGh1Qs2vQ9BbHcpW2hlchHOtef4lOUpIsQacv4yrOxL29Xe8JigyrgR%2BEb4cUWxutmdwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAWi7n6KbaZZN9l8gzSw9U4YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAz9gx65aSgNnj%2FAXDACARCAOwkMhgJ%2BNxBOeuhruQgoepjy97sx1y1h%2Ff2BdFBLIaIGVF%2FAVJk5dKc51CcLJ7VfJDTmOZld8waC8JEPAgAAAAAMAAAQAAAAAAAAAAAAAAAAANSgU%2FnX6eU%2BtuXoZjPmNu3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI58Aq3lOfyeXac5VMq6y8Dn1C%2BEgGueYOnGW7vt1kr7QlmPsGW066FFpOLsa4E2YGhpObL82CUi9c7tTHRwe78VsM%3D&product=jira

**Video:** `[VIDEO LINK — YouTube, ≤5 min, script in docs/demo-video-script.md]`

**Repository:** https://github.com/Olajide00/shipsignal

**Category:** Apps for Software Teams

**Bonus prizes (check all that apply):**
- ✅ Teamwork Graph integration — the app queries the Teamwork Graph (`requestTeamworkGraph`, curated queries) first for linked pull requests and deployments, and says on screen when it had to fall back to Jira's own Development data.
- ✅ Rovo agents — the app ships a `rovo:agent` (ShipSignal) with three `rovo:action` tools. It is shown answering "Is KAN-1 ready to ship?" and "What is blocking this project?" in Rovo chat in the video. The same actions are also exposed through a `rovo:mcp` module, which I did not test with an external MCP client.
- ⬜ Marketplace published app — complete only after the listing is submitted (DEPLOY.md §8).

---

## Testing instructions

1. Open the installation link above and install on your Jira site (Jira only; no Marketplace licence, no payment).
2. ShipSignal reads the pull requests and deployments that your Jira site already links to an issue (for example through GitHub for Atlassian or Bitbucket). On an issue with no development data it honestly says UNKNOWN — that is by design, not a fault.
3. Fastest way to see all verdicts: connect GitHub for Atlassian, create a Jira issue with key e.g. `KAN-1`, put the key in a branch name or PR title, merge the PR, and create a successful (or failed) deployment on the repo. The demo repo https://github.com/Olajide00/ship-demo has a `demo-deploy` workflow that creates a green or red production deployment on demand.
4. Open the issue in Jira once so Jira refreshes its Development data, then use the app grid button next to the issue title to open the **ShipSignal** panel (the new Jira issue view hides panels behind it). The project page **ShipSignal Radar** shows the whole project.
5. Rovo: open Ask Rovo, choose **ShipSignal** in the agent dropdown (do not type the name), and ask "Is KAN-1 ready to ship?". Rovo is available on the Forge demo sites (`forge site provision`).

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
- A pure verdict engine (`src/readiness.ts`) with no platform imports — 48 unit tests cover every rule, precedence, the graph client and the fallback.
- A Teamwork Graph client built around the documented failure modes: operation-name rules, `first` clamped at 25, rate-limit backoff with injected sleeps, and a strict distinction between "the graph answered" and "the graph was unreachable".
- One GraphQL document file (`src/twg-queries.ts`) so any upstream schema drift is a one-constant fix; the deploy guide includes an SDL check for it.
- One service layer shared by the UI resolver, the Rovo actions and the MCP tools — byte-identical answers everywhere.
- Minimal read-only scopes (4), `asUser()` only, no storage, strictly validated keys.

## Challenges we ran into

On a real site the Teamwork Graph listed my PR and deployment links but returned a null node for each, so the whole call reported an error. ShipSignal now falls back to Jira's own Development field (Forge apps cannot call the internal dev-status endpoint, so I read the issue field instead), and the panel states which source the evidence came from. The Teamwork Graph's other silent failure modes are part of the same story: missing scopes drop rows with no error, throttling turns into empty results at exactly the moment a demo bursts, and the operation-name rule fails only inside the response body. ShipSignal turns each of those into an explicit, displayed state instead of a wrong verdict. Function-key limits (23 characters), the 255-character action description cap and the exact `rovo:mcp` manifest shape were all caught by validating the manifest with Atlassian's own `@forge/manifest` validator before ever deploying.

## Accomplishments we're proud of

- A verdict you can quote: every answer carries its reasons and evidence, by design, so agents repeat it without interpreting it.
- Fail-closed honesty: UNKNOWN is a first-class verdict, and the UI says exactly why it happened.
- 48 passing tests, a strict-TypeScript build, and a demo that runs on real GitHub data (a merged PR with a successful deploy is Ready; a failed deploy is No-go), verified on two separate Jira sites installed from the public install link.

## What we learned

Cross-product context is only as trustworthy as its worst failure mode; designing for the seams is the product. And a competition app benefits most from one clear decision surface, four ways.

## What's next

- Release-level radar: verdicts per Jira fixVersion, aggregating every issue a release ships.
- A `read:graph:build:external` check for CI evidence when PRs and deployments are not enough.
- Subscription webhooks: post a verdict change back to the issue as a comment when a deployment fails.
