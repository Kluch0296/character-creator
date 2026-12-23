'use strict';
// PHB 2024 character level 9 and Long Story Short: export, import, merge and clean, with and without the creator mark.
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
const FROM_SHEET = /^(?:asi_|feat|extra_style$|bard_expertise$|explorer_expertise$|ranger_expertise$)/;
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
  assert.equal(character.lssImport.restore.entries.length, 8, name);
  const back = restored(character);
  assert.equal(back.level, 9, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  // Clean: a second export of the merged hero carries nothing twice.
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};

const HEROES = [
  ['barbarian zealot', () => solo('barbarian', 9, {sub: 'zealot'})],
  ['bard lore', () => solo('bard', 9, {sub: 'lore'})],
  ['cleric light', () => solo('cleric', 9, {sub: 'light'})],
  ['druid land', () => solo('druid', 9, {sub: 'land'})],
  ['fighter champion', () => solo('fighter', 9, {sub: 'champion'})],
  ['monk open hand', () => solo('monk', 9, {sub: 'open-hand'})],
  ['paladin devotion', () => solo('paladin', 9, {sub: 'devotion'})],
  ['ranger hunter', () => solo('ranger', 9, {sub: 'hunter'})],
  ['rogue soulknife', () => solo('rogue', 9, {sub: 'soulknife'})],
  ['sorcerer draconic', () => solo('sorcerer', 9, {sub: 'draconic'})],
  ['warlock fiend', () => solo('warlock', 9, {sub: 'fiend'})],
  ['wizard evoker', () => solo('wizard', 9, {sub: 'evoker'})],
  ['fighter 5 / wizard 4', () => build(words('fighter fighter fighter fighter wizard wizard wizard wizard fighter'), {subs: {fighter: 'champion', wizard: 'evoker'}})],
  ['ranger 5 / bard 4', () => build(words('ranger bard ranger bard ranger bard ranger bard ranger'), {subs: {ranger: 'hunter', bard: 'valor'}})]
];

for (const [half, list] of [['first', HEROES.slice(0, 7)], ['second', HEROES.slice(7)]]) test(`2024 LSS: level 9 is restored from the creator mark and merges clean, ${half} half`, () => {
  for (const [name, make] of list) roundTrip(name, make());
});

test('2024 LSS: circle 5 spells with a card go to the sheet by it, the rest stay as lines', () => {
  const cards = Object.entries(S.SPELLS).filter(([id, spell]) => spell.level === 5 && X.SPELL_IDS_2024[id]);
  assert.equal(cards.length, 38);
  const c = solo('cleric', 9, {sub: 'light'}), out = exportOf(c), data = JSON.stringify(out[0]);
  const held = state(c).extras.spells.filter(x => S.SPELLS[x.id].level === 5);
  assert.ok(held.length);
  for (const x of held) assert.ok(data.includes(X.SPELL_IDS_2024[x.id] || S.SPELLS[x.id].name), x.id);
});

// Without the mark the sheet does not say at which level a Bard or a Warlock learned which spell, so only the other classes are read back here.
test('2024 LSS: without the mark level 9 returns with the Expertise of the ninth level read from the sheet', () => {
  for (const [name, c] of [['bard valor', solo('bard', 9, {sub: 'valor'})], ['ranger hunter', solo('ranger', 9, {sub: 'hunter'})]]) {
    const back = restoredByText(c);
    sound(back, name);
    assert.deepEqual(view(back).held, view(c).held, name);
    assert.deepEqual(view(back).features, view(c).features, name);
  }
});

test('2024 LSS: without the mark the other ninth-level heroes return unchanged', () => {
  for (const [name, make] of HEROES.filter(([name]) => /^(?:fighter champion|paladin|rogue|monk|barbarian)/.test(name))) {
    const c = make(), back = restoredByText(c);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});
