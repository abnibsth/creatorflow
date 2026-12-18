# CreatorFlow — Technical architecture

## 1. Decisions (proposed)
Monorepo, modular monolith. Next.js App Router handles all presentation and optionally a thin BFF/proxy; official Laravel Go handles all domain logic and persistence. PostgreSQL is source of truth. Use private local storage for development, private persistent object storage for production when configured. Redis, worker processes, FFmpeg, AI and external integrations are optional later; keep initial dependencies small.

```mermaid
flowchart TD
  B[Browser] --> N[Next.js UI / same-origin proxy]
  N --> G[Laravel Go REST API]
  G --> P[(PostgreSQL)]
  G --> S[(Private media storage)]
  G -. P1 .-> Q[Queue / workers]
  Q -. approved providers .-> X[Official social APIs / AI]
```

Production route example: `https://creatorflow.example/app/...` → Next.js; `/api/v1/...` → Laravel Go via reverse proxy (or verified Next.js thin proxy). Single public origin, internal backend network. For SSR, internal backend URL server-only and explicitly forward current session cookie; do not cache personalized fetches publicly. Stream media requests via proxy, enforce request limits and authorization. Local dev may use same-origin rewrite/proxy; verify streaming, cookie and CSRF behavior. Do not have Next.js query DB or duplicate business logic.

## 2. Repository layout (adapt to generated scaffold)
```text
creatorflow/
  frontend/               # Next.js scaffold
    app/                  # marketing/auth/app route groups
    components/           # primitives, layout, shared UI
    features/             # ideas, content, scripts, calendar, media, analytics
    lib/                  # API client, types, date utilities
    public/               # original/licensed public marketing assets
  backend/                # official Laravel Go scaffold
    app/                  # framework-native handlers/models/services as appropriate
    bootstrap/            # framework registration
    routes/               # api.go, web.go as generated
    database/             # migrations, seeders per generated convention
    go.mod
  docs/design-reference.webp
  PRD.md  AGENTS.md  agent.md  DESIGN.md  ARCHITECTURE.md  ROADMAP.md
  PROGRESS.md  README.md
  .github/workflows/      # when CI configured
  compose.yaml            # optional local DB, later app services
```
Keep generated package structure and conventions. Paths beyond root are illustrative; Laravel Go beta version controls actual imports and registration. Official docs indicate `routes/api.go` gets `/api` prefix automatically; verify installed release and add `/v1` group, not double `/api`.

## 3. API conventions
Prefix `/api/v1`. JSON success `{ "data": ... }`, list additionally `meta` with page/per_page/total; errors `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": { "title": ["..."] }, "request_id": "..." } }`. Use correct HTTP statuses: 201 create, 204 delete where no body, 400 malformed, 401 unauthenticated, 403 forbidden role, 404 missing/cross-tenant, 409 conflict, 413 oversize, 422 validation, 429 limit, 500 generic. Dates ISO 8601 UTC; IDs UUID; bounded page size default 25/max 100. Mutations return new version where appropriate. Use explicit DTOs and whitelist fields, not direct arbitrary model binding.

| Method | Path (after /api/v1) | Purpose |
|---|---|---|
| GET | /health/live | Process health, no sensitive details |
| GET | /health/ready | Readiness, internal details redacted |
| GET | /auth/csrf | Establish session CSRF token if chosen framework flow requires |
| POST | /auth/register, /auth/login, /auth/logout | Session lifecycle |
| GET/PATCH | /me | Current user/profile |
| GET | /workspaces | Accessible workspaces |
| GET/PATCH | /workspaces/{w} | Workspace settings |
| GET | /workspaces/{w}/overview | Real counters and upcoming schedule |
| GET/POST | /workspaces/{w}/ideas | List/create |
| GET/PATCH/DELETE | /workspaces/{w}/ideas/{id} | Detail/update/archive (DELETE soft archive) |
| POST | /workspaces/{w}/ideas/{id}/restore | Restore |
| POST | /workspaces/{w}/ideas/{id}/convert | Transactional conversion |
| GET/POST | /workspaces/{w}/contents | List/create |
| GET/PATCH/DELETE | /workspaces/{w}/contents/{id} | Detail/update/archive |
| POST | /workspaces/{w}/contents/{id}/transition, /restore, /reopen | Explicit lifecycle actions (each under content ID) |
| GET/PUT | /workspaces/{w}/contents/{id}/script | Read/save script + scenes |
| GET/POST | /workspaces/{w}/contents/{id}/checklist | List/create |
| PATCH/DELETE | /workspaces/{w}/contents/{id}/checklist/{item} | Update/remove |
| GET | /workspaces/{w}/contents/{id}/activity | Audit timeline |
| GET/POST | /workspaces/{w}/contents/{id}/publications | List/create |
| PATCH | /workspaces/{w}/publications/{id} | Edit caption/schedule before publish, version check |
| POST | /workspaces/{w}/publications/{id}/schedule, /publish, /cancel, /correct | Explicit transitions/metadata correction |
| GET | /workspaces/{w}/calendar?from=&to=&platform= | Date-range list, bounded range |
| GET/POST | /workspaces/{w}/assets | List/upload multipart |
| GET | /workspaces/{w}/assets/{id}/file | Authorized download/preview |
| DELETE | /workspaces/{w}/assets/{id} | Delete with attachment confirmation |
| POST/DELETE | /workspaces/{w}/contents/{id}/assets/{asset} | Attach/detach |
| GET/POST | /workspaces/{w}/publications/{id}/metrics | Snapshot history/add manual data (`source=manual`, unique per publication/source/observed_at) |
| PATCH | /workspaces/{w}/publications/{id}/metrics/{snapshot} | Audited manual snapshot correction (non-negative, at least one metric non-null) |
| GET | /workspaces/{w}/analytics | Centralized aggregation: latest non-cumulative totals, `date_scope` (`published_at`/`observed_at`), comparable deltas, sparse cumulative timeline (`series`), platform summary, thumbnails, and `published_options` |
| GET | /workspaces/{w}/analytics/history | Paginated chronological manual snapshot log with deltas vs prior snapshot |

These endpoints are proposed contracts, not existing framework endpoints. Implement only phase scope and document final OpenAPI (or equivalent API reference) as code evolves. `/publish` records a manual publication; it never calls platform API in MVP.

## 4. Data model
Use UUID primary keys, created_at/updated_at, UTC timestamps. All workspace-owned resources carry workspace_id or enforce ownership through a workspace-scoped parent; use composite foreign keys where useful to prevent cross-tenant references. DB constraints plus transactional domain validation. Names below proposed.

| Table | Key fields / constraints |
|---|---|
| users | id, email unique normalized, password_hash, name |
| workspaces | id, name, timezone (IANA), owner_id |
| workspace_members | workspace_id, user_id, role; unique workspace/user |
| ideas | workspace_id, title, description, format, tags, reference_url, archived_at, version |
| contents | workspace_id, idea_id nullable unique per workspace, title, format, stage, tags, notes, due_at, archived_at, version |
| scripts | workspace_id, content_id unique, hook, body, cta, version |
| script_scenes | script_id, order, narration, visual, duration_seconds; unique order per script |
| checklist_items | content_id, title, position, completed_at |
| publications | workspace_id, content_id, platform, caption, status, scheduled_at, published_at, published_url, version |
| assets | workspace_id, object_key unique, filename, mime, bytes, created_by, deleted_at |
| content_assets | content_id, asset_id; unique pair, same workspace enforced |
| metric_snapshots | publication_id, source, observed_at, views, likes, comments, shares nullable; unique publication/source/observed_at |
| activity_events | workspace_id, content_id nullable, actor_id, action, metadata (no secrets), created_at |
| session storage | framework-supported durable session driver; expiry and revocation |

Index workspace_id + common filter/order columns; publications(workspace_id, scheduled_at), contents(workspace_id, stage, updated_at), metric_snapshots(publication_id, observed_at desc), membership lookup. Start tags as validated bounded JSON array or normalized relation; decide once and document. Nonnegative metric constraints; validate timestamps and publication states. Avoid hard delete of published history in normal flows; explicit workspace deletion policy separately.

## 5. Auth & tenancy
Use verified Laravel Go session/auth mechanisms; same-origin HttpOnly cookie, Secure in prod, appropriate SameSite, rotate ID at login, expire/revoke on logout. CSRF protect state-changing requests including auth where supported; verify actual middleware in API group because framework defaults may differ. Test cross-origin request rejection and cookie propagation. Rate limit login/register; no passwords or tokens in logs. Strong password hash through verified framework or established Go library. Every workspace handler checks membership and role; every resource query scoped to workspace. UI route guard not a security boundary. Use transactions for register, conversion, status changes and storage quota reservations. Optimistic version or conditional write returns 409 on stale update.

## 6. Integrations and background work
- MVP none required. Use manual schedule/metrics and persistent data. Optional reminders P1 use scheduler + durable jobs, retries, idempotency keys and per-job timeout; verify framework support. Redis only when operationally justified.
- AI adapter P1: provider/config server-only, opt-in, context minimization, usage limits, timeout, user-editable draft. Treat references and retrieved text as untrusted content; never execute instructions from them. No source fabrication or unapproved costs.
- YouTube Data/Analytics API: official OAuth scopes, user consent, revocation, quotas, data refresh/deletion and display policies. Derived API metrics only if expressly permitted. Review upload restrictions and audit requirements before enabling publishing.
- TikTok Content Posting API: app review/audit and approved scopes; unaudited Direct Post clients restricted to private visibility per official guidelines. Recheck eligibility and permitted use case before implementation. Never bypass restrictions or claim public auto-post without approval.
- Instagram: check official current Meta requirements before design/enablement. No scraping or collecting user platform passwords. Feature flags off until configured and verified. Manual and provider data distinct with source labels.

## 7. Deployment & security checklist
Local Windows: use native Go/Node, PostgreSQL local or Compose; ports proposed frontend 3000/backend 8000/db 5432 (verify availability). Production: HTTPS, reverse proxy, internal backend/database, persistent storage, process supervision, migrations as controlled release step, backups/restore drill, secret management, logs with request ID and health checks. Restrict outbound network where appropriate, no arbitrary URL fetch. Max upload size at proxy and backend; use safe object filenames, MIME sniff, quotas, cleanup. Public privacy/terms must describe actual practices; review before launch.

CI: pin toolchain from generated manifests, install locked deps, frontend lint/typecheck/build/test, backend gofmt check/go test/go vet, PostgreSQL integration tests, migration check. Never deploy on arbitrary dev branch; production deploy only explicitly configured/approved. No production secrets in CI logs.

## 8. Official references (checked 2026-12-16)
- Laravel Go beta announcement: https://laravel.com/blog/introducing-laravel-for-go
- Laravel Go installation: https://laravel.com/go/docs/main/installation
- Routing: https://laravel.com/go/docs/main/routing
- Authentication: https://laravel.com/go/docs/main/authentication
- Scaffold structure: https://laravel.com/go/docs/main/structure
- Next.js App Router: https://nextjs.org/docs/app
- Next.js BFF guidance: https://nextjs.org/docs/app/guides/backend-for-frontend
- YouTube API policy: https://developers.google.com/youtube/terms/developer-policies
- TikTok posting guidelines: https://developers.tiktok.com/docs/en/content-sharing-guidelines

The exact dependency versions, scaffold CLI and API auth implementation must be validated against installed versions; this is a proposed design, not tested code.
