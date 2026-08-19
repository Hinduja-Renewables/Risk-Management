import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';

const RealtimeContext = createContext(null);

const HEARTBEAT_MS = 25000;   // shorter than nginx's 300s idle timeout, by a lot
const PONG_TIMEOUT_MS = 10000;
const MAX_BACKOFF_MS = 15000;
const BURST_MS = 250;         // collapse a flurry of events into one refetch

const socketUrl = () => {
  const base = import.meta.env.VITE_API_URL || window.location.origin;
  const url = new URL(base, window.location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = '/ws/live/';
  url.search = '';
  url.hash = '';
  return url.toString();
};

export const RealtimeProvider = ({ children }) => {
  const { user } = useAuth();
  const userId = user?.user?.id ?? user?.id ?? null;

  // 'connecting' is the pre-first-connection state and never counts as a drop,
  // so a fresh page load doesn't immediately refetch what it just fetched.
  const [status, setStatus] = useState('connecting');

  const listeners = useRef(new Set());

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  useEffect(() => {
    if (!userId) return undefined;

    let stopped = false;
    let socket = null;
    let attempt = 0;
    let heartbeat = null;
    let pongTimer = null;
    let retryTimer = null;

    const clearTimers = () => {
      clearInterval(heartbeat);
      clearTimeout(pongTimer);
    };

    const open = () => {
      if (stopped) return;
      const ws = new WebSocket(socketUrl());
      socket = ws;

      ws.onopen = () => {
        if (ws !== socket) return;
        attempt = 0;
        setStatus('live');
        heartbeat = setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return;
          ws.send('ping');
          // A TCP connection dropped by a proxy or a sleeping laptop stays
          // "open" to the browser. No pong means it is a zombie: kill it.
          clearTimeout(pongTimer);
          pongTimer = setTimeout(() => ws.close(), PONG_TIMEOUT_MS);
        }, HEARTBEAT_MS);
      };

      ws.onmessage = (message) => {
        if (message.data === 'pong') {
          clearTimeout(pongTimer);
          return;
        }
        let event;
        try {
          event = JSON.parse(message.data);
        } catch {
          return;
        }
        if (!event?.resource || event.resource.startsWith('__')) return;
        // Delivered straight to subscribers rather than through state, so an
        // event only re-renders the pages that asked for it.
        listeners.current.forEach((fn) => fn(event));
      };

      ws.onerror = () => ws.close();

      ws.onclose = () => {
        // Ignore the death rattle of a socket we already replaced.
        if (stopped || ws !== socket) return;
        clearTimers();
        setStatus('offline');
        attempt += 1;
        const backoff = Math.min(MAX_BACKOFF_MS, 500 * 2 ** (attempt - 1));
        retryTimer = setTimeout(open, backoff * (0.7 + Math.random() * 0.6));
      };
    };

    // Waking from sleep or regaining network shouldn't wait out the backoff.
    const wake = () => {
      if (stopped || document.visibilityState === 'hidden') return;
      const state = socket?.readyState;
      if (state === WebSocket.OPEN || state === WebSocket.CONNECTING) return;
      clearTimeout(retryTimer);
      attempt = 0;
      open();
    };

    open();
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);

    return () => {
      stopped = true;
      clearTimers();
      clearTimeout(retryTimer);
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      socket?.close();
    };
  }, [userId]);

  const value = useMemo(() => ({ status, subscribe, userId }), [status, subscribe, userId]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
};

// Rendering a page outside the provider (tests, isolated stories) should cost it
// live updates, not blow it up -- so it degrades to the polling this replaced.
const NO_PROVIDER = Object.freeze({
  status: 'idle',
  subscribe: () => () => {},
  userId: null,
});

export const useRealtime = () => useContext(RealtimeContext) || NO_PROVIDER;

/**
 * Run `handler(events)` whenever any of `resources` changes server-side.
 *
 * `events` is the batch that triggered it, and is empty for the resync passes
 * (reconnect, or the polling fallback while the socket is down) -- so a handler
 * that only wants to react to somebody else's edit should check for that.
 */
export const useLiveRefresh = (resources, handler, { fallbackMs = 45000 } = {}) => {
  const { subscribe, status } = useRealtime();
  const key = [].concat(resources).join(',');

  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const wanted = new Set(key.split(','));
    let timer = null;
    let batch = [];

    const flush = () => {
      timer = null;
      const events = batch;
      batch = [];
      handlerRef.current(events);
    };

    const unsubscribe = subscribe((event) => {
      if (!wanted.has(event.resource)) return;
      batch.push(event);
      if (!timer) timer = setTimeout(flush, BURST_MS);
    });

    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [key, subscribe]);

  const previous = useRef(status);
  useEffect(() => {
    const was = previous.current;
    previous.current = status;

    if (status === 'live') {
      // Anything that happened while we were disconnected was missed.
      if (was === 'offline') handlerRef.current([]);
      return undefined;
    }
    // Socket is down: degrade to the polling this replaced rather than go stale.
    const id = setInterval(() => handlerRef.current([]), fallbackMs);
    return () => clearInterval(id);
  }, [status, fallbackMs]);
};

/** True when the event came from somebody else -- worth announcing/highlighting. */
export const isRemote = (event, userId) =>
  Boolean(event?.actor_id) && String(event.actor_id) !== String(userId);
