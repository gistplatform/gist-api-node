import { randomBytes } from "node:crypto";
import net from "node:net";
import { realpathSync } from "node:fs";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import {
  AuthenticationError,
  ConnectionError as GistConnectionError,
  GistClient,
  NotFoundError,
  Page,
} from "@gistplatform/gist-api";

export const BASE_URL = "https://api.getgist.com";
export const WORKSPACE_ID = "4uowcpnl";
export const COLLECTIONS_UPDATE_SKIP =
  "the API returns 500 until convertfox-external-api#97 is fixed";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

class Skip extends Error {}
class StepFailure extends Error {}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function newRunId() {
  return `${Date.now().toString(16)}${randomBytes(4).toString("hex")}`;
}

function safeId(value) {
  return Array.from(String(value))
    .map((character) => (/^[\x21-\x7e]$/.test(character) ? character : "?"))
    .join("")
    .slice(0, 200);
}

function safeText(value) {
  return Array.from(String(value))
    .map((character) => (/^[\x20-\x7e]$/.test(character) ? character : "?"))
    .join("")
    .slice(0, 300);
}

function defaultSleep(seconds) {
  return new Promise((resolve) => setTimeout(resolve, seconds * 1000));
}

async function closedLoopbackBaseUrl() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  await new Promise((resolve) => server.close(() => resolve()));
  if (address === null || typeof address === "string") {
    throw new StepFailure("unreachable base_url");
  }
  return `https://127.0.0.1:${address.port}`;
}

export class Smoke {
  constructor(client, { runId, sleep, createClient } = {}) {
    this.client = client;
    this.runId = runId ?? newRunId();
    this.sleep = sleep ?? defaultSleep;
    this.createClient =
      createClient ?? ((options) => new GistClient(options));
    this.passed = 0;
    this.failures = 0;
    this.skips = [];
    this.failedSteps = [];
    this.skippedSteps = new Set();
    this.ids = {};
    this.email = `${this._name("contact")}@example.com`;
    this.teammateId = null;
    this.teammateEmail = null;
    this._teammatesListOk = false;
    this._teammatesEmpty = false;
    this.contactId = null;
    this.conversationId = null;
    this.messageId = null;
    this.smokeTagId = null;
    this.conversationTagId = null;
    this.companyId = null;
    this.pipelineId = null;
    this._campaignForUnsubscribeOk = false;
    this._campaignForUnsubscribeEmpty = false;
  }

  _name(caseName) {
    return `t3test-node-${this.runId}-${caseName}`;
  }

  _track(label, value) {
    if (value === null || value === undefined || typeof value === "boolean") {
      return;
    }
    if (typeof value === "string" || typeof value === "number") {
      const text = String(value);
      if (text !== "") {
        this.ids[label] = text;
      }
    }
  }

  _responseId(response) {
    if (!isRecord(response)) {
      return null;
    }
    const value = response.id;
    return typeof value === "string" || typeof value === "number"
      ? value
      : null;
  }

  _recordFailure(name) {
    this.failures += 1;
    this.failedSteps.push(name);
  }

  _recordSkip(name, reason) {
    this.skips.push([name, reason]);
    this.skippedSteps.add(name);
  }

  async step(name, action) {
    let result;
    try {
      result = await action();
    } catch (error) {
      if (error instanceof Skip) {
        this._recordSkip(name, error.message);
        return null;
      }
      this._recordFailure(name);
      return null;
    }
    this.passed += 1;
    return result;
  }

  async expectError(name, ErrorType, action) {
    return await this.step(name, async () => {
      try {
        await action();
      } catch (error) {
        if (error instanceof ErrorType) {
          return;
        }
        throw error;
      }
      throw new StepFailure("expected error was not raised");
    });
  }

  _need(value, reason, { absent = false, producer = null } = {}) {
    const missing =
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "");
    if (!missing) {
      return value;
    }
    if (absent || (producer !== null && this.skippedSteps.has(producer))) {
      throw new Skip(reason);
    }
    throw new StepFailure(reason);
  }

  _teammateIdRequired() {
    if (this.teammateId !== null && this.teammateId !== undefined) {
      return this.teammateId;
    }
    if (this._teammatesEmpty) {
      throw new Skip("no teammate is available");
    }
    throw new StepFailure("no teammate is available");
  }

  _messageIdRequired() {
    return this._need(this.messageId, "no message is available");
  }

  _conversationIdRequired() {
    return this._need(this.conversationId, "conversation was not created");
  }

  async run() {
    await this.checkTeams();
    await this.checkResources();
    await this.checkContacts();
    await this.checkPagination();
    await this.checkEvent();
    await this.checkConversations();
    await this.checkMore();
    await this.checkTags();
    await this.checkContactDelete();
    await this.checkErrors();
  }

  async checkTeams() {
    const teammates = await this.step("teammates.list", async () =>
      (await this.client.teammates.list()).records,
    );
    this._teammatesListOk = teammates !== null;
    this._teammatesEmpty = teammates !== null && teammates.length === 0;
    const teams = await this.step("teams.list", async () =>
      (await this.client.teams.list()).records,
    );
    this.teammateId = await this.findFirst(
      "teammates",
      teammates,
      this.client.teammates,
    );
    if (
      Array.isArray(teammates) &&
      isRecord(teammates[0]) &&
      typeof teammates[0].email === "string"
    ) {
      this.teammateEmail = teammates[0].email;
    }
    await this.findFirst("teams", teams, this.client.teams);
  }

  async findFirst(name, records, resource) {
    if (records === null) {
      this._recordFailure(`${name}.find`);
      return null;
    }
    if (records.length === 0) {
      this._recordSkip(`${name}.find`, "the list is empty");
      return null;
    }
    const first = records[0];
    if (!isRecord(first) || !("id" in first)) {
      this._recordFailure(`${name}.find`);
      return null;
    }
    const identifier = first.id;
    await this.step(`${name}.find`, () => resource.find(identifier));
    return (typeof identifier === "string" || typeof identifier === "number") &&
      !Number.isNaN(identifier)
      ? identifier
      : null;
  }

  async listAndFind(name, resource) {
    const records = await this.step(`${name}.list`, async () =>
      (await resource.list()).records,
    );
    await this.findFirst(name, records, resource);
  }

  async checkResources() {
    await this.listAndFind("segments", this.client.segments);
    await this.listAndFind("forms", this.client.forms);
    await this.listAndFind("campaigns", this.client.campaigns);
    await this.listAndFind("subscription_types", this.client.subscriptionTypes);
    await this.step("events.list", async () =>
      (await this.client.events.list({ event_type: "all" })).records,
    );
  }

  async checkContacts() {
    const contact = await this.step("contacts.create", () =>
      this.client.contacts.create({
        email: this.email,
        name: this._name("contact"),
      }),
    );
    this.contactId = this._responseId(contact);
    this._track("contact", this.contactId);

    await this.step("contacts.find", async () => {
      const identifier = this._need(this.contactId, "contact was not created");
      const found = await this.client.contacts.find(identifier);
      if (!isRecord(found) || found.id !== identifier) {
        throw new StepFailure("find returned a different id");
      }
    });

    await this.step("contacts.find_by", async () => {
      const identifier = this._need(this.contactId, "contact was not created");
      const found = await this.client.contacts.findBy({ email: this.email });
      if (!isRecord(found) || found.id !== identifier) {
        throw new StepFailure("find_by returned a different id");
      }
    });

    await this.step("contacts.create upsert", async () => {
      const identifier = this._need(this.contactId, "contact was not created");
      const updatedName = this._name("contact-updated");
      const updated = await this.client.contacts.create({
        email: this.email,
        name: updatedName,
      });
      if (!isRecord(updated) || updated.id !== identifier) {
        throw new StepFailure("upsert returned a different id");
      }
      if (updated.name !== updatedName) {
        throw new StepFailure("upsert did not return the new name");
      }
    });
  }

  async checkPagination() {
    const page = await this.step("contacts.list", () =>
      this.client.contacts.list({ per_page: 2 }),
    );
    if (page === null) {
      this._recordFailure("contacts.list next_page");
      return;
    }
    if (!page.hasNextPage()) {
      this._recordSkip("contacts.list next_page", "there is no next page");
      return;
    }

    await this.step("contacts.list next_page", async () => {
      const following = await page.nextPage();
      if (!(following instanceof Page)) {
        throw new StepFailure("next_page did not return a Page");
      }
      const records = following.records;
      if (records.length === 0 || records[0] === null || records[0] === undefined) {
        throw new StepFailure("next page is empty");
      }
      if (records[0].id === page.records[0].id) {
        throw new StepFailure("next page starts with the same contact id");
      }
    });
  }

  async checkEvent() {
    await this.step("events.track", async () => {
      this._need(this.contactId, "contact was not created");
      await this.client.events.track({
        event_name: this._name("event"),
        email: this.email,
      });
    });
  }

  async checkConversations() {
    const create = async () => {
      this._need(this.contactId, "contact was not created");
      return this.client.conversations.create({
        from: { email: this.email },
        body: "Smoke test",
      });
    };
    const conversation = await this.step("conversations.create", create);
    this.conversationId = this._responseId(conversation);
    this._track("conversation", this.conversationId);
    await this.checkConversationActions();
    await this.checkConversationMessages();
  }

  async checkConversationActions() {
    await this.step("conversations.reply", async () => {
      const identifier = this._conversationIdRequired();
      const teammate = this._teammateIdRequired();
      await this.client.conversations.reply(identifier, {
        message_type: "reply",
        from: { type: "teammate", teammate_id: teammate },
        body: "Smoke reply",
      });
    });

    await this.step("conversations.note", async () => {
      const noteFrom = {
        type: "teammate",
        teammate_id: this._teammateIdRequired(),
      };
      await this.client.conversations.reply(
        this._conversationIdRequired(),
        {
          message_type: "note",
          from: noteFrom,
          body: "Smoke note",
        },
      );
    });

    await this.step("conversations.assign", async () => {
      const identifier = this._conversationIdRequired();
      const teammate = this._teammateIdRequired();
      await this.client.conversations.assign(identifier, {
        teammate_id: teammate,
        assignee_id: teammate,
        assignee_type: "teammate",
      });
    });

    await this.step("conversations.unassign", async () => {
      await this.client.conversations.unassign(
        this._conversationIdRequired(),
        { teammate_id: this._teammateIdRequired() },
      );
    });

    await this.step("conversations.update close", async () => {
      await this.client.conversations.update(
        this._conversationIdRequired(),
        {
          state: "closed",
          teammate_id: this._teammateIdRequired(),
        },
      );
    });
  }

  async checkConversationMessages() {
    await this.step("conversations.messages", async () => {
      const identifier = this._conversationIdRequired();
      const records = (
        await this.client.conversations.messages(identifier, {
          with_notes: true,
        })
      ).records;
      if (records.length < 3) {
        throw new StepFailure("expected at least 3 messages");
      }
      const first = records[0];
      if (!isRecord(first) || !("id" in first)) {
        throw new StepFailure("message has no id");
      }
      this.messageId = first.id;
      this._track("message", this.messageId);
    });

    await this.step("conversations.tag", async () => {
      const identifier = this._conversationIdRequired();
      const messageId = this._messageIdRequired();
      const tagName = this._name("conversation-tag");
      const conversation = await this.client.conversations.tag(identifier, {
        message_id: messageId,
        tags: tagName,
      });
      const tags = isRecord(conversation) ? conversation.tags : null;
      let found = null;
      if (Array.isArray(tags)) {
        for (const record of tags) {
          if (isRecord(record) && record.name === tagName) {
            found = record;
            break;
          }
        }
      }
      if (found === null) {
        throw new StepFailure("tag is missing from the conversation");
      }
      this.conversationTagId = found.id;
      this._track("conversation_tag", this.conversationTagId);
    });

    await this.step("conversations.untag", async () => {
      const identifier = this._conversationIdRequired();
      const messageId = this._messageIdRequired();
      const tagId = this._need(
        this.conversationTagId,
        "the conversation was not tagged",
      );
      await this.client.conversations.untag(identifier, {
        message_id: messageId,
        tag_id: tagId,
      });
    });
  }

  async checkMore() {
    await this.checkWorkspace();
    await this.checkCompanies();
    await this.checkNotes();
    await this.checkDeals();
    await this.checkAssets();
    await this.checkHelpCenter();
    await this.checkNews();
    await this.checkEcommerce();
    await this.checkSearch();
    await this.checkLookups();
  }

  async checkWorkspace() {
    await this.step("token_info", async () => {
      const info = await this.client.tokenInfo();
      if (
        !isRecord(info) ||
        info.workspace_id === null ||
        info.workspace_id === undefined ||
        String(info.workspace_id) === ""
      ) {
        throw new StepFailure("token_info has no workspace_id");
      }
    });
    await this.step("company_properties.list", async () =>
      (await this.client.companyProperties.list()).records,
    );
  }

  async checkCompanies() {
    const externalId = this._name("company-external");
    const domain = `${this._name("company")}.example.com`;
    const company = await this.step("companies.create", () =>
      this.client.companies.create({
        external_id: externalId,
        name: this._name("company"),
        domain,
      }),
    );
    this.companyId = this._responseId(company);
    this._track("company", this.companyId);

    await this.step("companies.find", () =>
      this.client.companies.find(
        this._need(this.companyId, "company was not created"),
      ),
    );

    await this.step("companies.find_by", async () => {
      const identifier = this._need(this.companyId, "company was not created");
      const found = await this.client.companies.findBy({
        external_id: externalId,
      });
      if (!isRecord(found) || found.id !== identifier) {
        throw new StepFailure("find_by returned a different id");
      }
    });

    await this.step("companies.update", async () => {
      const identifier = this._need(this.companyId, "company was not created");
      const updatedName = this._name("company-updated");
      const updated = await this.client.companies.update(identifier, {
        name: updatedName,
      });
      if (!isRecord(updated) || updated.name !== updatedName) {
        throw new StepFailure("update did not return the new name");
      }
    });

    await this.step("companies.list", async () =>
      (await this.client.companies.list({ per_page: 5 })).records,
    );

    await this.checkContactCompanies();
  }

  async checkContactCompanies() {
    await this.step("contacts.add_company", async () => {
      const contactId = this._need(this.contactId, "contact was not created");
      const companyId = this._need(this.companyId, "company was not created");
      await this.client.contacts.addCompany(contactId, { id: companyId });
    });

    await this.step("contacts.companies", async () => {
      const contactId = this._need(this.contactId, "contact was not created");
      const companyId = this._need(this.companyId, "company was not created");
      const ids = (await this.client.contacts.companies(contactId)).records.map(
        (company) => company.id,
      );
      if (!ids.includes(companyId)) {
        throw new StepFailure("contact companies do not include the company");
      }
    });

    await this.step("companies.contacts", async () => {
      const companyId = this._need(this.companyId, "company was not created");
      const contactId = this._need(this.contactId, "contact was not created");
      const ids = (await this.client.companies.contacts(companyId)).records.map(
        (contact) => contact.id,
      );
      if (!ids.includes(contactId)) {
        throw new StepFailure("company contacts do not include the contact");
      }
    });

    await this.step("contacts.remove_company", async () => {
      const contactId = this._need(this.contactId, "contact was not created");
      const companyId = this._need(this.companyId, "company was not created");
      await this.client.contacts.removeCompany(contactId, companyId);
    });
  }

  async checkNotes() {
    await this.checkNotesOn(
      "contact_notes",
      this.client.contactNotes,
      () => this._need(this.contactId, "contact was not created"),
      "contact_note",
    );
    await this.checkNotesOn(
      "company_notes",
      this.client.companyNotes,
      () => this._need(this.companyId, "company was not created"),
      "company_note",
    );
  }

  async checkNotesOn(name, notes, parentId, label) {
    const producer = `${name}.create`;
    const note = await this.step(producer, () =>
      notes.create(parentId(), {
        content: "Smoke note",
        author_id: this._teammateIdRequired(),
      }),
    );
    const noteId = this._responseId(note);
    this._track(label, noteId);

    const noteIdRequired = () =>
      this._need(noteId, "note was not created", { producer });

    await this.step(`${name}.find`, () =>
      notes.find(parentId(), noteIdRequired()),
    );
    await this.step(`${name}.update`, () =>
      notes.update(parentId(), noteIdRequired(), { content: "Smoke note 2" }),
    );
    await this.step(`${name}.list`, async () =>
      (await notes.list(parentId())).records,
    );
    await this.step(`${name}.delete`, () =>
      notes.delete(parentId(), noteIdRequired()),
    );
  }

  async checkDeals() {
    const pipeline = await this.step("pipelines.create", () =>
      this.client.pipelines.create({
        name: this._name("pipeline"),
        stages: [
          {
            name: this._name("pipeline-stage"),
            probability: 10,
          },
        ],
      }),
    );
    this.pipelineId = this._responseId(pipeline);
    this._track("pipeline", this.pipelineId);

    await this.step("pipelines.find", () =>
      this.client.pipelines.find(
        this._need(this.pipelineId, "pipeline was not created"),
      ),
    );

    await this.step("pipelines.update", () =>
      this.client.pipelines.update(
        this._need(this.pipelineId, "pipeline was not created"),
        { name: this._name("pipeline-updated") },
      ),
    );

    await this.step("pipelines.list", async () =>
      (await this.client.pipelines.list()).records,
    );

    const stageId = await this.checkStages(this.pipelineId);
    await this.checkDealRecords(this.pipelineId, stageId);

    await this.step("stages.delete", async () => {
      const pipelineId = this._need(
        this.pipelineId,
        "pipeline was not created",
      );
      const stage = this._need(stageId, "stage was not created");
      await this.client.stages.delete(pipelineId, stage);
    });

    await this.step("pipelines.delete", () =>
      this.client.pipelines.delete(
        this._need(this.pipelineId, "pipeline was not created"),
      ),
    );
  }

  async checkStages(pipelineId) {
    const stage = await this.step("stages.create", () =>
      this.client.stages.create(
        this._need(pipelineId, "pipeline was not created"),
        {
          name: this._name("stage"),
          probability: 50,
        },
      ),
    );
    const stageId = this._responseId(stage);
    this._track("stage", stageId);

    await this.step("stages.find", () =>
      this.client.stages.find(
        this._need(pipelineId, "pipeline was not created"),
        this._need(stageId, "stage was not created"),
      ),
    );

    await this.step("stages.update", () =>
      this.client.stages.update(
        this._need(pipelineId, "pipeline was not created"),
        this._need(stageId, "stage was not created"),
        { name: this._name("stage-updated") },
      ),
    );

    await this.step("stages.list", async () =>
      (
        await this.client.stages.list(
          this._need(pipelineId, "pipeline was not created"),
        )
      ).records,
    );

    return stageId;
  }

  async checkDealRecords(pipelineId, stageId) {
    const externalId = this._name("deal-external");
    const create = async () => {
      this._need(pipelineId, "pipeline was not created");
      return this.client.deals.create({
        external_id: externalId,
        name: this._name("deal"),
        stage_id: this._need(stageId, "no stage"),
      });
    };
    const deal = await this.step("deals.create", create);
    const dealId = this._responseId(deal);
    this._track("deal", dealId);

    await this.step("deals.find_by", async () => {
      const found = await this.client.deals.findBy({
        external_id: externalId,
      });
      const identifier = this._need(dealId, "deal was not created");
      if (!isRecord(found) || found.id !== identifier) {
        throw new StepFailure("find_by returned a different id");
      }
    });

    await this.step("deals.find", () =>
      this.client.deals.find(this._need(dealId, "deal was not created")),
    );

    await this.step("deals.update", () =>
      this.client.deals.update(
        this._need(dealId, "deal was not created"),
        { name: this._name("deal-updated") },
      ),
    );

    await this.step("deals.list", async () =>
      (
        await this.client.deals.list({
          pipeline_id: this._need(pipelineId, "pipeline was not created"),
        })
      ).records,
    );

    await this.step("deals.delete", () =>
      this.client.deals.delete(this._need(dealId, "deal was not created")),
    );
  }

  async checkAssets() {
    await this.step("assets.upload", async () => {
      const asset = await this.client.assets.upload(
        Readable.from([PNG]),
        {
          filename: `${this._name("asset")}.png`,
          contentType: "image/png",
        },
      );
      if (
        !isRecord(asset) ||
        !String(asset.url ?? "").startsWith("https://")
      ) {
        throw new StepFailure("upload returned no https url");
      }
    });
  }

  async checkHelpCenter() {
    const collection = await this.step("collections.create", () =>
      this.client.collections.create({
        translations: { en: { name: this._name("collection") } },
      }),
    );
    const collectionId = this._responseId(collection);
    this._track("collection", collectionId);

    await this.step("collections.find", () =>
      this.client.collections.find(
        this._need(collectionId, "collection was not created"),
      ),
    );
    this._recordSkip("collections.update", COLLECTIONS_UPDATE_SKIP);
    await this.step("collections.list", async () =>
      (await this.client.collections.list()).records,
    );
    await this.checkArticles(collectionId);
    await this.step("collections.delete", () =>
      this.client.collections.delete(
        this._need(collectionId, "collection was not created"),
      ),
    );
  }

  async checkArticles(collectionId) {
    const translation = (title) => ({
      title,
      description: "Smoke",
      html_text: "<p>Smoke test</p>",
      status: "draft",
      author_id: this._teammateIdRequired(),
    });
    const producer = "articles.create";
    const create = () =>
      this.client.articles.create({
        parent_id: this._need(collectionId, "collection was not created"),
        translations: { en: translation(this._name("article")) },
      });
    const article = await this.step(producer, create);
    const articleId = this._responseId(article);
    this._track("article", articleId);

    const articleIdRequired = () =>
      this._need(articleId, "article was not created", { producer });

    await this.step("articles.find", () =>
      this.client.articles.find(articleIdRequired()),
    );

    await this.step("articles.update", () =>
      this.client.articles.update(articleIdRequired(), {
        translations: {
          en: translation(this._name("article-updated")),
        },
      }),
    );

    await this.step("articles.list", async () =>
      (await this.client.articles.list()).records,
    );
    await this.step("articles.search", async () =>
      (
        await this.client.articles.search({
          search_text: this._name("article"),
        })
      ).records,
    );
    await this.step("articles.settings", () => this.client.articles.settings());
    await this.step("articles.delete", () =>
      this.client.articles.delete(articleIdRequired()),
    );
  }

  async checkNews() {
    const centers = await this.step("news_centers.list", async () =>
      (await this.client.newsCenters.list()).records,
    );
    if (centers === null) {
      this._recordFailure("news_items");
      return;
    }
    if (centers.length === 0) {
      this._recordSkip("news_items", "there is no news center");
      return;
    }
    const centerId = isRecord(centers[0]) ? centers[0].id : null;
    await this.step("news_centers.find", () =>
      this.client.newsCenters.find(centerId),
    );

    const producer = "news_items.create";
    const item = await this.step(producer, () =>
      this.client.newsItems.create(centerId, {
        author_id: this._teammateIdRequired(),
        status: "draft",
        translations: {
          en: {
            title: this._name("news"),
            content: "<p>Smoke</p>",
          },
        },
      }),
    );
    const itemId = this._responseId(item);
    this._track("news_item", itemId);

    const itemIdRequired = () =>
      this._need(itemId, "news item was not created", { producer });

    await this.step("news_items.find", () =>
      this.client.newsItems.find(centerId, itemIdRequired()),
    );
    await this.step("news_items.update", () =>
      this.client.newsItems.update(centerId, itemIdRequired(), {
        translations: {
          en: {
            title: this._name("news-updated"),
            content: "<p>Smoke</p>",
          },
        },
      }),
    );
    await this.step("news_items.list", async () =>
      (await this.client.newsItems.list(centerId)).records,
    );
    await this.step("news_items.delete", () =>
      this.client.newsItems.delete(centerId, itemIdRequired()),
    );
  }

  async checkEcommerce() {
    const storeName = this._name("store");
    const stores = await this.step("ecommerce.stores.list", async () =>
      (await this.client.ecommerce.stores.list()).records,
    );
    if (stores === null) {
      this._recordFailure("ecommerce");
      return;
    }
    let storeId = null;
    const existing = stores.find(
      (store) => isRecord(store) && store.name === storeName,
    );
    if (existing !== undefined) {
      storeId = existing.store_id;
    } else {
      const created = await this.step("ecommerce.stores.create", () =>
        this.client.ecommerce.stores.create({
          name: storeName,
          domain: `https://${this._name("store")}.example.com`,
          currency_code: "USD",
        }),
      );
      if (isRecord(created)) {
        storeId = created.store_id;
      }
    }
    if (
      storeId === null ||
      storeId === undefined ||
      (typeof storeId === "string" && storeId.trim() === "")
    ) {
      this._recordFailure("ecommerce");
      return;
    }
    this._track("ecommerce_store", storeId);
    await this.step("ecommerce.stores.find", () =>
      this.client.ecommerce.stores.find(storeId),
    );
    await this.step("ecommerce.stores.update", () =>
      this.client.ecommerce.stores.update(storeId, { name: storeName }),
    );
    const customerId = await this.checkEcommerceCustomer(storeId);
    const productId = await this.checkEcommerceCatalog(storeId);
    await this.checkEcommerceCartAndOrder(storeId, customerId, productId);
  }

  async checkEcommerceCustomer(storeId) {
    const customerId = this._name("customer");
    const email = `${this._name("customer")}@example.com`;
    const created = await this.step("ecommerce.customers.create", () =>
      this.client.ecommerce.customers.create(storeId, {
        customer_id: customerId,
        email_address: email,
        first_name: this._name("customer-first"),
      }),
    );
    if (created !== null) {
      this._track("ecommerce_customer", customerId);
    }
    await this.step("ecommerce.customers.find", () =>
      this.client.ecommerce.customers.find(storeId, customerId),
    );
    await this.step("ecommerce.customers.update", () =>
      this.client.ecommerce.customers.update(storeId, customerId, {
        last_name: this._name("customer-last"),
      }),
    );
    return customerId;
  }

  async checkEcommerceCatalog(storeId) {
    const ecommerce = this.client.ecommerce;
    const categoryId = this._name("category");
    const createdCategory = await this.step(
      "ecommerce.categories.create",
      () =>
        ecommerce.categories.create(storeId, {
          category_id: categoryId,
          name: this._name("category"),
        }),
    );
    if (createdCategory !== null) {
      this._track("ecommerce_category", categoryId);
    }
    await this.step("ecommerce.categories.find", () =>
      ecommerce.categories.find(storeId, categoryId),
    );
    await this.step("ecommerce.categories.update", () =>
      ecommerce.categories.update(storeId, categoryId, {
        name: this._name("category-updated"),
      }),
    );

    const productId = this._name("product");
    const createdProduct = await this.step("ecommerce.products.create", () =>
      ecommerce.products.create(storeId, {
        product_id: productId,
        title: this._name("product"),
        price: 1000,
      }),
    );
    if (createdProduct !== null) {
      this._track("ecommerce_product", productId);
    }
    await this.step("ecommerce.products.find", () =>
      ecommerce.products.find(storeId, productId),
    );
    await this.step("ecommerce.products.update", () =>
      ecommerce.products.update(storeId, productId, {
        title: this._name("product-updated"),
      }),
    );
    await this.checkEcommerceVariant(storeId, productId);
    return productId;
  }

  async checkEcommerceVariant(storeId, productId) {
    const variants = this.client.ecommerce.variants;
    const variantId = this._name("variant");
    const created = await this.step("ecommerce.variants.create", () =>
      variants.create(storeId, productId, {
        product_variant_id: variantId,
        title: this._name("variant"),
        price: 1000,
      }),
    );
    if (created !== null) {
      this._track("ecommerce_variant", variantId);
    }
    await this.step("ecommerce.variants.find", () =>
      variants.find(storeId, productId, variantId),
    );
    await this.step("ecommerce.variants.update", () =>
      variants.update(storeId, productId, variantId, {
        title: this._name("variant-updated"),
      }),
    );
  }

  async checkEcommerceCartAndOrder(storeId, customerId, productId) {
    const ecommerce = this.client.ecommerce;
    const lineItems = [
      {
        product_id: productId,
        product_variant_id: this._name("variant"),
        quantity: 1,
        price: 1000,
      },
    ];
    await this.step("ecommerce.carts.create", () =>
      ecommerce.carts.create(storeId, customerId, {
        currency_code: "USD",
        order_total: 1000,
        line_items: lineItems,
        checkout_url: `https://${this._name("checkout")}.example.com/cart`,
      }),
    );
    await this.step("ecommerce.carts.delete", () =>
      ecommerce.carts.delete(storeId, customerId),
    );
    const orderId = this._name("order");
    const processedAt = new Date().toISOString().slice(0, 19);
    const createdOrder = await this.step("ecommerce.orders.create", () =>
      ecommerce.orders.create(storeId, {
        order_id: orderId,
        customer_id: customerId,
        currency_code: "USD",
        order_total: 1000,
        financial_status: "pending",
        line_items: lineItems,
        processed_at: processedAt,
      }),
    );
    if (createdOrder !== null) {
      this._track("ecommerce_order", orderId);
    }
    await this.step("ecommerce.orders.update", () =>
      ecommerce.orders.update(storeId, orderId, {
        financial_status: "paid",
        line_items: lineItems,
      }),
    );
  }

  async checkSearch() {
    const filter = [
      { criteria: [{ key: "state", operator: "IN", value: ["open", "closed"] }] },
    ];
    const first = await this.step("conversations.search", () =>
      this.client.conversations.search(filter, { per_page: 1 }),
    );
    if (first === null) {
      this._recordFailure("conversations.search next_page");
      return;
    }
    if (!first.hasNextPage()) {
      this._recordSkip(
        "conversations.search next_page",
        "there is no next page",
      );
      return;
    }

    await this.step("conversations.search next_page", async () => {
      const following = await first.nextPage();
      const records = following === null ? [] : following.records;
      if (records.length === 0 || records[0] === null || records[0] === undefined) {
        throw new StepFailure("next page is empty");
      }
      if (records[0].id === first.records[0].id) {
        throw new StepFailure("next page starts with the same conversation");
      }
    });
  }

  async checkLookups() {
    await this.step("teammates.find_by", async () => {
      const email = this.teammateEmail;
      if (email === null || email === undefined || email.trim() === "") {
        if (this._teammatesListOk) {
          throw new Skip("no teammate email");
        }
        throw new StepFailure("no teammate email");
      }
      const teammateId = this._teammateIdRequired();
      const found = await this.client.teammates.findBy({ email });
      if (!isRecord(found) || found.id !== teammateId) {
        throw new StepFailure("find_by returned a different teammate");
      }
    });

    const campaign = await this.step(
      "campaigns.list for unsubscribe",
      async () => {
        const records = (await this.client.campaigns.list()).records;
        this._campaignForUnsubscribeOk = true;
        this._campaignForUnsubscribeEmpty = records.length === 0;
        return records.length > 0 ? records[0] : null;
      },
    );

    const campaignIdRequired = () => {
      if (campaign === null) {
        if (this._campaignForUnsubscribeOk && this._campaignForUnsubscribeEmpty) {
          throw new Skip("no campaign");
        }
        throw new StepFailure("no campaign");
      }
      if (!isRecord(campaign) || !("id" in campaign)) {
        throw new StepFailure("no campaign");
      }
      return campaign.id;
    };

    await this.step("campaigns.subscribe", () =>
      this.client.campaigns.subscribe(campaignIdRequired(), {
        email: this.email,
      }),
    );
    await this.step("campaigns.unsubscribe", () =>
      this.client.campaigns.unsubscribe(campaignIdRequired(), {
        email: this.email,
      }),
    );
  }

  async checkTags() {
    const tagName = this._name("tag");
    const tag = await this.step("tags.create", () =>
      this.client.tags.create({ name: tagName }),
    );
    this.smokeTagId = this._responseId(tag);
    this._track("tag", this.smokeTagId);
    const params = {
      name: tagName,
      contacts: [{ email: this.email }],
    };

    await this.step("tags.tag_contacts", async () => {
      this._need(this.contactId, "contact was not created");
      this._need(this.smokeTagId, "tag was not created");
      await this.client.tags.tagContacts(params);
    });

    await this.step("tags.untag_contacts", async () => {
      this._need(this.contactId, "contact was not created");
      this._need(this.smokeTagId, "tag was not created");
      await this.client.tags.untagContacts(params);
    });

    await this.step("tags.delete", () =>
      this.client.tags.delete(this._need(this.smokeTagId, "tag was not created")),
    );
  }

  async checkContactDelete() {
    const deleted = await this.step("contacts.delete", () =>
      this.client.contacts.delete(
        this._need(this.contactId, "contact was not created"),
      ),
    );
    if (deleted === null) {
      this._recordFailure("contacts.find after delete");
      return;
    }

    await this.expectError(
      "contacts.find after delete",
      NotFoundError,
      async () => {
        const contactId = this._need(this.contactId, "contact was not created");
        for (let attempt = 0; attempt < 10; attempt += 1) {
          await this.client.contacts.find(contactId);
          await this.sleep(2);
        }
        throw new StepFailure("expected NotFoundError to be raised");
      },
    );
  }

  async checkErrors() {
    await this.expectError(
      "bad access token",
      AuthenticationError,
      async () => {
        const badClient = this.createClient({
          accessToken: "bad",
          baseUrl: BASE_URL,
        });
        await badClient.teammates.list();
      },
    );

    await this.expectError(
      "unreachable base_url",
      GistConnectionError,
      async () => {
        const baseUrl = await closedLoopbackBaseUrl();
        const probe = this.createClient({
          accessToken: "x",
          baseUrl,
          openTimeout: 1,
        });
        await probe.teammates.list();
      },
    );
  }

  report() {
    const lines = [
      `counts: passed=${this.passed} failed=${this.failures} skipped=${this.skips.length}`,
    ];
    for (const name of this.failedSteps) {
      lines.push(`failed: ${safeText(name)}`);
    }
    for (const [label, value] of Object.entries(this.ids)) {
      lines.push(`id: ${label}=${safeId(value)}`);
    }
    for (const [stepName, reason] of this.skips) {
      lines.push(`skip: ${stepName}: ${safeText(reason)}`);
    }
    return lines.join("\n");
  }
}

export async function main(options = {}) {
  const env = options.env ?? process.env;
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const sleep = options.sleep ?? defaultSleep;
  const createClient =
    options.createClient ?? ((clientOptions) => new GistClient(clientOptions));
  const rawKey = env.GIST_API_KEY;
  const apiKey = typeof rawKey === "string" ? rawKey : "";
  if (apiKey.trim() === "") {
    stderr.write("usage: GIST_API_KEY=<api key> npm run smoke\n");
    return 2;
  }

  try {
    let client;
    try {
      client = createClient({ accessToken: apiKey, baseUrl: BASE_URL });
    } catch {
      stderr.write("abort: smoke failed\n");
      return 1;
    }

    let info;
    try {
      info = await client.tokenInfo();
    } catch {
      stderr.write("abort: token_info failed\n");
      return 1;
    }
    const workspaceId = isRecord(info) ? info.workspace_id : undefined;
    if (typeof workspaceId !== "string" || workspaceId !== WORKSPACE_ID) {
      stderr.write("abort: workspace identity mismatch\n");
      return 1;
    }

    const smoke = new Smoke(client, {
      sleep,
      createClient,
      runId: options.runId,
    });
    await smoke.run();
    stdout.write(`${smoke.report()}\n`);
    return smoke.failures > 0 ? 1 : 0;
  } catch {
    stderr.write("abort: smoke failed\n");
    return 1;
  }
}

function isMainModule() {
  if (typeof process.argv[1] !== "string") {
    return false;
  }
  try {
    return pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  try {
    process.exitCode = await main();
  } catch {
    process.stderr.write("abort: smoke failed\n");
    process.exitCode = 1;
  }
}
