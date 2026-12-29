import assert from "node:assert/strict";
import {
  ApiError,
  ConnectionError,
  DEFAULT_BASE_URL,
  GistClient,
  GistError,
  NotFoundError,
  Page,
  RateLimitError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import * as api from "@gistplatform/gist-api";

const expectedExports = [
  "ApiError",
  "AuthenticationError",
  "BadRequestError",
  "ConnectionError",
  "DEFAULT_BASE_URL",
  "GistClient",
  "GistError",
  "NotFoundError",
  "Page",
  "PermissionError",
  "RateLimitError",
  "ServerError",
  "UnprocessableEntityError",
].sort();

assert.deepEqual(Object.keys(api).sort(), expectedExports);
assert.equal(api.createResources, undefined);
assert.equal("createResources" in api, false);
assert.equal(DEFAULT_BASE_URL, "https://api.getgist.com");
assert.equal(typeof Page, "function");
assert.equal(typeof GistClient, "function");

const client = new GistClient({ accessToken: "tok" });
assert.equal(client.baseUrl, "https://api.getgist.com");
assert.equal(client.contacts, client.contacts);
assert.equal(client.ecommerce.stores, client.ecommerce.stores);
assert.equal(client.articleRedirects, client.articleRedirects);
assert.equal(client.helpCenter, client.helpCenter);
assert.equal(client.ticketTypes, client.ticketTypes);
assert.equal(client.ticketStates, client.ticketStates);
assert.equal(client.tickets, client.tickets);
assert.equal(typeof client.contacts.findBy, "function");
assert.equal(typeof client.collections.contents, "function");
assert.equal(typeof client.collections.updateContents, "function");
assert.equal(typeof client.articleRedirects.list, "function");
assert.equal(typeof client.articleRedirects.delete, "function");
assert.equal(typeof client.helpCenter.contents, "function");
assert.equal(typeof client.helpCenter.updateContents, "function");
assert.equal(typeof client.ticketTypes.list, "function");
assert.equal(typeof client.ticketTypes.find, "function");
assert.equal(typeof client.ticketStates.list, "function");
assert.equal(typeof client.tickets.list, "function");
assert.equal(typeof client.tickets.find, "function");
assert.equal(typeof client.tickets.search, "function");
assert.equal(typeof client.tickets.create, "function");
assert.equal(typeof client.tickets.update, "function");
assert.equal(typeof client.tickets.messages, "function");
assert.equal(typeof client.tickets.addNote, "function");
assert.equal(typeof client.tickets.assign, "function");
assert.equal(typeof client.tickets.changeStatus, "function");
assert.equal(typeof client.tickets.link, "function");
assert.equal(typeof client.tickets.unlink, "function");
assert.equal(typeof client.tickets.share, "function");
assert.equal(typeof client.tickets.delete, "function");
assert.equal(client.ideas, client.ideas);
assert.equal(typeof client.ideas.list, "function");
assert.equal(typeof client.ideas.find, "function");
assert.equal(typeof client.ideas.create, "function");
assert.equal(typeof client.ideas.update, "function");
assert.equal(typeof client.ideas.statusPreview, "function");
assert.equal(typeof client.ideas.changeStatus, "function");
assert.equal(client.ideaIssues, client.ideaIssues);
assert.equal(typeof client.ideaIssues.list, "function");
assert.equal(typeof client.ideaIssues.search, "function");
assert.equal(typeof client.ideaIssues.create, "function");
assert.equal(typeof client.ideaIssues.update, "function");
assert.equal(typeof client.ideaIssues.refresh, "function");
assert.equal(typeof client.ideaIssues.statusEvent, "function");
assert.equal(typeof client.ideaIssues.unlink, "function");
assert.equal(client.insights, client.insights);
assert.equal(typeof client.insights.list, "function");
assert.equal(typeof client.insights.find, "function");
assert.equal(typeof client.insights.create, "function");
assert.equal(typeof client.insights.update, "function");
assert.equal(typeof client.insights.extract, "function");
assert.equal(typeof client.insights.extraction, "function");
assert.equal(client.boards, client.boards);
assert.equal(typeof client.boards.list, "function");
assert.equal(typeof client.boards.find, "function");
assert.equal(client.roadmap, client.roadmap);
assert.equal(typeof client.roadmap.list, "function");
assert.equal(typeof client.roadmap.find, "function");
assert.equal(client.posts, client.posts);
assert.equal(typeof client.posts.list, "function");
assert.equal(typeof client.posts.find, "function");
assert.equal(typeof client.posts.create, "function");
assert.equal(typeof client.posts.update, "function");
assert.equal(typeof client.posts.preview, "function");
assert.equal(typeof client.posts.publish, "function");
assert.equal(typeof client.posts.unpublish, "function");
assert.equal(typeof client.posts.statusPreview, "function");
assert.equal(typeof client.posts.changeStatus, "function");
assert.equal(typeof client.newsItems.shippingPreview, "function");
assert.equal(typeof client.conversations.convertToTicket, "function");
assert.equal(typeof client.ecommerce.orders.update, "function");

const notFound = ApiError.fromResponse({
  status: 404,
  headers: { "X-Id": "1" },
  body: JSON.stringify({
    errors: [{ code: "not_found", message: "Missing" }],
  }),
});
assert.ok(notFound instanceof NotFoundError);
assert.ok(notFound instanceof ApiError);
assert.ok(notFound instanceof GistError);
assert.equal(notFound.status, 404);
assert.equal(notFound.code, "not_found");
assert.equal(notFound.message, "Missing");
assert.deepEqual(notFound.headers, { "x-id": "1" });

const directNotFound = new NotFoundError("missing", { status: 404 });
assert.ok(directNotFound instanceof ApiError);
assert.ok(directNotFound instanceof GistError);
assert.equal(directNotFound.status, 404);

const rateLimited = ApiError.fromResponse({
  status: 429,
  headers: {
    "x-ratelimit-limit": "100",
    "x-ratelimit-reset": "1800000000",
  },
  body: "",
});
assert.ok(rateLimited instanceof RateLimitError);
assert.ok(rateLimited instanceof ApiError);
assert.equal(rateLimited.limit, 100);
assert.equal(rateLimited.resetAt.getTime(), 1800000000000);

const unprocessable = ApiError.fromErrorBody({
  status: 200,
  headers: {},
  body: JSON.stringify({ errors: ["x"] }),
});
assert.ok(unprocessable instanceof UnprocessableEntityError);
assert.ok(unprocessable instanceof ApiError);
assert.equal(unprocessable.status, 200);
assert.equal(unprocessable.message, "x");

const cause = new Error("socket closed");
const connection = new ConnectionError("request error: socket closed", cause);
assert.ok(connection instanceof GistError);
assert.ok(!(connection instanceof ApiError));
assert.equal(connection.cause, cause);

console.log("esm consumer ok");
