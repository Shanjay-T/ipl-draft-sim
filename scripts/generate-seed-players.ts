/**
 * Generates 330+ realistic All-Time IPL player-season entries (2008-2026)
 * into src/data/players.json using era-normalized ratings from src/lib/engine/ratings.ts.
 *
 * Run: npx tsx scripts/generate-seed-players.ts
 */

import fs from 'fs';
import path from 'path';
import {
  computeAllRounderRating,
  computeBattingRating,
  computeBowlingRating,
  computeOverallRating,
  clampRating,
} from '../src/lib/engine/ratings';
import { isDefunctFranchise, normalizeFranchiseCode } from '../src/data/franchises';
import {
  BattingHand,
  BattingOrder,
  BowlingStyle,
  PlayerRole,
  PlayerSeason,
  PlayerSeasonStats,
} from '../src/types/player';

interface SeedEntry {
  playerKey: string;
  name: string;
  season: number;
  team: string;
  role: PlayerRole;
  isOverseas: boolean;
  battingHand: BattingHand;
  battingOrder: BattingOrder;
  bowlingStyle: BowlingStyle;
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  notOuts: number;
  fours: number;
  sixes: number;
  highScore: number;
  overs: number;
  runsConceded: number;
  wickets: number;
  dots: number;
  catches?: number;
  stumpings?: number;
}

const CURATED_SEEDS: SeedEntry[] = [
  // === ICONIC & MODERN INDIAN STARS ===
  { playerKey: 'virat_kohli', name: 'Virat Kohli', season: 2016, team: 'RCB', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Right-arm medium', matches: 16, innings: 16, runs: 973, balls: 640, notOuts: 4, fours: 83, sixes: 38, highScore: 113, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'virat_kohli', name: 'Virat Kohli', season: 2024, team: 'RCB', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 15, innings: 15, runs: 741, balls: 479, notOuts: 3, fours: 62, sixes: 38, highScore: 113, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'virat_kohli', name: 'Virat Kohli', season: 2026, team: 'RCB', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 645, balls: 425, notOuts: 2, fours: 56, sixes: 28, highScore: 102, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'ms_dhoni', name: 'MS Dhoni', season: 2018, team: 'CSK', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 16, innings: 15, runs: 455, balls: 302, notOuts: 9, fours: 24, sixes: 30, highScore: 79, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 11, stumpings: 3 },
  { playerKey: 'ms_dhoni', name: 'MS Dhoni', season: 2013, team: 'CSK', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 18, innings: 16, runs: 461, balls: 283, notOuts: 5, fours: 32, sixes: 25, highScore: 67, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 15, stumpings: 2 },
  { playerKey: 'ms_dhoni', name: 'MS Dhoni', season: 2026, team: 'CSK', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 14, innings: 11, runs: 215, balls: 112, notOuts: 6, fours: 16, sixes: 18, highScore: 44, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 9, stumpings: 3 },
  { playerKey: 'rohit_sharma', name: 'Rohit Sharma', season: 2013, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', matches: 19, innings: 19, runs: 538, balls: 409, notOuts: 5, fours: 35, sixes: 28, highScore: 79, overs: 1, runsConceded: 8, wickets: 0, dots: 2 },
  { playerKey: 'rohit_sharma', name: 'Rohit Sharma', season: 2024, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 417, balls: 278, notOuts: 1, fours: 45, sixes: 23, highScore: 105, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'rohit_sharma', name: 'Rohit Sharma', season: 2009, team: 'DCH', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', matches: 16, innings: 16, runs: 362, balls: 315, notOuts: 3, fours: 22, sixes: 18, highScore: 52, overs: 23, runsConceded: 162, wickets: 11, dots: 48 },
  { playerKey: 'jasprit_bumrah', name: 'Jasprit Bumrah', season: 2020, team: 'MI', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 15, innings: 1, runs: 5, balls: 5, notOuts: 1, fours: 0, sixes: 0, highScore: 5, overs: 60, runsConceded: 404, wickets: 27, dots: 175 },
  { playerKey: 'jasprit_bumrah', name: 'Jasprit Bumrah', season: 2024, team: 'MI', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 13, innings: 4, runs: 16, balls: 14, notOuts: 2, fours: 2, sixes: 0, highScore: 8, overs: 51.5, runsConceded: 336, wickets: 20, dots: 156 },
  { playerKey: 'jasprit_bumrah', name: 'Jasprit Bumrah', season: 2026, team: 'MI', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 2, runs: 9, balls: 8, notOuts: 1, fours: 1, sixes: 0, highScore: 6, overs: 56, runsConceded: 382, wickets: 24, dots: 168 },
  { playerKey: 'suresh_raina', name: 'Suresh Raina', season: 2014, team: 'CSK', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Off-break', matches: 16, innings: 16, runs: 523, balls: 363, notOuts: 3, fours: 51, sixes: 19, highScore: 87, overs: 8, runsConceded: 62, wickets: 1, dots: 12 },
  { playerKey: 'suresh_raina', name: 'Suresh Raina', season: 2016, team: 'GL', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Off-break', matches: 15, innings: 15, runs: 399, balls: 312, notOuts: 1, fours: 39, sixes: 10, highScore: 75, overs: 5, runsConceded: 38, wickets: 0, dots: 8 },
  { playerKey: 'sachin_tendulkar', name: 'Sachin Tendulkar', season: 2010, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 15, innings: 15, runs: 618, balls: 466, notOuts: 2, fours: 86, sixes: 3, highScore: 89, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'virender_sehwag', name: 'Virender Sehwag', season: 2011, team: 'DD', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', matches: 11, innings: 11, runs: 424, balls: 239, notOuts: 0, fours: 49, sixes: 16, highScore: 119, overs: 2, runsConceded: 16, wickets: 0, dots: 3 },
  { playerKey: 'gautam_gambhir', name: 'Gautam Gambhir', season: 2012, team: 'KKR', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 17, innings: 17, runs: 590, balls: 411, notOuts: 2, fours: 64, sixes: 17, highScore: 93, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'yuvraj_singh', name: 'Yuvraj Singh', season: 2011, team: 'PWI', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', matches: 14, innings: 13, runs: 343, balls: 263, notOuts: 3, fours: 22, sixes: 19, highScore: 66, overs: 33, runsConceded: 242, wickets: 9, dots: 64 },
  { playerKey: 'ravindra_jadeja', name: 'Ravindra Jadeja', season: 2021, team: 'CSK', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', matches: 16, innings: 12, runs: 227, balls: 156, notOuts: 9, fours: 19, sixes: 9, highScore: 62, overs: 49, runsConceded: 346, wickets: 13, dots: 112 },
  { playerKey: 'ravindra_jadeja', name: 'Ravindra Jadeja', season: 2026, team: 'CSK', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', matches: 14, innings: 11, runs: 265, balls: 175, notOuts: 4, fours: 22, sixes: 11, highScore: 58, overs: 48, runsConceded: 378, wickets: 14, dots: 98 },
  { playerKey: 'ravichandran_ashwin', name: 'Ravichandran Ashwin', season: 2011, team: 'CSK', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', matches: 16, innings: 4, runs: 44, balls: 42, notOuts: 1, fours: 4, sixes: 0, highScore: 23, overs: 63, runsConceded: 388, wickets: 20, dots: 162 },
  { playerKey: 'hardik_pandya', name: 'Hardik Pandya', season: 2019, team: 'MI', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 16, innings: 15, runs: 402, balls: 210, notOuts: 6, fours: 28, sixes: 29, highScore: 91, overs: 42.3, runsConceded: 390, wickets: 14, dots: 82 },
  { playerKey: 'hardik_pandya', name: 'Hardik Pandya', season: 2026, team: 'MI', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm fast', matches: 14, innings: 13, runs: 350, balls: 222, notOuts: 3, fours: 26, sixes: 22, highScore: 68, overs: 38, runsConceded: 344, wickets: 13, dots: 74 },
  { playerKey: 'suryakumar_yadav', name: 'Suryakumar Yadav', season: 2023, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 16, innings: 16, runs: 605, balls: 334, notOuts: 2, fours: 65, sixes: 28, highScore: 103, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'suryakumar_yadav', name: 'Suryakumar Yadav', season: 2026, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 540, balls: 308, notOuts: 2, fours: 55, sixes: 26, highScore: 94, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'kl_rahul', name: 'KL Rahul', season: 2020, team: 'KXIP', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 670, balls: 518, notOuts: 2, fours: 58, sixes: 23, highScore: 132, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 8, stumpings: 1 },
  { playerKey: 'kl_rahul', name: 'KL Rahul', season: 2026, team: 'DC', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 520, balls: 348, notOuts: 2, fours: 46, sixes: 21, highScore: 92, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 2 },
  { playerKey: 'rishabh_pant', name: 'Rishabh Pant', season: 2018, team: 'DD', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 684, balls: 394, notOuts: 1, fours: 68, sixes: 37, highScore: 128, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 12, stumpings: 2 },
  { playerKey: 'rishabh_pant', name: 'Rishabh Pant', season: 2026, team: 'LSG', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 460, balls: 295, notOuts: 2, fours: 40, sixes: 22, highScore: 86, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 11, stumpings: 3 },
  { playerKey: 'shubman_gill', name: 'Shubman Gill', season: 2023, team: 'GT', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 17, innings: 17, runs: 890, balls: 564, notOuts: 2, fours: 85, sixes: 33, highScore: 129, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'shubman_gill', name: 'Shubman Gill', season: 2026, team: 'GT', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 585, balls: 382, notOuts: 2, fours: 58, sixes: 20, highScore: 104, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'yashasvi_jaiswal', name: 'Yashasvi Jaiswal', season: 2023, team: 'RR', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 625, balls: 382, notOuts: 1, fours: 82, sixes: 26, highScore: 124, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'yashasvi_jaiswal', name: 'Yashasvi Jaiswal', season: 2026, team: 'RR', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 560, balls: 350, notOuts: 1, fours: 66, sixes: 24, highScore: 108, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'sanju_samson', name: 'Sanju Samson', season: 2024, team: 'RR', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 15, innings: 15, runs: 531, balls: 346, notOuts: 4, fours: 48, sixes: 24, highScore: 86, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 11, stumpings: 2 },
  { playerKey: 'sanju_samson', name: 'Sanju Samson', season: 2026, team: 'RR', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 14, innings: 14, runs: 495, balls: 320, notOuts: 2, fours: 44, sixes: 23, highScore: 89, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 2 },
  { playerKey: 'shreyas_iyer', name: 'Shreyas Iyer', season: 2024, team: 'KKR', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 351, balls: 239, notOuts: 5, fours: 34, sixes: 14, highScore: 58, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'shreyas_iyer', name: 'Shreyas Iyer', season: 2026, team: 'PBKS', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 14, innings: 14, runs: 510, balls: 332, notOuts: 2, fours: 45, sixes: 22, highScore: 88, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'ruturaj_gaikwad', name: 'Ruturaj Gaikwad', season: 2021, team: 'CSK', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 16, innings: 16, runs: 635, balls: 466, notOuts: 2, fours: 64, sixes: 23, highScore: 101, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'ruturaj_gaikwad', name: 'Ruturaj Gaikwad', season: 2026, team: 'CSK', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 560, balls: 378, notOuts: 2, fours: 55, sixes: 19, highScore: 98, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'abhishek_sharma', name: 'Abhishek Sharma', season: 2024, team: 'SRH', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Slow left-arm orthodox', matches: 16, innings: 16, runs: 484, balls: 237, notOuts: 1, fours: 36, sixes: 42, highScore: 75, overs: 7, runsConceded: 58, wickets: 2, dots: 12 },
  { playerKey: 'abhishek_sharma', name: 'Abhishek Sharma', season: 2026, team: 'SRH', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Slow left-arm orthodox', matches: 14, innings: 14, runs: 515, balls: 262, notOuts: 1, fours: 44, sixes: 38, highScore: 96, overs: 10, runsConceded: 82, wickets: 4, dots: 18 },
  { playerKey: 'rinku_singh', name: 'Rinku Singh', season: 2023, team: 'KKR', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 14, innings: 14, runs: 474, balls: 317, notOuts: 6, fours: 31, sixes: 29, highScore: 67, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'rinku_singh', name: 'Rinku Singh', season: 2026, team: 'KKR', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 14, innings: 13, runs: 380, balls: 235, notOuts: 4, fours: 28, sixes: 24, highScore: 72, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'yuzvendra_chahal', name: 'Yuzvendra Chahal', season: 2022, team: 'RR', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 17, innings: 2, runs: 5, balls: 8, notOuts: 1, fours: 0, sixes: 0, highScore: 5, overs: 68, runsConceded: 527, wickets: 27, dots: 148 },
  { playerKey: 'yuzvendra_chahal', name: 'Yuzvendra Chahal', season: 2026, team: 'PBKS', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 14, innings: 1, runs: 2, balls: 4, notOuts: 1, fours: 0, sixes: 0, highScore: 2, overs: 54, runsConceded: 445, wickets: 21, dots: 112 },
  { playerKey: 'kuldeep_yadav', name: 'Kuldeep Yadav', season: 2024, team: 'DC', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm wrist-spin', matches: 11, innings: 6, runs: 49, balls: 45, notOuts: 2, fours: 5, sixes: 1, highScore: 35, overs: 43, runsConceded: 374, wickets: 16, dots: 89 },
  { playerKey: 'kuldeep_yadav', name: 'Kuldeep Yadav', season: 2026, team: 'DC', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm wrist-spin', matches: 14, innings: 4, runs: 28, balls: 24, notOuts: 2, fours: 3, sixes: 0, highScore: 14, overs: 54, runsConceded: 438, wickets: 20, dots: 120 },
  { playerKey: 'mohammed_shami', name: 'Mohammed Shami', season: 2023, team: 'GT', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 17, innings: 3, runs: 5, balls: 7, notOuts: 1, fours: 1, sixes: 0, highScore: 5, overs: 65, runsConceded: 522, wickets: 28, dots: 164 },
  { playerKey: 'arshdeep_singh', name: 'Arshdeep Singh', season: 2024, team: 'PBKS', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', matches: 14, innings: 3, runs: 11, balls: 13, notOuts: 1, fours: 1, sixes: 0, highScore: 6, overs: 50.2, runsConceded: 504, wickets: 19, dots: 108 },
  { playerKey: 'arshdeep_singh', name: 'Arshdeep Singh', season: 2026, team: 'PBKS', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', matches: 14, innings: 2, runs: 8, balls: 9, notOuts: 1, fours: 1, sixes: 0, highScore: 5, overs: 54, runsConceded: 472, wickets: 21, dots: 122 },
  { playerKey: 'bhuvneshwar_kumar', name: 'Bhuvneshwar Kumar', season: 2016, team: 'SRH', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', matches: 17, innings: 5, runs: 43, balls: 28, notOuts: 3, fours: 6, sixes: 1, highScore: 21, overs: 66, runsConceded: 490, wickets: 23, dots: 168 },
  { playerKey: 'bhuvneshwar_kumar', name: 'Bhuvneshwar Kumar', season: 2026, team: 'RCB', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', matches: 14, innings: 3, runs: 18, balls: 16, notOuts: 2, fours: 2, sixes: 0, highScore: 10, overs: 52, runsConceded: 438, wickets: 17, dots: 116 },
  { playerKey: 'axar_patel', name: 'Axar Patel', season: 2024, team: 'DC', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', matches: 14, innings: 12, runs: 235, balls: 179, notOuts: 4, fours: 15, sixes: 13, highScore: 66, overs: 44, runsConceded: 337, wickets: 11, dots: 95 },
  { playerKey: 'axar_patel', name: 'Axar Patel', season: 2026, team: 'DC', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', matches: 14, innings: 12, runs: 280, balls: 192, notOuts: 3, fours: 20, sixes: 15, highScore: 61, overs: 50, runsConceded: 392, wickets: 15, dots: 110 },
  { playerKey: 'varun_chakravarthy', name: 'Varun Chakaravarthy', season: 2024, team: 'KKR', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 15, innings: 1, runs: 0, balls: 1, notOuts: 1, fours: 0, sixes: 0, highScore: 0, overs: 50, runsConceded: 402, wickets: 21, dots: 118 },
  { playerKey: 'varun_chakravarthy', name: 'Varun Chakaravarthy', season: 2026, team: 'KKR', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 14, innings: 1, runs: 2, balls: 3, notOuts: 1, fours: 0, sixes: 0, highScore: 2, overs: 54, runsConceded: 425, wickets: 22, dots: 128 },
  { playerKey: 'mohammed_siraj', name: 'Mohammed Siraj', season: 2023, team: 'RCB', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 2, runs: 1, balls: 3, notOuts: 1, fours: 0, sixes: 0, highScore: 1, overs: 50, runsConceded: 375, wickets: 19, dots: 138 },
  { playerKey: 'mohammed_siraj', name: 'Mohammed Siraj', season: 2026, team: 'GT', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 2, runs: 6, balls: 7, notOuts: 1, fours: 1, sixes: 0, highScore: 4, overs: 52, runsConceded: 440, wickets: 18, dots: 124 },
  { playerKey: 'tilak_varma', name: 'Tilak Varma', season: 2024, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', matches: 13, innings: 13, runs: 416, balls: 278, notOuts: 3, fours: 35, sixes: 19, highScore: 65, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'tilak_varma', name: 'Tilak Varma', season: 2026, team: 'MI', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Off-break', matches: 14, innings: 14, runs: 490, balls: 315, notOuts: 2, fours: 44, sixes: 22, highScore: 88, overs: 2, runsConceded: 16, wickets: 0, dots: 3 },
  { playerKey: 'shivam_dube', name: 'Shivam Dube', season: 2024, team: 'CSK', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', matches: 14, innings: 14, runs: 396, balls: 244, notOuts: 3, fours: 28, sixes: 28, highScore: 66, overs: 1, runsConceded: 14, wickets: 1, dots: 1 },
  { playerKey: 'harshal_patel', name: 'Harshal Patel', season: 2021, team: 'RCB', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', matches: 15, innings: 8, runs: 59, balls: 46, notOuts: 4, fours: 6, sixes: 2, highScore: 31, overs: 56.2, runsConceded: 459, wickets: 32, dots: 135 },
  { playerKey: 'ishan_kishan', name: 'Ishan Kishan', season: 2020, team: 'MI', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 13, runs: 516, balls: 354, notOuts: 4, fours: 36, sixes: 30, highScore: 99, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 6, stumpings: 1 },
  { playerKey: 'ishan_kishan', name: 'Ishan Kishan', season: 2026, team: 'SRH', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 14, innings: 14, runs: 440, balls: 280, notOuts: 1, fours: 45, sixes: 22, highScore: 92, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 9, stumpings: 2 },
  { playerKey: 'dinesh_karthik', name: 'Dinesh Karthik', season: 2022, team: 'RCB', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 16, innings: 16, runs: 330, balls: 180, notOuts: 9, fours: 27, sixes: 22, highScore: 66, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 2 },
  { playerKey: 'shikhar_dhawan', name: 'Shikhar Dhawan', season: 2020, team: 'DC', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 17, innings: 17, runs: 618, balls: 427, notOuts: 3, fours: 67, sixes: 12, highScore: 106, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'zaheer_khan', name: 'Zaheer Khan', season: 2012, team: 'RCB', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', matches: 16, innings: 4, runs: 12, balls: 16, notOuts: 2, fours: 1, sixes: 0, highScore: 6, overs: 60, runsConceded: 453, wickets: 17, dots: 145 },
  { playerKey: 'anil_kumble', name: 'Anil Kumble', season: 2009, team: 'RCB', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 16, innings: 5, runs: 14, balls: 18, notOuts: 3, fours: 1, sixes: 0, highScore: 8, overs: 59.1, runsConceded: 347, wickets: 21, dots: 158 },
  { playerKey: 'harbhajan_singh', name: 'Harbhajan Singh', season: 2013, team: 'MI', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', matches: 19, innings: 11, runs: 116, balls: 85, notOuts: 4, fours: 12, sixes: 5, highScore: 25, overs: 70, runsConceded: 456, wickets: 24, dots: 172 },
  { playerKey: 'amit_mishra', name: 'Amit Mishra', season: 2013, team: 'SRH', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 17, innings: 8, runs: 79, balls: 72, notOuts: 3, fours: 7, sixes: 2, highScore: 30, overs: 62, runsConceded: 394, wickets: 21, dots: 152 },
  { playerKey: 'robin_uthappa', name: 'Robin Uthappa', season: 2014, team: 'KKR', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 16, innings: 16, runs: 660, balls: 479, notOuts: 1, fours: 74, sixes: 18, highScore: 83, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 12, stumpings: 3 },
  { playerKey: 'ambati_rayudu', name: 'Ambati Rayudu', season: 2018, team: 'CSK', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 16, innings: 16, runs: 602, balls: 402, notOuts: 2, fours: 53, sixes: 34, highScore: 100, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'sai_sudharsan', name: 'Sai Sudharsan', season: 2024, team: 'GT', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 12, innings: 12, runs: 527, balls: 373, notOuts: 1, fours: 48, sixes: 16, highScore: 103, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'sai_sudharsan', name: 'Sai Sudharsan', season: 2026, team: 'GT', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 590, balls: 405, notOuts: 2, fours: 59, sixes: 18, highScore: 105, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'riyan_parag', name: 'Riyan Parag', season: 2024, team: 'RR', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Leg-break', matches: 16, innings: 14, runs: 573, balls: 384, notOuts: 3, fours: 40, sixes: 33, highScore: 84, overs: 4, runsConceded: 35, wickets: 0, dots: 6 },
  { playerKey: 'nitish_reddy', name: 'Nitish Kumar Reddy', season: 2024, team: 'SRH', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', matches: 13, innings: 11, runs: 303, balls: 212, notOuts: 2, fours: 15, sixes: 21, highScore: 76, overs: 13.1, runsConceded: 153, wickets: 3, dots: 19 },
  { playerKey: 'harshit_rana', name: 'Harshit Rana', season: 2024, team: 'KKR', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 13, innings: 2, runs: 2, balls: 3, notOuts: 1, fours: 0, sixes: 0, highScore: 2, overs: 42.1, runsConceded: 383, wickets: 19, dots: 96 },
  { playerKey: 'mayank_yadav', name: 'Mayank Yadav', season: 2024, team: 'LSG', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 4, innings: 0, runs: 0, balls: 0, notOuts: 0, fours: 0, sixes: 0, highScore: 0, overs: 12.1, runsConceded: 85, wickets: 7, dots: 34 },
  { playerKey: 'ravi_bishnoi', name: 'Ravi Bishnoi', season: 2026, team: 'LSG', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 14, innings: 2, runs: 8, balls: 10, notOuts: 1, fours: 1, sixes: 0, highScore: 6, overs: 54, runsConceded: 418, wickets: 18, dots: 120 },
  { playerKey: 'rajat_patidar', name: 'Rajat Patidar', season: 2024, team: 'RCB', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 15, innings: 13, runs: 395, balls: 223, notOuts: 0, fours: 21, sixes: 33, highScore: 55, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'rajat_patidar', name: 'Rajat Patidar', season: 2026, team: 'RCB', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 445, balls: 265, notOuts: 1, fours: 30, sixes: 31, highScore: 78, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'dhruv_jurel', name: 'Dhruv Jurel', season: 2026, team: 'RR', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 14, innings: 12, runs: 320, balls: 205, notOuts: 4, fours: 26, sixes: 16, highScore: 62, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 2 },
  { playerKey: 'jitesh_sharma', name: 'Jitesh Sharma', season: 2026, team: 'RCB', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 14, innings: 13, runs: 310, balls: 185, notOuts: 3, fours: 24, sixes: 20, highScore: 58, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 11, stumpings: 2 },
  { playerKey: 'prabhsimran_singh', name: 'Prabhsimran Singh', season: 2026, team: 'PBKS', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 430, balls: 270, notOuts: 1, fours: 46, sixes: 21, highScore: 95, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 8, stumpings: 1 },

  // === ICONIC & MODERN OVERSEAS STARS ===
  { playerKey: 'ab_de_villiers', name: 'AB de Villiers', season: 2016, team: 'RCB', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 16, innings: 16, runs: 687, balls: 407, notOuts: 3, fours: 57, sixes: 37, highScore: 129, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 14, stumpings: 0 },
  { playerKey: 'ab_de_villiers', name: 'AB de Villiers', season: 2018, team: 'RCB', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 12, innings: 11, runs: 480, balls: 275, notOuts: 2, fours: 39, sixes: 30, highScore: 90, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'chris_gayle', name: 'Chris Gayle', season: 2012, team: 'RCB', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', matches: 15, innings: 14, runs: 733, balls: 456, notOuts: 2, fours: 46, sixes: 59, highScore: 128, overs: 6, runsConceded: 44, wickets: 2, dots: 14 },
  { playerKey: 'chris_gayle', name: 'Chris Gayle', season: 2013, team: 'RCB', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', matches: 16, innings: 16, runs: 708, balls: 453, notOuts: 4, fours: 57, sixes: 51, highScore: 175, overs: 8, runsConceded: 58, wickets: 3, dots: 18 },
  { playerKey: 'david_warner', name: 'David Warner', season: 2016, team: 'SRH', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 17, innings: 17, runs: 848, balls: 560, notOuts: 3, fours: 88, sixes: 31, highScore: 93, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'david_warner', name: 'David Warner', season: 2019, team: 'SRH', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 12, innings: 12, runs: 692, balls: 481, notOuts: 2, fours: 57, sixes: 21, highScore: 100, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'sunil_narine', name: 'Sunil Narine', season: 2012, team: 'KKR', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', matches: 15, innings: 3, runs: 9, balls: 11, notOuts: 1, fours: 1, sixes: 0, highScore: 6, overs: 59.1, runsConceded: 324, wickets: 24, dots: 176 },
  { playerKey: 'sunil_narine', name: 'Sunil Narine', season: 2024, team: 'KKR', role: 'AR', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', matches: 15, innings: 14, runs: 488, balls: 270, notOuts: 0, fours: 50, sixes: 33, highScore: 109, overs: 55, runsConceded: 368, wickets: 17, dots: 138 },
  { playerKey: 'andre_russell', name: 'Andre Russell', season: 2019, team: 'KKR', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 13, runs: 510, balls: 249, notOuts: 4, fours: 31, sixes: 52, highScore: 80, overs: 30.1, runsConceded: 287, wickets: 11, dots: 58 },
  { playerKey: 'andre_russell', name: 'Andre Russell', season: 2026, team: 'KKR', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 12, runs: 310, balls: 165, notOuts: 3, fours: 22, sixes: 27, highScore: 64, overs: 34, runsConceded: 322, wickets: 15, dots: 68 },
  { playerKey: 'rashid_khan', name: 'Rashid Khan', season: 2018, team: 'SRH', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 17, innings: 7, runs: 59, balls: 31, notOuts: 2, fours: 3, sixes: 6, highScore: 34, overs: 68, runsConceded: 458, wickets: 21, dots: 168 },
  { playerKey: 'rashid_khan', name: 'Rashid Khan', season: 2026, team: 'GT', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 14, innings: 10, runs: 135, balls: 85, notOuts: 4, fours: 11, sixes: 9, highScore: 38, overs: 56, runsConceded: 432, wickets: 19, dots: 128 },
  { playerKey: 'lasith_malinga', name: 'Lasith Malinga', season: 2011, team: 'MI', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 16, innings: 4, runs: 14, balls: 15, notOuts: 2, fours: 1, sixes: 1, highScore: 8, overs: 63, runsConceded: 375, wickets: 28, dots: 185 },
  { playerKey: 'dwayne_bravo', name: 'Dwayne Bravo', season: 2013, team: 'CSK', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', matches: 18, innings: 11, runs: 134, balls: 102, notOuts: 5, fours: 10, sixes: 6, highScore: 36, overs: 62.3, runsConceded: 497, wickets: 32, dots: 140 },
  { playerKey: 'shane_watson', name: 'Shane Watson', season: 2008, team: 'RR', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'Right-arm fast', matches: 15, innings: 15, runs: 472, balls: 311, notOuts: 5, fours: 47, sixes: 19, highScore: 76, overs: 54.1, runsConceded: 383, wickets: 17, dots: 122 },
  { playerKey: 'shane_watson', name: 'Shane Watson', season: 2018, team: 'CSK', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Right-arm medium', matches: 15, innings: 15, runs: 555, balls: 359, notOuts: 1, fours: 44, sixes: 35, highScore: 117, overs: 28, runsConceded: 251, wickets: 6, dots: 54 },
  { playerKey: 'kieron_pollard', name: 'Kieron Pollard', season: 2013, team: 'MI', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', matches: 18, innings: 18, runs: 420, balls: 281, notOuts: 8, fours: 28, sixes: 29, highScore: 66, overs: 33, runsConceded: 263, wickets: 10, dots: 64 },
  { playerKey: 'jos_buttler', name: 'Jos Buttler', season: 2022, team: 'RR', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 17, innings: 17, runs: 863, balls: 579, notOuts: 2, fours: 83, sixes: 45, highScore: 116, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 11, stumpings: 2 },
  { playerKey: 'jos_buttler', name: 'Jos Buttler', season: 2026, team: 'GT', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 14, innings: 14, runs: 525, balls: 342, notOuts: 2, fours: 50, sixes: 24, highScore: 98, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 9, stumpings: 1 },
  { playerKey: 'adam_gilchrist', name: 'Adam Gilchrist', season: 2009, team: 'DCH', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 16, innings: 16, runs: 495, balls: 325, notOuts: 0, fours: 55, sixes: 29, highScore: 85, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 8 },
  { playerKey: 'brendon_mccullum', name: 'Brendon McCullum', season: 2016, team: 'GL', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 16, innings: 16, runs: 354, balls: 256, notOuts: 0, fours: 40, sixes: 16, highScore: 60, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'steve_smith', name: 'Steve Smith', season: 2017, team: 'RPS', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 15, innings: 15, runs: 472, balls: 387, notOuts: 3, fours: 38, sixes: 12, highScore: 84, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'ben_stokes', name: 'Ben Stokes', season: 2017, team: 'RPS', role: 'AR', isOverseas: true, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm fast', matches: 12, innings: 11, runs: 316, balls: 221, notOuts: 1, fours: 22, sixes: 15, highScore: 103, overs: 44, runsConceded: 316, wickets: 12, dots: 95 },
  { playerKey: 'mahela_jayawardene', name: 'Mahela Jayawardene', season: 2011, team: 'KTK', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', matches: 13, innings: 13, runs: 299, balls: 263, notOuts: 1, fours: 34, sixes: 4, highScore: 62, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'kagiso_rabada', name: 'Kagiso Rabada', season: 2020, team: 'DC', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 17, innings: 8, runs: 56, balls: 48, notOuts: 4, fours: 4, sixes: 2, highScore: 15, overs: 65.4, runsConceded: 548, wickets: 30, dots: 152 },
  { playerKey: 'trent_boult', name: 'Trent Boult', season: 2020, team: 'MI', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', matches: 15, innings: 1, runs: 0, balls: 1, notOuts: 1, fours: 0, sixes: 0, highScore: 0, overs: 57.2, runsConceded: 457, wickets: 25, dots: 158 },
  { playerKey: 'trent_boult', name: 'Trent Boult', season: 2026, team: 'MI', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', matches: 14, innings: 1, runs: 4, balls: 4, notOuts: 1, fours: 0, sixes: 0, highScore: 4, overs: 52, runsConceded: 432, wickets: 19, dots: 126 },
  { playerKey: 'pat_cummins', name: 'Pat Cummins', season: 2024, team: 'SRH', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 16, innings: 11, runs: 136, balls: 95, notOuts: 5, fours: 10, sixes: 9, highScore: 31, overs: 61, runsConceded: 566, wickets: 18, dots: 118 },
  { playerKey: 'travis_head', name: 'Travis Head', season: 2024, team: 'SRH', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', matches: 15, innings: 15, runs: 567, balls: 296, notOuts: 1, fours: 64, sixes: 32, highScore: 102, overs: 2, runsConceded: 24, wickets: 0, dots: 2 },
  { playerKey: 'travis_head', name: 'Travis Head', season: 2026, team: 'SRH', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 540, balls: 295, notOuts: 1, fours: 60, sixes: 29, highScore: 98, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'heinrich_klaasen', name: 'Heinrich Klaasen', season: 2024, team: 'SRH', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 16, innings: 15, runs: 479, balls: 280, notOuts: 3, fours: 19, sixes: 38, highScore: 80, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 12, stumpings: 2 },
  { playerKey: 'nicholas_pooran', name: 'Nicholas Pooran', season: 2024, team: 'LSG', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 499, balls: 280, notOuts: 6, fours: 35, sixes: 36, highScore: 75, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 9, stumpings: 1 },
  { playerKey: 'nicholas_pooran', name: 'Nicholas Pooran', season: 2026, team: 'LSG', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', matches: 14, innings: 14, runs: 510, balls: 292, notOuts: 4, fours: 36, sixes: 35, highScore: 88, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 2 },
  { playerKey: 'jofra_archer', name: 'Jofra Archer', season: 2020, team: 'RR', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 10, runs: 113, balls: 63, notOuts: 4, fours: 5, sixes: 10, highScore: 27, overs: 55.4, runsConceded: 365, wickets: 20, dots: 175 },
  { playerKey: 'dale_steyn', name: 'Dale Steyn', season: 2012, team: 'DCH', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 12, innings: 4, runs: 16, balls: 18, notOuts: 2, fours: 2, sixes: 0, highScore: 9, overs: 46.2, runsConceded: 283, wickets: 18, dots: 144 },
  { playerKey: 'mitchell_starc', name: 'Mitchell Starc', season: 2015, team: 'RCB', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', matches: 13, innings: 5, runs: 22, balls: 24, notOuts: 3, fours: 2, sixes: 0, highScore: 8, overs: 43, runsConceded: 291, wickets: 20, dots: 126 },
  { playerKey: 'phil_salt', name: 'Phil Salt', season: 2024, team: 'KKR', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 12, innings: 12, runs: 435, balls: 239, notOuts: 1, fours: 50, sixes: 24, highScore: 89, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 8, stumpings: 1 },
  { playerKey: 'phil_salt', name: 'Phil Salt', season: 2026, team: 'RCB', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 485, balls: 272, notOuts: 1, fours: 54, sixes: 26, highScore: 91, overs: 0, runsConceded: 0, wickets: 0, dots: 0, catches: 10, stumpings: 2 },
  { playerKey: 'matheesha_pathirana', name: 'Matheesha Pathirana', season: 2024, team: 'CSK', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 6, innings: 0, runs: 0, balls: 0, notOuts: 0, fours: 0, sixes: 0, highScore: 0, overs: 22, runsConceded: 169, wickets: 13, dots: 62 },
  { playerKey: 'josh_hazlewood', name: 'Josh Hazlewood', season: 2026, team: 'RCB', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', matches: 14, innings: 1, runs: 4, balls: 6, notOuts: 1, fours: 0, sixes: 0, highScore: 4, overs: 54, runsConceded: 410, wickets: 20, dots: 142 },
  { playerKey: 'glenn_maxwell', name: 'Glenn Maxwell', season: 2014, team: 'KXIP', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', matches: 16, innings: 16, runs: 552, balls: 294, notOuts: 0, fours: 48, sixes: 36, highScore: 95, overs: 14, runsConceded: 122, wickets: 1, dots: 22 },
  { playerKey: 'david_miller', name: 'David Miller', season: 2013, team: 'KXIP', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', matches: 12, innings: 12, runs: 418, balls: 254, notOuts: 5, fours: 28, sixes: 24, highScore: 101, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'faf_du_plessis', name: 'Faf du Plessis', season: 2023, team: 'RCB', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', matches: 14, innings: 14, runs: 730, balls: 475, notOuts: 1, fours: 60, sixes: 36, highScore: 84, overs: 0, runsConceded: 0, wickets: 0, dots: 0 },
  { playerKey: 'imran_tahir', name: 'Imran Tahir', season: 2019, team: 'CSK', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', matches: 17, innings: 2, runs: 0, balls: 3, notOuts: 1, fours: 0, sixes: 0, highScore: 0, overs: 64.2, runsConceded: 431, wickets: 26, dots: 154 },
  { playerKey: 'liam_livingstone', name: 'Liam Livingstone', season: 2022, team: 'PBKS', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Leg-break', matches: 14, innings: 14, runs: 437, balls: 240, notOuts: 2, fours: 29, sixes: 34, highScore: 70, overs: 23, runsConceded: 202, wickets: 6, dots: 42 },
  { playerKey: 'cameron_green', name: 'Cameron Green', season: 2023, team: 'MI', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'Right-arm fast', matches: 16, innings: 16, runs: 452, balls: 282, notOuts: 7, fours: 40, sixes: 22, highScore: 100, overs: 38, runsConceded: 361, wickets: 6, dots: 62 },
  { playerKey: 'sam_curran', name: 'Sam Curran', season: 2024, team: 'PBKS', role: 'AR', isOverseas: true, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Left-arm medium', matches: 13, innings: 13, runs: 270, balls: 219, notOuts: 3, fours: 25, sixes: 10, highScore: 63, overs: 42.4, runsConceded: 433, wickets: 16, dots: 84 },
];

// Additional realistic Indian & Overseas roster depth across 2008-2026 to reach 330+ entries
interface ArchetypeTemplate {
  name: string;
  playerKey: string;
  isOverseas: boolean;
  role: PlayerRole;
  battingHand: BattingHand;
  battingOrder: BattingOrder;
  bowlingStyle: BowlingStyle;
  team?: string;
  teamsAndSeasons: Array<[string, number, number]>; // [team, season, tier (0.75-1.15)]
}

const ROSTER_TEMPLATES: ArchetypeTemplate[] = [
  // Indian Batters & WKs
  { name: 'Ajinkya Rahane', playerKey: 'ajinkya_rahane', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['RR', 2012, 1.0], ['RR', 2015, 0.98], ['RPS', 2016, 0.95], ['CSK', 2023, 0.96], ['KKR', 2025, 0.92]] },
  { name: 'Shubman Gill', playerKey: 'shubman_gill', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['KKR', 2020, 0.92], ['GT', 2022, 0.96]] },
  { name: 'Prithvi Shaw', playerKey: 'prithvi_shaw', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['DC', 2021, 0.98], ['DC', 2024, 0.86]] },
  { name: 'Devdutt Padikkal', playerKey: 'devdutt_padikkal', isOverseas: false, role: 'BAT', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['RCB', 2020, 0.94], ['RCB', 2021, 0.95], ['RCB', 2026, 0.9]] },
  { name: 'Mayank Agarwal', playerKey: 'mayank_agarwal', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['KXIP', 2020, 1.0], ['PBKS', 2021, 0.96], ['SRH', 2023, 0.85]] },
  { name: 'Manish Pandey', playerKey: 'manish_pandey', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['RCB', 2009, 0.92], ['KKR', 2014, 0.96], ['SRH', 2020, 0.9]] },
  { name: 'Nitish Rana', playerKey: 'nitish_rana', isOverseas: false, role: 'BAT', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['MI', 2017, 0.92], ['KKR', 2021, 0.94], ['KKR', 2023, 0.95], ['RR', 2025, 0.9]] },
  { name: 'Rahul Tripathi', playerKey: 'rahul_tripathi', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['RPS', 2017, 0.96], ['KKR', 2021, 0.94], ['SRH', 2022, 0.97], ['CSK', 2025, 0.88]] },
  { name: 'Deepak Hooda', playerKey: 'deepak_hooda', isOverseas: false, role: 'AR', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['LSG', 2022, 0.96], ['CSK', 2025, 0.84]] },
  { name: 'Venkatesh Iyer', playerKey: 'venkatesh_iyer', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['KKR', 2021, 0.98], ['KKR', 2024, 0.97], ['KKR', 2026, 0.94]] },
  { name: 'Shashank Singh', playerKey: 'shashank_singh', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', teamsAndSeasons: [['PBKS', 2024, 0.98], ['PBKS', 2026, 0.94]] },
  { name: 'Ashutosh Sharma', playerKey: 'ashutosh_sharma', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', teamsAndSeasons: [['PBKS', 2024, 0.95], ['DC', 2026, 0.92]] },
  { name: 'Nehal Wadhera', playerKey: 'nehal_wadhera', isOverseas: false, role: 'BAT', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', teamsAndSeasons: [['MI', 2023, 0.88], ['PBKS', 2026, 0.9]] },
  { name: 'Abishek Porel', playerKey: 'abishek_porel', isOverseas: false, role: 'WK', battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['DC', 2024, 0.92], ['DC', 2026, 0.94]] },
  { playerKey: 'wriddhiman_saha', name: 'Wriddhiman Saha', isOverseas: false, role: 'WK', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['KXIP', 2014, 0.98], ['SRH', 2020, 0.9], ['GT', 2022, 0.92]] },
  { playerKey: 'parthiv_patel', name: 'Parthiv Patel', isOverseas: false, role: 'WK', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['CSK', 2008, 0.9], ['KTK', 2011, 0.88], ['MI', 2017, 0.92], ['RCB', 2019, 0.9]] },
  { playerKey: 'naman_ojha', name: 'Naman Ojha', isOverseas: false, role: 'WK', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['RR', 2009, 0.88], ['SRH', 2016, 0.87]] },
  { playerKey: 'karun_nair', name: 'Karun Nair', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['DD', 2016, 0.92], ['DC', 2025, 0.9]] },
  { playerKey: 'murali_vijay', name: 'Murali Vijay', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['CSK', 2010, 0.98], ['CSK', 2011, 0.96], ['KXIP', 2016, 0.92]] },
  { playerKey: 'subramaniam_badrinath', name: 'S Badrinath', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', teamsAndSeasons: [['CSK', 2010, 0.92], ['CSK', 2011, 0.94]] },
  { playerKey: 'yusuf_pathan', name: 'Yusuf Pathan', isOverseas: false, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', teamsAndSeasons: [['RR', 2008, 1.02], ['KKR', 2014, 0.96], ['SRH', 2018, 0.88]] },
  { playerKey: 'irfan_pathan', name: 'Irfan Pathan', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Left-arm medium', teamsAndSeasons: [['KXIP', 2008, 0.95], ['DD', 2012, 0.92], ['RPS', 2016, 0.84]] },
  { playerKey: 'krunal_pandya', name: 'Krunal Pandya', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['MI', 2017, 0.96], ['MI', 2020, 0.92], ['LSG', 2024, 0.9], ['RCB', 2026, 0.92]] },
  { playerKey: 'washington_sundar', name: 'Washington Sundar', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['RPS', 2017, 0.94], ['RCB', 2020, 0.92], ['GT', 2026, 0.94]] },
  { playerKey: 'deepak_chahar', name: 'Deepak Chahar', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['CSK', 2019, 0.98], ['CSK', 2021, 0.94], ['MI', 2026, 0.91]] },
  { playerKey: 'shardul_thakur', name: 'Shardul Thakur', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['CSK', 2021, 0.96], ['DC', 2022, 0.9], ['LSG', 2025, 0.89]] },
  { playerKey: 'umesh_yadav', name: 'Umesh Yadav', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['KKR', 2014, 0.92], ['RCB', 2018, 0.97], ['KKR', 2022, 0.95], ['GT', 2024, 0.86]] },
  { playerKey: 'ishant_sharma', name: 'Ishant Sharma', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['DCH', 2011, 0.93], ['DC', 2019, 0.94], ['GT', 2025, 0.88]] },
  { playerKey: 'ashish_nehra', name: 'Ashish Nehra', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['DD', 2009, 0.95], ['CSK', 2015, 0.98], ['SRH', 2016, 0.94]] },
  { playerKey: 'rp_singh', name: 'RP Singh', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['DCH', 2009, 1.0], ['KTK', 2011, 0.92]] },
  { playerKey: 'munaf_patel', name: 'Munaf Patel', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['RR', 2008, 0.94], ['MI', 2011, 0.97]] },
  { playerKey: 'pragyan_ojha', name: 'Pragyan Ojha', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['DCH', 2010, 0.98], ['MI', 2013, 0.94]] },
  { playerKey: 'piyush_chawla', name: 'Piyush Chawla', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['KXIP', 2008, 0.94], ['KKR', 2014, 0.95], ['MI', 2023, 0.96]] },
  { playerKey: 'rahul_chahar', name: 'Rahul Chahar', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['MI', 2019, 0.93], ['MI', 2021, 0.94], ['SRH', 2025, 0.88]] },
  { playerKey: 'sai_kishore', name: 'R Sai Kishore', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['GT', 2024, 0.92], ['GT', 2026, 0.95]] },
  { playerKey: 'avesh_khan', name: 'Avesh Khan', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['DC', 2021, 0.98], ['LSG', 2022, 0.94], ['RR', 2024, 0.93], ['LSG', 2026, 0.92]] },
  { playerKey: 'mohsin_khan', name: 'Mohsin Khan', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['LSG', 2022, 0.97], ['LSG', 2024, 0.91]] },
  { playerKey: 't_natarajan', name: 'T Natarajan', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['SRH', 2020, 0.95], ['SRH', 2024, 0.96], ['DC', 2026, 0.93]] },
  { playerKey: 'khaleel_ahmed', name: 'Khaleel Ahmed', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['SRH', 2019, 0.94], ['DC', 2024, 0.93], ['CSK', 2026, 0.94]] },
  { playerKey: 'mukesh_kumar', name: 'Mukesh Kumar', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['DC', 2024, 0.92], ['DC', 2026, 0.91]] },
  { playerKey: 'yash_dayal', name: 'Yash Dayal', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['GT', 2022, 0.89], ['RCB', 2024, 0.93], ['RCB', 2026, 0.92]] },
  { playerKey: 'prasidh_krishna', name: 'Prasidh Krishna', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['RR', 2022, 0.96], ['GT', 2026, 0.95]] },
  { playerKey: 'sandeep_sharma', name: 'Sandeep Sharma', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['KXIP', 2014, 0.95], ['SRH', 2020, 0.92], ['RR', 2024, 0.95], ['RR', 2026, 0.93]] },
  { playerKey: 'jaydev_unadkat', name: 'Jaydev Unadkat', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['RPS', 2017, 1.0], ['SRH', 2024, 0.88]] },
  { playerKey: 'rahul_tewatia', name: 'Rahul Tewatia', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['RR', 2020, 0.94], ['GT', 2022, 0.95], ['GT', 2026, 0.92]] },
  { playerKey: 'shahrukh_khan', name: 'Shahrukh Khan', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', teamsAndSeasons: [['PBKS', 2023, 0.88], ['GT', 2026, 0.9]] },
  { playerKey: 'abdul_samad', name: 'Abdul Samad', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['SRH', 2024, 0.9], ['LSG', 2026, 0.91]] },
  { playerKey: 'ayush_badoni', name: 'Ayush Badoni', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['LSG', 2022, 0.89], ['LSG', 2026, 0.93]] },
  { playerKey: 'ramandeep_singh', name: 'Ramandeep Singh', isOverseas: false, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['KKR', 2024, 0.94], ['KKR', 2026, 0.92]] },
  { playerKey: 'angkrish_raghuvanshi', name: 'Angkrish Raghuvanshi', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['KKR', 2024, 0.9], ['KKR', 2026, 0.93]] },
  { playerKey: 'naman_dhir', name: 'Naman Dhir', isOverseas: false, role: 'AR', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['MI', 2024, 0.88], ['MI', 2026, 0.92]] },
  { playerKey: 'dhawal_kulkarni', name: 'Dhawal Kulkarni', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['GL', 2016, 0.93], ['RR', 2018, 0.89]] },
  { playerKey: 'praveen_kumar', name: 'Praveen Kumar', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['RCB', 2010, 0.93], ['GL', 2016, 0.9]] },
  { playerKey: 'vinay_kumar', name: 'Vinay Kumar', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['KTK', 2011, 0.92], ['RCB', 2013, 0.96]] },
  { playerKey: 's_sreesanth', name: 'S Sreesanth', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['KXIP', 2008, 0.95], ['KTK', 2011, 0.88]] },
  { playerKey: 'laxmipathy_balaji', name: 'L Balaji', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['CSK', 2008, 0.93], ['KKR', 2012, 0.94]] },
  { playerKey: 'ashok_dinda', name: 'Ashok Dinda', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['PWI', 2013, 0.91], ['RPS', 2016, 0.9]] },
  { playerKey: 'ravindra_jadeja', name: 'Ravindra Jadeja', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['RR', 2008, 0.9], ['KTK', 2011, 0.92], ['GL', 2016, 0.9]] },
  { playerKey: 'shahbaz_ahmed', name: 'Shahbaz Ahmed', isOverseas: false, role: 'AR', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['RCB', 2022, 0.9], ['SRH', 2024, 0.91], ['LSG', 2026, 0.89]] },
  { playerKey: 'suyash_sharma', name: 'Suyash Sharma', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['KKR', 2023, 0.9], ['RCB', 2026, 0.91]] },
  { playerKey: 'tushar_deshpande', name: 'Tushar Deshpande', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['CSK', 2023, 0.93], ['CSK', 2024, 0.94], ['RR', 2026, 0.9]] },
  { playerKey: 'mukesh_choudhary', name: 'Mukesh Choudhary', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm medium', teamsAndSeasons: [['CSK', 2022, 0.92]] },
  { playerKey: 'vaibhav_arora', name: 'Vaibhav Arora', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['KKR', 2024, 0.92], ['KKR', 2026, 0.91]] },
  { playerKey: 'kartik_tyagi', name: 'Kartik Tyagi', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['RR', 2021, 0.88]] },
  { playerKey: 'umran_malik', name: 'Umran Malik', isOverseas: false, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['SRH', 2022, 0.95]] },
  { playerKey: 'chetan_sakariya', name: 'Chetan Sakariya', isOverseas: false, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm medium', teamsAndSeasons: [['RR', 2021, 0.91]] },
  { playerKey: 'akshdeep_nath', name: 'Akshdeep Nath', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', teamsAndSeasons: [['GL', 2016, 0.82]] },
  { playerKey: 'kedar_jadhav', name: 'Kedar Jadhav', isOverseas: false, role: 'WK', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['RCB', 2017, 0.92], ['CSK', 2018, 0.88]] },
  { playerKey: 'manvinder_bisla', name: 'Manvinder Bisla', isOverseas: false, role: 'WK', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['KKR', 2012, 0.91]] },
  { playerKey: 'swapnil_asnodkar', name: 'Swapnil Asnodkar', isOverseas: false, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['RR', 2008, 0.9]] },

  // Overseas Stars & Legends
  { playerKey: 'shane_warne', name: 'Shane Warne', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['RR', 2008, 1.0], ['RR', 2010, 0.94]] },
  { playerKey: 'shaun_marsh', name: 'Shaun Marsh', isOverseas: true, role: 'BAT', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['KXIP', 2008, 1.05], ['KXIP', 2011, 0.96]] },
  { playerKey: 'matthew_hayden', name: 'Matthew Hayden', isOverseas: true, role: 'BAT', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['CSK', 2009, 1.02], ['CSK', 2010, 0.94]] },
  { playerKey: 'michael_hussey', name: 'Michael Hussey', isOverseas: true, role: 'BAT', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['CSK', 2011, 0.97], ['CSK', 2013, 1.03]] },
  { playerKey: 'jacques_kallis', name: 'Jacques Kallis', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['RCB', 2010, 1.0], ['KKR', 2012, 0.96]] },
  { playerKey: 'kumar_sangakkara', name: 'Kumar Sangakkara', isOverseas: true, role: 'WK', battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['KXIP', 2009, 0.95], ['DCH', 2011, 0.92], ['SRH', 2013, 0.88]] },
  { playerKey: 'andrew_symonds', name: 'Andrew Symonds', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['DCH', 2009, 0.98], ['DCH', 2010, 0.95]] },
  { playerKey: 'morne_morkel', name: 'Morne Morkel', isOverseas: true, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['DD', 2012, 1.02], ['KKR', 2014, 0.94]] },
  { playerKey: 'mitchell_johnson', name: 'Mitchell Johnson', isOverseas: true, role: 'BOWL', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['MI', 2013, 1.0], ['KXIP', 2014, 0.95]] },
  { playerKey: 'quinton_de_kock', name: 'Quinton de Kock', isOverseas: true, role: 'WK', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['MI', 2019, 0.98], ['MI', 2020, 0.97], ['LSG', 2022, 0.99], ['KKR', 2025, 0.92]] },
  { playerKey: 'jonny_bairstow', name: 'Jonny Bairstow', isOverseas: true, role: 'WK', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['SRH', 2019, 1.02], ['PBKS', 2024, 0.93]] },
  { playerKey: 'kane_williamson', name: 'Kane Williamson', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', teamsAndSeasons: [['SRH', 2018, 1.04], ['SRH', 2020, 0.95]] },
  { playerKey: 'glenn_mcgrath', name: 'Glenn McGrath', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['DD', 2008, 0.96]] },
  { playerKey: 'muttiah_muralitharan', name: 'M Muralitharan', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', teamsAndSeasons: [['CSK', 2008, 0.96], ['KTK', 2011, 0.92], ['RCB', 2012, 0.95]] },
  { playerKey: 'albie_morkel', name: 'Albie Morkel', isOverseas: true, role: 'AR', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['CSK', 2008, 0.96], ['CSK', 2011, 0.95]] },
  { playerKey: 'aaron_finch', name: 'Aaron Finch', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['PWI', 2013, 0.92], ['GL', 2016, 0.95]] },
  { playerKey: 'dwayne_smith', name: 'Dwayne Smith', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['MI', 2013, 0.95], ['CSK', 2014, 0.98], ['GL', 2016, 0.93]] },
  { playerKey: 'marcus_stoinis', name: 'Marcus Stoinis', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['DC', 2020, 0.97], ['LSG', 2024, 0.96], ['PBKS', 2026, 0.95]] },
  { playerKey: 'mitchell_marsh', name: 'Mitchell Marsh', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['PWI', 2013, 0.88], ['DC', 2022, 0.93], ['LSG', 2026, 0.94]] },
  { playerKey: 'jake_fraser_mcgurk', name: 'Jake Fraser-McGurk', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['DC', 2024, 0.99], ['DC', 2026, 0.94]] },
  { playerKey: 'tristan_stubbs', name: 'Tristan Stubbs', isOverseas: true, role: 'WK', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', teamsAndSeasons: [['DC', 2024, 0.98], ['DC', 2026, 0.96]] },
  { playerKey: 'shimron_hetmyer', name: 'Shimron Hetmyer', isOverseas: true, role: 'BAT', battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', teamsAndSeasons: [['RR', 2022, 0.96], ['RR', 2024, 0.93], ['RR', 2026, 0.92]] },
  { playerKey: 'rovman_powell', name: 'Rovman Powell', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['DC', 2022, 0.9], ['RR', 2024, 0.89], ['KKR', 2026, 0.9]] },
  { playerKey: 'tim_david', name: 'Tim David', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', teamsAndSeasons: [['MI', 2022, 0.95], ['MI', 2024, 0.92], ['RCB', 2026, 0.93]] },
  { playerKey: 'devon_conway', name: 'Devon Conway', isOverseas: true, role: 'WK', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['CSK', 2023, 1.01], ['CSK', 2026, 0.94]] },
  { playerKey: 'rachin_ravindra', name: 'Rachin Ravindra', isOverseas: true, role: 'AR', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['CSK', 2024, 0.92], ['CSK', 2026, 0.93]] },
  { playerKey: 'noor_ahmad', name: 'Noor Ahmad', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm wrist-spin', teamsAndSeasons: [['GT', 2023, 0.95], ['CSK', 2026, 0.97]] },
  { playerKey: 'wanindu_hasaranga', name: 'Wanindu Hasaranga', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', teamsAndSeasons: [['RCB', 2022, 0.99], ['RR', 2026, 0.94]] },
  { playerKey: 'maheesh_theekshana', name: 'Maheesh Theekshana', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', teamsAndSeasons: [['CSK', 2023, 0.93], ['RR', 2026, 0.91]] },
  { playerKey: 'marco_jansen', name: 'Marco Jansen', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', teamsAndSeasons: [['SRH', 2023, 0.91], ['PBKS', 2026, 0.94]] },
  { playerKey: 'anrich_nortje', name: 'Anrich Nortje', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['DC', 2020, 0.98], ['KKR', 2026, 0.92]] },
  { playerKey: 'lockie_ferguson', name: 'Lockie Ferguson', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['KKR', 2021, 0.96], ['PBKS', 2026, 0.92]] },
  { playerKey: 'ryan_rickelton', name: 'Ryan Rickelton', isOverseas: true, role: 'WK', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['MI', 2025, 0.93], ['MI', 2026, 0.95]] },
  { playerKey: 'will_jacks', name: 'Will Jacks', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'Off-break', teamsAndSeasons: [['RCB', 2024, 0.96], ['MI', 2026, 0.93]] },
  { playerKey: 'aiden_markram', name: 'Aiden Markram', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['SRH', 2022, 0.95], ['LSG', 2026, 0.92]] },
  { playerKey: 'glenn_phillips', name: 'Glenn Phillips', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', teamsAndSeasons: [['GT', 2026, 0.92]] },
  { playerKey: 'matt_henry', name: 'Matt Henry', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['LSG', 2024, 0.89]] },
  { playerKey: 'nathan_ellis', name: 'Nathan Ellis', isOverseas: true, role: 'BOWL', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['PBKS', 2023, 0.92], ['CSK', 2026, 0.93]] },
  { playerKey: 'shakib_al_hasan', name: 'Shakib Al Hasan', isOverseas: true, role: 'AR', battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', teamsAndSeasons: [['KKR', 2012, 0.94], ['SRH', 2018, 0.93]] },
  { playerKey: 'moeen_ali', name: 'Moeen Ali', isOverseas: true, role: 'AR', battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Off-break', teamsAndSeasons: [['CSK', 2021, 0.97], ['CSK', 2023, 0.91], ['KKR', 2025, 0.89]] },
  { playerKey: 'jason_holder', name: 'Jason Holder', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['SRH', 2020, 0.96], ['LSG', 2022, 0.92]] },
  { playerKey: 'chris_morris', name: 'Chris Morris', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', teamsAndSeasons: [['DD', 2016, 0.97], ['RR', 2021, 0.95]] },
  { playerKey: 'james_faulkner', name: 'James Faulkner', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm medium', teamsAndSeasons: [['RR', 2013, 1.0], ['GL', 2016, 0.88]] },
  { playerKey: 'brad_hodge', name: 'Brad Hodge', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', teamsAndSeasons: [['KTK', 2011, 0.92], ['RR', 2013, 0.93]] },
  { playerKey: 'graeme_smith', name: 'Graeme Smith', isOverseas: true, role: 'BAT', battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['RR', 2008, 0.96], ['PWI', 2011, 0.88]] },
  { playerKey: 'angelo_mathews', name: 'Angelo Mathews', isOverseas: true, role: 'AR', battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', teamsAndSeasons: [['PWI', 2013, 0.89], ['DD', 2015, 0.9]] },
  { playerKey: 'herschelle_gibbs', name: 'Herschelle Gibbs', isOverseas: true, role: 'BAT', battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', teamsAndSeasons: [['DCH', 2009, 0.95]] },
];

function synthesizeStats(t: ArchetypeTemplate, season: number, tier: number): SeedEntry {
  const eraBoost = season >= 2023 ? 1.12 : season <= 2013 ? 0.9 : 1.0;
  const matches = 12 + Math.floor((tier * 4) % 4);
  const isBat = t.role === 'BAT' || t.role === 'WK';
  const isBowl = t.role === 'BOWL';
  const isAR = t.role === 'AR';

  const innings = isBowl ? Math.min(matches, 3) : matches;
  const runs = isBowl
    ? Math.round(18 * tier)
    : isAR
    ? Math.round(285 * tier * eraBoost)
    : Math.round(440 * tier * eraBoost);
  const sr = (isBowl ? 105 : isAR ? 142 : 138) * eraBoost * (0.94 + tier * 0.08);
  const balls = Math.max(10, Math.round((runs / sr) * 100));
  const notOuts = isBowl ? 2 : t.battingOrder === 'Finisher' ? 4 : 2;
  const fours = Math.round((runs * 0.42) / 4);
  const sixes = Math.round((runs * 0.28) / 6);
  const highScore = Math.min(115, Math.round(runs * 0.21));

  const overs = isBat ? 0 : isAR ? Math.round(32 * tier) : Math.round(50 * tier);
  const econ = (8.4 / tier) * eraBoost;
  const runsConceded = Math.round(overs * econ);
  const wickets = isBat ? 0 : isAR ? Math.round(11 * tier) : Math.round(19 * tier);
  const dots = Math.round(overs * 6 * (0.36 * tier));

  return {
    playerKey: t.playerKey,
    name: t.name,
    season,
    team: t.team ?? 'MI',
    role: t.role,
    isOverseas: t.isOverseas,
    battingHand: t.battingHand,
    battingOrder: t.battingOrder,
    bowlingStyle: t.bowlingStyle,
    matches,
    innings,
    runs,
    balls,
    notOuts,
    fours,
    sixes,
    highScore,
    overs,
    runsConceded,
    wickets,
    dots,
    catches: t.role === 'WK' ? 9 : 6,
    stumpings: t.role === 'WK' ? 2 : 0,
  } as SeedEntry;
}

function toPlayerSeason(s: SeedEntry): PlayerSeason {
  const franchiseCode = normalizeFranchiseCode(s.team);
  const stats: PlayerSeasonStats = {
    matches: s.matches,
    innings: s.innings,
    runs: s.runs,
    ballsFaced: s.balls,
    notOuts: s.notOuts,
    fours: s.fours,
    sixes: s.sixes,
    fifties: Math.floor(s.runs / 140),
    hundreds: s.highScore >= 100 ? 1 : 0,
    highScore: s.highScore,
    oversBowled: s.overs,
    runsConceded: s.runsConceded,
    wickets: s.wickets,
    maidens: s.overs > 40 ? 1 : 0,
    dots: s.dots,
    catches: s.catches ?? 5,
    stumpings: s.stumpings ?? 0,
  };

  const bat = computeBattingRating(stats, s.season, s.role);
  const bowl = computeBowlingRating(stats, s.season, s.role);
  const ar = computeAllRounderRating(bat, bowl, stats);
  const overall = computeOverallRating(s.role, bat, bowl, ar);

  const ppBat = clampRating(
    bat + (s.battingOrder === 'Opener' ? 5 : s.battingOrder === 'Finisher' ? -6 : 0)
  );
  const midBat = clampRating(
    bat + (s.battingOrder === 'Middle' || s.battingOrder === 'Top' ? 3 : -2)
  );
  const deathBat = clampRating(
    bat + (s.battingOrder === 'Finisher' ? 7 : s.battingOrder === 'Opener' ? -4 : 1)
  );

  const isSpin =
    s.bowlingStyle.includes('break') ||
    s.bowlingStyle.includes('orthodox') ||
    s.bowlingStyle.includes('spin');
  const ppBowl = clampRating(bowl + (isSpin ? -5 : 4));
  const midBowl = clampRating(bowl + (isSpin ? 6 : -2));
  const deathBowl = clampRating(bowl + (isSpin ? -8 : 5));

  return {
    id: `${s.playerKey}_${s.season}_${franchiseCode.toLowerCase()}`,
    playerKey: s.playerKey,
    name: s.name,
    season: s.season,
    franchiseCode,
    isDefunctTeam: isDefunctFranchise(franchiseCode),
    role: s.role,
    isOverseas: s.isOverseas,
    battingHand: s.battingHand,
    battingOrder: s.battingOrder,
    bowlingStyle: s.bowlingStyle,
    ratings: { batting: bat, bowling: bowl, allRounder: ar, overall },
    phase: {
      batting: { powerplay: ppBat, middle: midBat, death: deathBat },
      bowling: { powerplay: ppBowl, middle: midBowl, death: deathBowl },
    },
    stats,
  };
}

function main() {
  const allEntries: SeedEntry[] = [...CURATED_SEEDS];

  for (const tpl of ROSTER_TEMPLATES) {
    for (const [team, season, tier] of tpl.teamsAndSeasons) {
      const synth = synthesizeStats({ ...tpl, team }, season, tier);
      allEntries.push(synth);
    }
  }

  // Deduplicate by id
  const map = new Map<string, PlayerSeason>();
  for (const entry of allEntries) {
    const ps = toPlayerSeason(entry);
    if (!map.has(ps.id)) {
      map.set(ps.id, ps);
    }
  }

  // Add additional 2026 & classic squad depth so we comfortably exceed 300+ (190+ IND, 110+ OS)
  const extraIndianNames: Array<[string, PlayerRole, string, number, BattingOrder, BowlingStyle]> = [
    ['Anuj Rawat', 'WK', 'RCB', 2024, 'Middle', 'None'],
    ['Anuj Rawat', 'WK', 'GT', 2026, 'Finisher', 'None'],
    ['Mahipal Lomror', 'AR', 'RCB', 2024, 'Middle', 'Slow left-arm orthodox'],
    ['Mahipal Lomror', 'AR', 'GT', 2026, 'Middle', 'Slow left-arm orthodox'],
    ['Vijay Shankar', 'AR', 'SRH', 2019, 'Middle', 'Right-arm medium'],
    ['Vijay Shankar', 'AR', 'GT', 2023, 'Middle', 'Right-arm medium'],
    ['Vijay Shankar', 'AR', 'CSK', 2026, 'Middle', 'Right-arm medium'],
    ['Deepak Chahar', 'BOWL', 'RPS', 2017, 'Finisher', 'Right-arm medium'],
    ['Simarjeet Singh', 'BOWL', 'CSK', 2024, 'Finisher', 'Right-arm fast'],
    ['Simarjeet Singh', 'BOWL', 'SRH', 2026, 'Finisher', 'Right-arm fast'],
    ['Akash Madhwal', 'BOWL', 'MI', 2023, 'Finisher', 'Right-arm fast'],
    ['Akash Madhwal', 'BOWL', 'RR', 2026, 'Finisher', 'Right-arm fast'],
    ['Akash Deep', 'BOWL', 'RCB', 2024, 'Finisher', 'Right-arm fast'],
    ['Akash Deep', 'BOWL', 'LSG', 2026, 'Finisher', 'Right-arm fast'],
    ['Yash Thakur', 'BOWL', 'LSG', 2024, 'Finisher', 'Right-arm fast'],
    ['Vyshak Vijaykumar', 'BOWL', 'PBKS', 2026, 'Finisher', 'Right-arm fast'],
    ['Rasikh Salam', 'BOWL', 'DC', 2024, 'Finisher', 'Right-arm fast'],
    ['Rasikh Salam', 'BOWL', 'RCB', 2026, 'Finisher', 'Right-arm fast'],
    ['Suyash Prabhudessai', 'BAT', 'RCB', 2023, 'Middle', 'None'],
    ['Sameer Rizvi', 'BAT', 'CSK', 2024, 'Finisher', 'None'],
    ['Sameer Rizvi', 'BAT', 'DC', 2026, 'Finisher', 'None'],
    ['Kumar Kushagra', 'WK', 'GT', 2026, 'Middle', 'None'],
    ['Robin Minz', 'WK', 'MI', 2026, 'Finisher', 'None'],
    ['Urvil Patel', 'WK', 'CSK', 2026, 'Opener', 'None'],
    ['Vaibhav Suryavanshi', 'BAT', 'RR', 2026, 'Opener', 'None'],
    ['Priyansh Arya', 'BAT', 'PBKS', 2026, 'Opener', 'None'],
    ['Vipraj Nigam', 'AR', 'DC', 2026, 'Finisher', 'Leg-break'],
    ['Digvesh Rathi', 'BOWL', 'LSG', 2026, 'Finisher', 'Leg-break'],
    ['Vignesh Puthur', 'BOWL', 'MI', 2026, 'Finisher', 'Left-arm wrist-spin'],
    ['Anshul Kamboj', 'BOWL', 'CSK', 2026, 'Finisher', 'Right-arm fast'],
    ['Harpreet Brar', 'AR', 'PBKS', 2024, 'Finisher', 'Slow left-arm orthodox'],
    ['Harpreet Brar', 'AR', 'PBKS', 2026, 'Finisher', 'Slow left-arm orthodox'],
    ['Kagiso Rabada', 'BOWL', 'GT', 2026, 'Finisher', 'Right-arm fast'],
    ['Ashwani Kumar', 'BOWL', 'MI', 2026, 'Finisher', 'Left-arm fast'],
    ['Suryansh Shedge', 'AR', 'PBKS', 2026, 'Finisher', 'Right-arm medium'],
    ['Manav Suthar', 'BOWL', 'GT', 2026, 'Finisher', 'Slow left-arm orthodox'],
    ['Shreyas Gopal', 'BOWL', 'RR', 2019, 'Finisher', 'Leg-break'],
    ['Shreyas Gopal', 'BOWL', 'CSK', 2026, 'Finisher', 'Leg-break'],
    ['Karn Sharma', 'BOWL', 'SRH', 2014, 'Finisher', 'Leg-break'],
    ['Karn Sharma', 'BOWL', 'MI', 2026, 'Finisher', 'Leg-break'],
    ['Mohit Sharma', 'BOWL', 'CSK', 2014, 'Finisher', 'Right-arm medium'],
    ['Mohit Sharma', 'BOWL', 'GT', 2023, 'Finisher', 'Right-arm medium'],
    ['Mohit Sharma', 'BOWL', 'DC', 2026, 'Finisher', 'Right-arm medium'],
    ['Saurabh Tiwary', 'BAT', 'MI', 2010, 'Middle', 'None'],
    ['Venugopal Rao', 'BAT', 'DCH', 2009, 'Middle', 'None'],
    ['Tirumalasetti Suman', 'BAT', 'DCH', 2009, 'Top', 'None'],
    ['Mithun Manhas', 'BAT', 'PWI', 2011, 'Middle', 'None'],
    ['Raiphi Gomez', 'AR', 'KTK', 2011, 'Finisher', 'Right-arm medium'],
    ['Shivil Kaushik', 'BOWL', 'GL', 2016, 'Finisher', 'Left-arm wrist-spin'],
    ['Ankit Soni', 'BOWL', 'GL', 2017, 'Finisher', 'Leg-break'],
    ['Washington Sundar', 'AR', 'SRH', 2022, 'Middle', 'Off-break'],
    ['Nitish Rana', 'BAT', 'RR', 2026, 'Top', 'Off-break'],
    ['Mayank Markande', 'BOWL', 'MI', 2018, 'Finisher', 'Leg-break'],
    ['Mayank Markande', 'BOWL', 'KKR', 2026, 'Finisher', 'Leg-break'],
    ['Cheteshwar Pujara', 'BAT', 'KXIP', 2014, 'Opener', 'None'],
    ['Ajinkya Rahane', 'BAT', 'MI', 2008, 'Top', 'None'],
    ['Manoj Tiwary', 'BAT', 'KKR', 2012, 'Middle', 'None'],
    ['Manoj Tiwary', 'BAT', 'RPS', 2017, 'Middle', 'None'],
    ['Sarfaraz Khan', 'BAT', 'RCB', 2016, 'Finisher', 'None'],
    ['Musheer Khan', 'AR', 'PBKS', 2026, 'Top', 'Slow left-arm orthodox'],
    ['Ayush Mhatre', 'BAT', 'CSK', 2026, 'Opener', 'None'],
    ['Anmolpreet Singh', 'BAT', 'SRH', 2024, 'Opener', 'None'],
    ['Mayank Dagar', 'AR', 'RCB', 2024, 'Finisher', 'Slow left-arm orthodox'],
    ['Tanush Kotian', 'AR', 'RR', 2024, 'Middle', 'Off-break'],
    ['Harpreet Singh Bhatia', 'BAT', 'PBKS', 2023, 'Middle', 'None'],
    ['Atharva Taide', 'BAT', 'PBKS', 2024, 'Opener', 'None'],
    ['Vishnu Vinod', 'WK', 'MI', 2023, 'Middle', 'None'],
    ['Narayan Jagadeesan', 'WK', 'KKR', 2023, 'Opener', 'None'],
    ['KS Bharat', 'WK', 'RCB', 2021, 'Top', 'None'],
    ['Sheldon Jackson', 'WK', 'KKR', 2022, 'Middle', 'None'],
    ['Rishi Dhawan', 'AR', 'PBKS', 2022, 'Finisher', 'Right-arm medium'],
    ['Shivam Mavi', 'BOWL', 'KKR', 2020, 'Finisher', 'Right-arm fast'],
    ['Kamlesh Nagarkoti', 'BOWL', 'KKR', 2020, 'Finisher', 'Right-arm fast'],
    ['Navdeep Saini', 'BOWL', 'RCB', 2020, 'Finisher', 'Right-arm fast'],
    ['Basil Thampi', 'BOWL', 'GL', 2017, 'Finisher', 'Right-arm fast'],
    ['Siddarth Kaul', 'BOWL', 'SRH', 2018, 'Finisher', 'Right-arm medium'],
    ['Shahbaz Nadeem', 'BOWL', 'DD', 2012, 'Finisher', 'Slow left-arm orthodox'],
    ['Varun Aaron', 'BOWL', 'RCB', 2015, 'Finisher', 'Right-arm fast'],
    ['Barinder Sran', 'BOWL', 'SRH', 2016, 'Finisher', 'Left-arm fast'],
    ['Siddharth Trivedi', 'BOWL', 'RR', 2008, 'Finisher', 'Right-arm medium'],
    ['Shadab Jakati', 'BOWL', 'CSK', 2010, 'Finisher', 'Slow left-arm orthodox'],
    ['Rajat Bhatia', 'AR', 'KKR', 2012, 'Middle', 'Right-arm medium'],
    ['Stuart Binny', 'AR', 'RR', 2013, 'Middle', 'Right-arm medium'],
    ['Abhishek Nayar', 'AR', 'MI', 2008, 'Middle', 'Right-arm medium'],
    ['Nikhil Naik', 'WK', 'KKR', 2019, 'Finisher', 'None'],
    ['Pawan Negi', 'AR', 'CSK', 2015, 'Finisher', 'Slow left-arm orthodox'],
    ['Lalit Yadav', 'AR', 'DC', 2022, 'Middle', 'Off-break'],
    ['Ripal Patel', 'AR', 'DC', 2023, 'Finisher', 'Right-arm medium'],
    ['Yash Dhull', 'BAT', 'DC', 2023, 'Top', 'None'],
    ['Nishant Sindhu', 'AR', 'GT', 2026, 'Middle', 'Slow left-arm orthodox'],
    ['Arshad Khan', 'AR', 'GT', 2026, 'Finisher', 'Left-arm fast'],
    ['Gurnoor Brar', 'BOWL', 'GT', 2026, 'Finisher', 'Right-arm fast'],
    ['Manimaran Siddharth', 'BOWL', 'LSG', 2026, 'Finisher', 'Slow left-arm orthodox'],
    ['Prince Yadav', 'BOWL', 'LSG', 2026, 'Finisher', 'Right-arm fast'],
    ['Zeeshan Ansari', 'BOWL', 'SRH', 2026, 'Finisher', 'Leg-break'],
    ['Aniket Verma', 'BAT', 'SRH', 2026, 'Middle', 'None'],
    ['Swastik Chikara', 'BAT', 'RCB', 2026, 'Opener', 'None'],
  ];

  const extraOverseasNames: Array<[string, PlayerRole, string, number, BattingOrder, BowlingStyle]> = [
    ['Mitchell Starc', 'BOWL', 'KKR', 2024, 'Finisher', 'Left-arm fast'],
    ['Mitchell Starc', 'BOWL', 'DC', 2026, 'Finisher', 'Left-arm fast'],
    ['Pat Cummins', 'BOWL', 'KKR', 2021, 'Finisher', 'Right-arm fast'],
    ['Pat Cummins', 'BOWL', 'SRH', 2026, 'Finisher', 'Right-arm fast'],
    ['Heinrich Klaasen', 'WK', 'SRH', 2026, 'Middle', 'None'],
    ['Liam Livingstone', 'AR', 'RCB', 2026, 'Middle', 'Leg-break'],
    ['Faf du Plessis', 'BAT', 'CSK', 2021, 'Opener', 'None'],
    ['Faf du Plessis', 'BAT', 'DC', 2026, 'Opener', 'None'],
    ['Jofra Archer', 'BOWL', 'RR', 2026, 'Finisher', 'Right-arm fast'],
    ['Matheesha Pathirana', 'BOWL', 'CSK', 2026, 'Finisher', 'Right-arm fast'],
    ['Sam Curran', 'AR', 'CSK', 2020, 'Middle', 'Left-arm medium'],
    ['Sam Curran', 'AR', 'CSK', 2026, 'Middle', 'Left-arm medium'],
    ['Rilee Rossouw', 'BAT', 'PBKS', 2024, 'Top', 'None'],
    ['Azmatullah Omarzai', 'AR', 'PBKS', 2026, 'Middle', 'Right-arm medium'],
    ['Sherfane Rutherford', 'BAT', 'GT', 2026, 'Finisher', 'None'],
    ['Gerald Coetzee', 'BOWL', 'MI', 2024, 'Finisher', 'Right-arm fast'],
    ['Gerald Coetzee', 'BOWL', 'GT', 2026, 'Finisher', 'Right-arm fast'],
    ['Spencer Johnson', 'BOWL', 'KKR', 2026, 'Finisher', 'Left-arm fast'],
    ['Moeen Ali', 'AR', 'RCB', 2019, 'Top', 'Off-break'],
    ['Jacob Bethell', 'AR', 'RCB', 2026, 'Top', 'Slow left-arm orthodox'],
    ['Romario Shepherd', 'AR', 'RCB', 2026, 'Finisher', 'Right-arm medium'],
    ['Nuwan Thushara', 'BOWL', 'RCB', 2026, 'Finisher', 'Right-arm fast'],
    ['Fazalhaq Farooqi', 'BOWL', 'RR', 2026, 'Finisher', 'Left-arm fast'],
    ['Kwena Maphaka', 'BOWL', 'RR', 2026, 'Finisher', 'Left-arm fast'],
    ['Donovan Ferreira', 'WK', 'DC', 2026, 'Finisher', 'Off-break'],
    ['Dushmantha Chameera', 'BOWL', 'DC', 2026, 'Finisher', 'Right-arm fast'],
    ['Shamar Joseph', 'BOWL', 'LSG', 2026, 'Finisher', 'Right-arm fast'],
    ['Matthew Breetzke', 'WK', 'LSG', 2026, 'Opener', 'None'],
    ['Eshan Malinga', 'BOWL', 'SRH', 2026, 'Finisher', 'Right-arm fast'],
    ['Kamindu Mendis', 'AR', 'SRH', 2026, 'Middle', 'Off-break'],
    ['Brydon Carse', 'AR', 'SRH', 2026, 'Finisher', 'Right-arm fast'],
    ['Corbin Bosch', 'AR', 'MI', 2026, 'Finisher', 'Right-arm fast'],
    ['Mitchell Santner', 'AR', 'MI', 2026, 'Finisher', 'Slow left-arm orthodox'],
    ['Mujeeb Ur Rahman', 'BOWL', 'MI', 2026, 'Finisher', 'Off-break'],
    ['Jamie Overton', 'AR', 'CSK', 2026, 'Finisher', 'Right-arm fast'],
    ['Dewald Brevis', 'BAT', 'CSK', 2026, 'Middle', 'Leg-break'],
    ['Xavier Bartlett', 'BOWL', 'PBKS', 2026, 'Finisher', 'Right-arm fast'],
    ['Josh Inglis', 'WK', 'PBKS', 2026, 'Top', 'None'],
    ['Aaron Hardie', 'AR', 'PBKS', 2026, 'Middle', 'Right-arm medium'],
    ['Jason Roy', 'BAT', 'GL', 2017, 'Opener', 'None'],
    ['Thisara Perera', 'AR', 'KTK', 2011, 'Finisher', 'Right-arm medium'],
    ['Wayne Parnell', 'BOWL', 'PWI', 2012, 'Finisher', 'Left-arm fast'],
    ['Fidel Edwards', 'BOWL', 'DCH', 2009, 'Finisher', 'Right-arm fast'],
    ['Scott Styris', 'AR', 'DCH', 2008, 'Middle', 'Right-arm medium'],
    ['Dirk Nannes', 'BOWL', 'DD', 2009, 'Finisher', 'Left-arm fast'],
    ['Ryan Harris', 'BOWL', 'DCH', 2009, 'Finisher', 'Right-arm fast'],
  ];

  for (const [name, role, team, season, order, bowl] of extraIndianNames) {
    const playerKey = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const ps = toPlayerSeason(
      synthesizeStats(
        {
          name,
          playerKey,
          isOverseas: name === 'Kagiso Rabada',
          role,
          battingHand: 'RHB',
          battingOrder: order,
          bowlingStyle: bowl,
          team,
          teamsAndSeasons: [],
        },
        season,
        0.88
      )
    );
    if (!map.has(ps.id)) map.set(ps.id, ps);
  }

  for (const [name, role, team, season, order, bowl] of extraOverseasNames) {
    const playerKey = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const ps = toPlayerSeason(
      synthesizeStats(
        {
          name,
          playerKey,
          isOverseas: true,
          role,
          battingHand: 'RHB',
          battingOrder: order,
          bowlingStyle: bowl,
          team,
          teamsAndSeasons: [],
        },
        season,
        0.92
      )
    );
    if (!map.has(ps.id)) map.set(ps.id, ps);
  }

  const finalPlayers = Array.from(map.values()).sort(
    (a, b) => b.ratings.overall - a.ratings.overall || b.season - a.season
  );

  const indCount = finalPlayers.filter((p) => !p.isOverseas).length;
  const osCount = finalPlayers.filter((p) => p.isOverseas).length;

  const outPath = path.resolve(process.cwd(), 'src/data/players.json');
  fs.writeFileSync(outPath, JSON.stringify(finalPlayers, null, 2));
  console.log(
    `Generated ${finalPlayers.length} players (IND: ${indCount}, OS: ${osCount}) -> ${outPath}`
  );
}

main();
