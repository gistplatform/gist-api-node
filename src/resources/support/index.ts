import { path, requireId, unwrap } from "../../helpers.js";
import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";

export type TicketKind = "customer" | "internal";

export type TicketStateCategory =
  | "submitted"
  | "in_progress"
  | "waiting_on_customer"
  | "resolved";

export type TicketSort = "updated_at" | "created_at";

export type TicketOrder = "asc" | "desc";

export interface TicketState {
  id: number;
  category: TicketStateCategory;
  team_label: string;
  customer_label: string;
  archived?: boolean;
  [key: string]: unknown;
}

export interface TicketTypeField {
  id: number;
  name: string;
  format?: string;
  options?: unknown[];
  required_for_team?: boolean;
  required_for_customer?: boolean;
  required_to_close?: boolean;
  visible_to_customer?: boolean;
  description?: string | null;
  condition?: unknown;
  [key: string]: unknown;
}

export interface TicketType {
  id: number;
  name: string;
  description: string | null;
  icon: string | null;
  kind: TicketKind;
  states: TicketState[];
  fields: TicketTypeField[];
  [key: string]: unknown;
}

export interface TicketTypeSummary {
  id: number;
  name: string;
  icon?: string | null;
  [key: string]: unknown;
}

export interface TicketCreatedBy {
  id: number;
  name: string | null;
  [key: string]: unknown;
}

export interface Ticket {
  id: number;
  number: number;
  title: string;
  description: string | null;
  company_id: number | null;
  kind: TicketKind;
  ticket_type: TicketTypeSummary;
  ticket_state: TicketState;
  fields: unknown[];
  created_by: TicketCreatedBy | null;
  url: string;
  contact: Record<string, unknown> | null;
  team_assigned_id: number | null;
  teammate_assigned_id: number | null;
  open: boolean;
  state: string;
  snoozed_until: number | null;
  conversation_id: number | null;
  linked_conversation_id: number | null;
  shared: boolean;
  created_at: number;
  updated_at: number;
  state_changed_at: number | null;
  first_resolved_at: number | null;
  last_resolved_at: number | null;
  [key: string]: unknown;
}

export interface TicketTypesListParams {
  archived?: boolean;
}

export interface TicketTypesFindParams {
  archived?: boolean;
}

export interface TicketsListParams {
  kind?: TicketKind;
  page?: number;
  per_page?: number;
  sort?: TicketSort;
  order_by?: TicketSort;
  order?: TicketOrder;
  starting_after?: string;
}

export interface TicketsSearchParams {
  page?: number;
  per_page?: number;
  sort?: TicketSort;
  order_by?: TicketSort;
  order?: TicketOrder;
  starting_after?: string;
  created_since?: number;
  updated_since?: number;
}

export interface TicketFilterCondition {
  key: string;
  operator: string;
  value: unknown;
  [key: string]: unknown;
}

export interface TicketFilterBlock {
  criteria: TicketFilterCondition[];
  [key: string]: unknown;
}

export type TicketFilterQuery = TicketFilterBlock[];

export interface TicketTypes {
  list(params?: TicketTypesListParams): Promise<Page<TicketType>>;
  find(id: string | number, params?: TicketTypesFindParams): Promise<TicketType>;
}

export interface TicketStates {
  list(): Promise<Page<TicketState>>;
}

export interface Tickets {
  list(params?: TicketsListParams): Promise<Page<Ticket>>;
  find(id: string | number): Promise<Ticket>;
  search(
    filterQuery?: TicketFilterQuery | null,
    params?: TicketsSearchParams,
  ): Promise<Page<Ticket>>;
}

export interface SupportResources {
  readonly ticketTypes: TicketTypes;
  readonly ticketStates: TicketStates;
  readonly tickets: Tickets;
}

async function getEnvelope<T>(
  transport: Transport,
  pathValue: string,
  envelope: string,
  params?: object,
): Promise<T> {
  const response = await transport.request("GET", pathValue, {
    query: params as Record<string, unknown> | undefined,
    expect: envelope,
  });
  return unwrap(response, envelope) as T;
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

export function createSupportResources(transport: Transport): SupportResources {
  const ticketTypes: TicketTypes = {
    async list(params) {
      return await listPage<TicketType>(
        transport,
        "/ticket_types",
        "ticket_types",
        params,
      );
    },
    async find(id, params) {
      return await getEnvelope<TicketType>(
        transport,
        path("ticket_types", requireId(id)),
        "ticket_type",
        params,
      );
    },
  };

  const ticketStates: TicketStates = {
    async list() {
      return await listPage<TicketState>(
        transport,
        "/ticket_states",
        "ticket_states",
      );
    },
  };

  const tickets: Tickets = {
    async list(params) {
      return await listPage<Ticket>(transport, "/tickets", "tickets", params);
    },
    async find(id) {
      return await getEnvelope<Ticket>(
        transport,
        path("tickets", requireId(id)),
        "ticket",
      );
    },
    async search(filterQuery, params = {}) {
      let filter: unknown = [];
      if (filterQuery !== null && filterQuery !== undefined) {
        const serialized = JSON.stringify(filterQuery);
        if (serialized === undefined) {
          throw new TypeError("filter_query must be JSON serializable");
        }
        filter = JSON.parse(serialized);
      }
      const requestBody = { filter_query: filter };
      const response = await transport.request("POST", "/tickets/search", {
        query: params as Record<string, unknown>,
        body: requestBody,
        expect: "tickets",
      });
      return new Page<Ticket>(transport, response, "tickets", {
        method: "POST",
        body: requestBody,
      });
    },
  };

  return { ticketTypes, ticketStates, tickets };
}
