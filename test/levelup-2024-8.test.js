'use strict';
// PHB 2024 character level 8: Ability Score Improvements and feats that pile up, table growth, Wild Shape, multiclass, old
// journals and the LSS round trip. Expected numbers are written by hand from the PHB (5etools XPHB) tables, never from program output.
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

test('2024 level 8 is the limit: an Ability Score Improvement for every class and nothing else to choose', () => {
  assert.equal(L.maxLevel, 8);
  for (const cls of Object.keys(CLASSES)) {
    const c = solo(cls, 7, {sub: Object.keys(CLASSES[cls].subclasses)[0]});
    const ids = groups(c, draft(c)).map(g => g.id);
    for (const id of ['asi_mode', 'asi_ability']) assert.ok(ids.includes(id), `${cls}: ${id}`);
    assert.ok(!ids.some(id => ['subclass', 'maneuvers', 'invocations', 'mastery_add', 'savant_spells', 'style', 'extra_style'].includes(id)), `${cls}: ${ids}`);
  }
});

// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 8.
const T8 = {1: 4, 2: 3, 3: 3, 4: 2}, H8 = {1: 4, 2: 3};
const CLASS = {
  barbarian: {hp: 85, speed: 40, pools: {'Ярость': 4}},
  bard: {hp: 67, cast: [3, 12, T8]},
  cleric: {hp: 67, cast: [4, 12, T8], pools: {'Проведение божественности': 3}},
  druid: {hp: 67, cast: [3, 12, T8], pools: {'Дикий облик': 3}},
  fighter: {hp: 76, pools: {'Второе дыхание': 3, 'Всплеск действий': 1}},
  monk: {hp: 67, speed: 45, pools: {'Очки сосредоточенности': 8}},
  paladin: {hp: 76, cast: [0, 7, H8], pools: {'Возложение рук (хиты)': 40, 'Проведение божественности (паладин)': 2}},
  ranger: {hp: 76, speed: 40, cast: [0, 7, H8], pools: {'Метка охотника без ячейки': 3}},
  rogue: {hp: 67},
  sorcerer: {hp: 58, cast: [5, 12, T8], pools: {'Очки чародейства': 8}},
  warlock: {hp: 67, cast: [3, 9, {level: 4, count: 2}]},
  wizard: {hp: 58, cast: [4, 12, T8]}
};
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
// The level-4 improvement gives the Constitution of the table above; level 8 raises an ability that leaves the hit points alone.
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 8`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub, other = {}] of list) {
    // The fighter also has an improvement at level 6: it goes to Dexterity.
    const want = {...CLASS[cls], ...other}, before = solo(cls, 7, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity')}});
    const c = levelUp(before, cls, {picks: asi(NEXT[cls])}), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 8, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 3, where);
    assert.equal(s.stats.abilities[NEXT[cls]], 16, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    if (want.speed) assert.equal(s.stats.speed, want.speed, `${where} speed`);
    for (const [name, max] of Object.entries(want.pools || {})) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    // No class or subclass gets a new feature at level 8: the only new line is the improvement.
    const had = names(state(before)), fresh = names(s).filter(name => !had.includes(name));
    assert.deepEqual(fresh, [], where);
    assert.equal(names(s).filter(name => name === 'Увеличение характеристик').length, cls === 'fighter' ? 3 : 2, where);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${where} slots`);
      assert.equal(x.prepared.filter(id => !x.alwaysPrepared.includes(id)).length, prepared, `${where} prepared`);
    }
  }
});

test('2024 druid 8: eight known forms, a higher challenge rating and flying forms', () => {
  const land = solo('druid', 7, {sub: 'land'}), moon = solo('druid', 7, {sub: 'moon'});
  assert.match(feature(state(land), 'Дикий облик'), /Известно 6 обликов без скорости полёта.*опасности — 1\/2, временные хиты — 7/);
  assert.match(feature(state(levelUp(land)), 'Дикий облик'), /Известно 8 обликов, среди них можно со скоростью полёта.*опасности — 1, временные хиты — 8/);
  const s = state(levelUp(moon));
  assert.match(feature(s, 'Дикий облик'), /8 обликов.*скоростью полёта.*опасности — 2 /);
  assert.match(feature(s, 'Облики круга'), /опасности зверя до 2,.*временные хиты — 24/);
});

test('2024 fighter 8: three improvements and feats pile up, never above 20', () => {
  // 14 + 2 + 2 + 2 = 20 Strength; Constitution raised twice reaches back to every earlier level.
  const strong = fighter(asi('strength'), asi('strength'), asi('strength'));
  assert.equal(state(strong).stats.abilities.strength, 20);
  sound(strong, 'strength');
  assert.equal(names(state(strong)).filter(n => n === 'Увеличение характеристик').length, 3);
  const tough = fighter(asi('constitution'), asi('constitution'), asi('dexterity'));
  assert.equal(state(tough).stats.abilities.constitution, 18);
  assert.equal(state(tough).stats.hp, 10 + 7 * 6 + 8 * 4);
  // At 20 the score is offered to a feat but no longer to an improvement; a capped raise adds what is left.
  const capped = solo('fighter', 7, {sub: 'champion', picks: {'fighter 4': asi('strength'), 'fighter 6': asi('strength')}});
  assert.equal(state(capped).stats.abilities.strength, 18);
  const top = levelUp(capped, 'fighter', {picks: asi('strength')});
  assert.equal(state(top).stats.abilities.strength, 20);
  const full = fighter(asi('strength'), asi('strength'), feat('athlete', {feat_ability: 'strength'}));
  assert.equal(state(full).stats.abilities.strength, 19);
  const eight = fighter(asi('strength'), asi('strength'), asi(['strength', 'constitution']));
  assert.equal(state(eight).stats.abilities.strength, 19);
  assert.equal(state(eight).stats.abilities.constitution, 15);
});

test('2024 level 8: a feat is offered again only when it repeats, and requirements see earlier increases', () => {
  const c = solo('fighter', 7, {sub: 'champion', picks: {'fighter 4': feat('athlete', {feat_ability: 'strength'}), 'fighter 6': feat('tough')}});
  const list = offered(c, 'feat', {asi_mode: 'feat'});
  for (const id of ['athlete', 'tough']) assert.ok(!list.includes(id), id);
  for (const id of ['skilled', 'magic-initiate']) assert.ok(list.includes(id), id);
  // Elemental Adept repeats with another damage type and needs spellcasting.
  const wizard = solo('wizard', 7, {sub: 'evoker', picks: {'wizard 4': feat('elemental-adept', {feat_ability: 'intelligence', feat_element: 'fire'})}});
  assert.ok(offered(wizard, 'feat', {asi_mode: 'feat'}).includes('elemental-adept'));
  assert.ok(!offered(wizard, 'feat_element', {asi_mode: 'feat', feat: 'elemental-adept'}).includes('fire'));
  const twice = levelUp(wizard, 'wizard', {picks: feat('elemental-adept', {feat_ability: 'wisdom', feat_element: 'cold'})}), s = state(twice);
  sound(twice, 'two adepts');
  assert.equal(names(s).filter(n => n === 'Черта: Стихийный адепт').length, 2);
  assert.deepEqual([s.stats.abilities.intelligence, s.stats.abilities.wisdom], [15, 15]);
  // Charisma 12 becomes 14 by the level-4 improvement and opens Actor (13+) only after it.
  const plain = solo('sorcerer', 3, {sub: 'draconic', extra: {abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 11}}});
  assert.ok(!offered(plain, 'feat', {asi_mode: 'feat'}).includes('actor'));
  const raised = solo('sorcerer', 7, {sub: 'draconic', picks: {'sorcerer 4': asi('charisma')}, extra: {abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 11}}});
  assert.ok(offered(raised, 'feat', {asi_mode: 'feat'}).includes('actor'));
});

test('2024 level 8: Tough, repeated Skilled and three Magic Initiates', () => {
  const tough = fighter(asi('constitution'), asi('strength'), feat('tough'));
  assert.equal(state(tough).stats.hp, 10 + 7 * 6 + 8 * 3 + 2 * 8);
  const skilled = fighter(feat('skilled'), feat('skilled'), feat('skilled'));
  sound(skilled, 'skilled');
  const s = state(skilled), held = [...s.proficiencies.skills, ...s.proficiencies.tools];
  assert.equal(held.length, new Set(held).size);
  assert.equal(names(s).filter(n => n === 'Черта: Одарённый').length, 3);
  const magic = (list, ability) => feat('magic-initiate', {feat_magic_list: list, feat_magic_ability: ability});
  const two = solo('fighter', 7, {sub: 'champion', picks: {'fighter 4': magic('cleric', 'wisdom'), 'fighter 6': magic('druid', 'wisdom')}});
  assert.ok(offered(two, 'feat', {asi_mode: 'feat'}).includes('magic-initiate'));
  assert.deepEqual(offered(two, 'feat_magic_list', {asi_mode: 'feat', feat: 'magic-initiate'}), ['wizard']);
  const three = levelUp(two, 'fighter', {picks: magic('wizard', 'intelligence')});
  sound(three, 'three lists');
  assert.equal(names(state(three)).filter(n => n === 'Черта: Посвящённый в магию').length, 3);
});

test('2024 level 8: prepared counts follow the class table, not the raised ability', () => {
  const before = solo('cleric', 7, {sub: 'life'}), up = levelUp(before, 'cleric', {picks: asi('wisdom')});
  const [low, high] = [before, up].map(c => casting(state(c), 'cleric'));
  assert.deepEqual([low.preparedCount, high.preparedCount], [11, 12]);
  assert.equal(high.saveDC, low.saveDC + 1);
  // Wisdom raised by a level of another class leaves the first class's prepared count alone and moves its numbers.
  const mixed = build(words('cleric wizard wizard wizard cleric cleric cleric'), {subs: {cleric: 'light', wizard: 'evoker'}, picks: {'cleric 4': asi('strength')}});
  const next = levelUp(mixed, 'wizard', {picks: asi('wisdom')});
  assert.equal(casting(state(next), 'cleric').preparedCount, casting(state(mixed), 'cleric').preparedCount);
  assert.equal(casting(state(next), 'cleric').saveDC, casting(state(mixed), 'cleric').saveDC + 1);
});

test('2024 multiclass at character level 8: improvements by class level, shared slots, circles by class', () => {
  const rows = [
    // [path, shared slots, pact, class levels with an improvement]
    ['fighter fighter fighter fighter wizard wizard wizard wizard', null, null, 2],
    ['cleric wizard cleric wizard cleric wizard cleric wizard', T8, null, 2],
    ['paladin sorcerer paladin sorcerer paladin sorcerer paladin sorcerer', {1: 4, 2: 3, 3: 3}, null, 2],
    ['warlock bard warlock bard warlock bard warlock bard', {1: 4, 2: 3}, {level: 2, count: 2}, 2],
    ['barbarian monk barbarian monk barbarian monk barbarian monk', null, null, 2],
    ['rogue rogue rogue rogue rogue ranger ranger ranger', null, null, 1]
  ];
  for (const [path, slots, pact, improvements] of rows) {
    const c = build(words(path)), s = state(c);
    sound(c, path);
    assert.equal(c.level, 8, path);
    if (slots !== null) assert.deepEqual(clone(s.extras.spellcasting?.slotTiers), slots, path);
    assert.deepEqual(clone(s.extras.spellcasting?.pactSlots || null), pact, path);
    assert.equal(names(s).filter(n => n === 'Увеличение характеристик').length, improvements, path);
    for (const x of s.extras.spellcastingByClass || []) assert.ok([...x.prepared, ...x.spellbook].filter(id => !x.alwaysPrepared.includes(id)).every(id => S.SPELLS[id].level <= Math.ceil(x.level / 2)), `${path} ${x.classId}`);
  }
  // Fighter 6 takes its second improvement, the other class at level 2 none.
  const six = build(words('fighter wizard wizard fighter fighter fighter fighter fighter'));
  assert.equal(names(state(six)).filter(n => n === 'Увеличение характеристик').length, 2);
});

test('2024 multiclass: every pair of classes reaches character level 8 with both improvements', () => {
  const ids = Object.keys(CLASS);
  for (const [a, b] of ids.map((id, i) => [id, ids[(i + 5) % ids.length]])) {
    const c = build([a, a, a, a, b, b, b, b]);
    assert.equal(c.level, 8, `${a} ${b}`);
    sound(c, `${a} ${b}`);
    assert.equal(names(state(c)).filter(n => n === 'Увеличение характеристик').length, 2, `${a} ${b}`);
  }
});

// The journals and their sheets were written by the code of the level-7 branch, before level 8.
test('2024 journals of levels 1-7 saved before level 8 are read unchanged and go up', () => {
  const saved = require('./fixtures/ledger-2024-level7.json');
  assert.deepEqual([...new Set(Object.values(saved).map(x => x.character.level))].sort(), [5, 7]);
  for (const [name, {character, hp, features, spells}] of Object.entries({...require('./fixtures/ledger-2024-level6.json'), ...saved})) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    // Wild Shape at level 8 changes words, not names.
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    if (character.level !== 7) continue;
    const up = levelUp(character);
    assert.equal(up.level, 8, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, 6)), character.advancement.entries, name);
  }
});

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
// A sheet read by its text: the improvements and feats come from the plan alone, the rest is answered as the hero had it.
const FROM_SHEET = /^(?:asi_|feat|extra_style$)/;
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

const magic = (list, ability) => feat('magic-initiate', {feat_magic_list: list, feat_magic_ability: ability});
const LSS = [
  ['three improvements', () => fighter(asi('strength'), asi(['strength', 'constitution']), asi('constitution'))],
  ['the same improvement twice', () => fighter(asi('constitution'), asi('constitution'), asi('dexterity'))],
  ['capped', () => fighter(asi('strength'), feat('athlete', {feat_ability: 'strength'}), asi(['strength', 'constitution']))],
  ['three feats', () => fighter(feat('athlete', {feat_ability: 'dexterity'}), feat('durable'), feat('resilient', {feat_ability: 'wisdom'}))],
  ['skills of two feats', () => fighter(feat('observant', {feat_ability: 'wisdom', feat_skill: 'perception'}), asi('constitution'), feat('keen-mind', {feat_skill: 'history'}))],
  ['Tough and Skilled', () => fighter(feat('tough'), asi('constitution'), feat('skilled'))],
  ['Skilled and a later Keen Mind', () => fighter(feat('skilled', {feat_prof_0: 'sleight_of_hand', feat_prof_1: 'nature', feat_prof_2: 'forgery_kit'}), asi('intelligence'), feat('keen-mind', {feat_skill: 'investigation'}))],
  ['three times Skilled', () => fighter(feat('skilled'), feat('skilled'), feat('skilled'))],
  ['three Magic Initiates', () => fighter(magic('cleric', 'wisdom'), magic('druid', 'wisdom'), magic('wizard', 'intelligence'))],
  ['a fighting style as a feat', () => fighter(feat('defense'), asi('constitution'), feat('tough'))],
  ['two Elemental Adepts', () => solo('wizard', 8, {sub: 'evoker', picks: {'wizard 4': feat('elemental-adept', {feat_ability: 'intelligence', feat_element: 'fire'}), 'wizard 8': feat('elemental-adept', {feat_ability: 'wisdom', feat_element: 'cold'})}})],
  ['armour training in turn', () => solo('wizard', 8, {sub: 'abjurer', picks: {'wizard 4': feat('lightly-armored', {feat_ability: 'dexterity'}), 'wizard 8': feat('moderately-armored', {feat_ability: 'strength'})}})],
  ['feat spells', () => solo('cleric', 8, {sub: 'life', picks: {'cleric 4': feat('fey-touched', {feat_ability: 'wisdom'}), 'cleric 8': feat('ritual-caster', {feat_ability: 'intelligence'})}})],
  ['multiclass 4/4', () => build(words('fighter fighter fighter fighter wizard wizard wizard wizard'), {subs: {fighter: 'champion', wizard: 'evoker'}, picks: {'fighter 4': asi('strength'), 'wizard 4': feat('tough')}})]
];

test('2024 LSS: level 8 is restored from the creator mark exactly and merges without doubled lines', () => {
  for (const [name, make] of LSS) {
    const c = make(), out = exportOf(c), character = imported(out[0]);
    assert.equal(character.lssImport.restore.entries.length, 7, name);
    const back = restored(character);
    assert.deepEqual(view(back), view(c), name);
    const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
    assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
    assert.deepEqual(merged[0].spells, out[0].spells, name);
  }
});

test('2024 LSS: without the mark every improvement and feat of level 8 returns with its own ability and details', () => {
  for (const [name, make] of LSS) {
    const c = make(), back = restoredByText(c);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

test('2024 LSS: a feat of the other class with the same class level does not displace the improvement', () => {
  let c = create({class: 'fighter', abilityMethod: 'manual', abilities: Object.fromEntries(R.ABILITIES.map(id => [id, 14]))});
  for (const [cls, picks] of [...Array(2).fill(['fighter', {}]), ['fighter', {asi_mode: 'plus2', asi_ability: 'strength'}], ...Array(3).fill(['wizard', {}]), ['wizard', {asi_mode: 'feat', feat: 'tough'}]]) c = levelUp(c, cls, {picks});
  const took = hero => hero.advancement.entries.filter(e => e.choices.asi_mode).map(e => [e.classId, e.choices.asi_mode, e.choices.feat || e.choices.asi_ability]);
  assert.deepEqual(took(restoredByText(c)), took(c));
});

test('2024 LSS: a list of Magic Initiate that the sheet does not settle is left to the player, not guessed', () => {
  // Every spell of the druid and cleric feats here is a wizard spell too, or could be.
  const pick = (list, ability, cantrips, spell) => feat('magic-initiate', {feat_magic_list: list, feat_magic_ability: ability, feat_magic_cantrips: cantrips, feat_magic_spell: spell});
  const c = fighter(pick('druid', 'charisma', ['thunderclap', 'poison-spray'], 'thunderwave'), pick('wizard', 'charisma', ['true-strike', 'friends'], 'grease'), pick('cleric', 'wisdom', ['light', 'mending'], 'detect-magic'));
  let next = imported(textOnly(exportOf(c)[0]));
  while ((next.level || 1) < 3) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    next = L.commit(next, {...p, choices: {...c.advancement.entries[(next.level || 1) - 1].choices}}, ctx);
  }
  const {choices} = I.buildRestorePlan(next, context(next), deps);
  assert.equal(choices.feat, 'magic-initiate');
  assert.ok([undefined, 'druid'].includes(choices.feat_magic_list), choices.feat_magic_list);
});
