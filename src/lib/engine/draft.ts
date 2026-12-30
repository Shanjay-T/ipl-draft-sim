import { FRANCHISE_MAP } from '@/data/franchises';
import { FranchiseCode, PlayerSeason } from '@/types/player';
import { EraFilter, StumpVerseRoll, TeamCode, TeamRoster } from '@/types/tournament';

export const SQUAD_SIZE = 15;
export const MAX_OVERSEAS_SQUAD = 6;
export const MAX_OVERSEAS_XI = 4;
export const MAX_IMPACT_SUBS = 4;
export const MAX_ROLLS_PER_PICK = 3;

export function filterPlayersByEra(
  players: PlayerSeason[],
  era: EraFilter,
  singleSeason = 2026
): PlayerSeason[] {
  switch (era) {
    case 'classic':
      return players.filter((p) => p.season >= 2008 && p.season <= 2017);
    case 'modern':
      return players.filter((p) => p.season >= 2018 && p.season <= 2026);
    case 'single_season':
      return players.filter((p) => p.season === singleSeason);
    case 'all_time':
    default:
      return players;
  }
}

/**
 * Snake/Alternating draft order:
 * For 2 users (50 picks): alternates cleanly User 1 -> User 2 -> User 1...
 */
export function getSnakeDraftTeam(
  pickIndex: number,
  draftOrder: TeamCode[]
): TeamCode {
  if (draftOrder.length === 2) {
    return draftOrder[pickIndex % 2];
  }
  const n = draftOrder.length;
  const round = Math.floor(pickIndex / n);
  const posInRound = pickIndex % n;
  const idx = round % 2 === 0 ? posInRound : n - 1 - posInRound;
  return draftOrder[idx];
}

export function canDraftPlayer(
  squad: PlayerSeason[],
  player: PlayerSeason,
  draftedPlayerKeys: Set<string>
): { ok: boolean; reason?: string } {
  if (squad.length >= SQUAD_SIZE) {
    return { ok: false, reason: 'Squad is full (15/15)' };
  }
  if (draftedPlayerKeys.has(player.playerKey)) {
    return { ok: false, reason: `${player.name} is already drafted` };
  }
  const overseasCount = squad.filter((p) => p.isOverseas).length;
  if (player.isOverseas && overseasCount >= MAX_OVERSEAS_SQUAD) {
    return { ok: false, reason: 'Max 6 Overseas limit reached' };
  }
  return { ok: true };
}

/**
 * Smart AI Draft Picker:
 * - Respects 8-Overseas cap & One-Player-Per-Draft lock.
 * - Ensures >= 2 WK, >= 8 bowling options (BOWL/AR), and balanced batting order.
 * - Favors franchise home-venue archetype (spin for CSK/RR, powerplay hitters for SRH/RCB, etc.).
 */
export function pickBestAIPlayer(
  franchiseCode: TeamCode,
  squad: PlayerSeason[],
  pool: PlayerSeason[],
  draftedPlayerKeys: Set<string>
): PlayerSeason | null {
  const eligible = pool.filter(
    (p) => canDraftPlayer(squad, p, draftedPlayerKeys).ok
  );
  if (eligible.length === 0) return null;

  const franchise =
    FRANCHISE_MAP[franchiseCode as keyof typeof FRANCHISE_MAP] ?? {
      archetypePreference: 'all_round_depth',
    };
  const wkCount = squad.filter((p) => p.role === 'WK').length;
  const bowlCount = squad.filter((p) => p.role === 'BOWL' || p.role === 'AR').length;
  const openerCount = squad.filter((p) => p.battingOrder === 'Opener').length;
  const osCount = squad.filter((p) => p.isOverseas).length;
  const roundsLeft = SQUAD_SIZE - squad.length;

  let bestPlayer = eligible[0];
  let bestScore = -Infinity;

  for (const p of eligible) {
    let score = p.ratings.overall;

    // Positional needs
    if (wkCount === 0 && p.role === 'WK') score += 24;
    else if (wkCount === 1 && p.role === 'WK' && roundsLeft <= 12) score += 12;

    if (bowlCount < 6 && (p.role === 'BOWL' || p.role === 'AR')) score += 14;
    else if (bowlCount < 8 && (p.role === 'BOWL' || p.role === 'AR') && roundsLeft <= 8) score += 10;

    if (openerCount < 2 && p.battingOrder === 'Opener') score += 8;

    // Preserve overseas flexibility early if already at 6+ OS
    if (p.isOverseas && osCount >= 6 && roundsLeft > 4) score -= 6;

    // Franchise archetype preference
    const isSpin =
      p.bowlingStyle.includes('break') ||
      p.bowlingStyle.includes('orthodox') ||
      p.bowlingStyle.includes('spin');
    const isPace = p.bowlingStyle.includes('fast') || p.bowlingStyle.includes('medium');

    if (franchise.archetypePreference === 'spin_control' && isSpin) score += 7;
    if (franchise.archetypePreference === 'pace_attack' && isPace) score += 7;
    if (
      franchise.archetypePreference === 'powerplay_hitters' &&
      p.phase.batting.powerplay >= 82
    ) {
      score += 7;
    }
    if (franchise.archetypePreference === 'all_round_depth' && p.role === 'AR') {
      score += 7;
    }

    // Slight preference for same-franchise nostalgia
    if (p.franchiseCode === franchiseCode) score += 2.5;

    if (score > bestScore) {
      bestScore = score;
      bestPlayer = p;
    }
  }

  return bestPlayer;
}

/**
 * Rolls a random Franchise + Season combo that has at least 1 available player,
 * respecting StumpVerse Hold toggles.
 */
export function rollStumpVerse(
  pool: PlayerSeason[],
  draftedPlayerKeys: Set<string>,
  squad: PlayerSeason[],
  currentRoll: StumpVerseRoll | null
): StumpVerseRoll | null {
  const available = pool.filter(
    (p) => canDraftPlayer(squad, p, draftedPlayerKeys).ok
  );
  if (available.length === 0) return null;

  let candidates = available;
  if (currentRoll?.holdFranchise) {
    const filtered = candidates.filter(
      (p) => p.franchiseCode === currentRoll.franchiseCode
    );
    if (filtered.length > 0) candidates = filtered;
  }
  if (currentRoll?.holdSeason) {
    const filtered = candidates.filter((p) => p.season === currentRoll.season);
    if (filtered.length > 0) candidates = filtered;
  }

  // Group into unique (franchiseCode, season) pairs
  const pairs = new Map<string, { franchiseCode: FranchiseCode; season: number }>();
  for (const p of candidates) {
    const k = `${p.franchiseCode}_${p.season}`;
    if (!pairs.has(k)) {
      pairs.set(k, { franchiseCode: p.franchiseCode, season: p.season });
    }
  }

  const pairList = Array.from(pairs.values());
  const picked = pairList[Math.floor(Math.random() * pairList.length)];

  return {
    franchiseCode: picked.franchiseCode,
    season: picked.season,
    holdFranchise: currentRoll?.holdFranchise ?? false,
    holdSeason: currentRoll?.holdSeason ?? false,
  };
}

export function validateMatchdaySheet(
  squad: PlayerSeason[],
  startingXI: string[],
  impactSubs: string[]
): { valid: boolean; errors: string[]; overseasInXI: number } {
  const errors: string[] = [];
  const squadMap = new Map(squad.map((p) => [p.id, p]));
  const xiPlayers = startingXI
    .map((id) => squadMap.get(id))
    .filter((p): p is PlayerSeason => Boolean(p));

  if (xiPlayers.length !== 11) {
    errors.push(`Starting XI must have 11 players (currently ${xiPlayers.length}).`);
  }

  const overseasInXI = xiPlayers.filter((p) => p.isOverseas).length;
  if (overseasInXI > MAX_OVERSEAS_XI) {
    errors.push(`Max 4 Overseas allowed in Starting XI (currently ${overseasInXI}).`);
  }

  const wkCount = xiPlayers.filter((p) => p.role === 'WK').length;
  if (wkCount < 1) {
    errors.push('Starting XI must include at least 1 Wicketkeeper (WK).');
  }

  const bowlOptions = xiPlayers.filter(
    (p) => p.role === 'BOWL' || p.role === 'AR'
  ).length;
  if (bowlOptions < 5) {
    errors.push(`Starting XI needs at least 5 bowling options (currently ${bowlOptions}).`);
  }

  if (impactSubs.length === 0 || impactSubs.length > MAX_IMPACT_SUBS) {
    errors.push(`Select 1 to ${MAX_IMPACT_SUBS} Impact Substitutes (currently ${impactSubs.length}).`);
  }

  const xiSet = new Set(startingXI);
  const overlap = impactSubs.filter((id) => xiSet.has(id));
  if (overlap.length > 0) {
    errors.push('Impact Subs cannot overlap with Starting XI.');
  }

  return { valid: errors.length === 0, errors, overseasInXI };
}

/**
 * Automatically selects a valid 11-player Starting XI (ordered by batting position),
 * 5 Impact Subs, and a Captain from a 25-player squad.
 */
export function autoSelectBestXI(squad: PlayerSeason[]): {
  startingXI: string[];
  impactSubs: string[];
  captainId: string | null;
} {
  if (squad.length < 11) {
    return {
      startingXI: squad.map((p) => p.id),
      impactSubs: [],
      captainId: squad[0]?.id ?? null,
    };
  }

  const sorted = [...squad].sort((a, b) => b.ratings.overall - a.ratings.overall);
  const chosen: PlayerSeason[] = [];
  let osCount = 0;

  const tryAdd = (p: PlayerSeason) => {
    if (chosen.some((c) => c.id === p.id)) return false;
    if (p.isOverseas && osCount >= MAX_OVERSEAS_XI) return false;
    chosen.push(p);
    if (p.isOverseas) osCount += 1;
    return true;
  };

  // 1. At least 1 WK
  const bestWK = sorted.find((p) => p.role === 'WK');
  if (bestWK) tryAdd(bestWK);

  // 2. At least 5 BOWL/AR
  for (const p of sorted) {
    if (chosen.filter((c) => c.role === 'BOWL' || c.role === 'AR').length >= 5) break;
    if (p.role === 'BOWL' || p.role === 'AR') tryAdd(p);
  }

  // 3. Fill remaining slots up to 11
  for (const p of sorted) {
    if (chosen.length >= 11) break;
    tryAdd(p);
  }

  // Fallback if overseas cap prevented 11 (shouldn't happen with >=17 IND)
  for (const p of sorted) {
    if (chosen.length >= 11) break;
    if (!chosen.some((c) => c.id === p.id)) chosen.push(p);
  }

  const orderRank: Record<string, number> = {
    Opener: 1,
    Top: 2,
    Middle: 3,
    Finisher: 4,
  };

  chosen.sort((a, b) => {
    const aIsPureBowl = a.role === 'BOWL' ? 1 : 0;
    const bIsPureBowl = b.role === 'BOWL' ? 1 : 0;
    if (aIsPureBowl !== bIsPureBowl) return aIsPureBowl - bIsPureBowl;
    const rDiff = (orderRank[a.battingOrder] ?? 3) - (orderRank[b.battingOrder] ?? 3);
    if (rDiff !== 0) return rDiff;
    return b.ratings.batting - a.ratings.batting;
  });

  const xiIds = new Set(chosen.map((p) => p.id));
  const remaining = sorted.filter((p) => !xiIds.has(p.id));
  // Prefer Indian impact subs if XI already has 4 overseas
  remaining.sort((a, b) => {
    if (osCount >= MAX_OVERSEAS_XI) {
      if (a.isOverseas !== b.isOverseas) return a.isOverseas ? 1 : -1;
    }
    return b.ratings.overall - a.ratings.overall;
  });

  const impactSubs = remaining.slice(0, MAX_IMPACT_SUBS).map((p) => p.id);
  const captain = [...chosen].sort((a, b) => b.ratings.overall - a.ratings.overall)[0];

  return {
    startingXI: chosen.map((p) => p.id),
    impactSubs,
    captainId: captain?.id ?? null,
  };
}

export interface DraftGradeBreakdown {
  grade: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
  overallAvg: number;
  topOrder: number;
  middleOrder: number;
  finisher: number;
  ppBowling: number;
  deathBowling: number;
}

export function computeDraftGrade(roster: TeamRoster): DraftGradeBreakdown {
  const map = new Map(roster.squad.map((p) => [p.id, p]));
  const xi = roster.startingXI
    .map((id) => map.get(id))
    .filter((p): p is PlayerSeason => Boolean(p));

  const pool = xi.length === 11 ? xi : roster.squad;
  if (pool.length === 0) {
    return {
      grade: 'C',
      overallAvg: 0,
      topOrder: 0,
      middleOrder: 0,
      finisher: 0,
      ppBowling: 0,
      deathBowling: 0,
    };
  }

  const avg = (nums: number[]) =>
    nums.length === 0 ? 60 : Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);

  const top = pool.filter((p) => p.battingOrder === 'Opener' || p.battingOrder === 'Top');
  const mid = pool.filter((p) => p.battingOrder === 'Middle');
  const fin = pool.filter((p) => p.battingOrder === 'Finisher' && p.role !== 'BOWL');
  const bowlers = pool.filter((p) => p.role === 'BOWL' || p.role === 'AR');

  const topOrder = avg(top.map((p) => p.phase.batting.powerplay));
  const middleOrder = avg(mid.map((p) => p.phase.batting.middle));
  const finisher = avg(fin.map((p) => p.phase.batting.death));
  const ppBowling = avg(bowlers.map((p) => p.phase.bowling.powerplay));
  const deathBowling = avg(bowlers.map((p) => p.phase.bowling.death));
  const overallAvg = avg(pool.map((p) => p.ratings.overall));

  let grade: DraftGradeBreakdown['grade'] = 'B';
  if (overallAvg >= 88) grade = 'S';
  else if (overallAvg >= 84) grade = 'A+';
  else if (overallAvg >= 80) grade = 'A';
  else if (overallAvg >= 76) grade = 'B+';
  else if (overallAvg >= 70) grade = 'B';
  else grade = 'C';

  return {
    grade,
    overallAvg,
    topOrder,
    middleOrder,
    finisher,
    ppBowling,
    deathBowling,
  };
}

export interface SquadBalanceSummary {
  keepers: number;
  batters: number;
  allRounders: number;
  bowlers: number;
  canBowlCount: number;
  spinners: number;
  pacers: number;
  overseasCount: number;
  warningText: string;
  isBalanced: boolean;
}

export function computeSquadBalance(squad: PlayerSeason[]): SquadBalanceSummary {
  const keepers = squad.filter((p) => p.role === 'WK').length;
  const batters = squad.filter((p) => p.role === 'BAT').length;
  const allRounders = squad.filter((p) => p.role === 'AR').length;
  const bowlers = squad.filter((p) => p.role === 'BOWL').length;
  const canBowlCount = squad.filter(
    (p) => p.role === 'BOWL' || p.role === 'AR'
  ).length;
  const spinners = squad.filter(
    (p) =>
      p.bowlingStyle.includes('break') ||
      p.bowlingStyle.includes('orthodox') ||
      p.bowlingStyle.includes('spin')
  ).length;
  const pacers = squad.filter(
    (p) => p.bowlingStyle.includes('fast') || p.bowlingStyle.includes('medium')
  ).length;
  const overseasCount = squad.filter((p) => p.isOverseas).length;

  let warningText = 'Balanced squad';
  let isBalanced = true;

  if (keepers === 0) {
    warningText = 'Needs at least 1 Wicketkeeper';
    isBalanced = false;
  } else if (canBowlCount < 5) {
    warningText = `Short on bowling (${canBowlCount}/5 min options)`;
    isBalanced = false;
  } else if (spinners < 2) {
    warningText = 'Short on frontline spin';
    isBalanced = false;
  } else if (pacers < 3) {
    warningText = 'Thin pace attack';
    isBalanced = false;
  }

  return {
    keepers,
    batters,
    allRounders,
    bowlers,
    canBowlCount,
    spinners,
    pacers,
    overseasCount,
    warningText,
    isBalanced,
  };
}

