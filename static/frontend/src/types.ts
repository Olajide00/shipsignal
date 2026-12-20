// The response contract, mirrored from the backend's src/types.ts (the
// frontend has its own npm root, so it keeps a local copy; backend tests
// and this file must stay in sync - any change to a resolver response
// updates both).
export type Verdict = 'READY' | 'BLOCKED' | 'UNVERIFIED' | 'IN_PROGRESS' | 'UNKNOWN';

export type CheckResultState = 'PASS' | 'FAIL' | 'WARN' | 'SKIP';

export interface CheckResult {
  id: string;
  label: string;
  result: CheckResultState;
  detail: string;
}

export interface PullRequestFact {
  id: string;
  title: string;
  url: string;
  state: 'OPEN' | 'MERGED' | 'CLOSED' | 'UNKNOWN';
  updatedAt?: string;
}

export interface DeploymentFact {
  id: string;
  title: string;
  url: string;
  environment: string;
  state: 'SUCCESSFUL' | 'FAILED' | 'IN_PROGRESS' | 'CANCELLED' | 'UNKNOWN';
  completedAt?: string;
}

export interface IssueFact {
  key: string;
  id: string;
  summary: string;
  status: string;
  statusCategory: 'TO_DO' | 'IN_PROGRESS' | 'DONE' | 'UNKNOWN';
}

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
  evidenceSource?: 'teamwork-graph' | 'jira-development';
  generatedAt: string;
}

export interface RadarEntry {
  issueKey: string;
  summary: string;
  status: string;
  statusCategory: 'TO_DO' | 'IN_PROGRESS' | 'DONE' | 'UNKNOWN';
  verdict: Verdict;
  headline: string;
  reasons: string[];
}

export interface RadarSummary {
  issues: RadarEntry[];
  counts: Record<Verdict, number>;
  aggregate: Verdict;
  scannedAt: string;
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

export interface ProjectRadarResponse {
  summary: RadarSummary;
  blockers: Blocker[];
}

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

export const VERDICTS: Verdict[] = ['READY', 'BLOCKED', 'UNVERIFIED', 'IN_PROGRESS', 'UNKNOWN'];
