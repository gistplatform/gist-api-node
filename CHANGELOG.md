# Changelog

## 1.1.0 (2026-12-29)

### Added

- Native coverage for all 59 remaining public API operations: article redirects; collection and Help Center contents; ticket types, states and tickets (search, creation, conversion, updates, notes, assignment, status, linking, sharing and deletion); ideas and idea issues; insights and transcript extractions; Feedback boards, roadmap and posts; and news shipping previews.
- Caller-controlled preview, review, confirmation and versioned operations require explicit caller-supplied IDs, versions, reviews, confirmation flags and credentials. Previews do not write, and the client never infers approval, chains follow-up actions or polls; writes are not replayed after an uncertain delivery.

## 1.0.1 (2026-12-19)

### Changed
- Publish the SDK through GitHub Actions using npm trusted publishing. The public API is unchanged from 1.0.0.

## 1.0.0 (2026-12-19)

### Added

- Official Node.js 22+ client for the Gist REST API, packaged as `@gistplatform/gist-api`, with ESM and CommonJS builds, strict TypeScript declarations, and zero runtime dependencies.
- Complete coverage of all 130 public API operations: contacts, conversations, events, tags, subscription types, segments, forms, campaigns, teams, teammates, companies, company properties, contact and company notes, pipelines, stages, deals, articles, collections, assets, news centers, news items, and ecommerce.
- Promise-based `GistClient` with camelCase SDK members, positional parent-first IDs, plain response objects that preserve unknown keys, and typed request and result declarations for every resource.
- `Page<T>` objects with one-page synchronous iteration, `records`, `length`, `pages`, `hasNextPage()`, explicit `nextPage()`, and lazy `autoPagingIter()`, including repeated-link protection and safe link resolution against the configured base URL.
- Typed errors (`GistError`, `ConnectionError`, `ApiError` and status subclasses), HTTP 200 error-body detection, safe credential handling, and local `TypeError`/`RangeError` validation before network I/O.
- Safe retries for rate limits, pre-connection failures, and idempotent GET requests, with disabled hidden transport retries and shared per-call retry budgets.
- Multipart uploads from paths, file URLs, or readable streams that buffer once, sanitise headers, reuse bytes on safe retries, and leave caller-owned streams open.
- Offline test suite with `node:test` and mocked HTTP, 130-operation and 442-case parity checks, packed ESM and CommonJS consumer verification, and Node 22, 24, and 26 CI.
- Tagged release workflow with offline tag/version/changelog guards, matrix verification, tarball inspection, npm trusted publishing via OIDC, and GitHub release notes from the matching changelog section.
