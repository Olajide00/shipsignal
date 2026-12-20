// Rovo action handlers. These three functions are the manifest's
// `function` targets for the rovo:action modules; the very same modules
// back the rovo:mcp tools and the rovo:agent, so one implementation serves
// the agent, MCP clients and the actions registry at once.
//
// Forge delivers the action's validated `inputs` object as the first
// argument and the invocation context (which carries cloudId) as the
// second. Both are read defensively - the service layer owns validation.
import { buildDeps } from './runtime';
import {
  getIssueReadiness as getIssueReadinessService,
  getProjectRadar as getProjectRadarService,
  listReleaseBlockers as listReleaseBlockersService,
} from './service';

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function contextFrom(second: unknown): unknown {
  // Forge may pass the invocation context directly or wrapped; read
  // defensively either way.
  const rec = asRecord(second);
  return rec['context'] !== undefined ? rec['context'] : second;
}

export async function getIssueReadiness(
  payload: unknown,
  invocationContext?: unknown,
): Promise<unknown> {
  const p = asRecord(payload);
  return getIssueReadinessService(buildDeps(), p['issueKey'], p['cloudId'], contextFrom(invocationContext));
}

export async function getProjectRadar(
  payload: unknown,
  invocationContext?: unknown,
): Promise<unknown> {
  const p = asRecord(payload);
  return getProjectRadarService(
    buildDeps(),
    p['projectKey'],
    p['cloudId'],
    p['window'],
    contextFrom(invocationContext),
  );
}

export async function listReleaseBlockers(
  payload: unknown,
  invocationContext?: unknown,
): Promise<unknown> {
  const p = asRecord(payload);
  return listReleaseBlockersService(
    buildDeps(),
    p['projectKey'],
    p['cloudId'],
    p['window'],
    contextFrom(invocationContext),
  );
}
