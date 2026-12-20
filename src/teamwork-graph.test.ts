// Teamwork Graph client tests: transport contract, rate-limit backoff,
// fail-closed semantics, state normalization and node parsing. All sleeps
// are injected no-ops; nothing here touches the network.
import { describe, expect, it } from 'vitest';
import {
  fetchIssueContext,
  mapDeployState,
  mapPullState,
  parseDeployments,
  parsePullRequests,
  type TwgTransport,
  type TwgTransportResponse,
} from './teamwork-graph';
import { issueContextDocument, jiraIssueAri } from './twg-queries';

const FIELDS = 'jiraWorkItemLinkedExternalPullRequests';
const DEPLOYS = 'jiraWorkItemLinkedExternalDeployments';

function graphBody(pulls: unknown[], deployments: unknown[]): unknown {
  return {
    data: {
      [FIELDS]: { edges: pulls.map((node) => ({ node })) },
      [DEPLOYS]: { edges: deployments.map((node) => ({ node })) },
    },
  };
}

class FakeTwg implements TwgTransport {
  calls: Array<{ document: string; variables: Record<string, unknown> }> = [];
  responses: TwgTransportResponse[] = [];

  constructor(...responses: TwgTransportResponse[]) {
    this.responses = responses;
  }

  async query(document: string, variables: Record<string, unknown>): Promise<TwgTransportResponse> {
    this.calls.push({ document, variables });
    const next = this.responses.shift();
    if (next === undefined) {
      throw new Error('FakeTwg ran out of canned responses');
    }
    return next;
  }
}

const noSleep = async () => undefined;

const PR = {
  id: 'pr-1',
  displayName: 'Feature: retries',
  url: 'https://example.org/pr/1',
  state: 'MERGED',
  updatedAt: '2026-12-01T00:00:00Z',
};

const DEPLOY = {
  id: 'd-1',
  displayName: 'Deploy to production',
  url: 'https://example.org/deploy/1',
  state: 'SUCCESSFUL',
  environment: 'production',
  completedAt: '2026-12-02T00:00:00Z',
};

describe('fetchIssueContext - success path', () => {
  it('parses pull requests and deployments and marks the graph available', async () => {
    const twg = new FakeTwg({ status: 200, json: graphBody([PR], [DEPLOY]) });
    const result = await fetchIssueContext(twg, { cloudId: 'cid', issueId: '42', sleepMs: noSleep });

    expect(result.available).toBe(true);
    expect(result.pullRequests).toHaveLength(1);
    expect(result.pullRequests[0]).toMatchObject({
      id: 'pr-1',
      title: 'Feature: retries',
      state: 'MERGED',
    });
    expect(result.deployments[0]).toMatchObject({
      environment: 'production',
      state: 'SUCCESSFUL',
    });
  });

  it('sends the operation-named document, the ARI variable and a clamped first', async () => {
    const twg = new FakeTwg({ status: 200, json: graphBody([], []) });
    await fetchIssueContext(twg, {
      cloudId: 'cloud-9',
      issueId: '10042',
      first: 500,
      sleepMs: noSleep,
    });

    expect(twg.calls).toHaveLength(1);
    expect(twg.calls[0]?.document).toContain('query shipsignal_issueContext');
    expect(twg.calls[0]?.variables).toEqual({
      ari: jiraIssueAri('cloud-9', '10042'),
      first: 25,
    });
    expect(twg.calls[0]?.variables['ari']).toBe('ari:cloud:jira:cloud-9:issue/10042');
    expect(twg.calls[0]?.document).toContain(FIELDS);
    expect(twg.calls[0]?.document).toContain(DEPLOYS);
  });

  it('an empty but clean answer is available=true with zero facts', async () => {
    // Critical distinction: the graph answered and found nothing linked
    // (UNVERIFIED in the engine) versus the graph never answered (UNKNOWN).
    const twg = new FakeTwg({ status: 200, json: graphBody([], []) });
    const result = await fetchIssueContext(twg, { cloudId: 'c', issueId: '1', sleepMs: noSleep });
    expect(result.available).toBe(true);
    expect(result.pullRequests).toEqual([]);
    expect(result.deployments).toEqual([]);
  });
});

describe('fetchIssueContext - failure handling (fail closed)', () => {
  it('retries rate-limit errors with backoff, then reports unavailable', async () => {
    const rateLimited = {
      status: 200,
      json: { errors: [{ message: 'RATE_LIMIT_EXCEEDED: slow down' }] },
    };
    const ok = { status: 200, json: graphBody([], []) };
    const sleeps: number[] = [];
    const twg = new FakeTwg(rateLimited, rateLimited, ok);
    const result = await fetchIssueContext(twg, {
      cloudId: 'c',
      issueId: '1',
      sleepMs: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    });

    expect(twg.calls).toHaveLength(3);
    expect(sleeps).toEqual([800, 1600]);
    expect(result.available).toBe(true);
  });

  it('retries HTTP 429 and reports unavailability when retries are exhausted', async () => {
    const twg = new FakeTwg({ status: 429, json: null }, { status: 429, json: null }, { status: 429, json: null });
    const result = await fetchIssueContext(twg, { cloudId: 'c', issueId: '1', sleepMs: noSleep });
    expect(twg.calls).toHaveLength(3);
    expect(result.available).toBe(false);
    expect(result.detail).toContain('rate limited');
    expect(result.pullRequests).toEqual([]);
  });

  it('reports graph errors verbatim (truncated) without leaking the transport', async () => {
    const longMessage = 'x'.repeat(500);
    const twg = new FakeTwg({ status: 200, json: { errors: [{ message: longMessage }] } });
    const result = await fetchIssueContext(twg, { cloudId: 'c', issueId: '1', retries: 0, sleepMs: noSleep });
    expect(result.available).toBe(false);
    expect(result.detail?.startsWith('graph reported errors: xxx')).toBe(true);
    expect(result.detail && result.detail.length < 300).toBe(true);
  });

  it('treats non-2xx HTTP as unreachable', async () => {
    const twg = new FakeTwg({ status: 503, json: null });
    const result = await fetchIssueContext(twg, { cloudId: 'c', issueId: '1', retries: 0, sleepMs: noSleep });
    expect(result.available).toBe(false);
    expect(result.detail).toContain('503');
  });

  it('treats a thrown transport error as unreachable', async () => {
    const twg = new FakeTwg();
    const result = await fetchIssueContext(twg, { cloudId: 'c', issueId: '1', sleepMs: noSleep });
    expect(result.available).toBe(false);
    expect(result.detail).toContain('graph call threw');
  });

  it('treats an HTTP 200 without data as unreadable', async () => {
    const twg = new FakeTwg({ status: 200, json: { weird: true } });
    const result = await fetchIssueContext(twg, { cloudId: 'c', issueId: '1', retries: 0, sleepMs: noSleep });
    expect(result.available).toBe(false);
    expect(result.detail).toContain('unreadable');
  });
});

describe('node parsing and state normalization', () => {
  it('drops nodes without any useful field', () => {
    const pulls = parsePullRequests(
      { [FIELDS]: { edges: [{ node: { id: 'x' } }, { node: PR }] } },
      FIELDS,
    );
    expect(pulls).toHaveLength(1);
    expect(pulls[0]?.id).toBe('pr-1');
  });

  it('falls back to title when displayName is absent and defaults a title', () => {
    const pulls = parsePullRequests(
      { [FIELDS]: { edges: [{ node: { id: 'a', title: 'T', url: 'u', state: 'open' } }] } },
      FIELDS,
    );
    expect(pulls[0]?.title).toBe('T');
    const bare = parsePullRequests(
      { [FIELDS]: { edges: [{ node: { id: 'b', url: 'u' } }] } },
      FIELDS,
    );
    expect(bare[0]?.title).toBe('Pull request');
  });

  it('reads environment as a string or as an object with a name', () => {
    const deploys = parseDeployments(
      {
        [DEPLOYS]: {
          edges: [
            { node: { id: '1', url: 'u', state: 'FAILED', environment: 'staging' } },
            { node: { id: '2', url: 'u', state: 'FAILED', environment: { name: 'prod' } } },
          ],
        },
      },
      DEPLOYS,
    );
    expect(deploys[0]?.environment).toBe('staging');
    expect(deploys[1]?.environment).toBe('prod');
    expect(deploys[1]?.title).toBe('Deployment to prod');
  });

  it('reads the documented Teamwork Graph shapes (status, lastUpdatedAt, environment object)', () => {
    const pulls = parsePullRequests(
      {
        [FIELDS]: {
          edges: [
            { node: { id: 'p1', displayName: 'Fix', url: 'u', status: 'MERGED', lastUpdatedAt: '2026-12-01T00:00:00Z' } },
            { node: { id: 'p2', title: 'WIP', url: 'u', status: 'DRAFT' } },
          ],
        },
      },
      FIELDS,
    );
    expect(pulls[0]?.state).toBe('MERGED');
    expect(pulls[0]?.updatedAt).toBe('2026-12-01T00:00:00Z');
    expect(pulls[1]?.state).toBe('OPEN');

    const deploys = parseDeployments(
      {
        [DEPLOYS]: {
          edges: [
            {
              node: {
                id: 'd1',
                url: 'u',
                state: 'ROLLED_BACK',
                lastUpdatedAt: '2026-12-02T00:00:00Z',
                environment: { displayName: 'Production', type: 'PRODUCTION' },
              },
            },
          ],
        },
      },
      DEPLOYS,
    );
    expect(deploys[0]?.environment).toBe('Production');
    expect(deploys[0]?.state).toBe('FAILED');
    expect(deploys[0]?.completedAt).toBe('2026-12-02T00:00:00Z');
  });

  it('normalizes connector state vocabularies', () => {
    expect(mapPullState('OPEN')).toBe('OPEN');
    expect(mapPullState('open')).toBe('OPEN');
    expect(mapPullState('MERGED')).toBe('MERGED');
    expect(mapPullState('DECLINED')).toBe('CLOSED');
    expect(mapPullState('CLOSED')).toBe('CLOSED');
    expect(mapPullState('weird')).toBe('UNKNOWN');
    expect(mapPullState(undefined)).toBe('UNKNOWN');

    expect(mapDeployState('SUCCESSFUL')).toBe('SUCCESSFUL');
    expect(mapDeployState('failed')).toBe('FAILED');
    expect(mapDeployState('RUNNING')).toBe('IN_PROGRESS');
    expect(mapDeployState('CANCELED')).toBe('CANCELLED');
    expect(mapDeployState('mystery')).toBe('UNKNOWN');
  });
});
