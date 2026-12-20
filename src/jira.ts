// Jira REST client (read-only). Transport boundary mirrors
// teamwork-graph.ts: runtime.ts implements it with api.asUser().requestJira
// (...), tests inject fakes.
import type { IssueFact, StatusCategory } from './types';

export interface JiraTransport {
  request(
    path: string,
    init?: { method?: string; body?: unknown },
  ): Promise<{ status: number; json: unknown }>;
}

const ISSUE_FIELDS = ['summary', 'status'].join(',');
const SEARCH_FIELDS = ['summary', 'status'].join(',');

// A project key is 1-255 chars of ASCII letters, digits and underscores
// starting with a letter. Validating before it lands in a JQL string keeps
// the search query a fixed shape (keys cannot contain spaces, so the JQL
// cannot be reshaped by input).
export function isValidProjectKey(projectKey: string): boolean {
  return /^[A-Z][A-Z0-9_]{0,254}$/.test(projectKey);
}

export function isValidIssueKey(issueKey: string): boolean {
  return /^[A-Z][A-Z0-9_]*-\d{1,20}$/.test(issueKey);
}

export class JiraRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'JiraRequestError';
    this.status = status;
  }
}

export async function fetchIssue(jira: JiraTransport, issueKey: string): Promise<IssueFact> {
  // Re-checked here, at the last boundary before the path is built, even
  // though callers validate earlier: the REST path shape must be fixed.
  if (!isValidIssueKey(issueKey)) {
    throw new JiraRequestError(`not a Jira issue key: ${issueKey}`, 400);
  }
  const response = await jira.request(
    `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${ISSUE_FIELDS}`,
  );
  if (response.status === 404) {
    throw new JiraRequestError(`issue ${issueKey} not found on this site`, 404);
  }
  if (response.status < 200 || response.status >= 300) {
    throw new JiraRequestError(`Jira returned HTTP ${response.status} for issue ${issueKey}`, response.status);
  }
  const body = asRecord(response.json);
  const fields = asRecord(body?.['fields']);
  const status = asRecord(fields?.['status']);
  const statusCategory = asRecord(status?.['statusCategory']);
  return {
    key: typeof body?.['key'] === 'string' ? body['key'] : issueKey,
    id: typeof body?.['id'] === 'string' ? body['id'] : '',
    summary: typeof fields?.['summary'] === 'string' ? fields['summary'] : '',
    status: typeof status?.['name'] === 'string' ? status['name'] : '',
    statusCategory: mapStatusCategory(
      typeof statusCategory?.['key'] === 'string' ? statusCategory['key'] : '',
    ),
  };
}

// The project radar window: the most recently updated issues of a project.
// Uses POST /rest/api/3/search/jql (the GET /search endpoint is deprecated).
export async function fetchProjectIssues(
  jira: JiraTransport,
  projectKey: string,
  window: number,
): Promise<IssueFact[]> {
  const response = await jira.request('/rest/api/3/search/jql', {
    method: 'POST',
    body: {
      jql: `project = ${projectKey} ORDER BY updated DESC`,
      fields: SEARCH_FIELDS.split(','),
      maxResults: window,
    },
  });
  if (response.status === 400) {
    throw new JiraRequestError(
      `Jira rejected the search for project ${projectKey} (does the project exist on this site?)`,
      400,
    );
  }
  if (response.status < 200 || response.status >= 300) {
    throw new JiraRequestError(
      `Jira returned HTTP ${response.status} while searching project ${projectKey}`,
      response.status,
    );
  }
  const body = asRecord(response.json);
  const list = body?.['issues'];
  if (!Array.isArray(list)) {
    return [];
  }
  const facts: IssueFact[] = [];
  for (const raw of list) {
    const rec = asRecord(raw);
    const fields = asRecord(rec?.['fields']);
    const status = asRecord(fields?.['status']);
    const statusCategory = asRecord(status?.['statusCategory']);
    facts.push({
      key: typeof rec?.['key'] === 'string' ? rec['key'] : '',
      id: typeof rec?.['id'] === 'string' ? rec['id'] : '',
      summary: typeof fields?.['summary'] === 'string' ? fields['summary'] : '',
      status: typeof status?.['name'] === 'string' ? status['name'] : '',
      statusCategory: mapStatusCategory(
        typeof statusCategory?.['key'] === 'string' ? statusCategory['key'] : '',
      ),
    });
  }
  return facts.filter((f) => f.key !== '');
}

export function mapStatusCategory(raw: string): StatusCategory {
  switch (raw.trim().toUpperCase()) {
    case 'TO_DO':
    case 'TO DO':
      return 'TO_DO';
    case 'IN_PROGRESS':
    case 'IN PROGRESS':
      return 'IN_PROGRESS';
    case 'DONE':
      return 'DONE';
    default:
      return 'UNKNOWN';
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}
