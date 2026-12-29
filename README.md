# @gistplatform/gist-api

The official Node.js server client for the [Gist API](https://developers.getgist.com/): contacts, conversations, events, tags, subscription types, segments, forms, campaigns, teams, teammates, companies, company properties, notes, deals and pipelines, help center articles and collections, article redirects, ideas, idea issue links, insights and transcript extraction, boards and the public roadmap, private posts, drafts and publication, tickets, news, file uploads and ecommerce.

Node.js 22+ server client. It uses the built-in `node:http` and `node:https` modules, has zero runtime dependencies, ships strict TypeScript declarations, and provides both ESM `import` and CommonJS `require` entry points.

## Contents

- [Installation](#installation)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Authentication](#authentication)
- [Contacts](#contacts)
- [Conversations](#conversations)
- [Events](#events)
- [Tags](#tags)
- [Subscription types](#subscription-types)
- [Segments](#segments)
- [Forms](#forms)
- [Campaigns](#campaigns)
- [Teams](#teams)
- [Teammates](#teammates)
- [Companies](#companies)
- [Notes](#notes)
- [Pipelines and stages](#pipelines-and-stages)
- [Deals](#deals)
- [Articles and collections](#articles-and-collections)
- [Article redirects](#article-redirects)
- [Help center contents](#help-center-contents)
- [Ideas](#ideas)
- [Idea issue links](#idea-issue-links)
- [Insights](#insights)
- [Boards and roadmap](#boards-and-roadmap)
- [Posts](#posts)
- [Tickets](#tickets)
- [Assets](#assets)
- [News](#news)
- [Ecommerce](#ecommerce)
- [Workspace](#workspace)
- [Pagination](#pagination)
- [Errors](#errors)
- [Retries](#retries)
- [Concurrency](#concurrency)
- [TypeScript and module formats](#typescript-and-module-formats)
- [Development](#development)
- [Releasing](#releasing)
- [License](#license)

## Installation

```sh
npm install @gistplatform/gist-api
```

Requires Node.js 22 or later. The package has no runtime dependencies and includes declarations for TypeScript.

Both module formats expose the same named exports:

```js
import { GistClient, Page, ApiError } from "@gistplatform/gist-api";
```

```js
const { GistClient, Page, ApiError } = require("@gistplatform/gist-api");
```

There is no default export.

## Quick start

Run the SDK on a server, not in browser bundles. Read the API key from server configuration or a secret manager:

```js
import { GistClient } from "@gistplatform/gist-api";

const accessToken = process.env.GIST_API_KEY;
if (!accessToken) throw new Error("GIST_API_KEY is required");

const client = new GistClient({ accessToken });

const contact = await client.contacts.create({
  email: "ada@example.com",
  name: "Ada Lovelace",
});
console.log(contact.id); // 42

const page = await client.contacts.list({ per_page: 50 });
for (const record of page) {
  console.log(record.email);
}
```

Resource methods return plain objects with string keys and the API's field names unchanged: the outer response envelope is removed where the method unwraps a record. Unknown response fields and caller custom keys are preserved. List methods return a `Page` (see [Pagination](#pagination)).

Methods that take attributes accept one plain object with the API's field names, including unknown custom keys. TypeScript types known request fields and known response fields; unknown extension keys are typed as `unknown`. Results are never coerced into models. Locally created copies mean caller objects, arrays and nested values are never mutated, including when a method forces a field such as `assignee_id: null` or `untag: true`.

SDK-owned members use camelCase (`contactNotes`, `subscriptionTypes`, `contacts.findBy`, `batchCreate`, `tagContacts`, `newsCenters`, `ecommerce.stores`). API request and response fields keep their original spelling (`per_page`, `user_id`, `first_name`, `from`, `custom_properties`). `from` is an ordinary property name in JavaScript, so conversation sender and actor objects use `{ from: ... }` directly.

## Configuration

`new GistClient(options)` accepts:

| Option | Default | Description |
| --- | --- | --- |
| `accessToken` | required | API key or OAuth access token. A raw token or one with a single leading `Bearer` prefix is accepted; surrounding whitespace is trimmed and one case-insensitive `Bearer` prefix followed by whitespace is removed. The client always sends one `Authorization: Bearer <token>` header. |
| `baseUrl` | `"https://api.getgist.com"` | Absolute `http` or `https` URL with a nonempty host, optional port and optional path prefix. Trailing slashes are stripped; the path prefix is preserved exactly once. Credentials, query strings, fragments and malformed URLs are rejected. Redirects are not followed, so a 3xx response raises `ApiError`. |
| `openTimeout` | `5` | Connection open timeout in positive seconds up to 2,147,483.647. |
| `readTimeout` | `30` | Response read timeout in positive seconds up to 2,147,483.647. |
| `maxRetries` | `2` | Extra attempts for retryable failures. Must be a nonnegative integer; set to `0` to disable retries. |

```js
import { GistClient } from "@gistplatform/gist-api";

const client = new GistClient({
  accessToken: "your-server-side-token",
  baseUrl: "https://api.getgist.com",
  openTimeout: 5,
  readTimeout: 30,
  maxRetries: 2,
});
```

Invalid options are rejected locally with native `TypeError` or `RangeError` before any network I/O: missing, blank or malformed tokens, non-HTTP(S) URLs or URLs with credentials, query or fragment, non-positive or non-numeric timeouts, and negative, non-integer or non-numeric `maxRetries`. Error messages never echo the token.

`DEFAULT_BASE_URL` is exported from the package root and also available as `GistClient.DEFAULT_BASE_URL`. The client exposes `baseUrl` but has no public token or `accessToken` reader. `String(client)`, `util.inspect(client)` and JSON serialization do not expose the token; representations show only the class and normalized base URL.

Request details:

- Tokens must be nonempty printable ASCII (`U+0021` to `U+007E`) with no spaces, controls or non-ASCII characters.
- Every request sends exactly one `Authorization: Bearer <token>`, `Accept: application/json` and `User-Agent: gist-api-node/<package version> node/<runtime version>`.
- JSON requests with a non-null body send `Content-Type: application/json` and `Content-Length`; bodyless GET and DELETE requests omit `Content-Type`. Explicit JSON `null` values in bodies are preserved. `conversations.untag`, `tickets.unlink` and `ideaIssues.unlink` are DELETEs with a JSON body, and `tickets.delete` sends a JSON body when actor attributes are provided and omits the body and `Content-Type` when they are omitted; `ideaIssues.refresh` is a bodyless POST with no body or attributes.
- Multipart uploads set `multipart/form-data; boundary=...` and `Content-Length` and never set a JSON content type.
- Positional IDs are strings or integer numbers, required, nonblank after trimming, and not the exact strings `.` or `..`. Parent IDs are validated before child IDs in positional order.
- Path segments are percent-encoded individually, including `.` as `%2E`, spaces as `%20`, `+` as `%2B`, `@` as `%40` and `/` as `%2F`. Query values use form encoding; `null` and `undefined` query entries are omitted, while `false` and `0` are retained.
- No query parameters are emitted for an empty query map.
- Response bodies are decoded as UTF-8 with invalid bytes replaced. An empty or whitespace-only 2xx body returns `null` before list wrapping (list methods return an empty page). A non-object JSON body is returned unchanged for envelope methods, or treated as empty records for list methods.

## Authentication

This is a server-side SDK. Keep `accessToken` in server configuration or a secret manager and read it inside the server process, for example from `process.env.GIST_API_KEY`. Never embed the token in browser or client-side JavaScript, logs, error reports or diagnostics, and never send it in a URL. Use a read-only API key for read-only workloads and a full API key for writes; isolate credentials and client instances per workspace or workload.

Use an API key from the Gist dashboard: [Settings → API key](https://app.getgist.com/projects/_/settings/api-key). Read-only API keys can make GET requests except for `posts.list`, `posts.find` and `insights.extraction`. Private posts require a full workspace API key or OAuth with `publish_feedback`. Extraction results require the same full workspace API key used for submission. Read-only keys can also run the three POST searches `POST /conversations/search`, `POST /tickets/search` and `POST /ideas/:idea_id/issues/search`; other POST, PATCH or DELETE requests return HTTP 403 `PermissionError`. `ideaIssues.statusEvent` requires a provider OAuth token issued to the linked provider application's Gist grant with `write_ideas`; workspace API keys and other OAuth applications receive HTTP 403 `PermissionError`.

OAuth access tokens work only on the resources an app's scopes cover; elsewhere the API returns HTTP 401 `AuthenticationError`.

| Resource | OAuth token |
| --- | --- |
| `contacts` (`list`, `find`, `findBy`, `create`, `delete`, `deleteBy`, `batchCreate`) | Yes |
| `conversations` (including `search`) | Yes |
| `events.list` | Yes |
| `tags` | Yes |
| `teams`, `teammates` | Yes |
| `ticketTypes`, `ticketStates`, `tickets` | Yes, with the `read_tickets` scope for reads and `write_tickets` for writes |
| `ideas` | Yes, with `read_ideas` for list/find, `write_ideas` for create/update and `publish_feedback` for status preview/change |
| `ideaIssues` | Yes, with `read_ideas` for list/search, `write_ideas` for create/refresh/unlink and `publish_feedback` for update; `statusEvent` requires a provider OAuth token issued to the linked provider application's Gist grant with `write_ideas` (workspace API keys and other OAuth applications receive 403). A controlling link (`sync: true`) also needs `publish_feedback` for refresh, statusEvent and unlink. |
| `insights` | Yes, with `read_insights` for list/find and `write_insights` for create/update; `insights.extract` and `insights.extraction` are API-key only (OAuth tokens receive 401) |
| `boards`, `roadmap` | Yes, with the `read_ideas` scope or a workspace API key (read-only keys can read) |
| `posts` | Yes, with `publish_feedback` for list/find/create/update/preview/publish/unpublish/status preview/change; full workspace API keys only (read-only keys receive `403` even on GET) |
| `client.tokenInfo` | Yes, with any valid token |
| Everything else: `contacts.batchStatus`, `contacts.companies`, `contacts.addCompany`, `contacts.removeCompany`, `events.track`, subscription types, segments, forms, campaigns, companies, company properties, contact notes, company notes, pipelines, stages, deals, articles, collections, help center contents, article redirects, assets, news centers, news items and ecommerce | No: API key only |

The credential selects the workspace. If you use OAuth, your application handles authorization and token refresh. The SDK sends the access token you provide.

The API rate limit is 100 requests per 10 seconds per workspace. Requests over the limit return HTTP 429 (`RateLimitError`); the client retries them as described under [Retries](#retries).

## Contacts

```js
// List contacts (query fields include page, per_page, order, order_by and filters)
const contacts = await client.contacts.list({ page: 1, per_page: 50 });
for (const contact of contacts) {
  console.log(contact.email);
}

// Find by id, email or user_id
await client.contacts.find(42);
await client.contacts.findBy({ email: "ada@example.com" });
await client.contacts.findBy({ user_id: "user-123" });

// Create or update (upsert) by id, user_id or email
await client.contacts.create({ email: "ada@example.com", name: "Ada Lovelace" });
await client.contacts.create({ id: 42, name: "Ada Byron" });
await client.contacts.create({ user_id: "user-123", email: "ada@example.com" });

// Delete by id, email or user_id
// Deletions run asynchronously: find can still return the contact for a few seconds
await client.contacts.delete(42);
await client.contacts.deleteBy({ email: "ada@example.com" });
await client.contacts.deleteBy({ user_id: "user-123" });

// Batch create and check the import status
const batch = await client.contacts.batchCreate([
  { email: "ada@example.com" },
  { email: "grace@example.com" },
]);
await client.contacts.batchStatus(batch.batch_id);
```

`contacts.findBy` and `contacts.deleteBy` take exactly one nonblank `email` string or `user_id` string/integer; zero, both or a blank value raises `RangeError` locally before any request. A missing, blank, `.` or `..` positional ID raises a local `TypeError` or `RangeError` before any request.

`contacts.create` upserts by `id`, then `user_id`, then `email`; an email-only contact creates a lead while a `user_id` creates a user. The server requires at least one of `id`, `user_id` or `email`. `tags` and `custom_properties` are passed through, and `company_id: null` detaches a company. `contacts.delete` and `contacts.deleteBy` enqueue an asynchronous deletion job and return the pre-delete contact; poll `find` until it raises `NotFoundError` if you need to wait for removal.

`contacts.batchCreate(contacts)` requires an array locally (a non-array raises `TypeError` before I/O) and sends its items unchanged. The server queues a bulk import and returns `batch_id`; validation failures are HTTP errors. `contacts.batchStatus(batchId)` returns the whole body unchanged, including import `errors`, because the operation has no expected marker.

`contacts.list({ email })` and `contacts.list({ user_id })` fall into the server's single-contact branch and produce an empty page because there is no `contacts` array; use `contacts.findBy` instead.

Companies a contact belongs to:

```js
// List the companies a contact belongs to
await client.contacts.companies(42);

// Add a company by id (or external_id)
await client.contacts.addCompany(42, { id: 7 });
await client.contacts.addCompany(42, { external_id: "acme-1" });

// Remove a company from a contact
await client.contacts.removeCompany(42, 7);
```

## Conversations

```js
// List conversations (status, order, order_by, page, per_page,
// updated_since, created_since, starting_after)
await client.conversations.list({ status: "open", per_page: 20, page: 1 });
await client.conversations.list({
  order: "asc",
  order_by: "updated_at",
  updated_since: 1_700_000_000,
});
await client.conversations.list({ order_by: "updated_at", order: "asc", starting_after: "opaque-cursor" });

// Find, create and delete
const conversationId = 101;
await client.conversations.find(conversationId);
await client.conversations.create({ from: { email: "ada@example.com" }, body: "Hello" });
await client.conversations.delete(conversationId);

// Close, snooze and reopen a conversation
await client.conversations.update(conversationId, { state: "closed", teammate_id: 9 });
await client.conversations.update(conversationId, {
  state: "snoozed",
  snooze_until: 1_800_000_000,
  teammate_id: 9,
});
await client.conversations.update(conversationId, { state: "open", teammate_id: 9 });

// Messages and replies (message_type "reply" or "note")
await client.conversations.messages(conversationId, { per_page: 50 });
await client.conversations.messages(conversationId, { with_notes: true });
await client.conversations.reply(conversationId, {
  message_type: "reply",
  from: { type: "teammate", teammate_id: 9 },
  body: "Hi Ada!",
});
await client.conversations.reply(conversationId, {
  message_type: "note",
  from: { type: "teammate", teammate_id: 9 },
  body: "Follow up next week",
});

// Assignment and priority
await client.conversations.assign(conversationId, {
  teammate_id: 9,
  assignee_id: 9,
  assignee_type: "teammate",
});
await client.conversations.unassign(conversationId, { teammate_id: 9 }); // sends assignee_id: null
await client.conversations.prioritize(conversationId, {
  teammate_id: 9,
  priority: "priority",
});

// Conversation counts
await client.conversations.counts();
await client.conversations.teamCounts();
await client.conversations.teammateCounts();

// Tag and untag a message
await client.conversations.tag(conversationId, { message_id: 500, tags: "vip, trial" });
// Conversation tags are separate from contact tags: take tag_id from the
// conversation's "tags", not from tags.list
await client.conversations.untag(conversationId, { message_id: 500, tag_id: 12 });
```

`conversations.unassign` forces `assignee_id` to JSON `null`, overriding any caller value on a copied body without mutating the caller's object. `conversations.untag` sends a DELETE request with a JSON body and `Content-Type: application/json`. `conversations.update` accepts `state`/`status`, `snooze_until`, `title`, `custom_properties`, and actor fields (`teammate_id`, `email`, `type: "bot"` or `from`). `conversations.messages` has `per_page` max 60 and includes notes only when `with_notes: true`.

### Search

```js
// Search conversations; list options (page, per_page, order, order_by, status,
// updated_since, created_since, starting_after) go in the query
const results = await client.conversations.search(
  [{ criteria: [{ key: "state", operator: "=", value: "open" }] }],
  { per_page: 50 },
);

const following = await results.nextPage();
for await (const conversation of results.autoPagingIter()) {
  console.log(conversation.id);
}
```

The first argument is `filterQuery`; `undefined` or `null` sends `filter_query: []`. The request is `POST /conversations/search`. `nextPage()` and `autoPagingIter()` re-POST the exact original JSON body to the link's path and query; they never switch to GET. POST search is not retried after a 503 or lost response, and read-only API keys may call it. See the API reference for [`filter_query`](https://developers.getgist.com/api/#search-conversations).

## Events

```js
// List events; event_type: "all" includes built-in events, otherwise custom only
await client.events.list({ event_type: "all", per_page: 50 });

// Track an event
await client.events.track({
  event_name: "Clicked Signup Button",
  email: "ada@example.com",
  properties: { plan: "pro" },
});
```

The `id` in an `events.track` response identifies the contact. In `events.list`, it identifies the event.

`events.track` requires `event_name` and one of `id`, `user_id` or `email`; unknown keys are sent to the server. It is API key only.

## Tags

```js
// List, create and rename tags
await client.tags.list({ per_page: 50 });
const tag = await client.tags.create({ name: "VIP" });
await client.tags.update(tag.id, { name: "VIP customers" });

// Tag contacts (creates the tag if needed); pass id to use an existing tag
await client.tags.tagContacts({
  name: "VIP",
  contacts: [{ email: "ada@example.com" }],
});
await client.tags.tagContacts({
  id: 727,
  name: "VIP",
  contacts: [{ id: 42 }, { user_id: "user-123" }],
});

// Remove a tag from contacts
await client.tags.untagContacts({
  name: "VIP",
  contacts: [{ email: "ada@example.com" }],
});
await client.tags.untagContacts({ id: 727, name: "VIP", contacts: [{ id: 42 }] });

// Delete a tag
await client.tags.delete(tag.id);
```

`tags.create` sends only `name`; blank names raise locally. `tags.update` sends POST (not PATCH) with forced `id` from the positional argument and `name`. `tags.tagContacts` and `tags.untagContacts` require a nonblank `name`, a non-empty `contacts` array of objects, and omit `id` when `undefined` or `null`. `untagContacts` copies each contact with string keys and forces `untag: true`, leaving caller inputs unchanged. Tag list metadata uses the `page` key when `pages` is absent; `page.pages` handles that fallback transparently.

## Subscription types

```js
await client.subscriptionTypes.list();
await client.subscriptionTypes.find(43);

// Subscribe or unsubscribe a contact by email, user_id or contact_id
await client.subscriptionTypes.subscribe(43, { email: "ada@example.com" });
await client.subscriptionTypes.subscribe(43, { user_id: "user-123" });
await client.subscriptionTypes.subscribe(43, { contact_id: 42 });
await client.subscriptionTypes.unsubscribe(43, { email: "ada@example.com" });
```

`subscribe` forces `subscribed_status: true` and `unsubscribe` forces `subscribed_status: false`, overriding caller attrs on a copy. Both return the whole contact hash from the response (not unwrapped). They have no expected marker, so an HTTP 200 body with `errors` is returned unchanged instead of raising. Subscription types are not paginated (their pages have empty metadata) and are API key only.

## Segments

```js
await client.segments.list({ page: 1, per_page: 20, include_count: true });
await client.segments.find(7, { include_count: true });
```

Segments are API key only.

## Forms

```js
await client.forms.list({ page: 1, per_page: 20 });
await client.forms.find(42161287);
await client.forms.submissions(42161287, {
  page: 1,
  per_page: 50,
  subscription_state: "active",
});
await client.forms.subscribe(42161287, {
  fields: { name: "Ada", email: "ada@example.com" },
});
```

`forms.find(id)` sends `form_id` as a query parameter, not a path segment. `forms.subscribe` requires a `fields` object containing `email` (plus any configured form field keys); it returns the flat acknowledgement or redirect object including `confirmation_pending` and has no expected marker, so HTTP 200 error bodies are returned unchanged. Forms are API key only.

The submissions endpoint currently returns fixed values for `skip_validation`, `consent_to_process` and `consent_to_process_text`. Do not use those fields as evidence of consent.

## Campaigns

```js
await client.campaigns.list({ page: 1, per_page: 20 });
await client.campaigns.find(39);
await client.campaigns.subscribe(39, { email: "ada@example.com" });
await client.campaigns.subscribe(39, { user_id: "user-123" });
await client.campaigns.unsubscribe(3, { email: "jane@example.com" });
```

`campaigns.subscribe` forces the positional `id` into the body; `campaigns.unsubscribe` forces `id` and `unsubscribed: true`. Both require `email` or `user_id`, return the whole response body including the `campaign` wrapper, and have no marker so HTTP 200 error bodies pass through unchanged. Campaign list `status` accepts `draft`, `live` or `paused` (the server uses `live`, not `active`). Campaigns are API key only.

## Teams

```js
await client.teams.list();
await client.teams.find(814865);
```

Teams are not paginated: the returned page has `pages` as `{}` and `hasNextPage()` returns `false`. Teams are readable with OAuth tokens that have `read_teams` and with API keys.

## Teammates

```js
await client.teammates.list();
await client.teammates.find(9539);
await client.teammates.findBy({ email: "agent@example.com" });
```

`teammates.findBy` requires a nonblank email string. Teammates are not paginated. When no active teammate matches, `teammates.find` and `teammates.findBy` currently receive HTTP 500 from the API instead of 404 (known server defect #111), so the client raises `ServerError`; once the API returns 404, the client maps it to `NotFoundError`. The client always maps the actual status and has no blanket exemption for teammate errors.

## Companies

```js
// List companies (external_id and domain aren't filters: use findBy)
await client.companies.list({ page: 1, per_page: 20 });

// Find by id, external_id or domain
await client.companies.find(7);
await client.companies.findBy({ external_id: "acme-1" });
await client.companies.findBy({ domain: "acme.com" });

// Create or update: matches an existing company by external_id, then domain
await client.companies.create({
  external_id: "acme-1",
  name: "Acme",
  domain: "acme.com",
});

// Update and delete
await client.companies.update(7, { name: "Acme Inc" });
await client.companies.delete(7);

// List a company's contacts
await client.companies.contacts(7);

// Company properties (custom fields)
await client.companyProperties.list();
await client.companyProperties.create({
  name: "Monthly Spend",
  data_type: "number",
  description: "MRR in USD",
});
```

`companies.list` rejects `external_id` and `domain` locally with a `RangeError` naming the key (or keys) and pointing to `companies.findBy`; those are not list filters. `companies.findBy` requires exactly one nonblank `external_id` or `domain`. `companies.create` upserts by `external_id`, then normalized domain, and conflicting identifiers raise plain `ApiError` with HTTP 409. `companies.update` cannot change an existing `external_id`; `custom_properties` merges with `null` deleting keys on update. `companies.delete` returns the pre-delete company hash. `companyProperties.list` is not paginated. Company operations are API key only.

## Notes

```js
// Notes on a contact
await client.contactNotes.list(42);
await client.contactNotes.create(42, {
  content: "Called about renewal",
  author_id: 9,
});
await client.contactNotes.find(42, 5);
await client.contactNotes.update(42, 5, { content: "Updated note" });
await client.contactNotes.delete(42, 5);
```

`client.companyNotes` takes a company ID the same way:

```js
await client.companyNotes.list(7);
await client.companyNotes.create(7, {
  content: "Renewal is next month",
  author_id: 9,
});
await client.companyNotes.find(7, 3);
await client.companyNotes.update(7, 3, { content: "Renewal moved" });
await client.companyNotes.delete(7, 3);
```

`contactNotes` and `companyNotes` are separate instances of the same note resource shape bound to the contacts and companies paths. Parent IDs are positional and validated before child IDs; errors name the parent (`contact_id` or `company_id`). `author_id` is required on create and must be an active teammate; `updated_by_id` is optional on update. Notes are API key only.

## Pipelines and stages

```js
// Pipelines
await client.pipelines.list();
await client.pipelines.find(3);
await client.pipelines.create({
  name: "Sales",
  stages: [
    { name: "Lead", probability: 10 },
    { name: "Won", probability: 100 },
  ],
});
await client.pipelines.update(3, { name: "Sales" });
// Deleting a default pipeline raises UnprocessableEntityError; a pipeline with
// deals raises plain ApiError with status 409
await client.pipelines.delete(3);

// Stages belong to a pipeline
await client.stages.list(3);
await client.stages.find(3, 11);
await client.stages.create(3, { name: "Demo", probability: 50 });
await client.stages.update(3, 11, { name: "Demo booked" });
await client.stages.delete(3, 11);
```

Pipelines and stages are not paginated: list pages have empty metadata. Omitting `stages` on pipeline create lets the server create the default open stages plus `Closed won` and `Closed lost`; `is_default` may only be `true` when sent. A pipeline with deals raises plain `ApiError` with status 409 and code `not_empty`; deleting the default pipeline raises `UnprocessableEntityError` (422). Changing probability or position on won/lost stages, or deleting them, raises `UnprocessableEntityError`; a stage holding deals also returns 409 `not_empty`. Pipeline and stage operations are API key only.

## Deals

```js
// List deals (external_id isn't a filter: use findBy)
await client.deals.list({ pipeline_id: 3, status: "open" });

// Find by id or external_id
await client.deals.find(21);
await client.deals.findBy({ external_id: "crm-21" });

// Create or update: matches an existing deal by external_id
await client.deals.create({
  external_id: "crm-21",
  name: "Acme renewal",
  stage_id: 11,
  amount: 4990,
});

// Update and delete
await client.deals.update(21, { amount: 5000 });
await client.deals.delete(21);
```

`deals.list` rejects `external_id` locally with a `RangeError` pointing to `deals.findBy`. `deals.findBy` requires a nonblank `external_id` string or integer. A new deal without a matching `external_id` requires `name` and `stage_id`; `amount` defaults to `0`. `contact_ids` replaces linked contacts when supplied (up to 100), and `custom_properties` merges with `null` deleting keys on update. `deals.delete` returns the deal. Deals are API key only.

## Articles and collections

```js
// IDs are the slug_id from API responses
await client.articles.list({ status: "published" });
await client.articles.find("how-to-reset");
await client.articles.search({ search_text: "refund" });
await client.articles.settings();

// Create, update and delete articles; parent_id is the collection's slug_id
await client.articles.create({
  parent_id: "2",
  translations: {
    en: {
      title: "Refunds",
      description: "How refunds work",
      html_text: "<p>…</p>",
      status: "draft",
      author_id: 9,
    },
  },
});
await client.articles.update("how-to-reset", {
  translations: {
    en: {
      title: "Refund policy",
      html_text: "<p>…</p>",
      status: "published",
      author_id: 9,
    },
  },
});
await client.articles.delete("how-to-reset"); // removes every translation; returns { message }

// Collections
await client.collections.list();
await client.collections.find("getting-started");
await client.collections.create({
  translations: {
    en: {
      name: "Billing",
      description: "Billing help",
      icon: "credit-card",
    },
  },
  parent_collection_id: "getting-started",
});
// collections.update currently returns HTTP 500 from the API (external-api #97)
await client.collections.update("getting-started", {
  translations: {
    en: { name: "Getting started", description: "Start here", icon: "book" },
  },
});
await client.collections.delete("getting-started"); // returns { message }
```

Until the API is fixed:

- The page links of `articles.search` drop `search_text` and other unlisted filters, so `nextPage()` and `autoPagingIter()` return unfiltered results. Pass `page` yourself on each `articles.search` call with the original `search_text` to preserve the search filter:

```js
for (let pageNumber = 1; ; pageNumber += 1) {
  const page = await client.articles.search({ search_text: "refund", page: pageNumber });
  for (const article of page) {
    console.log(article.id);
  }
  if (!page.hasNextPage()) break;
}
```

- `collections.update` currently returns HTTP 500 on `PATCH /collections/:id` (external-api #97).

Use the numeric `slug_id` for articles and collections. The SDK also accepts these IDs as strings. `articles.create` requires a `translations` locale map with `title`, `html_text` and `author_id`; `status` defaults to `draft`. `parent_id` and `secondary_ids` are collection slug IDs, and `articles.search` uses `language` (not `locale`) and returns only published articles. `collections.create` requires a `translations` locale map whose values have `name`, `description` and `icon`, plus optional `parent_collection_id`; the API ignores stale top-level `name`/`parent_id` fields. Create and update validation failures sometimes arrive as HTTP 200 with `errors` and raise `UnprocessableEntityError` retaining status 200. Deleting articles or collections returns the whole `{ message }` body; deleting a nonexistent article slug also succeeds with a message. Content resources are API key only.

## Article redirects

```js
await client.articleRedirects.list({ locale: "en", q: "old", page: 1, per_page: 25 });
await client.articleRedirects.find(8);
await client.articleRedirects.create({
  from_url: "/article/42-old.md",
  locale: "en",
  target_type: "article",
  target_id: 71,
  anchor: "#tags",
});
await client.articleRedirects.update(8, { target_type: "collection", target_id: 99 });
await client.articleRedirects.delete(8); // returns the whole { id, deleted } body
```

`articleRedirects.list` accepts `locale`, `q`, `page` and `per_page` (default 25, maximum 100) and returns a `Page`; `nextPage()` and `autoPagingIter()` follow the server's page link with its locale and literal search filter preserved. `find`, `create` and `update` unwrap the `redirect` envelope, and `delete` sends a bodyless `DELETE`, expects the `deleted` marker and returns the whole `{ id, deleted }` response. `create` requires `from_url`, `locale`, `target_type` and `target_id` for article or collection destinations; `update` changes only the destination (`target_type`, plus optional `target_id`/`anchor`). `anchor` applies to article destinations only and `#` is optional. Article redirects require a workspace API key: read-only keys may list and find, writes with a read-only key return 403 `PermissionError`, and OAuth tokens return 401. Writes never retry after a lost response; invalid IDs and non-object attributes fail locally before any request.

## Help center contents

```js
// Read the ordered items in a collection
const contents = await client.collections.contents(42, {
  language: "en",
  page: 1,
  per_page: 25,
});
for (const item of contents) {
  console.log(item.type, item.id, item.position);
}

// Reorder, move or remove items; only move takes a 1-based position
await client.collections.updateContents(42, {
  order: ["article_7", "collection_8"],
});
await client.collections.updateContents(42, {
  move: ["article_7", { type: "collection", id: 8 }],
  position: 1,
});

// Read and update Help Center home collections
const home = await client.helpCenter.contents({ language: "en" });
await client.helpCenter.updateContents({
  order: ["collection_42", "collection_57"],
});
await client.helpCenter.updateContents({ remove: ["collection_57"] });
```

`collections.contents` and `helpCenter.contents` accept `language`, `page` and `per_page` (default 50, maximum 60) and return a `Page` of ordered items with a 1-based `position`: article items have `type` `"article"`, `id`, `title`, `language` and `status`, while collection items have `type` `"collection"`, `id` and `name`. `nextPage()` and `autoPagingIter()` follow the server page link with `language` preserved. `collections.updateContents` and `helpCenter.updateContents` send only a JSON object with exactly one of `order`, `move` or `remove` and an optional `position` only with `move`; entries are `"article_N"`/`"collection_N"` strings or `{ type, id }` objects, and home accepts collections only. Both expect the `success` marker and return the whole `{ success: true }` body. Validation failures return HTTP 422 with a flat `message` and raise `UnprocessableEntityError`. Contents are workspace API key only: read-only keys may read but updates return 403 `PermissionError`, and OAuth tokens return 401. Updates never retry after a lost response; invalid collection IDs and non-object attributes fail locally before any request.

## Ideas

```js
import { createInterface } from "node:readline/promises";

// List visible ideas with optional q/status filters and paging (default per_page 50, max 60)
const ideas = await client.ideas.list({
  q: "export report",
  status: "open",
  page: 1,
  per_page: 20,
});
for (const idea of ideas) {
  console.log(idea.title);
}
ideas.pages;
await ideas.nextPage();

// Find, create and update ideas (flat title/description only)
await client.ideas.find(42);
await client.ideas.create({
  title: "Export reports as CSV",
  description: "Download the filtered report.",
});
await client.ideas.update(42, {
  title: "Export filtered reports as CSV",
  description: null, // explicit null clears; omit description to keep it
});

// Preview a status change first. Preview returns review without writing and takes no post version.
const preview = await client.ideas.statusPreview(42, {
  status: "in_progress",
  update_both: false,
});
const { review, ...proposed } = preview;
console.log(proposed);

// Have the caller review the proposed changes before applying them.
const prompt = createInterface({ input: process.stdin, output: process.stdout });
try {
  const answer = await prompt.question("Apply this status change? [y/N] ");
  if (answer.trim().toLowerCase() === "y") {
    await client.ideas.changeStatus(42, {
      status: "in_progress",
      update_both: false,
      review,
    });
  }
} finally {
  prompt.close();
}
```

`ideas.list` and `ideas.find` require the `read_ideas` OAuth scope or a workspace API key (read-only keys can read). `ideas.create` and `ideas.update` require `write_ideas` or a full workspace API key; `ideas.statusPreview` and `ideas.changeStatus` require `publish_feedback` or a full workspace API key (read-only keys receive `403 PermissionError`). `ideas.list` returns a `Page` of visible ideas with `total_count` and `pages`; filters are `q` and `status` and page links retain them. `title` is required to create and trimmed by the server; explicit `description: null` clears the description on update while omission keeps it. Status calls use the idea id throughout, never a post id or post `version`: preview returns `review` without changing data, and `changeStatus` requires repeating `status`, the optional `update_both` boolean (explicit `false` preserved) and the caller-approved `review`. A stale review raises a plain `ApiError` with status 409; preview again and ask the caller before submitting a fresh change (the client never refreshes or resubmits it). `update_both: true` needs a linked published post with sync disabled. Writes are never retried after an uncertain delivery, read timeout, reset or 5xx. Invalid idea IDs and non-object attributes fail locally before any request.

## Idea issue links

```js
// List linked issues and the provider/destination metadata (whole response, no paging)
const result = await client.ideaIssues.list(42);
result.issues;
result.providers;
result.github_destination;
result.jira_destination;

// Search a connected external provider (read-only keys may search)
await client.ideaIssues.search(42, { provider: "app-27", query: "Export reports" });

// Alternatives: link an existing issue (Linear by default; GitHub accepts #8, repo#8 or an issue URL)
await client.ideaIssues.create(42, { identifier: "ENG-7" });
await client.ideaIssues.create(42, {
  provider: "github",
  identifier: "#8",
  github_revision: "gh-revision",
});

// Alternatives: create a new issue after caller approval; supply request_id and confirm: true yourself
await client.ideaIssues.create(42, {
  title: "Export reports",
  request_id: "create-1",
  confirm: true,
});
await client.ideaIssues.create(42, {
  provider: "linear",
  title: "Export reports",
  request_id: "linear-1",
  confirm: true,
  destination: "linear-destination",
  projects_developer_app_id: 9,
});

// GitHub creation uses the strings from github_destination
const github = (await client.ideaIssues.list(42)).github_destination;
if (github) {
  await client.ideaIssues.create(42, {
    provider: "github",
    title: "Export reports",
    request_id: "gh-1",
    confirm: true,
    repository: github.repository,
    repository_id: github.repository_id,
    visibility: github.visibility,
  });
}

// Jira links and creation need confirm: true and jira_revision; fields are scalar values keyed by field ID
await client.ideaIssues.create(42, {
  provider: "jira",
  identifier: "ENG-7",
  jira_revision: "jira-revision",
  confirm: true,
});
await client.ideaIssues.create(42, {
  provider: "jira",
  title: "Export reports",
  request_id: "jira-1",
  confirm: true,
  jira_revision: "jira-revision",
  fields: { priority: "3", customfield_1: 2.5 },
});

// External providers (provider "app-N") need confirm: true and provider_revision
await client.ideaIssues.create(42, {
  provider: "app-27",
  identifier: "stable-id",
  provider_revision: "provider-revision",
  confirm: true,
});
await client.ideaIssues.create(42, {
  provider: "app-27",
  title: "Export reports",
  request_id: "app-1",
  confirm: true,
  provider_revision: "provider-revision",
});

// Toggle sync after caller approval; false disables sync and true verifies the provider snapshot
await client.ideaIssues.update(42, 7, { sync: false, confirm: true });

// Re-read the provider for one link; refresh takes no attributes and sends no body
const refreshed = await client.ideaIssues.refresh(42, 7);

// Use a separate OAuth client for the linked provider application.
const providerClient = new GistClient({ accessToken: "oauth-provider-token" });
// Create this payload once per event. Reuse it unchanged for any retry.
// The server accepts timestamps within 300 seconds of its current time.
const { randomUUID } = await import("node:crypto");
const statusEvent = {
  delivery_id: randomUUID(),
  timestamp: Math.floor(Date.now() / 1000),
  external_id: "ext-7",
  state_type: "completed",
};
const accepted = await providerClient.ideaIssues.statusEvent(42, 7, statusEvent);

// Unlink with explicit confirmation in the DELETE JSON body, never in the query string
const remaining = await client.ideaIssues.unlink(42, 7, { confirm: true });
```

`ideaIssues.list` and `ideaIssues.search` require the `read_ideas` OAuth scope or a workspace API key (read-only keys can list and search); `ideaIssues.create`, `ideaIssues.refresh` and `ideaIssues.unlink` require `write_ideas` or a full workspace API key; `ideaIssues.update` requires `publish_feedback` or a full workspace API key; and `ideaIssues.statusEvent` requires a provider OAuth token issued to the linked external provider application's Gist grant with `write_ideas` (workspace API keys and other OAuth applications receive 403 `PermissionError`). A controlling link (`sync: true`) also requires `publish_feedback` for `refresh`, `statusEvent` and `unlink`. All seven return the complete response body without envelope unwrapping or paging, validated by the `issues` marker for list/search/create/update/refresh/unlink and by the `accepted` marker for `statusEvent`: `list` and the mutations preserve `issues`, `providers`, `github_destination`, `jira_destination` and unknown keys, while `statusEvent` returns the complete accepted object including its `accepted` boolean. `search` takes only `provider` (an external `app-N` id) and `query`. `create` is one operation for both linking an existing issue (via `identifier`) and creating a new issue (via `title` and a caller-owned `request_id`), and returns the updated list result. `confirm: true` is required on every creation, update, unlink, and Jira and external links; Linear and GitHub links reject it, and the client never adds or infers confirmation. Pass `confirm: true` and `request_id` only after the caller approves the exact action. GitHub creation requires the `repository`, `repository_id` and `visibility` strings returned in `github_destination`; GitHub links may include `github_revision`. Jira links and creation require `jira_revision`, and Jira creation takes `fields` keyed by field ID with scalar string or number values. External links and creation require `provider_revision` from the provider metadata. `update` sends only the caller's `sync` boolean and `confirm` and never toggles sync itself. `refresh` sends a bodyless POST with no attributes and no `Content-Type`. `statusEvent` sends the flat caller-owned `delivery_id` UUID, integer `timestamp` Unix seconds, `external_id` and `state_type`; repeating an explicit event sends the same delivery ID and timestamp unchanged so duplicate completed deliveries return `accepted: true` without generating a new event. `unlink` sends `confirm` in the DELETE JSON body and never in the query string; omitting attributes sends `{}` and leaves confirmation to the server. Stale revisions, changed destinations or connections and reused `request_id` values with a different payload raise a plain `ApiError` with status 409 and message `Check the linked issues and request ID`. Writes, `search`, `refresh` and `statusEvent` are never retried after an uncertain delivery, read timeout, reset or 5xx; `list` follows the GET retry rules, and 429 writes follow the shared retry rules. Invalid idea/issue IDs and non-object attributes fail locally before any request; event UUID, timestamp and state values are left to the server without local business validation.

## Insights

```js
// List insights with optional filters and paging (default page 1, per_page 50, max 60)
const insights = await client.insights.list({
  q: "Export report",
  origin: "external",
  source_name: "Support call",
  kind: "asked",
  idea_id: 7,
  from: "2026-01-01",
  to: "2026-02-01",
  page: 1,
  per_page: 20,
});
for (const insight of insights) {
  console.log(insight.quote);
}
insights.pages;
await insights.nextPage();

// Find an insight and unwrap the insight envelope
await client.insights.find(42);

// Capture external evidence with caller-owned request_id
await client.insights.create({
  origin: "external",
  kind: "asked",
  quote: "Export all results",
  said_at: "2026-12-01T09:00:00Z",
  source_name: "Requests",
  source_url: "https://example.org/cases/12",
  external_id: "case-12",
  idea_id: 7,
  contact_id: 9,
  request_id: "case-12",
});

// Capture a quote from a Gist conversation with exact offsets (zero is allowed)
await client.insights.create({
  origin: "gist",
  conversation_id: 42,
  message_id: 7,
  quote: "Export",
  quote_start: 0,
  quote_length: 6,
  kind: "asked",
  idea_id: 7,
  request_id: "gist-1",
});

// Edit external evidence and links; explicit null clears, omission keeps
await client.insights.update(42, {
  kind: "struggled",
  quote: "Export all rows",
  said_at: "2026-12-02T10:00:00Z",
  source_name: "Support call",
  source_url: "https://example.org/cases/13",
  external_id: "case-13",
  contact_id: 9,
  idea_id: 8,
});
await client.insights.update(42, { idea_id: null, source_url: null });

// Submit a confirmed transcript with a caller-owned request_id; no lookup or polling follows
await client.insights.extract({
  request_id: "interview-42",
  confirm: true,
  messages: [
    { from: "teammate", text: "We export every Friday." },
    { from: "customer", text: "Need a calendar for me@example.org" },
    { from: "assistant", text: "I can share a sample." },
  ],
});

// Retrieve the same request explicitly later with the same full workspace key
const extraction = await client.insights.extraction("interview-42");
if (extraction.status === "completed") {
  console.log("Candidate count", extraction.candidates?.length ?? 0);
}
```

`insights.list` and `insights.find` require the `read_insights` OAuth scope or a workspace API key (read-only keys can read); `insights.create` and `insights.update` require `write_insights` or a full workspace API key (read-only keys receive `403 PermissionError`, and tokens without the scope receive `403 PermissionError` `Feedback access denied`). `insights.list` returns a `Page` of visible insights with `pages` metadata; filters are `q`, `origin`, `source_name`, `kind`, `idea_id`, `from`, `to` (calendar dates `YYYY-MM-DD`), `page` and `per_page` (default 50, maximum 60) and page links retain them. `total_count` stays on the wire and is not exposed on the page object. `find`, `create` and `update` unwrap the `insight` envelope and preserve all server fields, including explicit nulls. `create` takes `origin` (`external` or `gist`), `kind` (`asked` or `struggled`), `quote` and optional `idea_id` and `request_id`; external evidence adds `said_at`, `source_name`, `source_url`, `external_id` and `contact_id`, while Gist evidence adds `conversation_id`, `message_id` and exact integer `quote_start` and `quote_length` offsets (zero allowed). Pass `request_id` exactly as the caller owns it; a conflict returns a plain `ApiError` with status 409, code `not_unique` and message `Request already used`, and disabled external capture returns `NotFoundError` 404. `update` accepts the flat external edit fields (`kind`, `quote`, `said_at`, `source_name`, `source_url`, `external_id`, `contact_id`, `idea_id`): explicit `null` clears nullable links or attribution while omission keeps them, and Gist-origin insights accept only `kind` and `idea_id`. Hidden or unavailable workspaces and targets return 404; validation failures return 422. The client adds no local business validation. Insight evidence writes (`create` and `update`) never retry after an uncertain delivery, read timeout, reset or 5xx; `list` and `find` follow the GET retry rules, and 429 and pre-connection retries apply to all four. Invalid IDs and non-object attributes fail locally before any request.

`insights.extract` and `insights.extraction` require a full workspace API key for the same workspace and are API-key-only: OAuth tokens receive 401 `AuthenticationError`, read-only keys receive 403 `PermissionError` (`This API key is read only` on `extract` and `Feedback access denied` on `extraction`), and keys without full access receive 403. Both unwrap the `extraction` envelope and preserve all server fields such as `status`, `candidates` and `error` in queued, running, completed and failed states. `extract` sends only the caller's `request_id`, explicit `confirm: true` and ordered `messages` of `{ from, text }` (`from` is `customer`, `teammate`, `assistant` or `bot`) in a flat JSON body with no query; it never generates a request ID or confirmation, does not validate transcript business rules locally, preserves message order, and never polls or retrieves automatically. Repeating the same full key, request ID and ordered messages replays a still-stored extraction; a different payload with the same request ID returns plain `ApiError` with status 409, code `not_unique`, field `request_id` and message `Request already used`. `extraction` takes the same opaque `request_id` as one percent-encoded path segment, needs no query or body, and only the same full key can retrieve its stored result: another full key or a missing result returns `NotFoundError` 404 `Couldn't find Insight_extraction`. Stored extractions expire one hour after storage or the last state replacement; after expiry `extraction` returns `NotFoundError` 404 and resubmitting the same `request_id` can queue new work. Validation failures return 422. `extract` never retries after an uncertain delivery, read timeout, reset or 5xx; `extraction` follows the GET retry rules, and 429 and pre-connection retries apply to both. Client and error diagnostics never include transcript text or credentials; invalid request IDs and non-object `extract` attributes fail locally before any request.

## Boards and roadmap

```js
// List boards (paging only; read-only keys can read)
const boards = await client.boards.list({ page: 1, per_page: 20 });
for (const board of boards) {
  console.log(board.id, board.name);
}
boards.pages;
await boards.nextPage();

// Find a board and unwrap the board envelope
await client.boards.find(3);

// List live roadmap entries filtered by board and status
const roadmap = await client.roadmap.list({
  board_id: 3,
  status: "planned",
  page: 1,
  per_page: 20,
});
for (const post of roadmap) {
  console.log(post.id, post.title, post.votes);
}
await roadmap.nextPage();

// Retrieve a live post by its public post ID (not the idea ID)
await client.roadmap.find(7);
```

`boards.list`, `boards.find`, `roadmap.list` and `roadmap.find` require the `read_ideas` OAuth scope or a workspace API key; read-only keys can read. `boards.list` returns a `Page` of boards with `id` and `name` ordered by position then id, and accepts only `page` and `per_page` (default 50, maximum 60); any other query key such as `board_id` or `q` is sent unchanged and the server returns `422 UnprocessableEntityError` (`invalid_record`). `roadmap.list` returns a `Page` of live published roadmap posts with optional `board_id`, `status` (`open`, `considering`, `planned`, `in_progress`, `shipped` or `not_planned`) and paging; unknown or malformed filters are sent unchanged and rejected by the server with 422. Both list methods keep `total_count` on the wire, do not expose it on the page object, preserve filters in `pages.next`, page lazily without prefetch, and follow the shared GET retry rules. Post objects contain the public post `id`, live `title`, sanitized `body_html`, `board_id`, `status`, `votes` and `published_at`; unknown fields are preserved. `boards.find` and `roadmap.find` unwrap their `board` and `post` envelopes, require no query or body, percent-encode one path segment, and reject missing, blank, `.` and `..` IDs locally before any request (using `post_id` in roadmap errors). Missing boards and missing, draft or unpublished posts return `404 NotFoundError` (`not_found`, `Couldn't find Public_roadmap`) without any draft lookup or fallback to private post or idea routes; a portal or workspace without Feedback access returns 404, and an OAuth token without `read_ideas` receives `403 PermissionError` (`Feedback access denied`). The client adds no local business validation.

## Posts

```js
import { createInterface } from "node:readline/promises";

// List private posts with optional state, idea_id and paging
const posts = await client.posts.list({
  state: "draft",
  idea_id: 42,
  page: 1,
  per_page: 20,
});
for (const post of posts) {
  console.log(post.id, post.state, post.draft.title);
}
posts.pages;
await posts.nextPage(); // or for await (const post of posts.autoPagingIter())

// Retrieve one private post; draft and live payloads are separate fields
await client.posts.find(7);

// Create a draft post from an idea (idea_id only; duplicates raise 409).
// The new draft has null title and body_html until the first edit.
await client.posts.create({ idea_id: 42 });

// Replace the complete versioned draft; board_id and assignee_id accept null
await client.posts.update(7, {
  title: "Export filtered reports",
  body_html: "<p>Download the selected rows.</p>",
  board_id: 3,
  assignee_id: null,
  version: 1,
});

// Preview a publication first. Preview writes nothing and returns the draft
// snapshot and caller-owned review to inspect before asking for approval.
const publishPreview = await client.posts.preview(7, {
  version: 2,
  status: "planned",
});
console.log(
  publishPreview.names,
  publishPreview.image_alts,
  publishPreview.post.draft,
  publishPreview.audience,
  publishPreview.links,
);

const prompt = createInterface({ input: process.stdin, output: process.stdout });
try {
  // Require separate explicit human approval before publishing; never infer it.
  const publishAnswer = await prompt.question("Publish post 7 with this preview? [y/N] ");
  if (publishAnswer.trim().toLowerCase() === "y") {
    await client.posts.publish(7, {
      version: 2,
      status: "planned",
      review: publishPreview.review,
    });
  }

  // Preview a status change for a different published post; false is preserved.
  const statusPreviewResult = await client.posts.statusPreview(8, {
    version: 4,
    status: "planned",
    update_both: false,
  });
  console.log(
    statusPreviewResult.notification,
    statusPreviewResult.next_idea,
    statusPreviewResult.next_post,
    statusPreviewResult.stops_release,
  );

  const statusAnswer = await prompt.question("Apply this status change? [y/N] ");
  if (statusAnswer.trim().toLowerCase() === "y") {
    await client.posts.changeStatus(8, {
      version: 4,
      status: "planned",
      update_both: false,
      review: statusPreviewResult.review,
    });
  }
} finally {
  prompt.close();
}

// Unpublish is an independent versioned action with its own explicit approval.
const unpublishPrompt = createInterface({ input: process.stdin, output: process.stdout });
try {
  const unpublishAnswer = await unpublishPrompt.question(
    "Unpublish post 9 at version 6? [y/N] ",
  );
  if (unpublishAnswer.trim().toLowerCase() === "y") {
    await client.posts.unpublish(9, { version: 6 });
  }
} finally {
  unpublishPrompt.close();
}
```

`posts.list`, `posts.find`, `posts.create`, `posts.update`, `posts.preview`, `posts.publish`, `posts.unpublish`, `posts.statusPreview` and `posts.changeStatus` require the `publish_feedback` OAuth scope or a full workspace API key; read-only keys are denied even on GET (`403`, with `Feedback access denied` for reads and `This API key is read only` for writes). The API needs Feedback availability and a ready portal; otherwise, and for an unavailable or hidden workspace, it returns `404 NotFoundError` (`Couldn't find Post`). `posts.list` returns a `Page` of private posts with `total_count` on the wire; `state` (`draft`, `published` or `unpublished`), `idea_id` and paging filters are preserved in page links and `nextPage()`/`autoPagingIter()` fetch lazily without prefetch. `posts.find` unwraps the private post envelope and preserves separate `draft` and `live` objects (`live` is `null` until published), `state`, `version`, `status`, `votes` and unknown server fields for draft or published states. `posts.create` sends only `idea_id` in a flat JSON body and returns a new draft; creating another post for the same idea raises plain `ApiError` with status `409` (`code: "not_valid"`, field `post`, message `Feedback changed or already exists`) and never updates the existing post. `posts.update` sends the complete flat draft with `title`, `body_html`, `board_id`, `assignee_id` and integer `version`; explicit `null` clears `board_id` or `assignee_id` and is preserved in the JSON body, a stale version raises `409`, and server validation returns `422`. `posts.preview` sends only integer `version` and `status`, writes nothing, and unwraps the `preview` envelope with `post`, `status`, `idea_status`, `audience`, `names`, `image_alts`, `links`, `images` and caller-owned `review`, preserving unknown server fields. `posts.publish` sends integer `version`, `status` and the explicit `review` from the matching approved preview; a stale or mismatched review or version raises plain `ApiError` with status `409` (`code: "not_valid"`, field `post`) and never refreshes the preview or writes, and success returns the published `post` envelope with `live` copied from the reviewed draft and the incremented `version`. `posts.unpublish` is an independent action that sends only integer `version` and returns the `post` envelope with state `unpublished`; a stale version or non-published post raises `409`. `posts.statusPreview` sends integer `version`, `status` and optional strict boolean `update_both` (explicit `false` is preserved), writes nothing, and unwraps the `preview` envelope with `topic_id`, `idea`, `next_idea`, `post`, `next_post`, `state`, `live_title`, `can_update_both`, `notification`, `review`, `stops_release` and `shared_release`. `posts.changeStatus` sends the same `version`, `status` and `update_both` with the explicit `review` from the matching status preview; stale or mismatched reviews or versions and `update_both` conflicts raise `409` without refreshing the preview, and success returns the updated `post` envelope. The client adds no local business validation and never infers approval, review, version, status or `update_both`. It rejects missing, blank, `.` and `..` path IDs locally before any request, percent-encodes path segments once, follows the shared GET retry rules for reads, and never retries any write—including preview, publish, unpublish, status preview and change status—after an uncertain delivery, read timeout, reset or 5xx (only 429 and pre-connection retries apply).

## Tickets

```js
// Ticket definitions (single page; archived: true selects archived types)
await client.ticketTypes.list();
await client.ticketTypes.list({ archived: true });
await client.ticketTypes.find(7);
await client.ticketTypes.find(7, { archived: true });
await client.ticketStates.list(); // includes archived states

// List and find tickets (kind: "customer" or "internal")
const tickets = await client.tickets.list({
  kind: "internal",
  page: 1,
  per_page: 50,
  order_by: "updated_at",
  order: "desc",
});
for (const ticket of tickets) {
  console.log(ticket.title);
}
await client.tickets.find(7);

// Follow an opaque cursor (including ascending updated_at cursors with a .bound suffix)
const first = await client.tickets.list({
  kind: "internal",
  order_by: "updated_at",
  order: "asc",
  per_page: 50,
});
const next = await first.nextPage(); // or for await (const ticket of first.autoPagingIter())
await client.tickets.list({
  kind: "internal",
  order_by: "updated_at",
  order: "asc",
  per_page: 50,
  starting_after: first.pages.starting_after,
});

// Search tickets: criteria blocks go in the JSON body; paging and Unix-second
// time filters go in the query string
const results = await client.tickets.search(
  [
    {
      criteria: [
        { key: "kind", operator: "=", value: "internal" },
        { key: "title", operator: "~", value: "refund" },
      ],
    },
  ],
  {
    page: 1,
    per_page: 50,
    order_by: "updated_at",
    order: "asc",
    created_since: 1_735_000_000,
    updated_since: 1_735_000_100,
  },
);
for await (const ticket of results.autoPagingIter()) {
  console.log(ticket.id);
}

// Create a customer ticket with its contact, first message and actor
const customerTicket = await client.tickets.create({
  ticket_type_id: 9,
  ticket_state_id: 3,
  company_id: 12,
  title: "Refund",
  description: "Charged twice",
  fields: { "14": "Size", "15": true },
  skip_notifications: false,
  contact: { email: "ada@example.com" },
  message: {
    body: "I was charged twice",
    from: { type: "contact" },
  },
  teammate_id: 5,
});

// Create an internal ticket; omit team_assigned_id to inherit the type's
// default team, or pass null explicitly to keep no team
const internalTicket = await client.tickets.create({
  ticket_type_id: 10,
  title: "Stock check",
  contact: { id: 42 },
  conversation_id: 77,
  team_assigned_id: null,
  teammate_assigned_id: 5,
  from: { type: "bot" },
});

// Convert a conversation; a duplicate conversion raises ApiError (409)
// whose body retains {"ticket": existingTicket}
const converted = await client.conversations.convertToTicket(42, {
  ticket_type_id: 9,
  title: "Charged twice",
  skip_notifications: false,
  teammate_id: 5,
});

// Update a ticket; false skip_notifications and nested custom fields pass
// through, explicit null clears description or company_id
const updated = await client.tickets.update(7, {
  title: "Recount",
  description: null,
  fields: { "14": "Billing", "15": null, "16": 3, "17": false },
  skip_notifications: false,
  from: { type: "teammate", teammate_id: 5 },
});

// Read private notes with cursor paging; add a note, assign a team (or clear
// the assignment with null) and snooze until an explicit Unix timestamp
const notes = await client.tickets.messages(7, {
  page: 2,
  per_page: 50,
  order_by: "created_at",
  order: "desc",
});
for await (const note of notes.autoPagingIter()) {
  console.log(note.id);
}
const note = await client.tickets.addNote(7, {
  teammate_id: 5,
  body: "Stock checked",
  message_type: "note",
});
const assigned = await client.tickets.assign(7, {
  assignee_id: 9,
  assignee_type: "team",
});
const cleared = await client.tickets.assign(7, { assignee_id: null });
const snoozed = await client.tickets.changeStatus(7, {
  state: "snoozed",
  snooze_until: Math.floor(Date.now() / 1000) + 3600,
  email: "ada@example.com",
});

// Link and unlink an internal ticket's conversation; conversation_id goes
// in the JSON body for both calls, including DELETE
const linked = await client.tickets.link(7, {
  conversation_id: 42,
  from: { type: "teammate", teammate_id: 5 },
});
const unlinked = await client.tickets.unlink(8, {
  conversation_id: 42,
  teammate_id: 5,
});

// Share a separately linked ticket, then delete distinct tickets; delete
// sends no body or Content-Type when attrs are omitted and a JSON actor when given
const shared = await client.tickets.share(9, { from: { type: "bot" } });
const deleted = await client.tickets.delete(10);
const deletedByBot = await client.tickets.delete(11, { from: { type: "bot" } });
```

`ticketTypes.list`, `ticketTypes.find`, `ticketStates.list`, `tickets.list`, `tickets.find` and `tickets.search` require the `read_tickets` OAuth scope or a workspace API key. Read-only keys can read ticket endpoints and call `tickets.search`; the server allowlists `POST /tickets/search`. `ticketTypes` and `ticketStates` are single-page lists with empty `pages` metadata and no next link. `tickets.list` and `tickets.search` return a `Page`; an empty result comes back as `{"tickets": {}}` and returns zero records with empty pages metadata. `per_page` defaults to 50 and is capped at 150; `sort` or `order_by` accepts `updated_at` or `created_at`, and `order` accepts `asc` or `desc`. Cursor pages return `pages.starting_after` and `pages.next`; `nextPage()` and `autoPagingIter()` follow `pages.next` with its filters and opaque cursor intact (including ascending `updated_at` cursors with a `.bound` suffix) and stop on an empty `tickets` object. A missing, foreign or unavailable ticket or ticket type raises `NotFoundError` (404); `find` methods unwrap the `ticket_type` and `ticket` envelopes.

`tickets.search(filterQuery?, options?)` sends `POST /tickets/search` with `{"filter_query": ...}` in the JSON body for every call: omitted, `undefined` or `null` sends `[]`, and the criteria blocks are passed to the server unchanged without local business validation. `page`, `per_page`, `sort`/`order_by`, `order`, `starting_after`, `created_since` and `updated_since` (Unix seconds) go in the query string; `kind` is a `filter_query` criterion, not a query parameter. The page records the POST method and a copy of the original body, so `nextPage()` and `autoPagingIter()` re-POST that body snapshot to each `pages.next` link even after the caller mutates nested filter inputs, preserving query filters and the opaque cursor suffix; they never switch to GET. `autoPagingIter()` stops when a next link repeats, an empty `{"tickets": {}}` result ends iteration, and `POST` is never retried after a 503 or lost response. Validation failures, missing credentials, forbidden scopes, unavailable workspaces and HTTP 200 error bodies raise the mapped `ApiError` subclasses.

`tickets.create(attrs)`, `conversations.convertToTicket(conversationId, attrs)` and `tickets.update(id, attrs)` send JSON to `POST /tickets`, `POST /conversations/:conversation_id/convert` and `PATCH /tickets/:id`; `create` and `convertToTicket` return the unwrapped ticket from a 201 response and `update` from a 200 response. Ticket writes require the `write_tickets` OAuth scope or a full workspace API key; customer creation and conversion also require `write_conversations`, while internal creation and updates need `write_tickets` alone. The action's attributes are passed through without new client business validation: keep `contact`, the actor (`teammate_id`, `email` or `from`) and the customer `message` (with its own `from`) as distinct fields, omit `team_assigned_id` to inherit the ticket type's default or pass explicit `null` to keep no team, preserve `skip_notifications: false` and nested `fields` values including `null`, numbers and booleans. `tickets.update` rejects `contact`, `message`, `conversation_id`, `team_assigned_id` and `teammate_assigned_id` server-side with 422; conversion prefills omitted attributes from the conversation and rejects those overrides. A duplicate conversion returns HTTP 409 as plain `ApiError` with the existing ticket under `ticket` in the raw JSON `error.body`; each call makes exactly one conversion request and the client never replays it automatically. Invalid `id` or `conversationId` values fail locally before I/O; writes are never retried after an uncertain delivery, read timeout, reset or 5xx, even with retries enabled. Scope denial raises `PermissionError` (403) and validation failures raise `UnprocessableEntityError` (422).

`tickets.messages(ticketId, options?)` sends `GET /tickets/:ticket_id/messages` and returns a `Page` of private notes from a `messages` response; it requires `read_tickets` or a workspace API key, including read-only keys. The same paging options as `tickets.list` apply (`page`, `per_page`, `sort`/`order_by`, `order`, `starting_after`), cursor pages preserve the opaque `.bound` suffix and filters in `pages.next`, an empty `{"messages":[],"pages":{}}` response returns an empty page, and `nextPage()`/`autoPagingIter()` follow links lazily.

`tickets.addNote(ticketId, attrs)`, `tickets.assign(ticketId, attrs)` and `tickets.changeStatus(ticketId, attrs)` send JSON to `POST /tickets/:ticket_id/messages`, `PATCH /tickets/:ticket_id/assign` and `PATCH /tickets/:ticket_id/status` and require `write_tickets` or a full workspace API key; read-only keys receive `PermissionError` (403). They act on internal tickets only: a customer ticket returns HTTP 422 `use_conversation` and the client never calls a conversation route. `addNote` takes a required actor (`teammate_id`, `email` or `from` bot/teammate) and `body`, preserves the returned author and `message_type`, and returns the unwrapped `message`; any `message_type` other than `note` (including `"reply"`) is passed through without new client business validation and surfaces the server's 422 `internal_ticket_notes_only` error, so notes cannot silently become public replies. `assign` sends `assignee_id` and optional `assignee_type` (`"team"` for team assignment), preserves explicit `assignee_id: null` in the JSON body to clear assignment, and returns the unwrapped `ticket` with assignment fields. `changeStatus` sends `state` (`open`, `closed` or `snoozed`) and optional `snooze_until` Unix seconds, preserves the timestamp, and returns the unwrapped `ticket`. Invalid `ticketId` values and non-object attributes fail locally before I/O. Writes are never retried after a lost response, read timeout, reset or 5xx even with retries enabled; 429 responses still follow the normal retry policy, and `tickets.messages` retries transient GET failures.

`tickets.link(ticketId, attrs)`, `tickets.unlink(ticketId, attrs)`, `tickets.share(ticketId, attrs?)` and `tickets.delete(id, attrs?)` send `POST /tickets/:ticket_id/link`, `DELETE /tickets/:ticket_id/link`, `POST /tickets/:ticket_id/share` and `DELETE /tickets/:id`, unwrap the `ticket` envelope and return the updated or deleted ticket from HTTP 200. They require `write_tickets` or a full workspace API key and act on internal tickets only; a customer ticket returns HTTP 422 `use_conversation`, and a missing, foreign, deleted, spam or preview ticket returns 404 `NotFoundError`. `link` and `unlink` require `conversation_id`, sent in the JSON body for both calls and never in the query string for `unlink`; `share` sends `{}` when attributes are omitted; `delete` omits the body and `Content-Type` when attributes are omitted and sends a JSON body with optional actor attributes when provided. All four accept optional actor fields (`teammate_id`, `email` or `from` with type `bot` or `teammate`) and pass attributes through without new client business validation. Server refusals surface as `UnprocessableEntityError` (for example `other_contact` on link, `shared` on unlink and `already_shared` on share) or `PermissionError` for read-only keys and plan restrictions. Invalid `ticketId` or `id` values and non-object attributes fail locally before I/O. Writes are never retried after a lost response, read timeout, reset or 5xx even with retries enabled; 429 responses still follow the normal retry policy.

## Assets

```js
// Upload a file by path; the result has url, content_type and size
const asset = await client.assets.upload("cover.png");

// Or pass a readable binary stream with optional filename and contentType
import { createReadStream } from "node:fs";

const stream = createReadStream("cover.png");
await client.assets.upload(stream, {
  filename: "cover.png",
  contentType: "image/png",
});
```

`assets.upload(file, options?)` accepts a path string, a `file:` URL (`URL`), or a readable binary Node stream (`Readable`). A path or URL is read once in binary mode and its handle is closed by the SDK. The SDK reads a supplied stream once without explicitly closing or rewinding it. The stream’s own auto-close settings still apply. The default filename is the path basename, or the basename of a stream's `.path` when it is a nonempty string, otherwise `upload`; the default content type is `application/octet-stream`. Multipart headers sanitise CR/LF, quotes (`%22`) and backslashes (`%5C`); the multipart body is built once and reused on safe retries.

The API accepts JPEG, PNG, GIF and WebP files up to 5 MB and sniffs content; an oversized file returns HTTP 413 as plain `ApiError`, and empty or unsupported files return 422. Uploads are POSTs and are not retried after a 503 or read timeout; 429 and pre-connection failures still follow [Retries](#retries). Assets are API key only.

## News

```js
// News centers
await client.newsCenters.list();
await client.newsCenters.find(1);

// News items in a news center
await client.newsItems.list(1, { status: "live" });
await client.newsItems.find(1, 4);
// cover_image_url can be an assets.upload url
await client.newsItems.create(1, {
  author_id: 9,
  status: "draft",
  translations: { en: { title: "New reports", content: "<p>…</p>" } },
});
await client.newsItems.update(1, 4, {
  translations: { en: { title: "Updated reports" } },
});
await client.newsItems.delete(1, 4);

// Preview shipping ideas to a news center without publishing. Inspect the
// ordered changes; the review is returned for the caller to handle.
const shippingPreview = await client.newsItems.shippingPreview(3, {
  idea_ids: [42, 57],
  ship_posts_on_publish: false,
});
for (const change of shippingPreview.changes) {
  console.log(change.topic_id, change.idea, change.next_idea, change.state);
}
```

News centers are not paginated. News item status transitions are server-validated (`draft`, `live`, `paused`); for example `draft` to `paused` returns 422 and a live or paused item cannot return to draft. `translations` updates create or update locale translations; setting a non-default locale value to `null` deletes that translation (the default locale cannot be deleted). `cover_image_url` must be a URL returned by `assets.upload` for a JPEG, PNG or GIF asset. Deletes return the whole `{ message }` body, and HTTP 200 error bodies raise `UnprocessableEntityError`. News operations are API key only.

`newsItems.shippingPreview` previews shipping ideas to a news center by its slug ID without creating or publishing a news item, and requires a full workspace API key with publish access (OAuth tokens receive `401 AuthenticationError` and read-only keys `403 PermissionError`). It sends only `idea_ids` and optional strict boolean `ship_posts_on_publish` in a flat JSON body, with no query, news item ID or `shipping_review`; explicit `false` is preserved and omission stays omitted. The client leaves idea counts, duplicates, types and visibility to the server, validates the news center ID, rejects `shipping_review` locally before any request without mutating caller inputs, and percent-encodes path segments once. Success unwraps `preview`, preserving `review`, ordered `changes` (`topic_id`, `idea`, `next_idea`, `post`, `next_post`, `state`, `live_title`, `can_update_both`, `notification`, `stops_release`, `shared_release`) and unknown server fields. The POST retries only 429 and pre-connection failures; it never retries after an uncertain delivery, read timeout, reset or 5xx. No publication, news item creation or follow-up request happens.

## Ecommerce

```js
// client.ecommerce groups the ecommerce resources. Stores are identified by the
// store_id the API returns; customers, products, variants, categories and orders
// by the IDs you send when you create them. Only stores can be listed, and only
// carts can be deleted.
const store = await client.ecommerce.stores.create({
  name: "Acme Store",
  domain: "https://shop.acme.com",
  currency_code: "USD",
});
const storeId = store.store_id;
await client.ecommerce.stores.list();
await client.ecommerce.stores.find(storeId);
await client.ecommerce.stores.update(storeId, { name: "Acme" });

await client.ecommerce.customers.create(storeId, {
  customer_id: "c1",
  email_address: "ada@example.com",
  first_name: "Ada",
});
await client.ecommerce.customers.find(storeId, "c1");
await client.ecommerce.customers.update(storeId, "c1", { last_name: "Lovelace" });

await client.ecommerce.categories.create(storeId, {
  category_id: "cat1",
  name: "Widgets",
});
await client.ecommerce.categories.find(storeId, "cat1");
await client.ecommerce.categories.update(storeId, "cat1", { name: "Widgets and gadgets" });

await client.ecommerce.products.create(storeId, {
  product_id: "p1",
  title: "Widget",
  price: 1000,
});
await client.ecommerce.products.find(storeId, "p1");
await client.ecommerce.products.update(storeId, "p1", { price: 1200 });

await client.ecommerce.variants.create(storeId, "p1", {
  product_variant_id: "v1",
  title: "Large widget",
  price: 1200,
});
await client.ecommerce.variants.find(storeId, "p1", "v1");
await client.ecommerce.variants.update(storeId, "p1", "v1", { price: 1300 });

const line_items = [
  { product_id: "p1", product_variant_id: "v1", quantity: 1, price: 1200 },
];

// Create or replace the customer's active cart, then remove it
await client.ecommerce.carts.create(storeId, "c1", {
  currency_code: "USD",
  order_total: 1200,
  line_items,
  checkout_url: "https://shop.acme.com/cart",
});
await client.ecommerce.carts.delete(storeId, "c1");

// Orders need processed_at; updates must send line_items too
await client.ecommerce.orders.create(storeId, {
  order_id: "o1",
  customer_id: "c1",
  currency_code: "USD",
  order_total: 1200,
  financial_status: "pending",
  processed_at: "2026-12-18T10:00:00",
  line_items,
});
await client.ecommerce.orders.update(storeId, "o1", {
  financial_status: "paid",
  line_items,
});
```

`client.ecommerce` is a namespace with seven resource readers: `stores`, `customers`, `orders`, `products`, `variants`, `categories` and `carts`. `ecommerce.stores` is the only ecommerce list method and its pages have empty metadata; only carts can be deleted, at `DELETE /ecommerce/stores/:store_id/customers/:customer_id/cart`. Store create-or-update matches an existing store by domain host; custom stores are supported, while existing WooCommerce stores return 422 because the SDK sends no WooCommerce header. `ecommerce.orders.update` requires `line_items` on every update and cannot change `customer_id` (enforced by the TypeScript types). Ecommerce operations are API key only.

## Workspace

```js
const info = await client.tokenInfo();
console.log(info.workspace_id);
```

`tokenInfo()` calls `GET /token/info` and returns the whole body without unwrapping it, including `workspace_id`, `token_type`, `expires_in` and any OAuth fields the server includes. The expected marker is `workspace_id`; an HTTP 200 body with `errors` but no `workspace_id` raises `UnprocessableEntityError` with status 200. Any valid token, including OAuth tokens and read-only API keys, can call `tokenInfo()`.

## Pagination

Every list method returns a `Page<T>` wrapping the records from **one page**. A page holds a snapshot of the records array and the pagination metadata from the response: the body's `pages` object when it is an object, otherwise the body's `page` object, otherwise `{}`. The metadata key difference (`pages` vs `page`) is handled transparently. Unpaginated endpoints still return a `Page` with `pages` as `{}` and `hasNextPage()` returning `false` (subscription types, teams, teammates, company properties, `contacts.companies`, pipelines/stages, news centers and ecommerce stores).

```js
const page = await client.contacts.list({ per_page: 2 });

for (const contact of page) {          // synchronous, current page only
  console.log(contact.email);
}
page.length;                           // number of records on this page
page.records;                          // copy of the records array
page.pages;                            // copy of the pagination metadata object
page.hasNextPage();                    // true only when pages.next is a non-empty string
const nextPage = await page.nextPage(); // another Page, or null when there is no next link

// Lazily iterate every page (follows pages.next until there is no next page)
for await (const contact of page.autoPagingIter()) {
  console.log(contact.email);
}
```

- `records`, `pages`, `length`, synchronous iteration (`for...of`, spread, `Array.from`) and `hasNextPage()` never perform network I/O.
- `nextPage()` fetches exactly one page when metadata `next` is a non-empty string and resolves to a new `Page` of the same type with the same records key, request method and body; otherwise it resolves to `null`.
- `autoPagingIter()` starts with the current page's records and lazily fetches subsequent pages only as iteration advances. It stops when there is no next link or when a next link repeats an earlier link in the chain. Stopping or breaking out of the loop does not prefetch.
- Page representations report only size and next-link presence (`Page(size=1, next_page=true)`), not records or credentials.
- The client follows only `pages.next`. Links may be relative or absolute `http`/`https` links; only the link's path and query are requested against the configured origin and base URL prefix, never the link's host, userinfo or scheme. The configured path prefix is preserved exactly once, and foreign-host or protocol-relative links cannot send the token elsewhere. Invalid, malformed or unsupported links (for example `mailto:` or `ftp:`) raise `GistError` (`Invalid pagination link`) before any request, without exposing credentials.
- Following a page link uses the same retry, error, marker and parsing rules as direct calls; list page fetches expect the records key, so an HTTP 200 body with `errors` raises `UnprocessableEntityError`.

### Conversations cursor

`conversations.list` accepts `starting_after` for cursor pagination. Send the same `order` and `order_by` with every request; cursors only work with `order_by: "updated_at"` or `"created_at"`. When more rows exist, `pages` can include `starting_after` alongside `next`:

```js
let starting_after;
while (true) {
  const conversations = await client.conversations.list({
    order: "asc",
    order_by: "updated_at",
    updated_since: 1_700_000_000,
    starting_after,
  });
  for (const conversation of conversations) {
    console.log(conversation.id);
  }

  const cursor = conversations.pages.starting_after;
  if (typeof cursor !== "string" || cursor === "") break;
  starting_after = cursor;
}
```

`nextPage()` and `autoPagingIter()` also work for conversations because they follow the `pages.next` link, which already carries the cursor and filters. Invalid or mismatched cursor queries return HTTP 400 `BadRequestError` with the server message. `conversations.search` preserves its POST body across pages; see [Search](#search). The `articles.search` link warning in [Articles and collections](#articles-and-collections) applies to `nextPage()` and `autoPagingIter()` for article search.

## Errors

All SDK errors inherit from `GistError`, which extends the native `Error`. Local argument and option misuse raises native `TypeError` or `RangeError` and is not a `GistError`.

| Class | HTTP status | Notes |
| --- | --- | --- |
| `GistError` | — | Base class for all SDK errors. |
| `ConnectionError` | — | Timeouts, refused connections, DNS and TLS failures; the original error is available as `cause` and its message includes the underlying error. |
| `ApiError` | any non-2xx, 2xx invalid JSON or 2xx error body | Base API error class; statuses not mapped below (including 409, 413 and 3xx redirects) raise it directly. Exposes `status`, `headers` (lowercase keys), `body` (raw response string), `errors` (object entries only), `code` and `message`. |
| `BadRequestError` | 400 | |
| `AuthenticationError` | 401 | Invalid token, or an OAuth token on a resource it cannot access. |
| `PermissionError` | 403 | Also raised when a read-only API key attempts a write that is not an allowlisted POST search such as `conversations.search` or `tickets.search`. |
| `NotFoundError` | 404 | |
| `UnprocessableEntityError` | 422, or 2xx with `errors` | Also raised when a 2xx response has an `errors` body and lacks the operation's expected record, list or marker key; `status` retains the actual 2xx status (usually 200). |
| `RateLimitError` | 429 | Adds `limit` (base-10 integer or `null`) from `x-ratelimit-limit` and `resetAt` (`Date` or `null`) from `x-ratelimit-reset` epoch seconds. |
| `ServerError` | any 5xx | |

Some API failures arrive as HTTP 200 with a body such as `{"errors": ["Something went wrong. Please try again later."]}`. When a method expects a record, list key or marker and does not find it, the client raises `UnprocessableEntityError` whose message is extracted from the body, or `The API returned errors with HTTP <status>` when no usable text exists. Presence of the expected key wins even if `errors` is also present. Whole-body methods without a marker (`contacts.batchStatus`, `subscriptionTypes.subscribe`, `subscriptionTypes.unsubscribe`, `forms.subscribe`, `campaigns.subscribe`, `campaigns.unsubscribe`) return such bodies unchanged. Whole-body marker operations (`client.tokenInfo` expects `workspace_id`, `contacts.batchCreate` expects `batch_id`, `collections.updateContents` and `helpCenter.updateContents` expect `success`, `articleRedirects.delete` expects `deleted`, and deletes of articles, collections and news items expect `message`) raise `UnprocessableEntityError` in the same way.

Error messages use the first structured `errors` object's `code` and non-empty `message`, then the first usable string when there are no object entries, then top-level `message`, top-level `error`, and finally `HTTP <status>` (or `The API returned errors with HTTP <status>` for 2xx error bodies). `headers` keys are lowercase. Non-JSON error bodies preserve the raw `body` and fallback status message. Invalid UTF-8 is scrubbed with replacement. An empty 2xx response returns `null` before list wrapping (a list method returns an empty page); invalid nonempty JSON in a 2xx response raises plain `ApiError` with message `Invalid JSON in response (HTTP <status>)` and is not retried. Non-object 2xx JSON is returned unchanged or wraps as an empty page, never causing field access errors.

```js
import {
  ApiError,
  ConnectionError,
  NotFoundError,
  RateLimitError,
} from "@gistplatform/gist-api";

try {
  await client.contacts.find(42);
} catch (error) {
  if (error instanceof NotFoundError) {
    console.log(`Contact not found (HTTP ${error.status}): ${error.message}`);
  } else if (error instanceof RateLimitError) {
    console.log(
      `Rate limited; limit=${error.limit} resetAt=${error.resetAt?.toISOString()}`,
    );
  } else if (error instanceof ApiError) {
    console.log(`API error (HTTP ${error.status}): ${error.message} code=${error.code}`);
  } else if (error instanceof ConnectionError) {
    console.log(`Could not reach Gist: ${error.message}`, error.cause);
  } else {
    throw error;
  }
}
```

Invalid arguments, invalid identifiers, missing parent IDs, invalid lookup combinations and invalid client options raise native `TypeError` or `RangeError` before any request is sent. Errors never include request authorization headers or token values.

## Retries

The client makes up to `maxRetries` extra attempts (default `2`; `0` disables retries). All retry reasons in one call share a single attempt budget, so a call makes at most `maxRetries + 1` total attempts. After the last attempt the final error is raised (`ApiError` subclass or `ConnectionError`). Hidden transport retries are disabled because each request uses built-in `node:http`/`node:https` with a fresh connection.

- **429 on any method** waits until the `X-RateLimit-Reset` header timestamp when it is in the future, capped at 10 seconds; when the header is absent, invalid or in the past, it uses the exponential fallback (1 second, 2 seconds, 4, 8, then capped at 10 seconds). Rate-limited requests do not execute in the app, so writes are safe to retry.
- **Connection never established** (connection open timeout, refused connection, DNS failure, host unreachable during connect) on any method retries with backoff `0.5 s × 2^attempt` multiplied by `1 + jitter` where jitter is uniform in `[0, 0.25]`, capped at 10 seconds (attempt 0 is 0.5–0.625 s, then 1–1.25 s, and so on).
- **GET only** retries failures after the connection is open (read timeouts, connection resets, malformed or truncated responses, closed connections without a valid response, post-connect TLS errors) and HTTP `502`, `503` or `504` responses, with the same exponential backoff and cap.
- **TLS handshake or certificate verification failures while connecting** (for example a certificate that fails verification) are never retried.
- **POST, PATCH and DELETE are never retried** after the request may have reached the server: read timeouts, resets, lost responses and HTTP `502`, `503` or `504` raise immediately (a POST that gets 503 makes exactly one request, including uploads). `500` and other 4xx responses are never retried (except 429); neither are 2xx invalid JSON or 2xx error bodies, or 3xx responses.

Timeouts use the configured `openTimeout` and `readTimeout`.

## Concurrency

One `GistClient` can be shared across concurrent async calls in a server process. Resource readers are built once per client and return the same objects on every access, requests hold no shared mutable per-request state, and each call is independent. Tokens and configuration are isolated per client instance. Concurrent calls use independent connections (there is no connection pooling), and no per-call state leaks between credentials or clients.

Create a separate client per workspace or credential where isolation matters, and one client per `worker_threads` worker (do not transfer or share a client object between workers). Caller input objects and arrays are copied or left untouched; exception: a caller-owned readable stream passed to `assets.upload` is read once to the end and remains open under the caller's control. Tune `maxRetries` and timeouts per client if different workloads need different bounds.

## TypeScript and module formats

The package ships strict TypeScript declarations and dual ESM/CommonJS builds:

- `import { GistClient } from "@gistplatform/gist-api"` loads the ESM build with its `.d.ts`.
- `require("@gistplatform/gist-api")` loads the CommonJS build with its `.d.ts`.
- Both entry points expose the same named runtime exports: `GistClient`, `Page`, `GistError`, `ConnectionError`, `ApiError`, `BadRequestError`, `AuthenticationError`, `PermissionError`, `NotFoundError`, `UnprocessableEntityError`, `RateLimitError`, `ServerError` and `DEFAULT_BASE_URL`.
- Request and result types are exported from the package root as type-only exports, including `GistClientOptions`, `TokenInfoResult`, `Contact`, `ContactCreateInput`, `ContactLookup`, `Conversation`, `ConversationConvertToTicketInput`, `ConversationFilterQuery`, `Company`, `Deal`, `Article`, `Collection`, `CollectionContentItem`, `CollectionContentsUpdateRequest`, `HelpCenter`, `ArticleRedirect`, `Idea`, `IdeaCreateInput`, `IdeaUpdateInput`, `IdeaIssue`, `IdeaIssueCreateInput`, `IdeaIssueSearchInput`, `IdeaIssueSearchResult`, `IdeaIssueUpdateInput`, `IdeaIssueStatusEventInput`, `IdeaIssueStatusEventResult`, `IdeaIssueUnlinkInput`, `IdeaIssueProvider`, `IdeaIssueGithubDestination`, `IdeaIssueJiraDestination`, `IdeaIssueProviderName`, `IdeaIssueExternalProvider`, `IdeaIssuesResult`, `IdeaIssues`, `IdeaStatus`, `IdeaStatusPreview`, `IdeaStatusPreviewInput`, `IdeaChangeStatusInput`, `IdeaListParams`, `Ideas`, `Insight`, `InsightCreateInput`, `InsightExtractInput`, `InsightExtraction`, `InsightExtractionCandidate`, `InsightExtractionMessage`, `InsightExtractionMessageRole`, `InsightExtractionStatus`, `InsightUpdateInput`, `InsightListParams`, `InsightOrigin`, `InsightKind`, `Insights`, `InsightsResources`, `Post`, `PostChangeStatusInput`, `PostContent`, `PostCreateInput`, `PostListParams`, `PostPreview`, `PostPreviewInput`, `PostPublishInput`, `PostState`, `PostStatus`, `PostStatusPreview`, `PostStatusPreviewInput`, `PostUnpublishInput`, `PostUpdateInput`, `Posts`, `PostsResources`, `Board`, `BoardListParams`, `Boards`, `Roadmap`, `RoadmapListParams`, `RoadmapPost`, `RoadmapResources`, `RoadmapStatus`, `Ticket`, `TicketActorFrom`, `TicketAddNoteInput`, `TicketAssigneeType`, `TicketAssignInput`, `TicketChangeStatusInput`, `TicketContactIdentifier`, `TicketCreateInput`, `TicketDeleteInput`, `TicketFilterQuery`, `TicketLinkInput`, `TicketMessage`, `TicketMessageAuthor`, `TicketMessageFrom`, `TicketMessageInput`, `TicketMessagesParams`, `TicketShareInput`, `TicketStatus`, `TicketType`, `TicketState`, `TicketsListParams`, `TicketsSearchParams`, `TicketUnlinkInput`, `TicketUpdateInput`, `TicketWriteFields`, `Asset`, `NewsItem`, `NewsShippingPreview`, `NewsShippingPreviewChange`, `NewsShippingPreviewInput`, `EcommerceStore`, `PageOptions`, and resource interfaces. Use `import type { ... } from "@gistplatform/gist-api"`.

```ts
import {
  GistClient,
  type Contact,
  type ContactCreateInput,
  type Page,
} from "@gistplatform/gist-api";

const client = new GistClient({ accessToken: "server-side-token" });

const input: ContactCreateInput = {
  email: "ada@example.com",
  name: "Ada Lovelace",
};
const created: Contact = await client.contacts.create(input);
const contacts: Page<Contact> = await client.contacts.list({ status: "active" });

const email: string | null | undefined = created.email;
const extension: unknown = created.custom_server_field;
void contacts;
void email;
void extension;
```

Types check known request fields and known response fields, including optionality, nullability, nested shapes and list element types; unknown extension fields are typed as `unknown` and preserved at runtime. Inputs and results use one object per request/response, with `...spread` for caller-side merging. No transpiler is required for runtime code.

Node.js 22 and later is supported, tested in CI on Node 22, 24 and 26. This package is for server-side Node.js; browser and edge runtime support are out of scope.

## Development

```sh
npm ci
npm run build
npm run verify
npm test
npm run parity
npm run typecheck
npm pack --dry-run --ignore-scripts
```

`npm run verify` runs strict TypeScript typechecking, builds ESM and CommonJS output, runs the offline parity check, and verifies packed consumers. The consumer verifier packs a tarball with lifecycle scripts disabled, checks the published file allowlist and package metadata, installs it offline twice with scripts disabled in isolated ESM and CommonJS consumer projects, runs their runtime fixtures and strict TypeScript fixtures, and confirms the package has no runtime dependencies and that both module formats expose the same named API with correct error class identity within each format.

`npm test` builds and runs the offline `node:test` suite. Tests mock HTTP and never call the live Gist API. `npm run parity` runs standalone against the checked-in `scripts/inventory.json` (189 operations and 560 contract cases) and checks the built public methods and executed case IDs for missing, unexpected, duplicate or skipped coverage; pass a contract Markdown path to also check for drift: `npm run parity -- path/to/contract.md`.

The live smoke script (`npm run smoke`) is a manual check only and is never run by tests or CI. It writes live data across most resources (contacts, conversations, tags, companies, notes, pipelines, stages, deals, draft content, uploads and ecommerce records the API cannot delete), so run it only against an authorized test workspace:

```sh
npm run build
GIST_API_KEY=your-test-workspace-key npm run smoke
```

Load only the authorized test workspace credential into `GIST_API_KEY` for that process; never use a production workspace key. The script calls `tokenInfo()` first and aborts before any write unless the workspace guard matches the authorized test workspace. Record counts, record IDs and skip reasons without printing credentials or raw customer payloads, and require zero failures. The only allowed skips are the explained API defects (`collections.update` until external-api #97 is fixed, and absent data prerequisites); a failed setup or teammate HTTP 500 (#111) is a failure.

The ecommerce customer uses a unique `@mailinator.com` address because the API checks the email domain and rejects `example.com`. Mailinator inboxes are public. Use only synthetic data. Other generated addresses use `example.com`.

Keep credentials, dependencies and build output untracked. Build output lives in `dist/` and tarballs are ignored.

## Releasing

1. Update the version in `package.json` and `src/version.ts` to the same semver, and add a matching dated section at the top of `CHANGELOG.md`, for example `## 1.0.1 (2026-12-19)`. Undated, `(unreleased)`, empty, duplicate or mismatched sections are rejected.
2. Merge the change to the default branch (`main`).
3. The owner pushes a matching tag (`vX.Y.Z`), for example `git tag v1.0.1 && git push origin v1.0.1`. Never push, tag or publish without the owner's explicit authorization.

The `.github/workflows/release.yml` workflow triggers only on `v*` tags. Its guard job requires the exact tag to match the `package.json` version and `src/version.ts`, requires a single matching dated changelog section (and extracts only that section as release notes), and requires the tag commit to be on `main`. The verify job runs `npm ci` and `npm run verify` on Node 22, 24 and 26. The build job packs the verified package with lifecycle scripts disabled, inspects the tarball metadata and allowlisted contents (only `package.json`, built `dist/`, `README.md`, `CHANGELOG.md` and `LICENSE`; no tests, scripts, sources, secrets or workspace files), tests that same archive in ESM and CommonJS consumers, and uploads it. The publish job publishes that inspected tarball to the public npm registry using npm trusted publishing (OIDC, with `id-token: write`; no long-lived npm token is stored) and least permissions. The final job creates the GitHub release from the matching changelog entry with `--verify-tag`.

Protect the `v*` tag pattern in GitHub so only the release owner can create tags. Creating a matching tag approves publication. This workflow supports stable versions only.

For one-time setup, add a trusted publisher on npmjs.com for the `@gistplatform/gist-api` package with GitHub organization `gistplatform`, repository `gist-api-node`, workflow `release.yml` (exact, case-sensitive) and no environment, and enable **Allow npm publish** (trusted publishers may default to staged publishing only). Keep npm tokens disabled or require two-factor authentication. The workflow checks that npm is 11.5.1 or newer, which trusted publishing needs. If npm requires the package to exist before a trusted publisher can be added, run `npm ci` and `npm run verify` before the owner publishes the inspected first archive manually. In that case, create the first GitHub release manually with a tag outside the `v*` trigger, such as `release-1.0.0`. Reserve `v*` tags for later versions published through OIDC.

## License

MIT. See [LICENSE](LICENSE).
