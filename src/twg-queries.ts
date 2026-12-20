// The exact Teamwork Graph GraphQL documents ShipSignal sends. They live
// here and only here so a schema drift is a one-line fix.
//
// Source of truth for field names and signatures:
//   - Curated query catalog:
//     https://developer.atlassian.com/platform/teamwork-graph/curated-queries/
//   - Live schema SDL (instance-scoped, requires a signed-in session):
//     GET https://<site>.atlassian.net/gateway/api/graphql/twg/schema
//
// Rules that hold for every document below (verified against the docs):
//   - The operation name must match `[company]_[operation]`, where company
//     is >= 3 chars, operation >= 4 chars, total <= 100 chars. Anything
//     else fails with DataFetchingException even though HTTP says 200.
//   - Curated fields are typed top-level selections (there is NO
//     `curatedQuery(queryKey)` envelope - that is the persisted-Cypher
//     mechanism, which this app deliberately does not use).
//   - Connections are Relay-style (`edges[].node`) and `first` is capped
//     at 25; requesting more is an error. teamwork-graph.ts clamps it.
//   - Every object type returned needs its own scope, including the
//     starting object type; missing scopes drop rows silently (no error).

// The starting-object argument name of the work-item-linked curated
// fields. Atlassian's curated-query catalog documents it as `id: ID!`
// (a Jira work item ARI). If the live SDL ever differs, change this
// constant and nothing else.
export const WORK_ITEM_ARG = 'id';

export const ISSUE_CONTEXT_FIELD = 'jiraWorkItemLinkedExternalPullRequests';
export const ISSUE_DEPLOYMENTS_FIELD = 'jiraWorkItemLinkedExternalDeployments';

// One request per issue: two curated fields in a single document, so a
// panel/radar scan costs one graph call per issue. Deliberately NOT
// aliased: the response keys are the curated field names themselves, which
// is exactly what teamwork-graph.ts parses - no name translation anywhere.
export function issueContextDocument(): string {
  return `query shipsignal_issueContext($ari: ID!, $first: Int = 25) {
  ${ISSUE_CONTEXT_FIELD}(${WORK_ITEM_ARG}: $ari, first: $first) {
    edges {
      node {
        __typename
        ... on ExternalPullRequest {
          id
          displayName
          title
          url
          status
          lastUpdatedAt
        }
      }
    }
  }
  ${ISSUE_DEPLOYMENTS_FIELD}(${WORK_ITEM_ARG}: $ari, first: $first) {
    edges {
      node {
        __typename
        ... on ExternalDeployment {
          id
          displayName
          url
          state
          lastUpdatedAt
          environment {
            displayName
            type
          }
        }
      }
    }
  }
}`;
}

// Jira WorkItem ARI, e.g. ari:cloud:jira:<cloudId>:issue/<id>.
// Format per the ARI spec used across Teamwork Graph docs.
export function jiraIssueAri(cloudId: string, issueId: string): string {
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}
