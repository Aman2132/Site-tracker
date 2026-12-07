import { canManageInventoryInApp, hasOwnerAccess, isSupervisorRole, roleLabel } from '@/utils/roles';

describe('roles helpers', () => {
  it('grants owner access only to owner and superadmin', () => {
    expect(hasOwnerAccess('owner')).toBe(true);
    expect(hasOwnerAccess('superadmin')).toBe(true);
    expect(hasOwnerAccess('supervisor')).toBe(false);
    expect(hasOwnerAccess('worker')).toBe(false);
    expect(hasOwnerAccess(undefined)).toBe(false);
  });

  it('restricts mobile inventory management strictly to supervisor', () => {
    expect(isSupervisorRole('supervisor')).toBe(true);
    expect(isSupervisorRole('worker')).toBe(false);
    expect(canManageInventoryInApp('supervisor')).toBe(true);
    expect(canManageInventoryInApp('worker')).toBe(false);
    expect(canManageInventoryInApp('owner')).toBe(false);
    expect(canManageInventoryInApp('superadmin')).toBe(false);
    expect(canManageInventoryInApp(undefined)).toBe(false);
  });

  it('formats human-readable role labels', () => {
    expect(roleLabel('superadmin')).toBe('Superadmin');
    expect(roleLabel('owner')).toBe('Owner');
    expect(roleLabel('supervisor')).toBe('Supervisor');
    expect(roleLabel('worker')).toBe('Worker');
  });
});
