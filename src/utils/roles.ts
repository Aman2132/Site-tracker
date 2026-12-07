import { Role } from '@/types/domain';

/** Superadmin gets everything an owner gets (firestore.rules isOwner() agrees). */
export function hasOwnerAccess(role: Role | undefined): boolean {
  return role === 'owner' || role === 'superadmin';
}

/** True only for the site supervisor role, which uses the field tabs plus Inventory. */
export function isSupervisorRole(role: Role | undefined): boolean {
  return role === 'supervisor';
}

/** Only supervisors may view, add, or edit inventory from the Android app. */
export function canManageInventoryInApp(role: Role | undefined): boolean {
  return role === 'supervisor';
}

export function roleLabel(role: Role): string {
  if (role === 'superadmin') return 'Superadmin';
  if (role === 'supervisor') return 'Supervisor';
  return role === 'owner' ? 'Owner' : 'Worker';
}
