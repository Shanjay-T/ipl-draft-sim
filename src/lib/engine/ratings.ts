import seasonAveragesData from '@/data/seasonAverages.json';
import { PlayerRole, PlayerSeasonStats, SeasonAverage } from '@/types/player';

const SEASON_AVG_MAP: Record<number, SeasonAverage> = (
  seasonAveragesData as SeasonAverage[]
).reduce(
  (acc, item) => {
    acc[item.season] = item;
    return acc;
  },
  {} as Record<number, SeasonAverage>
);

export function getSeasonAverage(season: number): SeasonAverage {
  if (SEASON_AVG_MAP[season]) return SEASON_AVG_MAP[season];
  const seasons = Object.keys(SEASON_AVG_MAP).map(Number);
  const closest = seasons.reduce((prev, curr) =>
    Math.abs(curr - season) < Math.abs(prev - season) ? curr : prev
  );
  return SEASON_AVG_MAP[closest];
}

export function clampRating(val: number, min = 30, max = 99): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Era-normalized batting rating (0-99) with minimum volume regression
 * toward the league mean for players with < 5 innings.
 */
export function computeBattingRating(
  stats: PlayerSeasonStats,
  season: number,
  role: PlayerRole = 'BAT'
): number {
  const leagueMean = role === 'BOWL' ? 42 : 64;
  if (stats.innings <= 0 || stats.ballsFaced <= 0) {
    return role === 'BOWL' ? 35 : 52;
  }

  const era = getSeasonAverage(season);
  const dismissals = Math.max(1, stats.innings - stats.notOuts);
  const batAvg = stats.runs / dismissals;
  const strikeRate = (stats.runs / stats.ballsFaced) * 100;
  const boundaryPct = ((stats.fours + stats.sixes) / stats.ballsFaced) * 100;

  // Era-adjusted SR ratio (1.0 = league average for that season)
  const srRatio = strikeRate / era.avgStrikeRate;
  const bndRatio = boundaryPct / era.avgBoundaryPct;
  const runsPerInnings = stats.runs / stats.innings;

  // Raw score centered around 68-98 for strong batters
  const rawScore =
    40 +
    Math.min(26, batAvg * 0.52) +
    Math.min(18, (srRatio - 0.65) * 28) +
    Math.min(8, bndRatio * 4.5) +
    Math.min(8, runsPerInnings * 0.16);

  // Minimum volume regression for < 5 innings
  const volumeWeight = Math.min(1, stats.innings / 5);
  const regressed = rawScore * volumeWeight + leagueMean * (1 - volumeWeight);

  return clampRating(regressed, 30, 99);
}

/**
 * Era-normalized bowling rating (0-99) with minimum volume regression
 * toward the league mean for players with < 10 overs.
 */
export function computeBowlingRating(
  stats: PlayerSeasonStats,
  season: number,
  role: PlayerRole = 'BOWL'
): number {
  const leagueMean = role === 'BAT' || role === 'WK' ? 38 : 63;
  if (stats.oversBowled <= 0) {
    return role === 'BAT' || role === 'WK' ? 32 : 50;
  }

  const era = getSeasonAverage(season);
  const oversDecimal = Math.floor(stats.oversBowled) + ((stats.oversBowled % 1) * 10) / 6;
  const safeOvers = Math.max(0.1, oversDecimal);
  const economy = stats.runsConceded / safeOvers;
  const wicketsPerMatch = stats.wickets / Math.max(1, stats.matches);
  const ballsBowled = safeOvers * 6;
  const dotPct = (stats.dots / Math.max(1, ballsBowled)) * 100;

  // Era-adjusted economy: lower than era avg is better
  const econRatio = era.avgEconomy / Math.max(4.0, economy);

  const rawScore =
    38 +
    Math.min(26, (econRatio - 0.65) * 38) +
    Math.min(22, wicketsPerMatch * 12.5) +
    Math.min(10, dotPct * 0.22);

  // Minimum volume regression for < 10 overs
  const volumeWeight = Math.min(1, safeOvers / 10);
  const regressed = rawScore * volumeWeight + leagueMean * (1 - volumeWeight);

  return clampRating(regressed, 30, 99);
}

/**
 * All-rounder rating rewards dual-skill contribution.
 */
export function computeAllRounderRating(
  batting: number,
  bowling: number,
  stats: PlayerSeasonStats
): number {
  const base = batting * 0.5 + bowling * 0.5;
  const dualBonus =
    batting >= 65 && bowling >= 65
      ? Math.min(14, ((Math.min(batting, bowling) - 60) / 30) * 14)
      : 0;
  const volumeBonus =
    stats.innings >= 5 && stats.oversBowled >= 12 ? 4 : 0;

  return clampRating(base + dualBonus + volumeBonus, 30, 99);
}

export function computeOverallRating(
  role: PlayerRole,
  batting: number,
  bowling: number,
  allRounder: number
): number {
  switch (role) {
    case 'BAT':
      return clampRating(batting * 0.9 + allRounder * 0.1);
    case 'WK':
      return clampRating(batting * 0.88 + 4 + allRounder * 0.08);
    case 'BOWL':
      return clampRating(bowling * 0.9 + allRounder * 0.1);
    case 'AR':
      return clampRating(allRounder * 0.75 + Math.max(batting, bowling) * 0.25);
  }
}
