'use client';

import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { MatchConditions, StumpVerseRoll, TeamCode } from '@/types/tournament';

export type RoomMode = 'all_time' | 'current_squads';
export type RoomStatus = 'waiting' | 'drafting' | 'face_off' | 'live_match' | 'completed';
export type RoomRole = 'host' | 'guest';

export interface OnlineRoomMeta {
  code: string;
  mode: RoomMode;
  status: RoomStatus;
  seed: number;
  hostId: string;
  hostName: string;
  guestId: string | null;
  guestName: string | null;
}

export type RoomBroadcastEvent =
  | { type: 'room_sync'; meta: OnlineRoomMeta }
  | { type: 'join_request'; guestId: string; guestName: string }
  | { type: 'start_draft'; meta: OnlineRoomMeta; initialRoll?: StumpVerseRoll | null }
  | {
      type: 'roll_update';
      slot: 1 | 2;
      pickIndex: number;
      roll: StumpVerseRoll | null;
      retriesByUser: Record<1 | 2, number>;
      senderId: string;
    }
  | {
      type: 'draft_pick';
      playerId: string;
      slot: 1 | 2;
      pickIndex: number;
      senderId: string;
    }
  | {
      type: 'match_ready';
      slot: 1 | 2;
      xiIds: string[];
      captainId: string | null;
      senderId: string;
    }
  | {
      type: 'start_1v1_match';
      matchSeed: number;
      hostXI: string[];
      hostCaptainId: string | null;
      guestXI: string[];
      guestCaptainId: string | null;
      venueId: string;
      venueName: string;
      conditions: MatchConditions;
      tossWinner: TeamCode;
      battingFirst: TeamCode;
      senderId: string;
    }
  | {
      type: 'rematch_request';
      kind: 'same_squads' | 'new_draft';
      senderName: string;
      senderId: string;
    }
  | {
      type: 'rematch_accept';
      kind: 'same_squads' | 'new_draft';
      matchSeed?: number;
      venueId?: string;
      venueName?: string;
      conditions?: MatchConditions;
      tossWinner?: TeamCode;
      battingFirst?: TeamCode;
      senderId: string;
    }
  | { type: 'leave_room'; role: RoomRole; clientId: string };

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
}

let supabaseSingleton: SupabaseClient | null = null;
function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      realtime: {
        params: { eventsPerSecond: 20 },
      },
    });
  }
  return supabaseSingleton;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function sanitizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'server';
  const key = 'iplverse_realtime_client_id';
  let id = window.sessionStorage.getItem(key);
  if (!id) {
    id = `c_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, id);
  }
  return id;
}

const LOCAL_ROOM_PREFIX = 'iplverse_local_room_';

export function saveLocalRoomSnapshot(meta: OnlineRoomMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${LOCAL_ROOM_PREFIX}${meta.code}`,
      JSON.stringify(meta)
    );
  } catch {
    // ignore storage errors
  }
}

export function loadLocalRoomSnapshot(code: string): OnlineRoomMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_ROOM_PREFIX}${code}`);
    return raw ? (JSON.parse(raw) as OnlineRoomMeta) : null;
  } catch {
    return null;
  }
}

export interface RoomConnection {
  mode: 'supabase' | 'local';
  send: (event: RoomBroadcastEvent) => Promise<void>;
  disconnect: () => Promise<void>;
}

export interface ConnectRoomOptions {
  code: string;
  clientId: string;
  role: RoomRole;
  nickname: string;
  onEvent: (event: RoomBroadcastEvent) => void;
  onPresenceChange?: (peers: Array<{ clientId: string; role: RoomRole; nickname: string }>) => void;
  onConnectionStatus?: (status: 'connected' | 'reconnecting' | 'disconnected') => void;
}

let activeGlobalConnection: RoomConnection | null = null;

export function connectToRoom(opts: ConnectRoomOptions): RoomConnection {
  if (activeGlobalConnection) {
    void activeGlobalConnection.disconnect();
    activeGlobalConnection = null;
  }

  let disposed = false;
  const supabase = getSupabaseClient();

  if (supabase) {
    const channelName = `room:${opts.code}`;
    const channel: RealtimeChannel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: opts.clientId },
      },
    });

    channel.on('broadcast', { event: 'room_event' }, ({ payload }) => {
      if (!disposed && payload) {
        opts.onEvent(payload as RoomBroadcastEvent);
      }
    });

    channel.on('presence', { event: 'sync' }, () => {
      if (disposed || !opts.onPresenceChange) return;
      const state = channel.presenceState<{
        clientId: string;
        role: RoomRole;
        nickname: string;
      }>();
      const peers = Object.values(state)
        .flat()
        .map((p) => ({
          clientId: p.clientId,
          role: p.role,
          nickname: p.nickname,
        }));
      opts.onPresenceChange(peers);
    });

    channel.subscribe(async (status) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        opts.onConnectionStatus?.('connected');
        await channel.track({
          clientId: opts.clientId,
          role: opts.role,
          nickname: opts.nickname,
        });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        opts.onConnectionStatus?.('reconnecting');
      } else if (status === 'CLOSED') {
        opts.onConnectionStatus?.('disconnected');
      }
    });

    const conn: RoomConnection = {
      mode: 'supabase',
      send: async (event) => {
        if (disposed) return;
        await channel.send({
          type: 'broadcast',
          event: 'room_event',
          payload: event,
        });
      },
      disconnect: async () => {
        if (disposed) return;
        disposed = true;
        if (activeGlobalConnection === conn) {
          activeGlobalConnection = null;
        }
        try {
          await channel.untrack();
        } catch {
          // ignore
        }
        await supabase.removeChannel(channel);
      },
    };
    activeGlobalConnection = conn;
    return conn;
  }

  // Graceful Local Fallback via BroadcastChannel (syncs across browser tabs)
  const bc =
    typeof window !== 'undefined' && 'BroadcastChannel' in window
      ? new BroadcastChannel(`room:${opts.code}`)
      : null;

  if (bc) {
    bc.onmessage = (msg) => {
      if (disposed) return;
      const data = msg.data as { senderId?: string; event?: RoomBroadcastEvent };
      if (!data?.event || data.senderId === opts.clientId) return;
      opts.onEvent(data.event);
    };
  }

  queueMicrotask(() => {
    if (!disposed) {
      opts.onConnectionStatus?.('connected');
    }
  });

  const conn: RoomConnection = {
    mode: 'local',
    send: async (event) => {
      if (disposed) return;
      if (
        event.type === 'room_sync' ||
        event.type === 'start_draft'
      ) {
        saveLocalRoomSnapshot(event.meta);
      }
      bc?.postMessage({ senderId: opts.clientId, event });
    },
    disconnect: async () => {
      if (disposed) return;
      disposed = true;
      if (activeGlobalConnection === conn) {
        activeGlobalConnection = null;
      }
      bc?.close();
    },
  };
  activeGlobalConnection = conn;
  return conn;
}
