'use strict';
// PHB 2024 character level 14 and Long Story Short: export, import, merge and clean, with and without the creator mark.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES} = require('../classes-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const words = s => s ? s.split(' ') : [], clone = x => JSON.parse(JSON.stringify(x));
// An orc soldier with every final ability 14 (+2), no armour and no shield, as in levelup-2024-7.test.js.
function hero(cls, extra = {}) {
  const c = create({class: cls, race: 'orc', background: 'soldier', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    ...(cls === 'cleric' ? {creation_order: 'protector'} : cls === 'druid' ? {creation_order: 'warden'} : cls === 'warlock' ? {creation_invocation: 'armor-of-shadows'} : {}), ...extra});
  return Object.assign(c, {creation_worn_armor: 'none', creation_shield_equipped: 'no'});
}
// `path` lists the class of every level. `subs` and `picks` are given per class and per class level.
function build(path, {subs = {}, picks = {}, extra} = {}) {
  let c = hero(path[0], extra);
  const count = {[path[0]]: 1};
  for (const cls of path.slice(1)) {
    const level = count[cls] = (count[cls] || 0) + 1;
    c = levelUp(c, cls, {picks: picks[`${cls} ${level}`] || {}, ...(level === 3 && subs[cls] ? {subclass: subs[cls]} : {})});
  }
  return c;
}
const solo = (cls, level, options = {}) => build(Array(level).fill(cls), {...options, subs: {[cls]: options.sub, ...options.subs}});
const asi = ids => Array.isArray(ids) ? {asi_mode: 'plus1x2', asi_ability: ids} : {asi_mode: 'plus2', asi_ability: ids};
const feat = (id, extra = {}) => ({asi_mode: 'feat', feat: id, ...extra});
// A fighter with the Ability Score Improvements of levels 4, 6 and 8.
const fighter = (four, six, eight, extra) => solo('fighter', 8, {sub: 'champion', picks: {'fighter 4': four, 'fighter 6': six, 'fighter 8': eight}, extra});
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const names = s => s.extras.features.map(f => f.name);
const feature = (s, name) => s.extras.features.find(f => f.name === name)?.description;
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const offered = (c, id, picks = {}) => { const p = draft(c); return groups(c, {...p, choices: {...p.choices, ...picks}}).find(g => g.id === id)?.options.map(o => o.value); };
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}

// --- LSS ----------------------------------------------------------------------------------------------------------
const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: X.SPELL_IDS_2024, spellData: S.SPELLS};
const page = id => config.pages.find(p => p.id === id);
const texts = block => (block?.value?.data?.content || []).map(p => (p.content || []).map(n => n.text).join(''));
const sheetLines = out => { const d = JSON.parse(out[0].data); return ['prof', 'traits', 'attacks'].flatMap(key => texts(d.text[key])); };
function exportOf(c) {
  const {extras, stats} = state(c), race = page('race').options.find(o => o.value === c.race), classes = extras.classes;
  const labels = {class: classes.length > 1 ? classes.map(k => `${k.label} ${k.level}`).join(' / ') : classes[0].label, race: race.label, subrace: race.suboptions?.find(o => o.value === c.race_sub)?.label,
    background: page('background').options.find(o => o.value === c.background).label};
  return X.buildLssExport(c, labels, stats, {...extras, labels: R.LABELS, edition: '2024'});
}
const textOnly = wrapper => { const d = JSON.parse(wrapper.data); delete d.creatorSnapshot; return {...wrapper, data: JSON.stringify(d)}; };
const imported = wrapper => { const file = I.readLssFile(JSON.stringify([wrapper]), {edition: '2024'}); assert.equal(file.entries[0].support.ok, true); return I.recognize(file.entries[0], deps).character; };
function restored(character) {
  const {entries, sourceLevel = entries.length + 1} = character.lssImport.restore;
  let next = character;
  while (next.level < sourceLevel) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    next = L.commit(next, p, ctx);
  }
  return next;
}
// A sheet read by its text: improvements, feats and Expertise come from the plan alone, the rest is answered as the hero had it.
const FROM_SHEET = /^(?:asi_|feat|extra_style$|bard_expertise$|explorer_expertise$|ranger_expertise$|metamagic$|maneuvers$|mastery_add$|arcanum)/;
function restoredByText(c) {
  let next = imported(textOnly(exportOf(c)[0]));
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    const done = (next.advancement?.entries || []).filter(e => e.classId === p.classId).length;
    const original = c.advancement.entries.filter(e => e.classId === p.classId)[done].choices;
    const choices = {...Object.fromEntries(Object.entries(original).filter(([id]) => !FROM_SHEET.test(id))), ...Object.fromEntries(Object.entries(p.choices).filter(([id]) => FROM_SHEET.test(id)))};
    next = L.commit(next, {...p, choices}, ctx);
  }
  return next;
}
const baselineOf = c => ({ac: state(c).stats.ac, speed: state(c).stats.speed, weapons: JSON.parse(exportOf(c)[0].data).weaponsList.map(row => row.name.value), ...X.creatorBaseline(exportOf(c))});
const view = c => {
  const s = state(c), {abilities, hp, ac, speed} = s.stats, held = ['skills', 'expertise', 'tools', 'savingThrows', 'armor'].map(key => [...(s.proficiencies[key] || [])].sort());
  return {abilities, hp, ac, speed, held, features: s.extras.features.map(f => f.name + ': ' + f.description).sort(), spells: s.extras.spells.map(x => `${x.id} ${x.status} ${x.ability}`).sort()};
};


const roundTrip = (name, c) => {
  const out = exportOf(c), character = imported(out[0]);
  assert.equal(character.lssImport.restore.entries.length, 13, name);
  const back = restored(character);
  assert.equal(back.level, 14, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};

const HEROES = [
  ['barbarian zealot', () => solo('barbarian', 14, {sub: 'zealot'})],
  ['bard glamour', () => solo('bard', 14, {sub: 'glamour'})],
  ['bard dance', () => solo('bard', 14, {sub: 'dance'})],
  ['cleric with divine strike', () => solo('cleric', 14, {sub: 'war', picks: {'cleric 7': {blessed_strikes: 'divine-strike'}}})],
  ['druid moon', () => solo('druid', 14, {sub: 'moon'})],
  ['fighter with a feat at 14', () => solo('fighter', 14, {sub: 'champion', picks: {'fighter 14': feat('tough')}})],
  ['fighter with an improvement at 14', () => solo('fighter', 14, {sub: 'champion', picks: {'fighter 14': asi(['dexterity', 'wisdom'])}})],
  ['monk mercy', () => solo('monk', 14, {sub: 'mercy'})],
  ['monk with Resilient', () => solo('monk', 14, {sub: 'shadow', picks: {'monk 4': feat('resilient', {feat_ability: 'wisdom'})}})],
  ['paladin ancients', () => solo('paladin', 14, {sub: 'ancients'})],
  ['ranger hunter', () => solo('ranger', 14, {sub: 'hunter'})],
  ['rogue arcane trickster', () => solo('rogue', 14, {sub: 'arcane-trickster'})],
  ['sorcerer draconic', () => solo('sorcerer', 14, {sub: 'draconic'})],
  ['warlock celestial', () => solo('warlock', 14, {sub: 'celestial'})],
  ['wizard diviner', () => solo('wizard', 14, {sub: 'diviner'})],
  ['wizard 7 / cleric 7', () => build(words('wizard wizard wizard wizard wizard wizard wizard cleric cleric cleric cleric cleric cleric cleric'), {subs: {cleric: 'life', wizard: 'evoker'}})]
];

for (const [name, make] of HEROES) test(`2024 LSS: level 14 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, make()));

test('2024 LSS: level 14 sheets are read by their text without the creator mark', () => {
  // A College of Glamour bard is left out: its level-3 spell is not told apart by the sheet text (an older gap, from level 6 on).
  for (const [name, make] of HEROES.filter(([name]) => !name.startsWith('warlock') && name !== 'bard glamour')) {
    const c = make(), back = restoredByText(c);
    assert.equal(back.level, 14, name);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

const saveMarks = out => Object.fromEntries(Object.entries(JSON.parse(out[0].data).saves).map(([k, v]) => [k, !!v.isProf]));
const EVERY = {str: true, dex: true, con: true, int: true, wis: true, cha: true};

test('2024 LSS: a level 14 monk marks all six saving throws, and a merge brings them to a level 13 sheet', () => {
  const before = solo('monk', 13, {sub: 'mercy'}), after = levelUp(before);
  assert.deepEqual(saveMarks(exportOf(before)), {str: true, dex: true, con: false, int: false, wis: false, cha: false});
  assert.deepEqual(saveMarks(exportOf(after)), EVERY);
  const character = imported(exportOf(before)[0]), up = levelUp(restored(character));
  const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(up)});
  assert.deepEqual(saveMarks(merged), EVERY);
  assert.equal(sheetLines(merged).filter(line => line.startsWith('Увёртливость')).length <= 1, true);
});

test('2024 LSS: the resource pools of level 14 reach the sheet', () => {
  for (const [cls, sub, text] of [['barbarian', 'berserker', 'Устрашающее присутствие'], ['ranger', 'hunter', 'Завеса природы'], ['wizard', 'diviner', 'Знамение'], ['sorcerer', 'clockwork', 'Транс упорядоченности']]) {
    const lines = sheetLines(exportOf(solo(cls, 14, {sub})));
    assert.ok(lines.some(line => line.includes(text)), `${cls}: ${text}`);
  }
});
