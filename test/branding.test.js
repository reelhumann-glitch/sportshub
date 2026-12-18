import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { manifest } from '../src/index.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('self-hosted setup and updates use SportsHub throughout', () => {
  for (const file of ['docs/index.html','docs/update.html','docs/wizard.js','docs/update.js','setup.mjs','aiostreams-template.json']) {
    const content = read(file);
    assert.doesNotMatch(content, /sport-o-hub/i);
    assert.match(content, /SportsHub/);
  }
  const guide = read('README.md').split('## SportsHub ')[1];
  assert.doesNotMatch(guide, /sport-o-hub/i);
  assert.equal(manifest().name, 'SportsHub');
});

test('hosted setup uses its own template with the same sports sources', () => {
  const page = decodeURIComponent(read('hosted/public/index.html'));
  assert.match(page, /Sport-O-Hub/);
  assert.doesNotMatch(page.replace(/https:[^"]+/g, ''), /SportsHub/);
  assert.equal(page.split('/main/hosted/aiostreams-template.json').length, 3);
  const own = JSON.parse(read('aiostreams-template.json'));
  const hosted = JSON.parse(read('hosted/aiostreams-template.json'));
  assert.equal(own.metadata.author, 'SportsHub');
  assert.equal(hosted.metadata.author, 'Sport-O-Hub');
  assert.notEqual(own.metadata.id, hosted.metadata.id);
  for (const key of ['name','id','author']) delete own.metadata[key], delete hosted.metadata[key];
  assert.deepEqual(hosted, own);
  assert.equal(manifest({ SPORTHUB_HOSTED: true }).name, 'Sport-O-Hub');
});
