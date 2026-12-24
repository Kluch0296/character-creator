'use strict';
// Spells of circle 4 and the level-7 sheet of the 2014 edition: cards, both import paths and clean merge cycles.
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../lss-import.js'), X = require('../lss-export.js');
const F = require('./fixtures/characters.js');
const R = require('../rules.js'), O = require('../creation-options.js'), L = require('../levelup-rules.js'), D = require('../levelup-data.js').spells;
const config = require('../config.json'), catalog = require('./fixtures/lss-catalog-2014-4-5.json');

const deps = {config, rules: R, creation: O, levelup: L, spellIds: X.SPELL_IDS};
// The card ids of SRD spells whose names lack the author.
const ALIAS = {'faithful-hound': 'mordenkainens-faithful-hound', 'private-sanctum': 'mordenkainens-private-sanctum', 'secret-chest': 'leomunds-secret-chest', 'resilient-sphere': 'otilukes-resilient-sphere', 'black-tentacles': 'evards-black-tentacles'};
const BOUND = {cleric: 'creation_domain', sorcerer: 'creation_origin', warlock: 'creation_patron'};
function hero(cls, sub, to = 7, picks = {}) {
  let c = F.create(cls, sub, BOUND[cls] ? {[BOUND[cls]]: sub} : {});
  for (let level = 2; level <= to; level++) c = F.advance(c, sub, level === 7 ? picks : {});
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

test('circle 4: the card table is the SRD part of the official LSS catalogue', () => {
  const fourth = catalog.filter(entry => entry[2] === 4);
  assert.equal(fourth.length, 31);
  for (const [slug, id] of fourth) {
    const ours = ALIAS[slug] || slug;
    assert.equal(D[ours]?.level, 4, ours);
    assert.equal(X.SPELL_IDS[ours], id, ours);
  }
  const listed = Object.keys(X.SPELL_IDS).filter(id => D[id]?.level === 4);
  assert.equal(listed.length, 31);
  assert.ok(!Object.keys(X.SPELL_IDS).some(id => D[id]?.level > 8), 'no card of a circle the levels do not reach');
});

const CIRCLE = [['wizard', 'evocation', {book_add: ['polymorph', 'wall-of-fire']}], ['cleric', 'light', {}], ['warlock', 'fiend', {learn: ['wall-of-fire']}]];
for (const [cls, sub, picks] of CIRCLE) test(`${cls}: circle 4 goes as cards and is read back with and without the mark`, () => {
  const c = hero(cls, sub, 7, picks), out = exportOf(c), ctx = I.advancementContext(c, deps);
  const fourth = L.derive(c, ctx, ctx.baseExtras).spells.filter(s => s.level === 4 && X.SPELL_IDS[s.id]);
  assert.ok(fourth.length, 'no carded spell of circle 4');
  for (const spell of fourth) assert.ok(cards(out).includes(X.SPELL_IDS[spell.id]), spell.id);
  for (const key of ['prepared', 'book', 'slotless']) assert.equal(new Set(out[0].spells[key]).size, out[0].spells[key].length, key);
  assert.ok(read(out).report.some(row => row.field === 'snapshot'));
  const bare = read(out, sheet => { delete sheet.creatorSnapshot; });
  assert.equal(bare.character.lssImport.sourceLevel, 7);
  for (const spell of fourth) assert.ok(bare.character.lssImport.restore.spellIds.includes(spell.id), spell.id);
});

test('a level-7 sheet of every class is restored whole by the mark and merges without stale lines', () => {
  const sample = [['barbarian', 'totem-warrior'], ['bard', 'lore'], ['cleric', 'life'], ['druid', 'moon'], ['fighter', 'champion'], ['fighter', 'battle-master'], ['fighter', 'samurai'], ['monk', 'kensei'], ['paladin', 'devotion'], ['ranger', 'hunter'], ['rogue', 'arcane-trickster'], ['sorcerer', 'storm'], ['warlock', 'genie'], ['wizard', 'necromancy'], ['artificer', 'alchemist']];
  const lines = (text, key) => (text[key]?.value.data.content || []).map(p => (p.content || []).map(t => t.text).join(''));
  for (const [cls, sub] of sample) {
    const six = hero(cls, sub, 6), seven = F.advance(six, sub), out = exportOf(seven), label = cls + ':' + sub;
    assert.equal(sheetOf(out).info.level.value, 7, label);
    const found = read(out);
    assert.equal(found.restore?.entries?.length, 6, label + ': the mark was read');
    let back = found.character;
    while (back.level < 7) { const ctx = I.advancementContext(back, deps); back = L.commit(back, I.buildRestorePlan(back, ctx, deps), ctx); }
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

test('the sheet carries the level-7 skill numbers of the champion and the samurai', () => {
  const champion = sheetOf(exportOf(hero('fighter', 'champion')));
  const athlete = champion.bonuses.filter(b => b.id.startsWith('bonus-creator-athlete-'));
  assert.ok(athlete.length);
  for (const bonus of athlete) assert.equal(bonus.expr, '2');
  const samurai = sheetOf(exportOf(hero('fighter', 'samurai')));
  assert.ok(samurai.bonuses.some(b => b.target === 'skill.persuasion'));
  assert.equal(samurai.saves.wis.isProf, true);
});
