// Teamwork Graph client. Everything Atlassian's graph can do to ruin a
// demo (rate limits, silent scope omissions, HTTP 200 with an errors
// array, operation-name rejections) is handled here, in one place, so the
// readiness engine and the UI never see raw transport behavior.
//
// Documented failure modes this client is built around (from the Teamwork
// Graph docs and the field reports of Forge developers):
//   - missing/invalid operation name  -> HTTP 200 + errors array
//   - rate limiting                   -> HTTP 200 with RATE_LIMIT_EXCEEDED,
//                                        then silent empty results for a
//                                        while; we retry with backoff and
//                                        never mistake a throttle for "no
//                                        data"
//   - missing scopes                  -> rows silently omitted (no error);
//                                        the engine treats an empty result
//                                        as evidence only when
//                                        graphAvailable is true, which
//                                        requires a clean HTTP 200 with no
//                                        errors
import type { DeploymentFact, DeploymentState, PullRequestFact, PullRequestState } from './types';
import { ISSUE_CONTEXT_FIELD, ISSUE_DEPLOYMENTS_FIELD, issueContextDocument, jiraIssueAri } from './twg-queries';

// Transport boundary: runtime.ts implements this with
// api.asUser().requestTeamworkGraph(...); tests inject fakes.
export interface TwgTransport {
  query(document: string, variables: Record<string, unknown>): Promise<TwgTransportResponse>;
}

export interface TwgTransportResponse {
  status: number;
  json: unknown;
}

export interface TwgClientOptions {
  cloudId: string;
  issueId: string;
  // Requested page size; clamped to the documented maximum of 25.
  first?: number;
  retries?: number;
  delaysMs?: number[];
  sleepMs?: (ms: number) => Promise<void>;
}

export interface TwgIssueContext {
  available: boolean;
  detail?: string;
  pullRequests: PullRequestFact[];
  deployments: DeploymentFact[];
}

export const TWG_FIRST_MAX = 25;
const DEFAULT_RETRIES = 2;
const DEFAULT_DELAYS_MS = [800, 1600];
const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const rateLimitRe = /rate.?limit/i;

export async function fetchIssueContext(
  transport: TwgTransport,
  options: TwgClientOptions,
): Promise<TwgIssueContext> {
  const retries = options.retries ?? DEFAULT_RETRIES;
  const delaysMs = options.delaysMs ?? DEFAULT_DELAYS_MS;
  const sleepMs = options.sleepMs ?? defaultSleep;
  const first = Math.min(Math.max(options.first ?? TWG_FIRST_MAX, 1), TWG_FIRST_MAX);
  const ari = jiraIssueAri(options.cloudId, options.issueId);

  let lastFailure = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      const delay = delaysMs[Math.min(attempt - 1, delaysMs.length - 1)] ?? 1600;
      await sleepMs(delay);
    }
    let response: TwgTransportResponse;
    try {
      response = await transport.query(issueContextDocument(), { ari, first });
    } catch (thrown) {
      lastFailure = `graph call threw: ${truncate(thrown instanceof Error ? thrown.message : String(thrown))}`;
      continue;
    }

    if (response.status === 429) {
      lastFailure = 'rate limited by the Teamwork Graph (HTTP 429)';
      continue;
    }
    if (response.status < 200 || response.status >= 300) {
      lastFailure = `unexpected HTTP status from the Teamwork Graph: ${response.status}`;
      continue;
    }

    const parsed = parseGraphResponse(response.json);
    if (parsed.rateLimited) {
      lastFailure = 'rate limited by the Teamwork Graph (RATE_LIMIT_EXCEEDED)';
      continue;
    }
    if (parsed.errors.length > 0) {
      lastFailure = `graph reported errors: ${truncate(parsed.errors.join('; '))}`;
      continue;
    }
    if (!parsed.ok) {
      lastFailure = 'graph returned an unreadable response body';
      continue;
    }

    return {
      available: true,
      pullRequests: parsePullRequests(parsed.data, ISSUE_CONTEXT_FIELD),
      deployments: parseDeployments(parsed.data, ISSUE_DEPLOYMENTS_FIELD),
    };
  }

  return { available: false, detail: lastFailure, pullRequests: [], deployments: [] };
}

// --- Response parsing ---------------------------------------------------

interface ParsedGraphResponse {
  ok: boolean;
  rateLimited: boolean;
  errors: string[];
  data: unknown;
}

function parseGraphResponse(json: unknown): ParsedGraphResponse {
  const body = asRecord(json);
  if (!body) {
    return { ok: false, rateLimited: false, errors: [], data: null };
  }
  const errors: string[] = [];
  const errList = body['errors'];
  if (Array.isArray(errList)) {
    for (const e of errList) {
      const rec = asRecord(e);
      const message = typeof rec?.['message'] === 'string' ? rec['message'] : JSON.stringify(e);
      if (message) {
        errors.push(message);
      }
    }
  }
  return {
    ok: body['data'] !== undefined,
    rateLimited: errors.some((m) => rateLimitRe.test(m)),
    errors,
    data: body['data'],
  };
}

function connectionNodes(data: unknown, field: string): unknown[] {
  const dataRec = asRecord(data);
  const conn = asRecord(dataRec?.[field]);
  const edges = conn?.['edges'];
  if (!Array.isArray(edges)) {
    return [];
  }
  const nodes: unknown[] = [];
  for (const edge of edges) {
    const rec = asRecord(edge);
    if (rec && rec['node'] !== undefined && rec['node'] !== null) {
      nodes.push(rec['node']);
    }
  }
  return nodes;
}

export function parsePullRequests(data: unknown, field: string): PullRequestFact[] {
  return connectionNodes(data, field)
    .map((node, i) => {
      const rec = asRecord(node);
      if (!rec) {
        return null;
      }
      const title = readString(rec, 'displayName') ?? readString(rec, 'title') ?? '';
      const id = readString(rec, 'id') ?? `pr-${i}`;
      const url = readString(rec, 'url') ?? '';
      if (!title && !url) {
        return null;
      }
      const fact: PullRequestFact = {
        id,
        title: title || 'Pull request',
        url,
        // ExternalPullRequest exposes `status` (DECLINED/DRAFT/MERGED/OPEN/UNKNOWN)
        // and `lastUpdatedAt`; `state`/`updatedAt` are read as fallbacks only
        // for other connector shapes and for older fixtures.
        state: mapPullState(readString(rec, 'status') ?? readString(rec, 'state')),
        updatedAt: readString(rec, 'lastUpdatedAt') ?? readString(rec, 'updatedAt'),
      };
      return fact;
    })
    .filter((f): f is PullRequestFact => f !== null);
}

export function parseDeployments(data: unknown, field: string): DeploymentFact[] {
  return connectionNodes(data, field)
    .map((node, i) => {
      const rec = asRecord(node);
      if (!rec) {
        return null;
      }
      const title = readString(rec, 'displayName') ?? readString(rec, 'title') ?? '';
      const url = readString(rec, 'url') ?? '';
      const envRaw = rec['environment'];
      const environment =
        typeof envRaw === 'string'
          ? envRaw
          : (readString(asRecord(envRaw) ?? {}, 'displayName') ??
            readString(asRecord(envRaw) ?? {}, 'name') ??
            '');
      if (!title && !url && !environment) {
        return null;
      }
      const fact: DeploymentFact = {
        id: readString(rec, 'id') ?? `deploy-${i}`,
        title: title || (environment ? `Deployment to ${environment}` : 'Deployment'),
        url,
        environment,
        state: mapDeployState(readString(rec, 'state')),
        completedAt: readString(rec, 'lastUpdatedAt') ?? readString(rec, 'completedAt'),
      };
      return fact;
    })
    .filter((f): f is DeploymentFact => f !== null);
}

// --- State normalization -------------------------------------------------

export function mapPullState(raw?: string): PullRequestState {
  if (!raw) {
    return 'UNKNOWN';
  }
  switch (raw.trim().toUpperCase()) {
    case 'OPEN':
    case 'DRAFT':
      return 'OPEN';
    case 'MERGED':
      return 'MERGED';
    case 'DECLINED':
    case 'CLOSED':
      return 'CLOSED';
    default:
      return 'UNKNOWN';
  }
}

export function mapDeployState(raw?: string): DeploymentState {
  if (!raw) {
    return 'UNKNOWN';
  }
  switch (raw.trim().toUpperCase()) {
    case 'SUCCESSFUL':
      return 'SUCCESSFUL';
    case 'FAILED':
    case 'ROLLED_BACK':
      return 'FAILED';
    case 'IN_PROGRESS':
    case 'PENDING':
    case 'RUNNING':
      return 'IN_PROGRESS';
    case 'CANCELLED':
    case 'CANCELED':
      return 'CANCELLED';
    default:
      return 'UNKNOWN';
  }
}

// --- Small helpers --------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function readString(rec: Record<string, unknown>, key: string): string | undefined {
  const v = rec[key];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function truncate(s: string, max = 240): string {
  return s.length <= max ? s : `${s.slice(0, max)}…`;
}
