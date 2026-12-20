// Shared types for ShipSignal. The readiness engine (readiness.ts) and both
// clients (jira.ts, teamwork-graph.ts) speak only in these terms, so every
// layer can be tested without Forge's runtime.

// The five verdicts the readiness engine can emit. They are part of the
// product surface (UI badge, agent answers, MCP tool output) - never rename
// them without updating manifest prompts and docs.
export type Verdict = 'READY' | 'BLOCKED' | 'UNVERIFIED' | 'IN_PROGRESS' | 'UNKNOWN';

// Normalized pull-request state. External connectors (GitHub, Bitbucket,
// GitLab) expose different vocabularies; teamwork-graph.ts maps their raw
// strings onto this union before the engine ever sees them.
export type PullRequestState = 'OPEN' | 'MERGED' | 'CLOSED' | 'UNKNOWN';

// Normalized deployment state.
export type DeploymentState = 'SUCCESSFUL' | 'FAILED' | 'IN_PROGRESS' | 'CANCELLED' | 'UNKNOWN';

// Jira status category, from the REST API's statusCategory field.
export type StatusCategory = 'TO_DO' | 'IN_PROGRESS' | 'DONE' | 'UNKNOWN';

export interface PullRequestFact {
  // Connector-local id or url fragment; used for dedup and logging only.
  id: string;
  title: string;
  url: string;
  state: PullRequestState;
  updatedAt?: string;
}

export interface DeploymentFact {
  id: string;
  title: string;
  url: string;
  environment: string;
  state: DeploymentState;
  completedAt?: string;
}

export interface IssueFact {
  key: string;
  // Jira's internal issue id; used to build the issue ARI for the
  // Teamwork Graph. Empty string when unknown.
  id: string;
  summary: string;
  status: string;
  statusCategory: StatusCategory;
}

// Everything the engine needs. The engine is a pure function over this
// shape; clients are responsible for gathering it and for the one flag
// that separates "the graph answered" from "the graph was unreachable".
export interface ReadinessFacts {
  issue: IssueFact;
  pullRequests: PullRequestFact[];
  deployments: DeploymentFact[];
  // false means the Teamwork Graph did not return usable data (error,
  // rate limit, missing scope, no connector); true means the call landed,
  // even if it found zero linked entities.
  graphAvailable: boolean;
  // When graphAvailable is false: a one-line, human-readable cause. This
  // line is quoted verbatim in the UI and by the agent, so it must never
  // contain secrets or raw stack traces.
  graphDetail?: string;
  // Where the evidence actually came from. 'jira-development' means the
  // Teamwork Graph did not answer usably and Jira's own Development data
  // was used instead; the UI says so rather than claiming the graph.
  evidenceSource?: EvidenceSource;
}

export type EvidenceSource = 'teamwork-graph' | 'jira-development';

export type CheckResultState = 'PASS' | 'FAIL' | 'WARN' | 'SKIP';

export interface CheckResult {
  id: string;
  label: string;
  result: CheckResultState;
  detail: string;
}

export interface VerdictResult {
  verdict: Verdict;
  // One sentence, written to be shown as a badge tooltip and quoted first
  // by the agent.
  headline: string;
  // Ordered, human-readable reasons backing the verdict. Each reason is a
  // full sentence; agents quote them verbatim.
  reasons: string[];
  checks: CheckResult[];
}

// Aggregated radar entry for one issue, as returned by the resolver to the
// UI and the agent tools.
export interface RadarEntry {
  issueKey: string;
  summary: string;
  status: string;
  statusCategory: StatusCategory;
  verdict: Verdict;
  headline: string;
  reasons: string[];
}

export interface RadarSummary {
  issues: RadarEntry[];
  counts: Record<Verdict, number>;
  // The strictest verdict present in the window, for one-glance answers.
  // Ranking: BLOCKED > UNKNOWN > UNVERIFIED > IN_PROGRESS > READY.
  aggregate: Verdict;
  scannedAt: string;
  // How many issues the radar window covers and how many were asked for;
  // the window is capped so a project radar stays inside resolver time.
  scanned: number;
  window: number;
}

export interface Blocker {
  issueKey: string;
  summary: string;
  verdict: Verdict;
  reasons: string[];
  evidence: string[];
}

export interface BlockerList {
  blockers: Blocker[];
  scannedAt: string;
  scanned: number;
  window: number;
}

// Structured error the resolver returns to the UI instead of throwing, so
// the frontend can render a specific failure instead of a spinner forever.
export interface ResolverError {
  error: string;
  detail?: string;
}

export function isResolverError(value: unknown): value is ResolverError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { error?: unknown }).error === 'string'
  );
}

// --- Service responses (resolver + rovo actions + MCP tools share them) --

export interface IssueReadinessResponse {
  verdict: Verdict;
  headline: string;
  reasons: string[];
  checks: CheckResult[];
  issue: IssueFact;
  pullRequests: PullRequestFact[];
  deployments: DeploymentFact[];
  graphAvailable: boolean;
  graphDetail?: string;
  evidenceSource?: EvidenceSource;
  generatedAt: string;
}

export interface ProjectRadarResponse {
  summary: RadarSummary;
  blockers: Blocker[];
}

export interface BlockersResponse {
  blockers: Blocker[];
  counts: Record<Verdict, number>;
  aggregate: Verdict;
  scanned: number;
  window: number;
  scannedAt: string;
}
