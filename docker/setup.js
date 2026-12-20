import {teams} from './team-index.js';
import {languages} from './languages.js';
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

const result = document.querySelector('#result');
const status = document.querySelector('#status');

const languageModes = [...form.elements.namedItem('language-mode')];
const languageOptions = document.querySelector('#language-options');
const languageList = document.querySelector('#language-list');
function announce(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

async function api(data) {
  const response = await fetch('/settings',data ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {});
  const body = await response.json();
  if(!response.ok) throw Error(body.error || 'Unable to load settings');
  return body;
}
function showLink(url) {
  manifest.required = false;
  manifest.placeholder = 'Leave blank to keep your current manifest';
  document.querySelector('#manifest-help').textContent = 'Only enter a link to replace your current manifest.';
  document.querySelector('#install-link').value = url;
  result.hidden = false;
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
  announce('Saving settings…');
  try {
    const profile = await api({
      favourites: picker.value(), hideEmpty: document.querySelector("#hide-empty").checked,
      hideCollege: document.querySelector("#hide-college").checked,
      manifestUrl: manifest.value.trim(), catalogs, streamLanguages, timeZone: timeZonePicker.value, clockFormat: clockFormatPicker.value,
      streamResolution: resolutionPicker.value + (!keepUnknownResolution.disabled && keepUnknownResolution.checked ? ',unknown' : '')
    });
    manifest.value = '';
    showLink(profile.installUrl);
    announce('Settings saved. Refresh the add-on to see changed rows.');
  } catch(error) { announce(error.message,true); }
  finally { save.disabled=false; }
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
  const {rows,settings:saved,installUrl,zone}=await api();
  if (installUrl) showLink(installUrl);
  renderRows(rows,new Set(saved.catalogs || ['live_now','upcoming_today']));
  renderLanguages(languages.map(([code,label])=>({code,label})),saved.streamLanguages || 'preferred');
  addTimeZone(saved.timeZone || zone);
  timeZonePicker.value = saved.timeZone || zone;
  clockFormatPicker.value = saved.clockFormat || '12';
  const [minimum, unknown] = (saved.streamResolution || '0').split(',');
  resolutionPicker.value = minimum;
  keepUnknownResolution.checked = minimum === '0' || unknown === 'unknown';
  syncResolution();
  picker = teamPicker(document.querySelector('#favourites'), teams, saved.favourites);
  document.querySelector('#hide-empty').checked = !!saved.hideEmpty;
  document.querySelector('#hide-college').checked = !!saved.hideCollege;
  save.disabled = false;
} catch (error) {
  announce(error.message,true);
}
