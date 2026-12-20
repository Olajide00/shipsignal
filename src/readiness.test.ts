// Readiness engine tests: every verdict path, precedence and the checks
// table. These are the rules the product guarantees; if one of these
// fails, the product's answers are lies.
import { describe, expect, it } from 'vitest';
import { computeReadiness, strictestVerdict, unknownFacts } from './readiness';
import type { ReadinessFacts } from './types';

function baseFacts(overrides: Partial<ReadinessFacts>): ReadinessFacts {
  return {
    issue: {
      key: 'WEB-1',
      id: '10001',
      summary: 'Add webhook retries',
      status: 'Done',
      statusCategory: 'DONE',
    },
    pullRequests: [],
    deployments: [],
    graphAvailable: true,
    ...overrides,
  };
}

describe('computeReadiness - UNKNOWN paths', () => {
  it('returns UNKNOWN when the graph was unreachable and there is no evidence', () => {
    const result = computeReadiness(
      baseFacts({ graphAvailable: false, graphDetail: 'graph reported errors: nope' }),
    );
    expect(result.verdict).toBe('UNKNOWN');
    expect(result.reasons[0]).toContain('No Teamwork Graph data reached ShipSignal');
    expect(result.reasons[0]).toContain('nope');
  });

  it('returns UNKNOWN via unknownFacts helper for unreadable issues', () => {
    const result = computeReadiness(unknownFacts('WEB-404', 'issue WEB-404 not found on this site'));
    expect(result.verdict).toBe('UNKNOWN');
    expect(result.checks.map((c) => c.id)).toEqual(['pulls', 'deployments', 'issue']);
  });
});

describe('computeReadiness - BLOCKED paths', () => {
  it('a failed deployment blocks regardless of issue status', () => {
    const result = computeReadiness(
      baseFacts({
        issue: { key: 'WEB-2', id: '1', summary: 'x', status: 'In Progress', statusCategory: 'IN_PROGRESS' },
        deployments: [
          { id: 'd1', title: 'Deploy', url: 'u', environment: 'production', state: 'FAILED' },
        ],
      }),
    );
    expect(result.verdict).toBe('BLOCKED');
    expect(result.reasons[0]).toContain('failed');
    expect(result.reasons[0]).toContain('production');
  });

  it('a failed deployment still blocks when the graph is otherwise unreachable', () => {
    // Evidence of failure outranks missing evidence: the deployment fact
    // already arrived, so UNKNOWN would be a lie.
    const result = computeReadiness(
      baseFacts({
        graphAvailable: false,
        graphDetail: 'rate limited',
        deployments: [
          { id: 'd1', title: 'Deploy', url: '', environment: 'staging', state: 'FAILED' },
        ],
      }),
    );
    expect(result.verdict).toBe('BLOCKED');
  });

  it('an open PR on a done issue blocks', () => {
    const result = computeReadiness(
      baseFacts({
        pullRequests: [
          { id: 'p1', title: 'Hotfix follow-up', url: 'u', state: 'OPEN' },
        ],
        deployments: [
          { id: 'd1', title: 'Deploy', url: 'u', environment: 'staging', state: 'SUCCESSFUL' },
        ],
      }),
    );
    expect(result.verdict).toBe('BLOCKED');
    expect(result.reasons[0]).toContain('marked done');
    expect(result.reasons[0]).toContain('Hotfix follow-up');
  });

  it('an open PR on a NOT-done issue is in flight, not blocked', () => {
    const result = computeReadiness(
      baseFacts({
        issue: { key: 'WEB-3', id: '3', summary: 'x', status: 'In Progress', statusCategory: 'IN_PROGRESS' },
        pullRequests: [{ id: 'p1', title: 'Feature PR', url: 'u', state: 'OPEN' }],
      }),
    );
    expect(result.verdict).toBe('IN_PROGRESS');
  });
});

describe('computeReadiness - DONE issue paths', () => {
  it('READY when done, merged PRs and a successful deployment', () => {
    const result = computeReadiness(
      baseFacts({
        pullRequests: [{ id: 'p1', title: 'Feature', url: 'u', state: 'MERGED' }],
        deployments: [
          { id: 'd1', title: 'Deploy', url: 'u', environment: 'production', state: 'SUCCESSFUL' },
        ],
      }),
    );
    expect(result.verdict).toBe('READY');
    expect(result.reasons.some((r) => r.includes('1 linked deployment(s) succeeded'))).toBe(true);
  });

  it('UNVERIFIED when done but no deployment evidence at all', () => {
    const result = computeReadiness(
      baseFacts({
        pullRequests: [{ id: 'p1', title: 'Feature', url: 'u', state: 'MERGED' }],
      }),
    );
    expect(result.verdict).toBe('UNVERIFIED');
    expect(result.reasons[0]).toContain('no successful deployment is linked');
  });

  it('UNVERIFIED when done and deployments are still running', () => {
    const result = computeReadiness(
      baseFacts({
        deployments: [
          { id: 'd1', title: 'Deploy', url: '', environment: 'production', state: 'IN_PROGRESS' },
        ],
      }),
    );
    expect(result.verdict).toBe('UNVERIFIED');
    expect(result.reasons[0]).toContain('still running');
  });

  it('READY still holds with an unreadable PR state, but says the merge state is unconfirmed', () => {
    const result = computeReadiness(
      baseFacts({
        pullRequests: [{ id: 'p1', title: 'Legacy link', url: 'u', state: 'UNKNOWN' }],
        deployments: [
          { id: 'd1', title: 'Deploy', url: 'u', environment: 'production', state: 'SUCCESSFUL' },
        ],
      }),
    );
    expect(result.verdict).toBe('READY');
    expect(result.reasons.some((r) => r.includes('state the connector did not expose'))).toBe(true);
    expect(result.checks.find((c) => c.id === 'pulls')?.result).toBe('WARN');
  });
});

describe('computeReadiness - IN_PROGRESS paths', () => {
  it('empty graph for an open issue says so plainly', () => {
    const result = computeReadiness(
      baseFacts({
        issue: { key: 'WEB-4', id: '4', summary: 'x', status: 'To Do', statusCategory: 'TO_DO' },
      }),
    );
    expect(result.verdict).toBe('IN_PROGRESS');
    expect(result.reasons[0]).toContain('links no pull requests or deployments');
  });

  it('closed-without-merge PRs on an open issue trigger the moved-elsewhere hint', () => {
    const result = computeReadiness(
      baseFacts({
        issue: { key: 'WEB-5', id: '5', summary: 'x', status: 'In Progress', statusCategory: 'IN_PROGRESS' },
        pullRequests: [{ id: 'p1', title: 'Stale PR', url: 'u', state: 'CLOSED' }],
      }),
    );
    expect(result.verdict).toBe('IN_PROGRESS');
    expect(result.reasons.some((r) => r.includes('closed without merging'))).toBe(true);
  });
});

describe('computeReadiness - checks table', () => {
  it('orders checks and fills details', () => {
    const result = computeReadiness(
      baseFacts({
        pullRequests: [
          { id: 'p1', title: 'Merged PR', url: 'u', state: 'MERGED' },
          { id: 'p2', title: 'Open PR', url: 'u2', state: 'OPEN' },
        ],
        deployments: [
          { id: 'd1', title: 'Deploy', url: 'u', environment: 'staging', state: 'SUCCESSFUL' },
        ],
      }),
    );
    expect(result.checks.map((c) => c.result)).toEqual(['FAIL', 'PASS', 'PASS']);
    expect(result.checks.find((c) => c.id === 'pulls')?.detail).toContain('1 open: Open PR');
  });

  it('no PRs and no deployments render SKIP checks', () => {
    const result = computeReadiness(baseFacts({}));
    expect(result.checks.find((c) => c.id === 'pulls')?.result).toBe('SKIP');
    expect(result.checks.find((c) => c.id === 'deployments')?.result).toBe('SKIP');
  });
});

describe('strictestVerdict', () => {
  it('ranks BLOCKED over everything and READY last', () => {
    expect(strictestVerdict(['READY', 'IN_PROGRESS', 'READY'])).toBe('IN_PROGRESS');
    expect(strictestVerdict(['READY', 'UNVERIFIED'])).toBe('UNVERIFIED');
    expect(strictestVerdict(['READY', 'UNKNOWN'])).toBe('UNKNOWN');
    expect(strictestVerdict(['READY', 'BLOCKED', 'UNKNOWN'])).toBe('BLOCKED');
    expect(strictestVerdict([])).toBe('READY');
  });
});
