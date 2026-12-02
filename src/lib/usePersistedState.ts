"use client";

import { useSyncExternalStore, useCallback } from "react";

// In-memory cache for stringified snapshots to avoid unnecessary re-renders
const memoryCache = new Map<string, string>();

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("local-storage-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("local-storage-change", callback);
  };
}

/**
 * A drop-in replacement for useState that persists to localStorage without
 * causing Next.js SSR hydration mismatches. Uses React's useSyncExternalStore.
 */
export function usePersistedState<T>(
  key: string,
  defaultValue: T
): [T, (val: T | ((prev: T) => T)) => void] {
  const defaultJson = JSON.stringify(defaultValue);

  const getSnapshot = () => {
    if (typeof window === "undefined") return defaultJson;
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) {
        if (!memoryCache.has(key) || memoryCache.get(key) !== stored) {
          memoryCache.set(key, stored);
        }
        return memoryCache.get(key)!;
      }
    } catch {
      // ignore
    }
    return defaultJson;
  };

  const getServerSnapshot = () => defaultJson;

  const rawValue = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  let state: T;
  try {
    state = JSON.parse(rawValue);
  } catch {
    state = defaultValue;
  }

  const setPersistedState = useCallback(
    (val: T | ((prev: T) => T)) => {
      if (typeof window === "undefined") return;
      try {
        const stored = localStorage.getItem(key);
        const current: T = stored !== null ? JSON.parse(stored) : defaultValue;
        const next = typeof val === "function" ? (val as (prev: T) => T)(current) : val;
        const nextJson = JSON.stringify(next);
        memoryCache.set(key, nextJson);
        localStorage.setItem(key, nextJson);
        window.dispatchEvent(new Event("local-storage-change"));
      } catch (e) {
        console.warn(`Failed to write localStorage key "${key}":`, e);
      }
    },
    [key, defaultValue]
  );

  return [state, setPersistedState];
}
