import { loadFixtures, postedScheduleFixtures, detailsBackground, eventPoster, matchupPoster, promotionArtwork, publicBadge, scoreboardPoster } from './fixtures.js';
import { rankStreams } from './stream-quality.js';
import { classifyLanguage, streamLanguageAllowed } from './stream-language.js';
import { catalogs, enabledCatalogs, lowerSoccerLeagues, optionalSports, sports, uefaSoccerLeagues } from '../docs/catalogs.js';

const SPORTS = sports.map(([id, name]) => [id, name]);
const OPTIONAL_SPORT_IDS = new Set(optionalSports.map(([id]) => id));
const OPTIONAL_SPORT_LABELS = [
  ['lacrosse', /\b(?:lacrosse|nll|pll)\b/],
  ['snooker', /\b(?:snooker|wst)\b/],
  ['darts', /\b(?:darts|pdc world (?:championship|cup)|world matchplay)\b/],
  ['cricket', /\b(?:cricket|ipl|t20i?|odi|the ashes|ranji trophy|the hundred)\b/],
  ['bowling', /\b(?:bowling(?! green\b)|pba tour|pwba)\b/],
  ['volleyball', /\b(?:volley ball|volleyball|volleys|vnl|cev champions league)\b/],
  ['golf', /\b(?:golf|pga|lpga|ryder cup|dp world tour)\b/],
  ['cycling', /\b(?:cycling|tour de france|giro d italia|vuelta a espana|uci world ?tour)\b/],
  ['boxing', /\b(?:boxing(?! day\b)|bare knuckle|bkfc|matchroom boxing)\b/]
];
function optionalSportFrom(label) {
  const normalized = norm(label);
  return OPTIONAL_SPORT_LABELS.find(([, pattern]) => pattern.test(normalized))?.[0];
}
const SPORT_ICONS = Object.fromEntries(sports.map(([id, , icon]) => [id, icon]));
const PROVIDER_LABELS = {
  NUVIO: 'Nuvio', CNC: 'CNCVerse', PP: 'PenguPlay',
  STREMVERSE: 'StremVerse', NEBULA: 'Nebula Sports'
};
const PROVIDERS = [
  { key: 'NUVIO', env: 'NUVIO_MANIFEST_URL', catalog: 'nuvio_sports_live', type: 'tv' },
  { key: 'CNC', env: 'CNC_MANIFEST_URL', catalog: 'cnc_SportzXLiveEvents_tv', type: 'tv' }
];
const CNC_SD_CATALOG = /(?:^|\.)cnc_LIVEEVENTSSD_tv$/i;
const PENGUPLAY_SPORTS = {
  football: 'soccer', american_football: 'football', basketball: 'basketball',
  hockey: 'hockey', baseball: 'baseball', mma: 'mma', tennis: 'tennis',
  motorsport: 'motorsport', rugby: 'rugby', other: 'other',
  snooker: 'snooker', darts: 'darts', cricket: 'cricket', bowling: 'bowling',
  volleyball: 'volleyball', lacrosse: 'lacrosse', golf: 'golf', cycling: 'cycling', boxing: 'boxing'
};
function penguPlaySport(id) {
  const slug = /(?:^|\.)pp-live-([a-z_]+)$/.exec(id)?.[1];
  return slug && Object.hasOwn(PENGUPLAY_SPORTS, slug) ? PENGUPLAY_SPORTS[slug] : undefined;
}
function nuvioCatalogSport(id) {
  const slug = /(?:^|\.)nuvio_sports_([a-z]+)$/.exec(id)?.[1];
  return slug === 'mma' || OPTIONAL_SPORT_IDS.has(slug) ? slug : undefined;
}
const AIO_PROVIDERS = [
  ...PROVIDERS,
  { key: 'PP', catalog: 'pp-live-now', type: 'tv' },
  { key: 'STREMVERSE', catalog: 'stremverse_live_events', type: 'tv' },
  { key: 'NEBULA', catalog: 'streamed-events-live-now', type: 'sports' }
];
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'Content-Type' };
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/\b(fc|cf|sc|ac|bc|wfc|afc|club)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const cleanName = s => String(s ?? '').replace(/^\s*(?:🔴|🟢|🔜|✅|🏆)+\s*/, '').replace(/^LIVE\s*:\s*/i, '').trim();
const query = url => { if (!url) return new URLSearchParams(); try { return new URL(url).searchParams; } catch { return new URLSearchParams(); } };
const arr = v => Array.isArray(v) ? v : [];
const decodeCnc = id => {
  if (!String(id).startsWith('cnc:')) return null;
  try { const raw = id.slice(4).replace(/-/g, '+').replace(/_/g, '/'); const padded = raw + '='.repeat((4 - raw.length % 4) % 4); return JSON.parse(atob(padded)); } catch { return null; }
};
// Preserve the sport label even when several sports share a catalog.
const detailSports = [
  ['Floorball', /\b(?:floorball|innebandy|unihockey)\b/i],
  ['Pro Wrestling', /\b(?:pro wrestling|professional wrestling|wwe|aew|eve (?:\d+|riot)|tna (?:thursday night )?impact|tna wrestling|cmll)\b/i],
  ['Handball', /\b(?:handball|handbold|ehf)\b/i],
  ['Table Tennis', /\b(?:table tennis|ping pong|wtt contenders?)\b/i],
  ['Badminton', /\b(?:badminton|bwf)\b/i],
  ['Squash', /\b(?:squash|psa world tour)\b/i],
  ['Futsal', /\bfutsal\b/i],
  ['Water Polo', /\bwater polo\b/i],
  ['Swimming', /\b(?:swimming|world aquatics swimming)\b/i],
  ['Diving', /\b(?:springboard diving|platform diving|diving championships)\b/i],
  ['Athletics', /\b(?:athletics|track and field|diamond league)\b/i],
  ['Gymnastics', /\bgymnastics\b/i],
  ['Softball', /\bsoftball\b/i],
  ['Field Hockey', /\b(?:field hockey|fih pro league)\b/i],
  ['Bandy', /\bbandy\b/i],
  ['Billiards', /\b(?:billiards|nine ball|9 ball|mosconi cup)\b/i],
  ['Padel', /\bpadel\b/i], ['Pickleball', /\bpickleball\b/i],
  ['Surfing', /\bsurfing\b/i], ['Sailing', /\b(?:sailing|sailgp)\b/i],
  ['Rowing', /\browing\b/i], ['Triathlon', /\btriathlon\b/i],
  ['Esports', /\b(?:esports?|counter strike|league of legends|dota 2|valorant)\b/i]
];
function eventSportLabel(label) {
  return detailSports.find(([, pattern]) => pattern.test(label))?.[0];
}

const teamAliases = new Map([
  ['norge', 'norway'], ['norwegen', 'norway'], ['norwegia', 'norway'],
  ['danmark', 'denmark'], ['czarnogora', 'montenegro'], ['mailand', 'milan'],
  ['lillestrm sk', 'lillestrom sk'], ['nordsjlland', 'nordsjaelland']
]);
function classifiedTeam(name) {
  const key = norm(name);
  return teamAliases.get(key) || key;
}

function sportFrom(item, provider, cnc) {
  const artwork = item.poster || item.background;
  const posterCat = artwork ? query(artwork).get('cat') || '' : '';
  const category = [posterCat, item.category, item.eventCat, cnc?.eventInfo?.eventCat, ...arr(item.genres)].join(' ').toLowerCase();
  const namedCompetition = [item.league, item.competition, item.tournament, cnc?.eventInfo?.league,
    cnc?.eventInfo?.competition, cnc?.eventInfo?.eventName, item.name, item.title].join(' ');
  const specialized = optionalSportFrom(category) || optionalSportFrom(namedCompetition);
  if (specialized) return specialized;
  const details = [namedCompetition, item.description].join(' ').toLowerCase();
  const all = `${category} ${details}`;
  const sportLabel = eventSportLabel(all);
  if (sportLabel === 'Pro Wrestling') return 'mma';
  if (sportLabel) return 'other';
  const rugbyLabel = [category, item.league, item.competition, item.tournament, item.name, item.title,
    cnc?.eventInfo?.league, cnc?.eventInfo?.competition].join(' ').toLowerCase();
  if (!/\bhandball\b/.test(category) && /\brugby\b|\bsix nations\b/.test(rugbyLabel)) return 'rugby';
  // Specific American football clues override ambiguous provider category 'football'.
  if (/american[ -]football|national football league|\bnfl\b|\bncaa\s*(?:football|fb|cfb)\b|college football|\bcfl\b|\b(xfl|ufl|usfl)\b/.test(all)) return 'football';
  if (/\bwnba\b|\bnba\b|basketball|\bncaab\b|college hoops|march madness|euroleague|\bfiba\b/.test(all)) return 'basketball';
  if (/\bpwhl\b|\bnhl\b|ice hockey|hockey|\bkhl\b|\bahl\b/.test(all)) return 'hockey';
  if (/\b(?:extreme sports?|action sports?|skateboard(?:ing)?|bmx|x games|freestyle motocross|fmx|mountain bik(?:e|ing))\b/.test(all)) return 'extreme';
  if (/\b(?:winter\s?sports?|ski(?:ing| jumping)?|snowboard(?:ing| cross)?|biathlon|bobsleigh|bobsled|curling|luge|figure skating|speed skating|nordic combined|giant slalom)\b/.test(all)) return 'winter';
  if (/\bmlb\b|baseball|world baseball classic|\bnpb\b|\bkbo\b/.test(all)) return 'baseball';
  if (/\bufc\b|\bmma\b|kickboxing|wrestling|\bwwe\b|\baew\b|fight night|budo[ -]+sento(?:[ -]+championship)?|\bone championship\b|\bpfl\b/.test(all)) return 'mma';
  if (/tennis|\batp\b|\bwta\b|wimbledon/.test(all)) return 'tennis';
  if (/motorsport|formula ?1|\bf1\b|moto\s?gp|nascar/.test(all)) return 'motorsport';
  if (/\b(?:cricket|ipl|t20|test match)\b/.test(all)) return 'cricket';
  if (ARABIAN_SOCCER.test(soccerCompetition(item.competition || item.league || item.category)) || /soccer|football|premier league|champions league|bundesliga|la liga|serie a|ligue 1/.test(all)) return 'soccer';
  return optionalSportFrom(item.description) || 'other';
}
const MAJOR_BASKETBALL = /\bnba\b|\bwnba\b|national basketball association|\bncaa\b|\bncaab\b|college basketball|march madness|\bacc\b|\bbig (?:ten|12|east)\b|\bsec\b|\bpac[- ]?12\b/;
const MAJOR_FOOTBALL = /\bnfl\b|national football league|\bncaa\b|college football|\bcfb\b|\bfbs\b|college football playoff|\bcfp\b|\bbig (?:ten|12)\b|\bsec\b|\bacc\b|\bpac[- ]?12\b/;
const EXCLUDED_BASKETBALL = /euroleague|eurocup|\bfiba\b|\bacb\b|liga endesa|\bnbl\b|\bcba\b|\bbl\b|\blnb\b|\bleg[a]? basket\b|\bgleague\b|g league|development league|high school|\bu\s?1[6789]\b|under[- ]?1[6789]/;
const EXCLUDED_FOOTBALL = /\bcfl\b|canadian football|\b(xfl|ufl|usfl)\b|european league of football|\belf\b|arena football|indoor football|high school|\bfcs\b|division ii|division iii/;
const TOP_SOCCER = /^(?:(?:english |england )?premier league|epl|(?:spanish |spain )?la ?liga|(?:italian |italy )?serie a|(?:german |germany )?bundesliga|(?:french |france )?ligue 1|(?:english )?fa cup|copa del rey|dfb pokal|coppa italia|coupe de france|(?:uefa )?(?:champions league|europa league|european championship|euro(?: 20\d{2})?)|(?:fifa )?(?:world cup|club world cup)(?: 20\d{2})?|(?:conmebol )?(?:copa america|copa libertadores))$/;
const soccerCompetition = competition => String(competition || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ARABIAN_SOCCER = /^(?:saudi (?:arabian )?(?:pro(?:fessional)? league|premier league|first division(?: league)?|division 1)|roshn (?:saudi )?league|yelo league|(?:qatar(?:i)? )?(?:qatar stars league|stars league|doha bank stars league|qsl)|uae (?:pro league|arabian gulf league|adnoc pro league|first division league)|adnoc pro league|arabian gulf league|kuwait(?:i)? (?:premier league|pro league)|omani? (?:professional league|professional league football|league)|bahrain(?:i)? (?:premier league|first division league)|yemen(?:i)? (?:league|first division(?: league)?))$/;
const isArabianSoccer = event => event.sport === 'soccer' && ARABIAN_SOCCER.test(soccerCompetition(event.competition));
const lowerSoccerLeague = competition => lowerSoccerLeagues.find(([, , pattern]) => pattern.test(competition));
const isLowerSoccer = event => event.sport === 'soccer' && !!lowerSoccerLeague(soccerCompetition(event.competition));
const isUefaSoccer = competition => uefaSoccerLeagues.some(([, , pattern]) => pattern.test(competition));
function eligibleEvent(sport, item, cnc, competition) {
  const info = cnc?.eventInfo || {};
  const label = [competition,item.category,item.league,item.tournament,item.competition,item.eventCat,info.eventCat,info.eventName,item.name,item.title,item.description].join(' ').toLowerCase();
  if (sport === 'soccer') {
    const league = soccerCompetition(competition);
    return TOP_SOCCER.test(league) || lowerSoccerLeague(league) || isUefaSoccer(league) || ARABIAN_SOCCER.test(league);
  }
  if (sport === 'basketball') return !EXCLUDED_BASKETBALL.test(label) && MAJOR_BASKETBALL.test(label);
  if (sport === 'football') return !EXCLUDED_FOOTBALL.test(label) && MAJOR_FOOTBALL.test(label);
  if (sport === 'tennis') return /grand slam|australian open|roland garros|french open|wimbledon|us open|\batp\b|\bwta\b|masters|davis cup|billie jean king cup|olympic/.test(label);
  if (sport === 'motorsport') return /formula ?1|\bf1\b|moto\s?gp|nascar|grand prix/.test(label) && !/formula ?2|formula ?3|\bf2\b|\bf3\b/.test(label);
  if (sport === 'other') return Boolean(eventSportLabel(label)) || !optionalSportFrom(label) && !/test match|soccer|football/.test(label);
  return true;
}
function isPromo(item) {
  if (/\b(?:highlights?|full (?:match|game) replay)\b/i.test(`${item?.name || ''} ${item?.title || ''}`)) return true;
  const s = `${item?.name || ''} ${item?.title || ''} ${item?.description || ''} ${item?.externalUrl || ''}`.toLowerCase();
  const nonSportProgramming = /\b(game show|quiz show|reality show|talk show|soap opera|news bulletin|weather forecast)\b|kaun banega crorepati/i;
  return !!item?.externalUrl || nonSportProgramming.test(s) || /donat|support us|upgrade|subscribe now|premium access|subscription expired|how to watch|instructions|health check|google\.com/.test(s);
}
function competitionFrom(item, cnc) {
  const info = cnc?.eventInfo || {};
  const direct = [info.competition, info.competitionName, info.tournament, info.league, item.competition, item.tournament, item.league]
    .find(v => typeof v === 'string' && v.trim());
  if (direct) return direct.trim();
  const description = String(item.description || '');
  const match = description.match(/(?:^|\n)\s*(?:league|competition|tournament)\s*:\s*([^\n]+)/i);
  return match?.[1]?.trim() || '';
}
function displayEventName(title, teamA, teamB) {
  if (teamA && teamB) return `${cleanName(teamA)} vs ${cleanName(teamB)}`;
  return cleanName(title) || 'Live sports event';
}
function cleanEventDescription(sport, competition, teamA, teamB, sportLabel) {
  const sportName = sportLabel || SPORTS.find(x => x[0] === sport)?.[1] || 'Other Sports';
  const lines = ['🔴 LIVE NOW', `Sport: ${sportName}`];
  if (competition) lines.push(`Competition: ${competition}`);
  if (teamA && teamB) lines.push(`Match: ${teamA} vs ${teamB}`);
  return lines.join('\n');
}
function isLeagueChannel(title, teamB) {
  return !teamB && /^(?:nfl football|national football league|mlb network(?: presents(?: .*)?)?)(?: (?:hd|fhd|uhd|4k))?$/.test(norm(title));
}
function eventFrom(item, provider, filter = true, sportHint) {
  if (!item || isPromo(item)) return null;
  const id = String(item.id || '');
  let cnc = null;
  let live = false;
  let channel = false;
  if (provider === 'NUVIO') {
    channel = id.includes('_ch_') || arr(item.genres).some(x => String(x).toUpperCase() === 'NETWORKS');
    const poster = query(item.poster || '');
    const status = `${item.releaseInfo || ''} ${item.name || ''} ${item.description || ''}`.toLowerCase();
    live = /live/.test(status) && !/subscription expired|not live/.test(status) || poster.get('st') === 'live';
  } else if (provider === 'CNC') {
    cnc = decodeCnc(id);
    const p = query(item.poster || cnc?.poster || '');
    live = p.get('isLive') === 'true' && p.get('isEnded') !== 'true';
    channel = !id.startsWith('cnc:');
  } else if (provider === 'PP') {
    live = id.startsWith('pp-live:') && /^\s*(?:🔴\s*)?live\s*:/i.test(item.name);
    channel = Boolean(sportHint) && /^(?:[A-Z0-9+.-]+ )+(?:network|channel)(?:\s+(?:HD|FHD|UHD|4K))?$/i.test(cleanName(item.name));
  } else if (provider === 'STREMVERSE') {
    live = id.startsWith('stremevent_');
  } else if (provider === 'NEBULA') {
    live = id.startsWith('streamed:') && (item.isLive === true || /\blive\b/i.test(item.releaseInfo || ''));
  }
  if (!live || channel) return null;
  const title = cleanName(item.name || item.title || cnc?.title || cnc?.eventInfo?.eventName);
  const info = cnc?.eventInfo || {};
  const poster = provider === 'CNC' ? query(item.poster || cnc?.poster) : null;
  const teams = provider === 'CNC' ? [info.teamA || poster.get('teamA'), info.teamB || poster.get('teamB')] : arr(item.cast).filter(Boolean).slice(0, 2);
  const parsed = title.split(/\s+(?:vs\.?|v\.?|@)\s+/i).map(x => x.trim());
  const teamA = teams[0] || item.team1?.name || parsed[0] || '';
  const teamB = teams[1] || item.team2?.name || parsed[1] || '';
  if (!teamA && !teamB) return null;
  if (isLeagueChannel(title, teamB)) return null;
  const competition = competitionFrom(item, cnc) || (provider === 'NEBULA'
    ? String(item.description || '').match(/^([^\r\n]+?)\s*·\s*Live now\b/i)?.[1]?.trim() || ''
    : '');
  const detectedSport = ARABIAN_SOCCER.test(soccerCompetition(competition)) ? 'soccer' : sportFrom(item, provider, cnc);
  const sportLabel = eventSportLabel([title, competition, item.category, item.eventCat, info.eventCat, ...arr(item.genres), item.description].join(' '));
  const sport = detectedSport === 'other' && !sportLabel && sportHint ? sportHint : detectedSport;
  if (filter && !(sport === 'other' && sportLabel) && !eligibleEvent(sport, item, cnc, competition)) return null;
  const eventKey = [sport, norm(teamA), norm(teamB)].sort().join('|');
  return {
    id, provider, type: 'tv', name: ['mma', 'motorsport', 'boxing'].includes(sport) ? title || displayEventName('', teamA, teamB) : displayEventName(title, teamA, teamB),
    poster: item.poster || item.background, background: item.background || item.poster,
    landscapePoster: item.landscapePoster || (item.posterShape === 'landscape' ? item.poster : undefined),
    description: cleanEventDescription(sport, competition, teamA, teamB, sportLabel),
    competition, releaseInfo: 'LIVE', sport, sportLabel, teamA, teamB, eventKey,
    badgeA: publicBadge(poster?.get('teamAImg') || item.team1?.logo),
    badgeB: publicBadge(poster?.get('teamBImg') || item.team2?.logo),
    sourceIds: [{ provider, id }], raw: item
  };
}
function teamWords(label) {
  const name = classifiedTeam(label);
  return { name, words: new Set(name ? name.split(' ') : []) };
}

function wordSimilarity(a, b) {
  if (!a.name || !b.name) return 0;
  if (a.name === b.name) return 1;
  const aIsSmaller = a.words.size <= b.words.size;
  const smaller = aIsSmaller ? a.words : b.words;
  const larger = aIsSmaller ? b.words : a.words;
  let overlap = 0;
  for (const word of smaller) if (larger.has(word)) overlap++;
  return overlap / smaller.size;
}

function similarity(a, b) {
  return wordSimilarity(teamWords(a), teamWords(b));
}

function fixtureComparator() {
  const labels = new Map();
  const wordsFor = label => {
    let words = labels.get(label);
    if (!words) {
      words = teamWords(label);
      labels.set(label, words);
    }
    return words;
  };
  const compare = (a, b) => wordSimilarity(wordsFor(a), wordsFor(b));
  return (a, b) => sameFixture(a, b, compare);
}

function matchesUfcReplacement(fixture, listing) {
  // UFC confirmed Kopylov replaced Magomedov on the December 5 Riyadh card.
  const eventDay = Date.UTC(2026, 11, 5);
  return fixture.start >= eventDay && fixture.start < eventDay + 86_400_000
    && /^(?:ufc fight night )?(?:israel )?adesanya vs (?:roman )?kopylov$/.test(norm(fixture.name))
    && /^(?:ufc fight night )?(?:israel )?adesanya vs (?:shara )?magomedov(?: main card)?$/.test(norm(listing.name));
}
function ufcCardNumber(event) {
  const name = norm(event.name || event.title || event.teamA);
  return /^(ufc(?: fight night)? \d{2,3})\b/.exec(name)?.[1];
}

function sameFixture(a, b, compare = similarity) {
  if (a.sport !== b.sport || (a.sportLabel && b.sportLabel && a.sportLabel !== b.sportLabel)) return false;
  if ((['winter', 'extreme'].includes(a.sport) || OPTIONAL_SPORT_IDS.has(a.sport)) && (!a.teamB || !b.teamB)) {
    const name = norm(a.name || a.title || a.teamA);
    return Boolean(name) && name === norm(b.name || b.title || b.teamA);
  }
  if (a.sport === 'motorsport' && (!a.teamB || !b.teamB)) {
    const race = event => {
      const name = event.name || event.title || event.teamA || '';
      const session = /\bsprint\b/i.test(name) ? 'sprint'
        : /\bqual(?:ifying)?\b|\bq[12]\b/i.test(name) ? 'qualifying' : 'race';
      const round = name.match(/\b(?:qualifying\s+|q)([12])\b/i)?.[1];
      const series = /\bmoto\s?gp\b/i.test(name + ' ' + event.competition) ? 'moto'
        : /\b(?:f1|formula 1)\b/i.test(name + ' ' + event.competition) ? 'f1' : '';
      const venue = norm(name).replace(/\b(?:formula 1|f1|moto\s?gp|grand prix|gp|the|sprint|race|qualifying(?: [12])?|qual|q[12])\b/g, ' ').trim();
      return { session, venue, series, round };
    };
    const first = race(a), second = race(b);
    return first.session === second.session && first.round === second.round
      && (!first.series || !second.series || first.series === second.series)
      && similarity(first.venue, second.venue) === 1;
  }
  if (a.sport === 'mma') {
    if (matchesUfcReplacement(a, b) || matchesUfcReplacement(b, a)) return true;
    const firstCard = ufcCardNumber(a), secondCard = ufcCardNumber(b);
    if (firstCard && secondCard) {
      if (firstCard !== secondCard) return false;
      const prelims = event => /\bprelim(?:s|inary|inaries)?\b/.test(norm(event.name || event.title || event.teamA));
      if (prelims(a) !== prelims(b)) return false;
      // A scheduled card represents the broadcast as a whole, even if its headliner changes.
      if ((!a.teamB && Number.isFinite(a.start)) || (!b.teamB && Number.isFinite(b.start))) {
        if (!prelims(a)) return true;
      }
    }
  }
  if (a.sport === 'mma' && (!a.teamB || !b.teamB)) {
    const eventName = event => norm(event.name || event.title || event.teamA);
    const first = eventName(a), second = eventName(b);
    return Boolean(first && second) && (first === second
      || (/\bvs\b/.test(first) && /\bvs\b/.test(second) && similarity(first, second) === 1));
  }
  if (!a.teamA || !a.teamB || !b.teamA || !b.teamB) return false;
  // Each team can contribute at most one point to a match.
  const direct = compare(a.teamA, b.teamA);
  if (direct + 1 >= 1.7 && direct + compare(a.teamB, b.teamB) >= 1.7) return true;
  const reverse = compare(a.teamA, b.teamB);
  return reverse + 1 >= 1.7 && reverse + compare(a.teamB, b.teamA) >= 1.7;
}
function mergeBadges(event, source) {
  const direct = similarity(event.teamA, source.teamA) + similarity(event.teamB, source.teamB);
  const reverse = similarity(event.teamA, source.teamB) + similarity(event.teamB, source.teamA);
  const from = direct >= reverse ? ['A', 'B'] : ['B', 'A'];
  for (const [index, side] of ['A', 'B'].entries()) {
    const primary = `badge${side}`;
    const fallback = `fallbackBadge${side}`;
    const candidates = [event[primary], event[fallback], source[`badge${from[index]}`], source[`fallbackBadge${from[index]}`]];
    [event[primary], event[fallback]] = [...new Set(candidates.map(publicBadge).filter(Boolean))];
  }
}
function mergeEvents(events, matchesFixture = fixtureComparator()) {
  const out = [];
  for (const e of events) {
    const match = out.find(x => matchesFixture(x, e));
    if (!match) out.push({ ...e, sourceIds: [...e.sourceIds] });
    else {
      for (const src of e.sourceIds) if (!match.sourceIds.some(x => x.provider === src.provider && x.id === src.id
          && Boolean(x.viaAio) === Boolean(src.viaAio))) match.sourceIds.push(src);
      if (!match.poster && e.poster) match.poster = e.poster;
      if (!match.background && e.background) match.background = e.background;
      if (!match.landscapePoster && e.landscapePoster) match.landscapePoster = e.landscapePoster;
      mergeBadges(match, e);
      if (!match.competition && e.competition) match.competition = e.competition;
      if (!match.sportLabel && e.sportLabel) match.sportLabel = e.sportLabel;
      if (e.description && e.description.length > match.description.length) match.description = e.description;
    }
  }
  for (const event of out) event.description = cleanEventDescription(event.sport, event.competition, event.teamA, event.teamB, event.sportLabel);
  return out;
}
function b64url(text) { return btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
function unb64url(text) { const s = text.replace(/-/g, '+').replace(/_/g, '/'); return decodeURIComponent(escape(atob(s + '='.repeat((4 - s.length % 4) % 4)))); }
function makeId(event) { return `sh_${b64url(JSON.stringify({ v: 1, sources: event.sourceIds, name: event.name, poster: event.poster, background: event.background, landscapePoster: event.landscapePoster, description: event.description, competition: event.competition, category: event.category, sport: event.sport, sportLabel: event.sportLabel, teamA: event.teamA, teamB: event.teamB, badgeA: event.badgeA, badgeB: event.badgeB, fallbackBadgeA: event.fallbackBadgeA, fallbackBadgeB: event.fallbackBadgeB, start: event.start, timeLabel: event.timeLabel, upcoming: event.upcoming }))}`; }
function emptySport(sport) {
  const name = SPORTS.find(([id]) => id === sport)?.[1] || catalogs.find(catalog => catalog.id === sport)?.league;
  return name ? {
    sport, name: 'No games today', competition: name, releaseInfo: 'No games today',
    description: `No live or upcoming games are listed for ${name} today.`, sourceIds: []
  } : null;
}
function isEmptySport(event) {
  return event?.name === 'No games today' && Boolean(emptySport(event.sport)) && !event.teamA && !event.teamB;
}
function parseId(id) { if (!String(id).startsWith('sh_')) return null; try { return JSON.parse(unb64url(id.slice(3))); } catch { return null; } }
function json(data, status = 200, extra = {}) { return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } }); }
async function fetchJson(url, timeout = 9000, cf, fetchUpstream = fetch) {
  if (!url) throw new Error('Provider URL not configured');
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetchUpstream(url, { signal: controller.signal, headers: { accept: 'application/json' }, cf });
    if (!res.ok) {
      const error = new Error(`HTTP ${res.status}`);
      const retryAfter = res.status === 429 && res.headers.get('retry-after');
      if (retryAfter) {
        error.retryAfterMs = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
      }
      throw error;
    }
    return await res.json();
  }
  finally { clearTimeout(timer); }
}
function appendPath(base, path) { const u = new URL(base); const prefix = u.pathname.replace(/\/manifest\.json$/i, '').replace(/\/$/, ''); u.pathname = `${prefix}/${path.replace(/^\//, '')}`; u.search = ''; u.hash = ''; return u.toString(); }
async function providerCatalog(p, env, filter = true, aioCatalog) {
  const path = `catalog/${p.type}/${encodeURIComponent(aioCatalog || p.catalog)}.json`;
  const base = aioCatalog ? env.AIOSTREAMS_MANIFEST_URL : env[p.env];
  const cf = env.SPORTHUB_FAST_RESPONSES === 'true' ? {
    cacheEverything: true, cacheTtlByStatus: { '200-299': 25, '300-599': 0 }
  } : undefined;
  const data = await fetchJson(appendPath(base, path), env.SPORTHUB_CATALOG_TIMEOUT_MS, cf, env.FETCH_AIOSTREAMS);
  if (!Array.isArray(data?.metas)) throw new Error('Invalid catalog response');
  const sportHint = p.key === 'PP' ? penguPlaySport(aioCatalog || '')
    : p.key === 'NUVIO' ? nuvioCatalogSport(aioCatalog || '') : undefined;
  const events = data.metas.map(x => eventFrom(x, p.key, filter, sportHint)).filter(Boolean);
  const fallbackSources = p.key === 'CNC' && CNC_SD_CATALOG.test(aioCatalog || '')
    ? data.metas.flatMap(cncSdSource) : [];
  if (aioCatalog) for (const event of events) event.sourceIds[0].viaAio = true;
  return { events, fallbackSources, catalogEntries: data.metas.length };
}
function aioCatalogs(manifest, provider, sport) {
  return arr(manifest?.catalogs).filter(entry => entry.type === provider.type &&
    !/highlights?|replays?/i.test(`${entry.id} ${entry.name || ''}`) &&
    (entry.id === provider.catalog || String(entry.id).endsWith(`.${provider.catalog}`) ||
      (provider.key === 'PP' && penguPlaySport(entry.id) && (!sport || penguPlaySport(entry.id) === sport)) ||
      (provider.key === 'NUVIO' && nuvioCatalogSport(entry.id) && (!sport || nuvioCatalogSport(entry.id) === sport
        || (sport === 'boxing' && nuvioCatalogSport(entry.id) === 'mma'))) ||
      (provider.key === 'CNC' && (CNC_SD_CATALOG.test(entry.id) || /(?:^|\.)cnc_[a-z]+LiveEvents_tv$/i.test(entry.id)))));
}
async function aioManifest(env) {
  return fetchJson(env.AIOSTREAMS_MANIFEST_URL, 6000, {
    cacheEverything: true, cacheTtlByStatus: { '200-299': 90, '400-599': 0 }
  }, env.FETCH_AIOSTREAMS);
}
async function catalogForProvider(provider, env, manifest, filter = true, sport, takeFetch = () => true) {
  const catalogs = aioCatalogs(manifest, provider, sport).filter(() => takeFetch());
  if (catalogs.length) {
    const results = await Promise.allSettled(catalogs.map(catalog => providerCatalog(provider, env, filter, catalog.id)));
    const available = results.filter(result => result.status === 'fulfilled');
    if (available.length) return {
      transport: 'AIOStreams',
      events: available.flatMap(result => result.value.events),
      fallbackSources: available.flatMap(result => result.value.fallbackSources),
      catalogEntries: available.reduce((sum, result) => sum + result.value.catalogEntries, 0)
    };
    if (!env[provider.env]) throw results[0].reason;
  }
  return env[provider.env] && takeFetch() ? providerCatalog(provider, env, filter) : { events: [], catalogEntries: 0 };
}
async function discoverLiveEvents(env, checkAllAddOnCards, checkScoreboard) {
  const manifest = env.AIOSTREAMS_MANIFEST_URL ? await aioManifest(env).catch(() => null) : null;
  const choices = ['NUVIO', 'PP', 'CNC'].map(key => {
    const provider = AIO_PROVIDERS.find(candidate => candidate.key === key);
    const catalog = aioCatalogs(manifest, provider).find(entry =>
      entry.id === provider.catalog || entry.id.endsWith('.' + provider.catalog));
    return catalog || env[provider.env] ? { provider, catalog } : null;
  });
  const [nuvio, pengu, cnc] = choices;
  const selected = [nuvio, pengu || cnc].filter(Boolean);
  if (checkScoreboard) {
    selected.splice(0, selected.length, ...choices.filter(Boolean));
    for (const provider of AIO_PROVIDERS) {
      const extra = aioCatalogs(manifest, provider).filter(catalog =>
        /(?:^|\.)(?:pp-live-mma|nuvio_sports_mma|cnc_LIVEEVENTSSD_tv|stremverse_live_events|streamed-events-live-now)$/i.test(catalog.id));
      selected.push(...extra.map(catalog => ({ provider, catalog })));
    }
    if (nuvio?.catalog && env.NUVIO_MANIFEST_URL) selected.push({ provider: nuvio.provider });
    const additional = AIO_PROVIDERS.flatMap(provider => aioCatalogs(manifest, provider)
      .filter(catalog => OPTIONAL_SPORT_IDS.has(provider.key === 'PP' ? penguPlaySport(catalog.id)
        : provider.key === 'NUVIO' ? nuvioCatalogSport(catalog.id) : undefined)
        || (provider.key === 'CNC' && /(?:^|\.)cnc_PlayZTVLiveEvents_tv$/i.test(catalog.id)))
      .map(catalog => ({ provider, catalog })));
    selected.push(...additional.slice(0, 2));
  }
  const results = await Promise.allSettled(selected.slice(0, 11).map(async ({ provider, catalog }) => {
    const { events, fallbackSources } = await providerCatalog(provider, env, !checkScoreboard, catalog?.id);
    const cards = events.filter(event => event.sport !== 'other' || event.teamB)
      .filter(event => !/\b(?:network|channel)(?:\s+(?:HD|FHD|UHD|4K))?$/i.test(event.name))
      .map(({ raw, ...event }) => ({
        ...event, college: collegeGame({ ...event, raw }),
        eligible: !checkScoreboard || (event.sport === 'other' && Boolean(event.sportLabel)) || eligibleEvent(event.sport, raw, decodeCnc(event.id), event.competition)
      }));
    if (!checkScoreboard) return cards;
    return [...cards, ...fallbackSources.map(({ teamA, teamB, source }) => ({
      teamA, teamB, provider: source.provider, sport: 'other', sourceIds: [source], onlyScoreboard: true
    }))];
  }));
  const events = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  if (checkAllAddOnCards) return events;
  const otherEvents = mergeEvents(events.filter(event => event.sport === 'other'));
  // Keep catalog refreshes bounded even when an add-on lists hundreds of events.
  const candidates = otherEvents.sort((a, b) => b.sourceIds.length - a.sourceIds.length).slice(0, 8);
  const checked = await Promise.all(candidates.map(async event => {
    const streams = await fetchStreams(event.sourceIds.slice(0, 2), env, undefined, 2500);
    return streams.length ? event : null;
  }));
  return [...events.filter(event => event.sport !== 'other'), ...checked.filter(Boolean)];
}
function indexKnownFixtures(fixtures, matchesFixture) {
  const bySport = new Map();
  const byTeamWord = new Map();
  for (const fixture of fixtures) {
    const sport = fixture.sport;
    if (!bySport.has(sport)) bySport.set(sport, []);
    bySport.get(sport).push(fixture);
    if (!fixture.teamA || !fixture.teamB) continue;
    if (!byTeamWord.has(sport)) byTeamWord.set(sport, new Map());
    const words = byTeamWord.get(sport);
    for (const word of new Set([...teamWords(fixture.teamA).words, ...teamWords(fixture.teamB).words])) {
      if (!words.has(word)) words.set(word, []);
      words.get(word).push(fixture);
    }
  }
  return event => {
    // These sports can match a title or card number without matching both team names.
    if (['mma', 'motorsport', 'winter', 'extreme'].includes(event.sport) || OPTIONAL_SPORT_IDS.has(event.sport)) {
      return bySport.get(event.sport)?.some(fixture => matchesFixture(event, fixture)) ?? false;
    }
    if (!event.teamA || !event.teamB) return false;
    const words = byTeamWord.get(event.sport);
    if (!words) return false;
    // Both teams must share a word in either orientation. Search the smaller candidate list.
    const candidates = team => [...teamWords(team).words].flatMap(word => words.get(word) || []);
    const home = candidates(event.teamA);
    if (!home.length) return false;
    const away = candidates(event.teamB);
    return (home.length <= away.length ? home : away).some(fixture => matchesFixture(event, fixture));
  };
}

const easternBroadcastTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const isTnaImpact = event => /^(?:tna (?:thursday night )?impact|thursday night impact)(?: wrestling)?$/.test(norm(event.name));

function isChannelFeed(stream) {
  if (stream.isChannel === true || stream.channelName || stream.behaviorHints?.isChannel === true) return true;
  const details = [stream.name, stream.title, stream.description].join('\n');
  return /(?:^|\n)\s*📡\s*[^\n]+|(?:^|\n)\s*(?:tv channel|linear tv|channel feed|channel\s*:)\b|📺[^\n]+\bfeed\s*\d/i.test(details);
}

function broadcastWindow(event, now, posted, matchesFixture) {
  if (isTnaImpact(event)) {
    // AMC publishes Thursday 9–11 p.m. Eastern as its recurring Impact window.
    const parts = Object.fromEntries(easternBroadcastTime.formatToParts(now).map(({ type, value }) => [type, value]));
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    if (parts.weekday === 'Thu' && minutes >= 1260 && minutes < 1380) {
      const minuteStart = now - now % 60_000;
      return { start: minuteStart - (minutes - 1260) * 60_000, end: minuteStart + (1380 - minutes) * 60_000 };
    }
    return null;
  }
  return posted.find(fixture => fixture.start <= now && now < fixture.end
    && (norm(fixture.name) === norm(event.name) || matchesFixture(fixture, event)));
}

async function checkAddOnCards(events, known, env, previous, now, liveScoreboard, quick, cacheOptions) {
  const covered = [], supplement = [];
  const scoreboard = new Map();
  const matchesFixture = fixtureComparator();
  let matchesKnown;
  const collegeFootball = known.filter(fixture => fixture.sport === 'football' && fixture.competition === 'NCAA Football');
  for (const event of events) {
    if (liveScoreboard) {
      const fixture = findFixture(event, liveScoreboard, true, matchesFixture);
      if (fixture) {
        const card = scoreboard.get(fixture) || { ...fixture, sourceIds: [], scoreboard: true };
        for (const source of event.sourceIds) {
          if (!card.sourceIds.some(existing => existing.id === source.id && existing.provider === source.provider
              && Boolean(existing.viaAio) === Boolean(source.viaAio))) card.sourceIds.push(source);
        }
        scoreboard.set(fixture, card);
        continue;
      }
      if (event.onlyScoreboard || !event.eligible) continue;
    }
    const backedBySchedule = event.sport === 'other' ? findFixture(event, collegeFootball, false, matchesFixture)
      : (matchesKnown ??= indexKnownFixtures(known, matchesFixture))(event);
    (backedBySchedule ? covered : supplement).push(event);
  }
  const checks = new Map(previous?.checks || []);
  const sourceKey = source => JSON.stringify([source.provider, source.id, Boolean(source.viaAio)]);
  const gameKey = event => JSON.stringify(event.scoreboard ? ['fixture', event.id, event.start]
    : [event.sport, norm(event.name)]);
  const stillPlayable = record => record.playableAt > now - 4 * 60_000;
  // A live fixture can keep a verified source even when it temporarily drops out of a provider catalog.
  for (const fixture of liveScoreboard || []) {
    const card = { ...fixture, scoreboard: true };
    if (!scoreboard.has(fixture) && checks.has(gameKey(card))) scoreboard.set(fixture, card);
  }
  const candidates = [...scoreboard.values(), ...mergeEvents(supplement, matchesFixture)].map(event => {
    const key = gameKey(event);
    const prior = checks.get(key);
    const sources = new Map(prior?.sources?.filter(([, record]) => stillPlayable(record)) || []);
    const previousSources = new Map(prior?.sources);
    for (const source of event.sourceIds) {
      const id = sourceKey(source);
      sources.set(id, { ...previousSources.get(id), source });
    }
    const due = [...sources.values()].filter(record =>
      !record.attemptedAt || now - record.attemptedAt >= (stillPlayable(record) ? 45_000 : 20_000))
      .sort((a, b) => Number(stillPlayable(b)) - Number(stillPlayable(a))
        || (a.attemptedAt || 0) - (b.attemptedAt || 0));
    return { event, key, sources, due, attemptedAt: prior?.attemptedAt };
  });
  const pending = candidates.filter(candidate => candidate.due.length).sort((a, b) =>
    (a.attemptedAt ?? now - 90_000) - (b.attemptedAt ?? now - 90_000));
  // Reserve room for both fixture and add-on cards, then use spare capacity on the oldest checks.
  const batch = new Set([
    ...pending.filter(candidate => candidate.event.scoreboard).slice(0, 18),
    ...pending.filter(candidate => !candidate.event.scoreboard).slice(0, 6)
  ]);
  for (const candidate of pending) {
    if (batch.size >= 24) break;
    batch.add(candidate);
  }
  const preference = String(env.SPORTHUB_STREAM_LANGUAGES || '').trim().toLowerCase();
  async function checkSource(candidate, record) {
    record.attemptedAt = candidate.attemptedAt = now;
    try {
      const streams = await sourceStreams(record.source, env, 3000);
      const playable = streams.filter(stream => streamLanguageAllowed(classifyLanguage(stream), preference));
      record.playableAt = playable.length ? now : 0;
      record.channelOnly = playable.length > 0 && playable.every(isChannelFeed);
    } catch {
      // A timeout is inconclusive. Keep the previous confirmation until it expires.
    }
  }
  const queue = [...batch].slice(0, quick ? 6 : batch.size);
  for (let offset = 0; offset < queue.length; offset += 6) {
    await Promise.all(queue.slice(offset, offset + 6).map(candidate => checkSource(candidate, candidate.due[0])));
  }
  const retries = quick ? [] : queue.filter(candidate => candidate.due.length > 1
    && ![...candidate.sources.values()].some(record => stillPlayable(record) && !record.channelOnly)).slice(0, 6);
  await Promise.all(retries.map(candidate => checkSource(candidate, candidate.due[1])));

  let posted;
  const currentChecks = [];
  const verified = [];
  for (const { key, event, sources, attemptedAt } of candidates) {
    if (attemptedAt) currentChecks.push([key, { attemptedAt, sources: [...sources] }]);
    const records = [...sources.values()];
    const working = records.filter(stillPlayable);
    if (!working.length) continue;
    const scheduledShow = isTnaImpact(event);
    const needsWindow = scheduledShow || (working.every(record => record.channelOnly)
      && !(event.scoreboard && isLiveFixture(event)));
    if (needsWindow && !scheduledShow) {
      posted ??= (await postedScheduleFixtures(undefined, cacheOptions).catch(() => [])).map(fixtureEvent);
    }
    const window = needsWindow ? broadcastWindow(event, now, posted || [], matchesFixture) : null;
    if (needsWindow && !window) continue;
    verified.push({
      ...event,
      ...(window ? { broadcastStart: window.start, broadcastEnd: window.end } : {}),
      sourceIds: [...working, ...records.filter(record => !stillPlayable(record))].map(record => record.source)
    });
  }
  return { events: liveScoreboard ? verified : [...covered, ...verified], checks: currentChecks };
}

const pendingLiveRefreshes = new Map();

async function discoveredLiveEvents(env, cacheOptions, scheduleCached, knownFixtures, liveScoreboard, coldSchedule) {
  const { cache, origin, waitUntil, waitForLiveChecks } = cacheOptions;
  if (!cache || !(env.AIOSTREAMS_MANIFEST_URL || env.NUVIO_MANIFEST_URL || env.CNC_MANIFEST_URL)) return [];
  const checkAllAddOnCards = Boolean(liveScoreboard) || env.SPORTHUB_CHECK_LIVE_ADDON_STREAMS === 'true';
  const settings = JSON.stringify([env.AIOSTREAMS_MANIFEST_URL, env.NUVIO_MANIFEST_URL, env.CNC_MANIFEST_URL,
    env.SPORTHUB_STREAM_LANGUAGES, checkAllAddOnCards, Boolean(liveScoreboard),
    ...(env.FETCH_AIOSTREAMS ? [env.SPORTHUB_CATALOGS] : []),
    ...(waitForLiveChecks ? ['full-live'] : [])]);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(settings)));
  const hash = [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const key = new Request(new URL('/.sportshub-cache/live-addons/v7/' + hash, origin));
  const previous = await Promise.resolve().then(() => cache.match(key))
    .then(response => response?.json()).catch(() => null);
  const now = Date.now();
  const freshFor = waitForLiveChecks && !previous?.events?.length ? 5_000 : liveScoreboard ? 20_000 : 60_000;
  if (previous?.refreshedAt > now - freshFor) return previous.events;
  if (!scheduleCached && !coldSchedule && !waitForLiveChecks) return previous?.refreshedAt > now - 180_000 ? previous.events : [];

  let refresh = pendingLiveRefreshes.get(key.url);
  if (!refresh) {
    refresh = (async () => {
      const quick = env.SPORTHUB_FAST_RESPONSES === 'true' && Boolean(liveScoreboard) && (!previous || coldSchedule);
      const discoveryEnv = quick ? { ...env, SPORTHUB_CATALOG_TIMEOUT_MS: 3000 } : env;
      const discovered = await discoverLiveEvents(discoveryEnv, checkAllAddOnCards, Boolean(liveScoreboard));
      const snapshot = checkAllAddOnCards ? await checkAddOnCards(discovered, knownFixtures(), env, previous, now, liveScoreboard, quick, cacheOptions)
        : { events: discovered };
      await cache.put(key, Response.json({ ...snapshot, refreshedAt: now }, {
        headers: { 'cache-control': 'public, max-age=180' }
      })).catch(() => {});
      return snapshot.events;
    })().finally(() => pendingLiveRefreshes.delete(key.url));
    pendingLiveRefreshes.set(key.url, refresh);
  }
  if (liveScoreboard && previous && waitUntil && !waitForLiveChecks) {
    waitUntil(refresh.catch(() => {}));
    return previous.events;
  }
  return refresh;
}
async function probeProvider(provider, url, inspect) {
  if (!url) return { provider, status: 'unconfigured' };
  try {
    return { provider, status: 'ok', ...await inspect() };
  } catch (error) {
    const upstreamStatus = /^HTTP (\d{3})$/.exec(error?.message);
    return { provider, status: 'failed', ...(upstreamStatus && { upstreamStatus: Number(upstreamStatus[1]) }) };
  }
}
async function providerDiagnostics(env) {
  const direct = PROVIDERS.map(p => {
    const provider = PROVIDER_LABELS[p.key];
    return probeProvider(provider, env[p.env], async () => {
      const { events, catalogEntries } = await providerCatalog(p, env);
      return { catalogEntries, eligibleEvents: new Set(events.map(event => event.id)).size };
    });
  });
  const aio = probeProvider('AIOStreams', env.AIOSTREAMS_MANIFEST_URL, async () => {
    const data = await aioManifest(env);
    if (!Array.isArray(data?.resources)) throw new Error('Invalid manifest response');
    const active = AIO_PROVIDERS.filter(p => aioCatalogs(data, p).length);
    const addonCatalogs = await Promise.all(active.map(p => probeProvider(PROVIDER_LABELS[p.key], env.AIOSTREAMS_MANIFEST_URL, async () => {
      const { catalogEntries, events, transport } = await catalogForProvider(p, env, data, false);
      return { catalogEntries, liveEvents: new Set(events.map(event => event.id)).size, transport: transport || 'direct fallback' };
    })));
    return {
      advertisedCatalogs: arr(data.catalogs).length,
      advertisesStreams: data.resources.some(resource => resource === 'stream' || resource?.name === 'stream'),
      ...(addonCatalogs.length && { addonCatalogs })
    };
  });
  const [providers, aiostreams] = await Promise.all([Promise.all(direct), aio]);
  return { providers, aiostreams };
}
function fixtureEvent(fixture) {
  const sport = sportFrom({ category: fixture.category, competition: fixture.competition, title: fixture.title });
  const sportLabel = eventSportLabel([fixture.category, fixture.competition, fixture.title].join(' '));
  return { ...fixture, sport, sportLabel, name: displayEventName(fixture.title || fixture.teamA, fixture.teamA, fixture.teamB) };
}
function matchesLeague(competition, leagueId) {
  const league = String(competition || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
    .replace(/ (?:PRESEASON|REGULAR SEASON|PLAYOFFS|FINALS|CUP|POSTSEASON)$/, '');
  const aliases = {
    NBA: ['NBA', 'NATIONAL BASKETBALL ASSOCIATION'],
    WNBA: ['WNBA', 'WOMEN S NATIONAL BASKETBALL ASSOCIATION'],
    NHL: ['NHL', 'NATIONAL HOCKEY LEAGUE'],
    PWHL: ['PWHL', 'PROFESSIONAL WOMEN S HOCKEY LEAGUE'],
    NFL: ['NFL', 'NATIONAL FOOTBALL LEAGUE'],
    MLB: ['MLB', 'MAJOR LEAGUE BASEBALL']
  };
  return (aliases[leagueId] || [norm(leagueId).toUpperCase()]).includes(league);
}
const leagueLabels = {
  'Premier League': /^(?:(?:english |england )?premier league|epl)$/i,
  'La Liga': /^(?:spanish |spain )?la ?liga$/i,
  'Serie A': /^(?:italian |italy )?serie a$/i,
  Bundesliga: /^(?:german |germany )?bundesliga$/i,
  'Ligue 1': /^(?:french |france )?ligue 1$/i,
  'UEFA Champions League': /^(?:uefa )?champions league$/i,
  'NCAA Football': /\b(?:ncaa football|college football|cfb|fbs|fcs)\b/i,
  'NCAA Basketball': /\b(?:ncaa basketball|college basketball|ncaab|march madness)\b/i,
  UFC: /\b(?:ufc|ultimate fighting championship)\b/i,
  PFL: /\b(?:pfl|professional fighters league)\b/i,
  'ATP Tour': /\batp\b/i,
  'WTA Tour': /\bwta\b/i,
  'Grand Slam Tennis': /\b(?:grand slam|australian open|roland garros|french open|wimbledon|us open)\b/i,
  'Formula 1': /\b(?:formula ?1|f1)\b/i,
  MotoGP: /\bmoto ?gp\b/i,
  NASCAR: /\bnascar\b/i,
  'Six Nations': /\bsix nations\b/i,
  'Autumn Nations': /\bautumn nations\b/i,
  'United Rugby Championship': /\b(?:united rugby championship|urc)\b/i,
  'X Games': /\bx games\b/i
};
function matchesCatalog(event, catalog) {
  if (catalog.sport && event.sport !== catalog.sport) return false;
  if (catalog.sport === 'soccer' && catalog.league) {
    const tagged = [...lowerSoccerLeagues, ...uefaSoccerLeagues].find(([key]) => catalog.id === 'league_' + key);
    if (tagged) return tagged[2].test(soccerCompetition(event.competition));
  }
  if (catalog.group === 'arabian_soccer') return isArabianSoccer(event);
  if (catalog.id === 'sport_soccer' && (isLowerSoccer(event) || isArabianSoccer(event))) return false;
  if (!catalog.league || matchesLeague(event.competition, catalog.league)) return true;
  const label = catalog.sport === 'soccer'
    ? norm(event.competition) : [event.competition, event.category, event.name].map(norm).join(' ');
  return Boolean(leagueLabels[catalog.league]?.test(label));
}
function collegeGame(event) {
  if (event.sport !== 'football' && event.sport !== 'basketball') return false;
  const label = [event.competition, event.category, event.name, event.raw?.category,
    event.raw?.league, event.raw?.competition, event.raw?.description].join(' ').toLowerCase();
  if (/\b(?:nfl|nba|wnba)\b|national football league/.test(label)) return false;
  return (event.sport === 'football' ? MAJOR_FOOTBALL : MAJOR_BASKETBALL).test(label);
}
const LIVE_START_GRACE_MS = 20 * 60_000;

function fixtureStatus(event) {
  return String(event.status || '').trim().replace(/[-_]/g, ' ');
}
function isLiveFixture(event) {
  return /^(?:live(?: now)?|in progress|in play|playing|halftime|half time|ht|1h|2h|et|bt|p[1-3]|ot|int|break|[1-4](?:st|nd|rd|th)(?: half| quarter| period)?)$/i
    .test(fixtureStatus(event));
}
function isAwaitingLiveStatus(event, now) {
  const elapsed = now - event.start;
  return elapsed >= 0 && elapsed < LIVE_START_GRACE_MS
    && /^(?:scheduled|not started|ns|pre|)$/i.test(fixtureStatus(event));
}
function scheduledEvents({ fixtures, isUpcoming, formatTime }, catalog, env, availableCatalogs, now = Date.now()) {
  const priority = ['pwhl', 'espn', 'openligadb', 'motogp', 'sportsdb', 'apisports', 'whatson'];
  const enabled = new Set(availableCatalogs.map(row => row.sport));
  const enabledRows = new Set(availableCatalogs.map(row => row.id));
  const arabianSoccerEnabled = availableCatalogs.some(row => row.group === 'arabian_soccer');
  const candidates = fixtures.filter(fixture => fixture.provider !== 'whatson' || isUpcoming(fixture)).map(fixtureEvent)
    .filter(event => matchesCatalog(event, catalog) && eligibleEvent(event.sport, event, null, event.competition)
      && (!isLowerSoccer(event) || enabledRows.has('league_' + lowerSoccerLeague(soccerCompetition(event.competition))[0])) && (!isArabianSoccer(event) || arabianSoccerEnabled)
      && (!['winter', 'extreme'].includes(event.sport) || enabled.has(event.sport))
      && (env.SPORTHUB_HIDE_COLLEGE_GAMES !== 'true' || !collegeGame(event)))
    .sort((a, b) => priority.indexOf(a.provider) - priority.indexOf(b.provider) || a.start - b.start);
  const events = [];
  const bySport = new Map();
  const matchesFixture = fixtureComparator();
  for (const event of candidates) {
    let sportEvents = bySport.get(event.sport);
    if (!sportEvents) {
      sportEvents = [];
      bySport.set(event.sport, sportEvents);
    }
    const match = sportEvents.find(previous => (
      Math.abs(previous.start - event.start) < 20 * 60000
      || (event.sport === 'mma' && event.provider === 'whatson' && previous.provider === 'whatson')
    ) && matchesFixture(previous, event));
    if (match) {
      mergeBadges(match, event);
      if (!match.status) match.status = event.status;
    }
    else {
      sportEvents.push(event);
      events.push(event);
    }
  }
  const liveOnly = catalog.id === 'live_now';
  const upcomingOnly = catalog.id === 'upcoming_today';
  return events.sort((a, b) => a.start - b.start)
    .filter(event => (!upcomingOnly && isLiveFixture(event) && event.start <= now)
      || (liveOnly && isAwaitingLiveStatus(event, now))
      || (!liveOnly && !isLiveFixture(event) && isUpcoming(event)))
    .map(event => {
      const upcoming = !isLiveFixture(event);
      const timeLabel = formatTime(event.start);
      return {
        ...event, timeLabel, upcoming, sourceIds: [],
        description: upcoming
          ? [`Starts: ${timeLabel}`, event.sportLabel && `Sport: ${event.sportLabel}`, event.competition, event.name].filter(Boolean).join('\n')
          : cleanEventDescription(event.sport, event.competition, event.teamA, event.teamB, event.sportLabel)
      };
    });
}
function findFixture(event, fixtures, allowUnclassified = false, matchesFixture = sameFixture) {
  const matches = fixtures.filter(fixture => matchesFixture(
    event.sport === 'other' && !event.sportLabel && (allowUnclassified || ['CNC', 'STREMVERSE'].includes(event.provider)
      || (fixture.sport === 'football' && fixture.competition === 'NCAA Football'))
      ? { ...event, sport: fixture.sport } : event,
    fixture
  ));
  if (matches.length === 1) return matches[0];
  const scoreboard = matches.find(fixture => fixture.provider === 'pwhl')
    || matches.find(fixture => fixture.provider === 'espn')
    || matches.find(fixture => fixture.provider === 'apisports');
  if (scoreboard && matches.every(fixture => Math.abs(fixture.start - scoreboard.start) < 20 * 60000
      && sameFixture(fixture, scoreboard))) return scoreboard;
  if (!event.competition) return undefined;
  const exactLeague = matches.filter(fixture => norm(fixture.competition) === norm(event.competition));
  return exactLeague.length === 1 ? exactLeague[0] : undefined;
}
function expandCncTeamName(name) {
  return String(name ?? '').trim().replace(/^US\s+(?=\S)/i, 'Union Sportive ');
}
function cncSdSource(item) {
  if (!item?.id?.startsWith('cnc:') || isPromo(item)) return [];
  const poster = query(item.poster);
  if (poster.get('isEnded') === 'true' || poster.get('isLive') === 'false') return [];
  const name = cleanName(item.name || item.title).replace(/\s+---\s+CH\s+\d+$/i, '');
  const [teamA, teamB, extra] = name.split(/\s+(?:vs\.?|v\.?|@)\s+/i).map(expandCncTeamName);
  return teamA && teamB && !extra
    ? [{ teamA, teamB, source: { provider: 'CNC', id: item.id, viaAio: true } }]
    : [];
}
async function allEvents(env, fixtureData = [], sport) {
  const manifest = env.AIOSTREAMS_MANIFEST_URL ? await aioManifest(env).catch(() => null) : null;
  const configured = AIO_PROVIDERS.filter(p => env[p.env] || aioCatalogs(manifest, p, sport).length);
  // Leave room for the stream endpoints and playlist checks in the same request.
  let remaining = 9;
  const takeFetch = () => remaining-- > 0;
  const lookups = [];
  const nuvio = PROVIDERS[0];
  // Query the configured direct source alongside AIOStreams so either route can supply the event.
  if (env.NUVIO_MANIFEST_URL && aioCatalogs(manifest, nuvio, sport).length && takeFetch()) {
    lookups.push(providerCatalog(nuvio, env, false));
  }
  // CNCVerse can advertise many catalogs. Give the other providers their turn first.
  const cnc = configured.find(provider => provider.key === 'CNC');
  lookups.push(...configured.filter(provider => provider !== cnc)
    .map(provider => catalogForProvider(provider, env, manifest, false, sport, takeFetch)));
  if (cnc) lookups.push(catalogForProvider(cnc, env, manifest, false, sport, takeFetch));
  const [results, fixtures] = await Promise.all([
    Promise.allSettled(lookups),
    fixtureData
  ]);
  const events = results.flatMap(r => r.status === 'fulfilled' ? r.value.events : []);
  const live = mergeEvents(events.filter(event => event.provider !== 'STREMVERSE').flatMap(event => {
    const fixture = findFixture(event, fixtures);
    if (!fixture && event.provider === 'CNC' && event.sport === 'other' && !decodeCnc(event.id)) return [];
    const updated = fixture ? { ...event, ...fixture } : event;
    if (fixture) mergeBadges(updated, event);
    const classification = fixture ? { category: fixture.category, competition: fixture.competition } : event.raw;
    const cnc = !fixture && event.provider === 'CNC' ? decodeCnc(event.id) : null;
    return eligibleEvent(updated.sport, classification, cnc, updated.competition)
      && (env.SPORTHUB_HIDE_COLLEGE_GAMES !== 'true' || !collegeGame(updated)) ? [updated] : [];
  }));
  // StremVerse catalog cards can lack sport and status. Only add a standalone
  // card when the scoreboard confirms the matchup is in progress.
  const activeFixtures = fixtures.filter(fixture => !fixture.upcoming && /^live$/i.test(fixture.status || ''));
  for (const event of events.filter(candidate => candidate.provider === 'STREMVERSE')) {
    const matches = live.filter(match => sameFixture({ ...event, sport: match.sport }, match));
    if (matches.length === 1) {
      const match = matches[0];
      if (!match.sourceIds.some(source => source.provider === event.provider && source.id === event.id)) {
        match.sourceIds.push(...event.sourceIds);
      }
    } else if (!matches.length) {
      const fixture = findFixture({ ...event, sport: 'other' }, activeFixtures);
      if (fixture && eligibleEvent(fixture.sport, fixture, null, fixture.competition)
          && (env.SPORTHUB_HIDE_COLLEGE_GAMES !== 'true' || !collegeGame(fixture))) {
        live.push({
          ...event, ...fixture,
          description: cleanEventDescription(fixture.sport, fixture.competition, fixture.teamA, fixture.teamB)
        });
      }
    }
  }
  // SD entries can lack sport and live status. Use them as streams for corroborated live games.
  for (const candidate of results.flatMap(r => r.status === 'fulfilled' ? r.value.fallbackSources || [] : [])) {
    const exact = [];
    const similar = [];
    const candidateTeams = [norm(candidate.teamA), norm(candidate.teamB)].sort().join('|');
    for (const event of live) {
      const teamA = expandCncTeamName(event.teamA);
      const teamB = expandCncTeamName(event.teamB);
      if ([norm(teamA), norm(teamB)].sort().join('|') === candidateTeams) exact.push(event);
      else if (sameFixture({ ...event, teamA, teamB }, { ...candidate, sport: event.sport })) similar.push(event);
    }
    const matches = exact.length ? exact : similar;
    if (matches.length !== 1) continue;
    const event = matches[0];
    if (!event.sourceIds.some(source => source.provider === 'CNC' && source.id === candidate.source.id)) {
      event.sourceIds.push(candidate.source);
    }
  }
  return live;
}
function metaOf(e, origin, extension = 'svg') {
  const sportName = SPORTS.find(x => x[0] === e.sport)?.[1] || 'Other Sports';
  const id = makeId(e);
  const empty = isEmptySport(e);
  const wideArtwork = origin && `${origin}/artwork/wide/${id}.${extension}?style=scoreboard-v5`;
  const poster = wideArtwork || e.landscapePoster || e.poster || e.background;
  const description = e.description || cleanEventDescription(e.sport, e.competition, e.teamA, e.teamB, e.sportLabel);
  const subtitle = [sportName, e.upcoming ? e.timeLabel : 'LIVE NOW'].filter(Boolean).join(' · ');
  return {
    id, type: 'tv', name: e.name || displayEventName('', e.teamA, e.teamB),
    poster, posterShape: 'landscape', landscapePoster: poster,
    background: !empty && origin ? `${origin}/artwork/background/${id}.${extension}?style=matchup-v1` : poster,
    description: !e.upcoming && e.timeLabel ? `${description}\nScheduled start: ${e.timeLabel}` : description,
    releaseInfo: empty ? 'No games today' : subtitle, genres: [sportName],
    cast: [e.teamA, e.teamB].filter(Boolean),
    behaviorHints: { defaultVideoId: id }
  };
}
function isPosterMatchup(event) {
  if (['mma', 'motorsport', 'boxing', 'golf', 'cycling'].includes(event?.sport)) return false;
  if (event?.sport === 'other' && /\b(?:golf|cycling|athletics|track and field|darts|snooker|skiing|skating|surfing|sailing)\b/i
    .test([event.competition, event.name].join(' '))) return false;
  return [event?.teamA, event?.teamB].every(name => typeof name === 'string' && name.trim() && name.length <= 160);
}
function streamUrl(base, type, id) { return appendPath(base, `stream/${type}/${encodeURIComponent(id)}.json`); }

function isEnglishStream(stream) {
  return classifyLanguage(stream).language === 'english';
}
function isUsableStream(stream, preference) {
  return !!stream && !isPromo(stream) && !stream.externalUrl && !!(stream.url || stream.infoHash || stream.ytId)
    && streamLanguageAllowed(classifyLanguage(stream), preference);
}
function externalMediaStream(stream) {
  if (typeof stream?.externalUrl !== 'string') return null;
  try {
    const url = new URL(stream.externalUrl);
    if (url.protocol !== 'https:' || url.username || url.password
        || !/\.(?:m3u8|mpd|mp4|webm)$/i.test(url.pathname)) return null;
    const { externalUrl, ...playback } = stream;
    return { ...playback, url: externalUrl };
  } catch {
    return null;
  }
}
async function sourceStreams(src, env, timeout, diagnostic) {
  const provider = AIO_PROVIDERS.find(p => p.key === src.provider);
  if (!provider) return [];
  const base = src.viaAio ? env.AIOSTREAMS_MANIFEST_URL : env[provider.env];
  if (!base) return [];
  try {
    const data = await fetchJson(streamUrl(base, provider.type, src.id), timeout, undefined, env.FETCH_AIOSTREAMS);
    const raw = arr(data.streams);
    const externalMedia = raw.map(externalMediaStream).filter(stream => isUsableStream(stream, 'any'));
    const playable = [...raw.filter(stream => isUsableStream(stream, 'any')), ...externalMedia];
    const usable = playable.filter(stream => streamLanguageAllowed(classifyLanguage(stream), env.SPORTHUB_STREAM_LANGUAGES));
    if (diagnostic) {
      const notices = raw.filter(stream => stream?.externalUrl).map(stream =>
        [stream.name, stream.title, stream.description].join(' '));
      Object.assign(diagnostic, {
        received: raw.length, urls: raw.filter(stream => stream?.url).length,
        external: notices.length, externalMedia: externalMedia.length, usable: usable.length, languageExcluded: playable.length - usable.length,
        badGateway: notices.some(text => /\b502\b|bad gateway/i.test(text)),
        timeout: notices.some(text => /time(?:d out|out)/i.test(text))
      });
    }
    return playable;
  } catch (error) {
    if (diagnostic) diagnostic.error = /^HTTP \d{3}$/.test(error.message) ? error.message
      : error.name === 'AbortError' ? 'timeout' : 'request failed';
    throw error;
  }
}
const streamSourceKey = ({ provider, id, viaAio }) => JSON.stringify([provider, id, Boolean(viaAio)]);

async function fetchStreams(sourceIds, env, diagnostics, timeout = 12000, preloaded) {
  const tasks = sourceIds.map(async (src, index) => {
    const early = preloaded?.get(streamSourceKey(src));
    const streams = early ? await early.streams : await sourceStreams(src, env, timeout, diagnostics?.[index]);
    if (early && diagnostics?.[index]) Object.assign(diagnostics[index], early.diagnostic);
    return streams.map(stream => ({ stream, provider: PROVIDER_LABELS[src.provider], ...classifyLanguage(stream) }));
  });
  const settled = await Promise.allSettled(tasks);
  const seen = new Set();
  const candidates = settled.flatMap(result => result.status === 'fulfilled' ? result.value : []).filter(candidate => {
    const { stream, provider } = candidate;
    const key = JSON.stringify([provider, stream.url, stream.infoHash, stream.fileIdx, stream.ytId, stream.behaviorHints]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const preference = String(env.SPORTHUB_STREAM_LANGUAGES || '').trim().toLowerCase();
  const preferred = candidates.filter(candidate => streamLanguageAllowed(candidate, preference));
  // The preferred mode ranks English first without filtering other languages.
  const chosenLanguages = preference.split(',').map(code => code.trim());
  const preferEnglish = !preference || ['preferred', 'english', 'en'].some(code => chosenLanguages.includes(code));
  const [minimum, unknown] = String(env.SPORTHUB_MIN_STREAM_RESOLUTION || '').split(',');
  const minimumHeight = ['720', '1080', '1440', '2160'].includes(minimum) ? Number(minimum) : 0;
  return rankStreams(preferred, {
    preferEnglish, qualityFirst: true, quick: env.SPORTHUB_FAST_RESPONSES === 'true',
    minimumHeight, keepUnknown: !minimumHeight || unknown === 'unknown'
  });
}
async function liveCatalogEvents(schedule, env, availableCatalogs, cacheOptions, now) {
  const live = scheduledEvents(schedule, { id: 'live_now' }, env, availableCatalogs, now)
    .filter(event => event.sport !== 'other');
  let known;
  const knownFixtures = () => known ??= schedule.fixtures.map(fixtureEvent);
  const checkScoreboard = env.SPORTHUB_CHECK_SCOREBOARD_STREAMS === 'true';
  const coldSchedule = env.SPORTHUB_FAST_RESPONSES === 'true' && schedule.partial && !schedule.cached;
  const listings = await discoveredLiveEvents(env, cacheOptions, schedule.cached && !schedule.refreshing,
    knownFixtures, checkScoreboard ? live : undefined, coldSchedule);
  const checkedAt = Date.now();
  const discovered = listings.filter(event => !isLeagueChannel(event.name, event.teamB)
    && (!event.broadcastEnd || (event.broadcastStart <= checkedAt && checkedAt < event.broadcastEnd)));
  const enabled = new Set(availableCatalogs.map(row => row.sport));
  const enabledRows = new Set(availableCatalogs.map(row => row.id));
  const arabianSoccerEnabled = availableCatalogs.some(row => row.group === 'arabian_soccer');
  if (checkScoreboard) {
    return discovered.flatMap(event => {
      if (event.scoreboard) {
        const current = live.find(card => card.id === event.id);
        return current ? [{ ...current, sourceIds: event.sourceIds, broadcastEnd: event.broadcastEnd }] : [];
      }
      return (env.SPORTHUB_HIDE_COLLEGE_GAMES !== 'true' || !event.college)
        && (!['winter', 'extreme'].includes(event.sport) || enabled.has(event.sport))
        && (!isLowerSoccer(event) || enabledRows.has('league_' + lowerSoccerLeague(soccerCompetition(event.competition))[0])) && (!isArabianSoccer(event) || arabianSoccerEnabled) ? [event] : [];
    });
  }
  if (!discovered.length) return live;
  const fixtures = knownFixtures();
  const collegeFootball = fixtures.filter(fixture => fixture.sport === 'football' && fixture.competition === 'NCAA Football');
  const supplements = [];
  for (const event of discovered) {
    const fixture = findFixture(event, collegeFootball);
    if (fixture) {
      const card = live.find(candidate => !candidate.upcoming && sameFixture(candidate, fixture));
      if (card) card.sourceIds.push(...event.sourceIds);
      continue;
    }
    if ((env.SPORTHUB_HIDE_COLLEGE_GAMES !== 'true' || !event.college)
        && (!['winter', 'extreme'].includes(event.sport) || enabled.has(event.sport))
        && (!isLowerSoccer(event) || enabledRows.has('league_' + lowerSoccerLeague(soccerCompetition(event.competition))[0])) && (!isArabianSoccer(event) || arabianSoccerEnabled)
        && (event.sport === 'other' || !fixtures.some(candidate => sameFixture(event, candidate)))) {
      supplements.push(event);
    }
  }
  return [...live, ...mergeEvents(supplements)];
}

function manifest(env = {}, rows = enabledCatalogs(env.SPORTHUB_CATALOGS)) {
  return {
    id: 'community.sportshub.live', version: '0.4.8', name: env.SPORTHUB_HOSTED ? 'Sport-O-Hub' : 'SportsHub',
    description: 'Live sports and today’s upcoming games, with configurable stream languages.',
    resources: ['catalog', 'meta', 'stream'], types: ['tv', 'series'], idPrefixes: ['sh_'],
    catalogs: rows.map(({ id, name, extra }) => ({ type: 'tv', id, name, extra })),
    behaviorHints: { configurable: false, configurationRequired: false }
  };
}
export default {
  async fetch(request, env, { artworkExtension, metadataCache, waitUntil, publicBase } = {}) {
    const url = new URL(request.url);
    const cacheOptions = { cache: metadataCache, origin: url.origin, waitUntil };
    if (request.method === 'OPTIONS') return new Response(null, { headers: JSON_HEADERS });
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const hideEmptyLeagues = env.SPORTHUB_HIDE_EMPTY_LEAGUES === 'true';
    const verifyLive = env.SPORTHUB_CHECK_SCOREBOARD_STREAMS === 'true';
    const liveEnv = verifyLive ? { ...env, SPORTHUB_FAST_RESPONSES: 'false' } : env;
    const liveOptions = { ...cacheOptions, waitForLiveChecks: verifyLive };
    if (url.pathname === '/manifest.json') {
      if (!hideEmptyLeagues) return json(manifest(env), 200, { 'cache-control': 'public, max-age=300' });
      const rows = enabledCatalogs(env.SPORTHUB_CATALOGS);
      const schedule = await loadFixtures(liveEnv, fetchJson, cacheOptions);
      const now = Date.now();
      const live = await liveCatalogEvents(schedule, liveEnv, rows, liveOptions, now);
      const upcoming = scheduledEvents(schedule, { id: 'upcoming_today' }, env, rows, now);
      const visible = rows.filter(row => !row.sport || live.some(event => matchesCatalog(event, row))
        || upcoming.some(event => matchesCatalog(event, row)));
      return json(manifest(env, visible), 200, { 'cache-control': 'no-store' });
    }
    if (url.pathname === '/diagnostics/providers.json') {
      if (url.searchParams.has('posted')) {
        const enabled = String(env.SPORTHUB_POSTED_SCHEDULES) !== 'false';
        const sources = [];
        if (enabled) await postedScheduleFixtures(sources);
        return json({ enabled, sources }, 200, { 'cache-control': 'no-store' });
      }
      if (url.searchParams.has('fixtures')) {
        const data = await loadFixtures(env, fetchJson, cacheOptions);
        return json({ requests: data.requests, upcoming: data.fixtures.filter(data.isUpcoming).length,
          cached: data.cached, refreshedAt: new Date(data.refreshedAt).toISOString(), usedStale: data.usedStale
        }, 200, { 'cache-control': 'no-store' });
      }
      return json(await providerDiagnostics(env), 200, { 'cache-control': 'no-store' });
    }
    const artworkMatch = url.pathname.match(/^\/artwork\/(?:(wide|background)\/)?(sh_[\w-]+)\.svg$/);
    if (artworkMatch) {
      const event = parseId(artworkMatch[2]);
      if (artworkMatch[1] === 'background' && event && !isEmptySport(event)) {
        return detailsBackground(event);
      }
      if (isEmptySport(event)) {
        if (artworkMatch[1] === 'wide' && OPTIONAL_SPORT_IDS.has(event.sport)) {
          return scoreboardPoster({ ...event, empty: true }, false);
        }
        return matchupPoster({ empty: true, competition: emptySport(event.sport).competition }, Boolean(artworkMatch[1]));
      }
      if (artworkMatch[1] === 'wide' && typeof event?.name === 'string' && event.name.trim() && event.name.length <= 240) {
        return scoreboardPoster(event, isPosterMatchup(event));
      }
      if (isPosterMatchup(event)) {
        return matchupPoster({ ...event, competition: String(event.competition || '') }, Boolean(artworkMatch[1]));
      }
      if (typeof event?.name === 'string' && event.name.trim() && event.name.length <= 240) {
        return eventPoster(event, promotionArtwork(event), Boolean(artworkMatch[1]));
      }
      return json({ error: 'Invalid artwork' }, 400);
    }
    const catalogMatch = url.pathname.match(/^\/catalog\/tv\/([^/]+)\.json$/);
    if (catalogMatch) {
      const catalogId = decodeURIComponent(catalogMatch[1]);
      const availableCatalogs = enabledCatalogs(env.SPORTHUB_CATALOGS);
      const catalog = availableCatalogs.find(candidate => candidate.id === catalogId);
      if (!catalog) return json({ error: 'Catalog not found' }, 404);
      const sport = catalog.sport;
      const includesLive = catalogId === 'live_now' || Boolean(sport);
      const [fixtureData, broadcasts] = await Promise.all([
        loadFixtures(includesLive ? liveEnv : env, fetchJson, cacheOptions),
        catalogId === 'upcoming_today' && String(env.SPORTHUB_POSTED_SCHEDULES) !== 'false'
          ? postedScheduleFixtures(undefined, cacheOptions) : []
      ]);
      const schedule = { ...fixtureData, fixtures: [...fixtureData.fixtures, ...broadcasts] };
      let events;
      if (includesLive) {
        const now = Date.now();
        const live = await liveCatalogEvents(schedule, liveEnv, availableCatalogs, liveOptions, now);
        events = live.filter(event => matchesCatalog(event, catalog));
        if (sport) {
          const upcoming = scheduledEvents(schedule, { ...catalog, id: 'upcoming_today' }, env, availableCatalogs, now);
          events.push(...upcoming.filter(event => !events.some(card => card.start === event.start && sameFixture(card, event))));
        }
      } else {
        events = scheduledEvents(schedule, catalog, env, availableCatalogs);
      }
      const metas = events.map(event => metaOf(event, publicBase || url.origin, artworkExtension));
      if ((includesLive && verifyLive && !metas.length) || events.some(event => event.broadcastEnd)) {
        return json({ metas, cacheMaxAge: 0, staleRevalidate: 0, staleError: 0 }, 200, { 'cache-control': 'no-store' });
      }
      return json({ metas, cacheMaxAge: 15, staleRevalidate: 10, staleError: 30 }, 200, { 'cache-control': 'public, max-age=15' });
    }
    const metaMatch = url.pathname.match(/^\/meta\/(tv|series)\/(sh_[^/]+)\.json$/);
    if (metaMatch) {
      const payload = parseId(decodeURIComponent(metaMatch[2])); if (!payload) return json({ meta: null }, 400);
      const fallback = { ...payload, sourceIds: arr(payload.sources), name: payload.name || 'Sports event', competition: payload.competition || '', sport: payload.sport || 'other' };
      const meta = metaOf(fallback, publicBase || url.origin, artworkExtension);
      if (metaMatch[1] === 'series') {
        meta.type = 'series';
        meta.videos = [{ id: meta.id, title: meta.name, season: 1, episode: 1 }];
      }
      return json({ meta, cacheMaxAge: 5 });
    }
    const streamMatch = url.pathname.match(/^\/stream\/(?:tv|series)\/(sh_[^/]+)\.json$/);
    if (streamMatch) {
      const payload = parseId(decodeURIComponent(streamMatch[1])); if (!payload) return json({ streams: [] }, 400);
      const sources = [...arr(payload.sources)];
      const canDiscover = sources.length || (Number.isFinite(payload.start) && payload.start <= Date.now());
      const fast = env.SPORTHUB_FAST_RESPONSES === 'true';
      const preloaded = new Map();
      if (fast && payload.sport) {
        const providers = new Set();
        for (const source of sources) {
          if (!Object.hasOwn(PROVIDER_LABELS, source?.provider) || providers.has(source.provider)) continue;
          providers.add(source.provider);
          const diagnostic = {};
          preloaded.set(streamSourceKey(source), {
            diagnostic, streams: sourceStreams(source, env, 12000, diagnostic).catch(() => [])
          });
          if (providers.size >= 3) break;
        }
      }
      if (canDiscover && payload.sport) {
        const fixture = { ...payload, status: payload.upcoming ? '' : 'live' };
        const discoveryEnv = fast && preloaded.size ? { ...env, SPORTHUB_CATALOG_TIMEOUT_MS: 3500 } : env;
        const matches = (await allEvents(discoveryEnv, [fixture], fixture.sport)).filter(event => sameFixture(event, fixture));
        if (matches.length === 1) {
          for (const source of matches[0].sourceIds) {
            if (!sources.some(existing => existing.provider === source.provider && existing.id === source.id
                && Boolean(existing.viaAio) === Boolean(source.viaAio))) sources.push(source);
          }
        }
      }
      const sourceCounts = new Map();
      const selected = sources.filter(source => {
        if (!Object.hasOwn(PROVIDER_LABELS, source?.provider)) return false;
        const count = sourceCounts.get(source.provider) || 0;
        if (count >= 3) return false;
        sourceCounts.set(source.provider, count + 1);
        return true;
      });
      const diagnostics = url.searchParams.has('diagnostics')
        ? selected.map(source => ({ provider: PROVIDER_LABELS[source.provider] })) : undefined;
      const streams = await fetchStreams(selected, env, diagnostics, undefined, preloaded);
      return json({ streams, diagnostics, cacheMaxAge: 2, staleRevalidate: 0, staleError: 0 }, 200, { 'cache-control': 'no-store' });
    }
    return json({ error: 'Not found' }, 404);
  }
};
export { SPORTS, SPORT_ICONS, PROVIDERS, eventFrom, sameFixture, mergeEvents, makeId, parseId, manifest, metaOf, sportFrom, appendPath, isUsableStream, isEnglishStream };
