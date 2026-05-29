import { create } from "zustand";

type PendingByScope = Record<string, number>;

interface AppUiState {
  pendingByScope: PendingByScope;
  startOperation: (scope: string) => void;
  finishOperation: (scope: string) => void;
}

export const useAppUiStore = create<AppUiState>((set) => ({
  pendingByScope: {},
  startOperation: (scope) =>
    set((state) => ({
      pendingByScope: {
        ...state.pendingByScope,
        [scope]: (state.pendingByScope[scope] ?? 0) + 1,
      },
    })),
  finishOperation: (scope) =>
    set((state) => {
      const current = state.pendingByScope[scope] ?? 0;
      const next = { ...state.pendingByScope };
      if (current <= 1) {
        delete next[scope];
      } else {
        next[scope] = current - 1;
      }
      return { pendingByScope: next };
    }),
}));

export const appUiActions = {
  startOperation: (scope: string) => useAppUiStore.getState().startOperation(scope),
  finishOperation: (scope: string) => useAppUiStore.getState().finishOperation(scope),
};
