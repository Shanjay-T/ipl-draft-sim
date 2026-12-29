import { ActiveFranchiseCode, FranchiseCode, PlayerSeason } from './player';

export type DraftMode = 'classic' | 'stumpverse';
export type DifficultyMode = 'classic' | 'from_memory';
export type ResultMode = 'match_by_match' | 'quick_result';
export type EraFilter = 'all_time' | 'classic' | 'modern' | 'single_season';
export type TurnPace = 20 | 30 | 45 | 0; // 0 = Untimed
export type MatchTactic = 'attacking' | 'normal' | 'defensive';

export interface MatchConditions {
  pitch: 'Green seamer' | 'Dry turner' | 'Flat deck' | 'Balanced';
  weather: 'Clear' | 'Overcast' | 'Hot & dry';
  timeSlot: 'Day' | 'Night • Dew';
}

export type TeamCode = string; // 10 ActiveFranchiseCode + 2 custom expansion codes (e.g. MAD, BLR)

export interface ExpansionTeamConfig {
  slot: 1 | 2;
  code: string;
  name: string;
  primaryColor: string;
  group: 'A' | 'B';
  homeVenue: string;
  pitchBias: 'spin' | 'pace' | 'balanced' | 'batting';
}

export interface GroundFingerprint {
  parScore: number;
  boundaryMult: number;
  paceBoost: number; // percentage modifier e.g. +3 or -2
  spinBoost: number; // percentage modifier
  dewLikelihood: number; // 0..1
}

export interface FranchiseInfo {
  code: TeamCode;
  name: string;
  shortName: string;
  group: 'A' | 'B';
  primaryColor: string;
  secondaryColor: string;
  homeVenue: string;
  venueCity: string;
  pitchBias: 'spin' | 'pace' | 'balanced' | 'batting';
  boundarySize: 'short' | 'medium' | 'long';
  dewFactor: number; // 0.0 to 1.0
  fingerprint: GroundFingerprint;
  archetypePreference: 'spin_control' | 'powerplay_hitters' | 'all_round_depth' | 'pace_attack';
  isExpansion?: boolean;
}

export interface DefunctFranchiseInfo {
  code: Exclude<FranchiseCode, ActiveFranchiseCode>;
  name: string;
  years: string;
  primaryColor: string;
}

export interface StumpVerseRoll {
  franchiseCode: FranchiseCode;
  season: number;
  holdFranchise: boolean;
  holdSeason: boolean;
}

export interface TeamRoster {
  franchiseCode: TeamCode;
  isUser: boolean;
  userSlot?: 1 | 2;
  squad: PlayerSeason[]; // up to 25 players
  startingXI: string[]; // 11 player IDs in batting order
  impactSubs: string[]; // 5 player IDs
  captainId: string | null;
}

export type MatchStage = 'league' | 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';

export interface BatterInnings {
  playerId: string;
  playerKey: string;
  name: string;
  isOverseas: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissalText: string;
  didBat: boolean;
}

export interface BowlerSpell {
  playerId: string;
  playerKey: string;
  name: string;
  isOverseas: boolean;
  overs: number; // completed overs
  balls: number; // balls in current over (0-5)
  fairDeliveries: number; // total legal balls bowled
  runsConceded: number;
  wickets: number;
  dots: number;
  maidens: number;
}

export interface ImpactSubUsage {
  used: boolean;
  team: TeamCode;
  inPlayerId: string | null;
  outPlayerId: string | null;
  overUsed: number | null;
  inningsNumber: 1 | 2 | null;
}

export interface BallEvent {
  innings: 1 | 2;
  over: number; // 0-indexed (0..19)
  ball: number; // 1-indexed legal ball in over
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runs: number;
  extras: number;
  isWicket: boolean;
  wicketType?: 'bowled' | 'caught' | 'lbw' | 'run out' | 'stumped';
  commentary: string;
  totalScore: number;
  totalWickets: number;
}

export interface InningsState {
  battingTeam: TeamCode;
  bowlingTeam: TeamCode;
  runs: number;
  wickets: number;
  legalBalls: number; // 0..120
  extras: number;
  allOut: boolean;
  battingOrder: string[]; // up to 11 batters who can bat
  batters: Record<string, BatterInnings>;
  bowlers: Record<string, BowlerSpell>;
  strikerId: string | null;
  nonStrikerId: string | null;
  currentBowlerId: string | null;
  lastBowlerId: string | null;
  overByOverRuns: number[]; // cumulative runs at end of each completed over
  partnershipRuns: number;
  impactSub: ImpactSubUsage;
}

export interface SuperOverResult {
  round: number;
  battingFirst: TeamCode;
  battingSecond: TeamCode;
  team1Runs: number;
  team1Wickets: number;
  team2Runs: number;
  team2Wickets: number;
  winner: TeamCode;
}

export interface ScheduledMatch {
  id: string;
  matchNumber: number; // 1..66 for league, 67..70 for playoffs
  stage: MatchStage;
  homeTeam: TeamCode;
  awayTeam: TeamCode;
  venue: string;
  conditions?: MatchConditions;
  status: 'scheduled' | 'live' | 'completed';
  winner?: TeamCode | 'NR';
  marginText?: string;
  whySummary?: string;
  whyLines?: string[];
  potmPlayerId?: string;
  superOvers?: SuperOverResult[];
  innings1?: InningsState;
  innings2?: InningsState;
}

export interface StandingsRow {
  franchiseCode: TeamCode;
  group: 'A' | 'B';
  played: number;
  won: number;
  lost: number;
  noResult: number;
  points: number;
  runsScored: number;
  oversFaced: number; // decimal overs (e.g. 20.0 when all out!)
  runsConceded: number;
  oversBowled: number; // decimal overs (e.g. 20.0 when opponent all out!)
  wicketsTaken: number;
  fairDeliveriesBowled: number;
  nrr: number;
  badge?: 'Q' | 'E' | null;
}

export interface PlayerSeasonAccumulator {
  playerId: string;
  playerKey: string;
  name: string;
  franchiseCode: TeamCode;
  isOverseas: boolean;
  matches: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  wickets: number;
  fairDeliveriesBowled: number;
  runsConceded: number;
  dots: number;
  catches: number;
  mvpPoints: number;
  recentPerformances: number[]; // last 3 match impact scores for form modifier (-5..+5)
  consecutiveFastOvers: number; // light fast-bowler fatigue tracking
}

export interface SeasonHistoryEntry {
  id: string;
  seed?: number;
  completedAt: string;
  userFranchise: TeamCode;
  user2Franchise?: TeamCode;
  draftMode: DraftMode;
  difficulty?: DifficultyMode;
  resultMode?: ResultMode;
  eraFilter: EraFilter;
  champion: TeamCode;
  runnerUp: TeamCode;
  finalPotm: { playerId: string; name: string; team: TeamCode };
  orangeCap: { playerId: string; name: string; team: TeamCode; runs: number };
  purpleCap: { playerId: string; name: string; team: TeamCode; wickets: number };
  mvp: { playerId: string; name: string; team: TeamCode; points: number };
  userFinishRank: number;
  user2FinishRank?: number;
}
