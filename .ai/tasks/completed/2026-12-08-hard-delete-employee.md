# Completed Task: Permanent Hard Delete for Employees

- **Completed Date**: 2026-12-08
- **Status**: COMPLETED
- **Objective**: Replace soft delete in `deleteUser()` with a transactional permanent delete that removes `User` and cascaded HR data from PostgreSQL, nulls optional links, and reassigns required CRM ownership/creator foreign keys to the deleting admin.

## Changes Implemented
- `backend/src/modules/users/user.service.ts`:
  - Updated `deleteUser(id, actorId)` to validate `actorId`, nullify optional references (`Team.managerId`, `HrDepartment.headUserId`, `EmployeeProfile.managerId`, `LeaveRequest.approvedById`, `Customer.ownerId`, `Lead.ownerId`, `Task.completedById`, `RevenueTarget.userId`, `AuditLog.actorId`, `FacebookSetting.defaultOwnerId`, `Proposal.approvedById`), delete `MeetingParticipant` rows for the user, reassign required CRM FKs (`Lead`, `LeadAssignment`, `Deal`, `DealStageHistory`, `Task`, `Activity`, `Meeting`, `Document`, `DocumentVersion`, `RevenueTarget`, `TargetChange`, `ImportBatch`, `Proposal`) to `actorId`, execute `tx.user.delete({ where: { id } })`, and clean up local uploaded avatar, ID card, and `EmployeeDocument` files.
- `dashboard/src/components/ui/UserDeleteDialog.tsx` & `dashboard/src/pages/users/Users.tsx`:
  - Updated confirmation modal copy and delete tooltip to reflect permanent deletion and CRM reassignment.
- `.ai/MEMORY.md`: Updated soft-delete note to reflect hard delete in `deleteUser()`.

## Verification Results
- `cd backend && npm run build`: Passed (exit code `0`).
- `cd dashboard && npm run build`: Passed (exit code `0`).
- `cd dashboard && npx oxlint src/components/ui/UserDeleteDialog.tsx src/pages/users/Users.tsx`: 0 errors, 1 pre-existing warning in `Users.tsx`.
