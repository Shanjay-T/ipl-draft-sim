/**
 * Cricsheet IPL JSON/CSV Ingestion Script
 * Reads ball-by-ball Cricsheet IPL JSON files from /raw-data,
 * normalizes franchise rebrands (DD -> DC, KXIP -> PBKS, RPSG -> RPS),
 * computes era-normalized ratings, and writes src/data/players.json.
 *
 * Usage: npx tsx scripts/build-ipl-data.ts
 */

import fs from 'fs';
import path from 'path';
import {
  computeAllRounderRating,
  computeBattingRating,
  computeBowlingRating,
  computeOverallRating,
} from '../src/lib/engine/ratings';
import { isDefunctFranchise, normalizeFranchiseCode } from '../src/data/franchises';
import {
  BattingHand,
  BattingOrder,
  BowlingStyle,
  FranchiseCode,
  PlayerRole,
  PlayerSeason,
  PlayerSeasonStats,
} from '../src/types/player';

interface RawCricsheetMatch {
  info: {
    dates?: string[];
    season?: string | number;
    teams?: string[];
    players?: Record<string, string[]>;
    registry?: { people?: Record<string, string> };
  };
  innings?: Array<{
    team: string;
    overs?: Array<{
      over: number;
      deliveries: Array<{
        batter: string;
        bowler: string;
        non_striker: string;
        runs: { batter: number; extras: number; total: number };
        extras?: Record<string, number>;
        wickets?: Array<{ player_out: string; kind: string }>;
      }>;
    }>;
  }>;
}

const TEAM_NAME_TO_CODE: Record<string, string> = {
  'Chennai Super Kings': 'CSK',
  'Kolkata Knight Riders': 'KKR',
  'Rajasthan Royals': 'RR',
  'Royal Challengers Bangalore': 'RCB',
  'Royal Challengers Bengaluru': 'RCB',
  'Kings XI Punjab': 'KXIP',
  'Punjab Kings': 'PBKS',
  'Mumbai Indians': 'MI',
  'Sunrisers Hyderabad': 'SRH',
  'Gujarat Titans': 'GT',
  'Delhi Daredevils': 'DD',
  'Delhi Capitals': 'DC',
  'Lucknow Super Giants': 'LSG',
  'Deccan Chargers': 'DCH',
  'Kochi Tuskers Kerala': 'KTK',
  'Pune Warriors': 'PWI',
  'Rising Pune Supergiant': 'RPSG',
  'Rising Pune Supergiants': 'RPSG',
  'Gujarat Lions': 'GL',
};

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function emptyStats(): PlayerSeasonStats {
  return {
    matches: 0,
    innings: 0,
    runs: 0,
    ballsFaced: 0,
    notOuts: 0,
    fours: 0,
    sixes: 0,
    fifties: 0,
    hundreds: 0,
    highScore: 0,
    oversBowled: 0,
    runsConceded: 0,
    wickets: 0,
    maidens: 0,
    dots: 0,
    catches: 0,
    stumpings: 0,
  };
}

function inferRole(stats: PlayerSeasonStats): PlayerRole {
  if (stats.stumpings > 0) return 'WK';
  const hasBat = stats.runs >= 120 || stats.innings >= 5;
  const hasBowl = stats.oversBowled >= 12 || stats.wickets >= 5;
  if (hasBat && hasBowl) return 'AR';
  if (hasBowl && !hasBat) return 'BOWL';
  if (stats.oversBowled >= 8 && stats.runs >= 80) return 'AR';
  if (stats.oversBowled > stats.innings * 1.5) return 'BOWL';
  return 'BAT';
}

function inferBattingOrder(role: PlayerRole, stats: PlayerSeasonStats): BattingOrder {
  if (role === 'BOWL') return 'Finisher';
  const sr = stats.ballsFaced > 0 ? (stats.runs / stats.ballsFaced) * 100 : 120;
  if (sr > 148 && stats.runs < 350) return 'Finisher';
  if (stats.runs >= 400) return 'Opener';
  return 'Middle';
}

async function main() {
  const rawDir = path.resolve(process.cwd(), 'raw-data');
  const outPath = path.resolve(process.cwd(), 'src/data/players.json');

  if (!fs.existsSync(rawDir)) {
    console.log('No /raw-data directory found. Keeping existing src/data/players.json.');
    return;
  }

  const files = fs.readdirSync(rawDir).filter((f) => f.endsWith('.json'));
  if (files.length === 0) {
    console.log('No Cricsheet JSON files found in /raw-data.');
    return;
  }

  const accumulators = new Map<
    string,
    {
      playerKey: string;
      name: string;
      season: number;
      franchiseCode: FranchiseCode;
      stats: PlayerSeasonStats;
      legalBallsBowled: number;
    }
  >();

  for (const file of files) {
    const raw = JSON.parse(
      fs.readFileSync(path.join(rawDir, file), 'utf-8')
    ) as RawCricsheetMatch;

    const seasonNum = Number(
      String(raw.info.season ?? raw.info.dates?.[0]?.slice(0, 4) ?? '2024').slice(0, 4)
    );
    const teams = raw.info.players ?? {};
    const registry = raw.info.registry?.people ?? {};

    const playerTeamMap: Record<string, FranchiseCode> = {};
    for (const [teamName, roster] of Object.entries(teams)) {
      const mapped = normalizeFranchiseCode(TEAM_NAME_TO_CODE[teamName] ?? teamName);
      for (const pName of roster) {
        playerTeamMap[pName] = mapped;
        const key = registry[pName] || slugify(pName);
        const id = `${key}_${seasonNum}_${mapped.toLowerCase()}`;
        if (!accumulators.has(id)) {
          accumulators.set(id, {
            playerKey: key,
            name: pName,
            season: seasonNum,
            franchiseCode: mapped,
            stats: emptyStats(),
            legalBallsBowled: 0,
          });
        }
        accumulators.get(id)!.stats.matches += 1;
      }
    }

    for (const inn of raw.innings ?? []) {
      const batterMatchRuns = new Map<string, number>();
      const batterOut = new Set<string>();
      const batterFaced = new Set<string>();

      for (const ov of inn.overs ?? []) {
        let overRuns = 0;
        let overLegalBalls = 0;

        for (const del of ov.deliveries) {
          batterFaced.add(del.batter);
          const bTeam = playerTeamMap[del.batter];
          const bowlTeam = playerTeamMap[del.bowler];

          if (bTeam) {
            const bKey = `${registry[del.batter] || slugify(del.batter)}_${seasonNum}_${bTeam.toLowerCase()}`;
            const bAcc = accumulators.get(bKey);
            if (bAcc) {
              bAcc.stats.runs += del.runs.batter;
              if (!del.extras?.wides) {
                bAcc.stats.ballsFaced += 1;
              }
              if (del.runs.batter === 4) bAcc.stats.fours += 1;
              if (del.runs.batter === 6) bAcc.stats.sixes += 1;
              batterMatchRuns.set(bKey, (batterMatchRuns.get(bKey) ?? 0) + del.runs.batter);
            }
          }

          if (bowlTeam) {
            const bwKey = `${registry[del.bowler] || slugify(del.bowler)}_${seasonNum}_${bowlTeam.toLowerCase()}`;
            const bwAcc = accumulators.get(bwKey);
            if (bwAcc) {
              const isLegal = !del.extras?.wides && !del.extras?.noballs;
              if (isLegal) {
                bwAcc.legalBallsBowled += 1;
                overLegalBalls += 1;
              }
              const conceded = del.runs.batter + (del.extras?.wides ?? 0) + (del.extras?.noballs ?? 0);
              bwAcc.stats.runsConceded += conceded;
              overRuns += conceded;
              if (del.runs.total === 0 && isLegal) bwAcc.stats.dots += 1;
              for (const w of del.wickets ?? []) {
                if (w.kind !== 'run out') {
                  bwAcc.stats.wickets += 1;
                }
                batterOut.add(w.player_out);
              }
            }
          }
        }

        if (overLegalBalls === 6 && overRuns === 0 && inn.overs) {
          // Maiden tracking simplified
        }
      }

      for (const bName of batterFaced) {
        const bTeam = playerTeamMap[bName];
        if (!bTeam) continue;
        const bKey = `${registry[bName] || slugify(bName)}_${seasonNum}_${bTeam.toLowerCase()}`;
        const acc = accumulators.get(bKey);
        if (acc) {
          acc.stats.innings += 1;
          if (!batterOut.has(bName)) acc.stats.notOuts += 1;
          const mRuns = batterMatchRuns.get(bKey) ?? 0;
          if (mRuns > acc.stats.highScore) acc.stats.highScore = mRuns;
          if (mRuns >= 100) acc.stats.hundreds += 1;
          else if (mRuns >= 50) acc.stats.fifties += 1;
        }
      }
    }
  }

  const players: PlayerSeason[] = [];
  for (const [id, acc] of accumulators.entries()) {
    const completedOvers = Math.floor(acc.legalBallsBowled / 6);
    const remBalls = acc.legalBallsBowled % 6;
    acc.stats.oversBowled = Number(`${completedOvers}.${remBalls}`);

    const role = inferRole(acc.stats);
    const bat = computeBattingRating(acc.stats, acc.season, role);
    const bowl = computeBowlingRating(acc.stats, acc.season, role);
    const ar = computeAllRounderRating(bat, bowl, acc.stats);
    const overall = computeOverallRating(role, bat, bowl, ar);

    players.push({
      id,
      playerKey: acc.playerKey,
      name: acc.name,
      season: acc.season,
      franchiseCode: acc.franchiseCode,
      isDefunctTeam: isDefunctFranchise(acc.franchiseCode),
      role,
      isOverseas: false, // Enrich from player metadata CSV if available
      battingHand: 'RHB' as BattingHand,
      battingOrder: inferBattingOrder(role, acc.stats),
      bowlingStyle: (role === 'BOWL' || role === 'AR' ? 'Right-arm fast' : 'None') as BowlingStyle,
      ratings: { batting: bat, bowling: bowl, allRounder: ar, overall },
      phase: {
        batting: { powerplay: bat, middle: bat, death: bat },
        bowling: { powerplay: bowl, middle: bowl, death: bowl },
      },
      stats: acc.stats,
    });
  }

  fs.writeFileSync(outPath, JSON.stringify(players, null, 2));
  console.log(`Wrote ${players.length} player-season entries to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
