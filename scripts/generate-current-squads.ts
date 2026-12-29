/**
 * Builds src/data/currentSquads.json for the 10 real-life IPL franchises:
 * - GT uses the exact 25-player IPL 2027 squad.
 * - All other 9 franchises use their latest (2026 -> 2025 -> 2024) real players from players.json (22 each).
 *
 * Run: npx tsx scripts/generate-current-squads.ts
 */

import fs from 'fs';
import path from 'path';
import playersData from '../src/data/players.json';
import { ACTIVE_FRANCHISES } from '../src/data/franchises';
import {
  computeAllRounderRating,
  computeBattingRating,
  computeBowlingRating,
  computeOverallRating,
  clampRating,
} from '../src/lib/engine/ratings';
import {
  ActiveFranchiseCode,
  BattingHand,
  BattingOrder,
  BowlingStyle,
  PlayerRole,
  PlayerSeason,
  PlayerSeasonStats,
} from '../src/types/player';

interface GT2027Spec {
  name: string;
  playerKey: string;
  role: PlayerRole;
  isOverseas: boolean;
  battingHand: BattingHand;
  battingOrder: BattingOrder;
  bowlingStyle: BowlingStyle;
  tier: number;
}

const GT_2027_SQUAD: GT2027Spec[] = [
  // Batters (5)
  { name: 'Shubman Gill', playerKey: 'shubman_gill', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', tier: 1.12 },
  { name: 'Sai Sudharsan', playerKey: 'sai_sudharsan', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', tier: 1.08 },
  { name: 'Tom Banton', playerKey: 'tom_banton', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', tier: 0.94 },
  { name: 'Md Kounain Quraishi', playerKey: 'md_kounain_quraishi', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', tier: 0.84 },
  { name: 'Yash Rathod', playerKey: 'yash_rathod', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', tier: 0.85 },

  // Wicketkeepers (3)
  { name: 'Jos Buttler', playerKey: 'jos_buttler', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', tier: 1.06 },
  { name: 'Anuj Rawat', playerKey: 'anuj_rawat', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', tier: 0.88 },
  { name: 'Kumar Kushagra', playerKey: 'kumar_kushagra', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', tier: 0.87 },

  // All-rounders (7)
  { name: 'Glenn Phillips', playerKey: 'glenn_phillips', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', tier: 0.96 },
  { name: 'Jason Holder', playerKey: 'jason_holder', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', tier: 0.95 },
  { name: 'Nishant Sindhu', playerKey: 'nishant_sindhu', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', tier: 0.88 },
  { name: 'Rahul Tewatia', playerKey: 'rahul_tewatia', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', tier: 0.94 },
  { name: 'R Sai Kishore', playerKey: 'sai_kishore', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', tier: 0.96 },
  { name: 'Suryansh Shedge', playerKey: 'suryansh_shedge', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', tier: 0.89 },
  { name: 'Washington Sundar', playerKey: 'washington_sundar', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', tier: 0.95 },

  // Bowlers (10)
  { name: 'Anrich Nortje', playerKey: 'anrich_nortje', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', tier: 0.98 },
  { name: 'Arshad Khan', playerKey: 'arshad_khan', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', tier: 0.9 },
  { name: 'Ashok Sharma', playerKey: 'ashok_sharma', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', tier: 0.86 },
  { name: 'Harshal Patel', playerKey: 'harshal_patel', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', tier: 0.97 },
  { name: 'Jayant Yadav', playerKey: 'jayant_yadav', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', tier: 0.88 },
  { name: 'Kagiso Rabada', playerKey: 'kagiso_rabada', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', tier: 1.02 },
  { name: 'Manav Suthar', playerKey: 'manav_suthar', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', tier: 0.89 },
  { name: 'Mohammed Siraj', playerKey: 'mohammed_siraj', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', tier: 0.98 },
  { name: 'Prasidh Krishna', playerKey: 'prasidh_krishna', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', tier: 0.97 },
  { name: 'Rashid Khan', playerKey: 'rashid_khan', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', tier: 1.06 },
];

function buildGTPlayer(spec: GT2027Spec): PlayerSeason {
  const season = 2026; // calibrated against 2026 era averages, labeled 2027 GT squad
  const matches = 14;
  const isBat = spec.role === 'BAT' || spec.role === 'WK';
  const isBowl = spec.role === 'BOWL';
  const isAR = spec.role === 'AR';

  const innings = isBowl ? 3 : matches;
  const runs = isBowl
    ? Math.round(24 * spec.tier)
    : isAR
    ? Math.round(260 * spec.tier)
    : Math.round(490 * spec.tier);
  const sr = (isBowl ? 110 : isAR ? 148 : 146) * (0.94 + spec.tier * 0.06);
  const ballsFaced = Math.max(12, Math.round((runs / sr) * 100));
  const notOuts = isBowl ? 2 : spec.battingOrder === 'Finisher' ? 4 : 2;
  const fours = Math.round((runs * 0.44) / 4);
  const sixes = Math.round((runs * 0.28) / 6);
  const highScore = Math.min(112, Math.round(runs * 0.21));

  const oversBowled = isBat ? 0 : isAR ? Math.round(34 * spec.tier) : Math.round(52 * spec.tier);
  const econ = 8.9 / spec.tier;
  const runsConceded = Math.round(oversBowled * econ);
  const wickets = isBat ? 0 : isAR ? Math.round(11 * spec.tier) : Math.round(19 * spec.tier);
  const dots = Math.round(oversBowled * 6 * (0.37 * spec.tier));

  const stats: PlayerSeasonStats = {
    matches,
    innings,
    runs,
    ballsFaced,
    notOuts,
    fours,
    sixes,
    fifties: Math.floor(runs / 140),
    hundreds: highScore >= 100 ? 1 : 0,
    highScore,
    oversBowled,
    runsConceded,
    wickets,
    maidens: oversBowled > 45 ? 1 : 0,
    dots,
    catches: spec.role === 'WK' ? 10 : 6,
    stumpings: spec.role === 'WK' ? 2 : 0,
  };

  const bat = computeBattingRating(stats, season, spec.role);
  const bowl = computeBowlingRating(stats, season, spec.role);
  const ar = computeAllRounderRating(bat, bowl, stats);
  const overall = computeOverallRating(spec.role, bat, bowl, ar);

  const isSpin =
    spec.bowlingStyle.includes('break') ||
    spec.bowlingStyle.includes('orthodox') ||
    spec.bowlingStyle.includes('spin');

  return {
    id: `${spec.playerKey}_2027_gt`,
    playerKey: spec.playerKey,
    name: spec.name,
    season: 2027,
    franchiseCode: 'GT',
    isDefunctTeam: false,
    role: spec.role,
    isOverseas: spec.isOverseas,
    battingHand: spec.battingHand,
    battingOrder: spec.battingOrder,
    bowlingStyle: spec.bowlingStyle,
    ratings: { batting: bat, bowling: bowl, allRounder: ar, overall },
    phase: {
      batting: {
        powerplay: clampRating(
          bat + (spec.battingOrder === 'Opener' ? 5 : spec.battingOrder === 'Finisher' ? -5 : 0)
        ),
        middle: clampRating(
          bat + (spec.battingOrder === 'Middle' || spec.battingOrder === 'Top' ? 3 : -1)
        ),
        death: clampRating(
          bat + (spec.battingOrder === 'Finisher' ? 7 : spec.battingOrder === 'Opener' ? -3 : 1)
        ),
      },
      bowling: {
        powerplay: clampRating(bowl + (isSpin ? -5 : 4)),
        middle: clampRating(bowl + (isSpin ? 6 : -2)),
        death: clampRating(bowl + (isSpin ? -7 : 5)),
      },
    },
    stats,
  };
}

function main() {
  const all = playersData as PlayerSeason[];
  const result = {} as Record<ActiveFranchiseCode, PlayerSeason[]>;

  for (const f of ACTIVE_FRANCHISES) {
    if (f.code === 'GT') {
      result.GT = GT_2027_SQUAD.map(buildGTPlayer);
      const gtOS = result.GT.filter((x) => x.isOverseas).length;
      const gtWK = result.GT.filter((x) => x.role === 'WK').length;
      const gtBowl = result.GT.filter((x) => x.role === 'BOWL' || x.role === 'AR').length;
      console.log(`GT (IPL 2027): ${result.GT.length} players (OS: ${gtOS}, WK: ${gtWK}, BWL/AR: ${gtBowl})`);
      continue;
    }

    const teamPlayers = all
      .filter((p) => p.franchiseCode === f.code)
      .sort((a, b) => b.season - a.season || b.ratings.overall - a.ratings.overall);

    const seen = new Set<string>();
    const squad: PlayerSeason[] = [];
    let osCount = 0;

    for (const p of teamPlayers) {
      if (squad.length >= 22) break;
      if (seen.has(p.playerKey)) continue;
      if (p.isOverseas && osCount >= 8) continue;
      seen.add(p.playerKey);
      squad.push(p);
      if (p.isOverseas) osCount += 1;
    }

    result[f.code as ActiveFranchiseCode] = squad;
    console.log(
      `${f.code}: ${squad.length} players (OS: ${osCount}, WK: ${
        squad.filter((x) => x.role === 'WK').length
      }, BWL/AR: ${
        squad.filter((x) => x.role === 'BOWL' || x.role === 'AR').length
      })`
    );
  }

  const outPath = path.resolve(process.cwd(), 'src/data/currentSquads.json');
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
  console.log(`Wrote ${outPath}`);
}

main();
