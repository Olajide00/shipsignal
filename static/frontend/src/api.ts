// The single bridge between the Custom UI and the backend resolver.
// Resolver errors arrive as well-formed values (never throws), so the app
// converts them into real exceptions at this boundary and everywhere else
// deals in plain promises.
import { invoke, view } from '@forge/bridge';
import {
  isResolverError,
  type IssueReadinessResponse,
  type ProjectRadarResponse,
} from './types';

// Defensive view of Forge's invocation context. extension.issue /
// extension.project are the module-scoped contexts of the issue panel and
// the project page; cloudId identifies the site for Teamwork Graph calls.
// siteUrl is not documented on every context shape - deep links are only
// built when it is present.
export interface JiraContext {
  cloudId?: string;
  siteUrl?: string;
  extension?: {
    issue?: { key?: string };
    project?: { key?: string };
  };
}

export async function loadContext(): Promise<JiraContext> {
  return (await view.getContext()) as JiraContext;
}

async function unwrap<T>(value: unknown, what: string): Promise<T> {
  if (isResolverError(value)) {
    throw new Error(value.detail ? `${what}: ${value.error} - ${value.detail}` : `${what}: ${value.error}`);
  }
  return value as T;
}

export async function fetchIssueReadiness(
  issueKey: string,
  cloudId?: string,
): Promise<IssueReadinessResponse> {
  return unwrap<IssueReadinessResponse>(
    await invoke('getIssueReadiness', { issueKey, cloudId }),
    'Could not compute readiness',
  );
}

export async function fetchProjectRadar(
  projectKey: string,
  cloudId?: string,
): Promise<ProjectRadarResponse> {
  return unwrap<ProjectRadarResponse>(
    await invoke('getProjectRadar', { projectKey, cloudId }),
    'Could not build the radar',
  );
}

// Issue deep link, only when the context exposes the site base URL.
export function issueUrl(context: JiraContext, issueKey: string): string | undefined {
  const base = context.siteUrl;
  if (!base) {
    return undefined;
  }
  return `${base.replace(/\/$/, '')}/browse/${issueKey}`;
}
