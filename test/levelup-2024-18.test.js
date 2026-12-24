'use strict';
// PHB 2024 character level 18: features of every class and subclass and the growing numbers (XPHB class tables).
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES} = require('../classes-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level17.json');

const clone = x => JSON.parse(JSON.stringify(x));
const at17 = name => clone(ledger[name].character);
const up = (name, options) => state(levelUp(at17(name), undefined, options));
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const names = s => s.extras.features.map(f => f.name);
const feature = (s, name) => s.extras.features.find(f => f.name === name)?.description;
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}
const SOLO = Object.entries(CLASSES).flatMap(([cls, x]) => Object.keys(x.subclasses).map(sub => [cls, sub, `${cls} ${sub} 15`]));

// Features that first appear on the sheet at level 18: the class feature, then the ones of the subclass.
const CLASS = {barbarian: ['Неукротимая мощь'], bard: ['Превосходное вдохновение'], druid: ['Заклинания зверя'], monk: ['Совершенная защита'], paladin: ['Расширение ауры'],
  ranger: ['Дикие чувства'], rogue: ['Неуловимость'], wizard: ['Мастерство заклинателя']};
const SUB = {'fighter/battle-master': ['Абсолютное боевое превосходство'], 'fighter/champion': ['Вызов смерти'], 'fighter/eldritch-knight': ['Улучшенная боевая магия'], 'fighter/psi-warrior': ['Мастер телекинеза'],
  'sorcerer/aberrant': ['Искажающий взрыв'], 'sorcerer/clockwork': ['Заводная кавалькада'], 'sorcerer/draconic': ['Дракон-спутник'], 'sorcerer/wild-magic': ['Укрощённый всплеск дикой магии']};
// Cantrips, prepared spells and slots of level 18.
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1}, H = {1: 4, 2: 3, 3: 3, 4: 3, 5: 1};
const CAST = {bard: [4, 20, T], cleric: [5, 20, T], druid: [4, 20, T], paladin: [0, 14, H], ranger: [0, 14, H], sorcerer: [6, 20, T], warlock: [4, 14, {level: 5, count: 4}], wizard: [5, 23, T]};

for (const cls of Object.keys(CLASSES)) test(`2024 ${cls}: every subclass at level 18`, () => {
  for (const [, sub, name] of SOLO.filter(x => x[0] === cls)) {
    const before = at17(name), where = `${cls}/${sub}`, found = groups(before, draft(before));
    for (const g of found) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.equal(found.some(g => g.id === 'asi_mode' || g.id === 'subclass'), false, where);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 18, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 6, where);
    const had = names(state(before)), got = names(s).filter(n => !n.startsWith('Метамагия: ') && !n.startsWith('Воззвание: '));
    assert.deepEqual(got.filter(n => !had.includes(n)).sort(), [...(CLASS[cls] || []), ...(SUB[where] || [])].sort(), `${where}: new features`);
    assert.deepEqual(had.filter(n => !names(s).includes(n)), [], `${where}: nothing disappears`);
    const own = names(s).filter(n => n !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (CAST[cls]) {
      const [cantrips, prepared, slots] = CAST[cls], x = casting(s, cls);
      assert.deepEqual([x.cantripCount, x.preparedCount], [cantrips, prepared], where);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, where);
    }
  }
});

test('2024 level 18: growing numbers of the tables', () => {
  assert.equal(pools(up('paladin devotion 15'))['Возложение рук (хиты)'], 90);
  for (const sub of ['life', 'light', 'trickery', 'war']) {
    const s = up(`cleric ${sub} 15`);
    assert.equal(pools(s)['Проведение божественности'], 4, sub);
    assert.match(feature(s, 'Проведение божественности'), /^Четыре использования/);
    assert.match(feature(s, 'Божественная искра'), /4к8/);
  }
  for (const sub of ['mercy', 'shadow', 'elements', 'open-hand']) {
    const s = up(`monk ${sub} 15`);
    assert.equal(pools(s)['Очки сосредоточенности'], 18, sub);
    assert.match(feature(s, 'Движение без доспехов'), /30 футов/);
  }
  for (const sub of ['aberrant', 'clockwork', 'draconic', 'wild-magic']) {
    const s = up(`sorcerer ${sub} 15`);
    assert.equal(pools(s)['Очки чародейства'], 18, sub);
    assert.match(feature(s, 'Чародейское восстановление'), /до 9 /);
  }
  assert.equal(pools(up('warlock celestial 15'))['Лечащий свет (к6)'], 19);
  assert.equal(pools(up('wizard abjurer 15'))['Волшебный щит (хиты)'], 36 + state(at17('wizard abjurer 15')).stats.modifiers.intelligence);
  assert.equal(pools(up('barbarian zealot 15'))['Ярость'], 6);
  for (const sub of ['land', 'moon', 'sea', 'stars']) assert.equal(pools(up(`druid ${sub} 15`))['Дикий облик'], 4, sub);
});

test('2024 level 18: warlocks take one more invocation', () => {
  for (const sub of ['archfey', 'celestial', 'fiend', 'great-old-one']) {
    const before = at17(`warlock ${sub} 15`), count = names(state(before)).filter(n => n.startsWith('Воззвание: ')).length;
    const g = groups(before, draft(before)).find(x => x.id === 'invocations');
    assert.equal(g.count, 1, sub);
    assert.equal(names(up(`warlock ${sub} 15`)).filter(n => n.startsWith('Воззвание: ')).length, count + 1, sub);
  }
});

test('2024 level 18: new texts and resources of the subclasses', () => {
  const bm = up('fighter battle-master 15');
  assert.match(feature(bm, 'Боевое превосходство'), /\(к12\)/);
  assert.equal(pools(bm)['Кости превосходства (к12)'], 6);
  assert.equal(pools(bm)['Кости превосходства (к10)'], undefined);
  assert.match(feature(bm, 'Неутомимость'), /1к8/);
  assert.match(feature(up('fighter champion 15'), 'Вызов смерти'), /восстанавливаете \d+ хитов/);
  const psi = up('fighter psi-warrior 15'), tk = psi.extras.spells.filter(x => x.id === 'telekinesis');
  assert.equal(tk.length, 1);
  assert.equal(tk[0].ability, 'intelligence');
  assert.ok(!tk[0].slotless);
  assert.equal(pools(psi)['Телекинез без ячейки (Мастер телекинеза)'], 1);
  const dragon = up('sorcerer draconic 15');
  assert.equal(pools(dragon)['Вызов дракона без ячейки'], 1);
  assert.match(dragon.extras.spells.find(x => x.id === 'summon-dragon').usage, /Дракон-спутник/);
  assert.equal(pools(up('sorcerer aberrant 15'))['Искажающий взрыв'], 1);
  assert.equal(pools(up('sorcerer clockwork 15'))['Заводная кавалькада'], 1);
  assert.equal(pools(up('sorcerer wild-magic 15'))['Укрощённый всплеск дикой магии'], 1);
});

test('2024 level 18: the aura of a paladin is 30 feet and a druid may cast in Wild Shape', () => {
  for (const sub of ['devotion', 'glory', 'ancients', 'vengeance']) {
    const name = `paladin ${sub} 15`;
    assert.match(feature(state(at17(name)), 'Аура защиты'), /эманации 10 футов/);
    assert.match(feature(up(name), 'Аура защиты'), /эманации 30 футов/, sub);
  }
  for (const sub of ['land', 'moon']) {
    const rules = feature(up(`druid ${sub} 15`), 'Дикий облик: правила');
    assert.doesNotMatch(rules, /Колдовать в облике нельзя/);
    assert.match(rules, /можно колдовать/);
  }
});

const wizard = sub => at17(`wizard ${sub} 15`);
test('2024 level 18: Spell Mastery takes one action spell of each of the first two circles from the book', () => {
  for (const sub of ['abjurer', 'diviner', 'evoker', 'illusionist']) {
    const before = wizard(sub), found = groups(before, draft(before));
    const book = new Set(state(before).extras.spellcastingByClass[0].spellbook);
    for (const circle of [1, 2]) {
      const g = found.find(x => x.id === `spell_mastery_${circle}`);
      assert.equal(g.count, 1, sub);
      for (const o of g.options) assert.deepEqual([S.SPELLS[o.value].level, S.SPELLS[o.value].time], [circle, '1 действие'], `${sub}: ${o.value}`);
      assert.ok(g.options.some(o => book.has(o.value)), sub);
    }
    const c = levelUp(before), s = state(c), x = casting(s, 'wizard'), chosen = c.advancement.entries.at(-1).choices;
    for (const id of [chosen.spell_mastery_1, chosen.spell_mastery_2]) {
      assert.ok(x.alwaysPrepared.includes(id), id);
      const spell = s.extras.spells.filter(y => y.id === id && y.classId === 'wizard');
      assert.equal(spell.length, 1, id);
      assert.equal(spell[0].status, 'prepared');
      assert.match(spell[0].usage, /Мастерство заклинателя/);
      assert.ok(!spell[0].slotless);
      assert.match(feature(s, 'Мастерство заклинателя'), new RegExp(`«${S.SPELLS[id].label}»`));
    }
    // The 23 prepared spells are chosen besides the two mastered ones.
    assert.equal(x.prepared.filter(id => !x.alwaysPrepared.includes(id)).length, 23, sub);
  }
});

test('2024 level 18: a mastered spell cannot be prepared again and can come from this level book', () => {
  const before = wizard('evoker');
  const p = draft(before), found = groups(before, p), first = found.find(x => x.id === 'spell_mastery_2').options[0].value;
  const prepared = groups(before, {...p, choices: {...p.choices, spell_mastery_2: first}}).find(x => x.id === 'prepared');
  assert.ok(!prepared.options.some(o => o.value === first));
  const fresh = found.find(x => x.id === 'book_add').options.map(o => o.value).find(id => S.SPELLS[id].level === 2 && S.SPELLS[id].time === '1 действие');
  assert.ok(fresh);
  const c = levelUp(before, undefined, {picks: {book_add: [fresh], spell_mastery_2: fresh}});
  assert.ok(casting(state(c), 'wizard').alwaysPrepared.includes(fresh));
});

test('2024 level 18 multiclass: features follow the class level, numbers the character level', () => {
  for (const name of ['fighter wizard 6/6', 'ranger bard 6/6', 'rogue warlock 8/4', 'warlock fighter 10/2']) {
    const c = levelUp(at17(name)), s = state(c);
    assert.equal(c.level, 18, name);
    sound(c, name);
    assert.ok(!names(s).some(n => ['Неуловимость', 'Мастерство заклинателя', 'Дикие чувства'].includes(n)), name);
  }
});

test('2024: ledgers of levels 10-17 are read unchanged and go up to 18', () => {
  for (const file of ['ledger-2024-level10', 'ledger-2024-level12', 'ledger-2024-level14', 'ledger-2024-level15', 'ledger-2024-level16', 'ledger-2024-level17']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, `${file} ${name}`);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
  }
});

test('2024: a cantrip swap is not offered when there is no cantrip to take instead', () => {
  let c = create({class: 'cleric', race: 'aasimar', background: 'acolyte', creation_order: 'thaumaturge',
    abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14}});
  for (let level = 2; level <= 9; level++) c = levelUp(c, 'cleric', level === 3 ? {subclass: 'life'} : {});
  const cantrips = hero => state(hero).extras.spells.filter(s => !s.level).map(s => s.id).sort();
  // Eight of the nine cleric cantrips are held: the ninth is the new one of level 10.
  const p = L.begin(c, context(c));
  assert.deepEqual(groups(c, p).map(g => g.id).filter(id => id.startsWith('cantrip_')), ['cantrip_new']);
  const next = levelUp(c, 'cleric');
  sound(next, 'cleric 10');
  assert.equal(cantrips(next).length, cantrips(c).length + 1);
  // A journal saved with such a swap still reads as it was made and levels further.
  const old = clone(next);
  old.advancement.entries.at(-1).choices.cantrip_remove = 'guidance';
  sound(old, 'old journal');
  assert.deepEqual(cantrips(old), cantrips(next).filter(id => id !== 'guidance'));
  sound(levelUp(old, 'cleric'), 'old journal, level 11');
});
