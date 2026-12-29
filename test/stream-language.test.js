import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyLanguage, streamLanguageAllowed } from '../src/stream-language.js';

test('structured languages take priority and locale regions are not languages', () => {
  assert.deepEqual(classifyLanguage({ language: 'en-UK', title: 'French' }).codes, ['en']);
  assert.deepEqual(classifyLanguage({ audioLanguages: ['en','es'], locale: 'fr-FR' }).codes, ['en','es']);
  assert.deepEqual(classifyLanguage({ locale: 'pt-BR', title: 'ESPN Brasil' }).codes, ['pt']);
  assert.deepEqual(classifyLanguage({ title: 'French [UK]' }).codes, ['fr']);
  assert.deepEqual(classifyLanguage({ title: 'French [ES]' }).codes, ['fr']);
  assert.deepEqual(classifyLanguage({ title: 'Ukrainian [BR]' }).codes, ['uk']);
  assert.deepEqual(classifyLanguage({ title: 'en-UK' }).codes, ['en']);
});

test('international broadcaster labels do not imply English', () => {
  for (const title of ['ESPN Brasil', 'ESPN [BR]', 'ESPN Deportes', 'TNT Sports (Brazil)']) {
    assert.equal(streamLanguageAllowed(classifyLanguage({ title }), 'en'), false, title);
  }
  assert.equal(streamLanguageAllowed(classifyLanguage({ title: 'Sky Sports [UK]' }), 'en'), true);
});

test('three-letter language tags still name the audio', () => {
  for (const [title, code] of [['Feed ENG','en'],['[ITA] Feed 2','it'],['(FRA)','fr'],['ESP HD','es']])
    assert.deepEqual(classifyLanguage({ title }).codes, [code], title);
});
