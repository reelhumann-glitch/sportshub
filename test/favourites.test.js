import test from 'node:test';
import assert from 'node:assert/strict';
import { preferences, favouriteGames } from '../src/favourites.js';
import { teams } from '../src/team-index.js';

const ids = ['nfl-buffalo-bills'];
const game = {sport:'football',competition:'NFL',teamA:'Buffalo Bills',teamB:'Kansas City Chiefs',start:1000000};
test('team IDs are unique and selections are validated',()=>{
  assert.equal(new Set(teams.map(t=>t.id)).size,teams.length);
  assert.throws(()=>preferences({ids:['invalid']}));
  assert.throws(()=>preferences({ids,live:false,upcoming:false}));
  assert.deepEqual(preferences(ids[0]+','+ids[0]).ids,ids);
});
test('favourites put live games first, deduplicate and sort upcoming games',()=>{
  const next = {...game,teamB:'Miami Dolphins',start:3000000};
  const later = {...game,teamB:'New York Jets',start:4000000};
  const unrelated = {...game,teamA:'Baltimore Ravens'};
  assert.deepEqual(favouriteGames(preferences({ids}),[],[game,unrelated],[later,{...game},next]),[game,next,later]);
  assert.deepEqual(favouriteGames(preferences({ids,live:false}),[],[game],[next]),[next]);
  const rows = [{sport:'hockey',id:'sport_hockey'}];
  assert.deepEqual(favouriteGames(preferences({ids,includeHidden:false}),rows,[game],[]),[]);
  assert.deepEqual(favouriteGames(preferences({ids,includeHidden:true}),rows,[game],[]),[game]);
});
