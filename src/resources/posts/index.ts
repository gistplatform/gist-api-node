import { mergeAttributes, path, requireId, unwrap } from "../../helpers.js";
import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";

export type PostState = "draft" | "published" | "unpublished";

export type PostStatus =
  | "open"
  | "considering"
  | "planned"
  | "in_progress"
  | "shipped"
  | "not_planned";

export interface PostContent {
  // New drafts have no text until the first edit.
  title: string | null;
  body_html: string | null;
  board_id: number | null;
  assignee_id: number | null;
  [key: string]: unknown;
}

export interface Post {
  id: number;
  idea_id: number;
  state: PostState;
  version: number;
  status: PostStatus;
  draft: PostContent;
  live: PostContent | null;
  votes: number;
  [key: string]: unknown;
}

export interface PostListParams {
  state?: PostState;
  idea_id?: number;
  page?: number;
  per_page?: number;
}

export interface PostCreateInput {
  idea_id: number;
  [key: string]: unknown;
}

export interface PostUpdateInput {
  title: string;
  body_html: string;
  board_id: number | null;
  assignee_id: number | null;
  version: number;
  [key: string]: unknown;
}

export interface PostPreview {
  post: Post;
  status: PostStatus;
  idea_status: PostStatus;
  audience: Record<string, unknown>;
  names: unknown[];
  image_alts: unknown[];
  links: unknown[];
  images: number;
  review: string;
  [key: string]: unknown;
}

export interface PostStatusPreview {
  topic_id: number;
  idea: PostStatus;
  next_idea: PostStatus;
  post: string | null;
  next_post: string | null;
  state: string | null;
  live_title: string | null;
  can_update_both: boolean;
  notification: string;
  review: string;
  stops_release: boolean;
  shared_release: boolean;
  [key: string]: unknown;
}

export interface PostPreviewInput {
  version: number;
  status: PostStatus;
  [key: string]: unknown;
}

export interface PostPublishInput {
  version: number;
  status: PostStatus;
  review: string;
  [key: string]: unknown;
}

export interface PostUnpublishInput {
  version: number;
  [key: string]: unknown;
}

export interface PostStatusPreviewInput {
  version: number;
  status: PostStatus;
  update_both?: boolean;
  [key: string]: unknown;
}

export interface PostChangeStatusInput {
  version: number;
  status: PostStatus;
  update_both?: boolean;
  review: string;
  [key: string]: unknown;
}

export interface Posts {
  list(params?: PostListParams): Promise<Page<Post>>;
  find(id: string | number): Promise<Post>;
  create(attrs: PostCreateInput): Promise<Post>;
  update(id: string | number, attrs: PostUpdateInput): Promise<Post>;
  preview(
    id: string | number,
    attrs: PostPreviewInput,
  ): Promise<PostPreview>;
  publish(id: string | number, attrs: PostPublishInput): Promise<Post>;
  unpublish(id: string | number, attrs: PostUnpublishInput): Promise<Post>;
  statusPreview(
    id: string | number,
    attrs: PostStatusPreviewInput,
  ): Promise<PostStatusPreview>;
  changeStatus(
    id: string | number,
    attrs: PostChangeStatusInput,
  ): Promise<Post>;
}

export interface PostsResources {
  readonly posts: Posts;
}

export function createPostsResources(transport: Transport): PostsResources {
  const posts: Posts = {
    async list(params) {
      const response = await transport.request("GET", "/posts", {
        query: params as Record<string, unknown> | undefined,
        expect: "posts",
      });
      return new Page<Post>(transport, response, "posts");
    },
    async find(id) {
      const response = await transport.request(
        "GET",
        path("posts", requireId(id)),
        { expect: "post" },
      );
      return unwrap(response, "post") as Post;
    },
    async create(attrs) {
      const response = await transport.request("POST", "/posts", {
        body: mergeAttributes(attrs),
        expect: "post",
      });
      return unwrap(response, "post") as Post;
    },
    async update(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "PATCH",
        path("posts", validated),
        { body: mergeAttributes(attrs), expect: "post" },
      );
      return unwrap(response, "post") as Post;
    },
    async preview(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "POST",
        path("posts", validated, "preview"),
        { body: mergeAttributes(attrs), expect: "preview" },
      );
      return unwrap(response, "preview") as PostPreview;
    },
    async publish(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "POST",
        path("posts", validated, "publish"),
        { body: mergeAttributes(attrs), expect: "post" },
      );
      return unwrap(response, "post") as Post;
    },
    async unpublish(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "POST",
        path("posts", validated, "unpublish"),
        { body: mergeAttributes(attrs), expect: "post" },
      );
      return unwrap(response, "post") as Post;
    },
    async statusPreview(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "POST",
        path("posts", validated, "status_preview"),
        { body: mergeAttributes(attrs), expect: "preview" },
      );
      return unwrap(response, "preview") as PostStatusPreview;
    },
    async changeStatus(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "POST",
        path("posts", validated, "change_status"),
        { body: mergeAttributes(attrs), expect: "post" },
      );
      return unwrap(response, "post") as Post;
    },
  };

  return { posts };
}
