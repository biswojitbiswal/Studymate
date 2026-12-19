"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { outboxKey } from "@/lib/study-assistant.mjs";

export const useAssistantOutbox = create(
  persist(
    (set) => ({
      entries: {},
      put: (entry) =>
        set((state) => ({
          entries: {
            ...state.entries,
            [outboxKey(entry.userId, entry.conversationId)]: entry,
          },
        })),
      patch: (userId, conversationId, changes, requestId) =>
        set((state) => {
          const key = outboxKey(userId, conversationId);
          return state.entries[key] &&
            (!requestId || state.entries[key].requestId === requestId)
            ? {
                entries: {
                  ...state.entries,
                  [key]: { ...state.entries[key], ...changes },
                },
              }
            : state;
        }),
      remove: (userId, conversationId, requestId) =>
        set((state) => {
          if (
            requestId &&
            state.entries[outboxKey(userId, conversationId)]?.requestId !==
              requestId
          )
            return state;
          const entries = { ...state.entries };
          delete entries[outboxKey(userId, conversationId)];
          return { entries };
        }),
    }),
    {
      name: "studynest-assistant-outbox-v1",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ entries: state.entries }),
      skipHydration: true,
    },
  ),
);
