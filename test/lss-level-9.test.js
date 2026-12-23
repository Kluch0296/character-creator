'use strict';
// Level-9 sheets of the 2014 edition: every class restored whole by the mark, with a clean merge cycle from level 8.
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


const SAMPLE = [['barbarian', 'beast'], ['bard', 'lore'], ['cleric', 'life'], ['druid', 'moon'], ['fighter', 'champion'], ['fighter', 'battle-master'], ['monk', 'kensei'], ['paladin', 'devotion'], ['ranger', 'hunter'], ['rogue', 'scout'], ['sorcerer', 'storm'], ['warlock', 'genie'], ['wizard', 'necromancy'], ['artificer', 'alchemist'], ['artificer', 'battle-smith']];
test('a level-9 sheet of every class is restored whole by the mark and merges without stale lines', () => {
  const sample = SAMPLE;
  const lines = (text, key) => (text[key]?.value.data.content || []).map(p => (p.content || []).map(t => t.text).join(''));
  for (const [cls, sub] of sample) {
    const six = hero(cls, sub, 8), seven = F.advance(six, sub), out = exportOf(seven), label = cls + ':' + sub;
    assert.equal(sheetOf(out).info.level.value, 9, label);
    const found = read(out);
    assert.equal(found.restore?.entries?.length, 8, label + ': the mark was read');
    let back = found.character;
    while (back.level < 9) { const ctx = I.advancementContext(back, deps); back = L.commit(back, I.buildRestorePlan(back, ctx, deps), ctx); }
    const picksOf = c => c.advancement.entries.map(({to, classId, choices, hp}) => ({to, classId, choices, hp}));
    assert.deepEqual(picksOf(back), picksOf(seven), label + ': journal');

    const previous = exportOf(six)[0], original = {...previous, data: JSON.parse(previous.data)};
    const merged = X.mergeLssExport(out, original), text = sheetOf(merged).text;
    for (const key of ['prof', 'traits', 'attacks']) assert.ok(!lines(text, key).includes(X.MERGE_MARKER), label + ': stale line in ' + key + ': ' + lines(text, key).join(' | '));
    const again = X.mergeLssExport(out, {...merged[0], data: sheetOf(merged)});
    assert.deepEqual(sheetOf(again).text, text, label + ': idempotent');
    assert.deepEqual(again[0].spells, merged[0].spells, label);
  }
});

