// Project page view: the release radar across the project's most recently
// updated issues, plus the blockers list with evidence links.
import { VERDICTS, type ProjectRadarResponse, type Verdict } from './types';
import { Reasons, RefreshBar, VerdictBadge } from './ui';

function aggregateLine(verdict: Verdict): string {
  switch (verdict) {
    case 'READY':
      return 'All clear in the scanned window.';
    case 'IN_PROGRESS':
      return 'Work in flight, nothing blocked.';
    case 'UNVERIFIED':
      return 'Shipped on trust - deployment evidence is missing.';
    case 'UNKNOWN':
      return 'No graph evidence reached ShipSignal.';
    case 'BLOCKED':
      return 'Hard blockers present - resolve before shipping.';
  }
}

export function RadarPage({
  data,
  loading,
  onRefresh,
  openIssue,
}: {
  data: ProjectRadarResponse;
  loading: boolean;
  onRefresh: () => void;
  openIssue?: (issueKey: string) => void;
}) {
  const { summary, blockers } = data;
  return (
    <div className="stack">
      <div className={`banner banner-${summary.aggregate.toLowerCase()}`}>
        <VerdictBadge verdict={summary.aggregate} large />
        <p className="headline">{aggregateLine(summary.aggregate)}</p>
      </div>

      <RefreshBar onRefresh={onRefresh} loading={loading} generatedAt={summary.scannedAt} />

      <div className="count-row" role="list">
        {VERDICTS.map((v) => (
          <span key={v} role="listitem" className="count-chip">
            <VerdictBadge verdict={v} />
            <strong>{summary.counts[v]}</strong>
          </span>
        ))}
      </div>

      <h4 className="section-title">
        Issues ({summary.scanned} scanned, window of {summary.window})
      </h4>
      {summary.issues.length === 0 ? (
        <p className="muted">No issues found in this project.</p>
      ) : (
        <table className="checks radar">
          <thead>
            <tr>
              <th scope="col">Issue</th>
              <th scope="col">Status</th>
              <th scope="col">Signal</th>
            </tr>
          </thead>
          <tbody>
            {summary.issues.map((issue) => (
              <tr key={issue.issueKey}>
                <th scope="row">
                  {openIssue ? (
                    <button className="linklike" onClick={() => openIssue(issue.issueKey)}>
                      {issue.issueKey}
                    </button>
                  ) : (
                    issue.issueKey
                  )}
                  <span className="muted block">{issue.summary}</span>
                </th>
                <td>{issue.status || '—'}</td>
                <td>
                  <VerdictBadge verdict={issue.verdict} />
                  <Reasons reasons={issue.reasons.slice(0, 2)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h4 className="section-title">Blockers</h4>
      {blockers.length === 0 ? (
        <p className="muted">No hard blockers found in the scanned window.</p>
      ) : (
        <ul className="blockers">
          {blockers.map((b) => (
            <li key={b.issueKey}>
              <VerdictBadge verdict={b.verdict} />
              <span className="block">
                <strong>{b.issueKey}</strong> {b.summary}
              </span>
              <Reasons reasons={b.reasons} />
              {b.evidence.length > 0 && (
                <ul className="evidence-list">
                  {b.evidence.map((url) => (
                    <li key={url}>
                      <a href={url} target="_blank" rel="noreferrer noopener">
                        evidence
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
