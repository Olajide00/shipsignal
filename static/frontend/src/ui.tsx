// Shared presentational pieces: verdict badges, state chips and the two
// small tables both views render. No business logic - verdict semantics
// come from the backend, unchanged.
import type {
  CheckResult,
  DeploymentFact,
  PullRequestFact,
  Verdict,
} from './types';

export const VERDICT_LABEL: Record<Verdict, string> = {
  READY: 'Ready to ship',
  BLOCKED: 'No-go',
  UNVERIFIED: 'Unverified',
  IN_PROGRESS: 'In progress',
  UNKNOWN: 'No signal',
};

export function VerdictBadge({ verdict, large }: { verdict: Verdict; large?: boolean }) {
  return (
    <span className={`badge badge-${verdict.toLowerCase()}${large ? ' badge-large' : ''}`}>
      <span className="badge-dot" aria-hidden="true" />
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

export function StateChip({ state }: { state: string }) {
  const cls = state.toLowerCase();
  return <span className={`chip chip-${cls}`}>{state.replace('_', ' ').toLowerCase()}</span>;
}

export function Reasons({ reasons }: { reasons: string[] }) {
  if (reasons.length === 0) {
    return null;
  }
  return (
    <ul className="reasons">
      {reasons.map((r, i) => (
        <li key={i}>{r}</li>
      ))}
    </ul>
  );
}

export function ChecksTable({ checks }: { checks: CheckResult[] }) {
  return (
    <table className="checks">
      <thead>
        <tr>
          <th scope="col">Check</th>
          <th scope="col">Result</th>
          <th scope="col">Detail</th>
        </tr>
      </thead>
      <tbody>
        {checks.map((c) => (
          <tr key={c.id}>
            <th scope="row">{c.label}</th>
            <td>
              <span className={`result result-${c.result.toLowerCase()}`}>{c.result}</span>
            </td>
            <td className="checks-detail">{c.detail}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Evidence({
  pullRequests,
  deployments,
}: {
  pullRequests: PullRequestFact[];
  deployments: DeploymentFact[];
}) {
  const empty = pullRequests.length === 0 && deployments.length === 0;
  return (
    <div className="evidence">
      {empty && <p className="muted">No linked pull requests or deployments found for this issue.</p>}
      {pullRequests.length > 0 && (
        <>
          <h4 className="section-title">Pull requests</h4>
          <ul className="evidence-list">
            {pullRequests.map((p) => (
              <li key={p.id}>
                <StateChip state={p.state} />
                {p.url ? (
                  <a href={p.url} target="_blank" rel="noreferrer noopener">
                    {p.title}
                  </a>
                ) : (
                  <span>{p.title}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {deployments.length > 0 && (
        <>
          <h4 className="section-title">Deployments</h4>
          <ul className="evidence-list">
            {deployments.map((d) => (
              <li key={d.id}>
                <StateChip state={d.state} />
                {d.url ? (
                  <a href={d.url} target="_blank" rel="noreferrer noopener">
                    {d.environment || d.title}
                  </a>
                ) : (
                  <span>{d.environment || d.title}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function GraphStatus({
  available,
  detail,
  source,
}: {
  available: boolean;
  detail?: string;
  source?: 'teamwork-graph' | 'jira-development';
}) {
  let text: string;
  if (!available) {
    text = `Evidence unavailable.${detail ? ` ${detail}` : ''}`;
  } else if (source === 'jira-development') {
    text =
      "Evidence source: Jira's own Development data (linked pull requests and deployments). The Teamwork Graph did not return usable details for this issue.";
  } else {
    text = 'Evidence source: Teamwork Graph, connected.';
  }
  return <p className={`graph-status ${available ? 'ok' : 'down'}`}>{text}</p>;
}

export function RefreshBar({
  onRefresh,
  loading,
  generatedAt,
}: {
  onRefresh: () => void;
  loading: boolean;
  generatedAt?: string;
}) {
  return (
    <div className="refresh-bar">
      <span className="muted">
        {generatedAt ? `Verified ${new Date(generatedAt).toLocaleTimeString()}` : 'Not verified yet'}
      </span>
      <button className="button" onClick={onRefresh} disabled={loading}>
        {loading ? 'Scanning…' : 'Re-scan'}
      </button>
    </div>
  );
}
