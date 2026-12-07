import { create } from 'zustand';

import { InventoryEntry, SiteInventoryAllocation } from '@/types/domain';

interface InventoryState {
  /** Legacy deliveries at my sites as the server has them. */
  entries: InventoryEntry[];
  /** Saved on the phone, not yet confirmed by the server. */
  outbox: InventoryEntry[];
  /** False until the first server answer (or failure). */
  loaded: boolean;
  /** Admin-allocated stock at my sites (`siteInventory`). */
  allocations: SiteInventoryAllocation[];
  allocationsLoaded: boolean;
  setEntries: (entries: InventoryEntry[]) => void;
  setOutbox: (outbox: InventoryEntry[]) => void;
  setLoaded: (loaded: boolean) => void;
  setAllocations: (allocations: SiteInventoryAllocation[]) => void;
  setAllocationsLoaded: (loaded: boolean) => void;
}

export const useInventoryStore = create<InventoryState>(set => ({
  entries: [],
  outbox: [],
  loaded: false,
  allocations: [],
  allocationsLoaded: false,
  setEntries: entries => set({ entries }),
  setOutbox: outbox => set({ outbox }),
  setLoaded: loaded => set({ loaded }),
  setAllocations: allocations => set({ allocations }),
  setAllocationsLoaded: allocationsLoaded => set({ allocationsLoaded }),
}));
