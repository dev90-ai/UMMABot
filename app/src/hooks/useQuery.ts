import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { AppError, toAppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { toast } from '@/lib/toast';

/**
 * Minimal stale-while-revalidate cache.
 * - Data is cached in memory by key and shared between screens.
 * - Stale data is shown instantly while a background refetch runs.
 * - Mutations call `invalidate(prefix)` so dependent screens refresh.
 * Private data is kept in memory only and cleared on sign-out (`clearQueryCache`).
 */

interface Entry {
  data?: unknown;
  error?: AppError;
  updatedAt: number;
  inflight?: Promise<unknown>;
  fetcher?: () => Promise<unknown>;
  listeners: Set<() => void>;
}

const cache = new Map<string, Entry>();

function entry(key: string): Entry {
  let e = cache.get(key);
  if (!e) {
    e = { updatedAt: 0, listeners: new Set() };
    cache.set(key, e);
  }
  return e;
}

function emit(e: Entry) {
  e.listeners.forEach((l) => l());
}

async function run(key: string, fetcher: () => Promise<unknown>) {
  const e = entry(key);
  if (e.inflight) return e.inflight;
  e.fetcher = fetcher;
  e.inflight = fetcher()
    .then((data) => {
      e.data = data;
      e.error = undefined;
      e.updatedAt = Date.now();
      return data;
    })
    .catch((err) => {
      e.error = toAppError(err);
      if (e.error.code !== 'auth') logger.warn('query.failed', { key: key.split(':')[0], code: e.error.code });
    })
    .finally(() => {
      e.inflight = undefined;
      emit(e);
    });
  emit(e);
  return e.inflight;
}

export function invalidate(...prefixes: string[]) {
  for (const [key, e] of cache) {
    if (prefixes.some((p) => key === p || key.startsWith(p + ':'))) {
      e.updatedAt = 0;
      if (e.listeners.size && e.fetcher) void run(key, e.fetcher);
    }
  }
}

export function setQueryData<T>(key: string, updater: (prev: T | undefined) => T) {
  const e = entry(key);
  e.data = updater(e.data as T | undefined);
  e.updatedAt = Date.now();
  emit(e);
}

export function clearQueryCache() {
  cache.clear();
}

export function useQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  opts: { staleMs?: number; refetchOnFocus?: boolean } = {},
) {
  const { staleMs = 30_000, refetchOnFocus = true } = opts;
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const [, force] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!key) return;
    const e = entry(key);
    const listener = () => force((n) => n + 1);
    e.listeners.add(listener);
    if (Date.now() - e.updatedAt > staleMs) void run(key, () => fetcherRef.current());
    return () => {
      e.listeners.delete(listener);
    };
  }, [key, staleMs]);

  useFocusEffect(
    useCallback(() => {
      if (!key || !refetchOnFocus) return;
      const e = entry(key);
      if (e.updatedAt && Date.now() - e.updatedAt > staleMs) void run(key, () => fetcherRef.current());
    }, [key, refetchOnFocus, staleMs]),
  );

  const refetch = useCallback(async () => {
    if (!key) return;
    setRefreshing(true);
    entry(key).updatedAt = 0;
    await run(key, () => fetcherRef.current());
    setRefreshing(false);
  }, [key]);

  const e = key ? cache.get(key) : undefined;
  return {
    data: e?.data as T | undefined,
    error: e?.error,
    loading: !!key && !e?.updatedAt && !e?.error,
    fetching: !!e?.inflight,
    refreshing,
    refetch,
  };
}

/** Wraps an async action with loading/error state. */
export function useMutation<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  opts: { toastErrors?: boolean } = {},
) {
  const { toastErrors = true } = opts;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const mutate = useCallback(async (...args: A): Promise<R | undefined> => {
    setLoading(true);
    setError(null);
    try {
      return await fnRef.current(...args);
    } catch (err) {
      const appErr = toAppError(err);
      if (mounted.current) setError(appErr);
      // Field-level validation errors are shown inline; everything else as a toast.
      if (toastErrors && !(appErr.code === 'validation' && appErr.fieldErrors && Object.keys(appErr.fieldErrors).length > 0)) {
        toast.error(appErr.message);
      }
      return undefined;
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [toastErrors]);

  return { mutate, loading, error, setError };
}
