import test from 'node:test';
import assert from 'node:assert/strict';
import { matchTeams } from '../src/team-index.js';
import { recognizeListings, languageHint } from '../src/recognition.js';
import { eventFrom, mergeEvents } from '../src/event-matching.js';
import { enabledCatalogs, catalogs } from '../docs/catalogs.js';
import worker from '../src/index.js';
import { liveCatalogEvents } from '../src/live-catalog.js';

const card = (teamA, teamB, provider='PP') => ({ teamA, teamB, provider, sport:'other',
  name: teamA+' vs '+teamB, eligible:true, sourceIds:[{ provider, id:'one' }] });

test('a provider-listed NFL matchup bridges delayed status only after kickoff', async t => {
  const start = Date.now();
  let clock = start;
  t.mock.method(Date, 'now', () => clock);
  const game = {id:'nfl-example', category:'American Football', competition:'NFL',
    teamA:'Kansas City Chiefs',teamB:'Buffalo Bills', start, status:'scheduled'};
  const listings = [card('Bills','Chiefs')];
  const run = (items, status='scheduled') => liveCatalogEvents({
    fixtures:[{...game,status}], formatTime:()=>'', isUpcoming: f=> f.start > clock
  },{ SPORTHUB_CATALOG_FIRST:'true', SPORTHUB_PERSONAL_ROWS:'true' },[],{listings:items},clock);
  clock--;
  assert.deepEqual(await run(listings),[]);
  clock++;
  assert.deepEqual(await run([]),[]);
  assert.deepEqual(await run(listings,'finished'),[]);
  assert.deepEqual(await run(listings,'postponed'),[]);
  const [live] = await run(listings);
  assert.equal(live.upcoming,false);
  assert.equal(live.sourceIds.length,1);
  assert.equal(live.competition,'NFL');
});

test('team pairs reject unscoped city codes and cross-league collisions', () => {
  assert.equal(eventFrom({ id:'a', name:'LIVE: #23 West Virginia vs UCF' }, 'NUVIO', false).sportLabel,'College Sports');
  assert.equal(eventFrom({ id:'b', name:'LIVE: Colorado vs Unknown' }, 'NUVIO', false).sportLabel,undefined);
  for (const [a,b,competition] of [['Stars','Jets','NHL'],['Leafs','Habs','NHL'],['Chiefs','Bills','NFL'],
    ['Yankees','Red Sox','MLB'],['Lakers','Celtics','NBA'],['Chennai Super Kings','Mumbai Indians','IPL'],
    ['Buffalo Bandits','Toronto Rock','NLL'],['Toronto Sceptres','Montreal Victoire','PWHL']])
    assert.equal(matchTeams(a,b)?.league, competition);
  assert.equal(matchTeams('Man Utd','Arsenal').sport,'soccer');
  assert.equal(matchTeams('TOR','BOS'),undefined);
  assert.equal(matchTeams('Giants','Cardinals'),undefined);
  assert.equal(matchTeams('France','Germany'),undefined);
  assert.equal(matchTeams('TOR','BOS','hockey','NHL').league,'NHL');
});

test('use existing schedule only when it resolves an ambiguous pair uniquely', () => {
  const now = Date.now();
  const event = card('BOS','TOR');
  const nhl = {sport:'hockey',competition:'NHL',teamA:'Toronto Maple Leafs',teamB:'Boston Bruins',start:now};
  const nba = {sport:'basketball',competition:'NBA',teamA:'Toronto Raptors',teamB:'Boston Celtics',start:now};
  const [known] = recognizeListings([event],[nhl],now);
  assert.equal(known.teamA,'Boston Bruins');
  assert.equal(known.evidence,'scoreboard');
  assert.equal(recognizeListings([event],[nhl,nba],now)[0].sport,'other');
  assert.equal(recognizeListings([event],[{...nhl,status:'stale'}],now)[0].sport,'other');
});

test('three providers merge reversed aliases and retain distinct references', () => {
  const events = recognizeListings([card('Stars','Jets'),card('Winnipeg','Dallas','NUVIO'),
    {...card('Dallas Stars','Winnipeg Jets','CNC'),sport:'hockey',competition:'NHL'}],[],Date.now());
  const merged = mergeEvents(events);
  assert.equal(merged.length,1);
  assert.equal(merged[0].sourceIds.length,3);
  assert.equal(merged[0].competition,'NHL');
});

test('multilingual and provider metadata recognition avoids misleading substrings', () => {
  for(const [word, sport] of [['Fußball','soccer'],['Piłka nożna','soccer'],['Fútbol','soccer'],
    ['Futebol','soccer'],['Calcio','soccer'],['Voetbal','soccer'],['Håndbold','Handball'],
    ['Handboll','Handball'],['Fotball','soccer'],['Jääkiekko','hockey'],['Futbol','soccer'],
    ['Tennis de table','Table Tennis'],['Baloncesto','basketball'],['Pallavolo','volleyball'],
    ['Salibandy','Floorball'],['Käsipallo','Handball'],['Skispringen','Ski Jumping']]) {
    const hint = languageHint(word);
    assert.equal(hint?.label || hint?.sport,sport,word);
  }
  const game = field => eventFrom({id:'nuvio_sport_1',name:'LIVE: One vs Two',...field},'NUVIO',false);
  assert.equal(game({poster:'https://host.test/photo?league=NHL'}).competition,'NHL');
  assert.equal(game({team1:{logo:'https://host.test/teamlogos/nba/500/logo.png'}}).sport,'basketball');
  assert.equal(game({metadata:{sport:'Tischtennis'}}).sportLabel,'Table Tennis');
  assert.equal(game({channelName:'Hentbol'}).sportLabel,'Handball');
});

test('detail rows can be enabled individually without selecting new upstream sports', () => {
  const rows = catalogs.filter(c => c.id === 'sport_other');
  const custom = enabledCatalogs('sport_other,sport_esports,sport_floorball');
  assert.deepEqual(custom.map(r=>r.id),['sport_other','sport_floorball','sport_esports']);
  assert.deepEqual(custom[0].excludeDetails,['Floorball','Esports']);
  assert.equal(enabledCatalogs('sport_other').length,1);
});

test('on-demand report contains only aggregate data and public unresolved names', async t => {
  const requests = [];
  t.mock.method(globalThis,'fetch',async input=>{
    const url = new URL(input);
    requests.push(url.pathname);
    if(url.hostname !== 'source.test') return Response.json({events:[]});
    return Response.json({metas:['Stars vs Jets','Unknown A vs Unknown B','PSG vs Marseille'].map((name,i)=>
      ({id:'private-id-'+i,name:'LIVE: '+name}))});
  });
  const response = await worker.fetch(new Request('https://personal.test/diagnostics/recognition.json'),{
    SPORTHUB_CATALOG_FIRST:'true',SPORTHUB_PERSONAL_ROWS:'true',NUVIO_MANIFEST_URL:'https://source.test/manifest.json'
  });
  const data = await response.json();
  assert.equal(data.providerListings,3);
  assert.equal(data.excludedSportListings,0);
  assert.deepEqual(data.unresolved,['Unknown A vs Unknown B']);
  assert.equal(data.recognitionPercent,66.7);
  assert.ok(!JSON.stringify(data).includes('private-id'));
  assert.ok(!requests.some(p=>p.includes('/stream/')));
});
