import { ActiveFranchiseCode, FranchiseCode } from '@/types/player';
import { DefunctFranchiseInfo, ExpansionTeamConfig, FranchiseInfo, TeamCode } from '@/types/tournament';

export const ACTIVE_FRANCHISES: FranchiseInfo[] = [
  // Group A
  {
    code: 'CSK',
    name: 'Chennai Super Kings',
    shortName: 'CSK',
    group: 'A',
    primaryColor: '#F9CD05',
    secondaryColor: '#0081E9',
    homeVenue: 'M. A. Chidambaram Stadium',
    venueCity: 'Chennai',
    pitchBias: 'spin',
    boundarySize: 'medium',
    dewFactor: 0.45,
    fingerprint: { parScore: 164, boundaryMult: 0.97, paceBoost: -1, spinBoost: 6, dewLikelihood: 0.45 },
    archetypePreference: 'spin_control',
  },
  {
    code: 'KKR',
    name: 'Kolkata Knight Riders',
    shortName: 'KKR',
    group: 'A',
    primaryColor: '#5B348E',
    secondaryColor: '#D4AF37',
    homeVenue: 'Eden Gardens',
    venueCity: 'Kolkata',
    pitchBias: 'batting',
    boundarySize: 'medium',
    dewFactor: 0.65,
    fingerprint: { parScore: 178, boundaryMult: 1.03, paceBoost: 2, spinBoost: 2, dewLikelihood: 0.65 },
    archetypePreference: 'all_round_depth',
  },
  {
    code: 'RR',
    name: 'Rajasthan Royals',
    shortName: 'RR',
    group: 'A',
    primaryColor: '#EA1A85',
    secondaryColor: '#254AA5',
    homeVenue: 'Sawai Mansingh Stadium',
    venueCity: 'Jaipur',
    pitchBias: 'spin',
    boundarySize: 'long',
    dewFactor: 0.4,
    fingerprint: { parScore: 172, boundaryMult: 0.95, paceBoost: 0, spinBoost: 4, dewLikelihood: 0.4 },
    archetypePreference: 'spin_control',
  },
  {
    code: 'RCB',
    name: 'Royal Challengers Bengaluru',
    shortName: 'RCB',
    group: 'A',
    primaryColor: '#EC1C24',
    secondaryColor: '#2B2A29',
    homeVenue: 'M. Chinnaswamy Stadium',
    venueCity: 'Bengaluru',
    pitchBias: 'batting',
    boundarySize: 'short',
    dewFactor: 0.6,
    fingerprint: { parScore: 190, boundaryMult: 1.09, paceBoost: -2, spinBoost: -2, dewLikelihood: 0.65 },
    archetypePreference: 'powerplay_hitters',
  },
  {
    code: 'PBKS',
    name: 'Punjab Kings',
    shortName: 'PBKS',
    group: 'A',
    primaryColor: '#ED1B24',
    secondaryColor: '#A7A9AC',
    homeVenue: 'Maharaja Yadavindra Singh Stadium',
    venueCity: 'Mullanpur',
    pitchBias: 'pace',
    boundarySize: 'medium',
    dewFactor: 0.7,
    fingerprint: { parScore: 178, boundaryMult: 1.01, paceBoost: 5, spinBoost: -2, dewLikelihood: 0.7 },
    archetypePreference: 'pace_attack',
  },
  // Group B
  {
    code: 'MI',
    name: 'Mumbai Indians',
    shortName: 'MI',
    group: 'B',
    primaryColor: '#004BA0',
    secondaryColor: '#D1AB3E',
    homeVenue: 'Wankhede Stadium',
    venueCity: 'Mumbai',
    pitchBias: 'batting',
    boundarySize: 'short',
    dewFactor: 0.75,
    fingerprint: { parScore: 182, boundaryMult: 1.06, paceBoost: 3, spinBoost: -1, dewLikelihood: 0.75 },
    archetypePreference: 'pace_attack',
  },
  {
    code: 'SRH',
    name: 'Sunrisers Hyderabad',
    shortName: 'SRH',
    group: 'B',
    primaryColor: '#F26522',
    secondaryColor: '#1A1A1A',
    homeVenue: 'Rajiv Gandhi Intl. Stadium',
    venueCity: 'Hyderabad',
    pitchBias: 'batting',
    boundarySize: 'medium',
    dewFactor: 0.55,
    fingerprint: { parScore: 185, boundaryMult: 1.05, paceBoost: 1, spinBoost: 0, dewLikelihood: 0.55 },
    archetypePreference: 'powerplay_hitters',
  },
  {
    code: 'GT',
    name: 'Gujarat Titans',
    shortName: 'GT',
    group: 'B',
    primaryColor: '#1B2133',
    secondaryColor: '#B89742',
    homeVenue: 'Narendra Modi Stadium',
    venueCity: 'Ahmedabad',
    pitchBias: 'balanced',
    boundarySize: 'long',
    dewFactor: 0.65,
    fingerprint: { parScore: 176, boundaryMult: 0.96, paceBoost: 3, spinBoost: 1, dewLikelihood: 0.65 },
    archetypePreference: 'pace_attack',
  },
  {
    code: 'DC',
    name: 'Delhi Capitals',
    shortName: 'DC',
    group: 'B',
    primaryColor: '#0078BC',
    secondaryColor: '#EF1B23',
    homeVenue: 'Arun Jaitley Stadium',
    venueCity: 'Delhi',
    pitchBias: 'batting',
    boundarySize: 'short',
    dewFactor: 0.6,
    fingerprint: { parScore: 175, boundaryMult: 1.06, paceBoost: 1, spinBoost: 2, dewLikelihood: 0.6 },
    archetypePreference: 'all_round_depth',
  },
  {
    code: 'LSG',
    name: 'Lucknow Super Giants',
    shortName: 'LSG',
    group: 'B',
    primaryColor: '#00AEEF',
    secondaryColor: '#F26522',
    homeVenue: 'BRSABV Ekana Cricket Stadium',
    venueCity: 'Lucknow',
    pitchBias: 'spin',
    boundarySize: 'long',
    dewFactor: 0.45,
    fingerprint: { parScore: 162, boundaryMult: 0.93, paceBoost: 2, spinBoost: 5, dewLikelihood: 0.45 },
    archetypePreference: 'all_round_depth',
  },
];

export const DEFUNCT_FRANCHISES: DefunctFranchiseInfo[] = [
  { code: 'DCH', name: 'Deccan Chargers', years: '2008–2012', primaryColor: '#366293' },
  { code: 'KTK', name: 'Kochi Tuskers Kerala', years: '2011', primaryColor: '#E55A24' },
  { code: 'PWI', name: 'Pune Warriors India', years: '2011–2013', primaryColor: '#0081B8' },
  { code: 'RPS', name: 'Rising Pune Supergiant', years: '2016–2017', primaryColor: '#911B64' },
  { code: 'GL', name: 'Gujarat Lions', years: '2016–2017', primaryColor: '#E04F16' },
];

export const FRANCHISE_MAP: Record<string, FranchiseInfo> = ACTIVE_FRANCHISES.reduce(
  (acc, f) => {
    acc[f.code] = f;
    return acc;
  },
  {} as Record<string, FranchiseInfo>
);

export const ALL_FRANCHISE_CODES: FranchiseCode[] = [
  ...ACTIVE_FRANCHISES.map((f) => f.code as FranchiseCode),
  ...DEFUNCT_FRANCHISES.map((f) => f.code),
];

const REBRAND_MAP: Record<string, FranchiseCode> = {
  DD: 'DC',
  KXIP: 'PBKS',
  RPSG: 'RPS',
  DEC: 'DCH',
};

export function normalizeFranchiseCode(code: string): FranchiseCode {
  const upper = code.trim().toUpperCase();
  if (REBRAND_MAP[upper]) {
    return REBRAND_MAP[upper];
  }
  return upper as FranchiseCode;
}

export function isDefunctFranchise(code: FranchiseCode): boolean {
  return DEFUNCT_FRANCHISES.some((d) => d.code === code);
}

export function getFranchiseColor(
  code: TeamCode,
  customMap?: Record<string, string>
): string {
  if (customMap && customMap[code]) return customMap[code];
  const active = ACTIVE_FRANCHISES.find((f) => f.code === code);
  if (active) return active.primaryColor;
  const defunct = DEFUNCT_FRANCHISES.find((f) => f.code === code);
  return defunct ? defunct.primaryColor : '#22e56b';
}

export function toFranchiseInfo(exp: ExpansionTeamConfig): FranchiseInfo {
  return {
    code: exp.code,
    name: exp.name,
    shortName: exp.code,
    group: exp.group,
    primaryColor: exp.primaryColor,
    secondaryColor: '#0F172A',
    homeVenue: exp.homeVenue,
    venueCity: exp.name,
    pitchBias: exp.pitchBias,
    boundarySize: 'medium',
    dewFactor: 0.55,
    fingerprint: { parScore: 176, boundaryMult: 1.0, paceBoost: 1, spinBoost: 1, dewLikelihood: 0.55 },
    archetypePreference: 'all_round_depth',
    isExpansion: true,
  };
}

export function build12TeamMap(
  user1: ExpansionTeamConfig,
  user2: ExpansionTeamConfig
): Record<TeamCode, FranchiseInfo> {
  return {
    ...FRANCHISE_MAP,
    [user1.code]: toFranchiseInfo(user1),
    [user2.code]: toFranchiseInfo(user2),
  };
}

