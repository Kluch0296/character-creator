'use strict';
// PHB 2024 character level 17: features of every class and subclass, the growing numbers and the limit (XPHB class tables).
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

const SUBCLASSES = Object.fromEntries(Object.entries(CLASSES).map(([cls, x]) => [cls, Object.keys(x.subclasses)]));
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at14 = (cls, sub, extra = {}) => solo(cls, 14, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'cleric 7': {blessed_strikes: 'divine-strike'}, ...extra}});
const at15 = (cls, sub, extra = {}) => solo(cls, 15, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'fighter 14': asi('charisma'), 'cleric 7': {blessed_strikes: 'divine-strike'}, ...extra}});
const at16 = (cls, sub, extra = {}) => solo(cls, 16, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'fighter 14': asi('charisma'), [`${cls} 16`]: asi(NEXT[cls]), 'cleric 7': {blessed_strikes: 'divine-strike'}, ...extra}});

// Features that first appear on the sheet at level 17.
const GAINED = {
  'cleric/life': ['Высшее исцеление'], 'cleric/light': ['Корона света'], 'cleric/trickery': ['Улучшенная двуличность'], 'cleric/war': ['Воплощение битвы'],
  'monk/mercy': ['Рука абсолютного милосердия'], 'monk/shadow': ['Покров теней'], 'monk/elements': ['Воплощение стихий'], 'monk/open-hand': ['Дрожащая ладонь'],
  'ranger/beast-master': ['Меткий охотник'], 'ranger/fey-wanderer': ['Меткий охотник'], 'ranger/gloom-stalker': ['Меткий охотник'], 'ranger/hunter': ['Меткий охотник'],
  'rogue/arcane-trickster': ['Вор заклинаний'], 'rogue/assassin': ['Смертельный удар'], 'rogue/soulknife': ['Раздирание разума'], 'rogue/thief': ['Воровские рефлексы']
};
// Cantrips, prepared spells and slots of level 17.
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1}, H = {1: 4, 2: 3, 3: 3, 4: 3, 5: 1};
const CAST = {bard: [4, 19, T], cleric: [5, 19, T], druid: [4, 19, T], paladin: [0, 14, H], ranger: [0, 14, H], sorcerer: [6, 19, T], warlock: [4, 14, {level: 5, count: 4}], wizard: [5, 22, T]};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 17`, () => {
  for (const sub of list) {
    const before = at16(cls, sub), where = `${cls}/${sub}`, found = groups(before, draft(before));
    for (const g of found) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.equal(found.some(g => g.id === 'asi_mode'), false, where);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 17, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 6, where);
    const had = names(state(before)), got = names(s).filter(name => !name.startsWith('Метамагия: '));
    assert.deepEqual(got.filter(name => !had.includes(name)).sort(), GAINED[where] || [], `${where}: new features`);
    assert.deepEqual(had.filter(name => !names(s).includes(name)), [], `${where}: nothing disappears`);
    const own = names(s).filter(name => name !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (CAST[cls]) {
      const [cantrips, prepared, slots] = CAST[cls], x = casting(s, cls);
      assert.deepEqual([x.cantripCount, x.preparedCount], [cantrips, prepared], where);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, where);
    }
  }
});

test('2024 level 17 is the limit', () => {
  assert.equal(L.maxLevel, 17);
  const c = levelUp(at16('wizard', 'evoker'));
  assert.equal(c.level, 17);
  assert.throws(() => L.begin(c, context(c)));
});

const up = (cls, sub, extra) => state(levelUp(at16(cls, sub, extra)));

test('2024 level 17: barbarian Brutal Strike deals 2d10 with two effects, Rage is used six times', () => {
  const s = up('barbarian', 'zealot');
  assert.match(feature(s, 'Жестокий удар'), /2к10 урона того же типа и два разных эффекта/);
  assert.doesNotMatch(feature(s, 'Жестокий удар'), /1к10/);
  assert.match(feature(s, 'Улучшенный жестокий удар'), /Потрясающий удар.*Расшатывающий удар.*2к10.*два разных эффекта/);
  const axe = s.extras.attacks.find(a => a.notes.some(n => n.startsWith('Жестокий удар')));
  assert.match(axe.notes.join(' '), /\+2к10 урона и два эффекта/);
  assert.equal(pools(s)['Ярость'], 6);
  assert.equal(pools(s)['Воин богов (к12)'], 7);
  assert.match(feature(s, 'Божественная ярость'), /1к6 \+ 8 /);
  assert.match(feature(s, 'Непреклонная ярость'), / 34 /);
});

test('2024 level 17: fighter has two Action Surges and three uses of Indomitable', () => {
  for (const sub of SUBCLASSES.fighter) {
    const before = state(at16('fighter', sub)), s = up('fighter', sub);
    assert.deepEqual([pools(before)['Всплеск действий'], pools(before)['Неукротимый']], [1, 2], sub);
    assert.deepEqual([pools(s)['Всплеск действий'], pools(s)['Неукротимый']], [2, 3], sub);
    assert.match(feature(s, 'Всплеск действий'), /Два использования/);
    assert.match(feature(s, 'Неукротимый'), /\+17 .*Три использования/);
  }
  const psi = up('fighter', 'psi-warrior');
  assert.equal(pools(psi)['Кости пси-энергии (к12)'], 12);
  assert.equal(pools(psi)['Кости пси-энергии (к10)'], undefined);
});

test('2024 level 17: cleric, monk and rogue subclass features carry their numbers', () => {
  const light = up('cleric', 'light');
  assert.equal(pools(light)['Корона света'], Math.max(1, light.stats.modifiers.wisdom));
  assert.match(feature(up('cleric', 'trickery'), 'Улучшенная двуличность'), / 17 хитов/);
  const mercy = up('monk', 'mercy');
  assert.equal(pools(mercy)['Рука абсолютного милосердия'], 1);
  assert.equal(pools(mercy)['Очки сосредоточенности'], 17);
  assert.match(feature(mercy, 'Рука абсолютного милосердия'), /4к10 \+ \d+ хитов/);
  assert.match(feature(mercy, 'Боевые искусства'), /к12/);
  assert.match(feature(up('monk', 'open-hand'), 'Дрожащая ладонь'), /на 17 дней.*Сл \d+\), 10к12/);
  assert.match(feature(up('monk', 'elements'), 'Воплощение стихий'), /1к12/);
  assert.match(feature(up('monk', 'elements'), 'Стихийный выброс'), /3к12/);
  for (const sub of SUBCLASSES.rogue) assert.match(feature(up('rogue', sub), 'Коварная атака'), /9к6/);
  assert.equal(pools(up('rogue', 'arcane-trickster'))['Вор заклинаний'], 1);
  assert.equal(pools(up('rogue', 'soulknife'))['Раздирание разума'], 1);
  assert.equal(pools(up('rogue', 'soulknife'))['Кости пси-энергии (к12)'], 12);
});

test('2024 level 17: oath and ranger spells of the fifth circle are always prepared', () => {
  const SPELLS = {paladin: {devotion: 'commune flame-strike', glory: 'legend-lore yolandes-regal-presence', ancients: 'commune-with-nature tree-stride', vengeance: 'hold-monster scrying'},
    ranger: {'fey-wanderer': 'mislead', 'gloom-stalker': 'seeming'}};
  for (const [cls, subs] of Object.entries(SPELLS)) for (const [sub, ids] of Object.entries(subs)) {
    const had = casting(state(at16(cls, sub)), cls).alwaysPrepared, x = casting(up(cls, sub), cls);
    for (const id of words(ids)) {
      assert.ok(x.alwaysPrepared.includes(id) && !had.includes(id), `${sub}: ${id}`);
      assert.equal(S.SPELLS[id].level, 5);
    }
  }
});

test('2024 level 17: growing numbers of the other classes, the proficiency bonus and the fourth cantrip die', () => {
  assert.equal(pools(up('paladin', 'devotion'))['Возложение рук (хиты)'], 85);
  assert.equal(pools(up('druid', 'land'))['Дикий облик'], 4);
  assert.match(feature(up('druid', 'moon'), 'Облики круга'), /до 5,.*временные хиты — 51/);
  assert.equal(pools(up('ranger', 'hunter'))['Метка охотника без ячейки'], 6);
  assert.equal(pools(up('sorcerer', 'draconic'))['Очки чародейства'], 17);
  assert.match(feature(up('sorcerer', 'clockwork'), 'Чародейское восстановление'), /до 8 /);
  assert.match(feature(up('warlock', 'fiend'), 'Магия договора'), /Четыре ячейки 5-го круга/);
  assert.equal(pools(up('warlock', 'celestial'))['Лечащий свет (к6)'], 18);
  assert.match(feature(up('wizard', 'evoker'), 'Магическое восстановление'), / 9,/);
  assert.match(feature(up('bard', 'lore'), 'Мастер на все руки'), /\+3/);
  for (const [cls, sub, id, die] of [['wizard', 'evoker', 'fire-bolt', '10'], ['cleric', 'life', 'sacred-flame', '8']]) {
    const cantrips = s => s.extras.attacks.filter(a => a.cantripId === id), before = state(at16(cls, sub));
    if (!cantrips(before).length) continue;
    assert.ok(cantrips(before)[0].damage.startsWith(`3d${die}`), id);
    assert.ok(cantrips(up(cls, sub))[0].damage.startsWith(`4d${die}`), id);
  }
  const dragon = state(levelUp(solo('wizard', 16, {sub: 'evoker', extra: {race: 'dragonborn', creation_dragonborn_ancestry: 'red'}})));
  assert.match(feature(dragon, 'Оружие дыхания: урон'), /^4к10 /);
  assert.equal(dragon.extras.resources.find(r => r.name === 'Оружие дыхания').max, 6);
});
