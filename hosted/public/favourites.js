// Also served by the hosted wizard. Team selections stay in this page until save.
export function teamPicker(root, teams, initial = {}, changed = () => {}) {
  const chosen = new Set(initial.ids || []);
  const byId = new Map(teams.map(team => [team.id, team]));
  root.innerHTML = `
    <summary>⭐ Favourites <span class="fav-count"></span></summary>
    <p>Follow your teams in one row. Live games appear first, followed by today’s games in kickoff order. Select a team to get started.</p>
    <div class="fav-picks" aria-live="polite"></div>
    <label class="fav-search">Find a team or league
      <input type="search" placeholder="Try Leafs, Bills or NHL" autocomplete="off">
    </label>
    <div class="fav-groups"></div>
    <fieldset class="fav-settings"><legend>Favourites display</legend></fieldset>
    <p class="fav-error" role="alert" hidden>Choose live games, upcoming games, or both.</p>
    <p>If your player caches catalog rows, refresh its add-on manifest after changing your choices.</p>`;
  const groups = root.querySelector('.fav-groups');
  const picks = root.querySelector('.fav-picks');
  const search = root.querySelector('[type=search]');
  const controls = {};
  for (const [key, label] of Object.entries({live:'Show live games', upcoming:'Show upcoming games today',
    first:'Place Favourites first', hideEmpty:'Hide the row when empty',
    includeHidden:'Include favourites outside my selected sport rows'})) {
    const line = document.createElement('label');
    const input = controls[key] = document.createElement('input');
    input.type = 'checkbox';
    input.checked = key === 'includeHidden' && !chosen.size ? true : initial[key] ?? true;
    input.addEventListener('change', sync);
    line.append(input, document.createTextNode(' ' + label));
    root.querySelector('fieldset').append(line);
  }
  const value = () => ({ ids: [...chosen], ...Object.fromEntries(Object.entries(controls)
    .map(([key, input]) => [key, input.checked])) });
  function sync() {
    const data = value();
    root.querySelector('.fav-error').hidden = !chosen.size || data.live || data.upcoming;
    root.querySelector('.fav-count').textContent = chosen.size ? chosen.size + ' selected' : 'Optional';
    picks.replaceChildren();
    for (const id of chosen) {
      const team = byId.get(id);
      if (!team) continue;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = team.name + ' ×';
      remove.setAttribute('aria-label', 'Remove ' + team.name);
      remove.onclick = () => { chosen.delete(id); sync(); draw(); search.focus(); };
      picks.append(remove);
    }
    changed(data);
  }
  const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const sorted = [...teams].sort((a,b) => a.name.localeCompare(b.name));
  function draw() {
    const term = fold(search.value.trim());
    groups.replaceChildren();
    const lists = new Map();
    for (const team of sorted) {
      const league = team.league || team.sport[0].toUpperCase() + team.sport.slice(1);
      if (!fold([team.name, league, team.sport, ...team.aliases].join(' ')).includes(term)) continue;
      if (!lists.has(league)) lists.set(league, []);
      lists.get(league).push(team);
    }
    if (!lists.size) groups.textContent = 'No team found. Try another name or league.';
    for (const [league, entries] of [...lists].sort(([a],[b])=>a.localeCompare(b))) {
      const group = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = league + ' · ' + entries.length;
      group.append(title);
      group.open = Boolean(term);
      for (const team of entries) {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = chosen.has(team.id);
        box.onchange = () => { if (box.checked) chosen.add(team.id); else chosen.delete(team.id); sync(); };
        label.append(box, document.createTextNode(' ' + team.name));
        group.append(label);
      }
      groups.append(group);
    }
  }
  search.addEventListener('input', draw);
  search.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  draw();
  sync();
  return { value, valid: () => root.querySelector('.fav-error').hidden };
}
