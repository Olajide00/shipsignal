// The readiness engine: a pure, deterministic function from ReadinessFacts
// to VerdictResult. No imports, no side effects, no Forge runtime - fully
// unit-testable. The verdict vocabulary is the product: the UI badge, the
// Rovo agent's answers and the MCP tool output all quote these strings.
//
// Verdict precedence (strictest wins):
//   BLOCKED      a hard evidence of failure: failed deployment, failed
//                delivery state (open PR on a done issue)
//   UNKNOWN      the Teamwork Graph was unreachable, so there is NO
//                evidence at all - we never dress up missing data as a pass
//   UNVERIFIED   the graph answered and found no deployment evidence for a
//                done issue (shipped on trust, not verified)
//   IN_PROGRESS  the issue itself is still open
//   READY        done, nothing open, at least one successful deployment
import type {
  CheckResult,
  DeploymentFact,
  PullRequestFact,
  ReadinessFacts,
  Verdict,
  VerdictResult,
} from './types';

export function computeReadiness(facts: ReadinessFacts): VerdictResult {
  const checks: CheckResult[] = [];
  const reasons: string[] = [];

  const openPulls = facts.pullRequests.filter((p) => p.state === 'OPEN');
  const unknownPulls = facts.pullRequests.filter((p) => p.state === 'UNKNOWN');
  const closedPulls = facts.pullRequests.filter((p) => p.state === 'CLOSED');
  const mergedPulls = facts.pullRequests.filter((p) => p.state === 'MERGED');

  const failedDeployments = facts.deployments.filter((d) => d.state === 'FAILED');
  const successfulDeployments = facts.deployments.filter((d) => d.state === 'SUCCESSFUL');
  const runningDeployments = facts.deployments.filter((d) => d.state === 'IN_PROGRESS');
  const cancelledDeployments = facts.deployments.filter((d) => d.state === 'CANCELLED');
  const unknownDeployments = facts.deployments.filter((d) => d.state === 'UNKNOWN');

  // --- Checks table (always rendered, in a fixed order) -----------------

  checks.push({
    id: 'pulls',
    label: 'Pull requests merged',
    result:
      openPulls.length > 0
        ? 'FAIL'
        : unknownPulls.length > 0
          ? 'WARN'
          : facts.pullRequests.length === 0
            ? 'SKIP'
            : 'PASS',
    detail:
      openPulls.length > 0
        ? `${openPulls.length} open: ${openPulls.map((p) => p.title).join(', ')}`
        : unknownPulls.length > 0
          ? `${unknownPulls.length} pull request(s) with an unreadable state`
          : facts.pullRequests.length === 0
            ? 'No pull requests linked to this issue'
            : `${mergedPulls.length} merged, ${closedPulls.length} closed without merge`,
  });

  checks.push({
    id: 'deployments',
    label: 'Deployment evidence',
    result:
      failedDeployments.length > 0
        ? 'FAIL'
        : successfulDeployments.length > 0
          ? 'PASS'
          : runningDeployments.length > 0 || cancelledDeployments.length > 0 || unknownDeployments.length > 0
            ? 'WARN'
            : 'SKIP',
    detail:
      failedDeployments.length > 0
        ? `${failedDeployments.length} failed: ${failedDeployments.map((d) => d.environment || d.title).join(', ')}`
        : successfulDeployments.length > 0
          ? `${successfulDeployments.length} successful: ${successfulDeployments
              .map((d) => d.environment || d.title)
              .join(', ')}`
          : runningDeployments.length > 0
            ? `${runningDeployments.length} still running, none successful yet`
            : cancelledDeployments.length > 0
              ? `${cancelledDeployments.length} cancelled, none successful`
              : unknownDeployments.length > 0
                ? `${unknownDeployments.length} deployment(s) with an unreadable state`
                : 'No deployments linked to this issue',
  });

  checks.push({
    id: 'issue',
    label: 'Issue status',
    result: facts.issue.statusCategory === 'DONE' ? 'PASS' : 'WARN',
    detail:
      facts.issue.statusCategory === 'DONE'
        ? `Done (${facts.issue.status})`
        : `Still ${facts.issue.status || 'in progress'} - verdicts describe delivery evidence, not approval`,
  });

  // --- Verdict ----------------------------------------------------------

  // 1. Hard evidence of failure wins over everything.
  if (failedDeployments.length > 0) {
    const where = failedDeployments.map((d) => d.environment || d.title).join(', ');
    reasons.push(`A linked deployment failed: ${where}.`);
    if (openPulls.length > 0) {
      reasons.push(`${openPulls.length} linked pull request(s) are still open.`);
    }
    return finish('BLOCKED', `No-go: a linked deployment failed (${where}).`, reasons, checks);
  }
  if (openPulls.length > 0 && facts.issue.statusCategory === 'DONE') {
    reasons.push(
      `${openPulls.length} linked pull request(s) are still open, but the issue is marked done: ${openPulls
        .map((p) => p.title)
        .join(', ')}.`,
    );
    return finish(
      'BLOCKED',
      'No-go: the issue is done but its code is not fully merged.',
      reasons,
      checks,
    );
  }

  // 2. No evidence at all: the graph was unreachable. Missing data is
  // never reported as READY - that is the point of the UNKNOWN verdict.
  if (!facts.graphAvailable) {
    reasons.push(
      facts.graphDetail
        ? `No Teamwork Graph data reached ShipSignal: ${facts.graphDetail}`
        : 'No Teamwork Graph data reached ShipSignal.',
    );
    return finish(
      'UNKNOWN',
      'Cannot judge: no cross-product evidence reached ShipSignal.',
      reasons,
      checks,
    );
  }

  // 3. Done but no deployment evidence: shipped on trust.
  if (facts.issue.statusCategory === 'DONE') {
    if (successfulDeployments.length === 0) {
      reasons.push(
        runningDeployments.length > 0
          ? 'The issue is done, but its only linked deployments are still running - no successful deployment yet.'
          : 'The issue is done, but no successful deployment is linked to it. It shipped on trust, not on verified evidence.',
      );
      if (unknownPulls.length > 0) {
        reasons.push(
          `${unknownPulls.length} linked pull request(s) had a state the connector did not expose; treat the merge state as unconfirmed.`,
        );
      }
      return finish(
        'UNVERIFIED',
        'Done, but no successful deployment backs it yet.',
        reasons,
        checks,
      );
    }
    reasons.push(
      `${successfulDeployments.length} linked deployment(s) succeeded: ${successfulDeployments
        .map((d) => d.environment || d.title)
        .join(', ')}.`,
    );
    if (unknownPulls.length > 0) {
      reasons.push(
        `${unknownPulls.length} linked pull request(s) had a state the connector did not expose; treat the merge state as unconfirmed.`,
      );
    }
    return finish('READY', 'Done, fully merged, deployed successfully.', reasons, checks);
  }

  // 4. The issue is still open: report evidence honestly, without
  // pretending an open issue can be READY.
  if (openPulls.length > 0) {
    reasons.push(`Work is in flight: ${openPulls.map((p) => p.title).join(', ')}.`);
  } else if (closedPulls.length > 0 && mergedPulls.length === 0) {
    reasons.push('Linked pull requests were closed without merging; check whether the work moved elsewhere.');
  }
  if (successfulDeployments.length > 0) {
    reasons.push(
      `${successfulDeployments.length} linked deployment(s) already succeeded while the issue is still open.`,
    );
  }
  if (reasons.length === 0) {
    reasons.push('The issue is open and the graph links no pull requests or deployments to it yet.');
  }
  return finish('IN_PROGRESS', 'The issue is still in progress.', reasons, checks);
}

function finish(
  verdict: Verdict,
  headline: string,
  reasons: string[],
  checks: CheckResult[],
): VerdictResult {
  return { verdict, headline, reasons, checks };
}

// Strictness ranking used by the project radar to aggregate verdicts.
// BLOCKED first; UNKNOWN second (no evidence is worse than unfinished);
// READY last.
const VERDICT_RANK: Record<Verdict, number> = {
  BLOCKED: 0,
  UNKNOWN: 1,
  UNVERIFIED: 2,
  IN_PROGRESS: 3,
  READY: 4,
};

export function strictestVerdict(verdicts: Verdict[]): Verdict {
  let best: Verdict = 'READY';
  for (const v of verdicts) {
    if (VERDICT_RANK[v] < VERDICT_RANK[best]) {
      best = v;
    }
  }
  return best;
}

// Convenience: an empty facts object for "we could not even read the
// issue" paths, so every caller produces a well-formed verdict.
export function unknownFacts(issueKey: string, detail: string): ReadinessFacts {
  return {
    issue: { key: issueKey, id: '', summary: '', status: '', statusCategory: 'UNKNOWN' },
    pullRequests: [],
    deployments: [],
    graphAvailable: false,
    graphDetail: detail,
  };
}
