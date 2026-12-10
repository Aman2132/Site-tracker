import { PersonProfile } from '@/types/domain';
import {
  canEditSiteInventory,
  canManageInventoryInApp,
  hasOwnerAccess,
  isSupervisorRole,
  roleLabel,
} from '@/utils/roles';

describe('roles helpers', () => {
  it('grants delegated site editing without changing role and requires active assignment', () => {
    const worker: PersonProfile = {
      id: 'worker',
      name: 'Worker',
      role: 'Mason',
      color: 'blue',
      appRole: 'worker',
      siteIds: ['site'],
      inventoryEditSiteIds: ['site', 'other'],
    };
    expect(canEditSiteInventory(worker, 'site')).toBe(true);
    expect(canEditSiteInventory(worker, 'other')).toBe(false);
    expect(canEditSiteInventory({ ...worker, active: false }, 'site')).toBe(false);
    expect(canEditSiteInventory({ ...worker, inventoryEditSiteIds: [] }, 'site')).toBe(false);
    expect(canEditSiteInventory({ ...worker, appRole: 'supervisor', inventoryEditSiteIds: [] }, 'site')).toBe(
      true
    );
  });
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
