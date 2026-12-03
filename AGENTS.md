# Sales CRM — AI Coding Agent Entry Point

This file is automatically loaded by Antigravity (`agy`) and compatible AI coding agents for all work in this repository. Keep it concise, accurate, and free of secrets.

## 1. Mandatory Session Startup Checklist

Before planning or editing any code for a new task, you MUST:

1. **Read this file (`AGENTS.md`)** in full.
2. **Read `.ai/MEMORY.md`** for verified stack, modules, paths, conventions, and critical invariants.
3. **Read `.ai/ARCHITECTURE.md`** for system components, database/API structure, auth flow, and integrations.
4. **Read `.ai/WORKFLOW.md`** and follow the 12-step development lifecycle.
5. **Check `.ai/tasks/current-task.md`** to see if there is an active task or open handoff notes.
6. **Read `.ai/DECISIONS.md`** when your task touches architecture, database schema, auth/permissions, or module boundaries.
7. **Inspect the actual source code** before modifying anything—never rely solely on older docs (e.g., `docs/PROJECT_FLOW.md`) or assumptions.

## 2. Core Engineering Rules

- **Verify against code first**: Search and read the actual files in `backend/` and `dashboard/` before making claims or edits.
- **Preserve working behavior**: Do not refactor unrelated modules, change existing API response envelopes (`{ success, data }` / `{ success: false, error: { message } }`), or break RBAC/audit/soft-delete conventions.
- **No `localStorage` for business data**: Business records (leads, deals, invoices, proposals, expenses, attendance, leaves, offer letters, etc.) must persist in PostgreSQL via Prisma and Express `/api/v1/*` routes. Only the auth session (`salesflow.session`) and UI preferences (e.g., sidebar collapse state) belong in `localStorage`.
- **Route & permission parity**: Whenever you add or change backend endpoints, keep `backend/src/app.ts`, `backend/prisma/seed/permission.seed.ts` (and module-level `ensure*Permissions()`), `dashboard/src/lib/endpoints.ts`, `dashboard/src/components/layout/Sidebar.tsx`, and `dashboard/src/App.tsx` aligned.
- **Prisma safety**: Note that `backend` uses Prisma 7 with `@prisma/adapter-pg` and `prisma.config.ts` against Neon PostgreSQL. Always run `npx prisma validate` and `npx prisma generate` after schema edits, and inspect/verify migrations before applying.
- **Build verification**: After backend edits run `cd backend && npm run build`; after frontend edits run `cd dashboard && npm run build` (and `npm run lint` when applicable). Report exact command results observed.
- **Security**: Never commit or document real credentials, `.env` values, JWT secrets, database URLs, or API tokens in `.ai/` or `AGENTS.md`.

## 3. Permanent Documentation Maintenance Rules

### Before Every New Task
- Load `AGENTS.md`, `.ai/MEMORY.md`, `.ai/ARCHITECTURE.md`, `.ai/WORKFLOW.md`, and `.ai/tasks/current-task.md`.
- Check `.ai/DECISIONS.md` when relevant.
- Verify referenced paths and behavior directly against source code.

### During Development
- Update `.ai/tasks/current-task.md` when meaningful progress, scope changes, or blockers occur.
- Record important reusable discoveries in `.ai/MEMORY.md` only after verifying them in code.
- Never document unverified assumptions as facts, and never modify unrelated documentation.

### After Completing a Task
Review each file and update only what changed:
- **`.ai/MEMORY.md`**: Update only when stable, reusable project knowledge changes (new modules, paths, constraints, or invariants). Do not turn it into a daily log.
- **`.ai/ARCHITECTURE.md`**: Update when components, module relationships, data flows, external integrations, or database topology change.
- **`.ai/DECISIONS.md`**: Append significant technical decisions with context, rationale, alternatives, and consequences. Never invent historical entries.
- **`.ai/WORKFLOW.md`**: Update only when development, build, or verification procedures change.
- **`AGENTS.md`**: Update only when permanent project-wide rules or startup/maintenance instructions change.
- **`.ai/tasks/current-task.md`**: Record implementation progress, modified files, exact verification/build results, and any pending issues. When the task is finished, archive a copy to `.ai/tasks/completed/YYYY-MM-DD-<slug>.md` (never overwrite historical records) and reset `.ai/tasks/current-task.md` to `READY FOR NEW TASK`.
- **`.ai/tasks/backlog.md`**: Add confirmed follow-ups or technical debt discovered during work.

## 4. Documentation Quality Standards

- Cite real repository file paths (`backend/...`, `dashboard/...`).
- Keep documents concise, factual, and non-duplicative (`AGENTS.md` is the rule entry point; `.ai/*` holds the detailed knowledge base).
- Clearly distinguish **implemented**, **incomplete**, and **planned** functionality.
- Never claim a feature, migration, or build passes unless executed and verified in the current session.
