'use strict';
// PHB 2024 character levels 4 and 5: class tables, subclasses, general feats and multiclass. Expected numbers are written by hand
// from the PHB (5etools XPHB) tables, never from program output. FULL_2024=1 takes every feat with every subclass.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), {SPELLS, LISTS} = require('../spells-2024.js'), {CLASSES, OPTIONS} = require('../classes-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const words = s => s ? s.split(' ') : [], sorted = list => [...list].sort(), clone = x => JSON.parse(JSON.stringify(x));
// An orc soldier with every final ability 14 (+2), no armour and no shield, as in levelup-2024.test.js.
function hero(cls, extra = {}) {
  const c = create({class: cls, race: 'orc', background: 'soldier', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    ...(cls === 'cleric' ? {creation_order: 'protector'} : cls === 'druid' ? {creation_order: 'warden'} : cls === 'warlock' ? {creation_invocation: 'armor-of-shadows'} : {}), ...extra});
  return Object.assign(c, {creation_worn_armor: extra.creation_worn_armor || 'none', creation_shield_equipped: extra.creation_shield_equipped || 'no'});
}
const to3 = (cls, sub, extra) => levelUp(levelUp(hero(cls, extra), cls, {picks: cls === 'warlock' ? {invocations: ['eldritch-mind', 'devils-sight']} : {}}), cls, {subclass: sub});
const CON = {asi_mode: 'plus2', asi_ability: 'constitution'};
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const resources = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const text = s => s.extras.features.map(f => `${f.name}: ${f.description}`).join('\n');
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const options = (c, p, id) => groups(c, p).find(g => g.id === id)?.options.map(o => o.value) || [];
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}

// Constitution 16 after level 4: d12 45/55, d10 40/49, d8 35/43, d6 30/37.
const T3 = {1: 4, 2: 3}, T5 = {1: 4, 2: 3, 3: 2}, H4 = {1: 3}, H5 = {1: 4, 2: 2};
// Per class: hp, ac and speed at [4, 5]; cast = [cantrips, prepared, slots] at 4 and at 5.
const CLASS = {
  barbarian: {hp: [45, 55], ac: 15, speed: [30, 40], resources: [{'Ярость': 3}, {'Ярость': 3}], text: [/Оружейное мастерство/, /Дополнительная атака/]},
  bard: {hp: [35, 43], cast: [[3, 7, T3], [3, 9, T5]], resources: [{'Бардовское вдохновение (к6)': 2}, {'Бардовское вдохновение (к8)': 2}], text: [null, /Источник вдохновения/]},
  cleric: {hp: [35, 43], cast: [[4, 7, T3], [4, 9, T5]], resources: [{'Проведение божественности': 2}, {'Проведение божественности': 2}], text: [null, /Испепеление нежити/]},
  druid: {hp: [35, 43], cast: [[3, 7, T3], [3, 9, T5]], resources: [{'Дикий облик': 2}, {'Дикий облик': 2, 'Дикое восстановление (ячейка 1-го круга)': 1}], text: [null, /Дикое восстановление/]},
  fighter: {hp: [40, 49], resources: [{'Второе дыхание': 3, 'Всплеск действий': 1}, {'Второе дыхание': 3, 'Всплеск действий': 1}], text: [null, /Тактическое смещение/]},
  monk: {hp: [35, 43], ac: 14, speed: [40, 40], resources: [{'Очки сосредоточенности': 4, 'Феноменальный метаболизм': 1}, {'Очки сосредоточенности': 5, 'Феноменальный метаболизм': 1}], text: [/Медленное падение/, /Ошеломляющий удар/]},
  paladin: {hp: [40, 49], cast: [[0, 5, H4 && {1: 3}], [0, 6, H5]], resources: [{'Возложение рук (хиты)': 20, 'Божественная кара без ячейки': 1, 'Проведение божественности (паладин)': 2},
    {'Возложение рук (хиты)': 25, 'Божественная кара без ячейки': 1, 'Проведение божественности (паладин)': 2, 'Обретение скакуна без ячейки': 1}], text: [null, /Дополнительная атака/]},
  ranger: {hp: [40, 49], cast: [[0, 5, {1: 3}], [0, 6, H5]], resources: [{'Метка охотника без ячейки': 2}, {'Метка охотника без ячейки': 3}], text: [null, /Дополнительная атака/]},
  rogue: {hp: [35, 43], resources: [{}, {}], text: [/Коварная атака: [^\n]*2к6/, /Коварная атака: [^\n]*3к6/]},
  sorcerer: {hp: [30, 37], cast: [[5, 7, T3], [5, 9, T5]], resources: [{'Врождённое чародейство': 2, 'Очки чародейства': 4}, {'Врождённое чародейство': 2, 'Очки чародейства': 5, 'Чародейское восстановление': 1}], text: [null, /Чародейское восстановление/]},
  warlock: {hp: [35, 43], cast: [[3, 5, {level: 2, count: 2}], [3, 6, {level: 3, count: 2}]], resources: [{'Магическая искусность': 1}, {'Магическая искусность': 1}], text: [null, null]},
  wizard: {hp: [30, 37], cast: [[4, 7, T3], [4, 9, T5]], resources: [{'Магическое восстановление': 1}, {'Магическое восстановление': 1}], text: [null, /Запомнить заклинание/]}
};
// [subclass, always prepared at 4, added at 5, subclass resources at 4, at 5 (default: the same), pattern at 5, other]
const SUBCLASSES = {
  barbarian: [['berserker', '', '', {}], ['wild-heart', '', '', {}], ['world-tree', '', '', {}], ['zealot', '', '', {'Воин богов (к12)': 4}]],
  bard: [['dance', '', '', {}, null, null, {ac: 14}], ['glamour', 'charm-person mirror-image', '', {'Чарующая магия': 1}], ['lore', '', '', {}], ['valor', '', '', {}]],
  cleric: [['life', 'aid bless cure-wounds lesser-restoration', 'mass-healing-word revivify', {}], ['light', 'burning-hands faerie-fire scorching-ray see-invisibility', 'daylight fireball', {'Ограждающая вспышка': 2}],
    ['trickery', 'charm-person disguise-self invisibility pass-without-trace', 'hypnotic-pattern nondetection', {}], ['war', 'guiding-bolt magic-weapon shield-of-faith spiritual-weapon', 'crusaders-mantle spirit-guardians', {'Боевой священник': 2}]],
  druid: [['land', 'blur burning-hands', 'fireball', {}], ['moon', 'cure-wounds moonbeam', 'conjure-animals', {}], ['sea', 'fog-cloud gust-of-wind shatter thunderwave', 'lightning-bolt water-breathing', {}],
    ['stars', 'guiding-bolt', '', {'Направляющий снаряд без ячейки': 2}]],
  fighter: [['battle-master', '', '', {'Кости превосходства (к8)': 4}], ['champion', '', '', {}, null, /19/], ['eldritch-knight', '', '', {}, null, null, {cast: [[2, 4, H4], [2, 4, H4]]}],
    ['psi-warrior', '', '', {'Кости пси-энергии (к6)': 4, 'Телекинетическое передвижение': 1}, {'Кости пси-энергии (к8)': 6, 'Телекинетическое передвижение': 1}]],
  monk: [['mercy', '', '', {}], ['shadow', '', '', {}], ['elements', '', '', {}], ['open-hand', '', '', {}]],
  paladin: [['devotion', 'protection-from-evil-and-good shield-of-faith', 'aid zone-of-truth', {}], ['glory', 'guiding-bolt heroism', 'enhance-ability magic-weapon', {}],
    ['ancients', 'ensnaring-strike speak-with-animals', 'misty-step moonbeam', {}], ['vengeance', 'bane hunters-mark', 'hold-person misty-step', {}]],
  ranger: [['beast-master', '', '', {}], ['fey-wanderer', 'charm-person', 'misty-step', {}], ['gloom-stalker', 'disguise-self', 'rope-trick', {'Ужасающий удар': 2}], ['hunter', '', '', {}]],
  rogue: [['arcane-trickster', '', '', {}, null, null, {cast: [[2, 4, H4], [2, 4, H4]]}], ['assassin', '', '', {}], ['soulknife', '', '', {'Кости пси-энергии (к6)': 4}, {'Кости пси-энергии (к8)': 6}], ['thief', '', '', {}]],
  sorcerer: [['aberrant', 'arms-of-hadar calm-emotions detect-thoughts dissonant-whispers', 'hunger-of-hadar sending', {}], ['clockwork', 'aid alarm lesser-restoration protection-from-evil-and-good', 'dispel-magic protection-from-energy', {'Восстановление баланса': 2}],
    ['draconic', 'alter-self chromatic-orb command dragons-breath', 'fear fly', {}, null, null, {hp: [34, 42], ac: 14}], ['wild-magic', '', '', {'Волны хаоса': 1}]],
  warlock: [['archfey', 'calm-emotions faerie-fire misty-step phantasmal-force sleep', 'blink plant-growth', {'Туманный шаг без ячейки (Шаг феи)': 2}],
    ['celestial', 'aid cure-wounds guiding-bolt lesser-restoration', 'daylight revivify', {'Лечащий свет (к6)': 5}, {'Лечащий свет (к6)': 6}],
    ['fiend', 'burning-hands command scorching-ray suggestion', 'fireball stinking-cloud', {}], ['great-old-one', 'detect-thoughts dissonant-whispers phantasmal-force tashas-hideous-laughter', 'clairvoyance hunger-of-hadar', {}]],
  wizard: [['abjurer', '', '', {'Волшебный щит (хиты)': 10}, {'Волшебный щит (хиты)': 12}], ['diviner', '', '', {'Знамение': 2}], ['evoker', '', '', {}], ['illusionist', '', '', {}]]
};
// Spells that a class of this level always has prepared, whatever the subclass.
const BASE = {druid: [['speak-with-animals'], []], paladin: [['divine-smite'], ['find-steed']], ranger: [['hunters-mark'], []]};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at levels 4 and 5`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub, at4, at5, own4, own5, pattern, other = {}] of list) {
    const want = {...CLASS[cls], ...other}, four = levelUp(to3(cls, sub), cls, {picks: CON}), five = levelUp(four);
    [four, five].forEach((c, i) => {
      const s = state(c), where = `${cls}/${sub} ${c.level}`, level = 4 + i;
      assert.equal(c.level, level, where);
      sound(c, where);
      assert.equal(s.stats.proficiencyBonus, i ? 3 : 2, `${where} pb`);
      assert.equal(s.stats.hp, want.hp[i], `${where} hp`);
      assert.equal(s.stats.ac, want.ac || 12, `${where} ac`);
      assert.equal(s.stats.speed, (want.speed || [30, 30])[i], `${where} speed`);
      const res = resources(s), expected = {...want.resources[i], ...(i ? own5 || own4 : own4)};
      if (cls === 'bard' && sub === 'glamour' && i) Object.assign(expected, {'Чарующая магия': 1});
      assert.deepEqual(res, expected, `${where} resources`);
      if (want.text[i]) assert.match(text(s), want.text[i], where);
      if (i && pattern) assert.match(text(s), pattern, where);
      if (!want.cast) return;
      const cast = casting(s, cls), [cantrips, prepared, slots] = want.cast[i];
      const free = [...new Set([...(BASE[cls]?.[0] || []), ...words(at4), ...(i ? [...(BASE[cls]?.[1] || []), ...words(at5)] : [])])];
      assert.deepEqual(sorted(cast.alwaysPrepared), sorted(free), `${where} always prepared`);
      assert.equal(cast.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(cast.prepared.length - cast.alwaysPrepared.length, prepared, `${where} prepared`);
      assert.equal(new Set(cast.prepared).size, cast.prepared.length, `${where} no repeats`);
      assert.deepEqual(clone(cls === 'warlock' ? cast.pactSlots : cast.slotTiers), slots, `${where} slots`);
      const max = cls === 'warlock' ? slots.level : Math.max(...Object.keys(slots).map(Number));
      assert.ok(cast.prepared.every(id => SPELLS[id].level <= max), `${where} spell levels`);
    });
  }
});

test('2024 extra attack comes with class level 5 only', () => {
  for (const [cls, sub] of [['barbarian', 'berserker'], ['fighter', 'champion'], ['monk', 'open-hand'], ['paladin', 'devotion'], ['ranger', 'hunter']]) {
    const four = levelUp(to3(cls, sub));
    assert.doesNotMatch(text(state(four)), /Дополнительная атака:/, cls);
    assert.match(text(state(levelUp(four))), /Дополнительная атака:/, cls);
  }
});

test('2024 weapon masteries grow at class level 4 for barbarian and fighter', () => {
  for (const [cls, sub, before, after] of [['barbarian', 'berserker', 2, 3], ['fighter', 'champion', 3, 4], ['paladin', 'devotion', 2, 2], ['rogue', 'thief', 2, 2]]) {
    const three = to3(cls, sub), four = levelUp(three);
    const count = c => L.inspect(c, context(c)).state.classStates[cls].mastery.length;
    assert.deepEqual([count(three), count(four)], [before, after], cls);
  }
});

test('2024 level 4: two abilities, the cap of 20 and retroactive hit points', () => {
  const two = levelUp(to3('fighter', 'champion'), 'fighter', {picks: {asi_mode: 'plus1x2', asi_ability: ['strength', 'dexterity']}});
  assert.deepEqual(clone(state(two).extras.abilityBonuses), {strength: 1, dexterity: 1});
  const three = to3('barbarian', 'berserker'), before = state(three).stats.hp;
  const four = levelUp(three, 'barbarian', {picks: CON});
  // d12: a level of 7 + 2, then +1 to the modifier for all four levels.
  assert.equal(state(four).stats.hp, before + 9 + 4);
  const strong = to3('fighter', 'champion', {abilities: {strength: 18, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14}, abilityMethod: 'manual'});
  const p = draft(strong, 'fighter', {picks: {asi_mode: 'plus2'}});
  const capped = levelUp(strong, 'fighter', {picks: {asi_mode: 'plus2', asi_ability: 'strength'}});
  assert.ok(options(strong, p, 'asi_ability').includes('strength'));
  assert.equal(state(capped).extras.abilityBonuses.strength, 1);
});

// The general feats; the Epic Boons of level 19 have their own tests.
const FEAT_IDS = Object.keys(OPTIONS.FEATS).filter(id => !OPTIONS.FEATS[id].boon);
test('2024 general feats: prerequisites of armour, abilities and casting', () => {
  const offered = (cls, sub, extra) => { const c = to3(cls, sub, extra); return options(c, draft(c, cls, {picks: {asi_mode: 'feat'}}), 'feat'); };
  const rogue = offered('rogue', 'thief'), fighter = offered('fighter', 'champion'), wizard = offered('wizard', 'evoker');
  assert.equal(FEAT_IDS.length, 42);
  assert.ok(!rogue.includes('heavily-armored') && fighter.includes('great-weapon-master'));
  assert.ok(!wizard.includes('heavy-armor-master') && !wizard.includes('medium-armor-master'));
  assert.ok(wizard.includes('war-caster') && wizard.includes('elemental-adept'));
  assert.ok(!rogue.includes('war-caster') && !rogue.includes('elemental-adept'));
  // Origin feats and fighting styles are allowed when their own conditions are met.
  assert.ok(wizard.includes('tough') && !wizard.includes('archery') && fighter.includes('defense'));
  const weak = offered('wizard', 'evoker', {abilities: {strength: 8, dexterity: 8, constitution: 13, intelligence: 14, wisdom: 14, charisma: 8}, abilityMethod: 'manual'});
  assert.ok(!weak.includes('actor') && !weak.includes('athlete') && !weak.includes('crossbow-expert'));
});

test('2024 feats change the sheet', () => {
  const take = (cls, sub, picks) => { const c = levelUp(to3(cls, sub), cls, {picks: {asi_mode: 'feat', ...picks}}); sound(c, picks.feat); return state(c); };
  // Tough: two hit points per character level, also retroactively.
  assert.equal(take('fighter', 'champion', {feat: 'tough'}).stats.hp, 28 + 8 + 8);
  assert.equal(take('wizard', 'evoker', {feat: 'fey-touched', feat_ability: 'wisdom', feat_spell: 'bless'}).extras.spells.filter(x => ['misty-step', 'bless'].includes(x.id)).length >= 2, true);
  const resilient = take('fighter', 'champion', {feat: 'resilient', feat_ability: 'wisdom'});
  assert.ok(resilient.proficiencies.savingThrows.includes('wisdom'));
  const armored = take('wizard', 'evoker', {feat: 'lightly-armored', feat_ability: 'dexterity'});
  assert.ok(armored.proficiencies.armor.includes('light') && armored.proficiencies.armor.includes('shield'));
  assert.equal(take('fighter', 'champion', {feat: 'speedy', feat_ability: 'dexterity'}).stats.speed, 40);
  const expert = take('rogue', 'thief', {feat: 'skill-expert', feat_ability: 'wisdom', feat_skill: 'arcana', feat_expertise: 'arcana'});
  assert.ok(expert.proficiencies.skills.includes('arcana') && expert.proficiencies.expertise.includes('arcana'));
});

test('2024 Ritual Caster adds a ritual when the proficiency bonus reaches 3', () => {
  const four = levelUp(to3('wizard', 'evoker'), 'wizard', {picks: {asi_mode: 'feat', feat: 'ritual-caster', feat_ability: 'intelligence'}});
  assert.equal(four.advancement.entries[2].choices.feat_rituals.length, 2);
  const five = levelUp(four);
  assert.equal([five.advancement.entries[3].choices.feat_ritual_add].flat().filter(Boolean).length, 1);
  sound(five, 'ritual caster 5');
});

test('2024 every general feat can be taken and kept to level 5', () => {
  const full = process.env.FULL_2024 === '1';
  const classes = full ? Object.entries(SUBCLASSES).flatMap(([cls, list]) => list.map(x => [cls, x[0]])) : [['fighter', 'champion'], ['wizard', 'evoker'], ['warlock', 'fiend']];
  const seen = new Set();
  for (const [cls, sub] of classes) {
    const three = to3(cls, sub);
    for (const feat of options(three, draft(three, cls, {picks: {asi_mode: 'feat'}}), 'feat')) {
      const five = levelUp(levelUp(three, cls, {picks: {asi_mode: 'feat', feat}}));
      sound(five, `${cls}/${sub}/${feat}`);
      seen.add(feat);
    }
  }
  // Heavy Armor Master and the like need armour that only some classes have; a fighter covers it.
  assert.deepEqual(FEAT_IDS.filter(id => !seen.has(id)), []);
});

test('2024 warlock: level-5 invocations ask for their pact', () => {
  const four = levelUp(to3('warlock', 'fiend'), 'warlock', {picks: {invocations: undefined}}), p = draft(four, 'warlock');
  const offered = options(four, p, 'invocations');
  for (const id of ['ascendant-step', 'gaze-of-two-minds', 'gift-of-the-depths', 'master-of-myriad-forms', 'one-with-shadows']) assert.ok(offered.includes(id), id);
  assert.equal(groups(four, p).find(g => g.id === 'invocations').count, 2);
});

// [level path, pb, shared slots, pact slots, prepared by class]
const MIXED = [
  [['wizard', 'wizard', 'wizard', 'cleric', 'cleric'], 3, T5, null, {wizard: 6, cleric: 5}],
  [['paladin', 'paladin', 'sorcerer', 'sorcerer', 'sorcerer'], 3, {1: 4, 2: 3}, null, {paladin: 3, sorcerer: 6}],
  [['ranger', 'ranger', 'ranger', 'druid', 'druid'], 3, {1: 4, 2: 3}, null, {ranger: 4, druid: 5}],
  [['warlock', 'warlock', 'warlock', 'bard', 'bard'], 3, {1: 3}, {level: 2, count: 2}, {warlock: 4, bard: 5}],
  [['fighter', 'fighter', 'fighter', 'wizard', 'wizard'], 3, {1: 3}, null, {wizard: 5}]
];
test('2024 multiclass at character level 5: proficiency bonus, shared slots and class levels', () => {
  for (const [[first, ...path], pb, slots, pact, prepared] of MIXED) {
    let c = hero(first);
    for (const cls of path) c = levelUp(c, cls);
    const s = state(c), where = [first, ...path].join(' > ');
    sound(c, where);
    assert.equal(c.level, 5, where);
    assert.equal(s.stats.proficiencyBonus, pb, where);
    assert.deepEqual(clone(s.extras.spellcasting.slotTiers || null), slots, where);
    assert.deepEqual(clone(s.extras.spellcasting.pactSlots || null), pact, where);
    for (const [cls, count] of Object.entries(prepared)) assert.equal(casting(s, cls).prepared.length - casting(s, cls).alwaysPrepared.length, count, `${where} ${cls}`);
  }
});

test('2024 multiclass: a feat follows class level 4, not character level 4', () => {
  let c = to3('fighter', 'champion');
  c = levelUp(c, 'rogue');
  assert.ok(!c.advancement.entries[2].choices.asi_mode);
  const five = levelUp(c, 'fighter');
  assert.equal(five.advancement.entries[3].choices.asi_mode, 'plus2');
  assert.equal(state(five).stats.proficiencyBonus, 3);
  // Cantrips grow with the character level.
  let w = hero('warlock', {creation_cantrips: ['eldritch-blast', 'mage-hand']});
  const blast = c => JSON.stringify(state(c).extras.attacks.filter(a => a.cantripId === 'eldritch-blast'));
  for (const cls of ['fighter', 'fighter', 'fighter']) w = levelUp(w, cls);
  assert.doesNotMatch(blast(w), /луч/i);
  assert.match(blast(levelUp(w, 'fighter')), /луч/i);
});

test('2024 species gifts of level 5', () => {
  for (const [extra, spell] of [[{race: 'elf', race_sub: 'drow'}, 'darkness'], [{race: 'elf', race_sub: 'high_elf'}, 'misty-step'], [{race: 'tiefling', race_sub: 'infernal'}, 'darkness']]) {
    let c = hero('fighter', extra);
    for (let i = 0; i < 3; i++) c = levelUp(c);
    assert.ok(!state(c).extras.spells.some(x => x.id === spell), `${spell} at 4`);
    c = levelUp(c);
    assert.ok(state(c).extras.spells.some(x => x.id === spell), `${spell} at 5`);
  }
  assert.ok(Object.values(LISTS.wizard[3]).length);
});

test('2024 multiclass: every pair of classes reaches character level 5', () => {
  const ids = Object.keys(CLASS), full = process.env.FULL_2024 === '1';
  const pairs = full ? ids.flatMap(a => ids.filter(b => b !== a).map(b => [a, b])) : ids.map((a, i) => [a, ids[(i + 1) % ids.length]]);
  for (const [a, b] of pairs) for (const path of full ? [[a, a, a, b], [a, b, b, b], [b, a, b, a]] : [[a, a, b, b]]) {
    let c = hero(a);
    for (const cls of path) c = levelUp(c, cls);
    assert.equal(c.level, 5, `${a} > ${path.join(' > ')}`);
    sound(c, `${a} > ${path.join(' > ')}`);
  }
});
