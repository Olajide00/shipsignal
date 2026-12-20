# Demo video script — ShipSignal (target 3:45, hard cap 5:00)

One presenter, screen recording of the real app, no slides. Speak plainly and say only what is on screen. Record at 100% browser zoom so text is readable. Upload to YouTube (unlisted or public) and paste the link into Devpost.

Before recording: open **KAN-1** and **KAN-2** once on each site so Jira refreshes its Development data, then click **Re-scan** in the panel so the "Verified" time is current.

| # | Time | On screen | Script |
| --- | --- | --- | --- |
| 1 | 0:00–0:20 | Main site board: KAN-1 in Done, KAN-2 in To Do | "Jira tells you if a ticket is done. It does not tell you if it actually shipped. ShipSignal answers: can we ship this? It reads the pull requests and deployments linked to each issue and gives one clear verdict." |
| 2 | 0:20–1:00 | KAN-1 → ShipSignal panel (Apps button next to the title) | "KAN-1 is done. ShipSignal says Ready to ship: the pull request is merged and one deployment to production succeeded. The checks table shows the three facts behind the verdict, and the evidence links to GitHub." |
| 3 | 1:00–1:45 | KAN-2 → ShipSignal panel; point at the footer | "KAN-2 is a broken build. ShipSignal says No-go: a linked deployment to production failed. Notice the issue is still To Do and that is also flagged. At the bottom the app tells you where the evidence came from — here, Jira's own Development data." |
| 4 | 1:45–2:15 | Project page → ShipSignal Radar | "The project radar rolls it up: counts per verdict, an overall blocked banner, and the blockers with their reasons. This is what you check before a release." |
| 5 | 2:15–3:15 | Demo site → Ask Rovo → pick ShipSignal → type the questions | "The same engine is a Rovo agent. I pick ShipSignal and ask: is KAN-1 ready to ship? It answers Ready with the reasons. Now: what is blocking this project? It lists KAN-2 and the failed deployment." |
| 6 | 3:15–3:40 | Back to a panel footer, then the Devpost install link page | "I tried the Teamwork Graph first, but on my site it returned empty nodes, so ShipSignal falls back to Jira's own Development data and says so on screen. If neither source has data, it says Unknown and never pretends. You can install it from the link on Devpost." |
| 7 | 3:40–3:45 | Closing frame (repo URL on screen) | "ShipSignal. Built for Codegeist 2026." |

## Notes

- Scene 5: type the questions live (don't paste). If the reply is slow, cut the wait in editing but keep the typed question visible.
- Do not show the install link's signature in full on screen; a quick scroll past is fine.
- Say honestly that the Rovo scene is on an Atlassian Forge demo site (Rovo is not enabled on every site). One sentence is enough.
- No background music. Keep sentences short.
