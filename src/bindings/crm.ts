import type { Transport } from "../transport.js";

export interface Companies {}
export interface CompanyProperties {}
export interface Notes {}
export interface Pipelines {}
export interface Stages {}
export interface Deals {}

export interface CrmResources {
  readonly companies: Companies;
  readonly companyProperties: CompanyProperties;
  readonly contactNotes: Notes;
  readonly companyNotes: Notes;
  readonly pipelines: Pipelines;
  readonly stages: Stages;
  readonly deals: Deals;
}

export function createResources(_transport: Transport): CrmResources {
  return {} as CrmResources;
}
