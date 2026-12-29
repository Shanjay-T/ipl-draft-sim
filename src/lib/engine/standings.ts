import { FRANCHISE_MAP } from '@/data/franchises';
import {
  FranchiseInfo,
  InningsState,
  ScheduledMatch,
  StandingsRow,
  TeamCode,
} from '@/types/tournament';

/**
 * Converts an innings' legal balls into true overs for NRR calculation.
 * Enforces the IPL All-Out Rule: if a team loses 10 wickets (allOut),
 * their overs faced (and opponent's overs bowled) are counted as 20.0.
 */
export function getNRROversForInnings(innings: InningsState): number {
  if (innings.allOut || innings.wickets >= 10) {
    return 20.0;
  }
  return innings.legalBalls / 6;
}

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function computeNRR(
  runsScored: number,
  oversFaced: number,
  runsConceded: number,
  oversBowled: number
): number {
  if (oversFaced <= 0 || oversBowled <= 0) return 0;
  const forRate = runsScored / oversFaced;
  const againstRate = runsConceded / oversBowled;
  return Number((forRate - againstRate).toFixed(3));
}

/**
 * Computes the combined Points Table from completed league matches.
 * Sort order:
 * 1) Points desc
 * 2) Wins desc
 * 3) NRR desc
 * 4) Wickets taken per fair delivery desc
 */
export function computeStandings(
  matches: ScheduledMatch[],
  teamMap: Record<TeamCode, FranchiseInfo> = FRANCHISE_MAP
): StandingsRow[] {
  const map: Record<TeamCode, StandingsRow> = {};

  for (const f of Object.values(teamMap)) {
    map[f.code] = {
      franchiseCode: f.code,
      group: f.group,
      played: 0,
      won: 0,
      lost: 0,
      noResult: 0,
      points: 0,
      runsScored: 0,
      oversFaced: 0,
      runsConceded: 0,
      oversBowled: 0,
      wicketsTaken: 0,
      fairDeliveriesBowled: 0,
      nrr: 0,
      badge: null,
    };
  }

  const leagueMatches = matches.filter(
    (m) => m.stage === 'league' && m.status === 'completed'
  );

  for (const m of leagueMatches) {
    const home = map[m.homeTeam];
    const away = map[m.awayTeam];
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;

    if (m.winner === 'NR') {
      home.noResult += 1;
      away.noResult += 1;
      home.points += 1;
      away.points += 1;
    } else if (m.winner === m.homeTeam) {
      home.won += 1;
      home.points += 2;
      away.lost += 1;
    } else if (m.winner === m.awayTeam) {
      away.won += 1;
      away.points += 2;
      home.lost += 1;
    }

    const inn1 = m.innings1;
    const inn2 = m.innings2;
    if (inn1 && inn2) {
      const bat1 = map[inn1.battingTeam];
      const bowl1 = map[inn1.bowlingTeam];
      const ov1 = getNRROversForInnings(inn1);

      if (bat1 && bowl1) {
        bat1.runsScored += inn1.runs;
        bat1.oversFaced += ov1;
        bowl1.runsConceded += inn1.runs;
        bowl1.oversBowled += ov1;
        bowl1.wicketsTaken += inn1.wickets;
        bowl1.fairDeliveriesBowled += inn1.legalBalls;
      }

      const bat2 = map[inn2.battingTeam];
      const bowl2 = map[inn2.bowlingTeam];
      const ov2 = getNRROversForInnings(inn2);

      if (bat2 && bowl2) {
        bat2.runsScored += inn2.runs;
        bat2.oversFaced += ov2;
        bowl2.runsConceded += inn2.runs;
        bowl2.oversBowled += ov2;
        bowl2.wicketsTaken += inn2.wickets;
        bowl2.fairDeliveriesBowled += inn2.legalBalls;
      }
    }
  }

  const rows = Object.values(map).map((r) => ({
    ...r,
    nrr: computeNRR(r.runsScored, r.oversFaced, r.runsConceded, r.oversBowled),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;
    const wpdA =
      a.fairDeliveriesBowled > 0 ? a.wicketsTaken / a.fairDeliveriesBowled : 0;
    const wpdB =
      b.fairDeliveriesBowled > 0 ? b.wicketsTaken / b.fairDeliveriesBowled : 0;
    return wpdB - wpdA;
  });

  const teamCount = rows.length;
  const maxGames = Math.max(1, teamCount - 1); // 11 for 12-team single round-robin
  const fourthPlacePoints = rows[3]?.points ?? 0;
  const fifthPlaceMaxPoints =
    (rows[4]?.points ?? 0) + (maxGames - (rows[4]?.played ?? 0)) * 2;
  const allComplete = rows.every((r) => r.played === maxGames);

  return rows.map((row, idx) => {
    const remaining = maxGames - row.played;
    const maxPossiblePoints = row.points + remaining * 2;

    let badge: 'Q' | 'E' | null = null;
    if (allComplete) {
      badge = idx < 4 ? 'Q' : 'E';
    } else {
      if (idx < 4 && row.points > fifthPlaceMaxPoints) {
        badge = 'Q';
      } else if (maxPossiblePoints < fourthPlacePoints) {
        badge = 'E';
      }
    }
    return { ...row, badge };
  });
}
