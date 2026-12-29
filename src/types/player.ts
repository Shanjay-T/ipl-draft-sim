export type FranchiseCode =
  | 'CSK'
  | 'KKR'
  | 'RR'
  | 'RCB'
  | 'PBKS'
  | 'MI'
  | 'SRH'
  | 'GT'
  | 'DC'
  | 'LSG'
  | 'DCH'
  | 'KTK'
  | 'PWI'
  | 'RPS'
  | 'GL';

export type ActiveFranchiseCode =
  | 'CSK'
  | 'KKR'
  | 'RR'
  | 'RCB'
  | 'PBKS'
  | 'MI'
  | 'SRH'
  | 'GT'
  | 'DC'
  | 'LSG';

export type PlayerRole = 'BAT' | 'BOWL' | 'AR' | 'WK';
export type BattingHand = 'RHB' | 'LHB';
export type BattingOrder = 'Opener' | 'Top' | 'Middle' | 'Finisher';

export type BowlingStyle =
  | 'Right-arm fast'
  | 'Left-arm fast'
  | 'Right-arm medium'
  | 'Left-arm medium'
  | 'Off-break'
  | 'Leg-break'
  | 'Slow left-arm orthodox'
  | 'Left-arm wrist-spin'
  | 'None';

export interface PlayerPhaseRatings {
  powerplay: number; // 0-99
  middle: number; // 0-99
  death: number; // 0-99
}

export interface PlayerRatings {
  batting: number; // 0-99
  bowling: number; // 0-99
  allRounder: number; // 0-99
  overall: number; // 0-99
}

export interface PlayerSeasonStats {
  matches: number;
  innings: number;
  runs: number;
  ballsFaced: number;
  notOuts: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  highScore: number;
  oversBowled: number; // e.g., 52.4 or decimal overs; engine converts safely
  runsConceded: number;
  wickets: number;
  maidens: number;
  dots: number;
  catches: number;
  stumpings: number;
}

export interface PlayerSeason {
  id: string; // e.g. v_kohli_2016_rcb
  playerKey: string; // canonical slug so all seasons of same player lock together
  name: string;
  season: number; // 2008-2026
  franchiseCode: FranchiseCode;
  isDefunctTeam: boolean;
  role: PlayerRole;
  isOverseas: boolean;
  battingHand: BattingHand;
  battingOrder: BattingOrder;
  bowlingStyle: BowlingStyle;
  ratings: PlayerRatings;
  phase: {
    batting: PlayerPhaseRatings;
    bowling: PlayerPhaseRatings;
  };
  stats: PlayerSeasonStats;
}

export interface SeasonAverage {
  season: number;
  avgStrikeRate: number;
  avgEconomy: number;
  avgBoundaryPct: number;
  avgRunsPerOver: number;
}
