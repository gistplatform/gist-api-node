import { inspect } from "node:util";
import { createResources as createPeopleResources } from "./bindings/people.js";
import type { PeopleResources } from "./bindings/people.js";
import { createResources as createCrmResources } from "./bindings/crm.js";
import type { CrmResources } from "./bindings/crm.js";
import { createResources as createContentResources } from "./bindings/content.js";
import type { ContentResources } from "./bindings/content.js";
import { createResources as createIdeasResources } from "./bindings/ideas.js";
import type { IdeasResources } from "./bindings/ideas.js";
import { createResources as createInsightsResources } from "./bindings/insights.js";
import type { InsightsResources } from "./bindings/insights.js";
import { createResources as createRoadmapResources } from "./bindings/roadmap.js";
import type { RoadmapResources } from "./bindings/roadmap.js";
import { createResources as createPostsResources } from "./bindings/posts.js";
import type { PostsResources } from "./bindings/posts.js";
import { createResources as createSupportResources } from "./bindings/support.js";
import type { SupportResources } from "./bindings/support.js";
import { createResources as createCommerceResources } from "./bindings/commerce.js";
import type { CommerceResources } from "./bindings/commerce.js";
import { Transport } from "./transport.js";
import { DEFAULT_BASE_URL } from "./validation.js";

export interface GistClientOptions {
  accessToken: string;
  baseUrl?: string;
  openTimeout?: number;
  readTimeout?: number;
  maxRetries?: number;
}

export interface TokenInfoResult {
  workspace_id: string;
  token_type?: string;
  expires_in?: number;
  app_id?: number | null;
  created_at?: number;
  auth_user_id?: string | number | null;
  scopes?: string;
  [key: string]: unknown;
}

export class GistClient {
  static readonly DEFAULT_BASE_URL = DEFAULT_BASE_URL;

  readonly #transport: Transport;
  readonly #baseUrl: string;

  constructor(options: GistClientOptions) {
    if (options === undefined || options === null) {
      throw new TypeError("accessToken is required");
    }
    if (typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("options must be an object");
    }
    const seams = options as GistClientOptions & {
      pause?: (seconds: number) => void | Promise<void>;
      clock?: () => number;
      uniform?: (low: number, high: number) => number;
    };
    const transport = new Transport({
      accessToken: options.accessToken,
      baseUrl: options.baseUrl,
      openTimeout: options.openTimeout,
      readTimeout: options.readTimeout,
      maxRetries: options.maxRetries,
      pause: seams.pause,
      clock: seams.clock,
      uniform: seams.uniform,
    });
    this.#transport = transport;
    this.#baseUrl = transport.baseUrl;
    const people = createPeopleResources(transport);
    const crm = createCrmResources(transport);
    const content = createContentResources(transport);
    const ideas = createIdeasResources(transport);
    const insights = createInsightsResources(transport);
    const roadmap = createRoadmapResources(transport);
    const posts = createPostsResources(transport);
    const support = createSupportResources(transport);
    const commerce = createCommerceResources(transport);
    Object.assign(this, people, crm, content, ideas, insights, roadmap, posts, support, commerce);
  }

  get baseUrl(): string {
    return this.#baseUrl;
  }

  async tokenInfo(): Promise<TokenInfoResult> {
    return (await this.#transport.request("GET", "/token/info", {
      expect: "workspace_id",
    })) as TokenInfoResult;
  }

  [inspect.custom](): string {
    return `GistClient(baseUrl=${JSON.stringify(this.#baseUrl)})`;
  }

  toString(): string {
    return `GistClient(baseUrl=${JSON.stringify(this.#baseUrl)})`;
  }
}

export interface GistClient extends PeopleResources, CrmResources, ContentResources, IdeasResources, InsightsResources, RoadmapResources, PostsResources, SupportResources, CommerceResources {}
