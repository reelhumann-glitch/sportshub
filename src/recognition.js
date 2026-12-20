import { normalize, matchTeams, teamKeys } from './team-index.js';

const sports = [
  ['other','Table Tennis', /table tennis|tischtennis|tenis de mesa|tennis de table|bordtennis|tennistavolo|masa tenisi|tenis stolowy|ping pong/],
  ['other','Floorball', /floorball|salibandy|innebandy|unihockey|unihokej/],
  ['other','Field Hockey', /field hockey|hockey sur gazon|feldhockey|hockey hierba/],
  ['other','Handball', /handboll[s]?|handbold|handball[s]?|balonmano|pallamano|andebol|hentbol|kasipallo[n]?|pilka reczna|ehf/],
  ['other','Badminton', /badminton|bwf/],
  ['other','Water Polo', /water polo|wasserball|pallanuoto|waterpolo/],
  ['other','Swimming & Diving', /swimming|diving championships|natation|schwimmen|natacion|nuoto|simning/],
  ['other','Athletics', /track and field|diamond league|leichtathletik|atletismo|athletisme|atletica leggera/],
  ['other','Billiards & Pool', /billiards|carom|nine ball|mosconi cup|billard|biljart/],
  ['other','Esports', /esports|e sports|counter strike|valorant|league of legends|dota 2/],
  ['other','Horse Racing', /horse racing|thoroughbred racing|pferderennen|courses hippiques|carreras de caballos/],
  ['mma','Wrestling', /wwe|aew|wrestling|lutte libre|lucha libre|ringen|tna impact/],
  ['mma','Martial Arts', /judo|karate|taekwondo|jiu jitsu|muay thai|kickboxing|one championship|bellator|rizin|cage warriors/],
  ['winter','Curling', /curling/],
  ['winter','Ski Jumping', /ski jumping|skispringen|saut a ski|skoki narciarskie|skihopping/],
  ['hockey','', /ice hockey|eishockey|hockey sur glace|hockey su ghiaccio|ishockey|jaakiekko|ijshockey|buz hokeyi|hokej na lodzie|eishockey liga|shl|ohl|whl|qmjhl|pwhl|nhl|ahl|khl/],
  ['football','', /american football|football americain|futbol americano|amerikan futbolu|nfl|cfb|ncaaf|cfl|ufl/],
  ['basketball','', /basketball|basket ball|baloncesto|pallacanestro|basquetebol|koszykowka|basketbol|euroleague|fiba|nba|wnba|ncaab/],
  ['baseball','', /baseball|beisbol|mlb|milb|npb|kbo/],
  ['volleyball','', /volleyball|volley ball|pallavolo|voleibol|siatkowka|lentopallo|voleybol|volleybal|volleyboll/],
  ['boxing','', /boxen|boxeo|boxe|boxing|pugilato|bkfc|matchroom boxing/],
  ['cycling','', /cycling|radsport|ciclismo|cyclisme|wielrennen|kolarstwo|pyoraily/],
  ['lacrosse','', /lacrosse|pll|nll/],
  ['rugby','', /rugby|urc|six nations|super rugby|nrl/],
  ['cricket','', /cricket|kriket|icc|t20i?|odi|bbl cricket|wpl cricket|ipl|bcci/],
  ['soccer','', /soccer|fussball|futbol|futebol|calcio|voetbal|fotboll|fotball|fodbold|jalkapallo|pilka nozna|uefa|mls|eredivisie|liga mx|copa libertadores|copa sudamericana|super lig/],
  ['tennis','', /tennis|tenis|atp|wta/],
  ['motorsport','', /formel 1|formule 1|formula 1|motogp|indycar|nascar/]
].map(([sport, label, pattern]) => [sport, label, new RegExp('\\b(?:' + pattern.source + ')\\b')]);

export function languageHint(text) {
  const normalized = normalize(text);
  const hit = sports.find(([, , pattern]) => pattern.test(normalized));
  if (hit) return { sport: hit[0], label: hit[1] || undefined };
}

const leagues = /\b(nfl|nba|wnba|nhl|pwhl|mlb|ahl|khl|milb|kbo|npb|cfl|ufl|nll|pll|atp|wta|ufc|pfl|ipl|nrl|shl|ncaa football|ncaa basketball)\b/i;
export function metadataHint(item, provider, category) {
  const fields = [category, item.sport, item.sportName, item.sportType, item.category, item.eventCat,
    item.leagueName, item.competitionName, item.tournamentName, item.league?.name, item.competition?.name,
    item.tournament?.name, item.metadata?.sport, item.metadata?.league, item.eventInfo?.sport,
    item.eventInfo?.league, item.league, item.competition, item.tournament, ...(Array.isArray(item.genres) ? item.genres : [])];
  for (const address of [item.poster, item.background, item.team1?.logo, item.team2?.logo]) {
    if (typeof address !== 'string' || !address.startsWith('http')) continue;
    try {
      const url = new URL(address);
      for (const [key, value] of url.searchParams) {
        if (/^(?:sport|sportName|cat|category|league|competition|tournament|eventCat)$/i.test(key))
          fields.push(value.slice(0,100));
      }
      fields.push(...url.pathname.split('/').filter(part => /^[a-z]{2,20}$/i.test(part)));
    } catch { /* Ignore malformed artwork. */ }
  }
  const strong = normalize(fields.filter(f => typeof f === 'string').join(' '));
  const weak = normalize([item.releaseInfo, item.channelName, item.broadcaster, item.network,
    item.name, item.title, item.description?.slice?.(0,600),
    String(item.id || '').slice(0,100).replace(/[A-Za-z0-9]{12,}/g, ' ')].join(' '));
  const direct = languageHint(strong);
  const hit = direct || languageHint(weak);
  const league = (strong.match(leagues) || weak.match(leagues))?.[1]?.toUpperCase();
  if (hit || league) return { ...hit, league, reason: direct || league ? 'metadata' : 'language' };
}

// A key is deliberately unordered. Team, league and sport conflicts must not
// turn an ambiguous nickname or a repeated national matchup into a confident match.
function keys(event) {
  if (!event.teamA || !event.teamB) return [];
  const a = teamKeys(event.teamA, event.sport, event.competition);
  const b = teamKeys(event.teamB, event.sport, event.competition);
  const pairs = [];
  for (const x of a) for (const y of b) if (x && y && x !== y) pairs.push(x < y ? x+'|'+y : y+'|'+x);
  return pairs;
}
function index(items) {
  const map = new Map();
  for (const item of items) {
    if (item.sport === 'other' && !item.sportLabel) continue;
    for (const key of keys(item)) {
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
  }
  return map;
}
function corroborate(event, map, schedule) {
  const matches = new Set();
  for (const key of keys(event)) for (const candidate of map.get(key) || []) {
    if (!schedule && candidate.provider === event.provider) continue;
    if (event.sport !== 'other' && candidate.sport !== event.sport) continue;
    if (event.sportLabel && candidate.sportLabel !== event.sportLabel) continue;
    if (event.competition && candidate.competition && normalize(candidate.competition) !== normalize(event.competition)) continue;
    matches.add(candidate);
  }
  if (!matches.size) return;
  const values = [...matches];
  if (new Set(values.map(m => [m.sport, m.sportLabel, normalize(m.competition)].join('|'))).size !== 1) return;
  if (schedule && values.some(m => Math.abs(m.start - values[0].start) > 1200000)) return;
  return values[0];
}

export function recognizeListings(cards, fixtures, now) {
  const bySchedule = index(fixtures.filter(f => f.start >= now - 12*3600000 && f.start <= now + 12*3600000 &&
    !/stale|cancel|postpon/i.test(f.status)));
  const first = cards.map(event => {
    if (event.onlyScoreboard || !event.teamB) return event;
    const found = corroborate(event, bySchedule, true);
    if (found) {
      const reverse = teamKeys(event.teamA, found.sport, found.competition).has(normalize(found.teamB));
      return { ...event, sport: found.sport, sportLabel: found.sportLabel || event.sportLabel,
        competition: found.competition || event.competition, teamA: reverse ? found.teamB : found.teamA,
        teamB: reverse ? found.teamA : found.teamB, evidence: 'scoreboard', confidence: 'high' };
    }
    const match = !event.sportLabel && matchTeams(event.teamA, event.teamB, event.sport, event.competition);
    if (!match || (event.competition && match.league && normalize(event.competition) !== normalize(match.league))) return event;
    return { ...event, sport: match.sport, competition: event.competition || match.league,
      sportLabel: match.sport === 'other' ? match.league : undefined,
      teamA: match.teamA, teamB: match.teamB, name: match.teamA+' vs '+match.teamB,
      evidence: 'teamPair', confidence: match.contextual ? 'medium' : 'high' };
  });
  const byProvider = index(first);
  return first.map(event => {
    if (event.onlyScoreboard || event.sportLabel || event.evidence === 'scoreboard' || !event.teamB) return event;
    const peer = corroborate(event, byProvider, false);
    if (!peer) return event;
    const reverse = teamKeys(event.teamA, peer.sport, peer.competition).has(normalize(peer.teamB));
    return { ...event, sport: peer.sport, sportLabel: peer.sportLabel,
      competition: event.competition || peer.competition, eligible: event.eligible || peer.eligible,
      teamA: reverse ? peer.teamB : peer.teamA, teamB: reverse ? peer.teamA : peer.teamB,
      evidence: 'crossProvider', confidence: 'high' };
  });
}
