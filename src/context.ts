// Fact gathering: turns one issue key (or one project key) into the
// ReadinessFacts / RadarSummary / BlockerList the resolver and the Rovo
// actions return. This is the only layer that calls both clients; it is
// dependency-injected and therefore fully testable.
import { computeReadiness, strictestVerdict, unknownFacts } from './readiness';
import { fetchIssue, fetchProjectIssues, JiraRequestError, type JiraTransport } from './jira';
import { fetchDevStatus } from './dev-status';
import { fetchIssueContext, type TwgIssueContext, type TwgTransport } from './teamwork-graph';
import type {
  Blocker,
  EvidenceSource,
  BlockerList,
  RadarEntry,
  RadarSummary,
  ReadinessFacts,
  Verdict,
  VerdictResult,
} from './types';

export interface SignalDeps {
  jira: JiraTransport;
  twg: TwgTransport;
}

// The radar scans issues one by one against the Teamwork Graph. The window
// keeps a single invocation inside the resolver time budget and comfortably
// under the graph's rate limits (one call per issue). Raise it in code if
// your invocation budget allows; 25 is the hard cap because Jira's search
// endpoint pages in the same steps.
export const RADAR_DEFAULT_WINDOW = 8;
export const RADAR_MAX_WINDOW = 25;

export interface RadarResult {
  summary: RadarSummary;
  blockers: Blocker[];
}

export async function computeIssueReadiness(
  deps: SignalDeps,
  issueKey: string,
  cloudId?: string,
): Promise<{ readiness: VerdictResult; facts: ReadinessFacts }> {
  let facts: ReadinessFacts;
  try {
    const issue = await fetchIssue(deps.jira, issueKey);
    let evidenceSource: EvidenceSource = 'teamwork-graph';
    let context: TwgIssueContext = cloudId
      ? await fetchIssueContext(deps.twg, { cloudId, issueId: issue.id })
      : {
          available: false,
          detail: 'no cloud id was available for this site, so the Teamwork Graph could not be queried',
          pullRequests: [],
          deployments: [],
        };
    // The graph is the preferred source. When it errors, or answers with
    // nothing (it can lag behind Jira or list links it cannot hydrate),
    // ask Jira's own development summary - the data behind the issue's
    // Development panel. A clean answer from Jira is real evidence even
    // when it says "nothing linked", so it also clears graphAvailable.
    if (!context.available || (context.pullRequests.length === 0 && context.deployments.length === 0)) {
      const dev = await fetchDevStatus(deps.jira, issue.id);
      if (dev.ok && (!context.available || dev.pullRequests.length > 0 || dev.deployments.length > 0)) {
        context = { available: true, pullRequests: dev.pullRequests, deployments: dev.deployments };
        evidenceSource = 'jira-development';
      } else if (!dev.ok && !context.available) {
        // Both sources failed: say why for each, so the cause is visible
        // on screen instead of only the first failure.
        context = {
          ...context,
          detail: `Jira development summary failed (${dev.detail ?? 'unknown'}); ${context.detail ?? 'graph unavailable'}`,
        };
      }
    }
    facts = {
      issue,
      pullRequests: context.pullRequests,
      deployments: context.deployments,
      graphAvailable: context.available,
      graphDetail: context.detail,
      evidenceSource,
    };
  } catch (thrown) {
    const detail =
      thrown instanceof JiraRequestError
        ? thrown.message
        : `could not read issue ${issueKey}: ${thrown instanceof Error ? thrown.message : String(thrown)}`;
    facts = unknownFacts(issueKey, detail);
  }
  return { readiness: computeReadiness(facts), facts };
}

export async function buildRadar(
  deps: SignalDeps,
  projectKey: string,
  window: number = RADAR_DEFAULT_WINDOW,
  cloudId?: string,
): Promise<RadarResult> {
  const w = Math.min(Math.max(window, 1), RADAR_MAX_WINDOW);
  const issues = await fetchProjectIssues(deps.jira, projectKey, w);

  const entries: RadarEntry[] = [];
  const factsByKey = new Map<string, ReadinessFacts>();
  const counts: Record<Verdict, number> = {
    READY: 0,
    BLOCKED: 0,
    UNVERIFIED: 0,
    IN_PROGRESS: 0,
    UNKNOWN: 0,
  };

  for (const issue of issues) {
    // Sequential on purpose: one graph call per issue keeps the scan
    // inside the graph's rate limits (which degrade silently, see
    // teamwork-graph.ts).
    const { readiness, facts } = await computeIssueReadiness(deps, issue.key, cloudId);
    factsByKey.set(issue.key, facts);
    counts[readiness.verdict] += 1;
    entries.push({
      issueKey: issue.key,
      summary: issue.summary,
      status: issue.status,
      statusCategory: issue.statusCategory,
      verdict: readiness.verdict,
      headline: readiness.headline,
      reasons: readiness.reasons,
    });
  }

  const blockers: Blocker[] = [];
  for (const entry of entries) {
    if (entry.verdict !== 'BLOCKED') {
      continue;
    }
    const facts = factsByKey.get(entry.issueKey);
    const evidence: string[] = [];
    if (facts) {
      for (const pr of facts.pullRequests) {
        if (pr.state === 'OPEN' && pr.url) {
          evidence.push(pr.url);
        }
      }
      for (const d of facts.deployments) {
        if (d.state === 'FAILED' && d.url) {
          evidence.push(d.url);
        }
      }
    }
    blockers.push({
      issueKey: entry.issueKey,
      summary: entry.summary,
      verdict: entry.verdict,
      reasons: entry.reasons,
      evidence,
    });
  }

  return {
    summary: {
      issues: entries,
      counts,
      // An empty window cannot be READY - nothing was judged. UNKNOWN says
      // "no evidence" honestly, like every other no-data path.
      aggregate: entries.length > 0 ? strictestVerdict(entries.map((e) => e.verdict)) : 'UNKNOWN',
      scannedAt: new Date().toISOString(),
      scanned: entries.length,
      window: w,
    },
    blockers,
  };
}
