import { path, requireId, unwrap } from "../../helpers.js";
import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";

export interface Board {
  id: number;
  name: string;
  [key: string]: unknown;
}

export interface BoardListParams {
  page?: number;
  per_page?: number;
}

export interface Boards {
  list(params?: BoardListParams): Promise<Page<Board>>;
  find(id: string | number): Promise<Board>;
}

export type RoadmapStatus =
  | "open"
  | "considering"
  | "planned"
  | "in_progress"
  | "shipped"
  | "not_planned";

export interface RoadmapPost {
  id: number;
  title: string;
  body_html: string | null;
  board_id: number | null;
  status: RoadmapStatus;
  votes: number;
  published_at: string;
  [key: string]: unknown;
}

export interface RoadmapListParams {
  board_id?: number;
  status?: RoadmapStatus;
  page?: number;
  per_page?: number;
}

export interface Roadmap {
  list(params?: RoadmapListParams): Promise<Page<RoadmapPost>>;
  find(postId: string | number): Promise<RoadmapPost>;
}

export interface RoadmapResources {
  readonly boards: Boards;
  readonly roadmap: Roadmap;
}

export function createRoadmapResources(transport: Transport): RoadmapResources {
  const boards: Boards = {
    async list(params) {
      const response = await transport.request("GET", "/boards", {
        query: params as Record<string, unknown> | undefined,
        expect: "boards",
      });
      return new Page<Board>(transport, response, "boards");
    },
    async find(id) {
      const response = await transport.request(
        "GET",
        path("boards", requireId(id)),
        { expect: "board" },
      );
      return unwrap(response, "board") as Board;
    },
  };

  const roadmap: Roadmap = {
    async list(params) {
      const response = await transport.request("GET", "/roadmap", {
        query: params as Record<string, unknown> | undefined,
        expect: "roadmap",
      });
      return new Page<RoadmapPost>(transport, response, "roadmap");
    },
    async find(postId) {
      const response = await transport.request(
        "GET",
        path("roadmap", requireId(postId, "post_id")),
        { expect: "post" },
      );
      return unwrap(response, "post") as RoadmapPost;
    },
  };

  return { boards, roadmap };
}
