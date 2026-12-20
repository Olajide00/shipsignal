// The real Forge-runtime transports. Only resolver.ts and actions.ts import
// this module; everything else speaks to the transport interfaces so the
// whole app runs under vitest without the Forge runtime.
import api, { assumeTrustedRoute } from '@forge/api';
import type { JiraTransport } from './jira';
import type { TwgTransport } from './teamwork-graph';

async function toJson(response: { status: number; json(): Promise<unknown> }): Promise<{
  status: number;
  json: unknown;
}> {
  return { status: response.status, json: await response.json().catch(() => undefined) };
}

export function buildJiraTransport(): JiraTransport {
  return {
    async request(path, init) {
      // Paths are assembled by jira.ts from strictly validated keys
      // (isValidIssueKey / a fixed endpoint); assumeTrustedRoute makes
      // that contract explicit to the SDK's safe-URL layer.
      const response = await api.asUser().requestJira(assumeTrustedRoute(path), {
        method: init?.method ?? 'GET',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
      return toJson(response);
    },
  };
}

export function buildTwgTransport(): TwgTransport {
  return {
    async query(document, variables) {
      const response = await api.asUser().requestTeamworkGraph(document, variables);
      return toJson(response);
    },
  };
}

export function buildDeps(): { jira: JiraTransport; twg: TwgTransport } {
  return { jira: buildJiraTransport(), twg: buildTwgTransport() };
}
