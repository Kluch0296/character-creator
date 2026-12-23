'use strict';
// PHB 2024 character level 10 and Long Story Short: export, import, merge and clean, with and without the creator mark.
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
const FROM_SHEET = /^(?:asi_|feat|extra_style$|bard_expertise$|explorer_expertise$|ranger_expertise$|metamagic$|maneuvers$|mastery_add$)/;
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
  assert.equal(character.lssImport.restore.entries.length, 9, name);
  const back = restored(character);
  assert.equal(back.level, 10, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  // Clean: a second export of the merged hero carries nothing twice.
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};

const HEROES = [
  ['barbarian world tree', () => solo('barbarian', 10, {sub: 'world-tree'})],
  ['bard lore', () => solo('bard', 10, {sub: 'lore', picks: {'bard 10': {learn: 'revivify'}}})],
  ['bard valor', () => solo('bard', 10, {sub: 'valor', picks: {'bard 10': {learn: 'fireball'}}})],
  ['cleric light', () => solo('cleric', 10, {sub: 'light'})],
  ['druid land', () => solo('druid', 10, {sub: 'land'})],
  ['fighter battle master', () => solo('fighter', 10, {sub: 'battle-master'})],
  ['fighter eldritch knight', () => solo('fighter', 10, {sub: 'eldritch-knight'})],
  ['monk open hand', () => solo('monk', 10, {sub: 'open-hand'})],
  ['paladin devotion', () => solo('paladin', 10, {sub: 'devotion'})],
  ['ranger hunter', () => solo('ranger', 10, {sub: 'hunter'})],
  ['rogue arcane trickster', () => solo('rogue', 10, {sub: 'arcane-trickster'})],
  ['sorcerer draconic', () => solo('sorcerer', 10, {sub: 'draconic'})],
  ['warlock great old one', () => solo('warlock', 10, {sub: 'great-old-one'})],
  ['warlock celestial', () => solo('warlock', 10, {sub: 'celestial'})],
  ['wizard abjurer', () => solo('wizard', 10, {sub: 'abjurer'})],
  ['wizard diviner', () => solo('wizard', 10, {sub: 'diviner'})],
  ['fighter 5 / wizard 5', () => build(words('fighter fighter fighter fighter fighter wizard wizard wizard wizard wizard'), {subs: {fighter: 'champion', wizard: 'evoker'}})],
  ['ranger 5 / bard 5', () => build(words('ranger bard ranger bard ranger bard ranger bard ranger bard'), {subs: {ranger: 'hunter', bard: 'valor'}})],
  ['sorcerer 5 / warlock 5', () => build(words('sorcerer warlock sorcerer warlock sorcerer warlock sorcerer warlock sorcerer warlock'), {subs: {sorcerer: 'aberrant', warlock: 'fiend'}})]
];

for (const [name, make] of HEROES.slice(9)) test(`2024 LSS: level 10 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, make()));

test('2024 LSS: without the mark both Metamagic levels, both mastery levels and the manoeuvres of three levels are read from the sheet (a Warlock’s invocations are left to the player)', () => {
  for (const [name, make] of HEROES.filter(([name]) => !name.startsWith('warlock'))) {
    const c = make(), back = restoredByText(c);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

test('2024 LSS: the longer mastery line of a level-10 Fighter still reads as recognized', () => {
  const file = I.readLssFile(JSON.stringify([textOnly(exportOf(solo('fighter', 10, {sub: 'champion'}))[0])]), {edition: '2024'});
  const found = I.recognize(file.entries[0], deps);
  assert.equal(found.report.find(row => row.label.startsWith('Оружейное мастерство')).status, 'recognized');
});

test('2024 World Tree 10: Battering Roots marks melee weapons only', () => {
  const c = solo('barbarian', 10, {sub: 'world-tree', extra: {creation_weapon_mastery: ['greataxe', 'longbow']}});
  const rows = state(c).extras.attacks, marked = rows.filter(row => (row.notes || []).some(note => note.startsWith('Таранные корни')));
  assert.ok(marked.every(row => !(row.properties || []).includes('ranged')));
});
