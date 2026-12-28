'use client';

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

type FabContextValue = {
  fabAction: (() => void) | null;
  registerFabAction: (fn: () => void) => void;
  clearFabAction: () => void;
  /** A rule the Recurring page should open its sheet for: an id, or `new`. */
  ruleRequest: string | null;
  requestRule: (id: string | null) => void;
};

const FabContext = createContext<FabContextValue | null>(null);

export function FabProvider({ children }: { children: ReactNode }) {
  const [fabAction, setFabAction] = useState<(() => void) | null>(null);

  // Held here because the asker (the tab bar) is on another page when it asks.
  const [ruleRequest, requestRule] = useState<string | null>(null);

  const registerFabAction = useCallback((fn: () => void) => {
    setFabAction(() => fn);
  }, []);

  const clearFabAction = useCallback(() => {
    setFabAction(null);
  }, []);

  return (
    <FabContext.Provider value={{ fabAction, registerFabAction, clearFabAction, ruleRequest, requestRule }}>
      {children}
    </FabContext.Provider>
  );
}

export function useFabContext() {
  const ctx = useContext(FabContext);
  if (!ctx) throw new Error('useFabContext must be used within FabProvider');
  return ctx;
}
