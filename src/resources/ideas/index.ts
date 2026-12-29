import { mergeAttributes, path, requireId, unwrap } from "../../helpers.js";
import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";

export type IdeaStatus =
  | "open"
  | "considering"
  | "planned"
  | "in_progress"
  | "shipped"
  | "not_planned";

export type IdeaStatusNotification = "none" | "confirmation" | "followers";

export interface Idea {
  id: number;
  title: string;
  description: string | null;
  status: IdeaStatus;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

export interface IdeaStatusPreview {
  topic_id: number;
  idea: IdeaStatus;
  next_idea: IdeaStatus;
  post: string | null;
  next_post: string | null;
  state: string | null;
  live_title: string | null;
  can_update_both: boolean;
  notification: IdeaStatusNotification;
  review: string;
  stops_release: boolean;
  shared_release: boolean;
  [key: string]: unknown;
}

export interface IdeaListParams {
  q?: string;
  status?: IdeaStatus;
  page?: number;
  per_page?: number;
}

export interface IdeaCreateInput {
  title: string;
  description?: string | null;
  [key: string]: unknown;
}

export interface IdeaUpdateInput {
  title?: string;
  description?: string | null;
  [key: string]: unknown;
}

export interface IdeaStatusPreviewInput {
  status: IdeaStatus;
  update_both?: boolean;
  [key: string]: unknown;
}

export interface IdeaChangeStatusInput {
  status: IdeaStatus;
  review: string;
  update_both?: boolean;
  [key: string]: unknown;
}

export type IdeaIssueProviderName =
  | "linear"
  | "github"
  | "jira"
  | `app-${number}`;

export type IdeaIssueExternalProvider = `app-${number}`;

export interface IdeaIssue {
  id: number;
  provider: string;
  identifier: string;
  title: string;
  url?: string;
  state: string;
  state_type?: string;
  sync: boolean;
  updated_at?: string;
  external_id?: string;
  disconnected?: boolean;
  [key: string]: unknown;
}

export interface IdeaIssueProvider {
  provider: string;
  name: string;
  revision: string;
  states: string[];
  enabled: boolean;
  mapping: Record<string, unknown>;
  [key: string]: unknown;
}

export interface IdeaIssueGithubDestination {
  repository: string;
  repository_id: string;
  visibility: string;
  [key: string]: unknown;
}

export interface IdeaIssueJiraDestination {
  site_id: string;
  project_id: string;
  project_name: string;
  issue_type_id: string;
  issue_type_name: string;
  create_enabled: boolean;
  required_fields: unknown[];
  revision: string;
  [key: string]: unknown;
}

export interface IdeaIssuesResult {
  issues: IdeaIssue[];
  providers?: IdeaIssueProvider[];
  github_destination?: IdeaIssueGithubDestination;
  jira_destination?: IdeaIssueJiraDestination | null;
  [key: string]: unknown;
}

export interface IdeaIssueSearchResult {
  issues: Array<{
    external_id: string;
    identifier: string;
    title: string;
    url: string;
    state: string;
    state_type: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export interface IdeaIssueSearchInput {
  provider: IdeaIssueExternalProvider;
  query: string;
  [key: string]: unknown;
}

export interface IdeaIssueCreateInput {
  provider?: IdeaIssueProviderName;
  projects_developer_app_id?: string | number;
  identifier?: string;
  title?: string;
  request_id?: string;
  confirm?: boolean;
  destination?: string;
  github_revision?: string;
  repository?: string;
  repository_id?: string;
  visibility?: string;
  jira_revision?: string;
  fields?: Record<string, string | number>;
  provider_revision?: string;
  [key: string]: unknown;
}

export interface IdeaIssueUpdateInput {
  sync: boolean;
  confirm: boolean;
  [key: string]: unknown;
}

export interface IdeaIssueStatusEventInput {
  delivery_id: string;
  timestamp: number;
  external_id: string;
  state_type: string;
  [key: string]: unknown;
}

export interface IdeaIssueStatusEventResult {
  accepted: boolean;
  [key: string]: unknown;
}

export interface IdeaIssueUnlinkInput {
  confirm: boolean;
  [key: string]: unknown;
}

export interface IdeaIssues {
  list(ideaId: string | number): Promise<IdeaIssuesResult>;
  search(
    ideaId: string | number,
    attrs: IdeaIssueSearchInput,
  ): Promise<IdeaIssueSearchResult>;
  create(
    ideaId: string | number,
    attrs: IdeaIssueCreateInput,
  ): Promise<IdeaIssuesResult>;
  update(
    ideaId: string | number,
    issueId: string | number,
    attrs: IdeaIssueUpdateInput,
  ): Promise<IdeaIssuesResult>;
  refresh(
    ideaId: string | number,
    issueId: string | number,
  ): Promise<IdeaIssuesResult>;
  statusEvent(
    ideaId: string | number,
    issueId: string | number,
    attrs: IdeaIssueStatusEventInput,
  ): Promise<IdeaIssueStatusEventResult>;
  unlink(
    ideaId: string | number,
    issueId: string | number,
    attrs?: IdeaIssueUnlinkInput,
  ): Promise<IdeaIssuesResult>;
}

export interface Ideas {
  list(params?: IdeaListParams): Promise<Page<Idea>>;
  find(id: string | number): Promise<Idea>;
  create(attrs: IdeaCreateInput): Promise<Idea>;
  update(id: string | number, attrs: IdeaUpdateInput): Promise<Idea>;
  statusPreview(
    id: string | number,
    attrs: IdeaStatusPreviewInput,
  ): Promise<IdeaStatusPreview>;
  changeStatus(
    id: string | number,
    attrs: IdeaChangeStatusInput,
  ): Promise<Idea>;
}

export interface IdeasResources {
  readonly ideas: Ideas;
  readonly ideaIssues: IdeaIssues;
}

async function getEnvelope<T>(
  transport: Transport,
  pathValue: string,
  envelope: string,
): Promise<T> {
  const response = await transport.request("GET", pathValue, { expect: envelope });
  return unwrap(response, envelope) as T;
}

async function sendEnvelope<T>(
  transport: Transport,
  method: "POST" | "PATCH",
  pathValue: string,
  attrs: Record<string, unknown>,
  envelope: string,
): Promise<T> {
  const response = await transport.request(method, pathValue, {
    body: mergeAttributes(attrs),
    expect: envelope,
  });
  return unwrap(response, envelope) as T;
}

async function listPage<T>(
  transport: Transport,
  pathValue: string,
  recordsKey: string,
  params?: object,
): Promise<Page<T>> {
  const response = await transport.request("GET", pathValue, {
    query: params as Record<string, unknown> | undefined,
    expect: recordsKey,
  });
  return new Page<T>(transport, response, recordsKey);
}

export function createIdeasResources(transport: Transport): IdeasResources {
  const ideas: Ideas = {
    async list(params) {
      return await listPage<Idea>(transport, "/ideas", "ideas", params);
    },
    async find(id) {
      return await getEnvelope<Idea>(
        transport,
        path("ideas", requireId(id)),
        "idea",
      );
    },
    async create(attrs) {
      return await sendEnvelope<Idea>(transport, "POST", "/ideas", attrs, "idea");
    },
    async update(id, attrs) {
      const validated = requireId(id);
      return await sendEnvelope<Idea>(
        transport,
        "PATCH",
        path("ideas", validated),
        attrs,
        "idea",
      );
    },
    async statusPreview(id, attrs) {
      const validated = requireId(id);
      return await sendEnvelope<IdeaStatusPreview>(
        transport,
        "POST",
        path("ideas", validated, "status_preview"),
        attrs,
        "preview",
      );
    },
    async changeStatus(id, attrs) {
      const validated = requireId(id);
      return await sendEnvelope<Idea>(
        transport,
        "POST",
        path("ideas", validated, "change_status"),
        attrs,
        "idea",
      );
    },
  };

  const ideaIssues: IdeaIssues = {
    async list(ideaId) {
      const validated = requireId(ideaId, "idea_id");
      return (await transport.request(
        "GET",
        path("ideas", validated, "issues"),
        { expect: "issues" },
      )) as IdeaIssuesResult;
    },
    async search(ideaId, attrs) {
      const validated = requireId(ideaId, "idea_id");
      const body = mergeAttributes(attrs);
      return (await transport.request(
        "POST",
        path("ideas", validated, "issues", "search"),
        { body, expect: "issues" },
      )) as IdeaIssueSearchResult;
    },
    async create(ideaId, attrs) {
      const validated = requireId(ideaId, "idea_id");
      const body = mergeAttributes(attrs);
      return (await transport.request(
        "POST",
        path("ideas", validated, "issues"),
        { body, expect: "issues" },
      )) as IdeaIssuesResult;
    },
    async update(ideaId, issueId, attrs) {
      const validatedIdea = requireId(ideaId, "idea_id");
      const validatedIssue = requireId(issueId, "issue_id");
      const body = mergeAttributes(attrs);
      return (await transport.request(
        "PATCH",
        path("ideas", validatedIdea, "issues", validatedIssue),
        { body, expect: "issues" },
      )) as IdeaIssuesResult;
    },
    async refresh(ideaId, issueId) {
      const validatedIdea = requireId(ideaId, "idea_id");
      const validatedIssue = requireId(issueId, "issue_id");
      return (await transport.request(
        "POST",
        path("ideas", validatedIdea, "issues", validatedIssue, "refresh"),
        { expect: "issues" },
      )) as IdeaIssuesResult;
    },
    async statusEvent(ideaId, issueId, attrs) {
      const validatedIdea = requireId(ideaId, "idea_id");
      const validatedIssue = requireId(issueId, "issue_id");
      const body = mergeAttributes(attrs);
      return (await transport.request(
        "POST",
        path("ideas", validatedIdea, "issues", validatedIssue, "status"),
        { body, expect: "accepted" },
      )) as IdeaIssueStatusEventResult;
    },
    async unlink(ideaId, issueId, attrs) {
      const validatedIdea = requireId(ideaId, "idea_id");
      const validatedIssue = requireId(issueId, "issue_id");
      const body = mergeAttributes(attrs);
      return (await transport.request(
        "DELETE",
        path("ideas", validatedIdea, "issues", validatedIssue),
        { body, expect: "issues" },
      )) as IdeaIssuesResult;
    },
  };

  return { ideas, ideaIssues };
}
