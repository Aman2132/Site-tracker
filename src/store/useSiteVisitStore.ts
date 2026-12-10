import { create } from 'zustand';

interface State {
  byPerson: Record<string, Record<string, number>>;
  setVisits: (personId: string, visits: Record<string, number>) => void;
}
export const useSiteVisitStore = create<State>(set => ({
  byPerson: {},
  setVisits: (personId, visits) => set(state => ({ byPerson: { ...state.byPerson, [personId]: visits } })),
}));
