import { languages } from '../docs/languages.js';

const fields = ['language', 'lang', 'audioLanguage', 'audio_language', 'audioLang', 'audio_lang', 'languages', 'audioLanguages', 'audio_languages'];
const locales = ['audioLocale', 'audio_locale', 'locale'];
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const codeByAlias = new Map();
const labelByCode = new Map();
const names = new Map();
for (const [code, label, aliases] of languages) {
  labelByCode.set(code, label);
  names.set(normalize(label), code);
  for (const alias of aliases.split(' ').filter(word => word.length > 2)) names.set(normalize(alias), code);
  for (const alias of [code, label, ...aliases.split(' ')]) codeByAlias.set(normalize(alias), code);
}
const englishBroadcaster = /\b(sky sports|espn(?! deportes)|tnt sports|fox sports|nbc sports|cbs sports|sportsnet|tsn|willow(?: sports)?|bbc sport|itv sport|premier sports|bt sport)\b/i;

function values(value) {
  if (Array.isArray(value)) return value.flatMap(values);
  if (value && typeof value === 'object') return ['code', 'name', 'language', 'lang', 'value', 'locale'].flatMap(key => values(value[key]));
  return normalize(value).match(/[\p{L}]{2,}(?:[-_][a-z0-9]{2,8})*/gu) || [];
}

export function classifyLanguage(stream) {
  const label = normalize([stream?.name, stream?.title, stream?.description].filter(Boolean).join(' '))
    .replace(/https?:\/\/\S+/g, '');
  const codes = new Set();
  const add = token => {
    const code = codeByAlias.get(token.split(/[-_]/)[0]);
    if (code) codes.add(code);
  };
  for (const token of fields.flatMap(field => values(stream?.[field]))) add(token);
  if (!codes.size) for (const token of locales.flatMap(field => values(stream?.[field]))) add(token);
  if (!codes.size) {
    const text = label.replace(/\b(?:audio(?: language)?|language|lang)\s*:\s*([a-z]{2,3}(?:[-_][a-z0-9]{2,8})*)\b/g,
      (match, token) => { if (codeByAlias.has(token.split(/[-_]/)[0])) { add(token); return ' '; } return match; })
      .replace(/\b([a-z]{2,3}(?:[-_][a-z]{4})?[-_](?:[a-z]{2}|\d{3}))\b/g,
        (match, token) => { if (labelByCode.has(token.split(/[-_]/)[0])) { add(token); return ' '; } return match; });
    for (const word of text.match(/[\p{L}]{3,}/gu) || []) if (names.has(word)) codes.add(names.get(word));
    // Bare UK and BR tags identify markets, not Ukrainian or Portuguese audio.
    if (!codes.size) for (const [, marker] of text.matchAll(/[\[(]([a-z]{2})[\])]/g)) if (!['uk', 'br'].includes(marker)) add(marker);
    const otherMarket = /\b(?:brasil|brazil|deportes|latam)\b|[\[(]br[\])]|🇧🇷/i;
    if (!codes.size && !otherMarket.test(label) && englishBroadcaster.test(label)) codes.add('en');
  }
  const list = [...codes];
  return {
    codes: list,
    language: list.length === 1 && list[0] === 'en' ? 'english' : list.length ? 'other' : 'unknown',
    languageLabel: list.length ? list.map(code => labelByCode.get(code)).join(' / ') : 'Language unverified'
  };
}

export function streamLanguageAllowed({ codes, language }, preference = '') {
  const selected = new Set(String(preference).toLowerCase().split(',').map(value => value.trim()).filter(Boolean));
  if (!selected.size || selected.has('preferred') || selected.has('any')) return true;
  if (selected.has('english')) selected.add('en');
  return codes.some(code => selected.has(code)) || (language === 'unknown' && selected.has('unknown'));
}
