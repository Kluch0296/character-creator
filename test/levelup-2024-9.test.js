'use strict';
// PHB 2024 character level 9: class and subclass features, the proficiency bonus of +4, circle 5, multiclass and old journals.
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

const T9 = {1: 4, 2: 3, 3: 3, 4: 3, 5: 1}, H9 = {1: 4, 2: 3, 3: 2};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 9.
const CLASS = {
  barbarian: {hp: 95, speed: 40, pools: {'Ярость': 4}, fresh: ['Жестокий удар']},
  bard: {hp: 75, cast: [3, 14, T9], fresh: []},
  cleric: {hp: 75, cast: [4, 14, T9], pools: {'Проведение божественности': 3}, fresh: []},
  druid: {hp: 75, cast: [3, 14, T9], pools: {'Дикий облик': 3}, fresh: []},
  fighter: {hp: 85, pools: {'Второе дыхание': 3, 'Всплеск действий': 1, 'Неукротимый': 1}, fresh: ['Неукротимый', 'Тактическое решение']},
  monk: {hp: 75, speed: 45, pools: {'Очки сосредоточенности': 9}, fresh: ['Движение акробата']},
  paladin: {hp: 85, cast: [0, 9, H9], pools: {'Возложение рук (хиты)': 45, 'Проведение божественности (паладин)': 2}, fresh: ['Порицание врагов']},
  ranger: {hp: 85, speed: 40, cast: [0, 9, H9], pools: {'Метка охотника без ячейки': 4}, fresh: ['Экспертность']},
  rogue: {hp: 75, fresh: []},
  sorcerer: {hp: 65, cast: [5, 14, T9], pools: {'Очки чародейства': 9}, fresh: []},
  warlock: {hp: 75, cast: [3, 10, {level: 5, count: 2}], pools: {'Связь с покровителем без ячейки': 1}, fresh: ['Связь с покровителем']},
  wizard: {hp: 65, cast: [4, 14, T9], fresh: []}
};
const PART = {
  'arcane-trickster': {fresh: ['Магическая засада']}, assassin: {fresh: ['Мастер проникновения']}, soulknife: {fresh: ['Клинки души']}, thief: {fresh: ['Совершенная скрытность']},
  draconic: {hp: 74}, 'eldritch-knight': {cast: [2, 6, {1: 4, 2: 2}]}
};
// Always prepared from class level 9; the circle 3 spells are the Paladin's and Ranger's.
const ALWAYS9 = {life: 'greater-restoration mass-cure-wounds', light: 'flame-strike scrying', trickery: 'dominate-person modify-memory', war: 'hold-monster steel-wind-strike',
  moon: 'mass-cure-wounds', sea: 'conjure-elemental hold-monster', devotion: 'beacon-of-hope dispel-magic', glory: 'haste protection-from-energy', ancients: 'plant-growth protection-from-energy', vengeance: 'haste protection-from-energy',
  'fey-wanderer': 'summon-fey', 'gloom-stalker': 'fear', aberrant: 'telepathic-bond telekinesis', clockwork: 'greater-restoration wall-of-force', draconic: 'legend-lore summon-dragon',
  archfey: 'dominate-person seeming contact-other-plane', celestial: 'greater-restoration summon-celestial contact-other-plane', fiend: 'geas insect-plague contact-other-plane', 'great-old-one': 'modify-memory telekinesis contact-other-plane'};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at8 = (cls, sub) => solo(cls, 8, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls])}});

test('2024 level 9 is the limit', () => {
  assert.equal(L.maxLevel, 9);
  const c = levelUp(solo('wizard', 8, {sub: 'evoker'}));
  assert.equal(c.level, 9);
  assert.throws(() => L.begin(c, context(c)));
});

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 9`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub] of list) {
    const want = {...CLASS[cls], ...PART[sub]}, before = at8(cls, sub), c = levelUp(before), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 9, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 4, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    if (want.speed || sub === 'glory') assert.equal(s.stats.speed, want.speed || 40, `${where} speed`);
    for (const [name, max] of Object.entries(want.pools || {})) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    const had = names(state(before));
    for (const name of [...CLASS[cls].fresh, ...(PART[sub]?.fresh || [])]) assert.ok(!had.includes(name) || name === 'Экспертность', `${where}: ${name} is new`);
    for (const name of [...CLASS[cls].fresh, ...(PART[sub]?.fresh || [])]) assert.ok(names(s).includes(name), `${where}: ${name}`);
    for (const id of words(ALWAYS9[sub])) assert.ok(s.extras.spells.some(x => x.id === id && x.limitExempt), `${where}: ${id}`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${where} slots`);
      assert.equal(x.prepared.filter(id => !x.alwaysPrepared.includes(id)).length, prepared, `${where} prepared`);
      const ability = x.ability, mod = Math.floor((s.stats.abilities[ability] - 10) / 2);
      assert.equal(x.saveDC, 12 + mod, `${where} DC`);
      assert.equal(x.attackBonus, 4 + mod, `${where} attack`);
    }
  }
});

test('2024 druid of the land 9: the circle spells of each land', () => {
  for (const [land, spell] of [['arid', 'wall-of-stone'], ['polar', 'cone-of-cold'], ['temperate', 'tree-stride'], ['tropical', 'insect-plague']]) {
    const c = levelUp(solo('druid', 8, {sub: 'land', picks: {'druid 3': {land}}}));
    assert.ok(state(c).extras.spells.some(x => x.id === spell && x.limitExempt), land);
  }
});

test('2024 level 9: Rage damage is +3 in every line that counts it', () => {
  const text = (sub, name) => feature(state(levelUp(at8('barbarian', sub))), name);
  assert.match(text('berserker', 'Ярость'), /\+3 к урону атак от Силы/);
  assert.match(text('berserker', 'Бешенство'), /ещё 3к6 урона/);
  assert.match(text('world-tree', 'Жизненная сила Древа'), /3к6 временных хитов.*/);
  assert.match(text('zealot', 'Фанатичная сосредоточенность'), /урону ярости \(\+3\)/);
  assert.match(feature(state(at8('barbarian', 'berserker')), 'Бешенство'), /ещё 2к6 урона/);
  const s = state(levelUp(at8('barbarian', 'berserker')));
  assert.ok(s.extras.attacks.filter(row => row.ability === 'strength').every(row => row.notes.some(n => n.startsWith('Жестокий удар'))));
});

test('2024 level 9: features that need the new proficiency bonus', () => {
  const beast = state(levelUp(solo('ranger', 8, {sub: 'beast-master'})));
  // Wisdom 14 (+2): attack +4+2, Wisdom save of the beast +2+4.
  assert.match(feature(beast, 'Удар зверя'), /\+6 к попаданию/);
  assert.match(feature(beast, 'Первичный спутник: Земной зверь'), /МДР 14 \(\+2, спасбросок \+6\).*\+4/);
  assert.match(feature(state(levelUp(solo('rogue', 8, {sub: 'soulknife'}))), 'Психический шёпот'), /не больше 4\)/);
  assert.match(feature(state(levelUp(solo('fighter', 8, {sub: 'eldritch-knight'}))), 'Заклинания мистического рыцаря'), /Сл спасброска 14, бонус атаки \+6/);
  assert.match(feature(state(levelUp(solo('rogue', 8, {sub: 'thief'}))), 'Хитрый удар'), /Сл \d+/);
});

test('2024 level 9: eight Psionic Energy Dice and a level 5 slot from Font of Magic', () => {
  for (const [cls, sub] of [['fighter', 'psi-warrior'], ['rogue', 'soulknife']]) {
    const s = state(levelUp(at8(cls, sub)));
    assert.equal(pools(s)['Кости пси-энергии (к8)'], 8, sub);
    assert.match(feature(s, 'Псионическая сила'), /^Восемь /, sub);
  }
  assert.match(feature(state(levelUp(at8('sorcerer', 'draconic'))), 'Источник магии'), /5-го круга — 7 очков/);
});

test('2024 level 9: species and feat pools and lines follow the bonus', () => {
  const hero = (race, extra) => { let c = create({class: 'fighter', race, ...extra}); for (let i = 1; i < 8; i++) c = levelUp(c, 'fighter', i === 2 ? {subclass: 'champion'} : {}); return c; };
  for (const [race, extra, name] of [['orc', {}, 'Выброс адреналина'], ['dwarf', {}, 'Знание камня'], ['dragonborn', {creation_dragonborn_ancestry: 'red'}, 'Оружие дыхания']]) {
    const low = hero(race, extra), high = levelUp(low), pool = c => state(c).extras.resources.find(r => r.name === name)?.max;
    assert.deepEqual([pool(low), pool(high)], [3, 4], name);
  }
  const aasimar = levelUp(hero('aasimar', {}));
  assert.ok(state(aasimar).extras.resources.some(r => r.name === 'Исцеляющие руки (4к4)'));
  const fighter = solo('fighter', 8, {sub: 'champion', picks: {'fighter 4': feat('great-weapon-master', {feat_ability: 'strength'}), 'fighter 6': feat('chef', {feat_ability: 'wisdom'}), 'fighter 8': feat('lucky')}});
  const s = state(levelUp(fighter));
  assert.equal(pools(s)['Угощения повара'], 4);
  assert.equal(s.extras.resources.find(r => r.name === 'Очки удачи').max, 4);
});

test('2024 level 9: a Ritual Caster takes one more ritual when the bonus rises', () => {
  const c = solo('cleric', 8, {sub: 'life', picks: {'cleric 4': feat('ritual-caster', {feat_ability: 'wisdom'})}});
  assert.ok(groups(c, draft(c)).some(g => g.id === 'feat_ritual_add' && g.count === 1));
  const rituals = x => x.extras.spells.filter(spell => spell.source === 'Черта: Ритуальный заклинатель').length;
  assert.deepEqual([rituals(state(c)), rituals(state(levelUp(c)))], [3, 4]);
});

// rules-2024.js counts the skills of the 2024 edition: Jack of All Trades is half the bonus there. Initiative is not a skill check.
test('2024 bard 9: Jack of All Trades +2 on skills without proficiency, four Expertises, no change to initiative', () => {
  const before = at8('bard', 'valor'), c = levelUp(before), s = state(c), {skills, proficiencies, modifiers, initiative} = s.stats;
  const untrained = Object.keys(R.SKILLS).find(id => !proficiencies.skills.includes(id));
  assert.equal(skills[untrained] - modifiers[R.SKILL_ABILITIES[untrained]], 2);
  assert.equal(initiative, modifiers.dexterity);
  assert.equal(proficiencies.expertise.length - state(before).proficiencies.expertise.length, 2);
  for (const id of proficiencies.expertise) assert.equal(skills[id] - modifiers[R.SKILL_ABILITIES[id]], 8, id);
  assert.match(feature(s, 'Экспертность'), /в четырёх навыках: /);
});

test('2024 ranger 9: two more Expertises, asked only among skills without it', () => {
  const before = at8('ranger', 'hunter'), list = offered(before, 'ranger_expertise');
  assert.ok(list.length >= 2);
  const held = state(before).proficiencies;
  assert.ok(list.every(id => held.skills.includes(id) && !held.expertise.includes(id)));
  const s = state(levelUp(before));
  assert.equal(s.proficiencies.expertise.length, held.expertise.length + 2);
});

test('2024 warlock 9: three new invocations, their requirements and the seventh invocation', () => {
  const plain = at8('warlock', 'fiend'), ids = offered(plain, 'invocations');
  assert.ok(ids.includes('visions-of-distant-realms'));
  const armed = solo('warlock', 8, {sub: 'fiend', picks: {'warlock 2': {invocations: ['pact-of-the-blade', 'pact-of-the-tome']}}});
  for (const id of ['gift-of-the-protectors', 'lifedrinker']) assert.ok(offered(armed, 'invocations').includes(id), id);
  const bare = solo('warlock', 8, {sub: 'fiend', picks: {'warlock 2': {invocations: ['devils-sight', 'eldritch-mind']}, 'warlock 5': {invocations: ['misty-visions', 'mask-of-many-faces']}, 'warlock 7': {invocations: 'fiendish-vigor'}}});
  for (const id of ['gift-of-the-protectors', 'lifedrinker']) assert.ok(!offered(bare, 'invocations').includes(id), id);
  const c = levelUp(plain, 'warlock', {picks: {invocations: 'visions-of-distant-realms'}}), s = state(c);
  assert.equal(c.advancement.entries.at(-1).choices.invocations, 'visions-of-distant-realms');
  assert.equal(s.extras.spells.find(x => x.id === 'arcane-eye' && x.status === 'invocation').slotless, true);
  assert.equal(names(s).filter(n => n.startsWith('Воззвание: ')).length, 7);
  assert.match(s.extras.spells.find(x => x.id === 'contact-other-plane').usage, /раз за долгий отдых без ячейки/);
});

test('2024 level 9: circle 5 is offered to full casters and the pact, not to half casters', () => {
  const circles = (c, id) => new Set((offered(c, id) || []).filter(v => v !== 'none').map(v => S.SPELLS[v].level));
  for (const [cls, id] of [['cleric', 'prepared'], ['druid', 'prepared'], ['bard', 'learn'], ['sorcerer', 'learn'], ['warlock', 'learn'], ['wizard', 'book_add']]) {
    const c = solo(cls, 8, {sub: Object.keys(CLASSES[cls].subclasses)[0]});
    assert.ok(circles(c, id).has(5), cls);
  }
  for (const cls of ['paladin', 'ranger']) {
    const found = circles(solo(cls, 8, {sub: Object.keys(CLASSES[cls].subclasses)[0]}), 'prepared');
    assert.ok(found.has(3) && !found.has(4), cls);
  }
  assert.equal(Object.values(S.SPELLS).filter(x => x.level === 5).length, 48);
  // Only the wizard's school spell of this level, at any circle up to 5.
  const evoker = solo('wizard', 8, {sub: 'evoker'});
  assert.ok((offered(evoker, 'savant_spells') || []).some(id => S.SPELLS[id].level === 5 && S.SPELLS[id].school === 'evo'));
  const lore = solo('bard', 8, {sub: 'lore'});
  const swap = offered(lore, 'lore_add', {lore_remove: L.inspect(lore, context(lore)).state.classStates.bard.picks.lore_discoveries[0]});
  assert.ok(swap.some(id => S.SPELLS[id].level === 5));
});

test('2024 level 9: no required choice is ever empty', () => {
  for (const [cls, list] of Object.entries(SUBCLASSES)) for (const [sub] of list) {
    const c = at8(cls, sub);
    for (const g of groups(c, draft(c))) assert.ok(g.count >= 1 && g.options.length >= g.count, `${cls}/${sub} ${g.id}`);
  }
});

