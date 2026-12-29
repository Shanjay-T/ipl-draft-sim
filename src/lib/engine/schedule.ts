import { FRANCHISE_MAP } from '@/data/franchises';
import {
  FranchiseInfo,
  MatchConditions,
  ScheduledMatch,
  StandingsRow,
  TeamCode,
} from '@/types/tournament';

export function generateMatchConditions(
  homeTeam: TeamCode,
  matchNumber: number,
  teamMap: Record<TeamCode, FranchiseInfo> = FRANCHISE_MAP
): MatchConditions {
  const f = teamMap[homeTeam];
  const pitchBias = f?.pitchBias ?? 'balanced';
  const pitch: MatchConditions['pitch'] =
    pitchBias === 'spin'
      ? 'Dry turner'
      : pitchBias === 'pace'
      ? 'Green seamer'
      : pitchBias === 'batting'
      ? 'Flat deck'
      : 'Balanced';

  const weatherPool: MatchConditions['weather'][] = [
    'Clear',
    'Hot & dry',
    'Overcast',
  ];
  const weather = weatherPool[(matchNumber * 7 + homeTeam.charCodeAt(0)) % 3];
  const timeSlot: MatchConditions['timeSlot'] =
    matchNumber % 4 === 0 ? 'Day' : 'Night • Dew';

  return { pitch, weather, timeSlot };
}

/**
 * Generates the 12-team single round-robin League Schedule (66 matches total, 11 per team):
 * - Every team plays all 11 other teams once (including a guaranteed User 1 vs User 2 derby).
 */
export function generateLeagueSchedule(
  seed = 2026,
  teamMap: Record<TeamCode, FranchiseInfo> = FRANCHISE_MAP
): ScheduledMatch[] {
  const codes = Object.keys(teamMap);
  const rawMatches: Array<{ home: TeamCode; away: TeamCode }> = [];

  for (let i = 0; i < codes.length; i++) {
    for (let j = i + 1; j < codes.length; j++) {
      // Alternate home/away fairly
      const even = (i + j) % 2 === 0;
      rawMatches.push({
        home: even ? codes[i] : codes[j],
        away: even ? codes[j] : codes[i],
      });
    }
  }

  // Deterministic shuffle + greedy spacing so teams don't play back-to-back
  let rng = seed;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) % 4294967296;
    return rng / 4294967296;
  };

  const pool = [...rawMatches];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const ordered: typeof rawMatches = [];
  const lastPlayedIndex: Record<string, number> = {};

  while (pool.length > 0) {
    let bestIdx = 0;
    let bestScore = -9999;
    const currentIdx = ordered.length;

    for (let i = 0; i < pool.length; i++) {
      const m = pool[i];
      const gapHome = currentIdx - (lastPlayedIndex[m.home] ?? -10);
      const gapAway = currentIdx - (lastPlayedIndex[m.away] ?? -10);
      const minGap = Math.min(gapHome, gapAway);
      if (minGap > bestScore) {
        bestScore = minGap;
        bestIdx = i;
      }
    }

    const chosen = pool.splice(bestIdx, 1)[0];
    ordered.push(chosen);
    lastPlayedIndex[chosen.home] = currentIdx;
    lastPlayedIndex[chosen.away] = currentIdx;
  }

  return ordered.map((m, idx) => ({
    id: `match_${idx + 1}`,
    matchNumber: idx + 1,
    stage: 'league',
    homeTeam: m.home,
    awayTeam: m.away,
    venue: teamMap[m.home]?.homeVenue ?? 'Narendra Modi Stadium',
    conditions: generateMatchConditions(m.home, idx + 1, teamMap),
    status: 'scheduled',
  }));
}

/**
 * Generates Qualifier 1 and Eliminator from Top 4 of the combined 12-team standings.
 */
export function generateInitialPlayoffs(
  standings: StandingsRow[],
  startMatchNumber = 67
): ScheduledMatch[] {
  const [r1, r2, r3, r4] = standings;
  return [
    {
      id: `match_${startMatchNumber}`,
      matchNumber: startMatchNumber,
      stage: 'qualifier1',
      homeTeam: r1.franchiseCode,
      awayTeam: r2.franchiseCode,
      venue: 'Narendra Modi Stadium',
      conditions: generateMatchConditions('GT', startMatchNumber),
      status: 'scheduled',
    },
    {
      id: `match_${startMatchNumber + 1}`,
      matchNumber: startMatchNumber + 1,
      stage: 'eliminator',
      homeTeam: r3.franchiseCode,
      awayTeam: r4.franchiseCode,
      venue: 'M. A. Chidambaram Stadium',
      conditions: generateMatchConditions('CSK', startMatchNumber + 1),
      status: 'scheduled',
    },
  ];
}

export function generateQualifier2(
  loserQ1: TeamCode,
  winnerEliminator: TeamCode,
  matchNumber = 69
): ScheduledMatch {
  return {
    id: `match_${matchNumber}`,
    matchNumber,
    stage: 'qualifier2',
    homeTeam: loserQ1,
    awayTeam: winnerEliminator,
    venue: 'Eden Gardens',
    conditions: generateMatchConditions('KKR', matchNumber),
    status: 'scheduled',
  };
}

export function generateFinalMatch(
  winnerQ1: TeamCode,
  winnerQ2: TeamCode,
  matchNumber = 70
): ScheduledMatch {
  return {
    id: `match_${matchNumber}`,
    matchNumber,
    stage: 'final',
    homeTeam: winnerQ1,
    awayTeam: winnerQ2,
    venue: 'Narendra Modi Stadium',
    conditions: generateMatchConditions('GT', matchNumber),
    status: 'scheduled',
  };
}
