const teamSports = new Set(['basketball', 'hockey', 'baseball', 'football', 'soccer']);
const placeholder = /\b(?:official film|documentary|replays?|highlights?|countdown|(?:game|match|event|stream) (?:is )?starting soon|please stand by|promo(?:tional)? video)\b/i;

export function matchMode(env) {
  const value = env.SPORTHUB_MATCH_MODE?.toLowerCase();
  return ['strict', 'balanced', 'relaxed'].includes(value) ? value : 'relaxed';
}

export function junk(event) {
  return placeholder.test(event.name) || /^(?:nba|nhl|mlb|nfl|ufc|wwe|aew|sports|live sports)(?: tv| live| hd)?$/i.test(event.name?.trim());
}

// Only count providers with a usable response. Mirrors from the same addon
// contribute once. Generic channel links cannot corroborate each other.
export function confidence(event, working, live, window, now) {
  if (!working.length || junk(event) || /^(yes|true|1)$/i.test(event.postponed)
      || /^(?:finished|completed|ended|final|ft|postponed|cancelled|canceled|stale)$/i.test(event.status)
      || event.start > now || event.end <= now) return -Infinity;
  const scheduled = window?.start <= now && now < window.end;
  const dedicated = working.filter(record => !record.channelOnly);
  const providers = new Set(dedicated.map(record => record.source.provider));
  const verified = working.some(record => record.verifiedUntil > now);
  const matchup = Boolean(event.teamA && event.teamB && event.teamA !== event.teamB);
  const identified = matchup || ((live || scheduled) && Boolean(event.name));
  const competition = Boolean(event.competition && event.sport !== 'other') || live || scheduled;
  return (live ? 50 : 0) + (scheduled ? 35 : 0) + (providers.size >= 2 ? 25 : 0)
    + (verified ? 25 : 0) + (identified ? 15 : 0) + (competition ? 10 : 0)
    - (!dedicated.length && !live && !scheduled ? 40 : 0)
    - (!identified && !event.start ? 25 : 0);
}

export function confirmed(mode, event, working, live, window, now) {
  if (mode === 'relaxed') return working.length > 0;
  if (mode === 'strict' && teamSports.has(event.sport) && !live) return false;
  return confidence(event, working, live, window, now) >= (mode === 'strict' ? 60 : 40);
}

export function needsScoreboard(event) {
  return teamSports.has(event.sport);
}
