'use client';

import { create } from 'zustand';
import currentSquadsData from '@/data/currentSquads.json';
import playersData from '@/data/players.json';
import { ACTIVE_FRANCHISES, build12TeamMap } from '@/data/franchises';
import { ActiveFranchiseCode, PlayerSeason } from '@/types/player';
import {
  DifficultyMode,
  DraftMode,
  EraFilter,
  ExpansionTeamConfig,
  FranchiseInfo,
  MatchConditions,
  MatchTactic,
  PlayerSeasonAccumulator,
  ResultMode,
  ScheduledMatch,
  SeasonHistoryEntry,
  StumpVerseRoll,
  TeamCode,
  TeamRoster,
  TurnPace,
} from '@/types/tournament';
import {
  connectToRoom,
  generateRoomCode,
  getOrCreateClientId,
  loadLocalRoomSnapshot,
  OnlineRoomMeta,
  RoomBroadcastEvent,
  RoomConnection,
  RoomMode,
  RoomRole,
  sanitizeRoomCode,
  saveLocalRoomSnapshot,
} from '@/lib/realtime/roomClient';
import { createSeededRng } from '@/lib/engine/simulate';
import {
  autoSelectBestXI,
  canDraftPlayer,
  filterPlayersByEra,
  getSnakeDraftTeam,
  MAX_ROLLS_PER_PICK,
  pickBestAIPlayer,
  rollStumpVerse,
} from '@/lib/engine/draft';
import {
  createLiveMatchState,
  LiveMatchState,
  simulateToMatchEnd,
  stepBall,
  stepOver,
  triggerImpactSub,
  updateAccumulatorsFromMatch,
} from '@/lib/engine/matchSim';
import {
  generateFinalMatch,
  generateInitialPlayoffs,
  generateLeagueSchedule,
  generateQualifier2,
} from '@/lib/engine/schedule';
import { computeStandings } from '@/lib/engine/standings';

export type GamePhase =
  | 'setup'
  | 'rooms'
  | 'free_mode'
  | 'quick_match'
  | 'draft'
  | 'xi_builder'
  | 'season'
  | 'table'
  | 'playoffs'
  | 'awards';

export const TOTAL_DRAFT_PICKS = 30; // 15 rounds x 2 user expansion teams

const ALL_PLAYERS = playersData as PlayerSeason[];
const CURRENT_SQUADS = currentSquadsData as Record<
  ActiveFranchiseCode,
  PlayerSeason[]
>;
const PLAYER_MAP: Record<string, PlayerSeason> = Object.fromEntries([
  ...ALL_PLAYERS.map((p) => [p.id, p]),
  ...Object.values(CURRENT_SQUADS)
    .flat()
    .map((p) => [p.id, p]),
]);

export const ALL_DECK_KEYS: string[] = Array.from(
  new Set(ALL_PLAYERS.map((p) => `${p.franchiseCode}_${p.season}`))
).sort((a, b) => {
  const [fa, sa] = a.split('_');
  const [fb, sb] = b.split('_');
  if (sb !== sa) return Number(sb) - Number(sa);
  return fa.localeCompare(fb);
});

const HISTORY_STORAGE_KEY = 'stumpipl_12team_history_v1';

function loadHistory(): SeasonHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SeasonHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(entries: SeasonHistoryEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

export interface OnlineFaceOffState {
  venueId: string;
  venueName: string;
  conditions: MatchConditions;
  hostReady: boolean;
  guestReady: boolean;
  rematchInvite: {
    kind: 'same_squads' | 'new_draft';
    fromName: string;
  } | null;
}

export interface OnlineRoomSession {
  code: string;
  role: RoomRole;
  mySlot: 1 | 2;
  clientId: string;
  meta: OnlineRoomMeta;
  transportMode: 'supabase' | 'local';
  connectionStatus: 'connected' | 'reconnecting' | 'disconnected';
  opponentOnline: boolean;
  error?: string | null;
}

let activeRoomConnection: RoomConnection | null = null;
let joinRetryInterval: ReturnType<typeof setInterval> | null = null;

function clearJoinRetry(): void {
  if (joinRetryInterval) {
    clearInterval(joinRetryInterval);
    joinRetryInterval = null;
  }
}

function makeTeamCodeFromName(name: string, fallback: string): string {
  const clean = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length >= 3) return clean.slice(0, 3);
  if (clean.length > 0) return (clean + fallback).slice(0, 3);
  return fallback;
}

export interface RoomConfig {
  user1: ExpansionTeamConfig;
  user2: ExpansionTeamConfig;
  userFranchise: TeamCode; // user1.code
  draftMode: DraftMode;
  difficulty: DifficultyMode;
  resultMode: ResultMode;
  eraFilter: EraFilter;
  singleSeason: number;
  blindRatings: boolean;
  turnPace: TurnPace;
  seed: number;
}

export interface GameState {
  roomId: string;
  phase: GamePhase;
  config: RoomConfig;
  isPaused: boolean;
  customDeckKeys: string[];

  // 2-User Draft state (50 picks total)
  draftOrder: TeamCode[]; // [user1.code, user2.code]
  currentPickIndex: number; // 0..49
  rosters: Record<TeamCode, TeamRoster>; // 10 AI real teams + 2 user expansion teams
  draftedPlayerKeys: string[]; // shared lock between User 1 and User 2 only
  stumpVerseRollByUser: Record<1 | 2, StumpVerseRoll | null>;
  retriesByUser: Record<1 | 2, number>;

  // XI Prep & Tactics state
  activePrepSlot: 1 | 2;
  prepQueueSlots: Array<1 | 2>;
  userTactics: Record<TeamCode, MatchTactic>;

  // Season state
  schedule: ScheduledMatch[];
  accumulators: Record<string, PlayerSeasonAccumulator>;
  liveMatch: LiveMatchState | null;
  quickLiveMatch: LiveMatchState | null;
  pendingMatchId: string | null;
  seasonHistory: SeasonHistoryEntry[];

  // Online Multiplayer Room state
  onlineRoom: OnlineRoomSession | null;
  onlineFaceOff: OnlineFaceOffState | null;
  onlineMatchLive: LiveMatchState | null;
  pendingRoomCode: string | null;

  // Helpers
  getTeamMap: () => Record<TeamCode, FranchiseInfo>;
  getActiveDraftSlot: () => 1 | 2;

  // Navigation & Setup
  setPhase: (phase: GamePhase) => void;
  setDifficulty: (difficulty: DifficultyMode) => void;
  setResultMode: (mode: ResultMode) => void;
  updateExpansionTeam: (
    slot: 1 | 2,
    patch: Partial<ExpansionTeamConfig>
  ) => void;
  setCustomDeckKeys: (keys: string[]) => void;
  toggleDeckKey: (key: string) => void;
  startNewDraft: (partial?: Partial<RoomConfig>) => void;
  setBlindRatings: (val: boolean) => void;
  togglePause: () => void;

  // Draft actions
  getEligiblePool: () => PlayerSeason[];
  draftPlayer: (playerId: string) => { ok: boolean; reason?: string };
  autoDraftRemaining: () => void;
  rollForTurn: () => void;
  rerollStumpVerse: () => void;
  toggleHoldFranchise: () => void;
  toggleHoldSeason: () => void;

  // XI Builder & Head-to-Head Prep
  updateStartingXI: (franchise: TeamCode, xiIds: string[]) => void;
  toggleImpactSub: (franchise: TeamCode, playerId: string) => void;
  setCaptain: (franchise: TeamCode, playerId: string) => void;
  setUserTactic: (franchise: TeamCode, tactic: MatchTactic) => void;
  autoFillXI: (franchise: TeamCode) => void;
  advancePrepOrStart: () => void;
  selectMatchForPrep: (matchId: string) => void;

  // Quick Match (isolated from season/draft state)
  launchQuickMatch: (params: {
    match: ScheduledMatch;
    rosters: Record<TeamCode, TeamRoster>;
    tactics: Record<TeamCode, MatchTactic>;
    instant: boolean;
    forceBatFirst?: TeamCode;
  }) => void;
  closeQuickMatch: () => void;

  // Season & Live Match
  openLiveMatch: (matchId: string) => void;
  closeLiveMatch: () => void;
  stepLiveBall: () => void;
  stepLiveOver: () => void;
  finishLiveMatch: () => void;
  setLiveTactic: (team: TeamCode, tactic: MatchTactic) => void;
  applyLiveImpactSub: (
    team: TeamCode,
    inId: string,
    outId: string
  ) => { ok: boolean; reason?: string };
  simNextMatchday: () => void;
  simToPlayoffs: () => void;
  simNextPlayoffMatch: () => void;
  resetToLobby: () => void;

  // Online Room actions
  setPendingRoomCode: (code: string | null) => void;
  createOnlineRoom: (hostName: string, mode: RoomMode) => void;
  joinOnlineRoom: (guestName: string, rawCode: string) => void;
  startOnlineDraft: () => void;
  setOnlineFaceOffVenue: (venueId: string) => void;
  syncOnlineXIReady: () => void;
  startOnline1v1Match: (venueId?: string) => void;
  closeOnlineMatch: () => void;
  requestOnlineRematch: (kind: 'same_squads' | 'new_draft') => void;
  acceptOnlineRematch: () => void;
  declineOnlineRematch: () => void;
  leaveOnlineRoom: () => void;
}

const DEFAULT_USER1: ExpansionTeamConfig = {
  slot: 1,
  code: 'MAD',
  name: 'Madras Mavericks',
  primaryColor: '#22e56b',
  group: 'A',
  homeVenue: 'Chepauk Arena',
  pitchBias: 'spin',
};

const DEFAULT_USER2: ExpansionTeamConfig = {
  slot: 2,
  code: 'BLR',
  name: 'Bengaluru Titans',
  primaryColor: '#38bdf8',
  group: 'B',
  homeVenue: 'Garden City Oval',
  pitchBias: 'batting',
};

function buildInitial12Rosters(
  u1: ExpansionTeamConfig,
  u2: ExpansionTeamConfig
): Record<TeamCode, TeamRoster> {
  const rosters: Record<TeamCode, TeamRoster> = {};

  // 10 Real IPL Franchises locked to their currentSquads.json
  for (const f of ACTIVE_FRANCHISES) {
    const squad = CURRENT_SQUADS[f.code as ActiveFranchiseCode] ?? [];
    const auto = autoSelectBestXI(squad);
    const captainId =
      f.code === 'GT' && auto.startingXI.includes('shubman_gill_2027_gt')
        ? 'shubman_gill_2027_gt'
        : auto.captainId;
    rosters[f.code] = {
      franchiseCode: f.code,
      isUser: false,
      squad,
      startingXI: auto.startingXI,
      impactSubs: auto.impactSubs,
      captainId,
    };
  }

  // 2 Expansion User Franchises start empty for the 50-pick draft
  rosters[u1.code] = {
    franchiseCode: u1.code,
    isUser: true,
    userSlot: 1,
    squad: [],
    startingXI: [],
    impactSubs: [],
    captainId: null,
  };
  rosters[u2.code] = {
    franchiseCode: u2.code,
    isUser: true,
    userSlot: 2,
    squad: [],
    startingXI: [],
    impactSubs: [],
    captainId: null,
  };

  return rosters;
}

function finalizeSeasonHistory(
  state: GameState,
  schedule: ScheduledMatch[],
  accumulators: Record<string, PlayerSeasonAccumulator>
): SeasonHistoryEntry | null {
  const finalMatch = schedule.find(
    (m) => m.stage === 'final' && m.status === 'completed'
  );
  if (!finalMatch || !finalMatch.winner || finalMatch.winner === 'NR')
    return null;

  const champion = finalMatch.winner;
  const runnerUp =
    finalMatch.homeTeam === champion
      ? finalMatch.awayTeam
      : finalMatch.homeTeam;
  const potmPlayer = finalMatch.potmPlayerId
    ? PLAYER_MAP[finalMatch.potmPlayerId]
    : undefined;

  const accList = Object.values(accumulators);
  const orange = [...accList].sort((a, b) => b.runs - a.runs)[0];
  const purple = [...accList].sort((a, b) => b.wickets - a.wickets)[0];
  const mvp = [...accList].sort((a, b) => b.mvpPoints - a.mvpPoints)[0];

  const standings = computeStandings(schedule, state.getTeamMap());
  const userRank =
    standings.findIndex((s) => s.franchiseCode === state.config.user1.code) + 1;
  const user2Rank =
    standings.findIndex((s) => s.franchiseCode === state.config.user2.code) + 1;

  return {
    id: `season_${Date.now()}`,
    seed: state.config.seed,
    completedAt: new Date().toISOString(),
    userFranchise: state.config.user1.code,
    user2Franchise: state.config.user2.code,
    draftMode: state.config.draftMode,
    difficulty: state.config.difficulty,
    resultMode: state.config.resultMode,
    eraFilter: state.config.eraFilter,
    champion,
    runnerUp,
    finalPotm: {
      playerId: potmPlayer?.id ?? '',
      name: potmPlayer?.name ?? 'TBD',
      team: champion,
    },
    orangeCap: {
      playerId: orange?.playerId ?? '',
      name: orange?.name ?? 'TBD',
      team: orange?.franchiseCode ?? champion,
      runs: orange?.runs ?? 0,
    },
    purpleCap: {
      playerId: purple?.playerId ?? '',
      name: purple?.name ?? 'TBD',
      team: purple?.franchiseCode ?? champion,
      wickets: purple?.wickets ?? 0,
    },
    mvp: {
      playerId: mvp?.playerId ?? '',
      name: mvp?.name ?? 'TBD',
      team: mvp?.franchiseCode ?? champion,
      points: Math.round(mvp?.mvpPoints ?? 0),
    },
    userFinishRank: userRank,
    user2FinishRank: user2Rank,
  };
}

function advancePlayoffsIfReady(
  schedule: ScheduledMatch[],
  standings: ReturnType<typeof computeStandings>
): { schedule: ScheduledMatch[]; seasonDone: boolean } {
  const next = [...schedule];
  const leagueDone = next
    .filter((m) => m.stage === 'league')
    .every((m) => m.status === 'completed');
  if (!leagueDone) return { schedule: next, seasonDone: false };

  const hasPlayoffs = next.some((m) => m.stage === 'qualifier1');
  if (!hasPlayoffs) {
    next.push(...generateInitialPlayoffs(standings, 67));
    return { schedule: next, seasonDone: false };
  }

  const q1 = next.find((m) => m.stage === 'qualifier1');
  const elim = next.find((m) => m.stage === 'eliminator');
  const q2 = next.find((m) => m.stage === 'qualifier2');
  const fin = next.find((m) => m.stage === 'final');

  if (
    q1?.status === 'completed' &&
    elim?.status === 'completed' &&
    !q2 &&
    q1.winner &&
    elim.winner &&
    q1.winner !== 'NR' &&
    elim.winner !== 'NR'
  ) {
    const loserQ1 = q1.homeTeam === q1.winner ? q1.awayTeam : q1.homeTeam;
    next.push(generateQualifier2(loserQ1, elim.winner, 69));
    return { schedule: next, seasonDone: false };
  }

  if (
    q1?.status === 'completed' &&
    q2?.status === 'completed' &&
    !fin &&
    q1.winner &&
    q2.winner &&
    q1.winner !== 'NR' &&
    q2.winner !== 'NR'
  ) {
    next.push(generateFinalMatch(q1.winner, q2.winner, 70));
    return { schedule: next, seasonDone: false };
  }

  const seasonDone = fin?.status === 'completed';
  return { schedule: next, seasonDone };
}

function buildDefaultFaceOff(venueId = 'MI'): OnlineFaceOffState {
  const venueFranchise =
    ACTIVE_FRANCHISES.find((f) => f.code === venueId) ?? ACTIVE_FRANCHISES[0];
  const pitch =
    venueFranchise.pitchBias === 'spin'
      ? 'Dry turner'
      : venueFranchise.pitchBias === 'pace'
      ? 'Green seamer'
      : venueFranchise.pitchBias === 'batting'
      ? 'Flat deck'
      : 'Balanced';
  return {
    venueId: venueFranchise.code,
    venueName: venueFranchise.homeVenue,
    conditions: {
      pitch,
      weather: 'Clear',
      timeSlot: 'Night • Dew',
    },
    hostReady: true,
    guestReady: true,
    rematchInvite: null,
  };
}

function buildOnline1v1LiveState(params: {
  roomCode: string;
  matchSeed: number;
  hostCode: TeamCode;
  guestCode: TeamCode;
  hostXI: string[];
  hostCaptainId: string | null;
  guestXI: string[];
  guestCaptainId: string | null;
  rosters: Record<TeamCode, TeamRoster>;
  venueName: string;
  conditions: MatchConditions;
  battingFirst: TeamCode;
}): LiveMatchState {
  const nextRosters: Record<TeamCode, TeamRoster> = {
    ...params.rosters,
    [params.hostCode]: {
      ...params.rosters[params.hostCode],
      startingXI: params.hostXI,
      captainId: params.hostCaptainId,
      impactSubs: [],
    },
    [params.guestCode]: {
      ...params.rosters[params.guestCode],
      startingXI: params.guestXI,
      captainId: params.guestCaptainId,
      impactSubs: [],
    },
  };
  const match: ScheduledMatch = {
    id: `online_1v1_${params.roomCode}_${params.matchSeed}`,
    matchNumber: 1,
    stage: 'league',
    homeTeam: params.hostCode,
    awayTeam: params.guestCode,
    venue: params.venueName,
    conditions: params.conditions,
    status: 'live',
  };
  return createLiveMatchState(
    match,
    nextRosters,
    PLAYER_MAP,
    {},
    {
      [params.hostCode]: 'normal',
      [params.guestCode]: 'normal',
    },
    params.matchSeed,
    params.battingFirst,
    false
  );
}

function handleSharedOnlineEvent(
  event: RoomBroadcastEvent,
  clientId: string,
  get: () => GameState,
  set: (
    partial:
      | Partial<GameState>
      | ((state: GameState) => Partial<GameState> | GameState)
  ) => void
): boolean {
  const s = get();
  if (!s.onlineRoom) return false;

  if (event.type === 'roll_update' && event.senderId !== clientId) {
    if (
      event.pickIndex !== s.currentPickIndex ||
      event.slot !== s.getActiveDraftSlot()
    ) {
      return true;
    }
    const clampRetry = (n: number) =>
      Math.max(0, Math.min(MAX_ROLLS_PER_PICK, n));
    set((curr) => ({
      stumpVerseRollByUser: {
        ...curr.stumpVerseRollByUser,
        [event.slot]: event.roll,
      },
      retriesByUser: {
        1: clampRetry(event.retriesByUser[1]),
        2: clampRetry(event.retriesByUser[2]),
      },
    }));
    return true;
  }

  if (event.type === 'draft_pick' && event.senderId !== clientId) {
    if (s.currentPickIndex !== event.pickIndex) return true;
    const player = PLAYER_MAP[event.playerId];
    if (!player) return true;
    const activeTeam =
      event.slot === 1 ? s.config.user1.code : s.config.user2.code;
    const roster = s.rosters[activeTeam];
    const updatedSquad = [...roster.squad, player];
    const updatedRosters = {
      ...s.rosters,
      [activeTeam]: { ...roster, squad: updatedSquad },
    };
    const nextPickIndex = s.currentPickIndex + 1;
    const nextKeys = [...s.draftedPlayerKeys, player.playerKey];

    if (nextPickIndex >= TOTAL_DRAFT_PICKS) {
      for (const c of [s.config.user1.code, s.config.user2.code]) {
        const auto = autoSelectBestXI(updatedRosters[c].squad);
        updatedRosters[c] = {
          ...updatedRosters[c],
          startingXI: auto.startingXI,
          impactSubs: auto.impactSubs,
          captainId: auto.captainId,
        };
      }
      const schedule = generateLeagueSchedule(s.config.seed, s.getTeamMap());
      set({
        rosters: updatedRosters,
        currentPickIndex: nextPickIndex,
        draftedPlayerKeys: nextKeys,
        schedule,
        activePrepSlot: 1,
        prepQueueSlots: [1, 2],
        pendingMatchId: null,
        phase: 'draft',
        onlineFaceOff: buildDefaultFaceOff(),
        onlineRoom: s.onlineRoom
          ? {
              ...s.onlineRoom,
              meta: { ...s.onlineRoom.meta, status: 'face_off' },
            }
          : null,
      });
    } else {
      set({
        rosters: updatedRosters,
        currentPickIndex: nextPickIndex,
        draftedPlayerKeys: nextKeys,
        stumpVerseRollByUser: {
          ...s.stumpVerseRollByUser,
          [event.slot]: null,
        },
        retriesByUser: {
          1: MAX_ROLLS_PER_PICK,
          2: MAX_ROLLS_PER_PICK,
        },
      });
    }
    return true;
  }

  if (event.type === 'match_ready' && event.senderId !== clientId) {
    const teamCode =
      event.slot === 1 ? s.config.user1.code : s.config.user2.code;
    set((curr) => ({
      rosters: {
        ...curr.rosters,
        [teamCode]: {
          ...curr.rosters[teamCode],
          startingXI: event.xiIds,
          captainId: event.captainId,
        },
      },
      onlineFaceOff: curr.onlineFaceOff
        ? {
            ...curr.onlineFaceOff,
            hostReady: event.slot === 1 ? true : curr.onlineFaceOff.hostReady,
            guestReady: event.slot === 2 ? true : curr.onlineFaceOff.guestReady,
          }
        : null,
    }));
    return true;
  }

  if (event.type === 'start_1v1_match' && event.senderId !== clientId) {
    const live = buildOnline1v1LiveState({
      roomCode: s.onlineRoom.code,
      matchSeed: event.matchSeed,
      hostCode: s.config.user1.code,
      guestCode: s.config.user2.code,
      hostXI: event.hostXI,
      hostCaptainId: event.hostCaptainId,
      guestXI: event.guestXI,
      guestCaptainId: event.guestCaptainId,
      rosters: s.rosters,
      venueName: event.venueName,
      conditions: event.conditions,
      battingFirst: event.battingFirst,
    });
    set({
      onlineMatchLive: live,
      onlineFaceOff: s.onlineFaceOff
        ? {
            ...s.onlineFaceOff,
            venueId: event.venueId,
            venueName: event.venueName,
            conditions: event.conditions,
            rematchInvite: null,
          }
        : null,
      onlineRoom: {
        ...s.onlineRoom,
        meta: { ...s.onlineRoom.meta, status: 'live_match' },
      },
    });
    return true;
  }

  if (event.type === 'rematch_request' && event.senderId !== clientId) {
    set((curr) => ({
      onlineFaceOff: curr.onlineFaceOff
        ? {
            ...curr.onlineFaceOff,
            rematchInvite: {
              kind: event.kind,
              fromName: event.senderName,
            },
          }
        : {
            ...buildDefaultFaceOff(),
            rematchInvite: {
              kind: event.kind,
              fromName: event.senderName,
            },
          },
    }));
    return true;
  }

  if (event.type === 'rematch_accept' && event.senderId !== clientId) {
    if (event.kind === 'new_draft') {
      const updatedMeta: OnlineRoomMeta = {
        ...s.onlineRoom.meta,
        status: 'waiting',
        seed: Math.floor(100000 + Math.random() * 899999),
      };
      set({
        phase: 'rooms',
        onlineMatchLive: null,
        onlineFaceOff: null,
        currentPickIndex: 0,
        draftedPlayerKeys: [],
        stumpVerseRollByUser: { 1: null, 2: null },
        retriesByUser: { 1: MAX_ROLLS_PER_PICK, 2: MAX_ROLLS_PER_PICK },
        onlineRoom: {
          ...s.onlineRoom,
          meta: updatedMeta,
        },
      });
      return true;
    }

    if (
      event.kind === 'same_squads' &&
      event.matchSeed !== undefined &&
      event.venueName &&
      event.conditions &&
      event.battingFirst
    ) {
      const hostRoster = s.rosters[s.config.user1.code];
      const guestRoster = s.rosters[s.config.user2.code];
      const live = buildOnline1v1LiveState({
        roomCode: s.onlineRoom.code,
        matchSeed: event.matchSeed,
        hostCode: s.config.user1.code,
        guestCode: s.config.user2.code,
        hostXI: hostRoster.startingXI,
        hostCaptainId: hostRoster.captainId,
        guestXI: guestRoster.startingXI,
        guestCaptainId: guestRoster.captainId,
        rosters: s.rosters,
        venueName: event.venueName,
        conditions: event.conditions,
        battingFirst: event.battingFirst,
      });
      set({
        onlineMatchLive: live,
        onlineFaceOff: s.onlineFaceOff
          ? { ...s.onlineFaceOff, rematchInvite: null }
          : null,
        onlineRoom: {
          ...s.onlineRoom,
          meta: { ...s.onlineRoom.meta, status: 'live_match' },
        },
      });
    }
    return true;
  }

  return false;
}

export const useGameStore = create<GameState>((set, get) => ({
  roomId: 'local-room-12',
  phase: 'setup',
  config: {
    user1: DEFAULT_USER1,
    user2: DEFAULT_USER2,
    userFranchise: DEFAULT_USER1.code,
    draftMode: 'stumpverse',
    difficulty: 'classic',
    resultMode: 'match_by_match',
    eraFilter: 'all_time',
    singleSeason: 2026,
    blindRatings: false,
    turnPace: 0,
    seed: Math.floor(100000 + Math.random() * 899999),
  },
  isPaused: false,
  customDeckKeys: ALL_DECK_KEYS,
  draftOrder: [DEFAULT_USER1.code, DEFAULT_USER2.code],
  currentPickIndex: 0,
  rosters: buildInitial12Rosters(DEFAULT_USER1, DEFAULT_USER2),
  draftedPlayerKeys: [],
  stumpVerseRollByUser: { 1: null, 2: null },
  retriesByUser: { 1: MAX_ROLLS_PER_PICK, 2: MAX_ROLLS_PER_PICK },
  activePrepSlot: 1,
  prepQueueSlots: [1, 2],
  userTactics: {
    [DEFAULT_USER1.code]: 'normal',
    [DEFAULT_USER2.code]: 'normal',
  },
  schedule: [],
  accumulators: {},
  liveMatch: null,
  quickLiveMatch: null,
  pendingMatchId: null,
  seasonHistory: loadHistory(),
  onlineRoom: null,
  onlineFaceOff: null,
  onlineMatchLive: null,
  pendingRoomCode: null,

  getTeamMap: () => {
    const { user1, user2 } = get().config;
    return build12TeamMap(user1, user2);
  },

  getActiveDraftSlot: () => (get().currentPickIndex % 2 === 0 ? 1 : 2),

  setPhase: (phase) => set({ phase }),

  setDifficulty: (difficulty) =>
    set((s) => ({
      config: {
        ...s.config,
        difficulty,
        blindRatings: difficulty === 'from_memory',
      },
    })),

  setResultMode: (resultMode) =>
    set((s) => ({
      config: { ...s.config, resultMode },
    })),

  updateExpansionTeam: (slot, patch) =>
    set((s) => {
      const nextU1 =
        slot === 1 ? { ...s.config.user1, ...patch } : s.config.user1;
      const nextU2 =
        slot === 2 ? { ...s.config.user2, ...patch } : s.config.user2;
      return {
        config: {
          ...s.config,
          user1: nextU1,
          user2: nextU2,
          userFranchise: nextU1.code,
        },
      };
    }),

  setCustomDeckKeys: (customDeckKeys) => set({ customDeckKeys }),

  toggleDeckKey: (key) =>
    set((s) => {
      const exists = s.customDeckKeys.includes(key);
      return {
        customDeckKeys: exists
          ? s.customDeckKeys.filter((k) => k !== key)
          : [...s.customDeckKeys, key],
      };
    }),

  startNewDraft: (partial) => {
    const prev = get().config;
    const u1 = {
      ...prev.user1,
      code: (partial?.user1?.code ?? prev.user1.code).toUpperCase().slice(0, 4) || 'USR1',
      group: 'A' as const,
    };
    const u2 = {
      ...prev.user2,
      code: (partial?.user2?.code ?? prev.user2.code).toUpperCase().slice(0, 4) || 'USR2',
      group: 'B' as const,
    };
    if (u2.code === u1.code) u2.code = `${u2.code.slice(0, 3)}2`;

    const config: RoomConfig = {
      ...prev,
      ...partial,
      user1: u1,
      user2: u2,
      userFranchise: u1.code,
      blindRatings:
        (partial?.difficulty ?? prev.difficulty) === 'from_memory',
      seed: partial?.seed ?? Math.floor(100000 + Math.random() * 899999),
    };

    const rosters = buildInitial12Rosters(u1, u2);
    const deckSet = new Set(get().customDeckKeys);
    let pool = ALL_PLAYERS.filter((p) =>
      deckSet.has(`${p.franchiseCode}_${p.season}`)
    );
    if (new Set(pool.map((p) => p.playerKey)).size < 60) {
      pool = filterPlayersByEra(
        ALL_PLAYERS,
        config.eraFilter,
        config.singleSeason
      );
    }
    if (new Set(pool.map((p) => p.playerKey)).size < 60) {
      pool = ALL_PLAYERS;
    }

    const initialRoll1 =
      config.draftMode === 'stumpverse'
        ? rollStumpVerse(pool, new Set(), rosters[u1.code].squad, null)
        : null;

    set({
      phase: 'draft',
      config,
      isPaused: false,
      draftOrder: [u1.code, u2.code],
      currentPickIndex: 0,
      rosters,
      draftedPlayerKeys: [],
      stumpVerseRollByUser: { 1: initialRoll1, 2: null },
      retriesByUser: { 1: MAX_ROLLS_PER_PICK, 2: MAX_ROLLS_PER_PICK },
      activePrepSlot: 1,
      prepQueueSlots: [1, 2],
      userTactics: { [u1.code]: 'normal', [u2.code]: 'normal' },
      schedule: [],
      accumulators: {},
      liveMatch: null,
      pendingMatchId: null,
    });
  },

  setBlindRatings: (val) =>
    set((s) => ({
      config: {
        ...s.config,
        blindRatings: val,
        difficulty: val ? 'from_memory' : 'classic',
      },
    })),

  togglePause: () => set((s) => ({ isPaused: !s.isPaused })),

  getEligiblePool: () => {
    const { config, customDeckKeys } = get();
    const deckSet = new Set(customDeckKeys);
    const deckPool = ALL_PLAYERS.filter((p) =>
      deckSet.has(`${p.franchiseCode}_${p.season}`)
    );
    if (new Set(deckPool.map((p) => p.playerKey)).size >= 60) {
      return deckPool;
    }
    const filtered = filterPlayersByEra(
      ALL_PLAYERS,
      config.eraFilter,
      config.singleSeason
    );
    if (new Set(filtered.map((p) => p.playerKey)).size >= 60) {
      return filtered;
    }
    return ALL_PLAYERS;
  },

  draftPlayer: (playerId) => {
    const state = get();
    if (state.currentPickIndex >= TOTAL_DRAFT_PICKS) {
      return { ok: false, reason: 'Draft is already complete.' };
    }
    const activeSlot = state.getActiveDraftSlot();
    if (
      state.onlineRoom?.meta.status === 'drafting' &&
      activeSlot !== state.onlineRoom.mySlot
    ) {
      return { ok: false, reason: "Opponent's turn — please wait." };
    }
    const player = PLAYER_MAP[playerId];
    if (!player) return { ok: false, reason: 'Player not found.' };

    const activeTeam =
      activeSlot === 1 ? state.config.user1.code : state.config.user2.code;
    const roster = state.rosters[activeTeam];
    const lockedSet = new Set(state.draftedPlayerKeys);

    const check = canDraftPlayer(roster.squad, player, lockedSet);
    if (!check.ok) return check;

    const updatedSquad = [...roster.squad, player];
    const updatedRosters = {
      ...state.rosters,
      [activeTeam]: { ...roster, squad: updatedSquad },
    };
    const nextPickIndex = state.currentPickIndex + 1;
    const nextKeys = [...state.draftedPlayerKeys, player.playerKey];

    if (nextPickIndex >= TOTAL_DRAFT_PICKS) {
      // Auto-fill initial default XIs for User 1 and User 2 (the 10 AI teams keep their real-life squads)
      for (const code of [state.config.user1.code, state.config.user2.code]) {
        const auto = autoSelectBestXI(updatedRosters[code].squad);
        updatedRosters[code] = {
          ...updatedRosters[code],
          startingXI: auto.startingXI,
          impactSubs: auto.impactSubs,
          captainId: auto.captainId,
        };
      }
      const teamMap = state.getTeamMap();
      const schedule = generateLeagueSchedule(state.config.seed, teamMap);
      set({
        rosters: updatedRosters,
        currentPickIndex: nextPickIndex,
        draftedPlayerKeys: nextKeys,
        schedule,
        activePrepSlot: 1,
        prepQueueSlots: [1, 2],
        pendingMatchId: null,
        phase: state.onlineRoom ? 'draft' : 'xi_builder',
        onlineFaceOff: state.onlineRoom ? buildDefaultFaceOff() : null,
        onlineRoom: state.onlineRoom
          ? {
              ...state.onlineRoom,
              meta: { ...state.onlineRoom.meta, status: 'face_off' },
            }
          : null,
      });
      if (state.onlineRoom && activeRoomConnection) {
        void activeRoomConnection.send({
          type: 'draft_pick',
          playerId,
          slot: activeSlot,
          pickIndex: state.currentPickIndex,
          senderId: state.onlineRoom.clientId,
        });
      }
      return { ok: true };
    }

    const nextSlot: 1 | 2 = nextPickIndex % 2 === 0 ? 1 : 2;
    const nextTeam =
      nextSlot === 1 ? state.config.user1.code : state.config.user2.code;
    const nextRoll =
      state.config.draftMode === 'stumpverse'
        ? rollStumpVerse(
            state.getEligiblePool(),
            new Set(nextKeys),
            updatedRosters[nextTeam].squad,
            null
          )
        : null;

    const nextRetries: Record<1 | 2, number> = {
      1: MAX_ROLLS_PER_PICK,
      2: MAX_ROLLS_PER_PICK,
    };

    set({
      rosters: updatedRosters,
      currentPickIndex: nextPickIndex,
      draftedPlayerKeys: nextKeys,
      stumpVerseRollByUser: {
        ...state.stumpVerseRollByUser,
        [activeSlot]: null,
        [nextSlot]: nextRoll,
      },
      retriesByUser: nextRetries,
    });
    if (state.onlineRoom && activeRoomConnection) {
      const senderId = state.onlineRoom.clientId;
      void activeRoomConnection.send({
        type: 'draft_pick',
        playerId,
        slot: activeSlot,
        pickIndex: state.currentPickIndex,
        senderId,
      });
      void activeRoomConnection.send({
        type: 'roll_update',
        slot: nextSlot,
        pickIndex: nextPickIndex,
        roll: nextRoll,
        retriesByUser: nextRetries,
        senderId,
      });
    }
    return { ok: true };
  },

  autoDraftRemaining: () => {
    if (get().onlineRoom?.meta.status === 'drafting') return;
    let guard = 0;
    while (
      get().phase === 'draft' &&
      get().currentPickIndex < TOTAL_DRAFT_PICKS &&
      guard < 40
    ) {
      guard++;
      const s = get();
      const activeTeam = getSnakeDraftTeam(s.currentPickIndex, s.draftOrder);
      const pool = s.getEligiblePool();
      const lockedSet = new Set(s.draftedPlayerKeys);
      const chosen = pickBestAIPlayer(
        activeTeam,
        s.rosters[activeTeam].squad,
        pool,
        lockedSet
      );
      if (!chosen) break;
      s.draftPlayer(chosen.id);
    }
  },

  rollForTurn: () => {
    const s = get();
    const slot = s.getActiveDraftSlot();
    if (s.onlineRoom?.meta.status === 'drafting' && slot !== s.onlineRoom.mySlot) {
      return;
    }
    const team = slot === 1 ? s.config.user1.code : s.config.user2.code;
    const roll = rollStumpVerse(
      s.getEligiblePool(),
      new Set(s.draftedPlayerKeys),
      s.rosters[team].squad,
      s.stumpVerseRollByUser[slot]
    );
    set({
      stumpVerseRollByUser: { ...s.stumpVerseRollByUser, [slot]: roll },
    });
    if (s.onlineRoom && activeRoomConnection) {
      void activeRoomConnection.send({
        type: 'roll_update',
        slot,
        pickIndex: s.currentPickIndex,
        roll,
        retriesByUser: s.retriesByUser,
        senderId: s.onlineRoom.clientId,
      });
    }
  },

  rerollStumpVerse: () => {
    const s = get();
    const slot = s.getActiveDraftSlot();
    if (s.onlineRoom?.meta.status === 'drafting' && slot !== s.onlineRoom.mySlot) {
      return;
    }
    if (s.retriesByUser[slot] <= 0) return;
    const team = slot === 1 ? s.config.user1.code : s.config.user2.code;
    const roll = rollStumpVerse(
      s.getEligiblePool(),
      new Set(s.draftedPlayerKeys),
      s.rosters[team].squad,
      s.stumpVerseRollByUser[slot]
    );
    const nextRetries = {
      ...s.retriesByUser,
      [slot]: s.retriesByUser[slot] - 1,
    };
    set({
      stumpVerseRollByUser: { ...s.stumpVerseRollByUser, [slot]: roll },
      retriesByUser: nextRetries,
    });
    if (s.onlineRoom && activeRoomConnection) {
      void activeRoomConnection.send({
        type: 'roll_update',
        slot,
        pickIndex: s.currentPickIndex,
        roll,
        retriesByUser: nextRetries,
        senderId: s.onlineRoom.clientId,
      });
    }
  },

  toggleHoldFranchise: () => {
    const s = get();
    const slot = s.getActiveDraftSlot();
    if (s.onlineRoom?.meta.status === 'drafting' && slot !== s.onlineRoom.mySlot) {
      return;
    }
    const curr = s.stumpVerseRollByUser[slot];
    if (!curr) return;
    const updated = { ...curr, holdFranchise: !curr.holdFranchise };
    set({
      stumpVerseRollByUser: {
        ...s.stumpVerseRollByUser,
        [slot]: updated,
      },
    });
    if (s.onlineRoom && activeRoomConnection) {
      void activeRoomConnection.send({
        type: 'roll_update',
        slot,
        pickIndex: s.currentPickIndex,
        roll: updated,
        retriesByUser: s.retriesByUser,
        senderId: s.onlineRoom.clientId,
      });
    }
  },

  toggleHoldSeason: () => {
    const s = get();
    const slot = s.getActiveDraftSlot();
    if (s.onlineRoom?.meta.status === 'drafting' && slot !== s.onlineRoom.mySlot) {
      return;
    }
    const curr = s.stumpVerseRollByUser[slot];
    if (!curr) return;
    const updated = { ...curr, holdSeason: !curr.holdSeason };
    set({
      stumpVerseRollByUser: {
        ...s.stumpVerseRollByUser,
        [slot]: updated,
      },
    });
    if (s.onlineRoom && activeRoomConnection) {
      void activeRoomConnection.send({
        type: 'roll_update',
        slot,
        pickIndex: s.currentPickIndex,
        roll: updated,
        retriesByUser: s.retriesByUser,
        senderId: s.onlineRoom.clientId,
      });
    }
  },

  updateStartingXI: (franchise, xiIds) =>
    set((s) => ({
      rosters: {
        ...s.rosters,
        [franchise]: {
          ...s.rosters[franchise],
          startingXI: xiIds,
          impactSubs: s.rosters[franchise].impactSubs.filter(
            (id) => !xiIds.includes(id)
          ),
        },
      },
    })),

  toggleImpactSub: (franchise, playerId) =>
    set((s) => {
      const r = s.rosters[franchise];
      if (r.startingXI.includes(playerId)) return s;
      const exists = r.impactSubs.includes(playerId);
      const nextSubs = exists
        ? r.impactSubs.filter((id) => id !== playerId)
        : r.impactSubs.length < 4
        ? [...r.impactSubs, playerId]
        : r.impactSubs;
      return {
        rosters: {
          ...s.rosters,
          [franchise]: { ...r, impactSubs: nextSubs },
        },
      };
    }),

  setCaptain: (franchise, playerId) =>
    set((s) => ({
      rosters: {
        ...s.rosters,
        [franchise]: { ...s.rosters[franchise], captainId: playerId },
      },
    })),

  setUserTactic: (franchise, tactic) =>
    set((s) => ({
      userTactics: { ...s.userTactics, [franchise]: tactic },
    })),

  autoFillXI: (franchise) =>
    set((s) => {
      const r = s.rosters[franchise];
      const auto = autoSelectBestXI(r.squad);
      return {
        rosters: {
          ...s.rosters,
          [franchise]: {
            ...r,
            startingXI: auto.startingXI,
            impactSubs: auto.impactSubs,
            captainId: auto.captainId,
          },
        },
      };
    }),

  advancePrepOrStart: () => {
    const s = get();
    const currentIdx = s.prepQueueSlots.indexOf(s.activePrepSlot);
    if (currentIdx !== -1 && currentIdx + 1 < s.prepQueueSlots.length) {
      // Pass to next user (e.g. User 1 -> User 2)
      set({ activePrepSlot: s.prepQueueSlots[currentIdx + 1] });
      return;
    }

    // All required users have locked their XIs!
    if (s.pendingMatchId) {
      const match = s.schedule.find((m) => m.id === s.pendingMatchId);
      if (match && match.status === 'scheduled') {
        const live = createLiveMatchState(
          match,
          s.rosters,
          PLAYER_MAP,
          s.accumulators,
          {
            [match.homeTeam]: s.userTactics[match.homeTeam] ?? 'normal',
            [match.awayTeam]: s.userTactics[match.awayTeam] ?? 'normal',
          },
          s.config.seed
        );
        set({ phase: 'season', liveMatch: live, pendingMatchId: null });
        return;
      }
    }

    set({ phase: 'season', pendingMatchId: null });
  },

  selectMatchForPrep: (matchId) => {
    const s = get();
    const match = s.schedule.find((m) => m.id === matchId);
    if (!match) return;
    const u1 = s.config.user1.code;
    const u2 = s.config.user2.code;
    const slots: Array<1 | 2> = [];
    if (match.homeTeam === u1 || match.awayTeam === u1) slots.push(1);
    if (match.homeTeam === u2 || match.awayTeam === u2) slots.push(2);
    if (slots.length === 0) slots.push(1);

    set({
      pendingMatchId: matchId,
      prepQueueSlots: slots,
      activePrepSlot: slots[0],
      phase: 'xi_builder',
    });
  },

  launchQuickMatch: ({ match, rosters, tactics, instant, forceBatFirst }) => {
    const live = createLiveMatchState(
      match,
      rosters,
      PLAYER_MAP,
      {},
      tactics,
      undefined,
      forceBatFirst
    );
    const finalState = instant ? simulateToMatchEnd(live) : live;
    set({ quickLiveMatch: finalState });
  },

  closeQuickMatch: () => set({ quickLiveMatch: null }),

  openLiveMatch: (matchId) => {
    const s = get();
    const match = s.schedule.find((m) => m.id === matchId);
    if (!match || match.status === 'completed') return;
    const live = createLiveMatchState(
      match,
      s.rosters,
      PLAYER_MAP,
      s.accumulators,
      {
        [match.homeTeam]: s.userTactics[match.homeTeam] ?? 'normal',
        [match.awayTeam]: s.userTactics[match.awayTeam] ?? 'normal',
      }
    );
    set({ liveMatch: live, pendingMatchId: matchId });
  },

  closeLiveMatch: () => set({ liveMatch: null }),

  stepLiveBall: () => {
    const s = get();
    if (s.onlineMatchLive) {
      set({ onlineMatchLive: stepBall({ ...s.onlineMatchLive }) });
      return;
    }
    if (s.quickLiveMatch) {
      set({ quickLiveMatch: stepBall({ ...s.quickLiveMatch }) });
      return;
    }
    if (!s.liveMatch) return;
    const updated = stepBall({ ...s.liveMatch });
    if (updated.isComplete) {
      const nextSchedule = s.schedule.map((m) =>
        m.id === updated.match.id ? updated.match : m
      );
      const nextAcc = updateAccumulatorsFromMatch(
        s.accumulators,
        updated.match,
        PLAYER_MAP
      );
      const standings = computeStandings(nextSchedule, s.getTeamMap());
      const { schedule: advSchedule, seasonDone } = advancePlayoffsIfReady(
        nextSchedule,
        standings
      );
      let nextHistory = s.seasonHistory;
      if (seasonDone) {
        const entry = finalizeSeasonHistory(s, advSchedule, nextAcc);
        if (entry) {
          nextHistory = [entry, ...s.seasonHistory];
          saveHistory(nextHistory);
        }
      }
      set({
        liveMatch: updated,
        schedule: advSchedule,
        accumulators: nextAcc,
        seasonHistory: nextHistory,
      });
    } else {
      set({ liveMatch: updated });
    }
  },

  stepLiveOver: () => {
    const s = get();
    if (s.onlineMatchLive) {
      set({ onlineMatchLive: stepOver({ ...s.onlineMatchLive }) });
      return;
    }
    if (s.quickLiveMatch) {
      set({ quickLiveMatch: stepOver({ ...s.quickLiveMatch }) });
      return;
    }
    if (!s.liveMatch) return;
    const updated = stepOver({ ...s.liveMatch });
    if (updated.isComplete) {
      const nextSchedule = s.schedule.map((m) =>
        m.id === updated.match.id ? updated.match : m
      );
      const nextAcc = updateAccumulatorsFromMatch(
        s.accumulators,
        updated.match,
        PLAYER_MAP
      );
      const standings = computeStandings(nextSchedule, s.getTeamMap());
      const { schedule: advSchedule, seasonDone } = advancePlayoffsIfReady(
        nextSchedule,
        standings
      );
      let nextHistory = s.seasonHistory;
      if (seasonDone) {
        const entry = finalizeSeasonHistory(s, advSchedule, nextAcc);
        if (entry) {
          nextHistory = [entry, ...s.seasonHistory];
          saveHistory(nextHistory);
        }
      }
      set({
        liveMatch: updated,
        schedule: advSchedule,
        accumulators: nextAcc,
        seasonHistory: nextHistory,
      });
    } else {
      set({ liveMatch: updated });
    }
  },

  finishLiveMatch: () => {
    const s = get();
    if (s.onlineMatchLive) {
      set({ onlineMatchLive: simulateToMatchEnd({ ...s.onlineMatchLive }) });
      return;
    }
    if (s.quickLiveMatch) {
      set({ quickLiveMatch: simulateToMatchEnd({ ...s.quickLiveMatch }) });
      return;
    }
    if (!s.liveMatch) return;
    const updated = simulateToMatchEnd({ ...s.liveMatch });
    const nextSchedule = s.schedule.map((m) =>
      m.id === updated.match.id ? updated.match : m
    );
    const nextAcc = updateAccumulatorsFromMatch(
      s.accumulators,
      updated.match,
      PLAYER_MAP
    );
    const standings = computeStandings(nextSchedule, s.getTeamMap());
    const { schedule: advSchedule, seasonDone } = advancePlayoffsIfReady(
      nextSchedule,
      standings
    );
    let nextHistory = s.seasonHistory;
    if (seasonDone) {
      const entry = finalizeSeasonHistory(s, advSchedule, nextAcc);
      if (entry) {
        nextHistory = [entry, ...s.seasonHistory];
        saveHistory(nextHistory);
      }
    }
    set({
      liveMatch: updated,
      schedule: advSchedule,
      accumulators: nextAcc,
      seasonHistory: nextHistory,
    });
  },

  setLiveTactic: (team, tactic) =>
    set((s) =>
      s.onlineMatchLive
        ? {
            onlineMatchLive: {
              ...s.onlineMatchLive,
              tactics: { ...s.onlineMatchLive.tactics, [team]: tactic },
            },
          }
        : s.quickLiveMatch
        ? {
            quickLiveMatch: {
              ...s.quickLiveMatch,
              tactics: { ...s.quickLiveMatch.tactics, [team]: tactic },
            },
          }
        : s.liveMatch
        ? {
            liveMatch: {
              ...s.liveMatch,
              tactics: { ...s.liveMatch.tactics, [team]: tactic },
            },
          }
        : s
    ),

  applyLiveImpactSub: (team, inId, outId) => {
    const s = get();
    if (s.quickLiveMatch) {
      const res = triggerImpactSub({ ...s.quickLiveMatch }, team, inId, outId);
      if (res.ok) set({ quickLiveMatch: res.state });
      return { ok: res.ok, reason: res.reason };
    }
    if (!s.liveMatch) return { ok: false, reason: 'No live match.' };
    const res = triggerImpactSub({ ...s.liveMatch }, team, inId, outId);
    if (res.ok) {
      set({ liveMatch: res.state });
    }
    return { ok: res.ok, reason: res.reason };
  },

  simNextMatchday: () => {
    const s = get();
    const nextScheduled = s.schedule.filter((m) => m.status === 'scheduled');
    if (nextScheduled.length === 0) return;

    const batch = nextScheduled.slice(0, 6);
    let nextSchedule = [...s.schedule];
    let nextAcc = { ...s.accumulators };

    for (const m of batch) {
      const live = createLiveMatchState(m, s.rosters, PLAYER_MAP, nextAcc, undefined, s.config.seed);
      const done = simulateToMatchEnd(live);
      nextSchedule = nextSchedule.map((item) =>
        item.id === m.id ? done.match : item
      );
      nextAcc = updateAccumulatorsFromMatch(nextAcc, done.match, PLAYER_MAP);
    }

    const standings = computeStandings(nextSchedule, s.getTeamMap());
    const { schedule: advSchedule, seasonDone } = advancePlayoffsIfReady(
      nextSchedule,
      standings
    );
    let nextHistory = s.seasonHistory;
    if (seasonDone) {
      const entry = finalizeSeasonHistory(s, advSchedule, nextAcc);
      if (entry) {
        nextHistory = [entry, ...s.seasonHistory];
        saveHistory(nextHistory);
      }
    }

    set({
      schedule: advSchedule,
      accumulators: nextAcc,
      seasonHistory: nextHistory,
      phase: seasonDone ? 'awards' : s.phase,
    });
  },

  simToPlayoffs: () => {
    const s = get();
    let nextSchedule = [...s.schedule];
    let nextAcc = { ...s.accumulators };

    for (const m of nextSchedule) {
      if (m.stage === 'league' && m.status === 'scheduled') {
        const live = createLiveMatchState(m, s.rosters, PLAYER_MAP, nextAcc, undefined, s.config.seed);
        const done = simulateToMatchEnd(live);
        nextSchedule = nextSchedule.map((item) =>
          item.id === m.id ? done.match : item
        );
        nextAcc = updateAccumulatorsFromMatch(nextAcc, done.match, PLAYER_MAP);
      }
    }

    const standings = computeStandings(nextSchedule, s.getTeamMap());
    const { schedule: advSchedule } = advancePlayoffsIfReady(
      nextSchedule,
      standings
    );
    set({
      schedule: advSchedule,
      accumulators: nextAcc,
      phase: 'playoffs',
    });
  },

  simNextPlayoffMatch: () => {
    const s = get();
    const nextPlayoff = s.schedule.find(
      (m) => m.stage !== 'league' && m.status === 'scheduled'
    );
    if (!nextPlayoff) return;

    const live = createLiveMatchState(
      nextPlayoff,
      s.rosters,
      PLAYER_MAP,
      s.accumulators,
      undefined,
      s.config.seed
    );
    const done = simulateToMatchEnd(live);
    const nextSchedule = s.schedule.map((item) =>
      item.id === nextPlayoff.id ? done.match : item
    );
    const nextAcc = updateAccumulatorsFromMatch(
      s.accumulators,
      done.match,
      PLAYER_MAP
    );
    const standings = computeStandings(nextSchedule, s.getTeamMap());
    const { schedule: advSchedule, seasonDone } = advancePlayoffsIfReady(
      nextSchedule,
      standings
    );

    let nextHistory = s.seasonHistory;
    if (seasonDone) {
      const entry = finalizeSeasonHistory(s, advSchedule, nextAcc);
      if (entry) {
        nextHistory = [entry, ...s.seasonHistory];
        saveHistory(nextHistory);
      }
    }

    set({
      schedule: advSchedule,
      accumulators: nextAcc,
      seasonHistory: nextHistory,
      phase: seasonDone ? 'awards' : s.phase,
    });
  },

  setPendingRoomCode: (code) =>
    set({ pendingRoomCode: code ? sanitizeRoomCode(code) : null }),

  createOnlineRoom: (hostName, mode) => {
    clearJoinRetry();
    if (activeRoomConnection) {
      void activeRoomConnection.disconnect();
      activeRoomConnection = null;
    }
    const cleanName = hostName.trim() || 'Host';
    const code = generateRoomCode();
    const clientId = getOrCreateClientId();
    const seed = Math.floor(100000 + Math.random() * 899999);
    const meta: OnlineRoomMeta = {
      code,
      mode,
      status: 'waiting',
      seed,
      hostId: clientId,
      hostName: cleanName,
      guestId: null,
      guestName: null,
    };

    saveLocalRoomSnapshot(meta);

    const conn = connectToRoom({
      code,
      clientId,
      role: 'host',
      nickname: cleanName,
      onConnectionStatus: (connectionStatus) => {
        set((s) =>
          s.onlineRoom?.code === code
            ? { onlineRoom: { ...s.onlineRoom, connectionStatus } }
            : s
        );
      },
      onPresenceChange: (peers) => {
        const hasGuest = peers.some((p) => p.role === 'guest');
        const curr = get();
        set((s) =>
          s.onlineRoom?.code === code
            ? { onlineRoom: { ...s.onlineRoom, opponentOnline: hasGuest } }
            : s
        );
        if (hasGuest && curr.onlineRoom?.code === code && curr.onlineRoom.meta.guestName) {
          void activeRoomConnection?.send({
            type: 'room_sync',
            meta: curr.onlineRoom.meta,
          });
        }
      },
      onEvent: (event: RoomBroadcastEvent) => {
        const s = get();
        if (!s.onlineRoom || s.onlineRoom.code !== code) return;

        if (handleSharedOnlineEvent(event, clientId, get, set)) return;

        if (event.type === 'join_request') {
          const updatedMeta: OnlineRoomMeta = {
            ...s.onlineRoom.meta,
            guestId: event.guestId,
            guestName: event.guestName,
          };
          saveLocalRoomSnapshot(updatedMeta);
          set({
            onlineRoom: {
              ...s.onlineRoom,
              meta: updatedMeta,
              opponentOnline: true,
              error: null,
            },
          });
          void activeRoomConnection?.send({
            type: 'room_sync',
            meta: updatedMeta,
          });
          return;
        }

        if (event.type === 'leave_room' && event.role === 'guest') {
          const updatedMeta: OnlineRoomMeta =
            s.onlineRoom.meta.status === 'waiting'
              ? { ...s.onlineRoom.meta, guestId: null, guestName: null }
              : s.onlineRoom.meta;
          set({
            onlineRoom: {
              ...s.onlineRoom,
              meta: updatedMeta,
              opponentOnline: false,
            },
          });
        }
      },
    });

    activeRoomConnection = conn;
    set({
      phase: 'rooms',
      pendingRoomCode: null,
      onlineRoom: {
        code,
        role: 'host',
        mySlot: 1,
        clientId,
        meta,
        transportMode: conn.mode,
        connectionStatus: 'connected',
        opponentOnline: false,
        error: null,
      },
    });
  },

  joinOnlineRoom: (guestName, rawCode) => {
    clearJoinRetry();
    const code = sanitizeRoomCode(rawCode);
    if (code.length !== 6) {
      set((s) =>
        s.onlineRoom
          ? { onlineRoom: { ...s.onlineRoom, error: 'Enter a 6-character room code.' } }
          : s
      );
      return;
    }
    if (activeRoomConnection) {
      void activeRoomConnection.disconnect();
      activeRoomConnection = null;
    }
    const cleanName = guestName.trim() || 'Guest';
    const clientId = getOrCreateClientId();
    const localSnap = loadLocalRoomSnapshot(code);
    let handshakeConfirmed = Boolean(localSnap);

    const initialMeta: OnlineRoomMeta = localSnap
      ? { ...localSnap, guestId: clientId, guestName: cleanName }
      : {
          code,
          mode: 'all_time',
          status: 'waiting',
          seed: Math.floor(100000 + Math.random() * 899999),
          hostId: '',
          hostName: 'Host',
          guestId: clientId,
          guestName: cleanName,
        };

    const sendJoin = () => {
      void activeRoomConnection?.send({
        type: 'join_request',
        guestId: clientId,
        guestName: cleanName,
      });
    };

    const conn = connectToRoom({
      code,
      clientId,
      role: 'guest',
      nickname: cleanName,
      onConnectionStatus: (connectionStatus) => {
        set((s) =>
          s.onlineRoom?.code === code
            ? { onlineRoom: { ...s.onlineRoom, connectionStatus } }
            : s
        );
        if (connectionStatus === 'connected') {
          sendJoin();
        }
      },
      onPresenceChange: (peers) => {
        const hasHost = peers.some((p) => p.role === 'host');
        set((s) =>
          s.onlineRoom?.code === code
            ? { onlineRoom: { ...s.onlineRoom, opponentOnline: hasHost } }
            : s
        );
        if (hasHost) {
          sendJoin();
        }
      },
      onEvent: (event: RoomBroadcastEvent) => {
        const s = get();
        if (!s.onlineRoom || s.onlineRoom.code !== code) return;

        if (handleSharedOnlineEvent(event, clientId, get, set)) return;

        if (event.type === 'room_sync') {
          handshakeConfirmed = true;
          clearJoinRetry();
          set({
            onlineRoom: {
              ...s.onlineRoom,
              meta: event.meta,
              opponentOnline: Boolean(event.meta.hostName),
              error: null,
            },
          });
          return;
        }

        if (event.type === 'start_draft') {
          handshakeConfirmed = true;
          clearJoinRetry();
          const m = event.meta;
          const u1Code = makeTeamCodeFromName(m.hostName, 'HST');
          let u2Code = makeTeamCodeFromName(m.guestName ?? 'GST', 'GST');
          if (u2Code === u1Code) u2Code = `${u2Code.slice(0, 2)}2`;

          set({
            customDeckKeys: [],
            onlineFaceOff: null,
            onlineMatchLive: null,
            onlineRoom: {
              ...s.onlineRoom,
              meta: m,
              opponentOnline: true,
            },
          });
          get().startNewDraft({
            user1: { ...DEFAULT_USER1, name: m.hostName, code: u1Code },
            user2: { ...DEFAULT_USER2, name: m.guestName ?? cleanName, code: u2Code },
            draftMode: 'stumpverse',
            eraFilter: m.mode === 'current_squads' ? 'single_season' : 'all_time',
            singleSeason: 2026,
            seed: m.seed,
          });
          if (event.initialRoll !== undefined) {
            set((curr) => ({
              stumpVerseRollByUser: {
                ...curr.stumpVerseRollByUser,
                1: event.initialRoll ?? null,
              },
            }));
          }
          return;
        }

        if (event.type === 'leave_room' && event.role === 'host') {
          set({
            onlineRoom: {
              ...s.onlineRoom,
              opponentOnline: false,
            },
          });
        }
      },
    });

    activeRoomConnection = conn;
    set({
      phase: 'rooms',
      pendingRoomCode: null,
      onlineRoom: {
        code,
        role: 'guest',
        mySlot: 2,
        clientId,
        meta: initialMeta,
        transportMode: conn.mode,
        connectionStatus: 'connected',
        opponentOnline: Boolean(localSnap),
        error: null,
      },
    });

    if (conn.mode === 'local') {
      sendJoin();
    }

    let attempts = 0;
    joinRetryInterval = setInterval(() => {
      const curr = get();
      if (!curr.onlineRoom || curr.onlineRoom.code !== code || handshakeConfirmed) {
        clearJoinRetry();
        return;
      }
      attempts += 1;
      if (attempts >= 5) {
        clearJoinRetry();
        set((s) =>
          s.onlineRoom?.code === code && !handshakeConfirmed
            ? {
                onlineRoom: {
                  ...s.onlineRoom,
                  opponentOnline: false,
                  error: 'Room not found or host is offline.',
                },
              }
            : s
        );
        return;
      }
      sendJoin();
    }, 1000);
  },

  startOnlineDraft: () => {
    const s = get();
    if (!s.onlineRoom || s.onlineRoom.role !== 'host') return;
    const m = s.onlineRoom.meta;
    if (!m.guestName) return;

    const u1Code = makeTeamCodeFromName(m.hostName, 'HST');
    let u2Code = makeTeamCodeFromName(m.guestName, 'GST');
    if (u2Code === u1Code) u2Code = `${u2Code.slice(0, 2)}2`;

    const updatedMeta: OnlineRoomMeta = { ...m, status: 'drafting' };
    saveLocalRoomSnapshot(updatedMeta);

    set({
      customDeckKeys: [],
      onlineRoom: {
        ...s.onlineRoom,
        meta: updatedMeta,
      },
    });

    get().startNewDraft({
      user1: { ...DEFAULT_USER1, name: m.hostName, code: u1Code },
      user2: { ...DEFAULT_USER2, name: m.guestName, code: u2Code },
      draftMode: 'stumpverse',
      eraFilter: m.mode === 'current_squads' ? 'single_season' : 'all_time',
      singleSeason: 2026,
      seed: m.seed,
    });

    const initialRoll = get().stumpVerseRollByUser[1];
    void activeRoomConnection?.send({
      type: 'start_draft',
      meta: updatedMeta,
      initialRoll,
    });
  },

  setOnlineFaceOffVenue: (venueId) =>
    set({
      onlineFaceOff: buildDefaultFaceOff(venueId),
    }),

  syncOnlineXIReady: () => {
    const s = get();
    if (!s.onlineRoom || !activeRoomConnection) return;
    const slot = s.onlineRoom.mySlot;
    const teamCode = slot === 1 ? s.config.user1.code : s.config.user2.code;
    const roster = s.rosters[teamCode];
    if (!roster) return;
    void activeRoomConnection.send({
      type: 'match_ready',
      slot,
      xiIds: roster.startingXI,
      captainId: roster.captainId,
      senderId: s.onlineRoom.clientId,
    });
  },

  startOnline1v1Match: (venueId) => {
    const s = get();
    if (!s.onlineRoom || s.onlineRoom.role !== 'host') return;
    const faceOff = venueId
      ? buildDefaultFaceOff(venueId)
      : s.onlineFaceOff ?? buildDefaultFaceOff('MI');
    const matchSeed = Math.floor(100000 + Math.random() * 899999);
    const rng = createSeededRng(matchSeed);
    const hostCode = s.config.user1.code;
    const guestCode = s.config.user2.code;
    const tossWinner = rng() < 0.5 ? hostCode : guestCode;
    const battingFirst = rng() < 0.5 ? hostCode : guestCode;

    const hostRoster = s.rosters[hostCode];
    const guestRoster = s.rosters[guestCode];

    const live = buildOnline1v1LiveState({
      roomCode: s.onlineRoom.code,
      matchSeed,
      hostCode,
      guestCode,
      hostXI: hostRoster.startingXI,
      hostCaptainId: hostRoster.captainId,
      guestXI: guestRoster.startingXI,
      guestCaptainId: guestRoster.captainId,
      rosters: s.rosters,
      venueName: faceOff.venueName,
      conditions: faceOff.conditions,
      battingFirst,
    });

    set({
      onlineMatchLive: live,
      onlineFaceOff: { ...faceOff, rematchInvite: null },
      onlineRoom: {
        ...s.onlineRoom,
        meta: { ...s.onlineRoom.meta, status: 'live_match' },
      },
    });

    void activeRoomConnection?.send({
      type: 'start_1v1_match',
      matchSeed,
      hostXI: hostRoster.startingXI,
      hostCaptainId: hostRoster.captainId,
      guestXI: guestRoster.startingXI,
      guestCaptainId: guestRoster.captainId,
      venueId: faceOff.venueId,
      venueName: faceOff.venueName,
      conditions: faceOff.conditions,
      tossWinner,
      battingFirst,
      senderId: s.onlineRoom.clientId,
    });
  },

  closeOnlineMatch: () => {
    const s = get();
    set({
      onlineMatchLive: null,
      onlineRoom: s.onlineRoom
        ? {
            ...s.onlineRoom,
            meta: { ...s.onlineRoom.meta, status: 'face_off' },
          }
        : null,
    });
  },

  requestOnlineRematch: (kind) => {
    const s = get();
    if (!s.onlineRoom || !activeRoomConnection) return;
    const myName =
      s.onlineRoom.role === 'host'
        ? s.onlineRoom.meta.hostName
        : s.onlineRoom.meta.guestName ?? 'Guest';
    void activeRoomConnection.send({
      type: 'rematch_request',
      kind,
      senderName: myName,
      senderId: s.onlineRoom.clientId,
    });
  },

  acceptOnlineRematch: () => {
    const s = get();
    const invite = s.onlineFaceOff?.rematchInvite;
    if (!s.onlineRoom || !invite) return;

    if (invite.kind === 'new_draft') {
      const updatedMeta: OnlineRoomMeta = {
        ...s.onlineRoom.meta,
        status: 'waiting',
        seed: Math.floor(100000 + Math.random() * 899999),
      };
      set({
        phase: 'rooms',
        onlineMatchLive: null,
        onlineFaceOff: null,
        currentPickIndex: 0,
        draftedPlayerKeys: [],
        stumpVerseRollByUser: { 1: null, 2: null },
        retriesByUser: { 1: MAX_ROLLS_PER_PICK, 2: MAX_ROLLS_PER_PICK },
        onlineRoom: {
          ...s.onlineRoom,
          meta: updatedMeta,
        },
      });
      void activeRoomConnection?.send({
        type: 'rematch_accept',
        kind: 'new_draft',
        senderId: s.onlineRoom.clientId,
      });
      return;
    }

    const faceOff = s.onlineFaceOff ?? buildDefaultFaceOff('MI');
    const matchSeed = Math.floor(100000 + Math.random() * 899999);
    const rng = createSeededRng(matchSeed);
    const hostCode = s.config.user1.code;
    const guestCode = s.config.user2.code;
    const tossWinner = rng() < 0.5 ? hostCode : guestCode;
    const battingFirst = rng() < 0.5 ? hostCode : guestCode;

    const hostRoster = s.rosters[hostCode];
    const guestRoster = s.rosters[guestCode];

    const live = buildOnline1v1LiveState({
      roomCode: s.onlineRoom.code,
      matchSeed,
      hostCode,
      guestCode,
      hostXI: hostRoster.startingXI,
      hostCaptainId: hostRoster.captainId,
      guestXI: guestRoster.startingXI,
      guestCaptainId: guestRoster.captainId,
      rosters: s.rosters,
      venueName: faceOff.venueName,
      conditions: faceOff.conditions,
      battingFirst,
    });

    set({
      onlineMatchLive: live,
      onlineFaceOff: { ...faceOff, rematchInvite: null },
      onlineRoom: {
        ...s.onlineRoom,
        meta: { ...s.onlineRoom.meta, status: 'live_match' },
      },
    });

    void activeRoomConnection?.send({
      type: 'rematch_accept',
      kind: 'same_squads',
      matchSeed,
      venueId: faceOff.venueId,
      venueName: faceOff.venueName,
      conditions: faceOff.conditions,
      tossWinner,
      battingFirst,
      senderId: s.onlineRoom.clientId,
    });
  },

  declineOnlineRematch: () =>
    set((s) => ({
      onlineFaceOff: s.onlineFaceOff
        ? { ...s.onlineFaceOff, rematchInvite: null }
        : null,
    })),

  leaveOnlineRoom: () => {
    clearJoinRetry();
    const s = get();
    if (s.onlineRoom && activeRoomConnection) {
      void activeRoomConnection.send({
        type: 'leave_room',
        role: s.onlineRoom.role,
        clientId: s.onlineRoom.clientId,
      });
      void activeRoomConnection.disconnect();
      activeRoomConnection = null;
    }
    set({
      onlineRoom: null,
      onlineFaceOff: null,
      onlineMatchLive: null,
    });
  },

  resetToLobby: () => {
    get().leaveOnlineRoom();
    set({
      phase: 'setup',
      liveMatch: null,
      pendingMatchId: null,
    });
  },
}));
