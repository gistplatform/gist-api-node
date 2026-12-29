import { mergeAttributes, path, requireId, unwrap } from "../../helpers.js";
import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";

export type InsightOrigin = "gist" | "external";

export type InsightKind = "asked" | "struggled";

export interface Insight {
  id: number;
  origin: InsightOrigin;
  quote: string;
  kind: InsightKind;
  said_at: string;
  source_name: string | null;
  source_url: string | null;
  external_id: string | null;
  conversation_id: number | null;
  message_id: number | null;
  quote_start: number | null;
  quote_length: number | null;
  idea_id: number | null;
  contact_id: number | null;
  found_by_ai: boolean;
  [key: string]: unknown;
}

export interface InsightListParams {
  q?: string;
  origin?: InsightOrigin;
  source_name?: string;
  kind?: InsightKind;
  idea_id?: number;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface InsightCreateInput {
  origin: InsightOrigin;
  kind: InsightKind;
  quote: string;
  idea_id?: number | null;
  request_id?: string;
  said_at?: string;
  source_name?: string | null;
  source_url?: string | null;
  external_id?: string | null;
  contact_id?: number | null;
  conversation_id?: number;
  message_id?: number;
  quote_start?: number;
  quote_length?: number;
  [key: string]: unknown;
}

export interface InsightUpdateInput {
  kind?: InsightKind;
  quote?: string;
  said_at?: string;
  source_name?: string | null;
  source_url?: string | null;
  external_id?: string | null;
  contact_id?: number | null;
  idea_id?: number | null;
  [key: string]: unknown;
}

export interface Insights {
  list(params?: InsightListParams): Promise<Page<Insight>>;
  find(id: string | number): Promise<Insight>;
  create(attrs: InsightCreateInput): Promise<Insight>;
  update(id: string | number, attrs: InsightUpdateInput): Promise<Insight>;
}

export interface InsightsResources {
  readonly insights: Insights;
}

export function createInsightsResources(transport: Transport): InsightsResources {
  const insights: Insights = {
    async list(params) {
      const response = await transport.request("GET", "/insights", {
        query: params as Record<string, unknown> | undefined,
        expect: "insights",
      });
      return new Page<Insight>(transport, response, "insights");
    },
    async find(id) {
      const response = await transport.request(
        "GET",
        path("insights", requireId(id)),
        { expect: "insight" },
      );
      return unwrap(response, "insight") as Insight;
    },
    async create(attrs) {
      const response = await transport.request("POST", "/insights", {
        body: mergeAttributes(attrs),
        expect: "insight",
      });
      return unwrap(response, "insight") as Insight;
    },
    async update(id, attrs) {
      const validated = requireId(id);
      const response = await transport.request(
        "PATCH",
        path("insights", validated),
        { body: mergeAttributes(attrs), expect: "insight" },
      );
      return unwrap(response, "insight") as Insight;
    },
  };

  return { insights };
}
