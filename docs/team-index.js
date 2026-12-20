// Offline aliases. A three-letter code or a city alone requires independent context.
export const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ı/g, 'i')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

const aliases = new Map();
export const teams = [];
function register(sport, league, entries, franchise = false) {
  for (const entry of entries.trim().split('|')) {
    const [name, ...extra] = entry.trim().split('/');
    const parts = name.split(':');
    const full = parts.join(' ');
    const id = normalize((league || sport) + ' ' + full).replaceAll(' ', '-');
    const team = { id, name: full, sport, league, aliases: [...extra] };
    teams.push(team);
    const add = (label, contextual) => {
      const key = normalize(label);
      if (!contextual && label !== full && !team.aliases.includes(label)) team.aliases.push(label);
      if (!key) return;
      if (!aliases.has(key)) aliases.set(key, []);
      aliases.get(key).push({ team, contextual });
    };
    add(full, false);
    if (franchise && parts.length === 2) {
      add(parts[0], true);
      add(parts[1], false);
    }
    for (const label of extra) add(label, /^[A-Z]{2,4}$/.test(label));
  }
}

register('football', 'NFL', 'Arizona:Cardinals/ARI|Atlanta:Falcons/ATL|Baltimore:Ravens/BAL|Buffalo:Bills/BUF|Carolina:Panthers/CAR|Chicago:Bears/CHI|Cincinnati:Bengals/CIN|Cleveland:Browns/CLE|Dallas:Cowboys/DAL|Denver:Broncos/DEN|Detroit:Lions/DET|Green Bay:Packers/GB|Houston:Texans/HOU|Indianapolis:Colts/IND|Jacksonville:Jaguars/JAX|Kansas City:Chiefs/KC|Las Vegas:Raiders/LV|Los Angeles:Chargers/LAC|Los Angeles:Rams/LAR|Miami:Dolphins/MIA|Minnesota:Vikings/MIN|New England:Patriots/NE|New Orleans:Saints/NO|New York:Giants/NYG|New York:Jets/NYJ|Philadelphia:Eagles/PHI|Pittsburgh:Steelers/PIT|San Francisco:49ers/SF|Seattle:Seahawks/SEA|Tampa Bay:Buccaneers/TB/Bucs|Tennessee:Titans/TEN|Washington:Commanders/WAS', true);
register('hockey', 'NHL', 'Anaheim:Ducks/ANA|Boston:Bruins/BOS|Buffalo:Sabres/BUF|Calgary:Flames/CGY|Carolina:Hurricanes/CAR/Canes|Chicago:Blackhawks/CHI|Colorado:Avalanche/COL/Avs|Columbus:Blue Jackets/CBJ|Dallas:Stars/DAL|Detroit:Red Wings/DET|Edmonton:Oilers/EDM|Florida:Panthers/FLA|Los Angeles:Kings/LAK/LA Kings|Minnesota:Wild/MIN|Montreal:Canadiens/MTL/Habs|Nashville:Predators/NSH|New Jersey:Devils/NJD|New York:Islanders/NYI|New York:Rangers/NYR|Ottawa:Senators/OTT/Sens|Philadelphia:Flyers/PHI|Pittsburgh:Penguins/PIT/Pens|San Jose:Sharks/SJS|Seattle:Kraken/SEA|St Louis:Blues/STL|Tampa Bay:Lightning/TBL|Toronto:Maple Leafs/TOR/Leafs|Utah:Mammoth/UTA|Vancouver:Canucks/VAN|Vegas:Golden Knights/VGK|Washington:Capitals/WSH/Caps|Winnipeg:Jets/WPG', true);
register('basketball', 'NBA', 'Atlanta:Hawks/ATL|Boston:Celtics/BOS|Brooklyn:Nets/BKN|Charlotte:Hornets/CHA|Chicago:Bulls/CHI|Cleveland:Cavaliers/CLE/Cavs|Dallas:Mavericks/DAL/Mavs|Denver:Nuggets/DEN|Detroit:Pistons/DET|Golden State:Warriors/GSW|Houston:Rockets/HOU|Indiana:Pacers/IND|Los Angeles:Clippers/LAC/LA Clippers|Los Angeles:Lakers/LAL/LA Lakers|Memphis:Grizzlies/MEM|Miami:Heat/MIA|Milwaukee:Bucks/MIL|Minnesota:Timberwolves/MIN|New Orleans:Pelicans/NOP|New York:Knicks/NYK|Oklahoma City:Thunder/OKC|Orlando:Magic/ORL|Philadelphia:76ers/PHI/Sixers|Phoenix:Suns/PHX|Portland:Trail Blazers/POR/Blazers|Sacramento:Kings/SAC|San Antonio:Spurs/SAS|Toronto:Raptors/TOR|Utah:Jazz/UTA|Washington:Wizards/WAS', true);
register('baseball', 'MLB', 'Arizona:Diamondbacks/ARI/Dbacks|Atlanta:Braves/ATL|Baltimore:Orioles/BAL|Boston:Red Sox/BOS|Chicago:Cubs/CHC|Chicago:White Sox/CWS|Cincinnati:Reds/CIN|Cleveland:Guardians/CLE|Colorado:Rockies/COL|Detroit:Tigers/DET|Houston:Astros/HOU|Kansas City:Royals/KC|Los Angeles:Angels/LAA|Los Angeles:Dodgers/LAD|Miami:Marlins/MIA|Milwaukee:Brewers/MIL|Minnesota:Twins/MIN|New York:Mets/NYM|New York:Yankees/NYY|Athletics/Oakland Athletics/ATH|Philadelphia:Phillies/PHI|Pittsburgh:Pirates/PIT|San Diego:Padres/SD|San Francisco:Giants/SF|Seattle:Mariners/SEA|St Louis:Cardinals/STL|Tampa Bay:Rays/TB|Texas:Rangers/TEX|Toronto:Blue Jays/TOR/Jays|Washington:Nationals/WSH', true);
register('basketball','WNBA','Atlanta Dream|Chicago Sky|Connecticut Sun|Dallas Wings|Golden State Valkyries|Indiana Fever|Las Vegas Aces|Los Angeles Sparks|Minnesota Lynx|New York Liberty|Phoenix Mercury|Seattle Storm|Washington Mystics|Toronto Tempo|Portland Fire');
register('hockey','PWHL','Toronto Sceptres|Ottawa Charge|Montreal Victoire|Boston Fleet|New York Sirens|Minnesota Frost|Seattle Torrent|Vancouver Goldeneyes');
register('football','CFL','BC Lions|Calgary Stampeders|Edmonton Elks|Hamilton Tiger Cats|Montreal Alouettes|Ottawa Redblacks|Saskatchewan Roughriders|Toronto Argonauts|Winnipeg Blue Bombers');
register('football','UFL','Birmingham Stallions|DC Defenders|St Louis Battlehawks|Houston Gamblers');
register('hockey','AHL','Toronto Marlies|Laval Rocket|Belleville Senators|Hershey Bears|Manitoba Moose|Abbotsford Canucks|Rochester Americans|Providence Bruins|Grand Rapids Griffins|Cleveland Monsters|Calgary Wranglers|Coachella Valley Firebirds');
register('hockey','CHL','London Knights|Oshawa Generals|Windsor Spitfires|Kitchener Rangers|Halifax Mooseheads|Quebec Remparts|Kelowna Rockets|Portland Winterhawks');
register('hockey','KHL','SKA Saint Petersburg|CSKA Moscow|Ak Bars Kazan|Avangard Omsk|Metallurg Magnitogorsk|Lokomotiv Yaroslavl');
register('hockey','DEL','Eisbaren Berlin|Adler Mannheim|Kolner Haie|Red Bull Munich|ERC Ingolstadt');
register('basketball','EuroLeague','Fenerbahce Beko|Anadolu Efes|Zalgiris Kaunas|Baskonia|Olimpia Milano|Virtus Bologna|Maccabi Tel Aviv');
register('baseball','NPB','Yomiuri Giants|Hanshin Tigers|Chunichi Dragons|Hiroshima Toyo Carp|Yakult Swallows|Yokohama DeNA BayStars|SoftBank Hawks|Orix Buffaloes|Seibu Lions|Nippon Ham Fighters|Rakuten Eagles|Chiba Lotte Marines');
register('baseball','KBO','Doosan Bears|LG Twins|Kia Tigers|KT Wiz|Samsung Lions|Hanwha Eagles|SSG Landers|NC Dinos|Lotte Giants|Kiwoom Heroes');
register('baseball','MiLB','Buffalo Bisons|Durham Bulls|Worcester Red Sox|Norfolk Tides|Toledo Mud Hens|Syracuse Mets|Las Vegas Aviators');
register('soccer','','Manchester United/Man Utd/Man United|Manchester City/Man City|Liverpool FC|Arsenal/Arsenal FC|Chelsea FC|Tottenham Hotspur|Newcastle United|Aston Villa|West Ham United|Brighton and Hove Albion|Everton FC|Real Madrid|FC Barcelona/Barca|Atletico Madrid|Sevilla FC|FC Andorra|Cadiz CF|Bayern Munich/Bayern Munchen|Borussia Dortmund/BVB|Bayer Leverkusen|Paris Saint Germain/PSG|Olympique Marseille/Marseille|Olympique Lyonnais|AC Milan|Inter Milan/Internazionale|Juventus|AS Roma|Napoli|Benfica|Sporting CP|FC Porto|Ajax Amsterdam|PSV Eindhoven|Feyenoord|Celtic FC|Rangers FC|Inter Miami|Toronto FC|Vancouver Whitecaps|LA Galaxy|Los Angeles FC/LAFC|Seattle Sounders|Club America|Chivas Guadalajara|Boca Juniors|River Plate|Flamengo|Palmeiras|Santos FC|Corinthians|Al Hilal|Al Nassr|Urawa Red Diamonds|Kashima Antlers|Mamelodi Sundowns|Kaizer Chiefs|Melbourne Victory|Sydney FC');
register('rugby','United Rugby Championship','Leinster|Munster|Ulster|Connacht|Glasgow Warriors|Edinburgh Rugby|Cardiff Rugby|Scarlets|Ospreys|Benetton Rugby|Zebre Parma|DHL Stormers');
register('rugby','Premiership Rugby','Bath Rugby|Bristol Bears|Exeter Chiefs|Gloucester Rugby|Harlequins|Leicester Tigers|Northampton Saints|Sale Sharks|Saracens');
register('rugby','Super Rugby','ACT Brumbies|Queensland Reds|NSW Waratahs|Crusaders|Hurricanes|Highlanders|Fijian Drua');
register('rugby','NRL','Brisbane Broncos|Melbourne Storm|Penrith Panthers|Sydney Roosters|South Sydney Rabbitohs|Canberra Raiders|New Zealand Warriors');
register('cricket','IPL','Chennai Super Kings/CSK|Mumbai Indians/MI|Royal Challengers Bengaluru/RCB|Kolkata Knight Riders/KKR|Delhi Capitals|Punjab Kings|Rajasthan Royals|Sunrisers Hyderabad|Gujarat Titans|Lucknow Super Giants');
register('cricket','BBL','Sydney Thunder|Sydney Sixers|Perth Scorchers|Adelaide Strikers|Melbourne Renegades|Melbourne Stars|Brisbane Heat|Hobart Hurricanes');
register('lacrosse','NLL','Buffalo Bandits|Toronto Rock|Halifax Thunderbirds|Calgary Roughnecks|Colorado Mammoth|Vancouver Warriors|Saskatchewan Rush|Georgia Swarm');
register('lacrosse','PLL','Boston Cannons|Utah Archers|Maryland Whipsnakes|Denver Outlaws|New York Atlas|Carolina Chaos|Philadelphia Waterdogs|California Redwoods');
register('other','Handball','SC Magdeburg|THW Kiel|Fuchse Berlin|SG Flensburg Handewitt|Hannover Burgdorf|Rhein Neckar Lowen|Gorenje|Celje|TVB Stuttgart|HC Erlangen|HSG Wetzlar|Bergischer HC|TBV Lemgo Lippe|ThSV Eisenach');
register('volleyball','','Berlin Recycling Volleys|VfB Friedrichshafen|SVG Luneburg|FT 1844 Freiburg|Rote Raben Vilsbiburg|TSV Flacht|Rzeszow|Barkom|Sir Safety Perugia|Trentino Volley');

export function matchTeams(a, b, sport, league, context = false) {
  if (!a || !b) return;
  const matches = [];
  for (const left of aliases.get(normalize(a)) || []) {
    for (const right of aliases.get(normalize(b)) || []) {
      const x = left.team, y = right.team;
      if (x === y || x.sport !== y.sport || x.league !== y.league) continue;
      if (sport && sport !== 'other' && sport !== x.sport) continue;
      const scoped = league && normalize(league) === normalize(x.league);
      if (!context && !scoped && left.contextual && right.contextual) continue;
      matches.push({ sport: x.sport, league: x.league, teamA: x.name, teamB: y.name,
        contextual: left.contextual || right.contextual });
    }
  }
  if (matches.length === 1) return matches[0];
}

export function teamKeys(label, sport, league) {
  const key = normalize(label);
  return new Set([key, ...(aliases.get(key) || []).filter(({team}) =>
    (sport === 'other' || !sport || team.sport === sport) &&
    (!league || !team.league || normalize(team.league) === normalize(league)))
    .map(({team}) => normalize(team.name))]);
}
