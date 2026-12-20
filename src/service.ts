// Service layer: input validation and orchestration shared by the UI
// resolver, the Rovo agent actions and the MCP tools. All three entry
// points produce identical answers for identical input - one code path,
// three surfaces.
import { buildRadar, computeIssueReadiness, RADAR_MAX_WINDOW, type SignalDeps } from './context';
import { isValidIssueKey, isValidProjectKey } from './jira';
import type {
  BlockersResponse,
  IssueReadinessResponse,
  ProjectRadarResponse,
  ResolverError,
  Verdict,
} from './types';

type ServiceResult<T> = T | ResolverError;

// --- Input coercion -------------------------------------------------------

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

// cloudId priority: explicit argument > invocation context > undefined.
// The invocation context carries the site id for both UI invocations and
// Rovo action executions.
export function pickCloudId(a?: unknown, context?: unknown): string | undefined {
  const fromArg = str(a);
  if (fromArg) {
    return fromArg;
  }
  if (typeof context === 'object' && context !== null) {
    const rec = context as Record<string, unknown>;
    return str(rec['cloudId']);
  }
  return undefined;
}

function invalid(error: string, detail?: string): ResolverError {
  return { error, detail };
}

// --- Operations ------------------------------------------------------------

export async function getIssueReadiness(
  deps: SignalDeps,
  rawIssueKey: unknown,
  rawCloudId: unknown,
  context?: unknown,
): Promise<ServiceResult<IssueReadinessResponse>> {
  const issueKey = str(rawIssueKey)?.toUpperCase();
  if (!issueKey) {
    return invalid('missing issueKey', 'Pass a Jira issue key such as WEB-123.');
  }
  if (!isValidIssueKey(issueKey)) {
    return invalid(
      `not a Jira issue key: ${issueKey}`,
      'ShipSignal expects the PROJECT-NUMBER form, for example WEB-123.',
    );
  }
  const cloudId = pickCloudId(rawCloudId, context);
  const { readiness, facts } = await computeIssueReadiness(deps, issueKey, cloudId);
  return {
    verdict: readiness.verdict,
    headline: readiness.headline,
    reasons: readiness.reasons,
    checks: readiness.checks,
    issue: facts.issue,
    pullRequests: facts.pullRequests,
    deployments: facts.deployments,
    graphAvailable: facts.graphAvailable,
    graphDetail: facts.graphDetail,
    evidenceSource: facts.evidenceSource,
    generatedAt: new Date().toISOString(),
  };
}

export async function getProjectRadar(
  deps: SignalDeps,
  rawProjectKey: unknown,
  rawCloudId: unknown,
  rawWindow: unknown,
  context?: unknown,
): Promise<ServiceResult<ProjectRadarResponse>> {
  const projectKey = str(rawProjectKey)?.toUpperCase();
  if (!projectKey) {
    return invalid('missing projectKey', 'Pass a Jira project key such as WEB.');
  }
  if (!isValidProjectKey(projectKey)) {
    return invalid(`not a Jira project key: ${projectKey}`);
  }
  const window = clampWindow(rawWindow);
  const cloudId = pickCloudId(rawCloudId, context);
  try {
    return await buildRadar(deps, projectKey, window, cloudId);
  } catch (thrown) {
    return invalid(
      `could not build the radar for ${projectKey}`,
      thrown instanceof Error ? thrown.message : String(thrown),
    );
  }
}

export async function listReleaseBlockers(
  deps: SignalDeps,
  rawProjectKey: unknown,
  rawCloudId: unknown,
  rawWindow: unknown,
  context?: unknown,
): Promise<ServiceResult<BlockersResponse>> {
  const result = await getProjectRadar(deps, rawProjectKey, rawCloudId, rawWindow, context);
  if ('error' in result) {
    return result;
  }
  return {
    blockers: result.blockers,
    counts: result.summary.counts,
    aggregate: result.summary.aggregate,
    scanned: result.summary.scanned,
    window: result.summary.window,
    scannedAt: result.summary.scannedAt,
  };
}

function clampWindow(rawWindow: unknown): number {
  if (typeof rawWindow !== 'number' || !Number.isInteger(rawWindow) || rawWindow < 1) {
    return 8;
  }
  return Math.min(rawWindow, RADAR_MAX_WINDOW);
}

// Aggregation helper the UI uses for the radar's one-glance banner; kept
// here so frontend and backend agree on the ranking without importing the
// engine twice.
export function aggregateLabel(verdict: Verdict): string {
  switch (verdict) {
    case 'READY':
      return 'All clear in the scanned window.';
    case 'IN_PROGRESS':
      return 'Work in flight, nothing blocked.';
    case 'UNVERIFIED':
      return 'Shipped on trust - deployment evidence is missing.';
    case 'UNKNOWN':
      return 'No graph evidence reached ShipSignal.';
    case 'BLOCKED':
      return 'Hard blockers present - resolve before shipping.';
  }
}
