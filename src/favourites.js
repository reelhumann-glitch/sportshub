import { normalize, teams, matchTeams } from './team-index.js';
import { matchesCatalog, sameFixture } from './event-matching.js';

// Only use unambiguous names in the same sport. A city alone is not a team.
const labels = new Map();
const key = (sport, label) => sport + ':' + normalize(label);
for (const team of teams) {
  const names = [team.name, ...team.aliases];
  if (team.sport === 'soccer') names.push(team.name.replace(/^FC | FC$/i,''));
  for (const label of names) {
    const id = key(team.sport, label);
    if (labels.has(id) && labels.get(id) !== team.id) labels.set(id, null);
    else labels.set(id, team.id);
  }
}

export function teamLabels(event) {
  const raw = event.raw || {};
  const sides = [event.teamA,event.teamB,raw.team1?.name,raw.team2?.name,raw.homeTeam,raw.awayTeam];
  for (const name of [event.name, raw.name, raw.title]) {
    if (typeof name !== 'string') continue;
    const pair = name.replace(/^lives*:s*/i,'').split(/s+(?:vs?.?|@|–|-)s+/i);
    if (pair.length === 2) sides.push(...pair);
  }
  return [...new Set(sides.filter(s=>typeof s==='string' && s.length<=160 && s.trim()))];
}
const directory = new Map(teams.map(team => [team.id, team]));
export const favouriteRow = { id: 'favourites', name: '⭐ Favourites', extra: [] };

export function preferences(value) {
  if (!value) return { ids: [] };
  if (typeof value === 'string') {
    value = value.trim().startsWith('{') ? JSON.parse(value) : { ids: value.split(',').map(s=>s.trim()).filter(Boolean) };
  }
  if (!Array.isArray(value.ids) || value.ids.some(id => !directory.has(id)))
    throw new Error('Select teams from the team list.');
  if (value.live === false && value.upcoming === false && value.ids.length)
    throw new Error('Choose live games, upcoming games, or both.');
  return { ids: [...new Set(value.ids)], live: value.live !== false, upcoming: value.upcoming !== false,
    first: value.first !== false, hideEmpty: value.hideEmpty !== false, includeHidden: value.includeHidden !== false };
}

export function favouritesFor(env) {
  try { return preferences(env.SPORTHUB_FAVOURITES); }
  catch { return { ids: [] }; }
}

export function favouriteGames(prefs, rows, live, upcoming) {
  if (!prefs.ids.length) return [];
  const chosen = new Set(prefs.ids);
  const selected = rows.filter(row => row.sport);
  const matches = event => {
    if (!prefs.includeHidden && selected.length && !selected.some(row => matchesCatalog(event,row))) return false;
    const pair = matchTeams(event.teamA, event.teamB, event.sport, event.competition);
    const sport = pair?.sport || event.sport;
    return [pair?.teamA, pair?.teamB, ...teamLabels(event), ...(event.originalTeams || [])].some(team =>
      team && chosen.has(labels.get(key(sport, team))));
  };
  const result = [];
  const append = event => {
    if (!matches(event) || result.some(previous => sameFixture(event, previous) &&
        (!event.start || !previous.start || Math.abs(event.start - previous.start) < 1200000))) return;
    result.push(event);
  };
  if (prefs.live) live.forEach(append);
  if (prefs.upcoming) [...upcoming].sort((a,b)=>a.start-b.start).forEach(append);
  return result;
}
