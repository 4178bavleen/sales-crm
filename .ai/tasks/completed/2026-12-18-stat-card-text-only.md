# Current Task

- **Task Title**: Remove icons and sparklines from global StatCard component
- **Objective**: Simplify all stat cards across the dashboard by removing icons and sparklines from `StatCard`, keeping only the text content (`label`, `value`, `subtext`) inside a clean card.
- **Status**: COMPLETED
- **Background**: User requested removing the strokes (sparklines and icons) from stat cards globally and keeping only text.
- **Scope**:
  - `dashboard/src/components/ui/StatCard.tsx`
- **Files / Modules Affected**: Frontend shared `StatCard` component (`dashboard/src/components/ui/StatCard.tsx`). No backend, Prisma, RBAC, API, or route changes.
- **Implementation Plan**:
  1. Remove icon rendering and `DynamicSparkline` rendering from `dashboard/src/components/ui/StatCard.tsx`.
  2. Keep `StatCardProps` backwards-compatible for existing callers while allowing `icon` to be optional.
  3. Verify with `cd dashboard && npm run build` and `npx oxlint src/components/ui/StatCard.tsx`.
- **Acceptance Criteria**:
  - [x] `StatCard` renders only text (`label`, `value`, and optional `subtext`) inside the card.
  - [x] No sparklines or icons appear on `StatCard` anywhere in the app.
  - [x] Frontend TypeScript/Vite build and targeted lint pass.
- **Progress Checklist**:
  - [x] Inspected `StatCard.tsx`, `DynamicSparkline.tsx`, and consumer pages.
  - [x] Updated `StatCard.tsx` to render only text content (`label`, `value`, `subtext`).
  - [x] Ran `npm run build` and targeted `oxlint` in `dashboard/`.
- **Testing Results**:
  - `cd dashboard && npm run build`: PASS (`tsc -b && vite build`, built in 4.26s; non-blocking Vite chunk-size warning).
  - `cd dashboard && npx oxlint src/components/ui/StatCard.tsx`: PASS (`Found 0 warnings and 0 errors`).
- **Pending Issues**: None.
- **Final Status**: COMPLETED
