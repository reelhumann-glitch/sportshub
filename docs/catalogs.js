const boxing = ['boxing', 'Boxing', '🥊'];

export const optionalSports = [
  ['snooker', 'Snooker', '🎱'], ['darts', 'Darts', '🎯'],
  ['cricket', 'Cricket', '🏏'], ['bowling', 'Bowling', '🎳'],
  ['volleyball', 'Volleyball', '🏐'], ['golf', 'Golf', '⛳'],
  ['cycling', 'Cycling', '🚴'], ['lacrosse', 'Lacrosse', '🥍'], boxing
];

const optionalSportIds = new Set(optionalSports.map(([id]) => id));

export const sports = [
  ['soccer', 'Soccer', '⚽'], ['football', 'American Football', '🏈'],
  ['basketball', 'Basketball', '🏀'], ['hockey', 'Hockey', '🏒'],
  ['baseball', 'Baseball', '⚾'], ['mma', 'Combat Sports', '🥊'], boxing,
  ['tennis', 'Tennis', '🎾'], ['motorsport', 'Motorsport', '🏎️'],
  ['rugby', 'Rugby', '🏉'], ...optionalSports.filter(row => row !== boxing), ['other', 'Other Sports', '🏅'],
  ['winter', 'Winter Sports', '⛷️'], ['extreme', 'Extreme Sports', '🛹']
];

const extraSports = {
  winter: 'Skiing, snowboarding, curling, and other winter events',
  extreme: 'Skateboarding, BMX, and other action sports'
};

const leaguesBySport = {
  soccer: [
    ['premier_league', 'Premier League'], ['la_liga', 'La Liga'], ['serie_a', 'Serie A'],
    ['bundesliga', 'Bundesliga'], ['ligue_1', 'Ligue 1'], ['champions_league', 'UEFA Champions League']
  ],
  football: [['nfl', 'NFL'], ['ncaa_football', 'NCAA Football']],
  basketball: [['nba', 'NBA'], ['wnba', 'WNBA'], ['ncaa_basketball', 'NCAA Basketball']],
  hockey: [['nhl', 'NHL'], ['pwhl', 'PWHL']],
  baseball: [['mlb', 'MLB']],
  mma: [['ufc', 'UFC'], ['pfl', 'PFL']],
  tennis: [['atp', 'ATP Tour'], ['wta', 'WTA Tour'], ['grand_slams', 'Grand Slam Tennis']],
  motorsport: [['f1', 'Formula 1'], ['motogp', 'MotoGP'], ['nascar', 'NASCAR']],
  rugby: [['six_nations', 'Six Nations'], ['autumn_nations', 'Autumn Nations'], ['urc', 'United Rugby Championship']],
  extreme: [['x_games', 'X Games']]
};

export const catalogs = [
  { id: 'live_now', name: '🔴 Live Now', extra: [{ name: 'genre', isRequired: false }] },
  { id: 'upcoming_today', name: 'Upcoming Today', extra: [] },
  ...sports.flatMap(([sport, name, icon]) => [
    { id: `sport_${sport}`, name: `${icon} ${name}`, extra: [], sport, optional: optionalSportIds.has(sport), extraSport: extraSports[sport] },
    ...(leaguesBySport[sport] || []).map(([id, league]) => ({
      id: `league_${id}`, name: `${icon} ${league}`, extra: [], sport, league
    }))
  ]),
  {
    id: 'sport_soccer_lower', name: '⚽ Lower Soccer Leagues', extra: [], sport: 'soccer',
    group: 'lower_soccer', extraSport: 'EFL Championship, League One, League Two, and other second or lower divisions'
  },
  { id: 'sport_soccer_arabian', name: '⚽ Arabian Soccer Leagues', extra: [], sport: 'soccer', optional: true,
    group: 'arabian_soccer', extraSport: 'Saudi Pro League and supported leagues across the Arabian Peninsula' }
];

export const standardCatalogs = catalogs.filter(catalog => !catalog.league && !catalog.optional);

export function currentCatalogId(id) {
  return id === 'league_fis_world_cup' ? 'sport_winter' : id;
}

export function enabledCatalogs(value = '') {
  const selected = new Set(String(value).split(',').map(id => currentCatalogId(id.trim())));
  const matches = catalogs.filter(catalog => selected.has(catalog.id));
  return matches.length ? matches : standardCatalogs;
}
