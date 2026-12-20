// App shell: reads the Forge context once, decides which view the module
// is mounted in (issue panel vs project page), loads data through the
// resolver and renders the matching screen with a full error/loading path.
import { useCallback, useEffect, useState } from 'react';
import {
  fetchIssueReadiness,
  fetchProjectRadar,
  issueUrl,
  loadContext,
  type JiraContext,
} from './api';
import { IssuePanel } from './IssuePanel';
import { RadarPage } from './RadarPage';
import type { IssueReadinessResponse, ProjectRadarResponse } from './types';

type Mode =
  | { kind: 'issue'; issueKey: string }
  | { kind: 'project'; projectKey: string }
  | { kind: 'unknown' };

function resolveMode(context: JiraContext): Mode {
  const issueKey = context.extension?.issue?.key;
  const projectKey = context.extension?.project?.key;
  if (typeof issueKey === 'string' && issueKey.length > 0) {
    return { kind: 'issue', issueKey };
  }
  if (typeof projectKey === 'string' && projectKey.length > 0) {
    return { kind: 'project', projectKey };
  }
  return { kind: 'unknown' };
}

export function App() {
  const [mode, setMode] = useState<Mode>({ kind: 'unknown' });
  const [context, setContext] = useState<JiraContext | null>(null);
  const [readiness, setReadiness] = useState<IssueReadinessResponse | null>(null);
  const [radar, setRadar] = useState<ProjectRadarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadContext()
      .then((ctx) => {
        if (cancelled) {
          return;
        }
        setContext(ctx);
        setMode(resolveMode(ctx));
      })
      .catch((e) => {
        if (!cancelled) {
          setError(`Could not read the Jira context: ${e instanceof Error ? e.message : String(e)}`);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(() => {
    if (mode.kind === 'unknown') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const cloudId = context?.cloudId;
    const promise =
      mode.kind === 'issue'
        ? fetchIssueReadiness(mode.issueKey, cloudId).then((r) => {
            setReadiness(r);
            setRadar(null);
          })
        : fetchProjectRadar(mode.projectKey, cloudId).then((r) => {
            setRadar(r);
            setReadiness(null);
          });
    promise
      .catch((e) => {
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        setLoading(false);
      });
  }, [mode, context]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="stack">
        <div className="banner banner-unknown">
          <p className="headline">ShipSignal hit a problem</p>
        </div>
        <p className="error-text">{error}</p>
        <button className="button" onClick={load}>
          Try again
        </button>
      </div>
    );
  }

  if (mode.kind === 'unknown') {
    return (
      <div className="stack">
        <p className="muted">
          ShipSignal could not tell which Jira context this view was opened in. Open it from an
          issue panel or from a project's ShipSignal Radar page.
        </p>
      </div>
    );
  }

  if (loading && !readiness && !radar) {
    return (
      <div className="stack" aria-busy="true">
        <div className="skeleton skeleton-banner" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line" />
      </div>
    );
  }

  if (mode.kind === 'issue') {
    return readiness ? (
      <IssuePanel data={readiness} loading={loading} onRefresh={load} />
    ) : (
      <div className="stack">
        <p className="muted">Scanning {mode.issueKey}…</p>
      </div>
    );
  }

  return radar ? (
    <RadarPage
      data={radar}
      loading={loading}
      onRefresh={load}
      openIssue={
        context && issueUrl(context, 'KEY')
          ? (issueKey) => {
              const url = issueUrl(context, issueKey);
              if (url) {
                window.open(url, '_blank', 'noopener,noreferrer');
              }
            }
          : undefined
      }
    />
  ) : (
    <div className="stack">
      <p className="muted">Scanning project {mode.projectKey}…</p>
    </div>
  );
}
