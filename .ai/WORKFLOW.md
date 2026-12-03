# AI Development Workflow

All AI coding agents working in this repository must follow this 12-step lifecycle. Do not rewrite existing working architecture unnecessarily.

## Mandatory 12-Step Lifecycle

1. **Understand the task**: Restate the user's goal, constraints, and expected behavior. Ask concise clarifying questions only if requirements are genuinely ambiguous.
2. **Read relevant documentation**: Review `AGENTS.md`, `.ai/MEMORY.md`, `.ai/ARCHITECTURE.md`, `.ai/tasks/current-task.md`, and relevant entries in `.ai/DECISIONS.md`.
3. **Investigate existing implementation**: Locate and read the actual source files (`backend/src/...`, `dashboard/src/...`, `backend/prisma/schema.prisma`) before proposing changes.
4. **Identify affected files and dependencies**: List every schema model, migration, API route, permission code, frontend endpoint, route guard, and UI page impacted.
5. **Create an implementation plan**: Break the work into small, ordered, verifiable steps (schema -> backend -> frontend -> verification) and record it in `.ai/tasks/current-task.md` when working on a non-trivial task.
6. **Identify risks and backward-compatibility requirements**: Check for breaking API payload changes, existing database rows/migrations, RBAC permission gaps, soft-delete filters (`deletedAt: null`), and Vercel/serverless constraints.
7. **Ask for approval before significant or risky changes**: Request explicit user confirmation before destructive DB migrations, dropping columns/tables, altering auth/permission models, or large cross-module refactors.
8. **Implement in small controlled steps**:
   - Follow existing module structure (`*.validation.ts`, `*.service.ts`, `*.controller.ts`, `*.routes.ts`).
   - Keep `backend/src/app.ts`, `backend/prisma/seed/permission.seed.ts`, `dashboard/src/lib/endpoints.ts`, `dashboard/src/components/layout/Sidebar.tsx`, and `dashboard/src/App.tsx` synchronized.
   - Update `.ai/tasks/current-task.md` as progress occurs.
9. **Run relevant tests and builds**:
   - Backend schema changes: `cd backend && npx prisma validate && npx prisma generate` (and `npx prisma migrate deploy` when applying a verified migration).
   - Backend build: `cd backend && npm run build`.
   - Frontend build & lint: `cd dashboard && npm run build` and `cd dashboard && npm run lint`.
   - Note: `backend/npm test` is currently a placeholder stub; run targeted verification scripts or checks for new endpoints/queries when needed.
10. **Review the code changes**: Check `git status` / `git diff` for accidental edits, missing error handling, hardcoded secrets, or `localStorage` misuse for business entities.
11. **Update relevant documentation**:
    - Update `.ai/MEMORY.md` only if stable, reusable project facts changed.
    - Update `.ai/ARCHITECTURE.md` if modules, data flows, schema topology, or integrations changed.
    - Append to `.ai/DECISIONS.md` if a significant architectural/technical decision was made.
    - Update `.ai/tasks/current-task.md` with files changed, verification results, and pending issues; on completion, archive it to `.ai/tasks/completed/YYYY-MM-DD-<slug>.md` and reset `.ai/tasks/current-task.md` to `READY FOR NEW TASK`.
12. **Provide a final implementation report**: Summarize only verified changes, real file paths, and observed build/command outputs. Clearly note any unverified areas or manual follow-up steps.
