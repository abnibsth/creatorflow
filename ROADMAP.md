# CreatorFlow — Implementation roadmap

Work sequentially. Each phase is an independently testable vertical slice. Status starts unchecked; no code has been scaffolded by this documentation pack. Update PROGRESS.md after each slice. Acceptance IDs refer to PRD.md.

## Phase 0 — Foundation
- [ ] Inspect repo, git status and toolchain; verify official Laravel Go version and CLI options. Check Go, Node, npm, Git, PostgreSQL/Docker. Record exact versions.
- [ ] Create official Laravel Go backend and Next.js frontend only if absent; preserve generated instructions and lockfiles. Establish env templates, gitignore, local DB setup.
- [ ] Create live/ready endpoints and frontend real API connectivity; verify same-origin proxy, cookies and private internal URLs. No app secrets in browser.
- [ ] Set up CI skeleton and actual lint/test/build scripts; write executable Windows-friendly setup in README. Create design tokens and app skeleton.
- Gate: both apps run, health API responds, DB connects, builds/test commands work or blockers documented. No placeholder modules presented as completed.

## Phase 1 — Auth and workspace
- [ ] Users, workspaces, memberships, session auth, CSRF, rate limiting; atomic register and owner workspace creation.
- [ ] Landing, login/register, guarded app shell, overview empty state, profile and workspace settings.
- [ ] Validate privacy/terms content before public launch. Build landing based on DESIGN.md, using clearly marked previews until real screens exist.
- Gate: AC-01, AC-02 for existing resources; unauthorized requests denied; session survives reload, logout revokes it; layout checked at three widths.

## Phase 2 — Ideas and production
- [ ] Ideas CRUD, filters, pagination, archive/restore, conversion with idempotency and ownership tests.
- [ ] Content CRUD, board/list, transitions, checklist, version conflicts and activity log.
- [ ] Script editor and scene persistence, unsaved warning and retry. Update overview using real counters.
- Gate: AC-03, AC-04, AC-05; verify complete idea-to-ready workflow with refresh and error handling.

## Phase 3 — Calendar and publication
- [ ] Publication records, date/time validation and lifecycle, manual publish with URL/time, completion derivation, correction audit.
- [ ] Month/week/list views, schedule/reschedule/cancel drawer, timezone and overdue indicators. Different schedules per platform.
- [ ] Test concurrent changes, future/past constraints, boundary dates and tenant access.
- Gate: AC-06, AC-07; manual publication never implies an external upload.

## Phase 4 — Media and analytics
- [ ] Private file adapter, allowed MIME types, quota/size limits, auth downloads, upload progress, attach/detach, cleanup.
- [ ] Manual metric snapshots, history and accurate latest counts, filters and missing-value handling.
- [ ] Update overview and landing previews using actual app components with demo label.
- Gate: AC-08, AC-09, AC-10; file access and quota tests pass, metrics persist correctly.

## Phase 5 — MVP release readiness
- [ ] Full cross-tenant tests, accessibility keyboard paths, mobile/desktop visual check, performance profiling, error and recovery flows.
- [ ] Review dependencies, security headers, CSRF, upload safety, logging redaction, privacy, backup/restore and CI.
- [ ] End-to-end browser test: register → idea → convert → script → ready → schedule → manual publish → add metrics; second user cannot access data.
- [ ] Recruit 3–5 users for private pilot; document feedback and fix highest impact issues. Production deployment only with explicit user approval.
- Gate: AC-01 through AC-12, reproducible setup, no critical security defect; known limitations listed.

## Later (P1, only after MVP works)
- [ ] Team invitations and editor/viewer permissions; email reset/verification when mail available.
- [ ] Reminder jobs, AI drafting with provider and limits, script history, storage adapter for production.
- [ ] Official analytics integration per approved platform scope, consent and retention policy; keep manual alternative.

## Later (P2, separately approved)
- [ ] Platform admin with audit trail; billing and token quotas only after pricing/payment decisions.
- [ ] Auto-post only when platform review/audit and user consent permit; preview, confirmation, idempotent jobs, retries and real platform status.
- [ ] Advanced creative tools, FFmpeg, analytics, publishing approvals; validate actual user demand.

## Suggested commit sequence (do not commit without user request)
`chore: initialize creatorflow monorepo` → `feat: add workspace authentication` → `feat: implement idea and production workflow` → `feat: add content scripts and checklist` → `feat: add publication calendar` → `feat: add private media library` → `feat: record content performance` → `test: harden mvp flows`.
