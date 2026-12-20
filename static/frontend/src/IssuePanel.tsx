// Issue panel view: the readiness verdict for the one issue the panel is
// opened on.
import type { IssueReadinessResponse } from './types';
import {
  ChecksTable,
  Evidence,
  GraphStatus,
  Reasons,
  RefreshBar,
  VerdictBadge,
} from './ui';

export function IssuePanel({
  data,
  loading,
  onRefresh,
}: {
  data: IssueReadinessResponse;
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="stack">
      <div className={`banner banner-${data.verdict.toLowerCase()}`}>
        <VerdictBadge verdict={data.verdict} large />
        <p className="headline">{data.headline}</p>
      </div>

      <RefreshBar onRefresh={onRefresh} loading={loading} generatedAt={data.generatedAt} />

      <Reasons reasons={data.reasons} />

      <h4 className="section-title">Checks</h4>
      <ChecksTable checks={data.checks} />

      <h4 className="section-title">Evidence</h4>
      <Evidence pullRequests={data.pullRequests} deployments={data.deployments} />

      <GraphStatus available={data.graphAvailable} detail={data.graphDetail} source={data.evidenceSource} />
    </div>
  );
}
