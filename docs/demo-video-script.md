# Demo video script — ShipSignal (target 4:15, hard cap 5:00)

One presenter, screen recording, no slides except the closing card. Every scene shows the product doing something; the judging rubric rewards seeing the app work. Record at 1440p, zoom to 100% in the Jira tabs so text is readable.

| # | Time | On screen | Script |
| --- | --- | --- | --- |
| 1 | 0:00–0:20 | Jira board with a "Done" column | "This team's board says everything is done. But 'done' is a ticket state — it doesn't tell you whether the code actually merged or the deployment actually went green. ShipSignal answers the question Jira can't: can we ship?" |
| 2 | 0:20–1:10 | Open an issue, ShipSignal panel in the right sidebar | "Every issue gets a ShipSignal panel. This one is marked done — and the verdict is Ready to ship: one successful deployment to production, no open pull requests. The checks table shows the three rows behind the verdict, and the evidence links straight to the PR and the deployment." |
| 3 | 1:10–1:55 | Open the failing issue | "Now this issue. Also done — but the verdict is No-go. A linked deployment to production failed, and ShipSignal names the environment. This is a hard stop, not a suggestion." |
| 4 | 1:55–2:30 | Open an issue done but with no deployments | "Third case: done, code merged, but the graph links no deployment at all. ShipSignal refuses to call that ready — the verdict is Unverified: shipped on trust, not on evidence." |
| 5 | 2:30–3:15 | Project page → ShipSignal Radar | "The project radar rolls all of this up: the most recently updated issues with their verdicts, counts per verdict, and an aggregate banner — hard blockers present. The blockers list below carries the exact reasons and evidence links, so it's actionable in standup." |
| 6 | 3:15–4:00 | Rovo chat → ShipSignal agent | "And because the same engine backs a Rovo agent, you never have to leave chat. Ask: is WEB-123 ready to ship? The agent calls the tool, quotes the verdict word first, then the reasons verbatim. Ask what's blocking the project and it lists the blockers." |
| 7 | 4:00–4:15 | Closing card | "ShipSignal. Deterministic verdicts, honest about missing evidence, available as an issue panel, a project radar, a Rovo agent, and an MCP server. Built for Codegeist 2026." |

## Shot list / preparation

1. Demo site seeded per DEPLOY.md §4: one READY issue (merged PR + successful deployment), one BLOCKED (failed deployment), one UNVERIFIED (done, no deployments), plus 4–5 ordinary issues for the radar window.
2. Scenes 2–4: full-page Jira screenshots cropped to the panel; use `Re-scan` after opening each panel so the "Verified HH:MM:SS" stamp is visible.
3. Scene 5: scroll the radar slowly enough for the counts row to register; hover nothing.
4. Scene 6: type the question live (don't paste) — watching the agent pick the tool is part of the demo; if the reply is slow, cut the wait in edit and keep the typed input visible.
5. Voiceover recorded separately; keep sentences under 15 words; no background music.
