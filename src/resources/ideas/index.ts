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

  return { ideas };
}
