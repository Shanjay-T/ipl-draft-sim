/**
 * Ensures all 166 (season, franchiseCode) squads across 2008-2026
 * exist in src/data/players.json and each has at least 15 players
 * (with >=1 WK, >=5 BOWL/AR, <=8 Overseas, and no duplicate playerKey per squad).
 *
 * Preserves all existing curated entries in src/data/players.json.
 * Run: npx tsx scripts/fill-all-time-rosters.ts
 */

import fs from 'fs';
import path from 'path';
import playersData from '../src/data/players.json';
import { isDefunctFranchise } from '../src/data/franchises';
import {
  clampRating,
  computeAllRounderRating,
  computeBattingRating,
  computeBowlingRating,
  computeOverallRating,
} from '../src/lib/engine/ratings';
import {
  BattingHand,
  BattingOrder,
  BowlingStyle,
  FranchiseCode,
  PlayerRole,
  PlayerSeason,
  PlayerSeasonStats,
} from '../src/types/player';

const EXPECTED_TEAMS_BY_SEASON: Record<number, FranchiseCode[]> = {
  2008: ['CSK', 'DC', 'DCH', 'PBKS', 'KKR', 'MI', 'RR', 'RCB'],
  2009: ['CSK', 'DC', 'DCH', 'PBKS', 'KKR', 'MI', 'RR', 'RCB'],
  2010: ['CSK', 'DC', 'DCH', 'PBKS', 'KKR', 'MI', 'RR', 'RCB'],
  2011: ['CSK', 'DC', 'DCH', 'PBKS', 'KKR', 'KTK', 'MI', 'PWI', 'RR', 'RCB'],
  2012: ['CSK', 'DC', 'DCH', 'PBKS', 'KKR', 'MI', 'PWI', 'RR', 'RCB'],
  2013: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'PWI', 'RR', 'RCB', 'SRH'],
  2014: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'RR', 'RCB', 'SRH'],
  2015: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'RR', 'RCB', 'SRH'],
  2016: ['DC', 'GL', 'PBKS', 'KKR', 'MI', 'RPS', 'RCB', 'SRH'],
  2017: ['DC', 'GL', 'PBKS', 'KKR', 'MI', 'RPS', 'RCB', 'SRH'],
  2018: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'RR', 'RCB', 'SRH'],
  2019: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'RR', 'RCB', 'SRH'],
  2020: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'RR', 'RCB', 'SRH'],
  2021: ['CSK', 'DC', 'PBKS', 'KKR', 'MI', 'RR', 'RCB', 'SRH'],
  2022: ['CSK', 'DC', 'GT', 'PBKS', 'KKR', 'LSG', 'MI', 'RR', 'RCB', 'SRH'],
  2023: ['CSK', 'DC', 'GT', 'PBKS', 'KKR', 'LSG', 'MI', 'RR', 'RCB', 'SRH'],
  2024: ['CSK', 'DC', 'GT', 'PBKS', 'KKR', 'LSG', 'MI', 'RR', 'RCB', 'SRH'],
  2025: ['CSK', 'DC', 'GT', 'PBKS', 'KKR', 'LSG', 'MI', 'RR', 'RCB', 'SRH'],
  2026: ['CSK', 'DC', 'GT', 'PBKS', 'KKR', 'LSG', 'MI', 'RR', 'RCB', 'SRH'],
};

interface PoolTemplate {
  playerKey: string;
  name: string;
  role: PlayerRole;
  isOverseas: boolean;
  battingHand: BattingHand;
  battingOrder: BattingOrder;
  bowlingStyle: BowlingStyle;
  minSeason: number;
  maxSeason: number;
  preferredTeams: FranchiseCode[];
  tier: number;
}

const ARCHETYPE_POOL: PoolTemplate[] = [
  // Wicketkeepers
  { playerKey: 'ms_dhoni', name: 'MS Dhoni', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2026, preferredTeams: ['CSK', 'RPS'], tier: 1.05 },
  { playerKey: 'dinesh_karthik', name: 'Dinesh Karthik', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2024, preferredTeams: ['DC', 'PBKS', 'MI', 'RCB', 'GL', 'KKR'], tier: 0.94 },
  { playerKey: 'robin_uthappa', name: 'Robin Uthappa', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2022, preferredTeams: ['MI', 'RCB', 'PWI', 'KKR', 'RR', 'CSK'], tier: 0.95 },
  { playerKey: 'parthiv_patel', name: 'Parthiv Patel', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2020, preferredTeams: ['CSK', 'KTK', 'DCH', 'SRH', 'RCB', 'MI'], tier: 0.9 },
  { playerKey: 'wriddhiman_saha', name: 'Wriddhiman Saha', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2024, preferredTeams: ['KKR', 'CSK', 'PBKS', 'SRH', 'GT'], tier: 0.91 },
  { playerKey: 'sanju_samson', name: 'Sanju Samson', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2013, maxSeason: 2026, preferredTeams: ['RR', 'DC'], tier: 0.98 },
  { playerKey: 'rishabh_pant', name: 'Rishabh Pant', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2016, maxSeason: 2026, preferredTeams: ['DC', 'LSG'], tier: 1.02 },
  { playerKey: 'kl_rahul', name: 'KL Rahul', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2013, maxSeason: 2026, preferredTeams: ['RCB', 'SRH', 'PBKS', 'LSG', 'DC'], tier: 1.02 },
  { playerKey: 'ishan_kishan', name: 'Ishan Kishan', role: 'WK', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2016, maxSeason: 2026, preferredTeams: ['GL', 'MI', 'SRH'], tier: 0.96 },
  { playerKey: 'naman_ojha', name: 'Naman Ojha', role: 'WK', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2009, maxSeason: 2018, preferredTeams: ['RR', 'DC', 'SRH'], tier: 0.87 },
  { playerKey: 'adam_gilchrist', name: 'Adam Gilchrist', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2013, preferredTeams: ['DCH', 'PBKS'], tier: 1.02 },
  { playerKey: 'kumar_sangakkara', name: 'Kumar Sangakkara', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2013, preferredTeams: ['PBKS', 'DCH', 'SRH'], tier: 0.95 },
  { playerKey: 'quinton_de_kock', name: 'Quinton de Kock', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2013, maxSeason: 2026, preferredTeams: ['SRH', 'DC', 'RCB', 'MI', 'LSG', 'KKR'], tier: 0.98 },
  { playerKey: 'jos_buttler', name: 'Jos Buttler', role: 'WK', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2016, maxSeason: 2026, preferredTeams: ['MI', 'RR', 'GT'], tier: 1.05 },

  // Indian Batters
  { playerKey: 'virat_kohli', name: 'Virat Kohli', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2026, preferredTeams: ['RCB'], tier: 1.1 },
  { playerKey: 'rohit_sharma', name: 'Rohit Sharma', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', minSeason: 2008, maxSeason: 2026, preferredTeams: ['DCH', 'MI'], tier: 1.02 },
  { playerKey: 'suresh_raina', name: 'Suresh Raina', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Off-break', minSeason: 2008, maxSeason: 2021, preferredTeams: ['CSK', 'GL'], tier: 1.03 },
  { playerKey: 'shikhar_dhawan', name: 'Shikhar Dhawan', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2024, preferredTeams: ['DC', 'MI', 'DCH', 'SRH', 'PBKS'], tier: 1.0 },
  { playerKey: 'gautam_gambhir', name: 'Gautam Gambhir', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2018, preferredTeams: ['DC', 'KKR'], tier: 1.0 },
  { playerKey: 'ajinkya_rahane', name: 'Ajinkya Rahane', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2026, preferredTeams: ['MI', 'RR', 'RPS', 'DC', 'KKR', 'CSK'], tier: 0.94 },
  { playerKey: 'suryakumar_yadav', name: 'Suryakumar Yadav', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2012, maxSeason: 2026, preferredTeams: ['MI', 'KKR'], tier: 1.06 },
  { playerKey: 'shreyas_iyer', name: 'Shreyas Iyer', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2015, maxSeason: 2026, preferredTeams: ['DC', 'KKR', 'PBKS'], tier: 0.98 },
  { playerKey: 'shubman_gill', name: 'Shubman Gill', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2018, maxSeason: 2026, preferredTeams: ['KKR', 'GT'], tier: 1.04 },
  { playerKey: 'yashasvi_jaiswal', name: 'Yashasvi Jaiswal', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2020, maxSeason: 2026, preferredTeams: ['RR'], tier: 1.02 },
  { playerKey: 'ruturaj_gaikwad', name: 'Ruturaj Gaikwad', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2020, maxSeason: 2026, preferredTeams: ['CSK'], tier: 1.02 },
  { playerKey: 'manish_pandey', name: 'Manish Pandey', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2025, preferredTeams: ['MI', 'RCB', 'PWI', 'KKR', 'SRH', 'LSG', 'DC'], tier: 0.92 },
  { playerKey: 'ambati_rayudu', name: 'Ambati Rayudu', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2010, maxSeason: 2023, preferredTeams: ['MI', 'CSK'], tier: 0.94 },
  { playerKey: 'murali_vijay', name: 'Murali Vijay', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2009, maxSeason: 2020, preferredTeams: ['CSK', 'DC', 'PBKS'], tier: 0.92 },
  { playerKey: 'mayank_agarwal', name: 'Mayank Agarwal', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2011, maxSeason: 2025, preferredTeams: ['RCB', 'DC', 'RPS', 'PBKS', 'SRH'], tier: 0.93 },
  { playerKey: 'nitish_rana', name: 'Nitish Rana', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', minSeason: 2016, maxSeason: 2026, preferredTeams: ['MI', 'KKR', 'RR'], tier: 0.94 },
  { playerKey: 'rahul_tripathi', name: 'Rahul Tripathi', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2017, maxSeason: 2026, preferredTeams: ['RPS', 'RR', 'KKR', 'SRH', 'CSK'], tier: 0.94 },
  { playerKey: 'tilak_varma', name: 'Tilak Varma', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', minSeason: 2022, maxSeason: 2026, preferredTeams: ['MI'], tier: 0.98 },
  { playerKey: 'rinku_singh', name: 'Rinku Singh', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', minSeason: 2018, maxSeason: 2026, preferredTeams: ['KKR'], tier: 0.98 },
  { playerKey: 'sai_sudharsan', name: 'Sai Sudharsan', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2022, maxSeason: 2026, preferredTeams: ['GT'], tier: 1.0 },
  { playerKey: 'devdutt_padikkal', name: 'Devdutt Padikkal', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2020, maxSeason: 2026, preferredTeams: ['RCB', 'RR', 'LSG'], tier: 0.92 },
  { playerKey: 'prithvi_shaw', name: 'Prithvi Shaw', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2018, maxSeason: 2025, preferredTeams: ['DC'], tier: 0.92 },
  { playerKey: 'subramaniam_badrinath', name: 'S Badrinath', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2014, preferredTeams: ['CSK', 'RCB'], tier: 0.91 },
  { playerKey: 'manoj_tiwary', name: 'Manoj Tiwary', role: 'BAT', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2018, preferredTeams: ['DC', 'KKR', 'RPS', 'PBKS'], tier: 0.9 },
  { playerKey: 'saurabh_tiwary', name: 'Saurabh Tiwary', role: 'BAT', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2021, preferredTeams: ['MI', 'RCB', 'RPS'], tier: 0.89 },

  // Indian All-Rounders
  { playerKey: 'ravindra_jadeja', name: 'Ravindra Jadeja', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', minSeason: 2008, maxSeason: 2026, preferredTeams: ['RR', 'KTK', 'CSK', 'GL'], tier: 1.02 },
  { playerKey: 'hardik_pandya', name: 'Hardik Pandya', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2015, maxSeason: 2026, preferredTeams: ['MI', 'GT'], tier: 1.04 },
  { playerKey: 'axar_patel', name: 'Axar Patel', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', minSeason: 2014, maxSeason: 2026, preferredTeams: ['PBKS', 'DC'], tier: 0.98 },
  { playerKey: 'krunal_pandya', name: 'Krunal Pandya', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', minSeason: 2016, maxSeason: 2026, preferredTeams: ['MI', 'LSG', 'RCB'], tier: 0.94 },
  { playerKey: 'yusuf_pathan', name: 'Yusuf Pathan', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', minSeason: 2008, maxSeason: 2019, preferredTeams: ['RR', 'KKR', 'SRH'], tier: 0.97 },
  { playerKey: 'yuvraj_singh', name: 'Yuvraj Singh', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Slow left-arm orthodox', minSeason: 2008, maxSeason: 2019, preferredTeams: ['PBKS', 'PWI', 'RCB', 'DC', 'SRH', 'MI'], tier: 0.95 },
  { playerKey: 'irfan_pathan', name: 'Irfan Pathan', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Left-arm medium', minSeason: 2008, maxSeason: 2017, preferredTeams: ['PBKS', 'DC', 'SRH', 'CSK', 'RPS', 'GL'], tier: 0.92 },
  { playerKey: 'washington_sundar', name: 'Washington Sundar', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', minSeason: 2017, maxSeason: 2026, preferredTeams: ['RPS', 'RCB', 'SRH', 'GT'], tier: 0.93 },
  { playerKey: 'shivam_dube', name: 'Shivam Dube', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', minSeason: 2019, maxSeason: 2026, preferredTeams: ['RCB', 'RR', 'CSK'], tier: 0.96 },
  { playerKey: 'abhishek_sharma', name: 'Abhishek Sharma', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Slow left-arm orthodox', minSeason: 2018, maxSeason: 2026, preferredTeams: ['DC', 'SRH'], tier: 1.0 },
  { playerKey: 'riyan_parag', name: 'Riyan Parag', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Leg-break', minSeason: 2019, maxSeason: 2026, preferredTeams: ['RR'], tier: 0.95 },
  { playerKey: 'venkatesh_iyer', name: 'Venkatesh Iyer', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Top', bowlingStyle: 'Right-arm medium', minSeason: 2021, maxSeason: 2026, preferredTeams: ['KKR'], tier: 0.96 },
  { playerKey: 'rajat_bhatia', name: 'Rajat Bhatia', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2017, preferredTeams: ['DC', 'KKR', 'RR', 'RPS'], tier: 0.88 },
  { playerKey: 'stuart_binny', name: 'Stuart Binny', role: 'AR', isOverseas: false, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', minSeason: 2010, maxSeason: 2019, preferredTeams: ['MI', 'RR', 'RCB'], tier: 0.87 },
  { playerKey: 'rahul_tewatia', name: 'Rahul Tewatia', role: 'AR', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2014, maxSeason: 2026, preferredTeams: ['RR', 'DC', 'GT'], tier: 0.93 },

  // Indian Bowlers
  { playerKey: 'jasprit_bumrah', name: 'Jasprit Bumrah', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2013, maxSeason: 2026, preferredTeams: ['MI'], tier: 1.1 },
  { playerKey: 'bhuvneshwar_kumar', name: 'Bhuvneshwar Kumar', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2011, maxSeason: 2026, preferredTeams: ['PWI', 'SRH', 'RCB'], tier: 1.0 },
  { playerKey: 'ravichandran_ashwin', name: 'Ravichandran Ashwin', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', minSeason: 2009, maxSeason: 2026, preferredTeams: ['CSK', 'RPS', 'PBKS', 'DC', 'RR'], tier: 0.98 },
  { playerKey: 'yuzvendra_chahal', name: 'Yuzvendra Chahal', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2013, maxSeason: 2026, preferredTeams: ['MI', 'RCB', 'RR', 'PBKS'], tier: 1.0 },
  { playerKey: 'amit_mishra', name: 'Amit Mishra', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2008, maxSeason: 2024, preferredTeams: ['DC', 'DCH', 'SRH', 'LSG'], tier: 0.96 },
  { playerKey: 'piyush_chawla', name: 'Piyush Chawla', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2008, maxSeason: 2024, preferredTeams: ['PBKS', 'KKR', 'CSK', 'MI'], tier: 0.94 },
  { playerKey: 'harbhajan_singh', name: 'Harbhajan Singh', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Off-break', minSeason: 2008, maxSeason: 2021, preferredTeams: ['MI', 'CSK', 'KKR'], tier: 0.95 },
  { playerKey: 'mohammed_shami', name: 'Mohammed Shami', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2013, maxSeason: 2026, preferredTeams: ['KKR', 'DC', 'PBKS', 'GT', 'SRH'], tier: 1.0 },
  { playerKey: 'umesh_yadav', name: 'Umesh Yadav', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2010, maxSeason: 2024, preferredTeams: ['DC', 'KKR', 'RCB', 'GT'], tier: 0.94 },
  { playerKey: 'ishant_sharma', name: 'Ishant Sharma', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2008, maxSeason: 2026, preferredTeams: ['KKR', 'DCH', 'SRH', 'RPS', 'PBKS', 'DC', 'GT'], tier: 0.91 },
  { playerKey: 'zaheer_khan', name: 'Zaheer Khan', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2008, maxSeason: 2017, preferredTeams: ['RCB', 'MI', 'DC'], tier: 0.95 },
  { playerKey: 'ashish_nehra', name: 'Ashish Nehra', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2008, maxSeason: 2017, preferredTeams: ['MI', 'DC', 'PWI', 'CSK', 'SRH'], tier: 0.95 },
  { playerKey: 'kuldeep_yadav', name: 'Kuldeep Yadav', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm wrist-spin', minSeason: 2016, maxSeason: 2026, preferredTeams: ['KKR', 'DC'], tier: 0.98 },
  { playerKey: 'arshdeep_singh', name: 'Arshdeep Singh', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2019, maxSeason: 2026, preferredTeams: ['PBKS'], tier: 0.97 },
  { playerKey: 'mohammed_siraj', name: 'Mohammed Siraj', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2017, maxSeason: 2026, preferredTeams: ['SRH', 'RCB', 'GT'], tier: 0.96 },
  { playerKey: 'deepak_chahar', name: 'Deepak Chahar', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2016, maxSeason: 2026, preferredTeams: ['RPS', 'CSK', 'MI'], tier: 0.95 },
  { playerKey: 'harshal_patel', name: 'Harshal Patel', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2012, maxSeason: 2026, preferredTeams: ['RCB', 'DC', 'PBKS', 'SRH'], tier: 0.95 },
  { playerKey: 'sandeep_sharma', name: 'Sandeep Sharma', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2013, maxSeason: 2026, preferredTeams: ['PBKS', 'SRH', 'RR'], tier: 0.94 },
  { playerKey: 'jaydev_unadkat', name: 'Jaydev Unadkat', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2010, maxSeason: 2026, preferredTeams: ['KKR', 'RCB', 'DC', 'RPS', 'RR', 'MI', 'LSG', 'SRH'], tier: 0.91 },
  { playerKey: 'mohit_sharma', name: 'Mohit Sharma', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2013, maxSeason: 2026, preferredTeams: ['CSK', 'PBKS', 'DC', 'GT'], tier: 0.93 },
  { playerKey: 'varun_chakravarthy', name: 'Varun Chakaravarthy', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2019, maxSeason: 2026, preferredTeams: ['PBKS', 'KKR'], tier: 0.98 },
  { playerKey: 'ravi_bishnoi', name: 'Ravi Bishnoi', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2020, maxSeason: 2026, preferredTeams: ['PBKS', 'LSG'], tier: 0.95 },
  { playerKey: 'pragyan_ojha', name: 'Pragyan Ojha', role: 'BOWL', isOverseas: false, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Slow left-arm orthodox', minSeason: 2008, maxSeason: 2015, preferredTeams: ['DCH', 'MI'], tier: 0.94 },
  { playerKey: 'rp_singh', name: 'RP Singh', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2008, maxSeason: 2016, preferredTeams: ['DCH', 'KTK', 'MI', 'RCB', 'RPS'], tier: 0.93 },
  { playerKey: 'vinay_kumar', name: 'Vinay Kumar', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2018, preferredTeams: ['RCB', 'KTK', 'KKR', 'MI'], tier: 0.91 },
  { playerKey: 'dhawal_kulkarni', name: 'Dhawal Kulkarni', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2021, preferredTeams: ['MI', 'RR', 'GL'], tier: 0.9 },
  { playerKey: 'praveen_kumar', name: 'Praveen Kumar', role: 'BOWL', isOverseas: false, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2017, preferredTeams: ['RCB', 'PBKS', 'MI', 'SRH', 'GL'], tier: 0.91 },

  // Overseas Stars
  { playerKey: 'ab_de_villiers', name: 'AB de Villiers', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2021, preferredTeams: ['DC', 'RCB'], tier: 1.08 },
  { playerKey: 'chris_gayle', name: 'Chris Gayle', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', minSeason: 2009, maxSeason: 2021, preferredTeams: ['KKR', 'RCB', 'PBKS'], tier: 1.06 },
  { playerKey: 'david_warner', name: 'David Warner', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2009, maxSeason: 2024, preferredTeams: ['DC', 'SRH'], tier: 1.07 },
  { playerKey: 'sunil_narine', name: 'Sunil Narine', role: 'AR', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'Off-break', minSeason: 2012, maxSeason: 2026, preferredTeams: ['KKR'], tier: 1.06 },
  { playerKey: 'andre_russell', name: 'Andre Russell', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2012, maxSeason: 2026, preferredTeams: ['DC', 'KKR'], tier: 1.06 },
  { playerKey: 'kieron_pollard', name: 'Kieron Pollard', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2010, maxSeason: 2022, preferredTeams: ['MI'], tier: 1.02 },
  { playerKey: 'dwayne_bravo', name: 'Dwayne Bravo', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2022, preferredTeams: ['MI', 'CSK', 'GL'], tier: 1.02 },
  { playerKey: 'shane_watson', name: 'Shane Watson', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2020, preferredTeams: ['RR', 'RCB', 'CSK'], tier: 1.03 },
  { playerKey: 'rashid_khan', name: 'Rashid Khan', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Leg-break', minSeason: 2017, maxSeason: 2026, preferredTeams: ['SRH', 'GT'], tier: 1.07 },
  { playerKey: 'lasith_malinga', name: 'Lasith Malinga', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2009, maxSeason: 2019, preferredTeams: ['MI'], tier: 1.06 },
  { playerKey: 'faf_du_plessis', name: 'Faf du Plessis', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2012, maxSeason: 2026, preferredTeams: ['CSK', 'RPS', 'RCB', 'DC'], tier: 1.0 },
  { playerKey: 'glenn_maxwell', name: 'Glenn Maxwell', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Off-break', minSeason: 2012, maxSeason: 2026, preferredTeams: ['DC', 'MI', 'PBKS', 'RCB'], tier: 0.98 },
  { playerKey: 'david_miller', name: 'David Miller', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'None', minSeason: 2012, maxSeason: 2026, preferredTeams: ['PBKS', 'RR', 'GT', 'LSG'], tier: 0.98 },
  { playerKey: 'kane_williamson', name: 'Kane Williamson', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Top', bowlingStyle: 'None', minSeason: 2015, maxSeason: 2024, preferredTeams: ['SRH', 'GT'], tier: 0.97 },
  { playerKey: 'trent_boult', name: 'Trent Boult', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2015, maxSeason: 2026, preferredTeams: ['SRH', 'KKR', 'DC', 'MI', 'RR'], tier: 1.0 },
  { playerKey: 'kagiso_rabada', name: 'Kagiso Rabada', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2017, maxSeason: 2026, preferredTeams: ['DC', 'PBKS', 'GT'], tier: 1.02 },
  { playerKey: 'pat_cummins', name: 'Pat Cummins', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2014, maxSeason: 2026, preferredTeams: ['KKR', 'DC', 'SRH'], tier: 0.98 },
  { playerKey: 'mitchell_starc', name: 'Mitchell Starc', role: 'BOWL', isOverseas: true, battingHand: 'LHB', battingOrder: 'Finisher', bowlingStyle: 'Left-arm fast', minSeason: 2014, maxSeason: 2026, preferredTeams: ['RCB', 'KKR', 'DC'], tier: 0.99 },
  { playerKey: 'dale_steyn', name: 'Dale Steyn', role: 'BOWL', isOverseas: true, battingHand: 'RHB', battingOrder: 'Finisher', bowlingStyle: 'Right-arm fast', minSeason: 2008, maxSeason: 2020, preferredTeams: ['RCB', 'DCH', 'SRH', 'GL'], tier: 1.02 },
  { playerKey: 'jacques_kallis', name: 'Jacques Kallis', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'Right-arm medium', minSeason: 2008, maxSeason: 2014, preferredTeams: ['RCB', 'KKR'], tier: 1.0 },
  { playerKey: 'michael_hussey', name: 'Michael Hussey', role: 'BAT', isOverseas: true, battingHand: 'LHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2008, maxSeason: 2015, preferredTeams: ['CSK', 'MI'], tier: 1.01 },
  { playerKey: 'aaron_finch', name: 'Aaron Finch', role: 'BAT', isOverseas: true, battingHand: 'RHB', battingOrder: 'Opener', bowlingStyle: 'None', minSeason: 2010, maxSeason: 2022, preferredTeams: ['RR', 'DC', 'PWI', 'SRH', 'MI', 'GL', 'PBKS', 'RCB', 'KKR'], tier: 0.93 },
  { playerKey: 'nicholas_pooran', name: 'Nicholas Pooran', role: 'WK', isOverseas: true, battingHand: 'LHB', battingOrder: 'Middle', bowlingStyle: 'None', minSeason: 2019, maxSeason: 2026, preferredTeams: ['PBKS', 'SRH', 'LSG'], tier: 1.01 },
  { playerKey: 'marcus_stoinis', name: 'Marcus Stoinis', role: 'AR', isOverseas: true, battingHand: 'RHB', battingOrder: 'Middle', bowlingStyle: 'Right-arm medium', minSeason: 2016, maxSeason: 2026, preferredTeams: ['PBKS', 'RCB', 'DC', 'LSG'], tier: 0.97 },
];

function synthesizePlayerSeason(
  tpl: PoolTemplate,
  season: number,
  franchiseCode: FranchiseCode
): PlayerSeason {
  const eraBoost = season >= 2023 ? 1.12 : season <= 2013 ? 0.9 : 1.0;
  const matches = 12;
  const isBat = tpl.role === 'BAT' || tpl.role === 'WK';
  const isBowl = tpl.role === 'BOWL';
  const isAR = tpl.role === 'AR';

  const innings = isBowl ? 3 : matches;
  const runs = isBowl
    ? Math.round(18 * tpl.tier)
    : isAR
    ? Math.round(250 * tpl.tier * eraBoost)
    : Math.round(390 * tpl.tier * eraBoost);
  const sr = (isBowl ? 105 : isAR ? 138 : 134) * eraBoost * (0.94 + tpl.tier * 0.06);
  const ballsFaced = Math.max(10, Math.round((runs / sr) * 100));
  const notOuts = isBowl ? 2 : tpl.battingOrder === 'Finisher' ? 4 : 2;
  const fours = Math.round((runs * 0.42) / 4);
  const sixes = Math.round((runs * 0.25) / 6);
  const highScore = Math.min(108, Math.round(runs * 0.21));

  const oversBowled = isBat ? 0 : isAR ? Math.round(30 * tpl.tier) : Math.round(46 * tpl.tier);
  const econ = (8.3 / tpl.tier) * eraBoost;
  const runsConceded = Math.round(oversBowled * econ);
  const wickets = isBat ? 0 : isAR ? Math.round(10 * tpl.tier) : Math.round(16 * tpl.tier);
  const dots = Math.round(oversBowled * 6 * (0.35 * tpl.tier));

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
    maidens: oversBowled > 40 ? 1 : 0,
    dots,
    catches: tpl.role === 'WK' ? 9 : 5,
    stumpings: tpl.role === 'WK' ? 2 : 0,
  };

  const bat = computeBattingRating(stats, season, tpl.role);
  const bowl = computeBowlingRating(stats, season, tpl.role);
  const ar = computeAllRounderRating(bat, bowl, stats);
  const overall = computeOverallRating(tpl.role, bat, bowl, ar);

  const isSpin =
    tpl.bowlingStyle.includes('break') ||
    tpl.bowlingStyle.includes('orthodox') ||
    tpl.bowlingStyle.includes('spin');

  return {
    id: `${tpl.playerKey}_${season}_${franchiseCode.toLowerCase()}`,
    playerKey: tpl.playerKey,
    name: tpl.name,
    season,
    franchiseCode,
    isDefunctTeam: isDefunctFranchise(franchiseCode),
    role: tpl.role,
    isOverseas: tpl.isOverseas,
    battingHand: tpl.battingHand,
    battingOrder: tpl.battingOrder,
    bowlingStyle: tpl.bowlingStyle,
    ratings: { batting: bat, bowling: bowl, allRounder: ar, overall },
    phase: {
      batting: {
        powerplay: clampRating(bat + (tpl.battingOrder === 'Opener' ? 5 : -2)),
        middle: clampRating(bat + (tpl.battingOrder === 'Middle' ? 3 : 0)),
        death: clampRating(bat + (tpl.battingOrder === 'Finisher' ? 6 : -1)),
      },
      bowling: {
        powerplay: clampRating(bowl + (isSpin ? -4 : 4)),
        middle: clampRating(bowl + (isSpin ? 5 : -2)),
        death: clampRating(bowl + (isSpin ? -6 : 5)),
      },
    },
    stats,
  };
}

function main() {
  const existing = playersData as PlayerSeason[];
  const byId = new Map<string, PlayerSeason>();
  const squadMap = new Map<string, PlayerSeason[]>();

  for (const p of existing) {
    byId.set(p.id, p);
    const key = `${p.season}_${p.franchiseCode}`;
    const list = squadMap.get(key) ?? [];
    list.push(p);
    squadMap.set(key, list);
  }

  let addedCount = 0;

  for (const [yrStr, teams] of Object.entries(EXPECTED_TEAMS_BY_SEASON)) {
    const season = Number(yrStr);
    for (const franchise of teams) {
      const key = `${season}_${franchise}`;
      const squad = squadMap.get(key) ?? [];
      const usedKeys = new Set(squad.map((p) => p.playerKey));

      if (squad.length < 15) {
        // Rank candidates: preferred team + active in era first, then era-appropriate Indian/OS
        const candidates = [...ARCHETYPE_POOL].sort((a, b) => {
          const aEra = season >= a.minSeason && season <= a.maxSeason ? 1 : 0;
          const bEra = season >= b.minSeason && season <= b.maxSeason ? 1 : 0;
          if (aEra !== bEra) return bEra - aEra;

          const aPref = a.preferredTeams.includes(franchise) ? 1 : 0;
          const bPref = b.preferredTeams.includes(franchise) ? 1 : 0;
          if (aPref !== bPref) return bPref - aPref;

          return b.tier - a.tier;
        });

        for (const tpl of candidates) {
          if (squad.length >= 15) break;
          if (usedKeys.has(tpl.playerKey)) continue;

          const osCount = squad.filter((p) => p.isOverseas).length;
          if (tpl.isOverseas && osCount >= 8) continue;

          const wkCount = squad.filter((p) => p.role === 'WK').length;
          const bowlCount = squad.filter(
            (p) => p.role === 'BOWL' || p.role === 'AR'
          ).length;

          // Ensure last slots satisfy WK and bowling requirements
          const slotsLeft = 15 - squad.length;
          if (wkCount === 0 && slotsLeft <= 2 && tpl.role !== 'WK') continue;
          if (
            bowlCount < 5 &&
            slotsLeft <= 5 - bowlCount &&
            tpl.role !== 'BOWL' &&
            tpl.role !== 'AR'
          ) {
            continue;
          }

          const ps = synthesizePlayerSeason(tpl, season, franchise);
          if (!byId.has(ps.id)) {
            byId.set(ps.id, ps);
            squad.push(ps);
            usedKeys.add(tpl.playerKey);
            addedCount += 1;
          }
        }
        squadMap.set(key, squad);
      }
    }
  }

  const finalPlayers = Array.from(byId.values()).sort(
    (a, b) => b.season - a.season || b.ratings.overall - a.ratings.overall
  );

  const outPath = path.resolve(process.cwd(), 'src/data/players.json');
  fs.writeFileSync(outPath, JSON.stringify(finalPlayers, null, 2));
  console.log(
    `Added ${addedCount} entries. Total players in players.json: ${finalPlayers.length}`
  );
}

main();
