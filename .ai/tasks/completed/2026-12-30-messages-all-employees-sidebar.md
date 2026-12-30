# Completed Task: Show All Employees in Messages Left Sidebar

- **Date**: 2026-12-30
- **Status**: COMPLETED
- **Objective**: List all active employees directly in the `/messages` left sidebar (WhatsApp-style) instead of only showing existing conversations, and rank search results across both chats and unstarted employees so the searched employee always appears at the top.

## Changes Made
- **Backend (`backend/src/modules/messages/message.service.ts`)**:
  - Updated `listConversations()` to remove the `take: 100` cap and expand the `search` filter to match peer `email`, `role.name`, `employeeProfile.employeeCode`, `employeeProfile.department.name`, and `employeeProfile.designation.name` in addition to `name` and message `body`.
- **Frontend (`dashboard/src/pages/messages/Messages.tsx`)**:
  - Updated `loadConversations()` to fetch `fetchMessagingOptions()` alongside `fetchConversations()` so the full active employee directory stays fresh on initial load, search, manual refresh, and polling, with a `listRequestSeqRef` guard against out-of-order responses, `settledSearch` tracking, and a `180ms` debounce on typed search queries.
  - Added an **All Employees** section below **Chats** in the left sidebar when not searching.
  - Added `getEmployeeMatchRank()` and `rankedSearchResults` so when searching, matching employees from both **Chats** and **All Employees** are combined and ranked at the top (exact name -> name prefix -> word prefix -> name substring -> employee code/email -> designation/department/role -> message-body-only matches below), and applied the same ranking to **New Chat** modal search (`filteredDirectUsers`).
  - Added `selectedPeer` state so clicking any unstarted employee opens the chat thread immediately and creates the `DIRECT` conversation on first message send (`startDirectConversation`), with automatic thread attachment if the peer sends a message during polling.
  - Updated `openDirectModal()` to always refresh `fetchMessagingOptions()` and increased the modal list height (`max-h-72`).

## Verification Results
- `cd backend && npm run build` — PASS (`prisma generate`, `tsc`, `postbuild`, exit code 0)
- Live DB check of `listConversations(1, { search })` — PASS (`""` -> 1, `"bav"` -> 1, `"VIS-01"` -> 1, `"DEVELOPER"` -> 1, `"nonexistent"` -> 0)
- `cd dashboard && npm run build` — PASS (`tsc -b && vite build`, 2654 modules transformed, exit code 0)
- `cd dashboard && npx oxlint src/pages/messages/Messages.tsx` — PASS (`0` errors, `2` pre-existing `set-state-in-effect` warnings)
