'use strict';
// PHB 2024 character level 10: the new choices of the tenth level, multiclass to ten and journals saved before it.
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

const THIRD = {cast: [2, 6, {1: 4, 2: 2}]};
const SUBCLASSES = {
  barbarian: [['berserker'], ['wild-heart'], ['world-tree'], ['zealot']],
  bard: [['dance'], ['glamour'], ['lore'], ['valor']],
  cleric: [['life'], ['light'], ['trickery'], ['war']],
  druid: [['land'], ['moon'], ['sea'], ['stars']],
  fighter: [['battle-master'], ['champion'], ['eldritch-knight', THIRD], ['psi-warrior']],
  monk: [['mercy'], ['shadow'], ['elements'], ['open-hand']],
  paladin: [['devotion'], ['glory', {speed: 40}], ['ancients'], ['vengeance']],
  ranger: [['beast-master'], ['fey-wanderer'], ['gloom-stalker'], ['hunter']],
  rogue: [['arcane-trickster', THIRD], ['assassin'], ['soulknife'], ['thief']],
  sorcerer: [['aberrant'], ['clockwork'], ['draconic', {hp: 66}], ['wild-magic']],
  warlock: [['archfey'], ['celestial'], ['fiend'], ['great-old-one']],
  wizard: [['abjurer'], ['diviner'], ['evoker'], ['illusionist']]
};


// The state one level before the tenth; the groups and answers below are asked of this hero.
const nine = (cls, sub, picks = {}) => solo(cls, 9, {sub, picks});
const ten = (before, picks) => { const c = levelUp(before, before.class, {picks}); sound(c, before.class); return c; };
const prepared = (s, cls) => casting(s, cls).prepared;

test('2024 Magical Secrets: from Bard level 10 new prepared spells and replacements come from four lists, cantrips do not', () => {
  const at8 = solo('bard', 8, {sub: 'valor'});
  assert.ok(!offered(at8, 'learn').includes('fireball'));
  const before = nine('bard', 'valor');
  const learn = offered(before, 'learn');
  for (const id of ['fireball', 'revivify', 'conjure-elemental', 'mass-cure-wounds']) assert.ok(learn.includes(id), id);
  assert.ok(learn.every(id => S.SPELLS[id].level >= 1 && S.SPELLS[id].level <= 5));
  assert.ok(!offered(before, 'cantrip_new').includes('sacred-flame'));
  const out = prepared(state(before), 'bard').find(id => !casting(state(before), 'bard').alwaysPrepared.includes(id));
  assert.ok(offered(before, 'spell_add', {spell_remove: out, learn: 'fireball'}).includes('spirit-guardians'));
  assert.ok(!offered(before, 'spell_add', {spell_remove: out, learn: 'fireball'}).includes('fireball'));
  const c = ten(before, {learn: 'fireball', spell_remove: out, spell_add: 'spirit-guardians'}), s = state(c);
  for (const id of ['fireball', 'spirit-guardians']) assert.equal(s.extras.spells.find(x => x.id === id).classId, 'bard', id);
  assert.ok(!prepared(s, 'bard').includes(out));
  assert.equal(casting(s, 'bard').preparedCount, 15);
});

test('2024 lore Bard 10: a Magical Discovery and Magical Secrets never give the same spell twice', () => {
  const before = nine('bard', 'lore'), held = state(before).extras.spells.filter(x => x.source === 'Магические открытия').map(x => x.id);
  assert.equal(held.length, 2);
  for (const id of held) assert.ok(!offered(before, 'learn').includes(id), id);
  const adds = offered(before, 'lore_add', {learn: 'fireball', lore_remove: held[0]});
  assert.ok(!adds.includes('fireball'));
  assert.ok(adds.includes('spirit-guardians'));
  assert.ok(adds.every(id => ['cleric', 'druid', 'wizard'].some(list => [0, 1, 2, 3, 4, 5].some(level => (S.LISTS[list][level] || []).includes(id)))));
});

test('2024 Bardic Inspiration is a d10 from Bard level 10', () => {
  const before = nine('bard', 'dance'), c = ten(before, {}), s = state(c);
  assert.ok(pools(state(before))['Бардовское вдохновение (к8)']);
  assert.equal(pools(s)['Бардовское вдохновение (к8)'], undefined);
  assert.ok(pools(s)['Бардовское вдохновение (к10)']);
  assert.match(feature(s, 'Бардовское вдохновение'), /к10/);
  assert.ok(JSON.stringify(s.extras.attacks).includes('1d10') || JSON.stringify(s.extras.attacks).includes('1к10'));
});

test('2024 Sorcerer 10: two more Metamagic options beside an optional replacement', () => {
  const before = nine('sorcerer', 'draconic'), held = state(before).extras.features.filter(f => f.name.startsWith('Метамагия: ')).length;
  assert.equal(held, 2);
  const g = groups(before, draft(before)).find(x => x.id === 'metamagic');
  assert.equal(g.count, 2);
  assert.equal(g.options.length, Object.keys(OPTIONS.METAMAGIC).length - 2);
  const first = draft(before).choices.metamagic, gone = before.advancement.entries[0].choices.metamagic[0];
  const adds = offered(before, 'metamagic_add', {metamagic_remove: gone});
  assert.ok(adds.length && adds.every(id => !first.includes(id)));
  const c = ten(before, {metamagic_remove: gone, metamagic_add: adds[0]});
  const after = state(c).extras.features.filter(f => f.name.startsWith('Метамагия: '));
  assert.equal(after.length, 4);
  assert.ok(!after.some(f => f.name === 'Метамагия: ' + OPTIONS.METAMAGIC[gone].label));
});

test('2024 battle master 10: two more manoeuvres, one replacement and dice of d10', () => {
  const before = nine('fighter', 'battle-master'), list = groups(before, draft(before));
  assert.equal(list.find(g => g.id === 'maneuvers').count, 2);
  assert.ok(list.some(g => g.id === 'maneuver_remove'));
  const s = state(ten(before, {}));
  assert.equal(s.extras.features.filter(f => f.name.startsWith('Приём: ')).length, 7);
  assert.equal(pools(s)['Кости превосходства (к10)'], 5);
  assert.equal(pools(s)['Кости превосходства (к8)'], undefined);
});

test('2024 third casters get a third Wizard cantrip at level 10; the trickster is not offered Mage Hand', () => {
  for (const [cls, sub] of [['fighter', 'eldritch-knight'], ['rogue', 'arcane-trickster']]) {
    const before = nine(cls, sub), ids = offered(before, 'cantrip_new');
    assert.ok(ids.length > 1, cls);
    assert.ok(cls !== 'rogue' || !ids.includes('mage-hand'));
    for (const id of casting(state(before), cls).cantrips) assert.ok(!ids.includes(id), id);
    assert.equal(casting(state(ten(before, {})), cls).cantrips.length, 3 + (cls === 'rogue' ? 1 : 0), cls);
  }
});

test('2024 Barbarian and Fighter 10 master one more kind of weapon, listed on the sheet', () => {
  for (const [cls, sub, count] of [['barbarian', 'zealot', 4], ['fighter', 'champion', 5]]) {
    const before = nine(cls, sub), c = ten(before, {}), s = state(c);
    assert.equal(s.extras.weaponMastery.length, count, cls);
    assert.equal(feature(s, 'Оружейное мастерство').split(';').length, count, cls);
  }
});

test('2024 druid 10: Land’s Aid rolls 3d6, the stars 2d8, the land decides the resistance', () => {
  const land = state(ten(nine('druid', 'land', {'druid 3': {land: 'polar'}}), {}));
  assert.match(feature(land, 'Помощь земли'), /3к6/);
  assert.match(feature(land, 'Защита природы'), /холоду/);
  assert.match(feature(state(ten(nine('druid', 'stars'), {})), 'Созвездие: Лучник'), /2к8/);
});

test('2024 Rogue 10 takes another Ability Score Improvement or feat', () => {
  const before = nine('rogue', 'thief'), c = ten(before, asi('dexterity'));
  assert.equal(state(c).stats.abilities.dexterity - state(before).stats.abilities.dexterity, 2);
  const taken = ten(before, feat('speedy'));
  assert.ok(names(state(taken)).includes('Черта: ' + L.label('speedy')));
});

const T10 = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2};
const MULTI = [
  // [path, shared slots, pact]
  ['cleric wizard cleric wizard cleric wizard cleric wizard cleric wizard', T10, null],
  ['bard sorcerer bard sorcerer bard sorcerer bard sorcerer bard sorcerer', T10, null],
  ['paladin sorcerer paladin sorcerer paladin sorcerer paladin sorcerer paladin sorcerer', {1: 4, 2: 3, 3: 3, 4: 2}, null],
  ['fighter fighter fighter fighter fighter wizard wizard wizard wizard wizard', null, null],
  ['fighter rogue fighter rogue fighter rogue fighter rogue fighter fighter', null, null],
  ['barbarian monk warlock barbarian monk warlock barbarian monk warlock barbarian', null, {level: 2, count: 2}]
];
test('2024 multiclass at character level 10: circles and improvements follow the class level', () => {
  for (const [path, slots, pact] of MULTI) {
    const c = build(words(path)), s = state(c);
    sound(c, path);
    assert.equal(c.level, 10, path);
    assert.equal(s.stats.proficiencyBonus, 4, path);
    if (slots) assert.deepEqual(clone(s.extras.spellcasting?.slotTiers), slots, path);
    if (pact) assert.deepEqual(clone(s.extras.spellcasting?.pactSlots), pact, path);
    for (const x of s.extras.spellcastingByClass || []) {
      const half = x.classId === 'paladin' ? (x.level >= 9 ? 3 : x.level >= 5 ? 2 : 1) : Math.min(5, Math.ceil(x.level / 2));
      assert.ok([...x.prepared, ...x.spellbook].filter(id => !x.alwaysPrepared.includes(id)).every(id => S.SPELLS[id].level <= half), `${path} ${x.classId}`);
    }
    // Magical Secrets belongs to Bard level 10, not to character level 10.
    const bard = casting(s, 'bard');
    if (bard) assert.ok(bard.prepared.every(id => [1, 2, 3].some(level => (S.LISTS.bard[level] || []).includes(id))), path);
  }
});

test('2024 journals saved before level 10 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level8', 'ledger-2024-level9']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    let up = character;
    while (up.level < 10) up = levelUp(up);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
