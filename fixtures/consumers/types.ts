import {
  ApiError,
  BadRequestError,
  ConnectionError,
  GistClient,
  GistError,
  NotFoundError,
  Page,
  ServerError,
  UnprocessableEntityError,
  type Article,
  type ArticleCreateRequest,
  type ArticleRedirect,
  type ArticleRedirectCreateRequest,
  type ArticleRedirectDeleteResult,
  type ArticleRedirects,
  type Asset,
  type Board,
  type BoardListParams,
  type Boards,
  type CampaignActionResult,
  type CampaignSubscribeInput,
  type CampaignUnsubscribeInput,
  type Collection,
  type CollectionContentEntry,
  type CollectionContentItem,
  type CollectionContentsUpdateRequest,
  type CollectionContentsUpdateResult,
  type CommerceResources,
  type Company,
  type CompanyCreateInput,
  type CompanyNote,
  type Contact,
  type ContactBatchCreateResult,
  type ContactCompany,
  type ContactCompanyInput,
  type ContactCreateInput,
  type ContactLookup,
  type ContactNote,
  type ContentResources,
  type Conversation,
  type ConversationConvertToTicketInput,
  type ConversationFilterQuery,
  type CrmResources,
  type Deal,
  type DealCreateInput,
  type Ecommerce,
  type EcommerceOrder,
  type EcommerceOrderUpdateParams,
  type EcommerceStore,
  type EcommerceStoreCreateParams,
  type Event,
  type EventTrackInput,
  type GistClientOptions,
  type HelpCenter,
  type HelpCenterContentsListParams,
  type Idea,
  type IdeaChangeStatusInput,
  type IdeaCreateInput,
  type IdeaIssue,
  type IdeaIssueCreateInput,
  type IdeaIssueExternalProvider,
  type IdeaIssueGithubDestination,
  type IdeaIssueJiraDestination,
  type IdeaIssueProvider,
  type IdeaIssueProviderName,
  type IdeaIssueSearchInput,
  type IdeaIssueSearchResult,
  type IdeaIssueStatusEventInput,
  type IdeaIssueStatusEventResult,
  type IdeaIssueUnlinkInput,
  type IdeaIssueUpdateInput,
  type IdeaIssues,
  type IdeaIssuesResult,
  type IdeaListParams,
  type Ideas,
  type IdeasResources,
  type IdeaStatus,
  type IdeaStatusNotification,
  type IdeaStatusPreview,
  type IdeaStatusPreviewInput,
  type IdeaUpdateInput,
  type Insight,
  type InsightCreateInput,
  type InsightExtractInput,
  type InsightExtraction,
  type InsightExtractionCandidate,
  type InsightExtractionMessage,
  type InsightExtractionMessageRole,
  type InsightExtractionStatus,
  type InsightKind,
  type InsightListParams,
  type InsightOrigin,
  type Insights,
  type InsightsResources,
  type InsightUpdateInput,
  type NewsItem,
  type NewsShippingPreview,
  type NewsShippingPreviewChange,
  type NewsShippingPreviewInput,
  type NotesResource,
  type PeopleResources,
  type Post,
  type PostChangeStatusInput,
  type PostContent,
  type PostCreateInput,
  type PostListParams,
  type PostPreview,
  type PostPreviewInput,
  type PostPublishInput,
  type Posts,
  type PostsResources,
  type PostState,
  type PostStatus,
  type PostStatusPreview,
  type PostStatusPreviewInput,
  type PostUnpublishInput,
  type PostUpdateInput,
  type Roadmap,
  type RoadmapListParams,
  type RoadmapPost,
  type RoadmapResources,
  type RoadmapStatus,
  type SubscriptionTypeActionInput,
  type SubscriptionTypeContact,
  type SupportResources,
  type Tag,
  type Ticket,
  type TicketActorFrom,
  type TicketAddNoteInput,
  type TicketAssigneeType,
  type TicketAssignInput,
  type TicketChangeStatusInput,
  type TicketContactIdentifier,
  type TicketCreateInput,
  type TicketDeleteInput,
  type TicketFilterQuery,
  type TicketKind,
  type TicketLinkInput,
  type TicketMessage,
  type TicketMessageAuthor,
  type TicketMessageFrom,
  type TicketMessageInput,
  type TicketMessagesParams,
  type TicketOrder,
  type TicketShareInput,
  type TicketSort,
  type TicketState,
  type TicketStates,
  type TicketStatus,
  type TicketType,
  type TicketTypeField,
  type TicketTypes,
  type TicketTypesListParams,
  type Tickets,
  type TicketsListParams,
  type TicketsSearchParams,
  type TicketUnlinkInput,
  type TicketUpdateInput,
  type TicketWriteFields,
  type TokenInfoResult,
} from "@gistplatform/gist-api";

const options: GistClientOptions = {
  accessToken: "tok",
  baseUrl: "https://api.getgist.com",
  openTimeout: 5,
  readTimeout: 30,
  maxRetries: 2,
};
const client = new GistClient(options);
const people: PeopleResources = client;
const crm: CrmResources = client;
const content: ContentResources = client;
const ideasResources: IdeasResources = client;
const insightsResources: InsightsResources = client;
const roadmapResources: RoadmapResources = client;
const postsResources: PostsResources = client;
const support: SupportResources = client;
const commerce: CommerceResources = client;
const ecommerce: Ecommerce = client.ecommerce;
void people;
void crm;
void content;
void ideasResources;
void insightsResources;
void roadmapResources;
void postsResources;
void support;
void commerce;
void ecommerce;

// @ts-expect-error maxRetries must be a number
new GistClient({ accessToken: "tok", maxRetries: "2" });

async function typeChecks(): Promise<void> {
  const token: Promise<TokenInfoResult> = client.tokenInfo();
  void token;

  const contactsPage: Promise<Page<Contact>> = client.contacts.list({
    page: 1,
    per_page: 10,
    status: "active",
  });
  const contactPromise: Promise<Contact> = client.contacts.find(5);
  const foundByEmail: Promise<Contact> = client.contacts.findBy({
    email: "a@example.com",
  });
  const lookup: ContactLookup = { user_id: "42" };
  void contactsPage;
  void foundByEmail;
  void lookup;

  // Positive identifier alternatives for contacts, events and actions.
  const contactInput: ContactCreateInput = {
    email: "a@example.com",
    company_custom_field: "kept",
  };
  const createdByEmail: Promise<Contact> = client.contacts.create(contactInput);
  const createdById: Promise<Contact> = client.contacts.create({ id: 5 });
  const createdByUserId: Promise<Contact> = client.contacts.create({
    user_id: 42,
    name: "Ada",
  });
  const batch: Promise<ContactBatchCreateResult> = client.contacts.batchCreate([
    { email: "a@example.com", custom_properties: { plan: "pro" } },
    { id: 5 },
    { user_id: "u-1" },
  ]);
  void createdByEmail;
  void createdById;
  void createdByUserId;
  void batch;

  const companyIdInput: ContactCompanyInput = { id: 21 };
  const companyExternalInput: ContactCompanyInput = {
    external_id: "ext-1",
    extra_key: "kept",
  };
  const companyById: Promise<ContactCompany> = client.contacts.addCompany(
    5,
    companyIdInput,
  );
  const companyByExternal: Promise<ContactCompany> = client.contacts.addCompany(
    5,
    companyExternalInput,
  );
  void companyById;
  void companyByExternal;

  const trackEmail: EventTrackInput = {
    event_name: "signup",
    email: "a@example.com",
    properties: { source: "test" },
  };
  const trackedByEmail: Promise<Event> = client.events.track(trackEmail);
  const trackedById: Promise<Event> = client.events.track({
    event_name: "open",
    id: "evt-1",
    occurred_at: 1800000000,
  });
  const trackedByUserId: Promise<Event> = client.events.track({
    event_name: "click",
    user_id: 42,
  });
  void trackedByEmail;
  void trackedById;
  void trackedByUserId;

  const actionEmail: SubscriptionTypeActionInput = { email: "a@example.com" };
  const subscribedEmail: Promise<SubscriptionTypeContact> =
    client.subscriptionTypes.subscribe(5, actionEmail);
  const subscribedUser: Promise<SubscriptionTypeContact> =
    client.subscriptionTypes.subscribe(5, {
      user_id: 42,
      subscribed_status: false,
    });
  const subscribedContact: Promise<SubscriptionTypeContact> =
    client.subscriptionTypes.subscribe(5, { contact_id: 7 });
  const unsubscribedEmail: Promise<SubscriptionTypeContact> =
    client.subscriptionTypes.unsubscribe(5, { email: "a@example.com" });
  const unsubscribedUser: Promise<SubscriptionTypeContact> =
    client.subscriptionTypes.unsubscribe(5, { user_id: "42" });
  const unsubscribedContact: Promise<SubscriptionTypeContact> =
    client.subscriptionTypes.unsubscribe(5, { contact_id: 7 });
  void subscribedEmail;
  void subscribedUser;
  void subscribedContact;
  void unsubscribedEmail;
  void unsubscribedUser;
  void unsubscribedContact;

  const campaignSubscribe: CampaignSubscribeInput = {
    email: "a@x.com",
    id: 999,
    starting_email_index: 0,
  };
  const campaignUnsubscribe: CampaignUnsubscribeInput = {
    user_id: 42,
    unsubscribed: false,
  };
  const campaignSubEmail: Promise<CampaignActionResult> =
    client.campaigns.subscribe(39, campaignSubscribe);
  const campaignSubUser: Promise<CampaignActionResult> =
    client.campaigns.subscribe(39, { user_id: 42 });
  const campaignUnsubEmail: Promise<CampaignActionResult> =
    client.campaigns.unsubscribe(3, campaignUnsubscribe);
  const campaignUnsubUser: Promise<CampaignActionResult> =
    client.campaigns.unsubscribe(3, { user_id: "42" });
  void campaignSubEmail;
  void campaignSubUser;
  void campaignUnsubEmail;
  void campaignUnsubUser;

  // Typed results and request types from all four bindings.
  const company: Promise<Company> = client.companies.find(5);
  const companyInput: CompanyCreateInput = {
    external_id: "ext-1",
    name: "Acme",
  };
  const note: Promise<ContactNote> = client.contactNotes.find(5, 6);
  const companyNotes: NotesResource<CompanyNote> = client.companyNotes;
  const companyNote: Promise<CompanyNote> = client.companyNotes.find(5, 6);
  const deal: Promise<Deal> = client.deals.find(11);
  const dealInput: DealCreateInput = { external_id: "deal-1" };
  const article: Promise<Article> = client.articles.find("how-to");
  const articleInput: ArticleCreateRequest = {
    translations: {
      en: { title: "How to", html_text: "<p>x</p>", author_id: 1 },
    },
  };
  const collection: Promise<Collection> = client.collections.find(
    "getting-started",
  );
  const helpCenter: HelpCenter = client.helpCenter;
  const collectionContents: Promise<Page<CollectionContentItem>> =
    client.collections.contents(42, { language: "en", page: 1, per_page: 10 });
  const collectionContentsByString: Promise<Page<CollectionContentItem>> =
    client.collections.contents("42");
  const contentEntry: CollectionContentEntry = {
    type: "collection",
    id: 8,
  };
  const contentsOrder: CollectionContentsUpdateRequest = {
    order: ["article_7", "collection_8"],
  };
  const contentsMove: CollectionContentsUpdateRequest = {
    move: ["article_7", contentEntry],
    position: 1,
  };
  const collectionContentsUpdated: Promise<CollectionContentsUpdateResult> =
    client.collections.updateContents(42, contentsOrder);
  const collectionContentsMoved: Promise<CollectionContentsUpdateResult> =
    client.collections.updateContents("42", contentsMove);
  const homeParams: HelpCenterContentsListParams = {
    language: "en",
    page: 1,
    per_page: 20,
  };
  const homeContents: Promise<Page<CollectionContentItem>> =
    client.helpCenter.contents(homeParams);
  const homeContentsEmpty: Promise<Page<CollectionContentItem>> =
    client.helpCenter.contents();
  const homeContentsUpdated: Promise<CollectionContentsUpdateResult> =
    client.helpCenter.updateContents({
      order: ["collection_42", "collection_57"],
    });
  const homeContentsRemoved: Promise<CollectionContentsUpdateResult> =
    client.helpCenter.updateContents({ remove: ["collection_57"] });
  const articleRedirects: ArticleRedirects = client.articleRedirects;
  const articleRedirectsPage: Promise<Page<ArticleRedirect>> =
    client.articleRedirects.list({
      locale: "en",
      q: "100% old",
      page: 1,
      per_page: 10,
    });
  const articleRedirect: Promise<ArticleRedirect> =
    client.articleRedirects.find(8);
  const unavailableArticleRedirect: ArticleRedirect = {
    id: 12,
    source_id: 42,
    from_url: "https://help.example.org/en/article/42-old",
    locale: "en",
    target_type: "article",
    target_id: 71,
    anchor: null,
    target_title: null,
    to_url: null,
    status: "target_unavailable",
    created_at: "2026-12-27T09:00:00Z",
    updated_at: "2026-12-27T09:00:00Z",
  };
  const articleRedirectTargetTitle: string | null =
    unavailableArticleRedirect.target_title;
  const articleRedirectToUrl: string | null =
    unavailableArticleRedirect.to_url;
  const articleRedirectInput: ArticleRedirectCreateRequest = {
    from_url: "/article/42-old",
    locale: "en",
    target_type: "article",
    target_id: 71,
    anchor: "#tags",
  };
  const createdArticleRedirect: Promise<ArticleRedirect> =
    client.articleRedirects.create(articleRedirectInput);
  const updatedArticleRedirect: Promise<ArticleRedirect> =
    client.articleRedirects.update(8, {
      target_type: "collection",
      target_id: 99,
    });
  const deletedArticleRedirect: Promise<ArticleRedirectDeleteResult> =
    client.articleRedirects.delete(8);
  const asset: Promise<Asset> = client.assets.upload("/tmp/a.png", {
    filename: "a.png",
    contentType: "image/png",
  });
  const ticketTypes: TicketTypes = client.ticketTypes;
  const ticketStates: TicketStates = client.ticketStates;
  const tickets: Tickets = client.tickets;
  const ticketTypesListParams: TicketTypesListParams = { archived: true };
  const ticketTypesPage: Promise<Page<TicketType>> =
    client.ticketTypes.list(ticketTypesListParams);
  const ticketTypesDefaultPage: Promise<Page<TicketType>> =
    client.ticketTypes.list();
  const ticketType: Promise<TicketType> = client.ticketTypes.find(7);
  const archivedTicketType: Promise<TicketType> =
    client.ticketTypes.find("7", { archived: true });
  const ticketStatesPage: Promise<Page<TicketState>> =
    client.ticketStates.list();
  const ticketKind: TicketKind = "internal";
  const ticketSort: TicketSort = "updated_at";
  const ticketOrder: TicketOrder = "desc";
  const ticketsListParams: TicketsListParams = {
    kind: ticketKind,
    page: 2,
    per_page: 50,
    sort: ticketSort,
    order: ticketOrder,
    starting_after: "cursor.bound",
  };
  const ticketsPage: Promise<Page<Ticket>> =
    client.tickets.list(ticketsListParams);
  const ticketsEmptyPage: Promise<Page<Ticket>> =
    client.tickets.list({ kind: "customer" });
  const ticket: Promise<Ticket> = client.tickets.find(7);
  const ticketByString: Promise<Ticket> = client.tickets.find("7");
  const ticketFilter: TicketFilterQuery = [
    {
      criteria: [
        { key: "kind", operator: "=", value: "internal" },
        { key: "ticket_state_id", operator: "IN", value: [3, 5] },
      ],
    },
  ];
  const ticketsSearchParams: TicketsSearchParams = {
    page: 2,
    per_page: 10,
    sort: ticketSort,
    order: ticketOrder,
    starting_after: "cursor.bound",
    created_since: 1735000000,
    updated_since: 1735000100,
  };
  const ticketSearchPage: Promise<Page<Ticket>> =
    client.tickets.search(ticketFilter, ticketsSearchParams);
  const ticketSearchDefaultPage: Promise<Page<Ticket>> =
    client.tickets.search();
  const ticketContact: TicketContactIdentifier = { email: "ada@example.com" };
  // @ts-expect-error a contact must have exactly one identifier
  const ambiguousContact: TicketContactIdentifier = { id: 42, email: "a@example.com" };
  // @ts-expect-error ticket contact user_id is a string
  const numericUser: TicketContactIdentifier = { user_id: 42 };
  // @ts-expect-error a bot may act on a ticket but cannot send its first message
  const botSender: TicketMessageFrom = { type: "bot" };
  void ambiguousContact;
  void numericUser;
  void botSender;
  const ticketMessageFrom: TicketMessageFrom = { type: "contact" };
  const ticketMessage: TicketMessageInput = {
    body: "I was charged twice",
    from: ticketMessageFrom,
  };
  const ticketActor: TicketActorFrom = { type: "teammate", teammate_id: 5 };
  const ticketWriteFields: TicketWriteFields = {
    ticket_state_id: 3,
    fields: { "14": "Size", "15": true },
    skip_notifications: false,
    from: ticketActor,
  };
  const ticketCreateInput: TicketCreateInput = {
    ...ticketWriteFields,
    ticket_type_id: 9,
    title: "Refund",
    contact: ticketContact,
    message: ticketMessage,
    teammate_id: 5,
  };
  const createdTicket: Promise<Ticket> = client.tickets.create(ticketCreateInput);
  const internalTicket: Promise<Ticket> = client.tickets.create({
    ticket_type_id: 10,
    title: "Stock",
    contact: { id: 42 },
    conversation_id: 77,
    team_assigned_id: null,
    teammate_assigned_id: 5,
    from: { type: "bot" },
  });
  const conversionInput: ConversationConvertToTicketInput = {
    ticket_type_id: 9,
    title: "Charged twice",
    skip_notifications: false,
    teammate_id: 5,
  };
  const convertedTicket: Promise<Ticket> =
    client.conversations.convertToTicket(42, conversionInput);
  const ticketUpdateInput: TicketUpdateInput = {
    ...ticketWriteFields,
    title: "Recount",
    description: null,
    company_id: 12,
    fields: { "14": "Billing", "15": null, "16": 3, "17": false },
    from: { type: "teammate", teammate_id: 5 },
  };
  const updatedTicket: Promise<Ticket> =
    client.tickets.update(7, ticketUpdateInput);
  const ticketMessagesParams: TicketMessagesParams = {
    page: 2,
    per_page: 50,
    sort: ticketSort,
    order: ticketOrder,
    starting_after: "cursor.bound",
  };
  const ticketNotesPage: Promise<Page<TicketMessage>> =
    client.tickets.messages(7, ticketMessagesParams);
  const ticketNoteInput: TicketAddNoteInput = {
    body: "Stock checked",
    message_type: "note",
    teammate_id: 5,
  };
  const ticketNoteAuthor: TicketMessageAuthor = {
    type: "teammate",
    id: 5,
    email: "ada@example.com",
  };
  const addedNote: Promise<TicketMessage> =
    client.tickets.addNote(7, ticketNoteInput);
  const ticketAssigneeType: TicketAssigneeType = "team";
  const ticketAssignInput: TicketAssignInput = {
    assignee_id: 9,
    assignee_type: ticketAssigneeType,
  };
  const assignedTicket: Promise<Ticket> =
    client.tickets.assign(7, ticketAssignInput);
  const clearedTicket: Promise<Ticket> =
    client.tickets.assign(7, { assignee_id: null });
  const ticketStatus: TicketStatus = "snoozed";
  const ticketChangeStatusInput: TicketChangeStatusInput = {
    state: ticketStatus,
    snooze_until: 1800000000,
    from: { type: "teammate", teammate_id: 5 },
  };
  const statusTicket: Promise<Ticket> =
    client.tickets.changeStatus(7, ticketChangeStatusInput);
  const ticketLinkInput: TicketLinkInput = {
    conversation_id: 42,
    from: { type: "bot" },
  };
  const linkedTicket: Promise<Ticket> =
    client.tickets.link(7, ticketLinkInput);
  const ticketUnlinkInput: TicketUnlinkInput = {
    conversation_id: 42,
    teammate_id: 5,
  };
  const unlinkedTicket: Promise<Ticket> =
    client.tickets.unlink(8, ticketUnlinkInput);
  const ticketShareInput: TicketShareInput = {
    email: "ada@example.com",
  };
  const sharedTicket: Promise<Ticket> =
    client.tickets.share(9, ticketShareInput);
  const sharedTicketWithoutActor: Promise<Ticket> =
    client.tickets.share(10);
  const ticketDeleteInput: TicketDeleteInput = {
    from: { type: "bot" },
  };
  const deletedTicket: Promise<Ticket> =
    client.tickets.delete(11, ticketDeleteInput);
  const deletedTicketWithoutActor: Promise<Ticket> =
    client.tickets.delete(12);
  const ideas: Ideas = client.ideas;
  const ideaListParams: IdeaListParams = {
    q: "export report",
    status: "open",
    page: 1,
    per_page: 20,
  };
  const ideasPage: Promise<Page<Idea>> = client.ideas.list(ideaListParams);
  const ideasDefaultPage: Promise<Page<Idea>> = client.ideas.list();
  const idea: Promise<Idea> = client.ideas.find(42);
  const ideaByString: Promise<Idea> = client.ideas.find("42");
  const ideaCreateInput: IdeaCreateInput = {
    title: "Export reports as CSV",
    description: "Download the filtered report.",
  };
  const createdIdea: Promise<Idea> = client.ideas.create(ideaCreateInput);
  const ideaUpdateInput: IdeaUpdateInput = {
    title: "Export filtered reports as CSV",
  };
  const updatedIdea: Promise<Idea> =
    client.ideas.update(42, ideaUpdateInput);
  const clearedIdea: Promise<Idea> =
    client.ideas.update(42, { description: null });
  const ideaStatus: IdeaStatus = "in_progress";
  const ideaPreviewInput: IdeaStatusPreviewInput = {
    status: ideaStatus,
    update_both: false,
  };
  const previewedIdea: Promise<IdeaStatusPreview> =
    client.ideas.statusPreview(42, ideaPreviewInput);
  const ideaChangeInput: IdeaChangeStatusInput = {
    status: ideaStatus,
    update_both: false,
    review: "review-token-42",
  };
  const changedIdea: Promise<Idea> =
    client.ideas.changeStatus(42, ideaChangeInput);
  const ideaNotification: IdeaStatusNotification = "none";
  const ideaResponse: Idea = {
    id: 42,
    title: "Export reports as CSV",
    description: null,
    status: "open",
    created_at: "2026-12-01T09:00:00.000Z",
    updated_at: "2026-12-01T09:00:00.000Z",
  };
  const ideaDescription: string | null = ideaResponse.description;
  const ideaStatusValue: IdeaStatus = ideaResponse.status;
  const ideaPreviewResponse: IdeaStatusPreview = {
    topic_id: 42,
    idea: "open",
    next_idea: "in_progress",
    post: "planned",
    next_post: "planned",
    state: "published",
    live_title: "Export reports as CSV",
    can_update_both: true,
    notification: ideaNotification,
    review: "review-token-42",
    stops_release: false,
    shared_release: false,
  };
  const unlinkedPreview: IdeaStatusPreview = {
    ...ideaPreviewResponse,
    post: null,
    next_post: null,
    state: null,
    live_title: null,
    can_update_both: false,
    notification: "none",
  };
  void unlinkedPreview;
  const ideaIssues: IdeaIssues = client.ideaIssues;
  const ideaIssuesResult: IdeaIssuesResult = {
    issues: [
      {
        id: 7,
        provider: "linear",
        identifier: "ENG-7",
        title: "Export reports",
        url: "https://linear.app/acme/issue/ENG-7",
        state: "In Progress",
        state_type: "started",
        sync: false,
        updated_at: "2026-12-01T09:00:00.000Z",
      },
      {
        id: 21,
        provider: "jira",
        disconnected: true,
        sync: false,
        state: "Disconnected",
        identifier: "ENG-21",
        title: "Disconnected issue",
      },
    ],
    providers: [
      {
        provider: "app-27",
        name: "Acme Issues",
        revision: "r1",
        states: ["open", "started"],
        enabled: true,
        mapping: {},
      },
    ],
    github_destination: {
      repository: "acme/widgets",
      repository_id: "33",
      visibility: "private",
    },
    jira_destination: {
      site_id: "site-1",
      project_id: "100",
      project_name: "ENG",
      issue_type_id: "10001",
      issue_type_name: "Task",
      create_enabled: true,
      required_fields: [],
      revision: "jira-r1",
    },
    extra: "kept",
  };
  const ideaIssue: IdeaIssue = ideaIssuesResult.issues[0];
  const ideaIssueProvider: IdeaIssueProvider =
    ideaIssuesResult.providers![0];
  const ideaIssueGithubDestination: IdeaIssueGithubDestination =
    ideaIssuesResult.github_destination!;
  const ideaIssueJiraDestination: IdeaIssueJiraDestination =
    ideaIssuesResult.jira_destination!;
  const ideaIssueExternalProvider: IdeaIssueExternalProvider = "app-27";
  const ideaIssueProviderName: IdeaIssueProviderName = "linear";
  const ideaIssueUrl: string | undefined = ideaIssue.url;
  const ideaIssueSync: boolean = ideaIssue.sync;
  const ideaIssuesList: Promise<IdeaIssuesResult> =
    client.ideaIssues.list(42);
  const ideaIssuesListByString: Promise<IdeaIssuesResult> =
    client.ideaIssues.list("42");
  const ideaIssueSearchInput: IdeaIssueSearchInput = {
    provider: "app-27",
    query: "Export reports",
  };
  const unavailableJira: IdeaIssuesResult = { issues: [], jira_destination: null };
  void unavailableJira;
  const ideaIssueSearch: Promise<IdeaIssueSearchResult> =
    client.ideaIssues.search(42, ideaIssueSearchInput);
  const ideaIssueCreateInput: IdeaIssueCreateInput = {
    title: "Export reports",
    request_id: "create-1",
    confirm: true,
    destination: "linear-destination-v1",
    projects_developer_app_id: 9,
  };
  const createdIdeaIssue: Promise<IdeaIssuesResult> =
    client.ideaIssues.create(42, ideaIssueCreateInput);
  const githubIssueCreate: IdeaIssueCreateInput = {
    provider: "github",
    title: "Export reports",
    request_id: "gh-1",
    confirm: true,
    repository: "acme/widgets",
    repository_id: "33",
    visibility: "private",
  };
  const jiraIssueCreate: IdeaIssueCreateInput = {
    provider: "jira",
    title: "Export reports",
    request_id: "jira-1",
    confirm: true,
    jira_revision: "jira-r1",
    fields: { priority: "3", customfield_1: 2.5 },
  };
  const externalIssueCreate: IdeaIssueCreateInput = {
    provider: "app-27",
    provider_revision: "r1",
    title: "Export reports",
    request_id: "app-1",
    confirm: true,
  };
  const ideaIssueUpdateInput: IdeaIssueUpdateInput = {
    sync: false,
    confirm: true,
  };
  const updatedIdeaIssue: Promise<IdeaIssuesResult> =
    client.ideaIssues.update(42, 7, ideaIssueUpdateInput);
  const refreshedIdeaIssue: Promise<IdeaIssuesResult> =
    client.ideaIssues.refresh(42, 7);
  const refreshedIdeaIssueByString: Promise<IdeaIssuesResult> =
    client.ideaIssues.refresh("42", "7");
  const ideaIssueStatusEventInput: IdeaIssueStatusEventInput = {
    delivery_id: "123e4567-e89b-12d3-a456-426614174000",
    timestamp: 1800000000,
    external_id: "ext-7",
    state_type: "completed",
  };
  const ideaIssueStatusEvent: Promise<IdeaIssueStatusEventResult> =
    client.ideaIssues.statusEvent(42, 7, ideaIssueStatusEventInput);
  void ideaIssueStatusEvent.then((result) => {
    const accepted: boolean = result.accepted;
    const detail: unknown = result.detail;
    void accepted;
    void detail;
  });
  const ideaIssueUnlinkInput: IdeaIssueUnlinkInput = { confirm: true };
  const unlinkedIdeaIssue: Promise<IdeaIssuesResult> =
    client.ideaIssues.unlink(42, 7, ideaIssueUnlinkInput);
  const insights: Insights = client.insights;
  const insightOriginValue: InsightOrigin = "external";
  const insightKindValue: InsightKind = "asked";
  const insightListParams: InsightListParams = {
    q: "Export report",
    origin: insightOriginValue,
    source_name: "Support call",
    kind: insightKindValue,
    idea_id: 7,
    from: "2026-01-01",
    to: "2026-02-01",
    page: 2,
    per_page: 20,
  };
  const insightsPage: Promise<Page<Insight>> =
    client.insights.list(insightListParams);
  const insightsDefaultPage: Promise<Page<Insight>> = client.insights.list();
  const foundInsight: Promise<Insight> = client.insights.find(42);
  const foundInsightByString: Promise<Insight> = client.insights.find("42");
  const externalCapture: InsightCreateInput = {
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
  };
  const createdExternalInsight: Promise<Insight> =
    client.insights.create(externalCapture);
  const conversationCapture: InsightCreateInput = {
    origin: "gist",
    kind: "asked",
    quote: "Export",
    conversation_id: 42,
    message_id: 7,
    quote_start: 0,
    quote_length: 6,
    idea_id: 7,
    request_id: "gist-1",
  };
  const createdGistInsight: Promise<Insight> =
    client.insights.create(conversationCapture);
  const insightUpdateInput: InsightUpdateInput = {
    kind: "struggled",
    quote: "Export all rows",
    said_at: "2026-12-02T10:00:00Z",
    source_name: "Support call",
    source_url: "https://example.org/cases/13",
    external_id: "case-13",
    contact_id: 9,
    idea_id: 8,
  };
  const updatedInsight: Promise<Insight> =
    client.insights.update(42, insightUpdateInput);
  const clearedInsight: Promise<Insight> =
    client.insights.update("42", { idea_id: null, source_url: null });
  const insightExtractionMessageRole: InsightExtractionMessageRole = "customer";
  const insightExtractionMessages: InsightExtractionMessage[] = [
    { from: "teammate", text: "We export every Friday." },
    {
      from: insightExtractionMessageRole,
      text: "Need a calendar for me@example.org",
    },
    { from: "assistant", text: "I can share a sample." },
  ];
  const insightExtractInput: InsightExtractInput = {
    request_id: "interview-42",
    confirm: true,
    messages: insightExtractionMessages,
  };
  const extractionRequest: Promise<InsightExtraction> =
    client.insights.extract(insightExtractInput);
  const extractionByString: Promise<InsightExtraction> =
    client.insights.extraction("interview-42");
  const extractionByNumber: Promise<InsightExtraction> =
    client.insights.extraction(42);
  const insightExtractionStatus: InsightExtractionStatus = "completed";
  const insightExtractionCandidate: InsightExtractionCandidate = {
    quote: "Need a calendar",
    from: "customer",
    message: 0,
    kind: "asked",
  };
  const insightExtraction: InsightExtraction = {
    status: insightExtractionStatus,
    candidates: [insightExtractionCandidate],
    error: "outcome_unknown",
    custom_server_field: "kept",
  };
  const queuedInsightExtraction: InsightExtraction = { status: "queued" };
  const failedInsightExtraction: InsightExtraction = {
    status: "failed",
    error: "outcome_unknown",
  };
  const extractionStatus: InsightExtractionStatus = insightExtraction.status;
  const extractionCandidates: InsightExtractionCandidate[] | undefined =
    insightExtraction.candidates;
  const extractionError: string | undefined = insightExtraction.error;
  const extractionExtension: unknown = insightExtraction.custom_server_field;
  // @ts-expect-error candidates may be absent and must be narrowed
  const requiredExtractionCandidates: InsightExtractionCandidate[] =
    insightExtraction.candidates;
  const insightResponse: Insight = {
    id: 42,
    origin: "external",
    quote: "Export all results",
    kind: "asked",
    said_at: "2026-12-01T09:00:00.000Z",
    source_name: "Requests",
    source_url: "https://example.org/cases/12",
    external_id: "case-12",
    conversation_id: null,
    message_id: null,
    quote_start: null,
    quote_length: null,
    idea_id: 7,
    contact_id: 9,
    found_by_ai: false,
  };
  const insightResponseWithNulls: Insight = {
    ...insightResponse,
    origin: "gist",
    source_name: null,
    source_url: null,
    external_id: null,
    conversation_id: 42,
    message_id: 7,
    quote_start: 0,
    quote_length: 6,
    idea_id: null,
    contact_id: null,
    found_by_ai: true,
  };
  const insightId: number = insightResponse.id;
  const insightResponseOrigin: InsightOrigin = insightResponse.origin;
  const insightResponseKind: InsightKind = insightResponse.kind;
  const insightQuote: string = insightResponse.quote;
  const insightSaidAt: string = insightResponse.said_at;
  const insightSourceName: string | null = insightResponse.source_name;
  const insightSourceUrl: string | null = insightResponse.source_url;
  const insightExternalId: string | null = insightResponse.external_id;
  const insightConversationId: number | null = insightResponse.conversation_id;
  const insightMessageId: number | null = insightResponse.message_id;
  const insightQuoteStart: number | null = insightResponse.quote_start;
  const insightQuoteLength: number | null = insightResponse.quote_length;
  const insightIdeaId: number | null = insightResponse.idea_id;
  const insightContactId: number | null = insightResponse.contact_id;
  const insightFoundByAi: boolean = insightResponse.found_by_ai;
  const insightExtension: unknown = insightResponse.custom_server_field;
  // @ts-expect-error source_url may be null and must be narrowed
  const requiredInsightSourceUrl: string = insightResponse.source_url;
  // @ts-expect-error idea_id may be null and must be narrowed
  const requiredInsightIdeaId: number = insightResponse.idea_id;
  // @ts-expect-error quote_start may be null and must be narrowed
  const requiredInsightQuoteStart: number = insightResponse.quote_start;
  // @ts-expect-error contact_id may be null and must be narrowed
  const requiredInsightContactId: number = insightResponse.contact_id;
  const boards: Boards = client.boards;
  const boardListParams: BoardListParams = { page: 2, per_page: 20 };
  const boardsPage: Promise<Page<Board>> = client.boards.list(boardListParams);
  const boardsDefaultPage: Promise<Page<Board>> = client.boards.list();
  const foundBoard: Promise<Board> = client.boards.find(3);
  const foundBoardByString: Promise<Board> = client.boards.find("3");
  const boardResponse: Board = {
    id: 3,
    name: "Feature requests",
    extra: "kept",
  };
  const boardId: number = boardResponse.id;
  const boardName: string = boardResponse.name;
  const boardExtension: unknown = boardResponse.extra;
  const roadmap: Roadmap = client.roadmap;
  const roadmapStatus: RoadmapStatus = "planned";
  const roadmapListParams: RoadmapListParams = {
    board_id: 3,
    status: roadmapStatus,
    page: 2,
    per_page: 20,
  };
  const roadmapPage: Promise<Page<RoadmapPost>> =
    client.roadmap.list(roadmapListParams);
  const roadmapDefaultPage: Promise<Page<RoadmapPost>> = client.roadmap.list();
  const foundRoadmapPost: Promise<RoadmapPost> = client.roadmap.find(7);
  const foundRoadmapPostByString: Promise<RoadmapPost> =
    client.roadmap.find("7");
  const roadmapPost: RoadmapPost = {
    id: 7,
    title: "Export filtered reports",
    body_html: "<p>Download the selected rows.</p>",
    board_id: 3,
    status: roadmapStatus,
    votes: 12,
    published_at: "2026-12-20T10:00:00.000Z",
    custom_server_field: "kept",
  };
  const roadmapPostId: number = roadmapPost.id;
  const roadmapTitle: string = roadmapPost.title;
  const roadmapBodyHtml: string | null = roadmapPost.body_html;
  const roadmapBoardId: number | null = roadmapPost.board_id;
  // @ts-expect-error body_html may be null and must be narrowed
  const requiredRoadmapBodyHtml: string = roadmapPost.body_html;
  // @ts-expect-error board_id may be null and must be narrowed
  const requiredRoadmapBoardId: number = roadmapPost.board_id;
  const nullableRoadmapPost: RoadmapPost = {
    ...roadmapPost,
    body_html: null,
    board_id: null,
  };
  const roadmapPostStatus: RoadmapStatus = roadmapPost.status;
  const roadmapVotes: number = roadmapPost.votes;
  const roadmapPublishedAt: string = roadmapPost.published_at;
  const roadmapPostExtension: unknown = roadmapPost.custom_server_field;
  const posts: Posts = client.posts;
  const postState: PostState = "draft";
  const postStatus: PostStatus = "planned";
  const postListParams: PostListParams = {
    state: postState,
    idea_id: 42,
    page: 2,
    per_page: 20,
  };
  const postsPage: Promise<Page<Post>> = client.posts.list(postListParams);
  const postsDefaultPage: Promise<Page<Post>> = client.posts.list();
  const foundPost: Promise<Post> = client.posts.find(7);
  const foundPostByString: Promise<Post> = client.posts.find("7");
  const postContent: PostContent = {
    title: null,
    body_html: null,
    board_id: null,
    assignee_id: null,
    custom_draft_field: "kept",
  };
  const postResponse: Post = {
    id: 7,
    idea_id: 42,
    state: postState,
    version: 2,
    status: postStatus,
    draft: postContent,
    live: null,
    votes: 12,
    custom_server_field: "kept",
  };
  const postId: number = postResponse.id;
  const postIdeaId: number = postResponse.idea_id;
  const postStateValue: PostState = postResponse.state;
  const postVersion: number = postResponse.version;
  const postStatusValue: PostStatus = postResponse.status;
  const postDraft: PostContent = postResponse.draft;
  const postLive: PostContent | null = postResponse.live;
  const postVotes: number = postResponse.votes;
  const postExtension: unknown = postResponse.custom_server_field;
  const postCreateInput: PostCreateInput = { idea_id: 42 };
  const createdPost: Promise<Post> = client.posts.create(postCreateInput);
  const postUpdateInput: PostUpdateInput = {
    title: "Export filtered reports",
    body_html: "<p>Download the selected rows.</p>",
    board_id: null,
    assignee_id: null,
    version: 2,
  };
  const updatedPost: Promise<Post> = client.posts.update(7, postUpdateInput);
  const updatedPostByString: Promise<Post> = client.posts.update(
    "7",
    postUpdateInput,
  );
  const postPreviewInput: PostPreviewInput = {
    version: 2,
    status: "planned",
  };
  const postPreview: Promise<PostPreview> = client.posts.preview(
    7,
    postPreviewInput,
  );
  const postPublishInput: PostPublishInput = {
    version: 2,
    status: "planned",
    review: "post-review-token-7",
  };
  const publishedPost: Promise<Post> = client.posts.publish(7, postPublishInput);
  const postUnpublishInput: PostUnpublishInput = { version: 4 };
  const unpublishedPost: Promise<Post> = client.posts.unpublish(
    8,
    postUnpublishInput,
  );
  const postStatusPreviewInput: PostStatusPreviewInput = {
    version: 4,
    status: "planned",
    update_both: false,
  };
  const postStatusPreview: Promise<PostStatusPreview> =
    client.posts.statusPreview(8, postStatusPreviewInput);
  const postChangeStatusInput: PostChangeStatusInput = {
    version: 4,
    status: "planned",
    update_both: false,
    review: "status-review-token-8",
  };
  const changedPost: Promise<Post> = client.posts.changeStatus(
    8,
    postChangeStatusInput,
  );
  const postPreviewResult: PostPreview = await postPreview;
  const postPreviewReview: string = postPreviewResult.review;
  const postStatusPreviewResult: PostStatusPreview = await postStatusPreview;
  const postStatusPreviewReview: string = postStatusPreviewResult.review;
  const newsItem: Promise<NewsItem> = client.newsItems.find(1, 2);
  const shippingPreviewInput: NewsShippingPreviewInput = {
    idea_ids: [42, 57],
    ship_posts_on_publish: false,
  };
  const shippingPreview: Promise<NewsShippingPreview> =
    client.newsItems.shippingPreview(3, shippingPreviewInput);
  const shippingPreviewByString: Promise<NewsShippingPreview> =
    client.newsItems.shippingPreview("3", { idea_ids: [57, 42] });
  const shippingPreviewResponse: NewsShippingPreview = {
    review: "shipping-review-token-3",
    changes: [
      {
        topic_id: 42,
        idea: "open",
        next_idea: "shipped",
        post: "planned",
        next_post: "planned",
        state: "published",
        live_title: "Export reports",
        can_update_both: true,
        notification: "followers",
        stops_release: false,
        shared_release: false,
        server_note: "kept",
      },
    ],
    server_extra: "kept",
  };
  const shippingPreviewChange: NewsShippingPreviewChange =
    shippingPreviewResponse.changes[0];
  const shippingPreviewReview: string = shippingPreviewResponse.review;
  const shippingPreviewExtension: unknown =
    shippingPreviewResponse.server_extra;
  const store: Promise<EcommerceStore> = client.ecommerce.stores.find("store-1");
  const storeInput: EcommerceStoreCreateParams = {
    domain: "https://shop.example.com",
    currency_code: "USD",
  };
  const filter: ConversationFilterQuery = [
    { criteria: [{ key: "state", operator: "=", value: "open" }] },
  ];
  const conversationsPage: Promise<Page<Conversation>> =
    client.conversations.search(filter, { per_page: 10 });
  void company;
  void companyInput;
  void note;
  void companyNotes;
  void companyNote;
  void deal;
  void dealInput;
  void article;
  void articleInput;
  void collection;
  void helpCenter;
  void collectionContents;
  void collectionContentsByString;
  void contentEntry;
  void contentsOrder;
  void contentsMove;
  void collectionContentsUpdated;
  void collectionContentsMoved;
  void homeParams;
  void homeContents;
  void homeContentsEmpty;
  void homeContentsUpdated;
  void homeContentsRemoved;
  void articleRedirects;
  void articleRedirectsPage;
  void articleRedirect;
  void unavailableArticleRedirect;
  void articleRedirectTargetTitle;
  void articleRedirectToUrl;
  void articleRedirectInput;
  void createdArticleRedirect;
  void updatedArticleRedirect;
  void deletedArticleRedirect;
  void asset;
  void ticketTypes;
  void ticketStates;
  void tickets;
  void ticketTypesListParams;
  void ticketTypesPage;
  void ticketTypesDefaultPage;
  void ticketType;
  void archivedTicketType;
  void ticketStatesPage;
  void ticketKind;
  void ticketSort;
  void ticketOrder;
  void ticketsListParams;
  void ticketsPage;
  void ticketsEmptyPage;
  void ticket;
  void ticketByString;
  void ticketFilter;
  void ticketsSearchParams;
  void ticketSearchPage;
  void ticketSearchDefaultPage;
  void ticketContact;
  void ticketMessageFrom;
  void ticketMessage;
  void ticketActor;
  void ticketWriteFields;
  void ticketCreateInput;
  void createdTicket;
  void internalTicket;
  void conversionInput;
  void convertedTicket;
  void ticketUpdateInput;
  void updatedTicket;
  void ticketMessagesParams;
  void ticketNotesPage;
  void ticketNoteInput;
  void ticketNoteAuthor;
  void addedNote;
  void ticketAssigneeType;
  void ticketAssignInput;
  void assignedTicket;
  void clearedTicket;
  void ticketStatus;
  void ticketChangeStatusInput;
  void statusTicket;
  void ticketLinkInput;
  void linkedTicket;
  void ticketUnlinkInput;
  void unlinkedTicket;
  void ticketShareInput;
  void sharedTicket;
  void sharedTicketWithoutActor;
  void ticketDeleteInput;
  void deletedTicket;
  void deletedTicketWithoutActor;
  void ideas;
  void ideaListParams;
  void ideasPage;
  void ideasDefaultPage;
  void idea;
  void ideaByString;
  void ideaCreateInput;
  void createdIdea;
  void ideaUpdateInput;
  void updatedIdea;
  void clearedIdea;
  void ideaStatus;
  void ideaPreviewInput;
  void previewedIdea;
  void ideaChangeInput;
  void changedIdea;
  void ideaNotification;
  void ideaResponse;
  void ideaDescription;
  void ideaStatusValue;
  void ideaPreviewResponse;
  void ideaIssues;
  void ideaIssuesResult;
  void ideaIssue;
  void ideaIssueProvider;
  void ideaIssueGithubDestination;
  void ideaIssueJiraDestination;
  void ideaIssueExternalProvider;
  void ideaIssueProviderName;
  void ideaIssueUrl;
  void ideaIssueSync;
  void ideaIssuesList;
  void ideaIssuesListByString;
  void ideaIssueSearchInput;
  void ideaIssueSearch.then(({ issues }) => {
    const externalId: string = issues[0].external_id;
    // @ts-expect-error A provider match is not a Gist link.
    const linkId: number = issues[0].id;
    void externalId;
    void linkId;
  });
  void ideaIssueCreateInput;
  void createdIdeaIssue;
  void githubIssueCreate;
  void jiraIssueCreate;
  void externalIssueCreate;
  void ideaIssueUpdateInput;
  void updatedIdeaIssue;
  void refreshedIdeaIssue;
  void refreshedIdeaIssueByString;
  void ideaIssueStatusEventInput;
  void ideaIssueStatusEvent;
  void ideaIssueUnlinkInput;
  void unlinkedIdeaIssue;
  void insights;
  void insightOriginValue;
  void insightKindValue;
  void insightListParams;
  void insightsPage;
  void insightsDefaultPage;
  void foundInsight;
  void foundInsightByString;
  void externalCapture;
  void createdExternalInsight;
  void conversationCapture;
  void createdGistInsight;
  void insightUpdateInput;
  void updatedInsight;
  void clearedInsight;
  void insightExtractionMessageRole;
  void insightExtractionMessages;
  void insightExtractInput;
  void extractionRequest;
  void extractionByString;
  void extractionByNumber;
  void insightExtractionStatus;
  void insightExtractionCandidate;
  void insightExtraction;
  void queuedInsightExtraction;
  void failedInsightExtraction;
  void extractionStatus;
  void extractionCandidates;
  void extractionError;
  void extractionExtension;
  void requiredExtractionCandidates;
  void insightResponse;
  void insightResponseWithNulls;
  void insightId;
  void insightResponseOrigin;
  void insightResponseKind;
  void insightQuote;
  void insightSaidAt;
  void insightSourceName;
  void insightSourceUrl;
  void insightExternalId;
  void insightConversationId;
  void insightMessageId;
  void insightQuoteStart;
  void insightQuoteLength;
  void insightIdeaId;
  void insightContactId;
  void insightFoundByAi;
  void insightExtension;
  void requiredInsightSourceUrl;
  void requiredInsightIdeaId;
  void requiredInsightQuoteStart;
  void requiredInsightContactId;
  void boards;
  void boardListParams;
  void boardsPage;
  void boardsDefaultPage;
  void foundBoard;
  void foundBoardByString;
  void boardResponse;
  void boardId;
  void boardName;
  void boardExtension;
  void roadmap;
  void roadmapStatus;
  void roadmapListParams;
  void roadmapPage;
  void roadmapDefaultPage;
  void foundRoadmapPost;
  void foundRoadmapPostByString;
  void roadmapPost;
  void roadmapPostId;
  void roadmapTitle;
  void roadmapBodyHtml;
  void roadmapBoardId;
  void requiredRoadmapBodyHtml;
  void requiredRoadmapBoardId;
  void nullableRoadmapPost;
  void roadmapPostStatus;
  void roadmapVotes;
  void roadmapPublishedAt;
  void roadmapPostExtension;
  void posts;
  void postState;
  void postStatus;
  void postListParams;
  void postsPage;
  void postsDefaultPage;
  void foundPost;
  void foundPostByString;
  void postContent;
  void postResponse;
  void postId;
  void postIdeaId;
  void postStateValue;
  void postVersion;
  void postStatusValue;
  void postDraft;
  void postLive;
  void postVotes;
  void postExtension;
  void postCreateInput;
  void createdPost;
  void postUpdateInput;
  void updatedPost;
  void updatedPostByString;
  void postPreviewInput;
  void postPreview;
  void postPublishInput;
  void publishedPost;
  void postUnpublishInput;
  void unpublishedPost;
  void postStatusPreviewInput;
  void postStatusPreview;
  void postChangeStatusInput;
  void changedPost;
  void postPreviewResult;
  void postPreviewReview;
  void postStatusPreviewResult;
  void postStatusPreviewReview;
  void newsItem;
  void shippingPreviewInput;
  void shippingPreview;
  void shippingPreviewByString;
  void shippingPreviewResponse;
  void shippingPreviewChange;
  void shippingPreviewReview;
  void shippingPreviewExtension;
  void store;
  void storeInput;
  void conversationsPage;

  // Result nullability/optionality, custom keys and pagination.
  const contact: Contact = await contactPromise;
  const maybeEmail: string | null | undefined = contact.email;
  const extension: unknown = contact.custom_extension;
  const extended: Contact = { id: 1, custom_server_field: "kept" };
  const customProperties = contact.custom_properties;
  void maybeEmail;
  void extension;
  void extended;
  void customProperties;

  const page: Page<Contact> = await client.contacts.list({ page: 2 });
  const records: Contact[] = page.records;
  const pages: Record<string, unknown> = page.pages;
  const hasNext: boolean = page.hasNextPage();
  const next: Page<Contact> | null = await page.nextPage();
  const iter: AsyncGenerator<Contact, void, void> = page.autoPagingIter();
  const tagPage: Promise<Page<Tag>> = client.tags.list();
  const customPage: Page<{ id: string; extra_field: unknown }> = new Page(
    { async followLink() { return {}; } },
    { records: [] },
    "records",
  );
  void records;
  void pages;
  void hasNext;
  void next;
  void iter;
  void tagPage;
  void customPage;

  const line_items = [{ product_id: "abc", quantity: 1, price: 5 }];
  const validOrder: EcommerceOrderUpdateParams = {
    line_items,
    financial_status: "paid",
    order_total: 5,
  };
  void validOrder;
  const order: Promise<EcommerceOrder> = client.ecommerce.orders.update(
    1,
    "order-1",
    validOrder,
  );
  void order;

  // Error classes and typed API error fields.
  const apiError: ApiError = new ApiError("x", { status: 400 });
  const notFound: NotFoundError = new NotFoundError("missing", { status: 404 });
  const serverError: ServerError = new ServerError("down", { status: 500 });
  const connection: ConnectionError = new ConnectionError(
    "read timeout",
    new Error("cause"),
  );
  const unprocessable: UnprocessableEntityError = new UnprocessableEntityError(
    "bad",
    { status: 200 },
  );
  const badRequest: BadRequestError = new BadRequestError("bad", { status: 400 });
  const gist: GistError = apiError;
  void notFound;
  void serverError;
  void connection;
  void unprocessable;
  void badRequest;
  void gist;

  // Negative identifiers and fields.
  // @ts-expect-error contacts.find requires a string or integer id
  void client.contacts.find(true);
  // @ts-expect-error contacts.list rejects a string page
  void client.contacts.list({ page: "2" });
  // @ts-expect-error contacts.create requires at least one of id, user_id or email
  void client.contacts.create({ name: "No identifier" });
  // @ts-expect-error contacts.create requires an identifier argument
  void client.contacts.create();
  // @ts-expect-error batch items require at least one of id, user_id or email
  void client.contacts.batchCreate([{ name: "No identifier" }]);
  // @ts-expect-error contacts.addCompany accepts exactly one of id or external_id
  void client.contacts.addCompany(5, { id: 21, external_id: "ext-1" });
  // @ts-expect-error contacts.addCompany requires an identifier
  void client.contacts.addCompany(5, {});
  // @ts-expect-error contacts.addCompany requires attrs
  void client.contacts.addCompany(5);
  // @ts-expect-error events.track requires an event identifier
  void client.events.track({ event_name: "signup" });
  // @ts-expect-error events.track requires event_name
  void client.events.track({ email: "a@example.com" });
  // @ts-expect-error subscriptionTypes.subscribe requires an identifier
  void client.subscriptionTypes.subscribe(5, { subscribed_status: true });
  // @ts-expect-error subscriptionTypes.unsubscribe requires an identifier attrs
  void client.subscriptionTypes.unsubscribe(5);
  // @ts-expect-error campaigns.subscribe requires email or user_id
  void client.campaigns.subscribe(39, { starting_email_index: 0 });
  // @ts-expect-error campaigns.unsubscribe requires an identifier attrs
  void client.campaigns.unsubscribe(39);

  // Order updates keep known fields typed while allowing extension keys.
  // @ts-expect-error customer reassignment unsupported
  const reassignedOrder: EcommerceOrderUpdateParams = {line_items, customer_id: "other"};
  // @ts-expect-error invalid financial status
  const wrongFinancial: EcommerceOrderUpdateParams = {line_items, financial_status: "typo"};
  // @ts-expect-error must be a number
  const wrongAmount: EcommerceOrderUpdateParams = {line_items, order_total: false};
  void reassignedOrder;
  void wrongFinancial;
  void wrongAmount;

  // @ts-expect-error articleRedirects.update requires target_type
  void client.articleRedirects.update(8, { from_url: "/article/42-new" });
  // @ts-expect-error collections.contents language must be a string
  void client.collections.contents(42, { language: 1 });
  // @ts-expect-error helpCenter.updateContents requires an attributes object
  void client.helpCenter.updateContents("bad");
  // @ts-expect-error ticketTypes.list archived must be a boolean
  void client.ticketTypes.list({ archived: "true" });
  // @ts-expect-error ticketTypes.find requires a string or integer id
  void client.ticketTypes.find(true);
  // @ts-expect-error ticketStates.list takes no arguments
  void client.ticketStates.list({ archived: true });
  // @ts-expect-error tickets.list kind is constrained
  void client.tickets.list({ kind: "other" });
  // @ts-expect-error tickets.list order is constrained
  void client.tickets.list({ order: "up" });
  // @ts-expect-error tickets.find requires a string or integer id
  void client.tickets.find(true);
  // @ts-expect-error tickets.search filter_query must be an array of criteria blocks
  void client.tickets.search("bad");
  // @ts-expect-error tickets.search query options do not take kind
  void client.tickets.search([], { kind: "internal" });
  // @ts-expect-error tickets.search created_since must be a number
  void client.tickets.search([], { created_since: "1735000000" });
  // @ts-expect-error tickets.create requires ticket_type_id
  void client.tickets.create({ title: "Missing type", contact: { id: 1 } });
  // @ts-expect-error tickets.create requires a contact identifier
  void client.tickets.create({ ticket_type_id: 9, title: "Missing contact" });
  // @ts-expect-error tickets.create contact needs id, user_id or email
  void client.tickets.create({ ticket_type_id: 9, title: "Bad contact", contact: {} });
  // @ts-expect-error tickets.create skip_notifications must be boolean
  void client.tickets.create({ ticket_type_id: 9, title: "Bad flag", contact: { id: 1 }, skip_notifications: "false" });
  // @ts-expect-error tickets.create requires attributes
  void client.tickets.create();
  // @ts-expect-error tickets.update requires a string or integer id
  void client.tickets.update(true, { title: "Changed" });
  // @ts-expect-error tickets.update fields must be an object map
  void client.tickets.update(7, { fields: "bad" });
  // @ts-expect-error tickets.update requires attributes
  void client.tickets.update(7);
  // @ts-expect-error tickets.messages requires a string or integer ticket id
  void client.tickets.messages(true);
  // @ts-expect-error tickets.messages per_page must be a number
  void client.tickets.messages(7, { per_page: "50" });
  // @ts-expect-error tickets.addNote requires attributes
  void client.tickets.addNote(7);
  // @ts-expect-error tickets.addNote body must be a string
  void client.tickets.addNote(7, { body: 1, teammate_id: 5 });
  // @ts-expect-error tickets.addNote message_type must be note
  void client.tickets.addNote(7, { body: "Public?", teammate_id: 5, message_type: "reply" });
  // @ts-expect-error tickets.assign requires attributes
  void client.tickets.assign(7);
  // @ts-expect-error tickets.assign assignee_id must be a number or null
  void client.tickets.assign(7, { assignee_id: "5" });
  // @ts-expect-error tickets.assign assignee_type is constrained
  void client.tickets.assign(7, { assignee_id: 9, assignee_type: "contact" });
  // @ts-expect-error tickets.changeStatus requires attributes
  void client.tickets.changeStatus(7);
  // @ts-expect-error tickets.changeStatus state is constrained
  void client.tickets.changeStatus(7, { state: "pending" });
  // @ts-expect-error tickets.changeStatus snooze_until must be a number
  void client.tickets.changeStatus(7, { state: "snoozed", snooze_until: "1800000000" });
  // @ts-expect-error tickets.link requires attributes
  void client.tickets.link(7);
  // @ts-expect-error tickets.link requires conversation_id
  void client.tickets.link(7, { from: { type: "bot" } });
  // @ts-expect-error tickets.link conversation_id must be a number
  void client.tickets.link(7, { conversation_id: "42" });
  // @ts-expect-error tickets.link teammate_id must be a number
  void client.tickets.link(7, { conversation_id: 42, teammate_id: "5" });
  // @ts-expect-error tickets.link actor from must be bot or teammate
  void client.tickets.link(7, { conversation_id: 42, from: { type: "contact" } });
  // @ts-expect-error tickets.unlink requires attributes
  void client.tickets.unlink(7);
  // @ts-expect-error tickets.unlink requires conversation_id
  void client.tickets.unlink(7, { teammate_id: 5 });
  // @ts-expect-error tickets.unlink conversation_id must be a number
  void client.tickets.unlink(7, { conversation_id: "42" });
  // @ts-expect-error tickets.link requires a string or integer ticket id
  void client.tickets.link(true, { conversation_id: 42 });
  // @ts-expect-error tickets.unlink requires a string or integer ticket id
  void client.tickets.unlink(true, { conversation_id: 42 });
  // @ts-expect-error tickets.share requires a string or integer ticket id
  void client.tickets.share(true);
  // @ts-expect-error tickets.delete requires a string or integer ticket id
  void client.tickets.delete(true);
  // @ts-expect-error tickets.share attributes must be an object
  void client.tickets.share(7, "bad");
  // @ts-expect-error tickets.delete attributes must be an object
  void client.tickets.delete(7, "bad");
  // @ts-expect-error ideas.find requires a string or integer id
  void client.ideas.find(true);
  // @ts-expect-error ideas.list status is constrained
  void client.ideas.list({ status: "draft" });
  // @ts-expect-error ideas.list page must be a number
  void client.ideas.list({ page: "1" });
  // @ts-expect-error ideas.create requires title
  void client.ideas.create({ description: "Missing title" });
  // @ts-expect-error ideas.create description must be a string or null
  void client.ideas.create({ title: "Draft", description: 1 });
  // @ts-expect-error ideas.create requires attributes
  void client.ideas.create();
  // @ts-expect-error ideas.update requires a string or integer id
  void client.ideas.update(true, { title: "Changed" });
  // @ts-expect-error ideas.update attributes must be an object
  void client.ideas.update(42, "bad");
  // @ts-expect-error ideas.update requires attributes
  void client.ideas.update(42);
  // @ts-expect-error ideas.statusPreview requires attributes
  void client.ideas.statusPreview(42);
  // @ts-expect-error ideas.statusPreview requires status
  void client.ideas.statusPreview(42, { update_both: false });
  // @ts-expect-error ideas.statusPreview status is constrained
  void client.ideas.statusPreview(42, { status: "draft" });
  // @ts-expect-error ideas.statusPreview update_both must be boolean
  void client.ideas.statusPreview(42, { status: "planned", update_both: "false" });
  // @ts-expect-error ideas.changeStatus requires attributes
  void client.ideas.changeStatus(42);
  // @ts-expect-error ideas.changeStatus requires review
  void client.ideas.changeStatus(42, { status: "planned" });
  // @ts-expect-error ideas.changeStatus review must be a string
  void client.ideas.changeStatus(42, { status: "planned", review: 1 });
  // @ts-expect-error ideaIssues.list requires a string or integer idea id
  void client.ideaIssues.list(true);
  // @ts-expect-error ideaIssues.search requires attributes
  void client.ideaIssues.search(42);
  // @ts-expect-error ideaIssues.search provider must be an external app-N provider
  void client.ideaIssues.search(42, { provider: "linear", query: "Export" });
  // @ts-expect-error ideaIssues.search query must be a string
  void client.ideaIssues.search(42, { provider: "app-27", query: 1 });
  // @ts-expect-error ideaIssues.create requires attributes
  void client.ideaIssues.create(42);
  // @ts-expect-error ideaIssues.create provider is constrained
  void client.ideaIssues.create(42, { provider: "other" });
  // @ts-expect-error ideaIssues.create confirm must be boolean
  void client.ideaIssues.create(42, { confirm: "true" });
  // @ts-expect-error ideaIssues.create projects_developer_app_id must be a string or number
  void client.ideaIssues.create(42, { projects_developer_app_id: true });
  // @ts-expect-error ideaIssues.create Jira fields must be scalar strings or numbers
  void client.ideaIssues.create(42, { provider: "jira", fields: { team: [1] } });
  // @ts-expect-error ideaIssues.create requires a string or integer idea id
  void client.ideaIssues.create(true, { identifier: "ENG-7" });
  // @ts-expect-error ideaIssues.update requires attributes
  void client.ideaIssues.update(42, 7);
  // @ts-expect-error ideaIssues.update requires a string or integer idea id
  void client.ideaIssues.update(true, 7, ideaIssueUpdateInput);
  // @ts-expect-error ideaIssues.update requires a string or integer issue id
  void client.ideaIssues.update(42, true, ideaIssueUpdateInput);
  // @ts-expect-error ideaIssues.update sync must be boolean
  void client.ideaIssues.update(42, 7, { sync: "false", confirm: true });
  // @ts-expect-error ideaIssues.update confirm must be boolean
  void client.ideaIssues.update(42, 7, { sync: false, confirm: "true" });
  // @ts-expect-error ideaIssues.refresh requires a string or integer idea id
  void client.ideaIssues.refresh(true, 7);
  // @ts-expect-error ideaIssues.refresh requires a string or integer issue id
  void client.ideaIssues.refresh(42, true);
  // @ts-expect-error ideaIssues.refresh takes no attributes
  void client.ideaIssues.refresh(42, 7, {});
  // @ts-expect-error ideaIssues.statusEvent requires attributes
  void client.ideaIssues.statusEvent(42, 7);
  // @ts-expect-error ideaIssues.statusEvent requires delivery_id
  void client.ideaIssues.statusEvent(42, 7, {
    timestamp: 1800000000,
    external_id: "ext-7",
    state_type: "completed",
  });
  // @ts-expect-error ideaIssues.statusEvent requires a numeric timestamp
  void client.ideaIssues.statusEvent(42, 7, { delivery_id: "id", timestamp: "now", external_id: "ext-7", state_type: "completed" });
  // @ts-expect-error ideaIssues.statusEvent requires external_id
  void client.ideaIssues.statusEvent(42, 7, {
    delivery_id: "id",
    timestamp: 1,
    state_type: "completed",
  });
  // @ts-expect-error ideaIssues.statusEvent requires state_type
  void client.ideaIssues.statusEvent(42, 7, {
    delivery_id: "id",
    timestamp: 1,
    external_id: "ext-7",
  });
  // @ts-expect-error ideaIssues.statusEvent requires a string or integer idea id
  void client.ideaIssues.statusEvent(true, 7, ideaIssueStatusEventInput);
  // @ts-expect-error ideaIssues.statusEvent requires a string or integer issue id
  void client.ideaIssues.statusEvent(42, true, ideaIssueStatusEventInput);
  // @ts-expect-error ideaIssues.unlink requires attributes
  void client.ideaIssues.unlink(42, 7);
  // @ts-expect-error ideaIssues.unlink confirm must be boolean
  void client.ideaIssues.unlink(42, 7, { confirm: "true" });
  // @ts-expect-error ideaIssues.unlink requires a string or integer idea id
  void client.ideaIssues.unlink(true, 7, ideaIssueUnlinkInput);
  // @ts-expect-error ideaIssues.unlink requires a string or integer issue id
  void client.ideaIssues.unlink(42, true, ideaIssueUnlinkInput);
  // @ts-expect-error insights.find requires a string or integer id
  void client.insights.find(true);
  // @ts-expect-error insights.list origin is constrained
  void client.insights.list({ origin: "other" });
  // @ts-expect-error insights.list kind is constrained
  void client.insights.list({ kind: "other" });
  // @ts-expect-error insights.list page must be a number
  void client.insights.list({ page: "1" });
  // @ts-expect-error insights.create requires attributes
  void client.insights.create();
  // @ts-expect-error insights.create requires origin
  void client.insights.create({ kind: "asked", quote: "Export" });
  // @ts-expect-error insights.create origin is constrained
  void client.insights.create({ origin: "other", kind: "asked", quote: "Export" });
  // @ts-expect-error insights.create kind is constrained
  void client.insights.create({ origin: "external", kind: "other", quote: "Export" });
  // @ts-expect-error insights.create requires quote
  void client.insights.create({ origin: "external", kind: "asked" });
  // @ts-expect-error insights.create source_url must be a string or null
  void client.insights.create({ origin: "external", kind: "asked", quote: "Export", source_url: 12 });
  // @ts-expect-error insights.create conversation quote_start must be a number
  void client.insights.create({ origin: "gist", kind: "asked", quote: "Export", conversation_id: 42, message_id: 7, quote_start: "0", quote_length: 6 });
  // @ts-expect-error insights.update requires a string or integer id
  void client.insights.update(true, insightUpdateInput);
  // @ts-expect-error insights.update requires attributes
  void client.insights.update(42);
  // @ts-expect-error insights.update attributes must be an object
  void client.insights.update(42, "bad");
  // @ts-expect-error insights.update kind is constrained
  void client.insights.update(42, { kind: "other" });
  // @ts-expect-error insights.update idea_id must be a number or null
  void client.insights.update(42, { idea_id: "7" });
  // @ts-expect-error insights.update source_url must be a string or null
  void client.insights.update(42, { source_url: 12 });
  // @ts-expect-error insights.extract requires attributes
  void client.insights.extract();
  // @ts-expect-error insights.extract requires request_id
  void client.insights.extract({ confirm: true, messages: [{ from: "customer", text: "Need a calendar" }] });
  // @ts-expect-error insights.extract requires confirm
  void client.insights.extract({ request_id: "interview-42", messages: [{ from: "customer", text: "Need a calendar" }] });
  // @ts-expect-error insights.extract confirm must be true
  void client.insights.extract({ request_id: "interview-42", confirm: false, messages: [{ from: "customer", text: "Need a calendar" }] });
  // @ts-expect-error insights.extract requires messages
  void client.insights.extract({ request_id: "interview-42", confirm: true });
  // @ts-expect-error insights.extract request_id must be a string
  void client.insights.extract({ request_id: 42, confirm: true, messages: [{ from: "customer", text: "Need a calendar" }] });
  // @ts-expect-error insights.extract message from must be a supported role
  void client.insights.extract({ request_id: "interview-42", confirm: true, messages: [{ from: "system", text: "Need a calendar" }] });
  // @ts-expect-error insights.extract message text must be a string
  void client.insights.extract({ request_id: "interview-42", confirm: true, messages: [{ from: "customer", text: 42 }] });
  // @ts-expect-error insights.extract attributes must be an object
  void client.insights.extract("bad");
  // @ts-expect-error insights.extraction requires a string or integer request ID
  void client.insights.extraction(true);
  // @ts-expect-error insights.extraction requires a request ID
  void client.insights.extraction();
  // @ts-expect-error boards.find requires a string or integer id
  void client.boards.find(true);
  // @ts-expect-error boards.list page must be a number
  void client.boards.list({ page: "1" });
  // @ts-expect-error boards.list per_page must be a number
  void client.boards.list({ per_page: "20" });
  // @ts-expect-error roadmap.find requires a string or integer post id
  void client.roadmap.find(true);
  // @ts-expect-error roadmap.list status is constrained
  void client.roadmap.list({ status: "blocked" });
  // @ts-expect-error roadmap.list board_id must be a number
  void client.roadmap.list({ board_id: "3" });
  // @ts-expect-error roadmap.list page must be a number
  void client.roadmap.list({ page: "1" });
  // @ts-expect-error posts.find requires a string or integer id
  void client.posts.find(true);
  // @ts-expect-error posts.list state is constrained
  void client.posts.list({ state: "archived" });
  // @ts-expect-error posts.list idea_id must be a number
  void client.posts.list({ idea_id: "42" });
  // @ts-expect-error posts.list page must be a number
  void client.posts.list({ page: "1" });
  // @ts-expect-error posts.list per_page must be a number
  void client.posts.list({ per_page: "20" });
  // @ts-expect-error posts.create requires attributes
  void client.posts.create();
  // @ts-expect-error posts.create requires idea_id
  void client.posts.create({});
  // @ts-expect-error posts.create idea_id must be a number
  void client.posts.create({ idea_id: "42" });
  // @ts-expect-error posts.create attributes must be an object
  void client.posts.create("bad");
  // @ts-expect-error posts.update requires a string or integer id
  void client.posts.update(true, postUpdateInput);
  // @ts-expect-error posts.update requires attributes
  void client.posts.update(7);
  // @ts-expect-error posts.update attributes must be an object
  void client.posts.update(7, "bad");
  // @ts-expect-error posts.update requires all five draft fields
  void client.posts.update(7, { title: "Only title" });
  // @ts-expect-error posts.update board_id must be a number or null
  void client.posts.update(7, { ...postUpdateInput, board_id: "3" });
  // @ts-expect-error posts.update assignee_id must be a number or null
  void client.posts.update(7, { ...postUpdateInput, assignee_id: "5" });
  // @ts-expect-error posts.update version must be a number
  void client.posts.update(7, { ...postUpdateInput, version: "2" });
  // @ts-expect-error posts.preview requires a string or integer id
  void client.posts.preview(true, postPreviewInput);
  // @ts-expect-error posts.preview requires attributes
  void client.posts.preview(7);
  // @ts-expect-error posts.preview attributes must be an object
  void client.posts.preview(7, "bad");
  // @ts-expect-error posts.preview requires version
  void client.posts.preview(7, { status: "planned" });
  // @ts-expect-error posts.preview version must be a number
  void client.posts.preview(7, { ...postPreviewInput, version: "2" });
  // @ts-expect-error posts.preview status is constrained
  void client.posts.preview(7, { ...postPreviewInput, status: "blocked" });
  // @ts-expect-error posts.publish requires a string or integer id
  void client.posts.publish(true, postPublishInput);
  // @ts-expect-error posts.publish requires attributes
  void client.posts.publish(7);
  // @ts-expect-error posts.publish attributes must be an object
  void client.posts.publish(7, "bad");
  // @ts-expect-error posts.publish requires review
  void client.posts.publish(7, { version: 2, status: "planned" });
  // @ts-expect-error posts.publish review must be a string
  void client.posts.publish(7, { ...postPublishInput, review: 1 });
  // @ts-expect-error posts.publish version must be a number
  void client.posts.publish(7, { ...postPublishInput, version: "2" });
  // @ts-expect-error posts.publish status is constrained
  void client.posts.publish(7, { ...postPublishInput, status: "blocked" });
  // @ts-expect-error posts.unpublish requires a string or integer id
  void client.posts.unpublish(true, postUnpublishInput);
  // @ts-expect-error posts.unpublish requires attributes
  void client.posts.unpublish(8);
  // @ts-expect-error posts.unpublish attributes must be an object
  void client.posts.unpublish(8, "bad");
  // @ts-expect-error posts.unpublish requires version
  void client.posts.unpublish(8, {});
  // @ts-expect-error posts.unpublish version must be a number
  void client.posts.unpublish(8, { version: "4" });
  // @ts-expect-error posts.statusPreview requires a string or integer id
  void client.posts.statusPreview(true, postStatusPreviewInput);
  // @ts-expect-error posts.statusPreview requires attributes
  void client.posts.statusPreview(8);
  // @ts-expect-error posts.statusPreview attributes must be an object
  void client.posts.statusPreview(8, "bad");
  // @ts-expect-error posts.statusPreview requires version
  void client.posts.statusPreview(8, { status: "planned" });
  // @ts-expect-error posts.statusPreview requires status
  void client.posts.statusPreview(8, { version: 4 });
  // @ts-expect-error posts.statusPreview status is constrained
  void client.posts.statusPreview(8, { ...postStatusPreviewInput, status: "blocked" });
  // @ts-expect-error posts.statusPreview update_both must be boolean
  void client.posts.statusPreview(8, { ...postStatusPreviewInput, update_both: "no" });
  // @ts-expect-error posts.changeStatus requires a string or integer id
  void client.posts.changeStatus(true, postChangeStatusInput);
  // @ts-expect-error posts.changeStatus requires attributes
  void client.posts.changeStatus(8);
  // @ts-expect-error posts.changeStatus attributes must be an object
  void client.posts.changeStatus(8, "bad");
  // @ts-expect-error posts.changeStatus requires version
  void client.posts.changeStatus(8, { status: "planned", review: "review" });
  // @ts-expect-error posts.changeStatus requires review
  void client.posts.changeStatus(8, { version: 4, status: "planned" });
  // @ts-expect-error posts.changeStatus review must be a string
  void client.posts.changeStatus(8, { ...postChangeStatusInput, review: 1 });
  // @ts-expect-error posts.changeStatus status is constrained
  void client.posts.changeStatus(8, { ...postChangeStatusInput, status: "blocked" });
  // @ts-expect-error posts.changeStatus update_both must be boolean
  void client.posts.changeStatus(8, { ...postChangeStatusInput, update_both: "no" });
  // @ts-expect-error newsItems.shippingPreview requires a string or integer news center id
  void client.newsItems.shippingPreview(true, shippingPreviewInput);
  // @ts-expect-error newsItems.shippingPreview requires attributes
  void client.newsItems.shippingPreview(3);
  // @ts-expect-error newsItems.shippingPreview attributes must be an object
  void client.newsItems.shippingPreview(3, "bad");
  // @ts-expect-error newsItems.shippingPreview requires idea_ids
  void client.newsItems.shippingPreview(3, { ship_posts_on_publish: false });
  // @ts-expect-error newsItems.shippingPreview idea_ids must be an array of ids
  void client.newsItems.shippingPreview(3, { idea_ids: "42" });
  // @ts-expect-error newsItems.shippingPreview ship_posts_on_publish must be boolean
  void client.newsItems.shippingPreview(3, { idea_ids: [42], ship_posts_on_publish: "false" });
  // @ts-expect-error newsItems.shippingPreview rejects shipping_review
  void client.newsItems.shippingPreview(3, { idea_ids: [42], shipping_review: "never-send" });
  // @ts-expect-error conversations.convertToTicket requires ticket_type_id
  void client.conversations.convertToTicket(42, {});
  // @ts-expect-error conversations.convertToTicket requires a string or integer conversation id
  void client.conversations.convertToTicket(true, { ticket_type_id: 9 });
  // @ts-expect-error conversations.convertToTicket requires attributes
  void client.conversations.convertToTicket(42);
  // @ts-expect-error company create requires external_id or domain
  const missingCompanyKey: CompanyCreateInput = { name: "Acme" };
  // @ts-expect-error deal list status is constrained
  void client.deals.list({ status: "closed" });
  // @ts-expect-error unknown contact extension is not a string
  const notString: string = contact.custom_extension;
  void missingCompanyKey;
  void notString;
}

void typeChecks;

// Response fields keep the API's spelling and JSON representation.
function checkPeopleResponses(client: GistClient, conversation: Conversation) {
  const until: string | null | undefined = conversation.snoozed_until;
  const closer: string | null | undefined = conversation.statistics?.last_close_by?.email;
  const missingContact: Conversation = { ...conversation, contacts: [null] };
  void client.contacts.batchStatus("batch").then(({ errors }) => {
    for (const error of errors ?? []) {
      const reason: string | undefined = error.Reason ?? error.reason;
      void reason;
    }
  });
  void client.campaigns.find(1).then((campaign) => {
    // @ts-expect-error Decimal rates can arrive as strings.
    campaign.email_open_rate?.toFixed(2);
  });
  // @ts-expect-error form_id selects a single record, use forms.find instead.
  void client.forms.list({ form_id: 1 });
  return { until, closer, missingContact };
}
void checkPeopleResponses;

function checkWireFields(client: GistClient, order: EcommerceOrder, article: Article) {
  // @ts-expect-error Decimal totals may arrive as strings.
  order.order_total.toFixed(2);
  void client.articles.update(1, {
    parent_id: article.parent_id ?? 1,
    secondary_ids: article.secondary_ids,
  });
  void client.collections.update(1, { parent_collection_id: 2 });
  const item: CollectionContentItem = {
    type: "article",
    id: 7,
    title: "Reset",
    language: "en",
    status: "published",
    position: 1,
  };
  const itemPosition: number = item.position;
  const itemType: "article" | "collection" = item.type;
  void itemPosition;
  void itemType;
  // @ts-expect-error A single contact lookup belongs on findBy.
  void client.contacts.list({ email: "test@example.com" });
}
void checkWireFields;

function checkTicketFields(client: GistClient, ticket: Ticket): void {
  const withoutCreator: Ticket = { ...ticket, created_by: null };
  void withoutCreator;
  const kind: TicketKind = ticket.kind;
  const description: string | null = ticket.description;
  const ticketTypeId: number = ticket.ticket_type.id;
  const stateCategory: string = ticket.ticket_state.category;
  const extension: unknown = ticket.custom_server_field;
  const field: TicketTypeField = { id: 11, name: "Order", format: "text" };
  void kind;
  void description;
  void ticketTypeId;
  void stateCategory;
  void extension;
  void field;
  void client.tickets.list({ sort: "updated_at", order: "asc" });
}
void checkTicketFields;
