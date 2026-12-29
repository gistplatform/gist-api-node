import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { mergeAttributes, path, requireId, unwrap } from "../../helpers.js";
import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";

export interface ArticleAuthor {
  id: number;
  full_name: string;
  email: string;
  avatar_url: string;
  [key: string]: unknown;
}

export interface ArticleStatistics {
  views: number;
  reactions: number;
  helpful_reactions: number;
  unhelpful_reactions: number;
  [key: string]: unknown;
}

export type ArticleTranslationStatus = "draft" | "published";

export interface ArticleTranslation {
  author: ArticleAuthor;
  title: string;
  description: string | null;
  html_text: string;
  status: ArticleTranslationStatus;
  created_at: number;
  updated_at: number;
  url: string;
  [key: string]: unknown;
}

export interface Article {
  id: number;
  parent_id: number | null;
  secondary_ids: number[];
  default_locale: string;
  statistics: ArticleStatistics;
  translations: Record<string, ArticleTranslation>;
  [key: string]: unknown;
}

export interface ArticlesListParams {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: "created_at" | "updated_at";
  status?: string;
  collection_id?: string;
  author_id?: number;
}

export interface ArticlesSearchParams {
  search_text?: string;
  language?: string;
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: "created_at" | "updated_at";
}

export interface ArticleTranslationInput {
  title: string;
  description?: string;
  html_text: string;
  status?: ArticleTranslationStatus;
  author_id: number;
  [key: string]: unknown;
}

export interface ArticleCreateRequest {
  translations: Record<string, ArticleTranslationInput>;
  parent_id?: string | number;
  secondary_ids?: (string | number)[];
  [key: string]: unknown;
}

export interface ArticleUpdateRequest {
  translations?: Record<string, ArticleTranslationInput>;
  parent_id?: string | number;
  secondary_ids?: (string | number)[];
  [key: string]: unknown;
}

export interface ArticleDeleteResult {
  message: string;
  [key: string]: unknown;
}

export interface KnowledgebaseAdditionalLanguage {
  code: string;
  visibility: boolean;
  [key: string]: unknown;
}

export interface KnowledgebaseFooterLink {
  title: string;
  link: string;
  [key: string]: unknown;
}

export interface KnowledgebaseSettingTranslation {
  logo?: string;
  footer?: KnowledgebaseFooterLink[];
  favicon?: string;
  fb_link?: string;
  bg_image?: string;
  bg_value?: string;
  og_title?: string;
  seo_index?: boolean;
  text_link?: string;
  homepage_url?: string;
  twitter_link?: string;
  linkedin_link?: string;
  footer_message?: string;
  homepage_title?: string;
  og_description?: string;
  seo_description?: string;
  site_description?: string;
  knowledge_base_name?: string;
  background_color_type?: string;
  [key: string]: unknown;
}

export interface ArticleSettings {
  site_visibility: boolean;
  sub_domain: string | null;
  custom_domain: string | null;
  show_messenger: boolean;
  language: string;
  seo_index: boolean;
  additional_languages: KnowledgebaseAdditionalLanguage[];
  updated_at: number;
  translations: Record<string, KnowledgebaseSettingTranslation>;
  [key: string]: unknown;
}

export interface CollectionTranslation {
  name: string;
  description: string;
  icon: string;
  url: string;
  [key: string]: unknown;
}

export interface Collection {
  id: number;
  parent_id: number | null;
  default_locale: string;
  created_at: number;
  updated_at: number;
  translations: Record<string, CollectionTranslation>;
  [key: string]: unknown;
}

export interface CollectionsListParams {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: "created_at" | "updated_at";
}

export interface CollectionTranslationInput {
  name: string;
  description: string;
  icon: string;
  [key: string]: unknown;
}

export interface CollectionCreateRequest {
  translations: Record<string, CollectionTranslationInput>;
  parent_collection_id?: string | number;
  [key: string]: unknown;
}

export interface CollectionUpdateRequest {
  translations?: Record<string, CollectionTranslationInput>;
  parent_collection_id?: string | number;
  [key: string]: unknown;
}

export interface CollectionDeleteResult {
  message: string;
  [key: string]: unknown;
}

export type CollectionContentItemType = "article" | "collection";

export interface CollectionContentArticleItem {
  type: "article";
  id: number;
  title: string;
  language: string;
  status: ArticleTranslationStatus;
  position: number;
  [key: string]: unknown;
}

export interface CollectionContentCollectionItem {
  type: "collection";
  id: number;
  name: string;
  position: number;
  [key: string]: unknown;
}

export type CollectionContentItem =
  | CollectionContentArticleItem
  | CollectionContentCollectionItem;

export interface CollectionContentsListParams {
  language?: string;
  page?: number;
  per_page?: number;
}

export interface CollectionContentEntryObject {
  type: CollectionContentItemType;
  id: number;
  [key: string]: unknown;
}

export type CollectionContentEntry = string | CollectionContentEntryObject;

export interface CollectionContentsUpdateRequest {
  order?: CollectionContentEntry[];
  move?: CollectionContentEntry[];
  remove?: CollectionContentEntry[];
  position?: number;
  [key: string]: unknown;
}

export interface CollectionContentsUpdateResult {
  success: boolean;
  [key: string]: unknown;
}

export type HelpCenterContentsListParams = CollectionContentsListParams;

export type HelpCenterContentsUpdateRequest = CollectionContentsUpdateRequest;

export type HelpCenterContentsUpdateResult = CollectionContentsUpdateResult;

export type ArticleRedirectTargetType = "article" | "collection" | "help_center";

export type ArticleRedirectStatus =
  | "active"
  | "source_published"
  | "target_unavailable";

export interface ArticleRedirect {
  id: number;
  source_id: number;
  from_url: string;
  locale: string;
  target_type: ArticleRedirectTargetType;
  target_id: number | null;
  anchor: string | null;
  target_title: string | null;
  to_url: string | null;
  status: ArticleRedirectStatus;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

export interface ArticleRedirectsListParams {
  page?: number;
  per_page?: number;
  locale?: string;
  q?: string;
}

export interface ArticleRedirectCreateRequest {
  from_url: string;
  locale: string;
  target_type: ArticleRedirectTargetType;
  target_id?: number | null;
  anchor?: string | null;
  [key: string]: unknown;
}

export interface ArticleRedirectUpdateRequest {
  target_type: ArticleRedirectTargetType;
  target_id?: number | null;
  anchor?: string | null;
  [key: string]: unknown;
}

export interface ArticleRedirectDeleteResult {
  id: number;
  deleted: boolean;
  [key: string]: unknown;
}

export interface Asset {
  url: string;
  content_type: string;
  size: number;
  [key: string]: unknown;
}

export type AssetUploadFile = string | URL | Readable;

export interface AssetUploadOptions {
  filename?: string;
  contentType?: string;
}

export interface NewsCenterLocale {
  code: string;
  default: boolean;
  visible: boolean;
  [key: string]: unknown;
}

export interface NewsCenterLabel {
  name: string;
  bg_color: string;
  text_color: string;
  [key: string]: unknown;
}

export interface NewsCenter {
  id: number;
  name: string;
  default_locale: string;
  locales: NewsCenterLocale[];
  live_status: boolean;
  sub_domain: string;
  custom_domain: string | null;
  url: string;
  labels: NewsCenterLabel[];
  created_at: number;
  updated_at: number;
  [key: string]: unknown;
}

export type NewsItemStatus =
  | "draft"
  | "scheduled"
  | "live"
  | "paused"
  | "expired";

export type NewsItemRequestStatus = "draft" | "live" | "paused";

export type NewsItemBooleanInput = boolean | "true" | "false";

export interface NewsItemTranslation {
  title: string;
  content: string | null;
  excerpt: string | null;
  [key: string]: unknown;
}

export interface NewsItemAuthor {
  id: number;
  email: string;
  firstname: string | null;
  lastname: string | null;
  [key: string]: unknown;
}

export interface NewsItemReactionCounts {
  positive: number;
  neutral: number;
  negative: number;
  [key: string]: unknown;
}

export interface NewsItemStatistics {
  reactions: NewsItemReactionCounts;
  total_views: number;
  unique_views: number;
  total_clicks: number;
  unique_clicks: number;
  [key: string]: unknown;
}

export interface NewsItem {
  id: number;
  news_center_id: number;
  status: NewsItemStatus;
  translations: Record<string, NewsItemTranslation>;
  labels: string[];
  author: NewsItemAuthor;
  is_pinned: boolean;
  send_as_post: boolean;
  reactions_enabled: boolean;
  deliver_silently: boolean;
  cover_image_url: string | null;
  url: string;
  published_at: number | null;
  scheduled_at: number | null;
  expiration_at: number | null;
  statistics: NewsItemStatistics;
  created_at: number;
  updated_at: number;
  [key: string]: unknown;
}

export interface NewsItemsListParams {
  page?: number;
  per_page?: number;
  status?: NewsItemStatus;
  label?: string;
  order_by?: "created_at" | "updated_at" | "published_at";
  order?: "asc" | "desc";
}

export interface NewsItemTranslationInput {
  title: string;
  content?: string | null;
  excerpt?: string | null;
  [key: string]: unknown;
}

export interface NewsItemTranslationUpdate {
  title?: string;
  content?: string | null;
  excerpt?: string | null;
  [key: string]: unknown;
}

export interface NewsItemCreateRequest {
  author_id: number | string;
  translations: Record<string, NewsItemTranslationInput>;
  status?: NewsItemRequestStatus;
  labels?: string[];
  is_pinned?: NewsItemBooleanInput;
  send_as_post?: NewsItemBooleanInput;
  reactions_enabled?: NewsItemBooleanInput;
  deliver_silently?: NewsItemBooleanInput;
  scheduled_at?: number | `${bigint}` | null;
  expiration_at?: number | `${bigint}` | null;
  published_at?: number | `${bigint}`;
  cover_image_url?: string | null;
  [key: string]: unknown;
}

export interface NewsItemUpdateRequest {
  author_id?: number | string;
  status?: NewsItemRequestStatus;
  translations?: Record<string, NewsItemTranslationUpdate | null>;
  labels?: string[];
  is_pinned?: NewsItemBooleanInput;
  send_as_post?: NewsItemBooleanInput;
  reactions_enabled?: NewsItemBooleanInput;
  deliver_silently?: NewsItemBooleanInput;
  scheduled_at?: number | `${bigint}` | null;
  expiration_at?: number | `${bigint}` | null;
  published_at?: number | `${bigint}`;
  cover_image_url?: string | null;
  [key: string]: unknown;
}

export interface NewsItemDeleteResult {
  message: string;
  [key: string]: unknown;
}

export interface NewsShippingPreviewChange {
  topic_id: number;
  idea: string;
  next_idea: string;
  post: string | null;
  next_post: string | null;
  state: string | null;
  live_title: string | null;
  can_update_both: boolean;
  notification: string;
  stops_release: boolean;
  shared_release: boolean;
  [key: string]: unknown;
}

export interface NewsShippingPreview {
  review: string;
  changes: NewsShippingPreviewChange[];
  [key: string]: unknown;
}

export interface NewsShippingPreviewInput {
  idea_ids: (number | string)[];
  ship_posts_on_publish?: boolean;
  shipping_review?: never;
  [key: string]: unknown;
}

export interface Articles {
  list(params?: ArticlesListParams): Promise<Page<Article>>;
  find(id: string | number): Promise<Article>;
  create(attrs: ArticleCreateRequest): Promise<Article>;
  update(id: string | number, attrs: ArticleUpdateRequest): Promise<Article>;
  delete(id: string | number): Promise<ArticleDeleteResult>;
  search(params?: ArticlesSearchParams): Promise<Page<Article>>;
  settings(): Promise<ArticleSettings>;
}

export interface Collections {
  list(params?: CollectionsListParams): Promise<Page<Collection>>;
  find(id: string | number): Promise<Collection>;
  create(attrs: CollectionCreateRequest): Promise<Collection>;
  update(id: string | number, attrs: CollectionUpdateRequest): Promise<Collection>;
  delete(id: string | number): Promise<CollectionDeleteResult>;
  contents(
    collectionId: string | number,
    params?: CollectionContentsListParams,
  ): Promise<Page<CollectionContentItem>>;
  updateContents(
    collectionId: string | number,
    attrs: CollectionContentsUpdateRequest,
  ): Promise<CollectionContentsUpdateResult>;
}

export interface HelpCenter {
  contents(
    params?: HelpCenterContentsListParams,
  ): Promise<Page<CollectionContentItem>>;
  updateContents(
    attrs: HelpCenterContentsUpdateRequest,
  ): Promise<HelpCenterContentsUpdateResult>;
}

export interface ArticleRedirects {
  list(params?: ArticleRedirectsListParams): Promise<Page<ArticleRedirect>>;
  find(id: string | number): Promise<ArticleRedirect>;
  create(attrs: ArticleRedirectCreateRequest): Promise<ArticleRedirect>;
  update(id: string | number, attrs: ArticleRedirectUpdateRequest): Promise<ArticleRedirect>;
  delete(id: string | number): Promise<ArticleRedirectDeleteResult>;
}

export interface Assets {
  upload(file: AssetUploadFile, options?: AssetUploadOptions): Promise<Asset>;
}

export interface NewsCenters {
  list(): Promise<Page<NewsCenter>>;
  find(id: string | number): Promise<NewsCenter>;
}

export interface NewsItems {
  list(
    newsCenterId: string | number,
    params?: NewsItemsListParams,
  ): Promise<Page<NewsItem>>;
  find(newsCenterId: string | number, id: string | number): Promise<NewsItem>;
  create(
    newsCenterId: string | number,
    attrs: NewsItemCreateRequest,
  ): Promise<NewsItem>;
  update(
    newsCenterId: string | number,
    id: string | number,
    attrs: NewsItemUpdateRequest,
  ): Promise<NewsItem>;
  delete(
    newsCenterId: string | number,
    id: string | number,
  ): Promise<NewsItemDeleteResult>;
  shippingPreview(
    newsCenterId: string | number,
    attrs: NewsShippingPreviewInput,
  ): Promise<NewsShippingPreview>;
}

export interface ContentResources {
  readonly articles: Articles;
  readonly collections: Collections;
  readonly helpCenter: HelpCenter;
  readonly articleRedirects: ArticleRedirects;
  readonly assets: Assets;
  readonly newsCenters: NewsCenters;
  readonly newsItems: NewsItems;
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

async function deleteWithMessage<T>(
  transport: Transport,
  pathValue: string,
): Promise<T> {
  return (await transport.request("DELETE", pathValue, {
    expect: "message",
  })) as T;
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

function collectionContentsPath(collectionId: unknown): string {
  return path(
    "collections",
    requireId(collectionId, "collection_id"),
    "contents",
  );
}

function newsItemsPath(newsCenterId: unknown): string {
  return path("news_centers", requireId(newsCenterId, "news_center_id"), "news_items");
}

function newsItemPath(newsCenterId: unknown, id: unknown): string {
  const centerId = requireId(newsCenterId, "news_center_id");
  const itemId = requireId(id);
  return path("news_centers", centerId, "news_items", itemId);
}

function assertNoShippingReview(attrs: Record<string, unknown>): void {
  for (const key of Reflect.ownKeys(attrs)) {
    if (
      key === "shipping_review" ||
      (typeof key === "symbol" && key.description === "shipping_review")
    ) {
      throw new RangeError("shipping_review is not accepted");
    }
  }
}

function normalizeUploadOptions(
  options: AssetUploadOptions | undefined,
): { filename: string | undefined; contentType: string | undefined } {
  if (options === undefined || options === null) {
    return { filename: undefined, contentType: undefined };
  }
  if (typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("options must be an object");
  }
  const { filename, contentType } = options as {
    filename?: unknown;
    contentType?: unknown;
  };
  if (filename !== undefined && filename !== null && typeof filename !== "string") {
    throw new TypeError("filename must be a string");
  }
  if (
    contentType !== undefined &&
    contentType !== null &&
    typeof contentType !== "string"
  ) {
    throw new TypeError("contentType must be a string");
  }
  return {
    filename: typeof filename === "string" ? filename : undefined,
    contentType: typeof contentType === "string" ? contentType : undefined,
  };
}

function chunkToBuffer(chunk: unknown): Buffer {
  if (Buffer.isBuffer(chunk)) {
    return chunk;
  }
  if (typeof chunk === "string") {
    return Buffer.from(chunk, "utf8");
  }
  if (chunk instanceof Uint8Array) {
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }
  throw new TypeError("file stream must yield binary chunks");
}

async function readStream(stream: Readable): Promise<Buffer> {
  if (stream.readableEnded || stream.readableEncoding != null) {
    throw new TypeError("file must be an unread binary stream");
  }
  const chunks: Buffer[] = [];
  for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
    chunks.push(chunkToBuffer(chunk));
  }
  return Buffer.concat(chunks);
}

async function readUpload(
  file: unknown,
): Promise<{ data: Buffer; defaultFilename: string }> {
  if (typeof file === "string") {
    const data = await readFile(file);
    return { data, defaultFilename: basename(file) };
  }
  if (file instanceof URL) {
    const filePath = fileURLToPath(file);
    const data = await readFile(file);
    return { data, defaultFilename: basename(filePath) };
  }
  if (file instanceof Readable) {
    const pathValue = (file as Readable & { path?: unknown }).path;
    const defaultFilename =
      typeof pathValue === "string" && pathValue !== ""
        ? basename(pathValue)
        : "upload";
    const data = await readStream(file);
    return { data, defaultFilename };
  }
  throw new TypeError("file must be an IO or a path");
}

function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[\r\n]/g, "")
    .replaceAll('"', "%22")
    .replaceAll("\\", "%5C");
}

function sanitizeContentType(contentType: string): string {
  return contentType.replace(/[\r\n]/g, "");
}

function buildMultipart(
  data: Buffer,
  filename: string,
  contentType: string,
  boundary: string,
): Buffer {
  const head = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${sanitizeFilename(filename)}"\r\n` +
      `Content-Type: ${sanitizeContentType(contentType)}\r\n\r\n`,
    "utf8",
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  return Buffer.concat([head, data, tail]);
}

export function createContentResources(transport: Transport): ContentResources {
  const articles: Articles = {
    async list(params) {
      return await listPage<Article>(transport, "/articles", "articles", params);
    },
    async find(id) {
      return await getEnvelope<Article>(
        transport,
        path("articles", requireId(id)),
        "article",
      );
    },
    async create(attrs) {
      return await sendEnvelope<Article>(
        transport,
        "POST",
        "/articles",
        attrs,
        "article",
      );
    },
    async update(id, attrs) {
      return await sendEnvelope<Article>(
        transport,
        "PATCH",
        path("articles", requireId(id)),
        attrs,
        "article",
      );
    },
    async delete(id) {
      return await deleteWithMessage<ArticleDeleteResult>(
        transport,
        path("articles", requireId(id)),
      );
    },
    async search(params) {
      return await listPage<Article>(
        transport,
        "/articles/search",
        "articles",
        params,
      );
    },
    async settings() {
      return await getEnvelope<ArticleSettings>(
        transport,
        "/articles/settings",
        "knowledgebase_setting",
      );
    },
  };

  const collections: Collections = {
    async list(params) {
      return await listPage<Collection>(
        transport,
        "/collections",
        "collections",
        params,
      );
    },
    async find(id) {
      return await getEnvelope<Collection>(
        transport,
        path("collections", requireId(id)),
        "collection",
      );
    },
    async create(attrs) {
      return await sendEnvelope<Collection>(
        transport,
        "POST",
        "/collections",
        attrs,
        "collection",
      );
    },
    async update(id, attrs) {
      return await sendEnvelope<Collection>(
        transport,
        "PATCH",
        path("collections", requireId(id)),
        attrs,
        "collection",
      );
    },
    async delete(id) {
      return await deleteWithMessage<CollectionDeleteResult>(
        transport,
        path("collections", requireId(id)),
      );
    },
    async contents(collectionId, params) {
      return await listPage<CollectionContentItem>(
        transport,
        collectionContentsPath(collectionId),
        "items",
        params,
      );
    },
    async updateContents(collectionId, attrs) {
      return (await transport.request(
        "PATCH",
        collectionContentsPath(collectionId),
        {
          body: mergeAttributes(attrs),
          expect: "success",
        },
      )) as CollectionContentsUpdateResult;
    },
  };

  const helpCenter: HelpCenter = {
    async contents(params) {
      return await listPage<CollectionContentItem>(
        transport,
        "/help_center/contents",
        "items",
        params,
      );
    },
    async updateContents(attrs) {
      return (await transport.request("PATCH", "/help_center/contents", {
        body: mergeAttributes(attrs),
        expect: "success",
      })) as HelpCenterContentsUpdateResult;
    },
  };

  const articleRedirects: ArticleRedirects = {
    async list(params) {
      return await listPage<ArticleRedirect>(
        transport,
        "/article_redirects",
        "redirects",
        params,
      );
    },
    async find(id) {
      return await getEnvelope<ArticleRedirect>(
        transport,
        path("article_redirects", requireId(id)),
        "redirect",
      );
    },
    async create(attrs) {
      return await sendEnvelope<ArticleRedirect>(
        transport,
        "POST",
        "/article_redirects",
        attrs,
        "redirect",
      );
    },
    async update(id, attrs) {
      return await sendEnvelope<ArticleRedirect>(
        transport,
        "PATCH",
        path("article_redirects", requireId(id)),
        attrs,
        "redirect",
      );
    },
    async delete(id) {
      return (await transport.request(
        "DELETE",
        path("article_redirects", requireId(id)),
        { expect: "deleted" },
      )) as ArticleRedirectDeleteResult;
    },
  };

  const assets: Assets = {
    async upload(file, options) {
      const { filename, contentType } = normalizeUploadOptions(options);
      const { data, defaultFilename } = await readUpload(file);
      const boundary = `GistAPI-${crypto.randomBytes(16).toString("hex")}`;
      const body = buildMultipart(
        data,
        filename ?? defaultFilename,
        contentType ?? "application/octet-stream",
        boundary,
      );
      const response = await transport.request("POST", "/assets", {
        content: body,
        contentType: `multipart/form-data; boundary=${boundary}`,
        expect: "asset",
      });
      return unwrap(response, "asset") as Asset;
    },
  };

  const newsCenters: NewsCenters = {
    async list() {
      return await listPage<NewsCenter>(
        transport,
        "/news_centers",
        "news_centers",
      );
    },
    async find(id) {
      return await getEnvelope<NewsCenter>(
        transport,
        path("news_centers", requireId(id)),
        "news_center",
      );
    },
  };

  const newsItems: NewsItems = {
    async list(newsCenterId, params) {
      return await listPage<NewsItem>(
        transport,
        newsItemsPath(newsCenterId),
        "news_items",
        params,
      );
    },
    async find(newsCenterId, id) {
      return await getEnvelope<NewsItem>(
        transport,
        newsItemPath(newsCenterId, id),
        "news_item",
      );
    },
    async create(newsCenterId, attrs) {
      return await sendEnvelope<NewsItem>(
        transport,
        "POST",
        newsItemsPath(newsCenterId),
        attrs,
        "news_item",
      );
    },
    async update(newsCenterId, id, attrs) {
      return await sendEnvelope<NewsItem>(
        transport,
        "PATCH",
        newsItemPath(newsCenterId, id),
        attrs,
        "news_item",
      );
    },
    async delete(newsCenterId, id) {
      return await deleteWithMessage<NewsItemDeleteResult>(
        transport,
        newsItemPath(newsCenterId, id),
      );
    },
    async shippingPreview(newsCenterId, attrs) {
      const base = newsItemsPath(newsCenterId);
      const body = mergeAttributes(attrs);
      assertNoShippingReview(body);
      const response = await transport.request(
        "POST",
        `${base}/shipping_preview`,
        { body, expect: "preview" },
      );
      return unwrap(response, "preview") as NewsShippingPreview;
    },
  };

  return {
    articles,
    collections,
    helpCenter,
    articleRedirects,
    assets,
    newsCenters,
    newsItems,
  };
}
