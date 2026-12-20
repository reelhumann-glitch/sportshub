import { teamPicker } from './favourites.js?v=1.0.0';
let picker;
const timeZonePicker = document.querySelector('#time-zone');
const availableZones = Intl.supportedValuesOf?.('timeZone') ?? ['America/Los_Angeles', 'Europe/London', 'Asia/Riyadh', 'Asia/Tokyo', 'Australia/Sydney'];
function addTimeZone(zone) {
  if ([...timeZonePicker.options].some(option => option.value === zone)) return;
  const option = document.createElement('option');
  option.value = zone;
  option.textContent = zone.replaceAll('_', ' ');
  timeZonePicker.append(option);
}
for (const zone of ['UTC', ...availableZones]) addTimeZone(zone);

const resolutionPicker = document.querySelector('#minimum-resolution');
const keepUnknownResolution = document.querySelector('#keep-unknown-resolution');
const syncResolution = () => { keepUnknownResolution.disabled = resolutionPicker.value === '0'; };
resolutionPicker.addEventListener('change', syncResolution);
syncResolution();
const clockFormatPicker = document.querySelector('#clock-format');
const form = document.querySelector('#profile');
const rowList = document.querySelector('#catalogs');
const manifest = document.querySelector('#manifest');
const save = document.querySelector('#save');
const remove = document.querySelector('#remove');
const result = document.querySelector('#result');
const status = document.querySelector('#status');
const manageBlock = document.querySelector('#manage-block');
const languageModes = [...form.elements.namedItem('language-mode')];
const languageOptions = document.querySelector('#language-options');
const languageList = document.querySelector('#language-list');
let manageToken = new URLSearchParams(location.hash.slice(1)).get('manage');
if (manageToken) document.querySelector('#getting-started').hidden = true;

function announce(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

async function api(path, method = 'GET', data) {
  const headers = {};
  if (manageToken) headers.Authorization = 'Bearer ' + manageToken;
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { method, headers, body: data ? JSON.stringify(data) : undefined });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Sport-O-Hub could not complete the request.');
  return body;
}

function showLinks(profile) {
  document.querySelector('#install-link').value = profile.installUrl;
  document.querySelector('#manage-link').value = profile.manageUrl || location.href;
  result.hidden = false;
}

function showManageMode() {
  manifest.required = false;
  manifest.placeholder = 'Paste a new manifest URL to replace the current one';
  document.querySelector('#manifest-help').textContent = 'Leave this blank to keep your current AIOStreams link.';
  save.textContent = 'Save changes';
  remove.hidden = false;
}

function renderRows(rows, active) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.group)) {
      const field = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = row.group;
      field.append(legend);
      rowList.append(field);
      groups.set(row.group, field);
    }
    const label = document.createElement('label');
    const choice = document.createElement('input');
    choice.type = 'checkbox';
    choice.name = 'catalog';
    choice.value = row.id;
    choice.checked = active.has(row.id);
    label.append(choice, document.createTextNode(row.name));
    groups.get(row.group).append(label);
  }
}

function toggleLanguageOptions() {
  languageOptions.hidden = form.elements.namedItem('language-mode').value !== 'selected';
}

function renderLanguages(languages, preference) {
  const mode = languageModes.find(input => input.value === preference);
  (mode || languageModes.find(input => input.value === 'selected')).checked = true;
  const selected = new Set(preference.split(','));
  for (const { code, label: name } of languages) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'stream-language';
    input.value = code;
    input.checked = selected.has(code);
    label.append(input, document.createTextNode(name));
    languageList.append(label);
  }
  form.elements.namedItem('include-unknown').checked = selected.has('unknown');
  toggleLanguageOptions();
}

for (const mode of languageModes) mode.addEventListener('change', toggleLanguageOptions);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!picker?.valid()) { document.querySelector('#favourites').open = true; return announce('Check your Favourites display options.', true); }
  const formData = new FormData(form);
  const catalogs = formData.getAll('catalog');
  if (!catalogs.length) return announce('Select at least one catalog.', true);
  let streamLanguages = formData.get('language-mode');
  if (streamLanguages === 'selected') {
    const selected = formData.getAll('stream-language');
    if (!selected.length) return announce('Select at least one stream language.', true);
    if (formData.has('include-unknown')) selected.push('unknown');
    streamLanguages = selected.join(',');
  }
  save.disabled = true;
  remove.disabled = true;
  announce(manageToken ? 'Saving your profile…' : 'Checking your AIOStreams link…');
  try {
    const profile = await api('/api/profile', manageToken ? 'PUT' : 'POST', {
      favourites: picker.value(), hideEmpty: document.querySelector("#hide-empty").checked,
      hideCollege: document.querySelector("#hide-college").checked,
      manifestUrl: manifest.value.trim(), catalogs, streamLanguages, timeZone: timeZonePicker.value, clockFormat: clockFormatPicker.value,
      streamResolution: resolutionPicker.value + (!keepUnknownResolution.disabled && keepUnknownResolution.checked ? ',unknown' : '')
    });
    if (profile.manageUrl) {
      const hash = new URL(profile.manageUrl).hash;
      history.replaceState(null, '', hash);
      manageToken = new URLSearchParams(hash.slice(1)).get('manage');
      showManageMode();
    }
    manifest.value = '';
    showLinks(profile);
    announce('Your settings are saved.');
  } catch (error) {
    announce(error.message, true);
  } finally {
    save.disabled = false;
    remove.disabled = false;
  }
});

remove.addEventListener('click', async () => {
  if (!window.confirm('Delete this profile? Its Nuvio link will stop working.')) return;
  save.disabled = true;
  remove.disabled = true;
  try {
    await api('/api/profile', 'DELETE');
    history.replaceState(null, '', '/');
    manageToken = null;
    result.hidden = true;
    form.hidden = true;
    document.querySelector('#install-link').value = '';
    document.querySelector('#manage-link').value = '';
    announce('Profile deleted. Open the setup page again to create a new profile.');
  } catch (error) {
    announce(error.message, true);
    save.disabled = false;
    remove.disabled = false;
  }
});

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const field = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(field.value);
      announce('Link copied.');
    } catch {
      field.select();
      announce('Select and copy the link.');
    }
  });
}

try {
  const [rows, languages, teams] = await Promise.all([api('/api/catalogs'), api('/api/languages'), api('/api/teams')]);
  let saved = {};
  if (manageToken) {
    const profile = saved = await api('/api/profile');
    showManageMode();
    showLinks(profile);
    renderRows(rows, new Set(profile.catalogs));
    renderLanguages(languages, profile.streamLanguages || 'preferred');
    addTimeZone(profile.timeZone || 'America/New_York');
    timeZonePicker.value = profile.timeZone || 'America/New_York';
    clockFormatPicker.value = profile.clockFormat || '12';
    const [minimum, unknown] = (profile.streamResolution || '0').split(',');
    resolutionPicker.value = minimum;
    keepUnknownResolution.checked = minimum === '0' || unknown === 'unknown';
    syncResolution();
  } else {
    renderRows(rows, new Set(['live_now', 'upcoming_today']));
    renderLanguages(languages, 'preferred');
  }
  picker = teamPicker(document.querySelector('#favourites'), teams, saved.favourites);
  document.querySelector('#hide-empty').checked = !!saved.hideEmpty;
  document.querySelector('#hide-college').checked = !!saved.hideCollege;
  save.disabled = false;
} catch (error) {
  manageBlock.hidden = true;
  announce(error.message, true);
}
