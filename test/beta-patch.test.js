import test from 'node:test';
import assert from 'node:assert/strict';
import addon,{makeId,parseId} from '../src/index.js';
import {prepareSchedule,scheduledEvents} from '../src/event-matching.js';
import {favouriteGames,preferences} from '../src/favourites.js';
import {teams} from '../src/team-index.js';
import {backgroundInputs} from '../src/fixtures.js';
import {providerListings,liveCatalogEvents} from '../src/live-catalog.js';
const ids = ['soccer-chelsea-fc',...teams.slice(0,9).map(team=>team.id)];
const settings = preferences({ids,hideEmpty:false});
const game={sport:'soccer',teamA:'Fulham',teamB:'Chelsea',competition:'English Premier League'};
const env={SPORTHUB_HOSTED:true,SPORTHUB_CATALOG_FIRST:'true',SPORTHUB_POSTED_SCHEDULES:'false',
  SPORTHUB_CATALOGS:'live_now,league_nfl',SPORTHUB_FAVOURITES:settings};
test('Chelsea matches short, canonical and original names independently, never across sports',()=>{
  for(const e of [game,{...game,teamB:'Chelsea FC'},{...game,teamB:'CFC',raw:{team2:{name:'Chelsea'}}},
    {...game,teamB:'CFC',originalTeams:['Chelsea']}]){
    assert.deepEqual(favouriteGames(settings,[{sport:'football'}],[e],[]),[e]);
  }
  assert.deepEqual(favouriteGames(settings,[],[{...game,sport:'basketball'}],[]),[]);
  assert.deepEqual(favouriteGames({...settings,includeHidden:false},[{sport:'football'}],[game],[]),[]);
});
test('release manifest version and non-playable empty favourites card',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({events:[]}));
  const get=async(path,options=env)=>(await addon.fetch(new Request('https://hub.test/'+path+'.json'),options)).json();
  const manifest=await get('manifest');
  assert.equal(manifest.version,'1.0.1');
  assert.equal(manifest.catalogs[0].id,'favourites');
  assert.equal((await get('manifest',{})).version,'1.0.1');
  const {metas}=await get('catalog/tv/favourites');
  assert.equal(metas[0].name,'No favourite games today');
  assert.equal(metas[0].releaseInfo,metas[0].name);
  assert.equal((await get('stream/tv/'+metas[0].id)).streams.length,0);
  const hidden=await get('manifest',{...env,SPORTHUB_FAVOURITES:{...settings,hideEmpty:true}});
  assert.ok(!hidden.catalogs.some(row=>row.id==='favourites'));
});
test('processed boards preserve playable IDs across rows and separate upstream generations',async t=>{
  const store=new Map();
  const cache={match:async k=>store.get(k.url)?.clone(),put:async(k,v)=>store.set(k.url,v.clone())};
  const now=Date.now();
  const schedule={revision:crypto.randomUUID(),fixtures:[],isUpcoming:()=>false,formatTime:()=>''};
  const config={...env,NUVIO_MANIFEST_URL:'https://a.test/manifest.json'};
  let scans=0;
  t.mock.method(globalThis,'fetch',async url=>{
    scans++;
    return Response.json({metas:[{name:'LIVE: Chelsea vs Fulham',league:'English Premier League',sport:'soccer',genres:['Soccer'],id:'game-'+new URL(url).hostname}]});
  });
  const load=async(config,rows=[])=>{
    const options={origin:'https://hub.test',cache};
    options.listings=providerListings(config,options);
    return liveCatalogEvents(schedule,config,rows,options,now);
  };
  const first=await load(config);
  assert.equal(first.length,1);
  const second=await load(config,[{id:'league_nfl',sport:'football'}]);
  assert.equal(scans,1);
  assert.equal(makeId(first[0]),makeId(second[0]));
  assert.equal(parseId(makeId(second[0])).sources[0].id,'game-a.test');
  assert.equal([...store.keys()].filter(k=>k.includes('/boards/')).length,1);
  const other=await load({...config,NUVIO_MANIFEST_URL:'https://b.test/manifest.json'});
  assert.equal(parseId(makeId(other[0])).sources[0].id,'game-b.test');
  assert.equal(scans,2);
  assert.ok(![...store.keys()].some(k=>k.includes('//a.test')||k.includes('//b.test')));
});
test('cached fixtures recheck kickoff and ten-minute expiry',async t=>{
  const now=Date.now();
  const fixtures=[{...game,id:'1',start:now,status:'Live',category:'Soccer',provider:'espn'}];
  const schedule={revision:'test-timing',fixtures,classification:prepareSchedule(fixtures),isUpcoming:()=>false,formatTime:()=>''};
  const get=when=>scheduledEvents(schedule,{id:'live_now'},env,[],when);
  assert.equal(get(now-1).length,0);
  assert.equal(get(now).length,1);
  assert.equal((await liveCatalogEvents(schedule,env,[],{listings:[]},now))[0].pendingStream,true);
  t.mock.method(Date,'now',()=>now+600000);
  assert.equal((await liveCatalogEvents(schedule,env,[],{listings:[]},now+600000)).length,0);
});
test('background key drops time and names but keeps badge, league and sport differences',()=>{
  assert.deepEqual(backgroundInputs(game),backgroundInputs({...game,teamA:'Opponent',timeLabel:'10:30'}));
  for (const changes of [{competition:'Bundesliga'},{sport:'hockey'},{badgeA:'https://a.espncdn.com/i/teamlogos/soccer/500/1.png'}])
    assert.notDeepEqual(backgroundInputs(game),backgroundInputs({...game,...changes}));
});
