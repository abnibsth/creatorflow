"use client";

import { createContext, useContext } from "react";

export type QuickCreateMode = "content" | "idea";

export interface WorkspaceActionsContextValue {
  canEdit: boolean;
  openQuickCreate: (mode?: QuickCreateMode) => void;
  openGlobalSearch: () => void;
}

const WorkspaceActionsContext = createContext<WorkspaceActionsContextValue | null>(
  null,
);

export const WorkspaceActionsProvider = WorkspaceActionsContext.Provider;

export function useWorkspaceActions(): WorkspaceActionsContextValue {
  const ctx = useContext(WorkspaceActionsContext);
  if (!ctx) {
    return {
      canEdit: false,
      openQuickCreate: () => undefined,
      openGlobalSearch: () => undefined,
    };
  }
  return ctx;
}
