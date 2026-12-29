import { describe, expect, it } from 'vitest';
import playersData from '@/data/players.json';
import { PlayerSeason } from '@/types/player';

const PLAYERS = playersData as PlayerSeason[];

export const EXPECTED_TEAMS_BY_SEASON: Record<number, string[]> = {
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

describe('All-Time IPL Roster Audit (2008–2026)', () => {
  const squadMap = new Map<string, PlayerSeason[]>();
  const uniqueSeasons = new Set<number>();
  const uniqueFranchises = new Set<string>();

  for (const p of PLAYERS) {
    uniqueSeasons.add(p.season);
    uniqueFranchises.add(p.franchiseCode);
    const key = `${p.season}_${p.franchiseCode}`;
    const list = squadMap.get(key) ?? [];
    list.push(p);
    squadMap.set(key, list);
  }

  const expectedPairs: Array<{ season: number; franchise: string }> = [];
  for (const [yrStr, teams] of Object.entries(EXPECTED_TEAMS_BY_SEASON)) {
    const season = Number(yrStr);
    for (const franchise of teams) {
      expectedPairs.push({ season, franchise });
    }
  }

  it('prints the full All-Time IPL roster audit report', () => {
    const missingPairs: Array<{ season: number; franchise: string }> = [];
    const under15: Array<{
      season: number;
      franchise: string;
      count: number;
      missing: number;
    }> = [];

    for (const { season, franchise } of expectedPairs) {
      const key = `${season}_${franchise}`;
      const list = squadMap.get(key) ?? [];
      if (list.length === 0) {
        missingPairs.push({ season, franchise });
      }
      if (list.length < 15) {
        under15.push({
          season,
          franchise,
          count: list.length,
          missing: 15 - list.length,
        });
      }
    }

    console.log('\n=== ALL-TIME IPL ROSTER AUDIT REPORT ===');
    console.log(`Total Unique Seasons: ${uniqueSeasons.size} (expected 19: 2008-2026)`);
    console.log(`Total Unique Franchises: ${uniqueFranchises.size} (expected 15)`);
    console.log(`Total (season, franchiseCode) Squads Found: ${squadMap.size} / Expected: ${expectedPairs.length}`);
    console.log(`Total Player-Season Entries: ${PLAYERS.length}`);
    console.log(`Missing (season, franchiseCode) Pairs: ${missingPairs.length}`);
    if (missingPairs.length > 0) {
      console.log(
        'Missing:',
        missingPairs.map((m) => `${m.season} ${m.franchise}`).join(', ')
      );
    }
    console.log(`Squads with < 15 players: ${under15.length}`);
    if (under15.length > 0) {
      console.log('Season | Franchise | Player Count | Missing');
      console.log('-------|-----------|--------------|--------');
      for (const row of under15.slice(0, 30)) {
        console.log(
          `${row.season}   | ${row.franchise.padEnd(9)} | ${String(row.count).padEnd(12)} | ${row.missing}`
        );
      }
      if (under15.length > 30) {
        console.log(`... and ${under15.length - 30} more squads under 15 players.`);
      }
    }
    console.log('========================================\n');

    expect(expectedPairs).toHaveLength(166);
  });

  it('contains all 19 seasons (2008-2026)', () => {
    for (let yr = 2008; yr <= 2026; yr++) {
      expect(uniqueSeasons.has(yr)).toBe(true);
    }
  });

  it('contains all 166 expected (season, franchiseCode) squads with no missing defunct teams', () => {
    expect(squadMap.size).toBe(166);
    for (const { season, franchise } of expectedPairs) {
      const key = `${season}_${franchise}`;
      expect(squadMap.has(key), `Missing squad ${key}`).toBe(true);
    }
  });

  it('ensures every one of the 166 squads has at least 15 players', () => {
    for (const { season, franchise } of expectedPairs) {
      const key = `${season}_${franchise}`;
      const list = squadMap.get(key) ?? [];
      expect(
        list.length,
        `Squad ${key} only has ${list.length} players`
      ).toBeGreaterThanOrEqual(15);
    }
  });
});
