import type { Transport } from "../transport.js";

export interface Contacts {}
export interface Conversations {}
export interface Events {}
export interface Tags {}
export interface SubscriptionTypes {}
export interface Segments {}
export interface Forms {}
export interface Campaigns {}
export interface Teams {}
export interface Teammates {}

export interface PeopleResources {
  readonly contacts: Contacts;
  readonly conversations: Conversations;
  readonly events: Events;
  readonly tags: Tags;
  readonly subscriptionTypes: SubscriptionTypes;
  readonly segments: Segments;
  readonly forms: Forms;
  readonly campaigns: Campaigns;
  readonly teams: Teams;
  readonly teammates: Teammates;
}

export function createResources(_transport: Transport): PeopleResources {
  return {} as PeopleResources;
}
