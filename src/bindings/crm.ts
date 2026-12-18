import type { Transport } from "../transport.js";
import {
  createCompanies,
  createCompanyProperties,
  createDeals,
  createNotes,
  createPipelines,
  createStages,
} from "../resources/crm/index.js";
import type {
  CompaniesResource,
  CompanyNote,
  CompanyPropertiesResource,
  ContactNote,
  DealsResource,
  NotesResource,
  PipelinesResource,
  StagesResource,
} from "../resources/crm/index.js";

export type {
  CompaniesContactsParams,
  CompaniesFindByParams,
  CompaniesListParams,
  Company,
  CompanyContact,
  CompanyCreateInput,
  CompanyNote,
  CompanyProperty,
  CompanyPropertyCreateInput,
  CompanyPropertyDataType,
  CompanyUpdateInput,
  CompanyWriteFields,
  ContactNote,
  Deal,
  DealCreateInput,
  DealFindByParams,
  DealUpdateInput,
  DealWriteFields,
  DealsListParams,
  Note,
  NoteCreateInput,
  NoteUpdateInput,
  NoteUser,
  NotesListParams,
  Pipeline,
  PipelineCreateInput,
  PipelineStageInput,
  PipelineUpdateInput,
  Stage,
  StageCreateInput,
  StageUpdateInput,
} from "../resources/crm/index.js";

export type Companies = CompaniesResource;
export type CompanyProperties = CompanyPropertiesResource;
export type Notes<TNote extends ContactNote | CompanyNote = ContactNote | CompanyNote> =
  NotesResource<TNote>;
export type Pipelines = PipelinesResource;
export type Stages = StagesResource;
export type Deals = DealsResource;

export interface CrmResources {
  readonly companies: Companies;
  readonly companyProperties: CompanyProperties;
  readonly contactNotes: Notes<ContactNote>;
  readonly companyNotes: Notes<CompanyNote>;
  readonly pipelines: Pipelines;
  readonly stages: Stages;
  readonly deals: Deals;
}

export function createResources(transport: Transport): CrmResources {
  return {
    companies: createCompanies(transport),
    companyProperties: createCompanyProperties(transport),
    contactNotes: createNotes<ContactNote>(transport, "contacts"),
    companyNotes: createNotes<CompanyNote>(transport, "companies"),
    pipelines: createPipelines(transport),
    stages: createStages(transport),
    deals: createDeals(transport),
  };
}
