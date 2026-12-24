'use strict';
// PHB 2024 levels 1-3 of one class. Expected numbers are written by hand from the PHB (5etools XPHB) tables, never from program output.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), L = require('../advancement-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const words = s => s ? s.split(' ') : [], sorted = list => [...list].sort();
const clone = x => JSON.parse(JSON.stringify(x));
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
// An orc soldier with every final ability 14 (+2), no armour and no shield: no species or armour number hides the class ones.
function hero(cls, extra = {}) {
  const c = create({class: cls, race: 'orc', background: 'soldier', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    ...(cls === 'cleric' ? {creation_order: 'protector'} : cls === 'druid' ? {creation_order: 'warden'} : cls === 'warlock' ? {creation_invocation: 'armor-of-shadows'} : {}), ...extra});
  return Object.assign(c, {creation_worn_armor: extra.creation_worn_armor || 'none', creation_shield_equipped: extra.creation_shield_equipped || 'no'});
}
const second = (c, picks = {}) => levelUp(c, c.class, {picks: c.class === 'warlock' ? {invocations: ['eldritch-mind', 'devils-sight'], ...picks} : picks});
const third = (c, subclass, picks = {}) => levelUp(c, c.class, {subclass, picks});
const to3 = (cls, sub, extra = {}, two = {}, three = {}) => third(second(hero(cls, extra), two), sub, three);
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const feature = (s, name) => s.extras.features.find(f => f.name === name);
const text = s => s.extras.features.map(f => `${f.name}: ${f.description}`).join('\n');
const resources = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const spellIds = (s, filter = () => true) => sorted(s.extras.spells.filter(filter).map(x => x.id));
const row = (s, id) => s.extras.attacks.find(a => a.id === id);

// Hit points: d12 12+2 + 2x(7+2) = 32, d10 28, d8 24, d6 20. Unarmoured AC 12.
// Rows: [hp, {caster}] per class; caster = [chosen cantrips, chosen prepared, slots].
const FULL = {1: 4, 2: 2};
const CLASS = {
  barbarian: {hp: 32, ac: 14, resources: {'Ярость': 3}},
  bard: {hp: 24, cast: [2, 6, FULL], resources: {'Бардовское вдохновение (к6)': 2}},
  cleric: {hp: 24, cast: [3, 6, FULL], resources: {'Проведение божественности': 2}},
  druid: {hp: 24, cast: [2, 6, FULL], always: 'speak-with-animals', resources: {'Дикий облик': 2}},
  fighter: {hp: 28, resources: {'Второе дыхание': 2, 'Всплеск действий': 1}},
  monk: {hp: 24, ac: 14, speed: 40, resources: {'Очки сосредоточенности': 3, 'Феноменальный метаболизм': 1}},
  paladin: {hp: 28, cast: [0, 4, {1: 3}], always: 'divine-smite', resources: {'Возложение рук (хиты)': 15, 'Божественная кара без ячейки': 1, 'Проведение божественности (паладин)': 2}},
  ranger: {hp: 28, cast: [0, 4, {1: 3}], always: 'hunters-mark', resources: {'Метка охотника без ячейки': 2}},
  rogue: {hp: 24, resources: {}},
  sorcerer: {hp: 20, cast: [4, 6, FULL], resources: {'Врождённое чародейство': 2, 'Очки чародейства': 3}},
  warlock: {hp: 24, cast: [2, 4, {level: 2, count: 2}], resources: {'Магическая искусность': 1}},
  wizard: {hp: 20, cast: [3, 6, FULL], resources: {'Магическое восстановление': 1}}
};
// [subclass, always prepared, subclass cantrips, subclass resources, patterns of key features, other differences]
const SUBCLASSES = {
  barbarian: [['berserker', '', '', {}, [/Бешенство/]], ['wild-heart', '', '', {}, [/Медвед|медвед/, /ритуал/]], ['world-tree', '', '', {}, [/Древа/]], ['zealot', '', '', {'Воин богов (к12)': 4}, [/1к6 ?\+ ?1\b/]]],
  bard: [['dance', '', '', {}, [/10 \+ ЛОВ \+ ХАР|Ловкост/], {ac: 14}], ['glamour', 'charm-person mirror-image', '', {'Чарующая магия': 1}, [/Ореол вдохновения/]], ['lore', '', '', {}, [/Острое словцо/]], ['valor', '', '', {}, [/Боевое вдохновение/]]],
  cleric: [['life', 'aid bless cure-wounds lesser-restoration', '', {}, [/Сохранение жизни[^\n]*15/]], ['light', 'burning-hands faerie-fire scorching-ray see-invisibility', '', {'Ограждающая вспышка': 2}, [/Сияние рассвета/]],
    ['trickery', 'charm-person disguise-self invisibility pass-without-trace', '', {}, [/Двуличность/]], ['war', 'guiding-bolt magic-weapon shield-of-faith spiritual-weapon', '', {'Боевой священник': 2}, [/\+10/]]],
  // The default land is arid; all four lands are checked separately.
  druid: [['land', 'blur burning-hands', 'fire-bolt', {}, [/Помощь земли/]], ['moon', 'cure-wounds moonbeam', 'starry-wisp', {}, [/Облики круга/]], ['sea', 'fog-cloud gust-of-wind shatter thunderwave', 'ray-of-frost', {}, [/Гнев морей/]],
    ['stars', 'guiding-bolt', 'guidance', {'Направляющий снаряд без ячейки': 2}, [/Звёздный облик/]]],
  fighter: [['battle-master', '', '', {'Кости превосходства (к8)': 4}, [/Приём: /, /Изучающий войну/]], ['champion', '', '', {}, [/19/, /Выдающийся атлет/]], ['eldritch-knight', '', '', {}, [/Связь с оружием/], {cast: [2, 3, {1: 2}]}],
    ['psi-warrior', '', '', {'Кости пси-энергии (к6)': 4, 'Телекинетическое передвижение': 1}, [/Защитное поле/, /Псионический удар/]]],
  monk: [['mercy', '', '', {}, [/Повреждающая рука/, /Исцеляющая рука/]], ['shadow', '', '', {}, [/Тьма/]], ['elements', '', '', {}, [/10 футов/]], ['open-hand', '', '', {}, [/открытой ладони/]]],
  paladin: [['devotion', 'protection-from-evil-and-good shield-of-faith', '', {}, [/Священное оружие/]], ['glory', 'guiding-bolt heroism', '', {}, [/2к8 ?\+ ?3\b/]], ['ancients', 'ensnaring-strike speak-with-animals', '', {}, [/Гнев природы/]], ['vengeance', 'bane hunters-mark', '', {}, [/Обет вражды/]]],
  ranger: [['beast-master', '', '', {}, [/Первичный спутник/]], ['fey-wanderer', 'charm-person', '', {}, [/1к4/]], ['gloom-stalker', 'disguise-self', '', {'Ужасающий удар': 2}, [/2к6/]], ['hunter', '', '', {}, [/1к8/]]],
  rogue: [['arcane-trickster', '', 'mage-hand', {}, [/волшебной руки/], {cast: [2, 3, {1: 2}]}], ['assassin', '', '', {}, [/Ликвидация/]], ['soulknife', '', '', {'Кости пси-энергии (к6)': 4}, [/Психические клинки/]], ['thief', '', '', {}, [/Быстрые руки/, /лазания/]]],
  sorcerer: [['aberrant', 'arms-of-hadar calm-emotions detect-thoughts dissonant-whispers', 'mind-sliver', {}, [/Телепатическая речь/]], ['clockwork', 'aid alarm lesser-restoration protection-from-evil-and-good', '', {'Восстановление баланса': 2}, [/Восстановление баланса/]],
    ['draconic', 'alter-self chromatic-orb command dragons-breath', '', {}, [/Драконья устойчивость/], {hp: 23, ac: 14}], ['wild-magic', '', '', {'Волны хаоса': 1}, [/Всплеск дикой магии/]]],
  warlock: [['archfey', 'calm-emotions faerie-fire misty-step phantasmal-force sleep', '', {'Туманный шаг без ячейки (Шаг феи)': 2}, [/Шаг феи/]], ['celestial', 'aid cure-wounds guiding-bolt lesser-restoration', 'light sacred-flame', {'Лечащий свет (к6)': 4}, [/Лечащий свет/]],
    ['fiend', 'burning-hands command scorching-ray suggestion', '', {}, [/Благословение темнейшего[^\n]*(?:3|уров)/]], ['great-old-one', 'detect-thoughts dissonant-whispers phantasmal-force tashas-hideous-laughter', '', {}, [/Пробуждённый разум/]]],
  wizard: [['abjurer', '', '', {'Волшебный щит (хиты)': 8}, [/щит/]], ['diviner', '', '', {'Знамение': 2}, [/Знамение/]], ['evoker', '', '', {}, [/Мощные заговоры/]], ['illusionist', '', 'minor-illusion', {}, [/Улучшенные иллюзии/]]]
};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: four subclasses from level 1 to 3`, () => {
  assert.equal(list.length, 4);
  assert.deepEqual(sorted(L.subclasses(cls).map(s => s.id)), sorted(list.map(s => s[0])));
  const base = hero(cls), two = second(base);
  assert.equal(two.level, 2);
  for (const [sub, always, cantrips, extra, patterns, other = {}] of list) {
    const want = {...CLASS[cls], ...other}, c = third(two, sub), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 3, where);
    assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
    assert.deepEqual(s.proficiencies.errors, [], where);
    assert.equal(s.extras.subclass.id, sub, where);
    assert.equal(s.stats.proficiencyBonus, 2, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    assert.equal(s.stats.ac, want.ac || 12, `${where} ac`);
    assert.equal(s.stats.speed, want.speed || 30, `${where} speed`);
    assert.deepEqual(resources(s), {...want.resources, ...extra}, `${where} resources`);
    for (const pattern of patterns) assert.match(text(s), pattern, where);
    const cast = casting(s, cls);
    if (!want.cast) { assert.equal(cast, undefined, `${where} casts nothing`); continue; }
    const [known, prepared, slots] = want.cast, free = words([want.always, always].filter(Boolean).join(' '));
    assert.equal(cast.cantripCount, known, `${where} cantrips`);
    assert.equal(cast.cantrips.length, known + words(cantrips).length, `${where} all cantrips ${cast.cantrips}`);
    for (const id of words(cantrips)) assert.ok(cast.cantrips.includes(id), `${where} ${id}`);
    assert.deepEqual(sorted(cast.alwaysPrepared), sorted(free), `${where} always`);
    assert.equal(cast.prepared.filter(id => !free.includes(id)).length, prepared, `${where} chosen`);
    assert.equal(cast.prepared.length, prepared + free.length, `${where} no overlap`);
    assert.equal(cast.preparedCount, prepared, where);
    for (const id of free) assert.equal(s.extras.spells.find(x => x.id === id && x.classId === cls).limitExempt, true, `${where} ${id}`);
    assert.deepEqual(clone(cls === 'warlock' ? cast.pactSlots : cast.slotTiers), slots, `${where} slots`);
  }
});

test('2024 level 2 numbers: slots, cantrips and prepared spells', () => {
  const at2 = {bard: [2, 5, {1: 3}], cleric: [3, 5, {1: 3}], druid: [2, 5, {1: 3}], wizard: [3, 5, {1: 3}], sorcerer: [4, 4, {1: 3}], paladin: [0, 3, {1: 2}], ranger: [0, 3, {1: 2}], warlock: [2, 3, {level: 1, count: 2}]};
  for (const [cls, [cantrips, prepared, slots]] of Object.entries(at2)) {
    const s = state(second(hero(cls))), cast = casting(s, cls);
    assert.deepEqual([cast.cantripCount, cast.prepared.length - cast.alwaysPrepared.length], [cantrips, prepared], cls);
    assert.deepEqual(clone(cls === 'warlock' ? cast.pactSlots : cast.slotTiers), slots, cls);
    assert.ok(cast.prepared.every(id => require('../spells-2024.js').SPELLS[id].level === 1), `${cls}: only level 1 spells at class level 2`);
  }
});

test('2024 level 2 features and resources', () => {
  const s = cls => state(second(hero(cls)));
  assert.ok(feature(s('barbarian'), 'Безрассудная атака') && feature(s('barbarian'), 'Чувство опасности'));
  assert.equal(resources(s('barbarian'))['Ярость'], 2);
  assert.equal(s('bard').extras.jackOfAllTrades, true);
  assert.equal(s('bard').proficiencies.expertise.length, 2);
  assert.equal(resources(s('cleric'))['Проведение божественности'], 2);
  assert.match(text(s('cleric')), /1к8/);
  assert.equal(resources(s('druid'))['Дикий облик'], 2);
  assert.equal(resources(s('fighter'))['Всплеск действий'], 1);
  assert.equal(resources(s('monk'))['Очки сосредоточенности'], 2);
  assert.equal(s('monk').stats.speed, 40);
  assert.equal(resources(s('paladin'))['Возложение рук (хиты)'], 10);
  assert.equal(resources(s('sorcerer'))['Очки чародейства'], 2);
  assert.equal(resources(s('warlock'))['Магическая искусность'], 1);
  const ranger = state(second(hero('ranger')));
  assert.equal(ranger.proficiencies.expertise.length, 1);
  assert.equal(ranger.proficiencies.languages.length, state(hero('ranger')).proficiencies.languages.length + 2);
  const wizard = state(second(hero('wizard')));
  assert.equal(wizard.proficiencies.expertise.length, 1);
  assert.match(text(state(second(hero('rogue')))), /Коварная атака: [^\n]*\+1к6/);
  assert.match(text(state(third(second(hero('rogue')), 'thief'))), /Коварная атака: [^\n]*\+2к6/);
  assert.match(text(state(third(second(hero('fighter')), 'champion'))), /1к10 \+ 3/);
});

test('2024 numbers inside level-3 features', () => {
  // Every ability is 14 (+2), proficiency bonus 2, save DC 12.
  for (const [cls, sub, name, pattern] of [['warlock', 'fiend', 'Благословение темнейшего', /5 временных/], ['warlock', 'great-old-one', 'Пробуждённый разум', /3 минуты.*2 миль/],
    ['monk', 'mercy', 'Отражение атак', /1к10 \+ 5.*Сл 12.*2к6 \+ 2/], ['monk', 'mercy', 'Повреждающая рука', /1к6 \+ 2/], ['druid', 'sea', 'Гнев морей', /Сл 12.*2к6/], ['druid', 'land', 'Помощь земли', /Сл 12.*2к6.*2к6/],
    ['barbarian', 'world-tree', 'Жизненная сила Древа', /3 временных.*2к6/], ['cleric', 'war', 'Боевой священник', /Использований: 2.*короткого/]]) {
    const found = feature(state(to3(cls, sub)), name);
    assert.match(found?.description || '', pattern, `${cls}/${sub} ${name}`);
  }
});

test('2024 skills gained by level 3', () => {
  const gained = (cls, sub) => { const c = hero(cls), a = state(c).proficiencies.skills.length; return state(third(second(c), sub)).proficiencies.skills.length - a; };
  assert.equal(gained('barbarian', 'berserker'), 1);
  assert.equal(gained('bard', 'lore'), 3);
  assert.equal(gained('ranger', 'fey-wanderer'), 1);
  assert.equal(gained('fighter', 'battle-master'), 1);
  assert.equal(gained('monk', 'open-hand'), 0);
});

test('2024 druid lands keep their own level-3 spells', () => {
  const lands = {arid: ['blur burning-hands', 'fire-bolt'], polar: ['fog-cloud hold-person', 'ray-of-frost'], temperate: ['misty-step sleep', 'shocking-grasp'], tropical: ['ray-of-sickness web', 'acid-splash']};
  const two = second(hero('druid'));
  for (const [land, [spells, cantrip]] of Object.entries(lands)) {
    const cast = casting(state(third(two, 'land', {land})), 'druid');
    assert.deepEqual(sorted(cast.alwaysPrepared), sorted([...words(spells), 'speak-with-animals']), land);
    assert.ok(cast.cantrips.includes(cantrip), land);
  }
});

test('2024 wizard book: six, two per level and two savant spells of the school', () => {
  const {SPELLS} = require('../spells-2024.js'), one = hero('wizard'), two = second(one);
  assert.equal(state(one).extras.spellcasting.spellbook.length, 6);
  assert.equal(casting(state(two), 'wizard').spellbook.length, 8);
  assert.equal(two.advancement.entries[0].choices.book_add.length, 2);
  for (const [sub, school] of Object.entries({abjurer: 'abj', diviner: 'div', evoker: 'evo', illusionist: 'ill'})) {
    const c = third(two, sub), ch = c.advancement.entries[1].choices, book = casting(state(c), 'wizard').spellbook;
    assert.equal(book.length, 12, sub);
    assert.equal(new Set(book).size, 12, sub);
    assert.equal(ch.savant_spells.length, 2, sub);
    assert.ok(ch.savant_spells.every(id => SPELLS[id].school === school && SPELLS[id].level >= 1 && SPELLS[id].level <= 2), sub);
    assert.ok(casting(state(c), 'wizard').prepared.every(id => book.includes(id)), sub);
  }
});

test('2024 an illusionist who knows Minor Illusion takes another cantrip', () => {
  const c = hero('wizard', {creation_cantrips: ['minor-illusion', 'light', 'mage-hand']}), two = second(c), three = third(two, 'illusionist');
  assert.ok(three.advancement.entries[1].choices.illusion_cantrip);
  const cast = casting(state(three), 'wizard');
  assert.equal(cast.cantrips.length, 4);
  assert.equal(new Set(cast.cantrips).size, 4);
  assert.ok(cast.cantrips.includes('minor-illusion'));
});

test('2024 a pick that becomes always prepared is replaced by another one', () => {
  const c = hero('cleric', {creation_prepared: ['bless', 'cure-wounds', 'bane', 'guiding-bolt']}), cast = casting(state(third(second(c), 'life')), 'cleric');
  assert.deepEqual(sorted(cast.alwaysPrepared), words('aid bless cure-wounds lesser-restoration'));
  assert.equal(cast.prepared.length, 10);
  assert.equal(new Set(cast.prepared).size, 10);
  assert.ok(cast.prepared.includes('bane') && cast.prepared.includes('guiding-bolt'));
});

test('2024 Eldritch Knight and Arcane Trickster cast wizard spells with Intelligence', () => {
  for (const [cls, sub] of [['fighter', 'eldritch-knight'], ['rogue', 'arcane-trickster']]) {
    const s = state(to3(cls, sub)), cast = casting(s, cls), {SPELLS, LISTS} = require('../spells-2024.js');
    assert.deepEqual([cast.ability, cast.attackBonus, cast.saveDC], ['intelligence', 4, 12], cls);
    assert.equal(s.extras.spellcasting.slots, 2, cls);
    assert.equal(cast.prepared.length, 3, cls);
    assert.ok(cast.prepared.every(id => SPELLS[id].level === 1 && LISTS.wizard[1].includes(id)), cls);
    assert.equal(cast.cantrips.length, cls === 'rogue' ? 3 : 2, cls);
    assert.equal(cast.cantrips.includes('mage-hand') && cls === 'rogue', cls === 'rogue');
  }
});

const changed = (before, after) => [before.filter(x => !after.includes(x)), after.filter(x => !before.includes(x))];
test('2024 bard, sorcerer and warlock may swap one spell and one cantrip on a level', () => {
  for (const cls of ['bard', 'sorcerer', 'warlock']) {
    const c = hero(cls), before = state(c).extras.spellcasting;
    const chosen = before.prepared.filter(id => !before.alwaysPrepared.includes(id)), oldSpell = chosen[0], oldCantrip = before.cantrips[0];
    const two = second(c, {spell_remove: oldSpell, cantrip_remove: oldCantrip}), after = casting(state(two), cls);
    assert.ok(!after.prepared.includes(oldSpell) && !after.cantrips.includes(oldCantrip), cls);
    assert.equal(changed(before.cantrips, after.cantrips)[1].length, 1, cls);
    assert.equal(changed(before.prepared, after.prepared)[0].length, 1, cls);
    assert.equal(after.cantrips.length, before.cantrips.length, cls);
    const keep = casting(state(second(c)), cls);
    assert.deepEqual(changed(before.prepared, keep.prepared)[0], [], `${cls}: no swap unless asked`);
    assert.deepEqual(keep.cantrips, before.cantrips, cls);
  }
});

test('2024 cleric, druid, wizard, paladin and ranger re-pick the whole prepared list', () => {
  const {LISTS} = require('../spells-2024.js');
  for (const cls of ['cleric', 'druid', 'wizard', 'paladin', 'ranger']) {
    const c = hero(cls), ctx = context(c), groups = L.getChoices(c, L.begin(c, ctx), ctx), group = groups.find(g => g.id === 'prepared');
    const old = state(c).extras.spellcasting, chosen = old.prepared.filter(id => !old.alwaysPrepared.includes(id));
    assert.ok(chosen.every(id => [group.default].flat().includes(id)), `${cls}: prefilled with the current list`);
    const fresh = group.options.map(o => o.value).filter(id => !chosen.includes(id)).slice(0, group.count);
    const two = second(c, {prepared: fresh, ...(cls === 'wizard' ? {} : {})});
    const now = casting(state(two), cls);
    for (const id of fresh) assert.ok(now.prepared.includes(id), `${cls} ${id}`);
    if (cls !== 'wizard') assert.ok(group.options.every(o => LISTS[cls][1].includes(o.value)), cls);
  }
});

test('2024 a wizard may swap a cantrip, a druid and a cleric too', () => {
  for (const cls of ['wizard', 'cleric', 'druid']) {
    const c = hero(cls), old = state(c).extras.spellcasting.cantrips[0], now = casting(state(second(c, {cantrip_remove: old})), cls);
    assert.ok(!now.cantrips.includes(old), cls);
  }
});

test('2024 Metamagic: two options at level 2 and one swap at level 3', () => {
  const two = second(hero('sorcerer'), {metamagic: ['careful-spell', 'subtle-spell']});
  const three = third(two, 'wild-magic', {metamagic_remove: 'careful-spell', metamagic_add: 'twinned-spell'});
  const names = state(three).extras.features.filter(f => f.name.startsWith('Метамагия: ')).map(f => f.name);
  assert.equal(names.length, 2);
  assert.match(text(state(two)), /Аккуратное/);
  assert.doesNotMatch(names.join(), /Аккуратное/);
});

test('2024 fighting styles: a fighter may replace one, a style is never taken twice', () => {
  const c = hero('fighter', {creation_style: 'defense'});
  const two = second(c, {style_change: 'archery'});
  assert.ok(feature(state(two), 'Боевой стиль: Стрельба') && !text(state(two)).includes('Боевой стиль: Оборона'));
  assert.ok(feature(state(second(c)), 'Боевой стиль: Оборона'));
  const ctx = context(two), groups = L.getChoices(two, L.begin(two, ctx), ctx);
  assert.ok(!groups.find(g => g.id === 'style_change').options.some(o => o.value === 'archery'));
});

test('2024 Blessed and Druidic Warrior give two cantrips and allow swapping one', () => {
  for (const [cls, style, list, ability] of [['paladin', 'blessed_warrior', 'cleric', 'charisma'], ['ranger', 'druidic_warrior', 'druid', 'wisdom']]) {
    const two = second(hero(cls), {style}), cantrips = s => s.extras.spells.filter(x => x.level === 0 && x.ability === ability && x.classId === cls).map(x => x.id);
    const before = cantrips(state(two));
    assert.equal(before.length, 2, cls);
    assert.ok(before.every(id => require('../spells-2024.js').LISTS[list][0].includes(id)), cls);
    const three = third(two, cls === 'paladin' ? 'devotion' : 'hunter', {style_cantrip_remove: before[0]}), after = cantrips(state(three));
    assert.equal(after.length, 2, cls);
    assert.ok(!after.includes(before[0]), cls);
  }
});

test('2024 invocations: one more pair at level 2, one swap per level', () => {
  const two = second(hero('warlock'));
  assert.equal(state(two).extras.features.filter(f => f.name.startsWith('Воззвание: ')).length, 3);
  const three = third(two, 'fiend', {invocation_remove: 'eldritch-mind', invocation_add: 'fiendish-vigor'}), s = state(three);
  assert.ok(feature(s, 'Воззвание: Мощь Исчадия') && !feature(s, 'Воззвание: Мистический разум'));
  assert.equal(s.extras.features.filter(f => f.name.startsWith('Воззвание: ')).length, 3);
});

test('2024 invocation spells are cast through the invocation, outside the limit', () => {
  for (const [id, spell] of Object.entries({'misty-visions': 'silent-image', 'mask-of-many-faces': 'disguise-self', 'otherworldly-leap': 'jump', 'fiendish-vigor': 'false-life', 'pact-of-the-chain': 'find-familiar'})) {
    const s = state(second(hero('warlock'), {invocations: [id, 'eldritch-mind']}));
    const found = s.extras.spells.find(x => x.id === spell);
    assert.equal(found?.status, 'invocation', id);
    assert.equal(found.limitExempt, true, id);
    assert.equal(casting(s, 'warlock').prepared.length, 3, id);
  }
  assert.ok(state(hero('warlock')).extras.spells.some(x => x.id === 'mage-armor' && x.status === 'invocation'));
});

test('2024 bound invocations change the bound cantrip and protect it', () => {
  const c = hero('warlock', {creation_cantrips: ['eldritch-blast', 'poison-spray']});
  const two = second(c, {invocations: ['agonizing-blast:eldritch-blast', 'repelling-blast:eldritch-blast']}), s = state(two), blast = row(s, 'cantrip-eldritch-blast');
  assert.equal(blast.damage, '1d10+2');
  assert.equal(blast.attackBonus, 4);
  assert.match(blast.notes.join(' '), /10 футов/);
  assert.equal(row(s, 'cantrip-poison-spray').damage, '1d12');
  const ctx = context(two), groups = L.getChoices(two, L.begin(two, ctx), ctx);
  assert.ok(!groups.find(g => g.id === 'cantrip_remove').options.some(o => o.value === 'eldritch-blast'));
  // Eldritch Spear adds 30 feet per Warlock level.
  const spear = second(c, {invocations: ['eldritch-spear:eldritch-blast', 'eldritch-mind']});
  assert.match(row(state(spear), 'cantrip-eldritch-blast').notes.join(' '), /60 футов/);
  assert.match(row(state(third(spear, 'fiend')), 'cantrip-eldritch-blast').notes.join(' '), /90 футов/);
});

test('2024 Pact of the Blade and Pact of the Tome picked on a level', () => {
  const c = hero('warlock'), blade = state(second(c, {invocations: ['pact-of-the-blade', 'eldritch-mind'], pact_weapon: 'longsword'}));
  assert.equal(row(blade, 'pact-longsword').attackBonus, 4);
  assert.equal(row(blade, 'pact-longsword').ability, 'charisma');
  const tome = second(c, {invocations: ['pact-of-the-tome', 'eldritch-mind']}), s = state(tome), book = s.extras.spells.filter(x => x.source === 'Книга теней');
  assert.equal(book.filter(x => x.level === 0).length, 3);
  assert.equal(book.filter(x => x.level === 1).length, 2);
  assert.ok(book.every(x => x.limitExempt && x.ability === 'charisma'));
  const gone = third(tome, 'fiend', {invocation_remove: 'pact-of-the-tome', invocation_add: 'devils-sight'});
  assert.equal(state(gone).extras.spells.filter(x => x.source === 'Книга теней').length, 0);
});

test('2024 Lessons of the First Ones: origin feats that work and leave with the invocation', () => {
  const c = hero('warlock'), one = state(c);
  // Alert adds the proficiency bonus to Initiative.
  assert.equal(state(second(c, {invocations: ['lessons-of-the-first-ones:alert', 'eldritch-mind']})).stats.initiative, 4);
  // Tough: twice the character level, then +2 per level. d8 warlock: 10 at level 1, 17 at level 2 plus 4.
  assert.equal(one.stats.hp, 10);
  const options = {picks: {invocations: ['lessons-of-the-first-ones:tough', 'eldritch-mind']}};
  const pending = draft(c, 'warlock', options), tough = L.commit(c, pending, context(c));
  assert.equal(L.hpGain(c, pending, context(c)).gain, 11);
  assert.equal(state(tough).stats.hp, 21);
  assert.equal(state(third(tough, 'fiend')).stats.hp, 30);
  const lost = third(tough, 'fiend', {invocation_remove: 'lessons-of-the-first-ones:tough', invocation_add: 'devils-sight'});
  assert.equal(state(lost).stats.hp, 24);
  const skilled = second(c, {invocations: ['lessons-of-the-first-ones:skilled', 'eldritch-mind']});
  const count = s => s.proficiencies.skills.length + s.proficiencies.tools.length;
  assert.equal(count(state(skilled)) - count(one), 3);
  const initiate = state(second(c, {invocations: ['lessons-of-the-first-ones:magic-initiate', 'eldritch-mind']}));
  const feat = initiate.extras.spells.filter(x => x.source === 'Посвящённый в магию');
  assert.deepEqual([feat.filter(x => x.level === 0).length, feat.filter(x => x.level === 1).length], [2, 1]);
});

test('2024 Magic Initiate: one spell may be swapped on any level', () => {
  const c = create({class: 'fighter', race: 'orc', background: 'acolyte'}), ctx = context(c);
  const remove = L.getChoices(c, L.begin(c, ctx), ctx).find(g => g.id === 'background_magic_remove');
  const old = remove.options[1].value, next = levelUp(c, 'fighter', {picks: {background_magic_remove: old}});
  const spells = s => spellIds(s, x => x.source === 'Посвящённый в магию');
  const [gone, added] = changed(spells(state(c)), spells(state(next)));
  assert.deepEqual(gone, [old]);
  assert.equal(added.length, 1);
  const {SPELLS} = require('../spells-2024.js');
  assert.equal(SPELLS[added[0]].level, SPELLS[old].level);
});

test('2024 unarmoured Armor Class formulas and shields', () => {
  const ac = (cls, sub, extra) => state(to3(cls, sub, extra)).stats.ac;
  assert.equal(ac('barbarian', 'berserker'), 14);
  assert.equal(ac('monk', 'open-hand'), 14);
  assert.equal(ac('bard', 'dance'), 14);
  assert.equal(ac('sorcerer', 'draconic'), 14);
  // A shield is added to the Barbarian formula, and switches off the Monk and Dance ones.
  const shielded = (cls, sub) => { const c = to3(cls, sub), s = context(c), base = L.derive(c, s, s.baseExtras); return R.derivedStats(c, {...base, shield: true}).ac; };
  assert.equal(shielded('barbarian', 'berserker'), 16);
  assert.equal(shielded('monk', 'open-hand'), 14);
  assert.equal(shielded('bard', 'dance'), 14);
  assert.equal(shielded('sorcerer', 'draconic'), 16);
  // Defense adds 1 only in armour: chain mail 16 + 1.
  assert.equal(state(to3('fighter', 'champion', {creation_style: 'defense'})).stats.ac, 12);
  assert.equal(state(to3('fighter', 'champion', {creation_style: 'defense', creation_worn_armor: 'chain-mail'})).stats.ac, 17);
  assert.equal(state(to3('fighter', 'champion', {creation_style: 'archery', creation_worn_armor: 'chain-mail'})).stats.ac, 16);
});

test('2024 Monk, Dance and psychic blade attack rows', () => {
  const agile = {abilities: {strength: 11, dexterity: 15, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14}};
  const monk = state(to3('monk', 'open-hand', agile)), fist = row(monk, 'unarmed');
  assert.deepEqual([fist.ability, fist.attackBonus, fist.damage], ['dexterity', 5, '1d6+3']);
  const dancer = row(state(to3('bard', 'dance', agile)), 'unarmed');
  assert.deepEqual([dancer.ability, dancer.attackBonus, dancer.damage], ['dexterity', 5, '1d6+3']);
  const soul = state(to3('rogue', 'soulknife', agile));
  assert.deepEqual([row(soul, 'psychic-blade').damage, row(soul, 'psychic-blade').attackBonus, row(soul, 'psychic-blade').type], ['1d6+3', 5, 'psychic']);
  assert.equal(row(soul, 'psychic-blade-bonus').damage, '1d4+3');
  assert.equal(row(state(to3('rogue', 'thief', agile)), 'psychic-blade'), undefined);
});

test('2024 species traits of character level 3', () => {
  const at = (race, race_sub) => {
    const c = create({class: 'fighter', background: 'soldier', race, race_sub}), two = levelUp(c), three = levelUp(two, 'fighter', {subclass: 'champion'});
    return [state(two), state(three)];
  };
  for (const [race, sub, spell] of [['elf', 'drow', 'faerie-fire'], ['elf', 'high_elf', 'detect-magic'], ['elf', 'wood_elf', 'longstrider'], ['tiefling', 'abyssal', 'ray-of-sickness'], ['tiefling', 'chthonic', 'false-life'], ['tiefling', 'infernal', 'hellish-rebuke']]) {
    const [two, three] = at(race, sub);
    assert.ok(!two.extras.spells.some(x => x.id === spell), `${sub} level 2`);
    const found = three.extras.spells.find(x => x.id === spell);
    assert.equal(found?.status, 'racial', sub);
    assert.equal(found.limitExempt, true, sub);
    assert.equal(three.extras.resources.filter(r => /без ячейки/.test(r.name) && !r.classId).length, 1, sub);
  }
  const [two, three] = at('aasimar');
  assert.ok(!feature(two, 'Небесное откровение'));
  assert.ok(feature(three, 'Небесное откровение'));
  assert.equal(three.extras.resources.find(r => r.name === 'Небесное откровение').max, 1);
});

test('2024 reset returns the level-1 hero and inputs are never mutated', () => {
  const one = freeze(hero('cleric')), two = freeze(second(one)), three = freeze(third(two, 'life'));
  state(three);
  const back = L.reset(three);
  assert.equal(back.level, 1);
  assert.equal(back.advancement, undefined);
  assert.deepEqual(clone(back), {...clone(one), level: 1});
  assert.equal(three.level, 3);
  assert.deepEqual(state(back).stats.hp, state(one).stats.hp);
});

test('2024 there is no level past the limit', () => {
  assert.equal(L.maxLevel, 20);
  let top = levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(to3('fighter', 'champion')))))))))))))))));
  assert.equal(top.level, 19);
  top = levelUp(top);
  assert.equal(top.level, 20);
  const ctx = context(top);
  assert.throws(() => L.begin(top, ctx));
  const p = {version: 2, classId: 'fighter', from: 19, to: 20, foundation: L.foundation(top), hp: {mode: 'average', value: 6}, choices: {}};
  assert.ok(L.transition(top, p, ctx).errors.length);
  assert.throws(() => L.commit(top, p, ctx));
  const beyond = {...p, from: 20, to: 21};
  assert.ok(L.transition(top, beyond, ctx).errors.length);
  assert.throws(() => L.commit(top, beyond, ctx));
  const longer = clone(top);
  longer.advancement.entries.push({...clone(longer.advancement.entries[3]), from: 11, to: 12});
  longer.level = 11;
  assert.ok(L.inspect(longer, context(longer)).errors.length);
  assert.deepEqual(L.getChoices(top, p, ctx), []);
});

test('2024 changing a level-1 decision is detected', () => {
  const two = second(hero('wizard'));
  for (const patch of [{background: 'sage'}, {race: 'human'}, {abilities: {...two.abilities, strength: 8}}, {creation_cantrips: ['light']}, {creation_prepared: []}]) {
    const c = {...clone(two), ...patch}, found = L.inspect(c, context(c));
    assert.ok(found.errors.length, JSON.stringify(patch));
    assert.equal(found.state.level, 1);
    assert.throws(() => L.begin(c, context(c)));
  }
  assert.deepEqual(L.inspect({...clone(two), name: 'Другое имя'}, context(two)).errors, []);
});

test('2024 corrupted and foreign ledgers are rejected without an exception', () => {
  const good = to3('warlock', 'fiend'), ctx = context(good);
  const entry = i => good.advancement.entries[i];
  const bad = {
    'not an object': c => { c.advancement = 5; },
    'null': c => { c.advancement = null; },
    '2014 ledger': c => { c.advancement = {version: 1, entries: [{version: 1, from: 1, to: 2, choices: {}}]}; },
    'no edition': c => { delete c.advancement.edition; },
    'other edition': c => { c.advancement.edition = '2014'; },
    'wrong version': c => { c.advancement.version = 3; },
    'wrong entry version': c => { c.advancement.entries[0].version = 1; },
    'entries not a list': c => { c.advancement.entries = {}; },
    'null entry': c => { c.advancement.entries = [null]; },
    'reordered': c => { c.advancement.entries.reverse(); },
    'level mismatch': c => { c.level = 2; },
    'unknown class': c => { c.advancement.entries[0].classId = 'artificer'; },
    'prototype class': c => { c.advancement.entries[0].classId = '__proto__'; },
    'constructor class': c => { c.advancement.entries[0].classId = 'constructor'; },
    'unknown subclass': c => { c.advancement.entries[1].choices.subclass = 'hexblade'; },
    'prototype subclass': c => { c.advancement.entries[1].choices.subclass = '__proto__'; },
    'unknown spell': c => { c.advancement.entries[0].choices.learn = ['__proto__']; },
    'unknown invocation': c => { c.advancement.entries[0].choices.invocations = ['nope', 'eldritch-mind']; },
    'repeated pick': c => { c.advancement.entries[0].choices.invocations = ['eldritch-mind', 'eldritch-mind']; },
    'missing pick': c => { delete c.advancement.entries[0].choices.invocations; },
    'unknown key': c => { c.advancement.entries[0].choices.extra_feat = 'alert'; },
    'prototype key': c => { c.advancement.entries[0].choices = JSON.parse('{"__proto__":{"polluted":true},"learn":"hex"}'); },
    'choices not an object': c => { c.advancement.entries[0].choices = 'all'; },
    'hp too big': c => { c.advancement.entries[0].hp = {mode: 'roll', value: 9}; },
    'hp zero': c => { c.advancement.entries[0].hp = {mode: 'roll', value: 0}; },
    'hp mode': c => { c.advancement.entries[0].hp = {mode: 'max', value: 8}; },
    'average forged': c => { c.advancement.entries[0].hp = {mode: 'average', value: 8}; },
    'foundation': c => { c.advancement.entries[1].foundation = 'foundation:v2:{}'; }
  };
  assert.ok(entry(1));
  for (const [name, damage] of Object.entries(bad)) {
    const c = clone(good);
    damage(c);
    freeze(c);
    let found;
    assert.doesNotThrow(() => { found = L.inspect(c, ctx); }, name);
    assert.ok(found.errors.length, `${name} must be rejected`);
    assert.equal(found.state.level, 1, name);
    assert.doesNotThrow(() => L.derive(c, ctx, ctx.baseExtras), name);
  }
  assert.equal({}.polluted, undefined);
  assert.deepEqual(L.inspect(good, ctx).errors, []);
});

test('2024 rolled hit points', () => {
  const c = hero('fighter'), two = levelUp(c, 'fighter', {method: 1});
  assert.equal(state(two).stats.hp, 12 + 3);
  const three = levelUp(two, 'fighter', {subclass: 'champion', method: 10});
  assert.equal(state(three).stats.hp, 12 + 3 + 12);
});

test('2024 Book of Shadows never repeats a spell the hero has prepared from any source', () => {
  const offered = (c, cls, picks) => { const ctx = context(c); let p = L.begin(c, ctx); if (cls !== c.class) p = L.selectClass(c, p, cls, ctx); p = L.normalize(c, {...p, choices: {...p.choices, ...picks}}, ctx); return Object.fromEntries(L.getChoices(c, p, ctx).map(g => [g.id, g.options.map(o => o.value)])); };
  // Sorcerer cantrips and rituals of the other class.
  const bard = create({class: 'bard', abilities: {strength: 14, dexterity: 14, constitution: 14, intelligence: 14, wisdom: 14, charisma: 14}, creation_cantrips: ['light', 'mending'], creation_prepared: ['alarm', 'comprehend-languages', 'detect-magic', 'speak-with-animals'].filter(id => id !== 'alarm').concat('heroism')});
  const first = offered(bard, 'warlock', {'warlock:creation_invocation': 'pact-of-the-tome'});
  for (const id of ['light', 'mending']) assert.ok(!first['warlock:creation_tome_cantrips'].includes(id), id);
  for (const id of ['comprehend-languages', 'detect-magic', 'speak-with-animals']) assert.ok(!first['warlock:creation_tome_rituals'].includes(id), id);
  // A high elf gains Detect Magic at character level 3, on the same step.
  const elf = levelUp(create({class: 'warlock', race: 'elf', race_sub: 'high_elf', creation_invocation: 'eldritch-mind'}), 'warlock', {picks: {invocations: ['armor-of-shadows', 'devils-sight']}});
  const later = offered(elf, 'warlock', {invocation_remove: 'eldritch-mind', invocation_add: 'pact-of-the-tome'});
  assert.ok(later.tome_rituals.length && !later.tome_rituals.includes('detect-magic'));
});

test('2024 a class cantrip granted by the subclass frees its place', () => {
  const c = third(second(hero('druid', {creation_cantrips: ['guidance', 'druidcraft']})), 'stars', {bonus_cantrip: 'thorn-whip'}), s = state(c);
  assert.deepEqual(spellIds(s, x => x.level === 0), ['druidcraft', 'guidance', 'thorn-whip']);
  assert.equal(casting(s, 'druid').cantripCount, 2);
});

test('2024 Dance bard: the die and Dexterity replace the strike together and do not set the grapple DC', () => {
  const dance = abilities => row(state(third(second(hero('bard', {race: 'orc', abilities})), 'dance')), 'unarmed');
  const strong = dance({strength: 15, dexterity: 10, constitution: 13, intelligence: 12, wisdom: 8, charisma: 14}), quick = dance({strength: 10, dexterity: 15, constitution: 13, intelligence: 12, wisdom: 8, charisma: 14});
  assert.notEqual(strong.damage.replace(/\s/g, ''), '1d6+3');
  assert.equal(quick.ability, 'dexterity');
  assert.ok(quick.notes.some(note => /Сл 1[01]\./.test(note)), quick.notes.join(' '));
});

test('2024 a one-item list in a damaged save means the same as the single value', () => {
  const c = to3('wizard', 'evoker'), copy = clone(c), last = copy.advancement.entries.at(-1);
  last.choices.subclass = [last.choices.subclass];
  assert.deepEqual(L.inspect(copy, context(copy)).errors, []);
  assert.deepEqual(clone(state(copy).extras), clone(state(c).extras));
});
