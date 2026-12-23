'use strict';
// Spells of circle 5 and the level-9 sheet of the 2014 edition: cards, both import paths and the sheet's +4 numbers.
// Merge cycles of every class are in lss-level-9.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../lss-import.js'), X = require('../lss-export.js');
const F = require('./fixtures/characters.js');
const R = require('../rules.js'), O = require('../creation-options.js'), L = require('../levelup-rules.js'), D = require('../levelup-data.js').spells;
const config = require('../config.json'), catalog = require('./fixtures/lss-catalog-2014-4-5.json');

const deps = {config, rules: R, creation: O, levelup: L, spellIds: X.SPELL_IDS};
// SRD names lack the author: these two cards are spells of Bigby and Rary in the creator's list.
const ALIAS = {'arcane-hand': 'bigbys-hand', 'telepathic-bond': 'rarys-telepathic-bond'};
const BOUND = {cleric: 'creation_domain', sorcerer: 'creation_origin', warlock: 'creation_patron'};
function hero(cls, sub, to = 9, picks = {}) {
  let c = F.create(cls, sub, BOUND[cls] ? {[BOUND[cls]]: sub} : {});
  for (let level = 2; level <= to; level++) c = F.advance(c, sub, level === 9 ? picks : {});
  return c;
}
function exportOf(c) {
  const ctx = I.advancementContext(c, deps), e = L.derive(c, ctx, ctx.baseExtras), page = id => config.pages.find(p => p.id === id);
  const labels = {class: page('class').elements[0].options.find(o => o.value === c.class)?.label, race: 'Человек', background: 'Мудрец', subclass: e.subclass?.label};
  return X.buildLssExport(c, labels, R.derivedStats(c, e), {...e, labels: R.LABELS});
}
const sheetOf = out => JSON.parse(out[0].data);
const cards = out => [...['prepared', 'book', 'slotless'].flatMap(key => out[0].spells[key]), ...out[0].spells.granted.map(g => g.id)];
const read = (out, change = () => {}) => {
  const wrapper = structuredClone(out[0]), sheet = JSON.parse(wrapper.data);
  change(sheet);
  wrapper.disabledBlocks._id = '6acff6dd4ee5a75e133287c9';
  wrapper.data = JSON.stringify(sheet);
  const file = I.readLssFile(JSON.stringify([wrapper]));
  assert.deepEqual(file.errors, []);
  return I.recognize(file.entries[0], deps);
};


test('circle 5: the card table is the SRD part of the official LSS catalogue', () => {
  const fifth = catalog.filter(entry => entry[2] === 5);
  assert.equal(fifth.length, 37);
  for (const [slug, id] of fifth) {
    const ours = ALIAS[slug] || slug;
    assert.equal(D[ours]?.level, 5, ours);
    assert.equal(X.SPELL_IDS[ours], id, ours);
  }
  assert.equal(Object.keys(X.SPELL_IDS).filter(id => D[id]?.level === 5).length, 37);
});

const CIRCLE = [['wizard', 'evocation', {book_add: ['cone-of-cold', 'wall-of-force']}], ['cleric', 'life', {}], ['warlock', 'fiend', {learn: ['flame-strike']}]];
for (const [cls, sub, picks] of CIRCLE) test(`${cls}: circle 5 goes as cards and is read back with and without the mark`, () => {
  const c = hero(cls, sub, 9, picks), out = exportOf(c), ctx = I.advancementContext(c, deps);
  const fifth = L.derive(c, ctx, ctx.baseExtras).spells.filter(s => s.level === 5 && X.SPELL_IDS[s.id]);
  assert.ok(fifth.length, 'no carded spell of circle 5');
  for (const spell of fifth) assert.ok(cards(out).includes(X.SPELL_IDS[spell.id]), spell.id);
  for (const key of ['prepared', 'book', 'slotless']) assert.equal(new Set(out[0].spells[key]).size, out[0].spells[key].length, key);
  assert.equal(sheetOf(out).proficiency, 4);
  assert.ok(read(out).report.some(row => row.field === 'snapshot'));
  const bare = read(out, sheet => { delete sheet.creatorSnapshot; });
  assert.equal(bare.character.lssImport.sourceLevel, 9);
  for (const spell of fifth) assert.ok(bare.character.lssImport.restore.spellIds.includes(spell.id), spell.id);
});

test('text only: the fifth invocation comes back from its line', () => {
  const c = hero('warlock', 'fiend', 9, {invocation_new: 'whispers-of-the-grave'});
  const bare = read(exportOf(c), sheet => { delete sheet.creatorSnapshot; });
  let back = {...bare.character};
  for (const [key, value] of Object.entries(c)) if (!['advancement', 'level', 'lssImport'].includes(key)) back[key] = structuredClone(value);
  for (const want of c.advancement.entries) {
    const plan = I.buildRestorePlan(back, I.advancementContext(back, deps), deps, back.lssImport.restore);
    if (want.to === 9) assert.equal([plan.choices.invocation_new].flat()[0], 'whispers-of-the-grave');
    back = {...back, level: want.to, advancement: {version: 2, entries: [...(back.advancement?.entries || []), structuredClone(want)]}};
  }
});

test('the sheet carries the +4 numbers: proficiency, cantrip and attack rows, Jack of All Trades', () => {
  const wizard = sheetOf(exportOf(hero('wizard', 'evocation')));
  assert.equal(wizard.proficiency, 4);
  const lines = key => (wizard.text[key]?.value.data.content || []).map(p => (p.content || []).map(t => t.text).join(''));
  const intelligence = Math.floor((wizard.stats.int.score - 10) / 2);
  assert.ok(lines('attacks').some(line => line.includes(`Сл ${12 + intelligence}, атака +${4 + intelligence}`)), 'spell lines');
  const bard = sheetOf(exportOf(hero('bard', 'lore')));
  const jack = bard.bonuses.filter(b => b.id.startsWith('bonus-creator-jack-'));
  assert.ok(jack.length);
  for (const bonus of jack) assert.equal(bonus.expr, '2');
  const champion = sheetOf(exportOf(hero('fighter', 'champion')));
  for (const bonus of champion.bonuses.filter(b => b.id.startsWith('bonus-creator-athlete-'))) assert.equal(bonus.expr, '2');
});

test('a champion with two levels of bard gets one bonus per untrained skill', () => {
  let c = hero('fighter', 'champion', 7);
  c = F.enter(c, 'bard');
  const plan = L.selectClass(c, L.begin(c, F.context(c)), 'bard', F.context(c));
  c = L.commit(c, F.fill(c, plan), F.context(c));
  assert.equal(c.level, 9);
  const targets = sheetOf(exportOf(c)).bonuses.filter(b => /^bonus-creator-(jack|athlete)-/.test(b.id)).map(b => b.target);
  assert.equal(new Set(targets).size, targets.length);
  assert.ok(sheetOf(exportOf(c)).bonuses.some(b => b.id.startsWith('bonus-creator-jack-')));
});
