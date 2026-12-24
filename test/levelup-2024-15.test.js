'use strict';
// PHB 2024 character level 15: class and subclass features, the eighth circle, the limit and the old journals.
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
// What class level 15 brings (checked against the XPHB class and subclass feature lists).
const NEW = {barbarian: ['Непрерывная ярость'], monk: ['Полная сосредоточенность'], rogue: ['Скользкий ум']};
const NEW_SUB = {
  'battle-master': ['Неутомимость'], champion: ['Превосходные критические попадания'], 'eldritch-knight': ['Волшебный рывок'], 'psi-warrior': ['Оплот силы'],
  devotion: ['Кара защитника'], glory: ['Блестящая оборона'], ancients: ['Бессмертный страж'], vengeance: ['Душа мести'],
  'beast-master': ['Общие заклинания'], 'fey-wanderer': ['Туманный странник'], 'gloom-stalker': ['Теневое уклонение'], hunter: ['Защита превосходного охотника']
};
// Prepared spells and slots of level 15 (class tables of the XPHB).
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1}, H = {1: 4, 2: 3, 3: 3, 4: 2};
const CAST = {bard: [4, 18, T], cleric: [5, 18, T], druid: [4, 18, T], paladin: [0, 12, H], ranger: [0, 12, H], sorcerer: [6, 18, T], warlock: [4, 13, {level: 5, count: 3}], wizard: [5, 19, T]};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 15`, () => {
  for (const sub of list) {
    const before = at14(cls, sub), where = `${cls}/${sub}`;
    for (const g of groups(before, draft(before))) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.ok(!groups(before, draft(before)).some(g => g.id === 'asi_mode'), where);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 15, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 5, where);
    const had = names(state(before));
    for (const name of [...(NEW[cls] || []), ...(NEW_SUB[sub] || [])]) assert.ok(names(s).includes(name) && !had.includes(name), `${where}: ${name}`);
    const own = names(s).filter(name => name !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (CAST[cls]) {
      const [cantrips, prepared, slots] = CAST[cls], x = casting(s, cls);
      assert.deepEqual([x.cantripCount, x.preparedCount], [cantrips, prepared], where);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, where);
    }
  }
});

test('2024 level 15 is the limit', () => {
  assert.equal(L.maxLevel, 15);
  const c = levelUp(solo('wizard', 14, {sub: 'evoker'}));
  assert.equal(c.level, 15);
  assert.throws(() => L.begin(c, context(c)));
});

test('2024 level 15: numbers and texts that change with the level', () => {
  const up = (cls, sub, extra) => state(levelUp(at14(cls, sub, extra)));
  const barbarian = up('barbarian', 'berserker');
  assert.match(feature(barbarian, 'Ярость'), /10 минут, продлевать не нужно/);
  assert.equal(pools(barbarian)['Непрерывная ярость'], 1);
  assert.match(feature(state(at14('barbarian', 'berserker')), 'Ярость'), /до конца вашего следующего хода/);
  const bard = up('bard', 'lore');
  assert.ok(Object.keys(pools(bard)).includes('Бардовское вдохновение (к12)') && !Object.keys(pools(bard)).includes('Бардовское вдохновение (к10)'));
  const primal = up('druid', 'moon', {'druid 7': {elemental_fury: 'primal-strike'}});
  assert.match(feature(primal, 'Ярость стихий: Природный удар'), /2к8/);
  assert.match(feature(primal, 'Улучшенная ярость стихий'), /2к8 вместо 1к8/);
  assert.match(feature(primal, 'Дикий облик'), /опасности — 5 .*временные хиты — 45/);
  assert.match(feature(up('druid', 'land', {'druid 7': {elemental_fury: 'potent-spellcasting'}}), 'Улучшенная ярость стихий'), /300 футов/);
  const master = up('fighter', 'battle-master');
  assert.equal(pools(master)['Кости превосходства (к10)'], 6);
  assert.match(feature(master, 'Боевое превосходство'), /Шесть Костей/);
  assert.equal(names(master).filter(n => n.startsWith('Приём: ')).length, 9);
  const champion = up('fighter', 'champion');
  assert.ok(!names(champion).includes('Улучшенные критические попадания'));
  assert.ok(champion.extras.attacks.some(a => (a.notes || []).includes('Крит на 18–20')) && !JSON.stringify(champion.extras.attacks).includes('19–20'));
  assert.equal(pools(up('monk', 'mercy'))['Очки сосредоточенности'], 15);
  assert.match(feature(up('rogue', 'thief'), 'Коварная атака'), /8к6/);
  const rogue = up('rogue', 'thief');
  for (const id of ['wisdom', 'charisma']) assert.ok(rogue.proficiencies.savingThrows.includes(id), id);
  assert.match(feature(up('paladin', 'ancients'), 'Бессмертный страж'), /45 хитов/);
  assert.equal(pools(up('paladin', 'glory'))['Блестящая оборона'], 3);
  assert.equal(pools(up('paladin', 'devotion'))['Возложение рук (хиты)'], 75);
  const fey = up('ranger', 'fey-wanderer');
  assert.equal(pools(fey)['Туманный шаг без ячейки (Туманный странник)'], Math.max(1, fey.stats.modifiers.wisdom));
  assert.match(fey.extras.spells.find(s => s.id === 'misty-step').usage, /Туманный странник/);
  assert.equal(pools(up('sorcerer', 'draconic'))['Очки чародейства'], 15);
});
