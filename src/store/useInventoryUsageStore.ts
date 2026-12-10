import { create } from 'zustand';

import { InventoryUsageState } from '@/types/domain';

interface State {
  byPerson: Record<string, InventoryUsageState>;
  captureFor: string | null;
  setData: (personId: string, data: InventoryUsageState) => void;
  setCaptureFor: (personId: string | null) => void;
}

export const useInventoryUsageStore = create<State>(set => ({
  byPerson: {},
  captureFor: null,
  setData: (personId, data) => set(state => ({ byPerson: { ...state.byPerson, [personId]: data } })),
  setCaptureFor: captureFor => set({ captureFor }),
}));
