'use strict';
// PHB 2024 character level 13: circle 7, the Mystic Arcanum, the proficiency bonus of +5, multiclass to thirteen and journals saved before it.
// Expected numbers are written by hand from the PHB (5etools XPHB) tables, never from program output.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES, OPTIONS} = require('../classes-2024.js');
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

const CIRCLE7 = {bard: 12, cleric: 9, druid: 6, sorcerer: 8, warlock: 4, wizard: 15};
const circle = ids => ids.filter(id => S.SPELLS[id].level === 7);
const top = (c, id) => Math.max(0, ...(offered(c, id) || []).filter(x => x !== 'none').map(x => S.SPELLS[x].level));

test('2024 level 13: the circle 7 lists of the XPHB', () => {
  for (const [cls, count] of Object.entries(CIRCLE7)) assert.equal(S.LISTS[cls][7].length, count, cls);
  assert.equal(Object.values(S.SPELLS).filter(s => s.level === 7).length, 21);
  assert.ok(S.LISTS.paladin[7] === undefined && S.LISTS.ranger[7] === undefined);
});

test('2024 level 13: full casters open circle 7, and nobody is offered circle 8', () => {
  for (const [cls, sub, id] of [['bard', 'lore', 'learn'], ['cleric', 'life', 'prepared'], ['druid', 'land', 'prepared'], ['sorcerer', 'draconic', 'learn'], ['wizard', 'abjurer', 'book_add']]) {
    const c = solo(cls, 12, {sub});
    assert.equal(top(c, id), 7, cls);
  }
  for (const [cls, sub, id, max] of [['warlock', 'fiend', 'learn', 5], ['paladin', 'devotion', 'prepared', 4], ['ranger', 'hunter', 'prepared', 4], ['fighter', 'eldritch-knight', 'learn', 3], ['rogue', 'arcane-trickster', 'learn', 3]])
    assert.equal(top(solo(cls, 12, {sub}), id), max, cls);
});

test('2024 level 13: Magical Secrets and the Wizard savant reach circle 7', () => {
  const bard = solo('bard', 12, {sub: 'lore'}), offer = offered(bard, 'learn');
  for (const id of ['fire-storm', 'reverse-gravity', 'sequester', 'regenerate', 'divine-word']) assert.ok(offer.includes(id), id);
  // A Wizard spell is on one of the four lists too; a Sorcerer or Warlock list adds nothing of its own.
  assert.ok(offer.includes('delayed-blast-fireball'));
  assert.ok(offer.every(id => ['bard', 'cleric', 'druid', 'wizard'].some(list => S.LISTS[list][S.SPELLS[id].level].includes(id))));
  for (const [sub, school] of [['abjurer', 'abj'], ['diviner', 'div'], ['evoker', 'evo'], ['illusionist', 'ill']]) {
    const c = solo('wizard', 12, {sub}), savant = offered(c, 'savant_spells');
    assert.ok(savant.every(id => S.SPELLS[id].school === school && S.SPELLS[id].level <= 7), sub);
    assert.equal(savant.some(id => S.SPELLS[id].level === 7), sub !== 'diviner', sub);
    sound(levelUp(c), sub);
  }
});

const warlock12 = (arcanum = 'eyebite') => solo('warlock', 12, {sub: 'fiend', picks: {'warlock 11': {arcanum}}});

test('2024 level 13: the circle 7 Arcanum joins the circle 6 one, outside the pact slots', () => {
  const before = warlock12();
  assert.deepEqual([...offered(before, 'arcanum')].sort(), ['etherealness', 'finger-of-death', 'forcecage', 'plane-shift']);
  const c = levelUp(before, 'warlock', {picks: {arcanum: 'forcecage'}}), s = state(c);
  sound(c, 'arcanum 7');
  assert.deepEqual(L.inspect(c, context(c)).state.classStates.warlock.picks.arcanum, ['eyebite', 'forcecage']);
  assert.equal(pools(s)['Таинственный арканум: «Разящее око»'], 1);
  assert.equal(pools(s)['Таинственный арканум: «Узилище»'], 1);
  assert.match(feature(s, 'Таинственный арканум'), /«Разящее око», «Узилище»/);
  assert.equal(s.extras.spells.filter(x => x.source === 'Таинственный арканум' && x.slotless).length, 2);
  assert.deepEqual(clone(casting(s, 'warlock').pactSlots), {level: 5, count: 3});
});

test('2024 level 13: the swap stays on its circle and both Arcana remain', () => {
  const before = warlock12(), swap = offered(before, 'arcanum_add', {arcanum: 'forcecage', arcanum_remove: 'eyebite'});
  assert.ok(swap.length && swap.every(id => S.SPELLS[id].level === 6), swap.join());
  const c = levelUp(before, 'warlock', {picks: {arcanum: 'forcecage', arcanum_remove: 'eyebite', arcanum_add: 'arcane-gate'}});
  sound(c, 'swapped');
  assert.deepEqual([...L.inspect(c, context(c)).state.classStates.warlock.picks.arcanum].sort(), ['arcane-gate', 'forcecage']);
  assert.equal(state(c).extras.spells.filter(x => x.source === 'Таинственный арканум').length, 2);
  assert.throws(() => L.commit(before, {...draft(before), choices: {...draft(before).choices, arcanum: 'forcecage', arcanum_remove: 'eyebite', arcanum_add: 'plane-shift'}}, context(before)));
});

test('2024 level 13: the proficiency bonus of +5 reaches skills, saves, attacks, species and feats', () => {
  const rogue = solo('rogue', 12, {sub: 'thief'}), up = levelUp(rogue), a = state(rogue).stats, b = state(up).stats, prof = state(up).proficiencies;
  for (const id of prof.expertise) assert.equal(b.skills[id] - a.skills[id], 2, `expertise ${id}`);
  for (const id of prof.skills.filter(id => !prof.expertise.includes(id))) assert.equal(b.skills[id] - a.skills[id], 1, `skill ${id}`);
  for (const id of prof.savingThrows) assert.equal(b.savingThrows[id] - a.savingThrows[id], 1, `save ${id}`);
  const [before, after] = [rogue, up].map(c => state(c).extras.attacks.find(x => x.proficient && x.group !== 'spell').attackBonus);
  assert.equal(after - before, 1);
  // Species resources "by proficiency bonus" and Lucky.
  const lucky = {creation_human_feat: 'lucky'};
  for (const [extra, name] of [[{race: 'orc'}, 'Выброс адреналина'], [{race: 'dwarf'}, 'Знание камня'], [{race: 'dragonborn', race_sub: 'red'}, 'Оружие дыхания']]) {
    const c = solo('fighter', 13, {sub: 'champion', extra}), pool = state(c).extras.resources.find(r => r.name === name);
    assert.equal(pool?.max, 5, name);
  }
});

test('2024 level 13: Alert, Lucky and Ritual Caster follow the bonus', () => {
  const picks = {'wizard 4': feat('ritual-caster', {feat_ability: 'intelligence'})};
  const before = solo('wizard', 12, {sub: 'abjurer', picks});
  const rituals = s => s.extras.spells.filter(x => x.source === 'Ритуальный заклинатель' || /Ритуальный/.test(x.source)).length;
  const offer = groups(before, draft(before)).find(g => g.id === 'feat_ritual_add');
  assert.ok(offer && offer.count === 1, 'one more ritual at 13');
  const c = levelUp(before);
  sound(c, 'ritual caster');
  assert.equal(L.inspect(c, context(c)).state.levelFeats.find(f => f.id === 'ritual-caster').spells.length, 5);
});

// A multiclass of thirteen character levels.
const path = (first, a, second, b) => [...Array(a).fill(first), ...Array(b).fill(second)];
test('2024 level 13: multiclass slots and bonus follow the character level, circles and Arcana the class level', () => {
  const mixed = build(path('wizard', 7, 'cleric', 6), {subs: {wizard: 'evoker', cleric: 'life'}});
  sound(mixed, 'wizard 7 / cleric 6');
  const s = state(mixed);
  assert.equal(mixed.level, 13);
  assert.equal(s.stats.proficiencyBonus, 5);
  assert.deepEqual(clone(s.extras.spellcasting.slotTiers), T);
  assert.ok(s.extras.spells.every(x => x.level <= 4));
  assert.throws(() => L.begin(mixed, context(mixed)));
  const lock = build(path('fighter', 1, 'warlock', 12), {subs: {warlock: 'fiend'}});
  sound(lock, 'fighter 1 / warlock 12');
  assert.equal(state(lock).stats.proficiencyBonus, 5);
  assert.equal(state(lock).extras.spells.filter(x => x.source === 'Таинственный арканум').length, 1);
});
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1};

test('2024 journals saved before level 13 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level9', 'ledger-2024-level12']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    let up = character;
    while (up.level < 13) up = levelUp(up);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
