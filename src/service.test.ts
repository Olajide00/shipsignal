// Service layer tests: the exact code path the UI resolver, the Rovo agent
// and the MCP tools share, against fake Jira + Teamwork Graph transports.
import { describe, expect, it } from 'vitest';
import { buildRadar } from './context';
import {
  aggregateLabel,
  getIssueReadiness,
  getProjectRadar,
  listReleaseBlockers,
  pickCloudId,
} from './service';
import type { JiraTransport } from './jira';
import type { TwgTransport } from './teamwork-graph';

const FIELDS = 'jiraWorkItemLinkedExternalPullRequests';
const DEPLOYS = 'jiraWorkItemLinkedExternalDeployments';

// --- Fakes ---------------------------------------------------------------

function jiraIssueJson(key: string, id: string, summary: string, status: string, category: string) {
  return {
    key,
    id,
    fields: {
      summary,
      status: { name: status, statusCategory: { key: category } },
    },
  };
}

class FakeJira implements JiraTransport {
  constructor(
    private readonly issues: Record<string, unknown>,
    private readonly searchResults: Array<Record<string, unknown>> = [],
  ) {}

  async request(path: string): Promise<{ status: number; json: unknown }> {
    if (path.startsWith('/rest/api/3/search/jql')) {
      return { status: 200, json: { issues: this.searchResults } };
    }
    // /rest/api/3/issue/<KEY>?fields=...  (index 5 is the key segment)
    const raw = path.split('/')[5] ?? '';
    const key = decodeURIComponent(raw.split('?')[0] ?? '');
    const issue = this.issues[key];
    if (issue === undefined) {
      return { status: 404, json: {} };
    }
    return { status: 200, json: issue };
  }
}

class FakeTwg implements TwgTransport {
  constructor(private readonly byIssueId: Record<string, unknown>) {}

  async query(
    _document: string,
    variables: Record<string, unknown>,
  ): Promise<{ status: number; json: unknown }> {
    const ari = typeof variables['ari'] === 'string' ? variables['ari'] : '';
    const issueId = ari.split(':issue/')[1] ?? '';
    const data = this.byIssueId[issueId];
    if (data === undefined) {
      return { status: 200, json: { errors: [{ message: 'no canned data for this issue' }] } };
    }
    return { status: 200, json: { data } };
  }
}

const READY_DATA = {
  [FIELDS]: { edges: [{ node: { id: 'p1', displayName: 'Feature PR', url: 'u', state: 'MERGED' } }] },
  [DEPLOYS]: {
    edges: [
      {
        node: {
          id: 'd1',
          displayName: 'Deploy',
          url: 'u',
          state: 'SUCCESSFUL',
          environment: 'production',
        },
      },
    ],
  },
};

const BLOCKED_DATA = {
  [FIELDS]: {
    edges: [{ node: { id: 'p1', displayName: 'Follow-up PR', url: 'https://x/pr/9', state: 'OPEN' } }],
  },
  [DEPLOYS]: {
    edges: [
      { node: { id: 'd1', displayName: 'Deploy', url: 'https://x/d/9', state: 'FAILED', environment: 'prod' } },
    ],
  },
};

// --- getIssueReadiness -----------------------------------------------------

describe('getIssueReadiness', () => {
  it('computes READY end to end from faked transports', async () => {
    const deps = {
      jira: new FakeJira({ 'WEB-1': jiraIssueJson('WEB-1', '101', 'Add retries', 'Done', 'DONE') }),
      twg: new FakeTwg({ '101': READY_DATA }),
    };
    const result = await getIssueReadiness(deps, 'web-1', 'cloud-1');
    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.verdict).toBe('READY');
      expect(result.issue.key).toBe('WEB-1');
      expect(result.graphAvailable).toBe(true);
      expect(result.pullRequests).toHaveLength(1);
      expect(result.deployments[0]?.state).toBe('SUCCESSFUL');
      expect(result.generatedAt).toBeTruthy();
    }
  });

  it('uppercases and rejects malformed issue keys', async () => {
    const deps = { jira: new FakeJira({}), twg: new FakeTwg({}) };
    const bad = await getIssueReadiness(deps, 'not-a-key', 'cloud-1');
    expect('error' in bad && bad.error).toContain('not a Jira issue key');

    const ok = await getIssueReadiness(deps, ' web-123 ', 'cloud-1');
    expect('error' in ok).toBe(false);
  });

  it('missing issue key returns a structured error, never a throw', async () => {
    const deps = { jira: new FakeJira({}), twg: new FakeTwg({}) };
    const result = await getIssueReadiness(deps, undefined, undefined);
    expect('error' in result && result.error).toBe('missing issueKey');
  });

  it('a Jira 404 becomes an UNKNOWN verdict with the reason, not an error', async () => {
    const deps = { jira: new FakeJira({}), twg: new FakeTwg({}) };
    const result = await getIssueReadiness(deps, 'WEB-404', 'cloud-1');
    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.verdict).toBe('UNKNOWN');
      expect(result.graphDetail).toContain('not found');
    }
  });
});

describe('pickCloudId', () => {
  it('prefers the explicit argument over the invocation context', () => {
    expect(pickCloudId('arg-id', { cloudId: 'ctx-id' })).toBe('arg-id');
    expect(pickCloudId(undefined, { cloudId: 'ctx-id' })).toBe('ctx-id');
    expect(pickCloudId(undefined, undefined)).toBeUndefined();
    expect(pickCloudId('   ', { cloudId: 'ctx-id' })).toBe('ctx-id');
  });
});

// --- getProjectRadar / listReleaseBlockers ---------------------------------

function radarJira(): FakeJira {
  return new FakeJira(
    {
      'WEB-1': jiraIssueJson('WEB-1', '101', 'Add retries', 'Done', 'DONE'),
      'WEB-2': jiraIssueJson('WEB-2', '102', 'Broken deploy', 'Done', 'DONE'),
      'WEB-3': jiraIssueJson('WEB-3', '103', 'In flight', 'In Progress', 'IN_PROGRESS'),
    },
    [
      { key: 'WEB-3', id: '103' },
      { key: 'WEB-2', id: '102' },
      { key: 'WEB-1', id: '101' },
    ],
  );
}

function radarTwg(): FakeTwg {
  return new FakeTwg({
    '101': READY_DATA,
    '102': BLOCKED_DATA,
    // WEB-3: the graph answers cleanly but links nothing (fresh issue).
    '103': { [FIELDS]: { edges: [] }, [DEPLOYS]: { edges: [] } },
  });
}

describe('buildRadar + getProjectRadar', () => {
  it('aggregates counts, aggregate verdict and per-issue entries', async () => {
    const deps = { jira: radarJira(), twg: radarTwg() };
    const result = await getProjectRadar(deps, 'web', 'cloud-1', undefined);
    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.summary.scanned).toBe(3);
      expect(result.summary.counts).toEqual({
        READY: 1,
        BLOCKED: 1,
        UNVERIFIED: 0,
        IN_PROGRESS: 1,
        UNKNOWN: 0,
      });
      expect(result.summary.aggregate).toBe('BLOCKED');
      expect(result.summary.issues[0]?.issueKey).toBe('WEB-3');
      expect(result.summary.issues[0]?.verdict).toBe('IN_PROGRESS');
    }
  });

  it('collects blockers with evidence links from the failing facts', async () => {
    const deps = { jira: radarJira(), twg: radarTwg() };
    const result = await listReleaseBlockers(deps, 'WEB', 'cloud-1', undefined);
    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.blockers).toHaveLength(1);
      expect(result.blockers[0]?.issueKey).toBe('WEB-2');
      expect(result.blockers[0]?.evidence).toContain('https://x/pr/9');
      expect(result.blockers[0]?.evidence).toContain('https://x/d/9');
      expect(result.aggregate).toBe('BLOCKED');
    }
  });

  it('an empty project window aggregates to UNKNOWN, never READY', async () => {
    const deps = { jira: new FakeJira({}, []), twg: new FakeTwg({}) };
    const result = await getProjectRadar(deps, 'WEB', 'cloud-1', undefined);
    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.summary.scanned).toBe(0);
      expect(result.summary.aggregate).toBe('UNKNOWN');
    }
  });

  it('rejects a malformed project key before any transport call', async () => {
    const deps = { jira: new FakeJira({}, []), twg: new FakeTwg({}) };
    const result = await getProjectRadar(deps, 'DROP TABLE; --', 'cloud-1', undefined);
    expect('error' in result && result.error).toContain('not a Jira project key');
  });
});

describe('aggregateLabel', () => {
  it('maps every verdict to a human line', () => {
    expect(aggregateLabel('READY')).toContain('All clear');
    expect(aggregateLabel('BLOCKED')).toContain('Hard blockers');
    expect(aggregateLabel('UNKNOWN')).toContain('No graph evidence');
    expect(aggregateLabel('UNVERIFIED')).toContain('deployment evidence');
    expect(aggregateLabel('IN_PROGRESS')).toContain('in flight');
  });
});

describe('buildRadar window handling', () => {
  it('clamps the window to the documented maximum', async () => {
    const deps = { jira: radarJira(), twg: radarTwg() };
    const result = await buildRadar(deps, 'WEB', 999, 'cloud-1');
    expect(result.summary.window).toBeLessThanOrEqual(25);
    expect(result.summary.scanned).toBe(3);
  });
});
