"use client";

import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";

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
  const initialRef = useRef(initialValue);
  const serializedDefault = useMemo(
    () => JSON.stringify(initialRef.current),
    []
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
      return initialRef.current;
    }
  }, [rawSnapshot]);

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      let current = initialRef.current;
      try {
        const existing = window.localStorage.getItem(key);
        if (existing !== null) {
          current = JSON.parse(existing) as T;
        }
      } catch {
        current = initialRef.current;
      }

      const nextValue = value instanceof Function ? value(current) : value;
      try {
        window.localStorage.setItem(key, JSON.stringify(nextValue));
        window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { key } }));
      } catch {
        // Ignore storage write errors in restricted contexts
      }
    },
    [key]
  );

  return [storedValue, setValue, isHydrated] as const;
}
