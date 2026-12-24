'use strict';
// PHB 2024 character level 15 and Long Story Short: export, import, merge and clean, with and without the creator mark.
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
  assert.equal(character.lssImport.restore.entries.length, 14, name);
  const back = restored(character);
  assert.equal(back.level, 15, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};

const HEROES = [
  ['barbarian berserker', () => solo('barbarian', 15, {sub: 'berserker'})],
  ['bard glamour', () => solo('bard', 15, {sub: 'glamour'})],
  ['bard lore', () => solo('bard', 15, {sub: 'lore'})],
  ['cleric light', () => solo('cleric', 15, {sub: 'light'})],
  ['druid moon', () => solo('druid', 15, {sub: 'moon'})],
  ['fighter battle master', () => solo('fighter', 15, {sub: 'battle-master'})],
  ['fighter psi warrior', () => solo('fighter', 15, {sub: 'psi-warrior'})],
  ['monk elements', () => solo('monk', 15, {sub: 'elements'})],
  ['paladin glory', () => solo('paladin', 15, {sub: 'glory'})],
  ['ranger fey wanderer', () => solo('ranger', 15, {sub: 'fey-wanderer'})],
  ['rogue thief', () => solo('rogue', 15, {sub: 'thief'})],
  ['sorcerer aberrant', () => solo('sorcerer', 15, {sub: 'aberrant'})],
  ['warlock with Witch Sight', () => solo('warlock', 15, {sub: 'great-old-one', picks: {'warlock 15': {invocations: 'witch-sight'}}})],
  ['wizard illusionist', () => solo('wizard', 15, {sub: 'illusionist'})],
  ['wizard 8 / cleric 7', () => build([...Array(8).fill('wizard'), ...Array(7).fill('cleric')], {subs: {cleric: 'life', wizard: 'evoker'}})]
];

for (const [name, make] of HEROES) test(`2024 LSS: level 15 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, make()));

test('2024 LSS: level 15 sheets are read by their text without the creator mark', () => {
  // The Glamour bard has its own test below.
  for (const [name, make] of HEROES.filter(([name]) => !name.startsWith('warlock') && name !== 'bard glamour')) {
    const c = make(), back = restoredByText(c);
    assert.equal(back.level, 15, name);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

// Charm Person was picked before the College gave it: the sheet cannot say so, and the later groups then ask for one pick fewer than
// the hero once made. The plan is followed as a player would: open spell groups are answered with spells of the sheet.
function restoredByPlayer(c) {
  let next = imported(textOnly(exportOf(c)[0]));
  const onSheet = state(c).extras.spells.map(x => x.id);
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps), original = c.advancement.entries[next.advancement?.entries.length || 0].choices;
    let q = p;
    for (let guard = 0; guard < 20; guard++) {
      const open = L.getChoices(next, q, ctx, L.inspect(next, ctx).state).find(g => [q.choices[g.id] ?? []].flat().length < g.count);
      if (!open) break;
      const held = [q.choices[open.id] ?? []].flat(), taken = Object.values(q.choices).flat();
      const from = open.section === 'spells' ? onSheet : [original[open.id] ?? []].flat();
      const offered = open.options.map(o => o.value), wanted = from.filter(id => offered.includes(id) && !taken.includes(id));
      // An invocation of the hero that an earlier level already took leaves any free one: the sheet holds the same set.
      const values = [...held, ...(wanted.length ? wanted : offered.filter(id => !held.includes(id) && !taken.includes(id)))].slice(0, open.count);
      q = {...q, choices: {...q.choices, [open.id]: open.count === 1 ? values[0] : values}};
    }
    next = L.commit(next, q, ctx);
  }
  return next;
}

test('2024 LSS: a Glamour bard of level 6 and 15 is restored from the sheet text by its player', () => {
  for (const level of [6, 15]) {
    const c = solo('bard', level, {sub: 'glamour'}), back = restoredByPlayer(c);
    assert.equal(back.level, level);
    sound(back, `bard ${level}`);
    assert.deepEqual(view(back), view(c), `bard ${level}`);
  }
});

test('2024 LSS: circle 8 reaches the sheet as slots and cards, Telepathy as a line without a card', () => {
  const c = levelUp(solo('wizard', 14, {sub: 'evoker'}), 'wizard', {picks: {book_add: ['maze', 'telepathy'], prepared: []}});
  const out = exportOf(c), data = JSON.parse(out[0].data);
  assert.equal(data.spells['slots-8'].value, 1);
  const lines = sheetLines(out);
  assert.ok(lines.some(l => l.startsWith('Телепатия (8-й уровень') && l.includes('карточки нет в каталоге LSS')));
  assert.ok(JSON.stringify(out[0].spells).includes(X.SPELL_IDS_2024.maze));
  const warlock = exportOf(levelUp(solo('warlock', 14, {sub: 'fiend'}), 'warlock', {picks: {arcanum: 'glibness'}}));
  assert.ok(JSON.stringify(warlock[0].spells).includes(X.SPELL_IDS_2024.glibness));
});

const saveMarks = out => Object.fromEntries(Object.entries(JSON.parse(out[0].data).saves).map(([k, v]) => [k, !!v.isProf]));

test('2024 LSS: Slippery Mind marks two more saving throws, and a merge brings them to a level 14 sheet', () => {
  const before = solo('rogue', 14, {sub: 'thief'}), after = levelUp(before);
  assert.deepEqual(saveMarks(exportOf(before)), {str: false, dex: true, con: false, int: true, wis: false, cha: false});
  assert.deepEqual(saveMarks(exportOf(after)), {str: false, dex: true, con: false, int: true, wis: true, cha: true});
  const character = imported(exportOf(before)[0]), back = restored(character), up = levelUp(back);
  const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(saveMarks(merged), saveMarks(exportOf(after)));
});

test('2024 LSS: a level 14 sheet of a fighter and a barbarian loses the outdated lines on the way to level 15', () => {
  for (const [cls, sub, gone, came] of [['fighter', 'champion', 'Улучшенные критические попадания', 'Превосходные критические попадания'], ['barbarian', 'zealot', 'продлевается атакой', 'продлевать не нужно']]) {
    const before = solo(cls, 14, {sub}), character = imported(exportOf(before)[0]), back = restored(character), up = levelUp(back);
    // The app records the baseline while the hero is still at the level of the sheet.
    const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(back)}), lines = sheetLines(merged);
    assert.ok(lines.some(l => l.includes(came)), came);
    assert.ok(!lines.some(l => l.includes(gone)), gone);
  }
});

test('2024 LSS: the arcana of circles 6, 7 and 8 and the invocations of a warlock are read without the creator mark', () => {
  const c = levelUp(solo('warlock', 14, {sub: 'fiend'}), 'warlock', {picks: {arcanum: 'demiplane', invocations: 'witch-sight'}}), back = restoredByPlayer(c);
  assert.equal(back.level, 15);
  sound(back, 'warlock 15');
  assert.deepEqual(view(back), view(c));
});
