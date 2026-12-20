import { describe, expect, it } from 'vitest';
import { computeIssueReadiness } from './context';
import { fetchDevStatus } from './dev-status';
import type { JiraTransport } from './jira';
import type { TwgTransport } from './teamwork-graph';

// Real response captured from a live site (GitHub for Atlassian).
const LIVE_SUMMARY = {
  errors: [],
  configErrors: [],
  summary: {
    pullrequest: {
      overall: { count: 1, lastUpdated: '2026-12-19T13:40:54.000+0100', stateCount: 1, state: 'MERGED', dataType: 'pullrequest', open: false },
      byInstanceType: { 'oAuth-com.github.integration.production': { count: 1, name: 'GitHub' } },
    },
    'deployment-environment': {
      overall: {
        count: 1,
        lastUpdated: '2026-12-19T13:42:44.000+0100',
        topEnvironments: [
          { lastUpdated: '2026-12-19T12:42:44.000+0000', id: 0, position: 0, title: 'production', projectId: 0, status: 'DEPLOYED' },
        ],
        successfulCount: 1,
        dataType: 'deployment-environment',
      },
      byInstanceType: { 'cloud-providers': { count: 1, name: 'Other providers' } },
    },
  },
};

// The Development field value, in the text form Jira returns it
// (customfield_10000 on the live site): a readable prefix plus json={...}.
function devField(summary: unknown): string {
  return (
    '{pullrequest={dataType=pullrequest, state=MERGED, stateCount=1}, build={count=1}, ' +
    'json=' +
    JSON.stringify({ cachedValue: { errors: [], summary }, isStale: true }) +
    '}'
  );
}

function jiraWith(summaryBody: unknown, issueStatusCategory = 'done', devStatusCode = 200): JiraTransport {
  const summary = (summaryBody as { summary?: unknown }).summary;
  return {
    async request(path) {
      // The development read: by numeric id, all fields.
      if (path.startsWith('/rest/api/3/issue/10000')) {
        if (devStatusCode !== 200) {
          return { status: devStatusCode, json: {} };
        }
        return {
          status: 200,
          json: { id: '10000', fields: summary === undefined ? {} : { summary: 'x', customfield_10000: devField(summary) } },
        };
      }
      return {
        status: 200,
        json: {
          key: 'KAN-1',
          id: '10000',
          fields: { summary: 'hello feature', status: { name: 'Done', statusCategory: { key: issueStatusCategory } } },
        },
      };
    },
  };
}

// A graph that answers the way the live site did: errors, no data.
const brokenGraph: TwgTransport = {
  async query() {
    return {
      status: 200,
      json: { errors: [{ message: "The field at path '/x/edges[0]/node' was declared as a non null type" }] },
    };
  },
};


describe('fetchDevStatus', () => {
  it('reads the live summary shape', async () => {
    const r = await fetchDevStatus(jiraWith(LIVE_SUMMARY), '10000');
    expect(r.ok).toBe(true);
    expect(r.pullRequests).toHaveLength(1);
    expect(r.pullRequests[0]?.state).toBe('MERGED');
    expect(r.deployments).toHaveLength(1);
    expect(r.deployments[0]?.environment).toBe('production');
    expect(r.deployments[0]?.state).toBe('SUCCESSFUL');
  });

  it('reports no evidence when the issue has no Development field', async () => {
    const r = await fetchDevStatus(jiraWith({}), '10000');
    expect(r.ok).toBe(false);
  });

  it('refuses a non-numeric issue id', async () => {
    const r = await fetchDevStatus(jiraWith(LIVE_SUMMARY), '10000/../x');
    expect(r.ok).toBe(false);
  });

  it('treats an HTTP error as no evidence', async () => {
    const r = await fetchDevStatus(jiraWith({}, 'done', 403), '10000');
    expect(r.ok).toBe(false);
    expect(r.detail).toContain('403');
  });

  it('maps an open aggregate to OPEN and a failed deployment to FAILED', async () => {
    const summary = {
      summary: {
        pullrequest: { overall: { count: 2, state: 'OPEN', open: true } },
        'deployment-environment': {
          overall: { count: 1, successfulCount: 0, topEnvironments: [{ title: 'production', status: 'FAILED' }] },
        },
      },
    };
    const r = await fetchDevStatus(jiraWith(summary), '10000');
    expect(r.pullRequests[0]?.state).toBe('OPEN');
    expect(r.deployments[0]?.state).toBe('FAILED');
  });

  it('never reports SUCCESSFUL for a deployment with no environment detail', async () => {
    const summary = {
      summary: { 'deployment-environment': { overall: { count: 1, successfulCount: 1, topEnvironments: [] } } },
    };
    const r = await fetchDevStatus(jiraWith(summary), '10000');
    expect(r.deployments[0]?.state).toBe('UNKNOWN');
  });
});

describe('computeIssueReadiness fallback', () => {
  it('falls back to the development summary when the graph errors', async () => {
    const { readiness, facts } = await computeIssueReadiness(
      { jira: jiraWith(LIVE_SUMMARY), twg: brokenGraph },
      'KAN-1',
      'cloud-1',
    );
    expect(facts.graphAvailable).toBe(true);
    expect(facts.evidenceSource).toBe('jira-development');
    expect(readiness.verdict).toBe('READY');
  });

  it('stays honest when neither source answers', async () => {
    const { readiness } = await computeIssueReadiness(
      { jira: jiraWith({}, 'done', 403), twg: brokenGraph },
      'KAN-1',
      'cloud-1',
    );
    expect(readiness.verdict).toBe('UNKNOWN');
  });
});
