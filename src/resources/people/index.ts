import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";
import type {
  ConversationConvertToTicketInput,
  Ticket,
} from "../support/index.js";
import {
  mergeAttributes,
  mergeForced,
  path,
  requireExactlyOne,
  requireId,
  requireNotBlank,
  unwrap,
} from "../../helpers.js";

// Node binding adaptations used throughout this module:
// - API/Kwarg attribute maps become one named-field object passed positionally.
// - Ruby/List is Page<T>; pagination follows links through Transport.followLink.
// - Local validation raises native TypeError/RangeError before network I/O.

export type PeopleId = string | number;

function getPage<T>(
  transport: Transport,
  requestPath: string,
  recordsKey: string,
  query?: object,
): Promise<Page<T>> {
  return transport
    .request("GET", requestPath, {
      query: query as Record<string, unknown> | undefined,
      expect: recordsKey,
    })
    .then((body) => new Page<T>(transport, body, recordsKey));
}

// ---- contacts --------------------------------------------------------------

export interface ContactLocationData {
  street_address?: string | null;
  city_name?: string | null;
  region_name?: string | null;
  country_name?: string | null;
  country_code?: string | null;
  continent_name?: string | null;
  continent_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  postal_code?: string | null;
  time_zone?: string | null;
  utc_offset?: number | null;
  [key: string]: unknown;
}

export interface ContactSocialProfile {
  name?: string;
  id?: string;
  username?: string;
  url?: string;
  [key: string]: unknown;
}

export interface ContactTag {
  id?: PeopleId;
  name?: string;
  [key: string]: unknown;
}

export interface ContactSegment {
  id?: PeopleId;
  name?: string;
  created_at?: number;
  updated_at?: number;
  [key: string]: unknown;
}

export interface ContactOwner {
  id?: PeopleId;
  name?: string | null;
  email?: string | null;
  [key: string]: unknown;
}

export interface Contact {
  type?: string | null;
  id: PeopleId;
  full_name?: string | null;
  name?: string | null;
  email?: string | null;
  user_id?: string | number | null;
  phone_number?: string | null;
  phone?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  salutation?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  company_id?: number | string | null;
  website_url?: string | null;
  mobile_phone_number?: string | null;
  fax_number?: string | null;
  preferred_language?: string | null;
  industry?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  company_size?: string | number | null;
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
  eu_consent?: string | boolean | null;
  browser_locale?: string | null;
  location_data?: ContactLocationData | null;
  owner?: ContactOwner | null;
  created_at?: number | null;
  updated_at?: number | null;
  signed_up_at?: number | null;
  last_seen_at?: number | null;
  last_contacted_at?: number | null;
  tags?: ContactTag[];
  segments?: ContactSegment[];
  social_profiles?: ContactSocialProfile[] | null;
  custom_properties?: Record<string, unknown> | null;
  unsubscribed_from_emails?: boolean | string | null;
  [key: string]: unknown;
}

interface ContactCreateFields {
  id?: PeopleId;
  user_id?: string | number;
  email?: string;
  name?: string;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  salutation?: string;
  job_title?: string;
  company_name?: string;
  website_url?: string;
  phone?: string;
  phone_number?: string;
  mobile_phone_number?: string;
  street_address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  fax_number?: string;
  industry?: string;
  preferred_language?: string;
  date_of_birth?: string;
  gender?: string;
  company_size?: string;
  owner_id?: number;
  signed_up_at?: number;
  last_seen_at?: number;
  unsubscribed_from_emails?: boolean | string;
  last_seen_ip?: string;
  last_seen_user_agent?: string;
  custom_properties?: Record<string, unknown>;
  tags?: string[];
  company_id?: number | null;
  company_external_id?: string;
  [key: string]: unknown;
}

export type ContactCreateInput = ContactCreateFields &
  (
    | { id: PeopleId }
    | { user_id: string | number }
    | { email: string }
  );

export type ContactLookup =
  | { email: string; user_id?: undefined }
  | { user_id: string | number; email?: undefined };

export interface ContactListOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
  status?: "active" | "unsubscribed" | "bounced";
  created_since?: number;
  tag_id?: number;
  segment_id?: number;
  form_id?: number;
  campaign_id?: number;
  email_like?: string;
  search_user_id?: string;
  search_email?: string;
}

export type ContactCompanyInput =
  | { id: number; external_id?: never; [key: string]: unknown }
  | { id?: never; external_id: string; [key: string]: unknown };

export interface ContactCompany {
  type?: string;
  id: PeopleId;
  external_id?: string | null;
  name?: string | null;
  domain?: string | null;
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
  is_public?: boolean | null;
  profile_image_url?: string | null;
  facebook_company_page?: string | null;
  linkedin_company_page?: string | null;
  linkedin_bio?: string | null;
  twitter_handle?: string | null;
  about_us?: string | null;
  number_of_employees?: number | null;
  founded_year?: number | null;
  annual_revenue?: number | null;
  custom_properties?: Record<string, unknown> | null;
  contact_count?: number;
  deal_count?: number;
  last_seen_at?: number | null;
  last_contacted_at?: number | null;
  recent_deal_closed_date?: number | null;
  created_at?: number | null;
  updated_at?: number | null;
  recent_deal_amount?: number | null;
  [key: string]: unknown;
}

export interface ContactBatchCreateResult {
  status?: string;
  batch_id: string;
  queued_contacts?: number;
  [key: string]: unknown;
}

// The import job uses different casing for record and field errors.
export type ContactBatchError = (
  | { Email: string | null; Reason: string; email?: never; reason?: never }
  | { email: string | null; reason: string; Email?: never; Reason?: never }
) & { [key: string]: unknown };

export interface ContactBatchStatus {
  status?: string;
  imported_contacts?: number;
  errors?: ContactBatchError[];
  [key: string]: unknown;
}

function contactIdentifierQuery(
  lookup: ContactLookup | null | undefined,
): Record<string, unknown> {
  if (
    lookup !== null &&
    lookup !== undefined &&
    (typeof lookup !== "object" || Array.isArray(lookup))
  ) {
    throw new TypeError("lookup must be an object");
  }
  const values = (lookup ?? {}) as Record<string, unknown>;
  const query = requireExactlyOne(["email", "user_id"], values);
  if (query.email !== undefined) {
    if (typeof query.email !== "string") {
      throw new TypeError("email must be a string");
    }
  } else {
    const userId = query.user_id;
    if (
      typeof userId !== "string" &&
      (typeof userId !== "number" || !Number.isInteger(userId))
    ) {
      throw new TypeError("user_id must be a string or integer");
    }
  }
  return query;
}

export interface Contacts {
  list(options?: ContactListOptions): Promise<Page<Contact>>;
  find(id: PeopleId): Promise<Contact>;
  findBy(lookup: ContactLookup): Promise<Contact>;
  create(attrs: ContactCreateInput): Promise<Contact>;
  delete(id: PeopleId): Promise<Contact>;
  deleteBy(lookup: ContactLookup): Promise<Contact>;
  batchCreate(contacts: ContactCreateInput[]): Promise<ContactBatchCreateResult>;
  batchStatus(batchId: PeopleId): Promise<ContactBatchStatus>;
  companies(contactId: PeopleId): Promise<Page<ContactCompany>>;
  addCompany(
    contactId: PeopleId,
    attrs: ContactCompanyInput,
  ): Promise<ContactCompany>;
  removeCompany(contactId: PeopleId, companyId: PeopleId): Promise<ContactCompany>;
}

// ---- conversations ---------------------------------------------------------

export interface ConversationContact {
  type?: string | null;
  id?: PeopleId;
  user_id?: string | number | null;
  email?: string | null;
  name?: string | null;
  avatar?: string | null;
  [key: string]: unknown;
}

export interface ConversationAssignee {
  type?: string;
  id?: PeopleId;
  name?: string;
  email?: string;
  [key: string]: unknown;
}

export interface ConversationTeammate {
  id?: PeopleId;
  name?: string;
  email?: string;
  avatar?: string | null;
  agent_status?: string;
  last_active_on?: number;
  away_mode_enabled?: boolean;
  team_ids?: PeopleId[];
  has_inbox_seat?: boolean | null;
  [key: string]: unknown;
}

export interface ConversationRating {
  rating?: string | number;
  remark?: string | null;
  created_at?: string | number | null;
  contact?: { id?: PeopleId; [key: string]: unknown };
  teammate?: {
    id?: PeopleId;
    name?: string | null;
    email?: string | null;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface ConversationStatistics {
  first_contact_reply_at?: number | null;
  last_contact_reply_at?: number | null;
  first_teammate_reply_at?: number | null;
  last_teammate_reply_at?: number | null;
  first_assignment_at?: number | null;
  last_assignment_at?: number | null;
  last_assignment_teammate_reply_at?: number | null;
  first_close_at?: number | null;
  last_close_at?: number | null;
  last_close_by?: {
    id?: PeopleId;
    name?: string | null;
    email?: string | null;
  } | null;
  [key: string]: unknown;
}

export interface Conversation {
  id: PeopleId;
  created_at?: number;
  updated_at?: number;
  channel?: string | null;
  assignee?: ConversationAssignee | null;
  open?: boolean;
  state?: string;
  /** ISO 8601 timestamp. */
  snoozed_until?: string | null;
  priority?: string;
  teammates?: ConversationTeammate[];
  read?: boolean;
  waiting_since?: number | null;
  conversation_identifier?: string;
  title?: string | null;
  contacts?: (ConversationContact | null)[];
  tags?: ContactTag[];
  custom_properties?: Record<string, unknown>;
  conversation_rating?: ConversationRating;
  count_messages?: number;
  statistics?: ConversationStatistics;
  [key: string]: unknown;
}

export interface ConversationMessageAuthor {
  type?: string;
  id?: PeopleId;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  [key: string]: unknown;
}

export interface ConversationMessage {
  id: PeopleId;
  message_type?: string;
  is_inbound?: boolean;
  conversation_id?: PeopleId;
  created_at?: number;
  updated_at?: number;
  channel?: string | null;
  author?: ConversationMessageAuthor | null;
  body?: string;
  mentioned_users?: ConversationTeammate[];
  [key: string]: unknown;
}

export interface ConversationCount {
  open?: number;
  closed?: number;
  snoozed?: number;
  unassigned?: number;
  assigned?: number;
  [key: string]: unknown;
}

export interface ConversationTeamCount {
  id?: number;
  name?: string;
  open?: number;
  snoozed?: number;
  closed?: number;
  [key: string]: unknown;
}

export interface ConversationTeamCounts {
  teams?: ConversationTeamCount[];
  [key: string]: unknown;
}

export interface ConversationTeammateCount {
  id?: number;
  name?: string;
  open?: number;
  snoozed?: number;
  closed?: number;
  [key: string]: unknown;
}

export interface ConversationTeammateCounts {
  teammates?: ConversationTeammateCount[];
  [key: string]: unknown;
}

export interface ConversationListOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
  sort?: string;
  status?: "all" | "open" | "closed" | "pending" | "snoozed";
  updated_since?: number;
  created_since?: number;
  starting_after?: string;
}

export interface ConversationSearchOptions extends ConversationListOptions {}

export interface ConversationFilterCondition {
  key: string;
  operator: string;
  value: unknown;
  [key: string]: unknown;
}

export interface ConversationFilterBlock {
  criteria: ConversationFilterCondition[];
  [key: string]: unknown;
}

export type ConversationFilterQuery = ConversationFilterBlock[];

export interface ConversationContactFrom {
  id?: PeopleId;
  user_id?: string | number;
  email?: string;
  type?: string;
  [key: string]: unknown;
}

export interface ConversationReplyFrom {
  type: "contact" | "teammate" | "bot";
  id?: PeopleId;
  user_id?: string | number;
  email?: string;
  teammate_id?: number;
  [key: string]: unknown;
}

export interface ConversationCreateInput {
  from: ConversationContactFrom;
  body: string;
  title?: string;
  message_type?: "reply" | "note";
  custom_properties?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ConversationUpdateInput {
  state?: "open" | "closed" | "snoozed" | "pending";
  status?: "open" | "closed" | "snoozed" | "pending";
  snooze_until?: number;
  title?: string;
  custom_properties?: Record<string, unknown>;
  teammate_id?: number;
  email?: string;
  type?: "bot";
  from?: { type?: string; teammate_id?: number; [key: string]: unknown };
  [key: string]: unknown;
}

export interface ConversationReplyInput {
  message_type: "reply" | "note";
  body: string;
  from: ConversationReplyFrom;
  sent_from_device?: "slack";
  [key: string]: unknown;
}

export interface ConversationAssignInput {
  teammate_id?: number;
  email?: string;
  type?: "bot";
  from?: { type?: string; teammate_id?: number; [key: string]: unknown };
  assignee_id?: number | null;
  assignee_type?: "teammate" | "team";
  [key: string]: unknown;
}

export interface ConversationPrioritizeInput {
  priority: "priority" | "not_priority";
  teammate_id?: number;
  email?: string;
  type?: "bot";
  from?: { type?: string; teammate_id?: number; [key: string]: unknown };
  [key: string]: unknown;
}

export interface ConversationTagInput {
  tags: string;
  message_id?: number;
  [key: string]: unknown;
}

export interface ConversationUntagInput {
  tag_id: number;
  message_id?: number;
  [key: string]: unknown;
}

export interface ConversationMessagesOptions {
  page?: number;
  per_page?: number;
  with_notes?: boolean;
}

export interface Conversations {
  list(options?: ConversationListOptions): Promise<Page<Conversation>>;
  search(
    filterQuery?: ConversationFilterQuery | null,
    options?: ConversationSearchOptions,
  ): Promise<Page<Conversation>>;
  find(id: PeopleId): Promise<Conversation>;
  create(attrs: ConversationCreateInput): Promise<Conversation>;
  convertToTicket(
    conversationId: PeopleId,
    attrs: ConversationConvertToTicketInput,
  ): Promise<Ticket>;
  update(id: PeopleId, attrs?: ConversationUpdateInput): Promise<Conversation>;
  delete(id: PeopleId): Promise<Conversation>;
  messages(
    id: PeopleId,
    options?: ConversationMessagesOptions,
  ): Promise<Page<ConversationMessage>>;
  reply(id: PeopleId, attrs: ConversationReplyInput): Promise<ConversationMessage>;
  assign(id: PeopleId, attrs?: ConversationAssignInput): Promise<Conversation>;
  unassign(id: PeopleId, attrs?: ConversationAssignInput): Promise<Conversation>;
  prioritize(id: PeopleId, attrs: ConversationPrioritizeInput): Promise<Conversation>;
  counts(): Promise<ConversationCount>;
  teamCounts(): Promise<ConversationTeamCounts>;
  teammateCounts(): Promise<ConversationTeammateCounts>;
  tag(id: PeopleId, attrs: ConversationTagInput): Promise<Conversation>;
  untag(id: PeopleId, attrs: ConversationUntagInput): Promise<Conversation>;
}

// ---- events ----------------------------------------------------------------

export interface Event {
  id: PeopleId;
  name?: string | null;
  user_id?: string | number | null;
  email?: string | null;
  properties?: Record<string, unknown> | null;
  occurred_at?: number | string | null;
  [key: string]: unknown;
}

export interface EventListOptions {
  event_type?: string;
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
}

interface EventTrackFields {
  event_name: string;
  id?: PeopleId;
  user_id?: string | number;
  email?: string;
  properties?: Record<string, unknown>;
  occurred_at?: number;
  [key: string]: unknown;
}

export type EventTrackInput = EventTrackFields &
  (
    | { id: PeopleId }
    | { user_id: string | number }
    | { email: string }
  );

export interface Events {
  list(options?: EventListOptions): Promise<Page<Event>>;
  track(attrs: EventTrackInput): Promise<Event>;
}

// ---- tags ------------------------------------------------------------------

export interface Tag {
  id: PeopleId;
  name: string;
  [key: string]: unknown;
}

export interface TagListOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
}

export interface TagCreateInput {
  name: string;
}

export interface TagUpdateInput {
  name: string;
}

export interface TagContactIdentifier {
  id?: PeopleId;
  user_id?: string | number;
  email?: string;
  untag?: boolean;
  [key: string]: unknown;
}

export interface TagContactsInput {
  name: string;
  contacts: TagContactIdentifier[];
  id?: PeopleId | null;
}

function requireTagName(value: unknown): string {
  if (value === null || value === undefined) {
    throw new RangeError("name is required");
  }
  if (typeof value !== "string") {
    throw new TypeError("name must be a string");
  }
  if (value.trim() === "") {
    throw new RangeError("name is required");
  }
  return value;
}

function requireTagContacts(value: unknown): TagContactIdentifier[] {
  if (!Array.isArray(value)) {
    throw new TypeError("contacts must be a non-empty array");
  }
  if (value.length === 0) {
    throw new RangeError("contacts must be a non-empty array");
  }
  for (const contact of value) {
    if (
      typeof contact !== "object" ||
      contact === null ||
      Array.isArray(contact)
    ) {
      throw new TypeError("each contact must be a map");
    }
  }
  return value as TagContactIdentifier[];
}

function tagContactsBody(
  input: TagContactsInput,
  untag: boolean,
): Record<string, unknown> {
  const source = (input ?? {}) as Partial<TagContactsInput>;
  const name = requireTagName(source.name);
  const contacts = requireTagContacts(source.contacts);
  const bodyContacts = untag
    ? contacts.map((contact) => ({ ...contact, untag: true }))
    : contacts;
  const body: Record<string, unknown> = { name, contacts: bodyContacts };
  if (source.id !== undefined && source.id !== null) {
    body.id = source.id;
  }
  return body;
}

export interface Tags {
  list(options?: TagListOptions): Promise<Page<Tag>>;
  create(attrs: TagCreateInput): Promise<Tag>;
  update(id: PeopleId, attrs: TagUpdateInput): Promise<Tag>;
  tagContacts(attrs: TagContactsInput): Promise<Tag>;
  untagContacts(attrs: TagContactsInput): Promise<Tag>;
  delete(id: PeopleId): Promise<Tag>;
}

// ---- subscription types ----------------------------------------------------

export interface SubscriptionType {
  id: PeopleId;
  name: string;
  description?: string | null;
  contact_count?: number | null;
  status?: string | null;
  display_order?: number | null;
  [key: string]: unknown;
}

interface SubscriptionTypeActionFields {
  email?: string;
  user_id?: string | number;
  contact_id?: number;
  subscribed_status?: boolean;
  [key: string]: unknown;
}

export type SubscriptionTypeActionInput = SubscriptionTypeActionFields &
  (
    | { email: string }
    | { user_id: string | number }
    | { contact_id: number }
  );

export interface SubscriptionTypeContact extends Contact {
  subscribed_status?: boolean;
}

export interface SubscriptionTypes {
  list(): Promise<Page<SubscriptionType>>;
  find(id: PeopleId): Promise<SubscriptionType>;
  subscribe(
    id: PeopleId,
    attrs: SubscriptionTypeActionInput,
  ): Promise<SubscriptionTypeContact>;
  unsubscribe(
    id: PeopleId,
    attrs: SubscriptionTypeActionInput,
  ): Promise<SubscriptionTypeContact>;
}

// ---- segments --------------------------------------------------------------

export interface Segment {
  id: PeopleId;
  name: string;
  created_at?: number;
  updated_at?: number;
  count?: number;
  [key: string]: unknown;
}

export interface SegmentListOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
  include_count?: boolean;
}

export interface SegmentFindOptions {
  include_count?: boolean;
}

export interface Segments {
  list(options?: SegmentListOptions): Promise<Page<Segment>>;
  find(id: PeopleId, options?: SegmentFindOptions): Promise<Segment>;
}

// ---- forms -----------------------------------------------------------------

export interface FormField {
  key?: string;
  label?: string;
  is_required?: boolean | string;
  type?: string;
  [key: string]: unknown;
}

export interface Form {
  id: PeopleId;
  title?: string | null;
  created_at?: number;
  form_type?: string;
  status?: string;
  fields?: FormField[];
  [key: string]: unknown;
}

export interface FormListOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
  title?: string;
  status?: "live" | "draft" | "paused";
}

export interface FormSubmissionsOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
  subscription_state?: "unconfirmed" | "active";
}

export interface FormSubscription {
  fields?: Record<string, unknown>;
  ip_address?: string | null;
  page_url?: string | null;
  submitted_at?: number | string | null;
  skip_validation?: boolean;
  consent_to_process?: boolean;
  consent_to_process_text?: string | null;
  confirmed_at?: number | string | null;
  [key: string]: unknown;
}

export interface FormSubscribeFields {
  email: string;
  [key: string]: unknown;
}

export interface FormSubscribeInput {
  fields: FormSubscribeFields;
  consent_to_process?: boolean | string;
  double_opt_in?: boolean | "true" | "false" | null;
  page_url?: string;
  page_title?: string;
  ip_address?: string;
  submitted_at?: number;
  consent_to_process_text?: string;
  [key: string]: unknown;
}

export interface FormSubscribeResult {
  acknowledge_message_header?: string | null;
  acknowledge_message?: string | null;
  redirect_to_url?: string | null;
  confirmation_pending?: boolean;
  [key: string]: unknown;
}

export interface Forms {
  list(options?: FormListOptions): Promise<Page<Form>>;
  find(id: PeopleId): Promise<Form>;
  submissions(
    id: PeopleId,
    options?: FormSubmissionsOptions,
  ): Promise<Page<FormSubscription>>;
  subscribe(id: PeopleId, attrs: FormSubscribeInput): Promise<FormSubscribeResult>;
}

// ---- campaigns -------------------------------------------------------------

export interface Campaign {
  id: PeopleId;
  status?: string;
  name?: string;
  created_at?: number;
  updated_at?: number;
  email_count?: number;
  active_subscriber_count?: number;
  unsubscribed_subscriber_count?: number;
  email_open_rate?: number | string;
  email_click_rate?: number | string;
  href?: string;
  links?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CampaignListOptions {
  page?: number;
  per_page?: number;
  order?: "asc" | "desc";
  order_by?: string;
  name?: string;
  status?: "draft" | "live" | "paused";
}

interface CampaignActionFields {
  id?: PeopleId;
  email?: string;
  user_id?: string | number;
  [key: string]: unknown;
}

export type CampaignSubscribeInput = CampaignActionFields & {
  starting_email_index?: number;
  reactivate_if_removed?: boolean;
} & (
  | { email: string }
  | { user_id: string | number }
);

export type CampaignUnsubscribeInput = CampaignActionFields & {
  unsubscribed?: boolean;
} & (
  | { email: string }
  | { user_id: string | number }
);

export interface CampaignActionResult {
  campaign?: Campaign;
  id?: PeopleId;
  email?: string;
  user_id?: string | number;
  unsubscribed?: boolean;
  [key: string]: unknown;
}

export interface Campaigns {
  list(options?: CampaignListOptions): Promise<Page<Campaign>>;
  find(id: PeopleId): Promise<Campaign>;
  subscribe(id: PeopleId, attrs: CampaignSubscribeInput): Promise<CampaignActionResult>;
  unsubscribe(
    id: PeopleId,
    attrs: CampaignUnsubscribeInput,
  ): Promise<CampaignActionResult>;
}

// ---- teams -----------------------------------------------------------------

export interface Team {
  id: PeopleId;
  name: string;
  emoji?: string | null;
  created_at?: number;
  teammate_ids?: PeopleId[];
  [key: string]: unknown;
}

export interface Teams {
  list(): Promise<Page<Team>>;
  find(id: PeopleId): Promise<Team>;
}

// ---- teammates -------------------------------------------------------------

export interface Teammate {
  id: PeopleId;
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  agent_status?: string;
  last_active_on?: number;
  away_mode_enabled?: boolean;
  team_ids?: PeopleId[];
  has_inbox_seat?: boolean | null;
  [key: string]: unknown;
}

export interface TeammateFindByInput {
  email: string;
}

export interface Teammates {
  list(): Promise<Page<Teammate>>;
  find(id: PeopleId): Promise<Teammate>;
  findBy(lookup: TeammateFindByInput): Promise<Teammate>;
}

// ---- group interface and factory ------------------------------------------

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

export function createResources(transport: Transport): PeopleResources {
  const contacts: Contacts = {
    async list(options = {}) {
      return getPage<Contact>(transport, "/contacts", "contacts", options);
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request("GET", path("contacts", validated), {
        expect: "contact",
      });
      return unwrap(body, "contact") as Contact;
    },
    async findBy(lookup) {
      const query = contactIdentifierQuery(lookup);
      const body = await transport.request("GET", "/contacts", {
        query,
        expect: "contact",
      });
      return unwrap(body, "contact") as Contact;
    },
    async create(attrs) {
      const body = await transport.request("POST", "/contacts", {
        body: mergeAttributes(attrs),
        expect: "contact",
      });
      return unwrap(body, "contact") as Contact;
    },
    async delete(id) {
      const validated = requireId(id);
      const body = await transport.request("DELETE", path("contacts", validated), {
        expect: "contact",
      });
      return unwrap(body, "contact") as Contact;
    },
    async deleteBy(lookup) {
      const query = contactIdentifierQuery(lookup);
      const body = await transport.request("DELETE", "/contacts", {
        query,
        expect: "contact",
      });
      return unwrap(body, "contact") as Contact;
    },
    async batchCreate(contactsList) {
      if (!Array.isArray(contactsList)) {
        throw new TypeError("contacts must be an array");
      }
      const body = await transport.request("POST", "/contacts/batch", {
        body: { contacts: contactsList },
        expect: "batch_id",
      });
      return body as ContactBatchCreateResult;
    },
    async batchStatus(batchId) {
      const validated = requireId(batchId, "batch_id");
      const body = await transport.request(
        "GET",
        path("contacts", "batch", validated),
      );
      return body as ContactBatchStatus;
    },
    async companies(contactId) {
      const validated = requireId(contactId, "contact_id");
      return getPage<ContactCompany>(
        transport,
        path("contacts", validated, "companies"),
        "companies",
      );
    },
    async addCompany(contactId, attrs) {
      const validated = requireId(contactId, "contact_id");
      const body = await transport.request(
        "POST",
        path("contacts", validated, "companies"),
        { body: mergeAttributes(attrs), expect: "company" },
      );
      return unwrap(body, "company") as ContactCompany;
    },
    async removeCompany(contactId, companyId) {
      const validatedContact = requireId(contactId, "contact_id");
      const validatedCompany = requireId(companyId, "company_id");
      const body = await transport.request(
        "DELETE",
        path("contacts", validatedContact, "companies", validatedCompany),
        { expect: "company" },
      );
      return unwrap(body, "company") as ContactCompany;
    },
  };

  const conversations: Conversations = {
    async list(options = {}) {
      return getPage<Conversation>(
        transport,
        "/conversations",
        "conversations",
        options,
      );
    },
    async search(filterQuery, options = {}) {
      let filter: unknown = [];
      if (filterQuery !== null && filterQuery !== undefined) {
        const serialized = JSON.stringify(filterQuery);
        if (serialized === undefined) throw new TypeError("filter_query must be JSON serializable");
        filter = JSON.parse(serialized);
      }
      const requestBody = { filter_query: filter };
      const response = await transport.request("POST", "/conversations/search", {
        query: options as Record<string, unknown>,
        body: requestBody,
        expect: "conversations",
      });
      return new Page<Conversation>(transport, response, "conversations", {
        method: "POST",
        body: requestBody,
      });
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request(
        "GET",
        path("conversations", validated),
        { expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
    async create(attrs) {
      const body = await transport.request("POST", "/conversations", {
        body: mergeAttributes(attrs),
        expect: "conversation",
      });
      return unwrap(body, "conversation") as Conversation;
    },
    async convertToTicket(conversationId, attrs) {
      const validated = requireId(conversationId, "conversation_id");
      const body = await transport.request(
        "POST",
        path("conversations", validated, "convert"),
        { body: mergeAttributes(attrs), expect: "ticket" },
      );
      return unwrap(body, "ticket") as Ticket;
    },
    async update(id, attrs = {}) {
      const validated = requireId(id);
      const body = await transport.request(
        "PATCH",
        path("conversations", validated),
        { body: mergeAttributes(attrs), expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
    async delete(id) {
      const validated = requireId(id);
      const body = await transport.request(
        "DELETE",
        path("conversations", validated),
        { expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
    async messages(id, options = {}) {
      const validated = requireId(id);
      return getPage<ConversationMessage>(
        transport,
        path("conversations", validated, "messages"),
        "messages",
        options,
      );
    },
    async reply(id, attrs) {
      const validated = requireId(id);
      const body = await transport.request(
        "POST",
        path("conversations", validated, "messages"),
        { body: mergeAttributes(attrs), expect: "message" },
      );
      return unwrap(body, "message") as ConversationMessage;
    },
    async assign(id, attrs = {}) {
      const validated = requireId(id);
      const body = await transport.request(
        "PATCH",
        path("conversations", validated, "assign"),
        { body: mergeAttributes(attrs), expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
    async unassign(id, attrs = {}) {
      const validated = requireId(id);
      const body = mergeForced(mergeAttributes(attrs), { assignee_id: null });
      const response = await transport.request(
        "PATCH",
        path("conversations", validated, "assign"),
        { body, expect: "conversation" },
      );
      return unwrap(response, "conversation") as Conversation;
    },
    async prioritize(id, attrs) {
      const validated = requireId(id);
      const body = await transport.request(
        "PATCH",
        path("conversations", validated, "priority"),
        { body: mergeAttributes(attrs), expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
    async counts() {
      const body = await transport.request("GET", "/conversations/count", {
        expect: "conversation_count",
      });
      return unwrap(body, "conversation_count") as ConversationCount;
    },
    async teamCounts() {
      const body = await transport.request("GET", "/conversations/count/teams", {
        expect: "conversation_count",
      });
      return unwrap(body, "conversation_count") as ConversationTeamCounts;
    },
    async teammateCounts() {
      const body = await transport.request(
        "GET",
        "/conversations/count/teammates",
        { expect: "conversation_count" },
      );
      return unwrap(body, "conversation_count") as ConversationTeammateCounts;
    },
    async tag(id, attrs) {
      const validated = requireId(id);
      const body = await transport.request(
        "POST",
        path("conversations", validated, "tags"),
        { body: mergeAttributes(attrs), expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
    async untag(id, attrs) {
      const validated = requireId(id);
      const body = await transport.request(
        "DELETE",
        path("conversations", validated, "tags"),
        { body: mergeAttributes(attrs), expect: "conversation" },
      );
      return unwrap(body, "conversation") as Conversation;
    },
  };

  const events: Events = {
    async list(options = {}) {
      return getPage<Event>(transport, "/events", "events", options);
    },
    async track(attrs) {
      const body = await transport.request("POST", "/events", {
        body: mergeAttributes(attrs),
        expect: "event",
      });
      return unwrap(body, "event") as Event;
    },
  };

  const tags: Tags = {
    async list(options = {}) {
      return getPage<Tag>(transport, "/tags", "tags", options);
    },
    async create(attrs) {
      const name = requireTagName(attrs?.name);
      const body = await transport.request("POST", "/tags", {
        body: { name },
        expect: "tag",
      });
      return unwrap(body, "tag") as Tag;
    },
    async update(id, attrs) {
      requireId(id);
      const name = requireTagName(attrs?.name);
      const body = await transport.request("POST", "/tags", {
        body: { id, name },
        expect: "tag",
      });
      // Use the original id value in the body, preserving its wire type.
      return unwrap(body, "tag") as Tag;
    },
    async tagContacts(attrs) {
      const body = await transport.request("POST", "/tags", {
        body: tagContactsBody(attrs, false),
        expect: "tag",
      });
      return unwrap(body, "tag") as Tag;
    },
    async untagContacts(attrs) {
      const body = await transport.request("POST", "/tags", {
        body: tagContactsBody(attrs, true),
        expect: "tag",
      });
      return unwrap(body, "tag") as Tag;
    },
    async delete(id) {
      const validated = requireId(id);
      const body = await transport.request("DELETE", path("tags", validated), {
        expect: "tag",
      });
      return unwrap(body, "tag") as Tag;
    },
  };

  const subscriptionTypes: SubscriptionTypes = {
    async list() {
      return getPage<SubscriptionType>(
        transport,
        "/subscription_types",
        "subscription_types",
      );
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request(
        "GET",
        path("subscription_types", validated),
        { expect: "subscription_type" },
      );
      return unwrap(body, "subscription_type") as SubscriptionType;
    },
    async subscribe(id, attrs) {
      const validated = requireId(id);
      const body = mergeForced(mergeAttributes(attrs), {
        subscribed_status: true,
      });
      const response = await transport.request(
        "POST",
        path("subscription_types", validated),
        { body },
      );
      return response as SubscriptionTypeContact;
    },
    async unsubscribe(id, attrs) {
      const validated = requireId(id);
      const body = mergeForced(mergeAttributes(attrs), {
        subscribed_status: false,
      });
      const response = await transport.request(
        "POST",
        path("subscription_types", validated),
        { body },
      );
      return response as SubscriptionTypeContact;
    },
  };

  const segments: Segments = {
    async list(options = {}) {
      return getPage<Segment>(transport, "/segments", "segments", options);
    },
    async find(id, options = {}) {
      const validated = requireId(id);
      const body = await transport.request(
        "GET",
        path("segments", validated),
        {
          query: options as Record<string, unknown>,
          expect: "segment",
        },
      );
      return unwrap(body, "segment") as Segment;
    },
  };

  const forms: Forms = {
    async list(options = {}) {
      return getPage<Form>(transport, "/forms", "forms", options);
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request("GET", "/forms", {
        query: { form_id: validated },
        expect: "form",
      });
      return unwrap(body, "form") as Form;
    },
    async submissions(id, options = {}) {
      const validated = requireId(id);
      return getPage<FormSubscription>(
        transport,
        path("forms", validated, "submissions"),
        "form_subscriptions",
        options,
      );
    },
    async subscribe(id, attrs) {
      const validated = requireId(id);
      const body = await transport.request(
        "POST",
        path("forms", validated, "subscribe"),
        { body: mergeAttributes(attrs) },
      );
      return body as FormSubscribeResult;
    },
  };

  const campaigns: Campaigns = {
    async list(options = {}) {
      return getPage<Campaign>(transport, "/campaigns", "campaigns", options);
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request(
        "GET",
        path("campaigns", validated),
        { expect: "campaign" },
      );
      return unwrap(body, "campaign") as Campaign;
    },
    async subscribe(id, attrs) {
      requireId(id);
      const body = mergeForced(mergeAttributes(attrs), { id });
      const response = await transport.request("POST", "/campaigns", { body });
      return response as CampaignActionResult;
    },
    async unsubscribe(id, attrs) {
      requireId(id);
      const body = mergeForced(mergeAttributes(attrs), {
        id,
        unsubscribed: true,
      });
      const response = await transport.request("POST", "/campaigns", { body });
      return response as CampaignActionResult;
    },
  };

  const teams: Teams = {
    async list() {
      return getPage<Team>(transport, "/teams", "teams");
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request("GET", path("teams", validated), {
        expect: "team",
      });
      return unwrap(body, "team") as Team;
    },
  };

  const teammates: Teammates = {
    async list() {
      return getPage<Teammate>(transport, "/teammates", "teammates");
    },
    async find(id) {
      const validated = requireId(id);
      const body = await transport.request(
        "GET",
        path("teammates", validated),
        { expect: "teammate" },
      );
      return unwrap(body, "teammate") as Teammate;
    },
    async findBy(lookup) {
      const email =
        lookup !== null && typeof lookup === "object"
          ? (lookup as { email?: unknown }).email
          : undefined;
      requireNotBlank("email", email);
      if (typeof email !== "string") {
        throw new TypeError("email must be a string");
      }
      const body = await transport.request("GET", "/teammates", {
        query: { email },
        expect: "teammate",
      });
      return unwrap(body, "teammate") as Teammate;
    },
  };

  return {
    contacts,
    conversations,
    events,
    tags,
    subscriptionTypes,
    segments,
    forms,
    campaigns,
    teams,
    teammates,
  };
}
