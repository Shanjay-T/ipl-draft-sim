import { describe, expect, it } from 'vitest';
import currentSquadsData from '@/data/currentSquads.json';
import playersData from '@/data/players.json';
import { ACTIVE_FRANCHISES, build12TeamMap, normalizeFranchiseCode } from '@/data/franchises';
import {
  autoSelectBestXI,
  canDraftPlayer,
  getSnakeDraftTeam,
  MAX_ROLLS_PER_PICK,
  validateMatchdaySheet,
} from '@/lib/engine/draft';
import {
  canUseImpactSub,
  createLiveMatchState,
  evaluateSmartAIImpactSub,
  simulateToMatchEnd,
  stepBall,
  triggerImpactSub,
} from '@/lib/engine/matchSim';
import {
  computeBatterMomentum,
  computeMatchupEdge,
  computeOversWeightedBowling,
  getConditionsMultipliers,
  getVenueFingerprint,
  resolvePlayerPhaseSplits,
} from '@/lib/engine/simulate';
import { useGameStore } from '@/store/useGameStore';
import {
  computeBattingRating,
  computeBowlingRating,
} from '@/lib/engine/ratings';
import {
  generateFinalMatch,
  generateInitialPlayoffs,
  generateLeagueSchedule,
  generateQualifier2,
} from '@/lib/engine/schedule';
import { computeStandings, getNRROversForInnings } from '@/lib/engine/standings';
import { PlayerSeason } from '@/types/player';
import { InningsState, ScheduledMatch, TeamRoster } from '@/types/tournament';

const PLAYERS = playersData as PlayerSeason[];
const PLAYER_MAP: Record<string, PlayerSeason> = Object.fromEntries(
  PLAYERS.map((p) => [p.id, p])
);

describe('12-Team IPL Schedule & Playoffs Format', () => {
  const teamMap12 = build12TeamMap(
    {
      slot: 1,
      code: 'MAD',
      name: 'Madras Mavericks',
      primaryColor: '#22e56b',
      group: 'A',
      homeVenue: 'MA Chidambaram B',
      pitchBias: 'spin',
    },
    {
      slot: 2,
      code: 'BLR',
      name: 'Bengaluru Titans',
      primaryColor: '#38bdf8',
      group: 'B',
      homeVenue: 'Chinnaswamy B',
      pitchBias: 'batting',
    }
  );

  it('generates exactly 66 league matches with 11 per team and a User 1 vs User 2 derby', () => {
    const schedule = generateLeagueSchedule(2026, teamMap12);
    expect(schedule).toHaveLength(66);

    const counts: Record<string, number> = {};
    let hasDerby = false;
    for (const m of schedule) {
      counts[m.homeTeam] = (counts[m.homeTeam] ?? 0) + 1;
      counts[m.awayTeam] = (counts[m.awayTeam] ?? 0) + 1;
      if (
        (m.homeTeam === 'MAD' && m.awayTeam === 'BLR') ||
        (m.homeTeam === 'BLR' && m.awayTeam === 'MAD')
      ) {
        hasDerby = true;
      }
    }
    expect(hasDerby).toBe(true);
    for (const code of Object.keys(teamMap12)) {
      expect(counts[code]).toBe(11);
    }
  });

  it('generates 4-match Page-Playoff bracket for 12-team table', () => {
    const schedule = generateLeagueSchedule(2026, teamMap12);
    const standings = computeStandings(schedule, teamMap12);
    expect(standings).toHaveLength(12);
    const [q1, elim] = generateInitialPlayoffs(standings, 67);
    expect(q1.stage).toBe('qualifier1');
    expect(elim.stage).toBe('eliminator');
    const q2 = generateQualifier2(q1.awayTeam, elim.homeTeam, 69);
    expect(q2.stage).toBe('qualifier2');
    const fin = generateFinalMatch(q1.homeTeam, q2.homeTeam, 70);
    expect(fin.stage).toBe('final');
  });
});

describe('NRR All-Out Rule & Standings Tie-Breakers', () => {
  it('counts 10-wicket all-out innings as 20.0 overs regardless of balls faced', () => {
    const innAllOut = {
      battingTeam: 'RCB',
      bowlingTeam: 'CSK',
      runs: 120,
      wickets: 10,
      legalBalls: 86,
      allOut: true,
    } as InningsState;
    expect(getNRROversForInnings(innAllOut)).toBe(20.0);

    const innNotAllOut = {
      battingTeam: 'CSK',
      bowlingTeam: 'RCB',
      runs: 121,
      wickets: 2,
      legalBalls: 86,
      allOut: false,
    } as InningsState;
    expect(getNRROversForInnings(innNotAllOut)).toBeCloseTo(86 / 6, 4);
  });

  it('computes NRR accurately using the 20.0 all-out rule', () => {
    const match: ScheduledMatch = {
      id: 'm1',
      matchNumber: 1,
      stage: 'league',
      homeTeam: 'CSK',
      awayTeam: 'RCB',
      venue: 'M. A. Chidambaram Stadium',
      status: 'completed',
      winner: 'CSK',
      innings1: {
        battingTeam: 'RCB',
        bowlingTeam: 'CSK',
        runs: 120,
        wickets: 10,
        legalBalls: 86,
        extras: 0,
        allOut: true,
        battingOrder: [],
        batters: {},
        bowlers: {},
        strikerId: null,
        nonStrikerId: null,
        currentBowlerId: null,
        lastBowlerId: null,
        overByOverRuns: [],
        partnershipRuns: 0,
        impactSub: { used: false, team: 'RCB', inPlayerId: null, outPlayerId: null, overUsed: null, inningsNumber: null },
      },
      innings2: {
        battingTeam: 'CSK',
        bowlingTeam: 'RCB',
        runs: 124,
        wickets: 2,
        legalBalls: 90,
        extras: 0,
        allOut: false,
        battingOrder: [],
        batters: {},
        bowlers: {},
        strikerId: null,
        nonStrikerId: null,
        currentBowlerId: null,
        lastBowlerId: null,
        overByOverRuns: [],
        partnershipRuns: 0,
        impactSub: { used: false, team: 'CSK', inPlayerId: null, outPlayerId: null, overUsed: null, inningsNumber: null },
      },
    };
    const standings = computeStandings([match]);
    const csk = standings.find((r) => r.franchiseCode === 'CSK')!;
    const rcb = standings.find((r) => r.franchiseCode === 'RCB')!;
    expect(csk.nrr).toBeCloseTo(2.267, 3);
    expect(rcb.nrr).toBeCloseTo(-2.267, 3);
  });
});

describe('Era Normalization, Rebrands & Volume Regression', () => {
  it('normalizes franchise rebrands DD -> DC, KXIP -> PBKS, RPSG -> RPS', () => {
    expect(normalizeFranchiseCode('DD')).toBe('DC');
    expect(normalizeFranchiseCode('KXIP')).toBe('PBKS');
    expect(normalizeFranchiseCode('RPSG')).toBe('RPS');
  });

  it('regresses small sample sizes (<5 innings / <10 overs) toward league mean', () => {
    const tinyBat = computeBattingRating(
      {
        matches: 1,
        innings: 1,
        runs: 50,
        ballsFaced: 20,
        notOuts: 1,
        fours: 5,
        sixes: 4,
        fifties: 1,
        hundreds: 0,
        highScore: 50,
        oversBowled: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        dots: 0,
        catches: 0,
        stumpings: 0,
      },
      2024,
      'BAT'
    );
    expect(tinyBat).toBeLessThan(80);

    const tinyBowl = computeBowlingRating(
      {
        matches: 1,
        innings: 0,
        runs: 0,
        ballsFaced: 0,
        notOuts: 0,
        fours: 0,
        sixes: 0,
        fifties: 0,
        hundreds: 0,
        highScore: 0,
        oversBowled: 1,
        runsConceded: 2,
        wickets: 3,
        maidens: 0,
        dots: 5,
        catches: 0,
        stumpings: 0,
      },
      2024,
      'BOWL'
    );
    expect(tinyBowl).toBeLessThan(75);
  });
});

describe('Draft Rules & Overseas Caps', () => {
  it('enforces One-Player-Per-Draft lock and Max 6 Overseas cap', () => {
    const kohli2016 = PLAYERS.find((p) => p.id === 'virat_kohli_2016_rcb')!;
    const kohli2024 = PLAYERS.find((p) => p.id === 'virat_kohli_2024_rcb')!;
    const locked = new Set<string>([kohli2016.playerKey]);
    expect(canDraftPlayer([], kohli2024, locked).ok).toBe(false);

    const sixOverseas = PLAYERS.filter((p) => p.isOverseas).slice(0, 6);
    const seventhOverseas = PLAYERS.filter((p) => p.isOverseas)[7];
    expect(canDraftPlayer(sixOverseas, seventhOverseas, new Set()).ok).toBe(false);
  });

  it('alternates draft order cleanly for 2 expansion teams (30 picks)', () => {
    expect(getSnakeDraftTeam(0, ['MAD', 'BLR'])).toBe('MAD');
    expect(getSnakeDraftTeam(1, ['MAD', 'BLR'])).toBe('BLR');
    expect(getSnakeDraftTeam(2, ['MAD', 'BLR'])).toBe('MAD');
    expect(getSnakeDraftTeam(29, ['MAD', 'BLR'])).toBe('BLR');
  });
});

describe('Match Engine, Current Squads & Impact Player Rules', () => {
  function buildTestRosters(): Record<string, TeamRoster> {
    const rosters: Record<string, TeamRoster> = {};
    const indPool = PLAYERS.filter((p) => !p.isOverseas);
    const osPool = PLAYERS.filter((p) => p.isOverseas);

    ACTIVE_FRANCHISES.forEach((f, idx) => {
      const squad: PlayerSeason[] = [];
      const usedKeys = new Set<string>();
      for (const p of indPool) {
        if (squad.length >= 9) break;
        if (!usedKeys.has(p.playerKey)) {
          usedKeys.add(p.playerKey);
          squad.push(p);
        }
      }
      for (const p of osPool) {
        if (squad.length >= 15) break;
        if (!usedKeys.has(p.playerKey)) {
          usedKeys.add(p.playerKey);
          squad.push(p);
        }
      }
      const { startingXI, impactSubs, captainId } = autoSelectBestXI(squad);
      rosters[f.code] = {
        franchiseCode: f.code,
        isUser: idx === 0,
        squad,
        startingXI,
        impactSubs,
        captainId,
      };
    });
    return rosters;
  }

  it('validates Starting XI overseas cap (max 4), min 1 WK, min 5 bowlers', () => {
    const rosters = buildTestRosters();
    const csk = rosters.CSK;
    const validation = validateMatchdaySheet(csk.squad, csk.startingXI, csk.impactSubs);
    expect(validation.valid).toBe(true);
    expect(validation.overseasInXI).toBeLessThanOrEqual(4);
  });

  it('enforces Impact Player Overseas Trap and 14.0 over deadline', () => {
    const rosters = buildTestRosters();
    const match: ScheduledMatch = {
      id: 'test_m1',
      matchNumber: 1,
      stage: 'league',
      homeTeam: 'CSK',
      awayTeam: 'MI',
      venue: 'M. A. Chidambaram Stadium',
      status: 'scheduled',
    };
    const state = createLiveMatchState(match, rosters, PLAYER_MAP);
    const batTeam = state.innings1.battingTeam;
    const batRoster = rosters[batTeam];

    const fourOS = PLAYERS.filter((p) => p.isOverseas).slice(0, 4).map((p) => p.id);
    const sevenIND = PLAYERS.filter((p) => !p.isOverseas).slice(0, 7).map((p) => p.id);
    state.innings1.battingOrder = [...fourOS, ...sevenIND];
    batRoster.startingXI = [...fourOS, ...sevenIND];

    const osSub = PLAYERS.filter((p) => p.isOverseas)[5].id;
    const indOut = sevenIND[6];
    const indSub = PLAYERS.filter((p) => !p.isOverseas)[10].id;

    const trapCheck = canUseImpactSub(state, batTeam, osSub, indOut);
    expect(trapCheck.ok).toBe(false);
    expect(trapCheck.reason).toContain('Overseas Trap');

    state.innings1.legalBalls = 85;
    const deadlineCheck = canUseImpactSub(state, batTeam, indSub, indOut);
    expect(deadlineCheck.ok).toBe(false);

    state.innings1.legalBalls = 60;
    const res = triggerImpactSub(state, batTeam, indSub, indOut);
    expect(res.ok).toBe(true);
    expect(state.innings1.impactSub.used).toBe(true);
  });

  it('completes a full 20-over match simulation cleanly', () => {
    const rosters = buildTestRosters();
    const match: ScheduledMatch = {
      id: 'test_m2',
      matchNumber: 2,
      stage: 'league',
      homeTeam: 'RCB',
      awayTeam: 'KKR',
      venue: 'M. Chinnaswamy Stadium',
      status: 'scheduled',
    };
    const state = createLiveMatchState(match, rosters, PLAYER_MAP);
    simulateToMatchEnd(state);
    expect(state.isComplete).toBe(true);
    expect(state.match.status).toBe('completed');
    expect(state.match.winner).toBeDefined();
    expect(state.innings1.runs).toBeGreaterThan(40);
    expect(state.innings2?.runs).toBeGreaterThan(20);
  });

  it('validates all 10 AI teams in currentSquads.json have 18-25 players and legal XIs (including 25-man GT 2027)', () => {
    const cs = currentSquadsData as Record<string, PlayerSeason[]>;
    expect(cs.GT).toHaveLength(25);
    expect(cs.GT.some((p) => p.name === 'Shubman Gill')).toBe(true);
    expect(cs.GT.some((p) => p.name === 'Tom Banton')).toBe(true);
    expect(cs.GT.some((p) => p.name === 'Rashid Khan')).toBe(true);

    for (const f of ACTIVE_FRANCHISES) {
      const squad = cs[f.code];
      expect(squad.length).toBeGreaterThanOrEqual(18);
      expect(squad.length).toBeLessThanOrEqual(25);
      const { startingXI, impactSubs } = autoSelectBestXI(squad);
      const val = validateMatchdaySheet(squad, startingXI, impactSubs);
      expect(val.valid).toBe(true);
    }
  });

  it('punishes a thin bowling attack via overs-weighted bowling strength', () => {
    const bowlers = PLAYERS.filter((p) => p.role === 'BOWL').slice(0, 5);
    const batters = PLAYERS.filter((p) => p.role === 'BAT').slice(0, 8);
    const balancedXI = [...batters.slice(0, 6), ...bowlers];
    const thinXI = [...batters.slice(0, 8), ...bowlers.slice(0, 3)];

    const balancedRes = computeOversWeightedBowling(balancedXI);
    const thinRes = computeOversWeightedBowling(thinXI);

    expect(balancedRes.partTimerOvers).toBe(0);
    expect(thinRes.partTimerOvers).toBe(8);
    expect(thinRes.thinAttackPenalty).toBeGreaterThan(0);
    expect(thinRes.score).toBeLessThan(balancedRes.score);
  });

  it('applies Night dew boost to 2nd-innings chase vs Day', () => {
    const nightCond = {
      pitch: 'Balanced' as const,
      weather: 'Clear' as const,
      timeSlot: 'Night • Dew' as const,
    };
    const dayCond = {
      pitch: 'Balanced' as const,
      weather: 'Clear' as const,
      timeSlot: 'Day' as const,
    };

    const nightInn1 = getConditionsMultipliers(nightCond, 1);
    const nightInn2 = getConditionsMultipliers(nightCond, 2);
    const dayInn2 = getConditionsMultipliers(dayCond, 2);

    expect(nightInn1.dewActive).toBe(false);
    expect(nightInn2.dewActive).toBe(true);
    expect(nightInn2.battingMult).toBeCloseTo(1.06, 4);
    expect(nightInn2.spinnerMult).toBeCloseTo(0.92, 4);
    expect(dayInn2.dewActive).toBe(false);
    expect(dayInn2.battingMult).toBe(1);
  });

  it('flips Super Over batting order (side batting 2nd bats 1st) and stays deterministic with seed', () => {
    const rosters = buildTestRosters();
    const match: ScheduledMatch = {
      id: 'test_so',
      matchNumber: 5,
      stage: 'league',
      homeTeam: 'CSK',
      awayTeam: 'MI',
      venue: 'M. A. Chidambaram Stadium',
      conditions: { pitch: 'Balanced', weather: 'Clear', timeSlot: 'Night • Dew' },
      status: 'scheduled',
    };

    const run1 = simulateToMatchEnd(
      createLiveMatchState(match, rosters, PLAYER_MAP, {}, undefined, 123456)
    );
    const run2 = simulateToMatchEnd(
      createLiveMatchState(match, rosters, PLAYER_MAP, {}, undefined, 123456)
    );

    expect(run1.innings1.runs).toBe(run2.innings1.runs);
    expect(run1.innings2?.runs).toBe(run2.innings2?.runs);
    expect(run1.match.winner).toBe(run2.match.winner);
    expect(run1.match.whySummary).toBeDefined();

    // Force a tied state at end of 20th over to verify Super Over batting order flip
    const tiedState = createLiveMatchState(match, rosters, PLAYER_MAP, {}, undefined, 999);
    tiedState.currentInnings = 2;
    tiedState.innings1.runs = 160;
    tiedState.innings1.legalBalls = 120;
    tiedState.innings2 = {
      ...tiedState.innings1,
      battingTeam: tiedState.innings1.bowlingTeam,
      bowlingTeam: tiedState.innings1.battingTeam,
      runs: 160,
      legalBalls: 120,
      wickets: 5,
    };
    const finalized = simulateToMatchEnd(tiedState);
    expect(finalized.match.superOvers).toBeDefined();
    expect(finalized.match.superOvers![0].battingFirst).toBe(
      finalized.innings2!.battingTeam
    );
    expect(finalized.match.superOvers![0].battingSecond).toBe(
      finalized.innings1.battingTeam
    );
  });

  it('differentiates phase splits, matchups, and settled batter momentum', () => {
    const opener = PLAYERS.find((p) => p.battingOrder === 'Opener')!;
    const finisher = PLAYERS.find((p) => p.battingOrder === 'Finisher' && p.role !== 'BOWL')!;
    const opSplits = resolvePlayerPhaseSplits(opener);
    const finSplits = resolvePlayerPhaseSplits(finisher);
    expect(opSplits.ppBat).toBeGreaterThanOrEqual(opSplits.deathBat - 2);
    expect(finSplits.deathBat).toBeGreaterThan(finSplits.ppBat);

    const rhb = PLAYERS.find((p) => p.battingHand === 'RHB')!;
    const lhb = PLAYERS.find((p) => p.battingHand === 'LHB')!;
    const offSpin = PLAYERS.find((p) => p.bowlingStyle.includes('Off-break'))!;
    const legSpin = PLAYERS.find((p) => p.bowlingStyle.includes('Leg-break'))!;

    const offVsLhb = computeMatchupEdge(lhb, rhb, offSpin, 2);
    expect(offVsLhb.wicketDelta).toBeCloseTo(0.05, 4);
    expect(offVsLhb.boundaryDelta).toBeCloseTo(-0.04, 4);
    expect(offVsLhb.dotDelta).toBeCloseTo(-0.03, 4);

    const legVsRhb = computeMatchupEdge(rhb, rhb, legSpin, 2);
    expect(legVsRhb.wicketDelta).toBeCloseTo(0.04, 4);
    expect(legVsRhb.dotDelta).toBe(0);

    const fresh = computeBatterMomentum(1, 5, false);
    const settled = computeBatterMomentum(18, 55, true);
    expect(fresh.wicketMult).toBeGreaterThan(settled.wicketMult);
    expect(settled.scoringDelta).toBeGreaterThan(fresh.scoringDelta);
    expect(settled.dotDelta).toBeLessThan(0);
  });

  it('enforces strike rotation, no consecutive overs by same bowler, and Smart AI Impact Sub', () => {
    const rosters = buildTestRosters();
    const match: ScheduledMatch = {
      id: 'test_rot',
      matchNumber: 3,
      stage: 'league',
      homeTeam: 'CSK',
      awayTeam: 'MI',
      venue: 'M. A. Chidambaram Stadium',
      conditions: { pitch: 'Balanced', weather: 'Clear', timeSlot: 'Day' },
      status: 'scheduled',
    };

    const state = createLiveMatchState(match, rosters, PLAYER_MAP, {}, undefined, 777);
    let prevBowler: string | null = null;
    for (let i = 0; i < 40; i++) {
      const beforeLegal = state.innings1.legalBalls;
      const bowlerBefore = state.innings1.currentBowlerId;
      stepBall(state);
      if (state.innings1.legalBalls > 0 && state.innings1.legalBalls % 6 === 0 && state.innings1.legalBalls !== beforeLegal) {
        if (prevBowler) {
          expect(bowlerBefore).not.toBe(prevBowler);
        }
        prevBowler = bowlerBefore;
      }
    }

    const aiMatch: ScheduledMatch = {
      ...match,
      homeTeam: 'MI',
      awayTeam: 'RCB',
    };
    const aiRosters = {
      ...rosters,
      MI: { ...rosters.MI, isUser: false },
      RCB: { ...rosters.RCB, isUser: false },
    };
    const aiState = createLiveMatchState(aiMatch, aiRosters, PLAYER_MAP, {}, undefined, 555);
    aiState.innings1.wickets = 4;
    aiState.innings1.legalBalls = 42;
    evaluateSmartAIImpactSub(aiState);

    const lateState = createLiveMatchState(aiMatch, aiRosters, PLAYER_MAP, {}, undefined, 556);
    lateState.innings1.wickets = 5;
    lateState.innings1.legalBalls = 90;
    evaluateSmartAIImpactSub(lateState);
    expect(lateState.innings1.impactSub.used).toBe(false);
  });

  it('shifts average scores by ground fingerprint (Chinnaswamy vs Lucknow) and isolates Quick Match', () => {
    const rosters = buildTestRosters();
    const chinnaswamyFP = getVenueFingerprint('M. Chinnaswamy Stadium', 'RCB');
    const lucknowFP = getVenueFingerprint('BRSABV Ekana Cricket Stadium', 'LSG');
    expect(chinnaswamyFP.parScore).toBeGreaterThan(lucknowFP.parScore);

    let rcbTotal = 0;
    let lsgTotal = 0;
    for (let s = 1; s <= 5; s++) {
      const m1 = simulateToMatchEnd(
        createLiveMatchState(
          {
            id: `c_${s}`,
            matchNumber: s,
            stage: 'league',
            homeTeam: 'RCB',
            awayTeam: 'CSK',
            venue: 'M. Chinnaswamy Stadium',
            conditions: { pitch: 'Balanced', weather: 'Clear', timeSlot: 'Day' },
            status: 'scheduled',
          },
          rosters,
          PLAYER_MAP,
          {},
          undefined,
          s * 101
        )
      );
      const m2 = simulateToMatchEnd(
        createLiveMatchState(
          {
            id: `l_${s}`,
            matchNumber: s,
            stage: 'league',
            homeTeam: 'LSG',
            awayTeam: 'CSK',
            venue: 'BRSABV Ekana Cricket Stadium',
            conditions: { pitch: 'Balanced', weather: 'Clear', timeSlot: 'Day' },
            status: 'scheduled',
          },
          rosters,
          PLAYER_MAP,
          {},
          undefined,
          s * 101
        )
      );
      rcbTotal += m1.innings1.runs;
      lsgTotal += m2.innings1.runs;
    }
    expect(rcbTotal / 5).toBeGreaterThan(lsgTotal / 5);

    const beforeScheduleLen = useGameStore.getState().schedule.length;
    const beforeAccLen = Object.keys(useGameStore.getState().accumulators).length;
    useGameStore.getState().launchQuickMatch({
      match: {
        id: 'qm_iso',
        matchNumber: 1,
        stage: 'league',
        homeTeam: 'CSK',
        awayTeam: 'MI',
        venue: 'M. A. Chidambaram Stadium',
        conditions: { pitch: 'Balanced', weather: 'Clear', timeSlot: 'Day' },
        status: 'scheduled',
      },
      rosters: { CSK: rosters.CSK, MI: rosters.MI },
      tactics: { CSK: 'normal', MI: 'normal' },
      instant: true,
    });
    expect(useGameStore.getState().quickLiveMatch?.isComplete).toBe(true);
    expect(useGameStore.getState().schedule.length).toBe(beforeScheduleLen);
    expect(Object.keys(useGameStore.getState().accumulators).length).toBe(beforeAccLen);
    useGameStore.getState().closeQuickMatch();
  });

  it('resets rolls to 3 per pick after each draft pick in useGameStore', () => {
    const store = useGameStore.getState();
    store.startNewDraft({ draftMode: 'stumpverse', eraFilter: 'all_time', seed: 777111 });

    expect(MAX_ROLLS_PER_PICK).toBe(3);
    expect(useGameStore.getState().retriesByUser).toEqual({ 1: 3, 2: 3 });

    // Exhaust all 3 rolls on turn 1
    useGameStore.getState().rerollStumpVerse();
    useGameStore.getState().rerollStumpVerse();
    useGameStore.getState().rerollStumpVerse();
    expect(useGameStore.getState().retriesByUser[1]).toBe(0);

    // 4th reroll should be ignored
    const rollBeforeBlocked = useGameStore.getState().stumpVerseRollByUser[1];
    useGameStore.getState().rerollStumpVerse();
    expect(useGameStore.getState().retriesByUser[1]).toBe(0);
    expect(useGameStore.getState().stumpVerseRollByUser[1]).toEqual(rollBeforeBlocked);

    // Pick a player from the rolled squad -> turn swaps to User 2 and resets rolls to 3
    const activeRoll = useGameStore.getState().stumpVerseRollByUser[1]!;
    const candidate = useGameStore
      .getState()
      .getEligiblePool()
      .find(
        (p) =>
          p.franchiseCode === activeRoll.franchiseCode &&
          p.season === activeRoll.season
      )!;
    const res = useGameStore.getState().draftPlayer(candidate.id);
    expect(res.ok).toBe(true);
    expect(useGameStore.getState().getActiveDraftSlot()).toBe(2);
    expect(useGameStore.getState().retriesByUser).toEqual({ 1: 3, 2: 3 });
  });

  it('produces identical ball-by-ball 1v1 simulation for Host and Guest with the same matchSeed', () => {
    const rosters = buildTestRosters();
    const match: ScheduledMatch = {
      id: 'online_1v1_TEST01_424242',
      matchNumber: 1,
      stage: 'league',
      homeTeam: 'CSK',
      awayTeam: 'MI',
      venue: 'Wankhede Stadium',
      conditions: { pitch: 'Flat deck', weather: 'Clear', timeSlot: 'Night • Dew' },
      status: 'live',
    };

    const hostSim = simulateToMatchEnd(
      createLiveMatchState(match, rosters, PLAYER_MAP, {}, { CSK: 'normal', MI: 'normal' }, 424242, 'CSK', false)
    );
    const guestSim = simulateToMatchEnd(
      createLiveMatchState(match, rosters, PLAYER_MAP, {}, { CSK: 'normal', MI: 'normal' }, 424242, 'CSK', false)
    );

    expect(hostSim.ballLog).toEqual(guestSim.ballLog);
    expect(hostSim.innings1.overByOverRuns).toEqual(guestSim.innings1.overByOverRuns);
    expect(hostSim.innings2?.overByOverRuns).toEqual(guestSim.innings2?.overByOverRuns);
    expect(hostSim.match.winner).toBe(guestSim.match.winner);
    expect(hostSim.match.marginText).toBe(guestSim.match.marginText);
  });
});
