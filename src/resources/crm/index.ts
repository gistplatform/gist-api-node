import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";
import {
  mergeAttributes,
  path,
  rejectLookupParams,
  requireExactlyOne,
  requireId,
  requireNotBlank,
  unwrap,
} from "../../helpers.js";

export interface CompaniesListParams {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
}

export interface CompaniesContactsParams {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
}

export type CompaniesFindByParams =
  | { external_id: string; domain?: never }
  | { domain: string; external_id?: never };

export interface CompanyWriteFields {
  name?: string | null;
  owner_id?: number | null;
  website_url?: string | null;
  industry?: string | null;
  phone_number?: string | null;
  address?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null;
  timezone?: string | null;
  is_public?: string | null;
  profile_image_url?: string | null;
  facebook_company_page?: string | null;
  linkedin_company_page?: string | null;
  linkedin_bio?: string | null;
  twitter_handle?: string | null;
  about_us?: string | null;
  number_of_employees?: number | null;
  founded_year?: number | null;
  annual_revenue?: number | string | null;
  custom_properties?: Record<string, unknown>;
}

export type CompanyCreateInput = CompanyWriteFields &
  (
    | { external_id: string; domain?: string }
    | { domain: string; external_id?: string }
  );

export type CompanyUpdateInput = CompanyWriteFields & {
  external_id?: string;
  domain?: string;
};

export interface Company {
  type: "company";
  id: number;
  external_id: string | null;
  name: string | null;
  domain: string | null;
  owner_id: number | null;
  website_url: string | null;
  industry: string | null;
  phone_number: string | null;
  address: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string | null;
  timezone: string | null;
  is_public: string | null;
  profile_image_url: string | null;
  facebook_company_page: string | null;
  linkedin_company_page: string | null;
  linkedin_bio: string | null;
  twitter_handle: string | null;
  about_us: string | null;
  number_of_employees: number | null;
  founded_year: number | null;
  annual_revenue: number | null;
  custom_properties: Record<string, unknown>;
  contact_count: number | null;
  deal_count: number | null;
  last_seen_at: number | null;
  last_contacted_at: number | null;
  recent_deal_closed_date: number | null;
  created_at: number | null;
  updated_at: number | null;
  recent_deal_amount: number | null;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface CompanyContact {
  id: number;
  email: string | null;
  user_id: string | number | null;
  type?: string | null;
  full_name?: string | null;
  name?: string | null;
  phone_number?: string | null;
  phone?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  salutation?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  company_id?: number | null;
  website_url?: string | null;
  mobile_phone_number?: string | null;
  fax_number?: string | null;
  preferred_language?: string | null;
  industry?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  company_size?: string | null;
  session_count?: number | null;
  avatar?: string | null;
  landing_url?: string | null;
  original_referrer?: string | null;
  last_seen_ip?: string | null;
  last_seen_user_agent?: string | null;
  last_page_seen?: string | null;
  last_referring_site?: string | null;
  number_of_event_completions?: number | null;
  number_of_page_views?: number | null;
  number_of_unique_daily_sessions?: number | null;
  time_of_first_session?: number | null;
  time_of_last_session?: number | null;
  eu_consent?: string | null;
  browser_locale?: string | null;
  location_data?: Record<string, unknown> | null;
  owner?: unknown;
  tags?: unknown[];
  social_profiles?: unknown[];
  custom_properties?: Record<string, unknown>;
  unsubscribed_from_emails?: boolean | null;
  created_at?: number | null;
  updated_at?: number | null;
  [key: string]: unknown;
}

export type CompanyPropertyDataType = "string" | "number" | "boolean" | "date";

export interface CompanyPropertyCreateInput {
  name: string;
  data_type: CompanyPropertyDataType;
  description?: string | null;
}

export interface CompanyProperty {
  id?: number;
  name: string;
  data_type: CompanyPropertyDataType;
  description: string | null;
  default: boolean;
  editable: boolean;
  [key: string]: unknown;
}

export interface NotesListParams {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
}

export interface NoteCreateInput {
  content: string;
  author_id: number | string;
}

export interface NoteUpdateInput {
  content: string;
  updated_by_id?: number | string | null;
}

export interface NoteUser {
  id: number;
  name: string | null;
  email: string | null;
  [key: string]: unknown;
}

export interface ContactNote {
  id: number;
  type: "contact_note";
  contact_id: number;
  content: string;
  author: NoteUser | null;
  updated_by: NoteUser | null;
  created_at: number;
  updated_at: number;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface CompanyNote {
  id: number;
  type: "company_note";
  company_id: number;
  content: string;
  author: NoteUser | null;
  updated_by: null;
  created_at: number;
  updated_at: number;
  deleted?: boolean;
  [key: string]: unknown;
}

export type Note = ContactNote | CompanyNote;

export interface PipelineStageInput {
  name: string;
  probability: number;
}

export interface PipelineCreateInput {
  name: string;
  stages?: PipelineStageInput[];
  is_default?: boolean;
}

export interface PipelineUpdateInput {
  name?: string;
  is_default?: boolean;
}

export interface Pipeline {
  type: "pipeline";
  id: number;
  name: string;
  is_default: boolean;
  stages: Stage[];
  created_at: number;
  updated_at: number;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface StageCreateInput {
  name: string;
  probability: number;
  position?: number;
}

export interface StageUpdateInput {
  name?: string;
  probability?: number;
  position?: number;
}

export interface Stage {
  type: "stage";
  id: number;
  pipeline_id: number;
  name: string;
  position: number | null;
  probability: number | null;
  status: "open" | "won" | "lost";
  created_at: number;
  updated_at: number;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface DealsListParams {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  pipeline_id?: number;
  stage_id?: number;
  owner_id?: number;
  contact_id?: number;
  company_id?: number;
  status?: "open" | "won" | "lost";
}

export interface DealFindByParams {
  external_id: string | number;
}

export interface DealWriteFields {
  external_id?: string;
  name?: string;
  stage_id?: number;
  description?: string | null;
  closed_won_reason?: string | null;
  closed_lost_reason?: string | null;
  amount?: number | string;
  close_at?: number | null;
  owner_id?: number | null;
  company_id?: number | null;
  contact_ids?: Array<number | string>;
  custom_properties?: Record<string, unknown>;
}

export type DealCreateInput = DealWriteFields &
  (
    | { external_id: string; name?: string; stage_id?: number }
    | { name: string; stage_id: number; external_id?: string }
  );

export type DealUpdateInput = DealWriteFields;

export interface Deal {
  type: "deal";
  id: number;
  external_id: string | null;
  name: string;
  description: string | null;
  amount: number;
  status: "open" | "won" | "lost";
  pipeline_id: number | null;
  stage_id: number | null;
  owner_id: number | null;
  company_id: number | null;
  contact_ids: number[];
  close_at: number | null;
  closed_won_reason: string | null;
  closed_lost_reason: string | null;
  custom_properties: Record<string, unknown>;
  owner_assigned_at: number | null;
  created_at: number | null;
  updated_at: number | null;
  previous_stage_id?: number | null;
  previous_pipeline_id?: number | null;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface CompaniesResource {
  list(params?: CompaniesListParams): Promise<Page<Company>>;
  find(id: string | number): Promise<Company>;
  findBy(params: CompaniesFindByParams): Promise<Company>;
  create(input: CompanyCreateInput): Promise<Company>;
  update(id: string | number, input: CompanyUpdateInput): Promise<Company>;
  delete(id: string | number): Promise<Company>;
  contacts(
    id: string | number,
    params?: CompaniesContactsParams,
  ): Promise<Page<CompanyContact>>;
}

export interface CompanyPropertiesResource {
  list(): Promise<Page<CompanyProperty>>;
  create(input: CompanyPropertyCreateInput): Promise<CompanyProperty>;
}

export interface NotesResource<TNote extends Note = Note> {
  list(parentId: string | number, params?: NotesListParams): Promise<Page<TNote>>;
  find(parentId: string | number, id: string | number): Promise<TNote>;
  create(parentId: string | number, input: NoteCreateInput): Promise<TNote>;
  update(
    parentId: string | number,
    id: string | number,
    input: NoteUpdateInput,
  ): Promise<TNote>;
  delete(parentId: string | number, id: string | number): Promise<TNote>;
}

export interface PipelinesResource {
  list(): Promise<Page<Pipeline>>;
  find(id: string | number): Promise<Pipeline>;
  create(input: PipelineCreateInput): Promise<Pipeline>;
  update(id: string | number, input: PipelineUpdateInput): Promise<Pipeline>;
  delete(id: string | number): Promise<Pipeline>;
}

export interface StagesResource {
  list(pipelineId: string | number): Promise<Page<Stage>>;
  find(pipelineId: string | number, id: string | number): Promise<Stage>;
  create(
    pipelineId: string | number,
    input: StageCreateInput,
  ): Promise<Stage>;
  update(
    pipelineId: string | number,
    id: string | number,
    input: StageUpdateInput,
  ): Promise<Stage>;
  delete(pipelineId: string | number, id: string | number): Promise<Stage>;
}

export interface DealsResource {
  list(params?: DealsListParams): Promise<Page<Deal>>;
  find(id: string | number): Promise<Deal>;
  findBy(params: DealFindByParams): Promise<Deal>;
  create(input: DealCreateInput): Promise<Deal>;
  update(id: string | number, input: DealUpdateInput): Promise<Deal>;
  delete(id: string | number): Promise<Deal>;
}

function copyAttributes(input?: unknown): Record<string, unknown> {
  return mergeAttributes(input as Record<string, unknown> | undefined);
}

export function createCompanies(transport: Transport): CompaniesResource {
  return {
    async list(params: CompaniesListParams = {}): Promise<Page<Company>> {
      const query = params as unknown as Record<string, unknown>;
      rejectLookupParams(query, ["external_id", "domain"], "companies.find_by");
      const body = await transport.request("GET", "/companies", {
        query,
        expect: "companies",
      });
      return new Page<Company>(transport, body, "companies", { method: "GET" });
    },

    async find(id: string | number): Promise<Company> {
      const companyId = requireId(id);
      const requestPath = path("companies", companyId);
      const body = await transport.request("GET", requestPath, {
        expect: "company",
      });
      return unwrap(body, "company") as Company;
    },

    async findBy(params?: CompaniesFindByParams): Promise<Company> {
      const values = (params ?? {}) as unknown as Record<string, unknown>;
      const query = requireExactlyOne(["external_id", "domain"], values);
      const body = await transport.request("GET", "/companies", {
        query,
        expect: "company",
      });
      return unwrap(body, "company") as Company;
    },

    async create(input: CompanyCreateInput): Promise<Company> {
      const attrs = copyAttributes(input);
      const body = await transport.request("POST", "/companies", {
        body: attrs,
        expect: "company",
      });
      return unwrap(body, "company") as Company;
    },

    async update(
      id: string | number,
      input: CompanyUpdateInput,
    ): Promise<Company> {
      const companyId = requireId(id);
      const attrs = copyAttributes(input);
      const requestPath = path("companies", companyId);
      const body = await transport.request("PATCH", requestPath, {
        body: attrs,
        expect: "company",
      });
      return unwrap(body, "company") as Company;
    },

    async delete(id: string | number): Promise<Company> {
      const companyId = requireId(id);
      const requestPath = path("companies", companyId);
      const body = await transport.request("DELETE", requestPath, {
        expect: "company",
      });
      return unwrap(body, "company") as Company;
    },

    async contacts(
      id: string | number,
      params: CompaniesContactsParams = {},
    ): Promise<Page<CompanyContact>> {
      const companyId = requireId(id);
      const requestPath = path("companies", companyId, "contacts");
      const body = await transport.request("GET", requestPath, {
        query: params as unknown as Record<string, unknown>,
        expect: "contacts",
      });
      return new Page<CompanyContact>(transport, body, "contacts", {
        method: "GET",
      });
    },
  };
}

export function createCompanyProperties(
  transport: Transport,
): CompanyPropertiesResource {
  return {
    async list(): Promise<Page<CompanyProperty>> {
      const body = await transport.request("GET", "/company_properties", {
        expect: "company_properties",
      });
      return new Page<CompanyProperty>(
        transport,
        body,
        "company_properties",
        { method: "GET" },
      );
    },

    async create(input: CompanyPropertyCreateInput): Promise<CompanyProperty> {
      const attrs = copyAttributes(input);
      const body = await transport.request("POST", "/company_properties", {
        body: attrs,
        expect: "company_property",
      });
      return unwrap(body, "company_property") as CompanyProperty;
    },
  };
}

export function createNotes<TNote extends Note = Note>(
  transport: Transport,
  parent: "contacts" | "companies",
): NotesResource<TNote> {
  const parentName = parent === "contacts" ? "contact_id" : "company_id";

  function notesPath(parentSegment: string): string {
    return path(parent, parentSegment, "notes");
  }

  function notePath(parentSegment: string, noteSegment: string): string {
    return path(parent, parentSegment, "notes", noteSegment);
  }

  return {
    async list(
      parentId: string | number,
      params: NotesListParams = {},
    ): Promise<Page<TNote>> {
      const parentSegment = requireId(parentId, parentName);
      const body = await transport.request("GET", notesPath(parentSegment), {
        query: params as unknown as Record<string, unknown>,
        expect: "notes",
      });
      return new Page<TNote>(transport, body, "notes", { method: "GET" });
    },

    async find(
      parentId: string | number,
      id: string | number,
    ): Promise<TNote> {
      const parentSegment = requireId(parentId, parentName);
      const noteSegment = requireId(id);
      const body = await transport.request(
        "GET",
        notePath(parentSegment, noteSegment),
        { expect: "note" },
      );
      return unwrap(body, "note") as TNote;
    },

    async create(
      parentId: string | number,
      input: NoteCreateInput,
    ): Promise<TNote> {
      const parentSegment = requireId(parentId, parentName);
      const attrs = copyAttributes(input);
      const body = await transport.request("POST", notesPath(parentSegment), {
        body: attrs,
        expect: "note",
      });
      return unwrap(body, "note") as TNote;
    },

    async update(
      parentId: string | number,
      id: string | number,
      input: NoteUpdateInput,
    ): Promise<TNote> {
      const parentSegment = requireId(parentId, parentName);
      const noteSegment = requireId(id);
      const attrs = copyAttributes(input);
      const body = await transport.request(
        "PATCH",
        notePath(parentSegment, noteSegment),
        { body: attrs, expect: "note" },
      );
      return unwrap(body, "note") as TNote;
    },

    async delete(
      parentId: string | number,
      id: string | number,
    ): Promise<TNote> {
      const parentSegment = requireId(parentId, parentName);
      const noteSegment = requireId(id);
      const body = await transport.request(
        "DELETE",
        notePath(parentSegment, noteSegment),
        { expect: "note" },
      );
      return unwrap(body, "note") as TNote;
    },
  };
}

export function createPipelines(transport: Transport): PipelinesResource {
  return {
    async list(): Promise<Page<Pipeline>> {
      const body = await transport.request("GET", "/pipelines", {
        expect: "pipelines",
      });
      return new Page<Pipeline>(transport, body, "pipelines", {
        method: "GET",
      });
    },

    async find(id: string | number): Promise<Pipeline> {
      const pipelineId = requireId(id);
      const body = await transport.request(
        "GET",
        path("pipelines", pipelineId),
        { expect: "pipeline" },
      );
      return unwrap(body, "pipeline") as Pipeline;
    },

    async create(input: PipelineCreateInput): Promise<Pipeline> {
      const attrs = copyAttributes(input);
      const body = await transport.request("POST", "/pipelines", {
        body: attrs,
        expect: "pipeline",
      });
      return unwrap(body, "pipeline") as Pipeline;
    },

    async update(
      id: string | number,
      input: PipelineUpdateInput,
    ): Promise<Pipeline> {
      const pipelineId = requireId(id);
      const attrs = copyAttributes(input);
      const body = await transport.request(
        "PATCH",
        path("pipelines", pipelineId),
        { body: attrs, expect: "pipeline" },
      );
      return unwrap(body, "pipeline") as Pipeline;
    },

    async delete(id: string | number): Promise<Pipeline> {
      const pipelineId = requireId(id);
      const body = await transport.request(
        "DELETE",
        path("pipelines", pipelineId),
        { expect: "pipeline" },
      );
      return unwrap(body, "pipeline") as Pipeline;
    },
  };
}

export function createStages(transport: Transport): StagesResource {
  return {
    async list(pipelineId: string | number): Promise<Page<Stage>> {
      const pipelineSegment = requireId(pipelineId, "pipeline_id");
      const body = await transport.request(
        "GET",
        path("pipelines", pipelineSegment, "stages"),
        { expect: "stages" },
      );
      return new Page<Stage>(transport, body, "stages", { method: "GET" });
    },

    async find(
      pipelineId: string | number,
      id: string | number,
    ): Promise<Stage> {
      const pipelineSegment = requireId(pipelineId, "pipeline_id");
      const stageSegment = requireId(id);
      const body = await transport.request(
        "GET",
        path("pipelines", pipelineSegment, "stages", stageSegment),
        { expect: "stage" },
      );
      return unwrap(body, "stage") as Stage;
    },

    async create(
      pipelineId: string | number,
      input: StageCreateInput,
    ): Promise<Stage> {
      const pipelineSegment = requireId(pipelineId, "pipeline_id");
      const attrs = copyAttributes(input);
      const body = await transport.request(
        "POST",
        path("pipelines", pipelineSegment, "stages"),
        { body: attrs, expect: "stage" },
      );
      return unwrap(body, "stage") as Stage;
    },

    async update(
      pipelineId: string | number,
      id: string | number,
      input: StageUpdateInput,
    ): Promise<Stage> {
      const pipelineSegment = requireId(pipelineId, "pipeline_id");
      const stageSegment = requireId(id);
      const attrs = copyAttributes(input);
      const body = await transport.request(
        "PATCH",
        path("pipelines", pipelineSegment, "stages", stageSegment),
        { body: attrs, expect: "stage" },
      );
      return unwrap(body, "stage") as Stage;
    },

    async delete(
      pipelineId: string | number,
      id: string | number,
    ): Promise<Stage> {
      const pipelineSegment = requireId(pipelineId, "pipeline_id");
      const stageSegment = requireId(id);
      const body = await transport.request(
        "DELETE",
        path("pipelines", pipelineSegment, "stages", stageSegment),
        { expect: "stage" },
      );
      return unwrap(body, "stage") as Stage;
    },
  };
}

export function createDeals(transport: Transport): DealsResource {
  return {
    async list(params: DealsListParams = {}): Promise<Page<Deal>> {
      const query = params as unknown as Record<string, unknown>;
      rejectLookupParams(query, ["external_id"], "deals.find_by");
      const body = await transport.request("GET", "/deals", {
        query,
        expect: "deals",
      });
      return new Page<Deal>(transport, body, "deals", { method: "GET" });
    },

    async find(id: string | number): Promise<Deal> {
      const dealId = requireId(id);
      const body = await transport.request(
        "GET",
        path("deals", dealId),
        { expect: "deal" },
      );
      return unwrap(body, "deal") as Deal;
    },

    async findBy(params?: DealFindByParams): Promise<Deal> {
      const externalId = requireNotBlank("external_id", params?.external_id);
      const body = await transport.request("GET", "/deals", {
        query: { external_id: externalId },
        expect: "deal",
      });
      return unwrap(body, "deal") as Deal;
    },

    async create(input: DealCreateInput): Promise<Deal> {
      const attrs = copyAttributes(input);
      const body = await transport.request("POST", "/deals", {
        body: attrs,
        expect: "deal",
      });
      return unwrap(body, "deal") as Deal;
    },

    async update(
      id: string | number,
      input: DealUpdateInput,
    ): Promise<Deal> {
      const dealId = requireId(id);
      const attrs = copyAttributes(input);
      const body = await transport.request(
        "PATCH",
        path("deals", dealId),
        { body: attrs, expect: "deal" },
      );
      return unwrap(body, "deal") as Deal;
    },

    async delete(id: string | number): Promise<Deal> {
      const dealId = requireId(id);
      const body = await transport.request(
        "DELETE",
        path("deals", dealId),
        { expect: "deal" },
      );
      return unwrap(body, "deal") as Deal;
    },
  };
}
