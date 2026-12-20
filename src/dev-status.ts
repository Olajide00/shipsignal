// Fallback evidence source: Jira's own development summary, the data behind
// the "Development" panel on an issue. It is read from the issue's
// Development custom field (the field id differs per site, e.g.
// customfield_10000, so it is found by content). Forge apps cannot call the
// internal /rest/dev-status endpoint ("Authentication Required"), but they
// can read issue fields with read:jira-work. The Teamwork Graph is the preferred
// source, but on some sites it lists a link whose details it cannot hydrate
// (edges[n].node comes back null), and it lags behind Jira for new data.
// The read is read-only, and one call covers pull requests and deployments
// for every connected provider. The field value is a text blob whose
// `json={"cachedValue":{"summary":{...}}}` part holds the structure below.
// The cache may be marked stale; it is still Jira's own record.
//
// Shape (observed on a live site with GitHub for Atlassian):
//   summary.pullrequest.overall        { count, state: OPEN|MERGED|DECLINED }
//   summary.deployment-environment.overall
//                                       { count, successfulCount,
//                                         topEnvironments: [{ title, status,
//                                         lastUpdated }] }
// Anything unexpected is treated as "no evidence", never as success.
import type { JiraTransport } from './jira';
import type { DeploymentFact, DeploymentState, PullRequestFact, PullRequestState } from './types';

export interface DevStatusResult {
  // true only when Jira answered with a well-formed summary object.
  ok: boolean;
  detail?: string;
  pullRequests: PullRequestFact[];
  deployments: DeploymentFact[];
}

export async function fetchDevStatus(jira: JiraTransport, issueId: string): Promise<DevStatusResult> {
  const none = (detail: string): DevStatusResult => ({ ok: false, detail, pullRequests: [], deployments: [] });
  // The id lands in a URL: digits only.
  if (!/^\d{1,20}$/.test(issueId)) {
    return none('no numeric issue id for the development summary');
  }
  let response: { status: number; json: unknown };
  try {
    response = await jira.request(`/rest/api/3/issue/${issueId}?fields=*all`);
  } catch (thrown) {
    return none(`development field call threw: ${thrown instanceof Error ? thrown.message : String(thrown)}`);
  }
  if (response.status < 200 || response.status >= 300) {
    return none(`development field read returned HTTP ${response.status}`);
  }
  const fields = asRecord(asRecord(response.json)?.['fields']);
  if (!fields) {
    return none('issue had no fields object');
  }
  const summary = findDevSummary(fields);
  if (!summary) {
    return none('no Development field with a summary was found on the issue');
  }
  return {
    ok: true,
    pullRequests: parseSummaryPullRequests(summary),
    deployments: parseSummaryDeployments(summary),
  };
}

// Finds the Development field by content and returns its summary object.
export function findDevSummary(fields: Record<string, unknown>): Record<string, unknown> | undefined {
  for (const value of Object.values(fields)) {
    if (typeof value !== 'string' || !value.includes('"cachedValue"')) {
      continue;
    }
    const start = value.indexOf('json={');
    if (start < 0) {
      continue;
    }
    const jsonText = balancedObject(value, start + 'json='.length);
    if (jsonText === undefined) {
      continue;
    }
    try {
      const parsed = asRecord(JSON.parse(jsonText));
      const summary = asRecord(asRecord(parsed?.['cachedValue'])?.['summary']);
      if (summary) {
        return summary;
      }
    } catch {
      // not valid JSON: keep looking
    }
  }
  return undefined;
}

// Returns the balanced {...} starting at `from`, honouring JSON strings.
function balancedObject(text: string, from: number): string | undefined {
  let depth = 0;
  let inString = false;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(from, i + 1);
      }
    }
  }
  return undefined;
}

export function parseSummaryPullRequests(summary: Record<string, unknown>): PullRequestFact[] {
  const overall = asRecord(asRecord(summary['pullrequest'])?.['overall']);
  const count = typeof overall?.['count'] === 'number' ? overall['count'] : 0;
  if (!overall || count <= 0) {
    return [];
  }
  // The summary aggregates: OPEN means at least one pull request is still
  // open, which is exactly what the readiness check needs to know.
  const raw = typeof overall['state'] === 'string' ? overall['state'] : '';
  const open = overall['open'] === true;
  return [
    {
      id: 'dev-summary-pr',
      title: `${count} linked pull request${count === 1 ? '' : 's'}`,
      url: '',
      state: open ? 'OPEN' : mapPrState(raw),
      updatedAt: typeof overall['lastUpdated'] === 'string' ? overall['lastUpdated'] : undefined,
    },
  ];
}

export function parseSummaryDeployments(summary: Record<string, unknown>): DeploymentFact[] {
  const overall = asRecord(asRecord(summary['deployment-environment'])?.['overall']);
  const count = typeof overall?.['count'] === 'number' ? overall['count'] : 0;
  if (!overall || count <= 0) {
    return [];
  }
  const tops = Array.isArray(overall['topEnvironments']) ? overall['topEnvironments'] : [];
  const facts: DeploymentFact[] = [];
  tops.forEach((entry, i) => {
    const rec = asRecord(entry);
    if (!rec) {
      return;
    }
    const environment = typeof rec['title'] === 'string' ? rec['title'] : '';
    facts.push({
      id: `dev-summary-deploy-${i}`,
      title: environment ? `Deployment to ${environment}` : 'Deployment',
      url: '',
      environment,
      state: mapDeployStatus(typeof rec['status'] === 'string' ? rec['status'] : ''),
      completedAt: typeof rec['lastUpdated'] === 'string' ? rec['lastUpdated'] : undefined,
    });
  });
  if (facts.length === 0) {
    // Deployments exist but no environment detail came back: say so with
    // UNKNOWN, never SUCCESSFUL.
    facts.push({
      id: 'dev-summary-deploy-0',
      title: 'Deployment',
      url: '',
      environment: '',
      state: 'UNKNOWN',
    });
  }
  return facts;
}

function mapPrState(raw: string): PullRequestState {
  switch (raw.toUpperCase()) {
    case 'OPEN':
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

function mapDeployStatus(raw: string): DeploymentState {
  const s = raw.toUpperCase();
  if (s === 'DEPLOYED' || s === 'SUCCESSFUL' || s === 'SUCCESS') {
    return 'SUCCESSFUL';
  }
  if (/FAIL|ROLL|ERROR|NOT_DEPLOYED/.test(s)) {
    return 'FAILED';
  }
  if (/PROGRESS|PENDING|RUNNING|QUEUED|DEPLOYING/.test(s)) {
    return 'IN_PROGRESS';
  }
  if (/CANCEL|ABORT/.test(s)) {
    return 'CANCELLED';
  }
  return 'UNKNOWN';
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
