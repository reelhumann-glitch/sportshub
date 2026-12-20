import { normalize, teams, matchTeams } from './team-index.js';
import { matchesCatalog, sameFixture } from './event-matching.js';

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
    first: value.first !== false, hideEmpty: value.hideEmpty !== false, includeHidden: value.includeHidden === true };
}

export function favouritesFor(env) {
  try { return preferences(env.SPORTHUB_FAVOURITES); }
  catch { return { ids: [] }; }
}

export function favouriteGames(prefs, rows, live, upcoming) {
  if (!prefs.ids.length) return [];
  const chosen = new Set(prefs.ids.map(id => directory.get(id)).filter(Boolean)
    .map(team => team.sport + ':' + normalize(team.name)));
  const selected = rows.filter(row => row.sport);
  const matches = event => {
    if (!prefs.includeHidden && selected.length && !selected.some(row => matchesCatalog(event,row))) return false;
    const pair = matchTeams(event.teamA, event.teamB, event.sport, event.competition);
    const sport = pair?.sport || event.sport;
    return [pair?.teamA || event.teamA, pair?.teamB || event.teamB].some(team =>
      team && chosen.has(sport + ':' + normalize(team)));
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
