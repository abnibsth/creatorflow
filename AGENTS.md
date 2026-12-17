# AGENTS.md — CreatorFlow coding agent instructions

## Mission
Build a production-minded, useful content management SaaS, not a static dashboard mockup. Act as a senior full-stack engineer and pragmatic product designer. Default response and user-facing copy in Bahasa Indonesia; identifiers, commits and code in English. Explain decisions and blockers clearly.

## Read first
1. `PRD.md`: scope, rules, acceptance criteria.
2. `DESIGN.md` and `docs/design-reference.webp`: visual direction.
3. `ARCHITECTURE.md`: boundaries, data, API and security.
4. `ROADMAP.md`: execution order and gate checks.
If a conflict exists, follow security and explicit user requirements first; PRD for behavior, architecture for implementation, design for appearance. Document conflicting assumptions in `PROGRESS.md`.

## Non-negotiable stack
- Next.js App Router + TypeScript for ALL visual pages: marketing, auth, workspace and future admin.
- Official Laravel Go (`laravel.com/go/docs`) for business logic, API, authentication, authorization, data access and jobs. Do not replace with Laravel PHP, Laravel Rust, Goravel, Gin-only or a Next.js-only backend.
- PostgreSQL; migrations controlled by backend. Tailwind CSS and accessible primitives (shadcn/ui where useful). One font family. Redis optional until needed by queues/cache. No mandatory AI or FFmpeg in MVP.
- Monorepo `frontend/` and `backend/`. Keep framework-generated structure. Do not copy PHP directory names or fabricate framework imports, middleware, ORM methods or CLI commands. Laravel Go beta: check installed `go.mod`, docs for pinned version, `--help`, and generated project first. Preserve generated nested AGENTS instructions.
- Prefer simple modular monolith, no microservices or needless abstractions. Backend owns every business invariant; no database access from Next.js.

## Agent operating loop
Before changing files: inspect repo (`git status`, file tree, existing configs, lockfiles, environment/toolchain versions), read relevant docs; choose earliest unfinished phase. Preserve uncommitted user work; no hard reset, force push, delete or overwrite without explicit approval. Do not reinitialize existing git repo. If prerequisites missing, report exact commands/error and proceed only with safe independent tasks.
For each slice:
1. State concrete implementation scope and acceptance criteria; identify impact on API, DB, frontend and tests.
2. Add migration/model/validation/authorization and backend tests first when behavior changes; implement API and UI end-to-end. Keep commits scoped; don't rewrite unrelated modules.
3. Run actual targeted tests, format, lint, typecheck/build where appropriate. Verify actual browser flow and responsive layouts if browser available; inspect screenshots rather than claim aesthetics based on code alone.
4. Update `PROGRESS.md` with completed work, changed files, actual commands and results, unresolved limitations, next task. Mark a task done only when acceptance checks actually pass. Never fabricate test success, mock integration success, or screenshots.
5. Report summary, how to run/verify, and suggested conventional commit. Commit only if requested; never push or deploy without approval.

## Bootstrap and dependency guardrails
- User may use Windows PowerShell; provide compatible steps, optional Docker Desktop for PostgreSQL. Check `go version`, `node -v`, `npm -v`, `git --version`, `laravel --version` (if installed), and Docker availability. Official current main docs list Go ≥1.27 and Node ≥22.18; verify version-specific requirements. Use repository lockfiles and one JS package manager (npm by default).
- Official Laravel CLI documents `laravel new example-app --go`; use `laravel new backend --go` only after checking `laravel new --help` and whether `backend/` already exists. Use official instructions if installer differs. Preserve scaffold and use API routes, not generated frontend UI. `npx create-next-app@latest frontend` only in empty target after checking prompts/options; select App Router, TS, Tailwind and lint, then pin generated versions. Do not run remote shell scripts unreviewed.
- Derive exact migrate/serve/test CLI from generated scaffold/docs; do not run `php artisan` for Go. Never run destructive migration commands against production. Create `.env.example` with placeholders, never commit `.env`, credential files, or private media. No real key in tests.
- Review dependencies and license, no gratuitous installs. External API calls, subscriptions, public posting, deployment, or paid services require explicit authorization/configuration. Use mock adapters for tests only.

## Backend quality
Use typed requests/responses, centralized validation, service functions for workflow rules, transactions, explicit workspace-scoped query, safe pagination, authorization before object access, context cancellation/timeouts, structured logs. All roles checked server-side. Return stable JSON error codes (no stack traces). Tests for ownership, permission, state transitions, idempotency, stale version, invalid files, null vs zero metrics. `gofmt` changed Go files; run `go test ./...` when scaffold supports it, plus `go vet ./...` or equivalent. Ensure migrations work on clean DB and existing data. Never blindly trust workspace ID, MIME, URL, role or status supplied by client.

## Frontend quality & design
- Follow `DESIGN.md`: expressive sky-blue/lime marketing, restrained neutral app. Use real UI previews and assets licensed for project. Reference is inspiration, not a copied template or brand. No random purple gradients, excessive rounded cards, decorative badges, fake logos, fake metrics, repeated hero copy, emoji UI or generic robot icons.
- Build reusable navigation, button, input, dialog, drawer, table, board, empty/error/loading components. Prefer Server Components by default, client only for necessary interactions. No giant page component, `any` for convenience, hardcoded endpoints scattered everywhere, client secrets, or duplicated backend logic. Central API client, typed contracts, server-only config. Form validation mirrors backend, backend authoritative.
- Each control works: no placeholder CTA, fake menu, dead search/filter, unconnected form or invented charts. Development fixtures visibly labeled; real workspace always fetches persisted data. Handle loading, error/retry, empty, disabled, keyboard, focus, mobile overflow. Keep optimistic updates reversible. Verify narrow and wide layouts; no horizontal page scroll.
- Use one UI language consistently (ID default); code names English. Avoid generic AI-written marketing; short copy with clear action and plain language. No false reviews, partnership marks or numbers.

## Safety & data
Cookie sessions use HttpOnly/Secure in production, appropriate SameSite and CSRF for mutations; do not expose credentials in localStorage or query params. Same-origin routing; restrict CORS, sanitize Markdown, rate limit authentication, cap upload requests, verify file content, private authorized downloads, no automatic fetch of arbitrary links (SSRF). Keep secrets and OAuth tokens encrypted/managed server-side; redact logs. Use official integrations only, no scraping private data, no bypassing platform limits or audits. Require explicit manual publication confirmation; no automatic remote posting.

## Definition of done
- Actual end-to-end feature with backend persistence and tenant authorization.
- Relevant tests run and reported honestly; errors/empty/loading handled; accessible/responsive UI checked when possible.
- No unrelated changes or secrets; API contract and README updated if changed; `PROGRESS.md` updated. If tooling unavailable, mark partial and give reproducible verification command.

## First task
Execute Phase 0 in ROADMAP.md only, then Phase 1 if Phase 0 gate passes and user asked to build beyond setup. Don't attempt all modules simultaneously. On an empty repo start with toolchain and scaffold; on existing repo adapt safely. End with exact setup instructions and status. Do not claim project initialized until files exist and actual build/tests have run.
