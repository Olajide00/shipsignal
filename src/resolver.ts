// Custom UI resolver: the single backend entrypoint for both Jira modules
// (issue panel + project page). Thin on purpose - validation and
// orchestration live in service.ts so the Rovo agent and MCP tools return
// byte-identical answers.
import Resolver from '@forge/resolver';
import { buildDeps } from './runtime';
import {
  getIssueReadiness,
  getProjectRadar,
  listReleaseBlockers,
} from './service';

interface ForgeInvocationContext {
  cloudId?: unknown;
}

const resolver = new Resolver();

resolver.define('getIssueReadiness', async ({ payload, context }) => {
  const p = (payload ?? {}) as Record<string, unknown>;
  const ctx = (context ?? {}) as ForgeInvocationContext;
  return getIssueReadiness(buildDeps(), p['issueKey'], p['cloudId'], ctx);
});

resolver.define('getProjectRadar', async ({ payload, context }) => {
  const p = (payload ?? {}) as Record<string, unknown>;
  const ctx = (context ?? {}) as ForgeInvocationContext;
  return getProjectRadar(buildDeps(), p['projectKey'], p['cloudId'], p['window'], ctx);
});

resolver.define('listReleaseBlockers', async ({ payload, context }) => {
  const p = (payload ?? {}) as Record<string, unknown>;
  const ctx = (context ?? {}) as ForgeInvocationContext;
  return listReleaseBlockers(buildDeps(), p['projectKey'], p['cloudId'], p['window'], ctx);
});

export const handler = resolver.getDefinitions();
