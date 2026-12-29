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

export interface Posts {
  list(params?: PostListParams): Promise<Page<Post>>;
  find(id: string | number): Promise<Post>;
  create(attrs: PostCreateInput): Promise<Post>;
  update(id: string | number, attrs: PostUpdateInput): Promise<Post>;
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
  };

  return { posts };
}
