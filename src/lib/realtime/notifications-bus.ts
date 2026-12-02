import { Client } from "pg";
import { getDbConfig } from "@/lib/db/env";

export const NOTIFICATION_PG_CHANNEL = "devquest_notifications";

export interface NotificationPushEvent {
  user_id: string;
  notification_id?: string;
  event_type: string;
  title?: string;
  created_at: string;
}

type ListenerFn = (event: NotificationPushEvent) => void;

interface BusState {
  subscribers: Map<string, Set<ListenerFn>>;
  pgClient: Client | null;
  connecting: Promise<void> | null;
}

const globalForBus = globalThis as unknown as { __devquestNotificationBus?: BusState };

function getBusState(): BusState {
  if (!globalForBus.__devquestNotificationBus) {
    globalForBus.__devquestNotificationBus = {
      subscribers: new Map(),
      pgClient: null,
      connecting: null,
    };
  }
  return globalForBus.__devquestNotificationBus;
}

/**
 * Dispatches a notification payload to all active local SSE subscribers for the target userId.
 */
export function dispatchNotificationEvent(event: NotificationPushEvent): void {
  const state = getBusState();
  const listeners = state.subscribers.get(event.user_id);
  if (!listeners) return;
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual closed stream listener errors
    }
  }
}

/**
 * Ensures a single dedicated PostgreSQL LISTEN client is connected for realtime SSE fan-out.
 */
export async function ensurePgNotificationListener(connectionString?: string): Promise<void> {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: PG notification listener cannot run in browser.");
  }

  const state = getBusState();
  if (state.pgClient) {
    return;
  }
  if (state.connecting) {
    return state.connecting;
  }

  state.connecting = (async () => {
    const connStr = connectionString ?? getDbConfig().databaseUrl;
    const client = new Client({ connectionString: connStr });

    client.on("notification", (msg) => {
      if (msg.channel !== NOTIFICATION_PG_CHANNEL || !msg.payload) return;
      try {
        const parsed = JSON.parse(msg.payload) as NotificationPushEvent;
        if (parsed && typeof parsed.user_id === "string") {
          dispatchNotificationEvent(parsed);
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    client.on("error", () => {
      state.pgClient = null;
    });

    client.on("end", () => {
      state.pgClient = null;
    });

    await client.connect();
    await client.query(`LISTEN ${NOTIFICATION_PG_CHANNEL}`);
    state.pgClient = client;
  })();

  try {
    await state.connecting;
  } finally {
    state.connecting = null;
  }
}

/**
 * Subscribes a user-scoped SSE callback to PostgreSQL LISTEN/NOTIFY events.
 */
export async function subscribeUserNotifications(
  userId: string,
  listener: ListenerFn,
  connectionString?: string
): Promise<() => void> {
  await ensurePgNotificationListener(connectionString);
  const state = getBusState();

  let set = state.subscribers.get(userId);
  if (!set) {
    set = new Set();
    state.subscribers.set(userId, set);
  }
  set.add(listener);

  return () => {
    const current = state.subscribers.get(userId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      state.subscribers.delete(userId);
    }
  };
}

/**
 * Closes the PostgreSQL LISTEN client and clears subscribers (used in tests/shutdown).
 */
export async function closeNotificationListener(): Promise<void> {
  const state = getBusState();
  state.subscribers.clear();
  if (state.pgClient) {
    const client = state.pgClient;
    state.pgClient = null;
    await client.end().catch(() => {});
  }
}
