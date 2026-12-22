"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const STORAGE_EVENT = "ddo-local-storage-change";

function subscribeToKey(key: string, callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === key) {
      callback();
    }
  };
  const onCustom = (e: Event) => {
    const custom = e as CustomEvent<{ key: string }>;
    if (!custom.detail || custom.detail.key === key) {
      callback();
    }
  };

  window.addEventListener("storage", onStorage);
  window.addEventListener(STORAGE_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STORAGE_EVENT, onCustom);
  };
}

export function useLocalStorage<T>(key: string, initialValue: T) {
  const serializedDefault = useMemo(
    () => JSON.stringify(initialValue) ?? "null",
    [initialValue]
  );
  const fallbackValue = useMemo(
    () =>
      initialValue === undefined
        ? initialValue
        : (JSON.parse(serializedDefault) as T),
    [initialValue, serializedDefault]
  );

  const rawSnapshot = useSyncExternalStore(
    (onStoreChange) => subscribeToKey(key, onStoreChange),
    () => {
      try {
        return window.localStorage.getItem(key) ?? serializedDefault;
      } catch {
        return serializedDefault;
      }
    },
    () => serializedDefault
  );

  const isHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const storedValue = useMemo<T>(() => {
    try {
      return JSON.parse(rawSnapshot) as T;
    } catch {
      return fallbackValue;
    }
  }, [rawSnapshot, fallbackValue]);

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      let current = fallbackValue;
      try {
        const existing = window.localStorage.getItem(key);
        if (existing !== null) {
          current = JSON.parse(existing) as T;
        }
      } catch {
        current = fallbackValue;
      }

      const nextValue = value instanceof Function ? value(current) : value;
      try {
        window.localStorage.setItem(key, JSON.stringify(nextValue));
        window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { key } }));
      } catch {
        // Ignore storage write errors in restricted contexts
      }
    },
    [fallbackValue, key]
  );

  return [storedValue, setValue, isHydrated] as const;
}
