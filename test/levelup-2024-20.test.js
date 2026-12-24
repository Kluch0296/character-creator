'use strict';
// PHB 2024 character level 20, the last one: the class capstones, the numbers of the tables (XPHB class tables) and the limit.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), {CLASSES} = require('../classes-2024.js');
const {levelUp, state, draft, context} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level19.json');

const clone = x => JSON.parse(JSON.stringify(x));
const at19 = name => clone(ledger[name].character);
const up = (name, options) => state(levelUp(at19(name), undefined, options));
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const names = s => s.extras.features.map(f => f.name);
const feature = (s, name) => s.extras.features.find(f => f.name === name)?.description;
const spell = (s, id) => s.extras.spells.filter(x => x.id === id);
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}
const SOLO = Object.entries(CLASSES).flatMap(([cls, x]) => Object.keys(x.subclasses).map(sub => [cls, sub, `${cls} ${sub} 15`]));
// What level 20 adds to each class; the paladin's line is the feature of the oath.
const CAPSTONE = {barbarian: 'Дикий чемпион', bard: 'Слова Творения', cleric: 'Великое божественное вмешательство', druid: 'Архидруид', fighter: 'Три дополнительные атаки', monk: 'Тело и разум', ranger: 'Истребитель врагов', rogue: 'Улыбка фортуны', sorcerer: 'Апофеоз чародейства', warlock: 'Таинственный мастер', wizard: 'Фирменные заклинания'};
const OATHS = {devotion: 'Святой нимб', glory: 'Живая легенда', ancients: 'Древний чемпион', vengeance: 'Ангел отмщения'};

test('2024 level 20 is the limit of the engine', () => {
  assert.equal(L.maxLevel, 20);
  const top = levelUp(at19('fighter champion 15'));
  assert.equal(top.level, 20);
  assert.throws(() => L.begin(top, context(top)), /20-й уровень/);
  // A forged twenty-first entry is refused by the replay and by the transition.
  const last = top.advancement.entries.at(-1), forged = {...clone(last), from: 20, to: 21};
  assert.ok(L.transition(top, forged, context(top)).errors.some(e => e.id === 'level'));
  const damaged = {...clone(top), level: 21, advancement: {...clone(top.advancement), entries: [...clone(top.advancement.entries), forged]}};
  assert.ok(L.inspect(damaged, context(damaged)).errors.length);
  assert.deepEqual(groups(top, {...clone(last), from: 20, to: 21}), []);
});

for (const cls of Object.keys(CLASSES)) test(`2024 ${cls}: every subclass takes the capstone at level 20`, () => {
  for (const [, sub, name] of SOLO.filter(x => x[0] === cls)) {
    const before = at19(name), where = `${cls}/${sub}`, p = draft(before), found = groups(before, p);
    for (const g of found) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.ok(!found.some(g => g.id === 'asi_mode'), `${where}: no feat at level 20`);
    const c = levelUp(before), s = state(c), had = names(state(before));
    assert.equal(c.level, 20, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 6, where);
    assert.deepEqual(had.filter(n => !names(s).includes(n)), cls === 'fighter' ? ['Две дополнительные атаки'] : [], `${where}: nothing else disappears`);
    assert.deepEqual(names(s).filter(n => !had.includes(n) && !/критические попадания|охотника|рефлексы/i.test(n)), [cls === 'paladin' ? OATHS[sub] : CAPSTONE[cls]], where);
  }
});

test('2024 level 20: growing numbers of the tables', () => {
  const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1}, H = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2};
  const CAST = {bard: [4, 22, T], cleric: [5, 22, T], druid: [4, 22, T], paladin: [0, 15, H], ranger: [0, 15, H], sorcerer: [6, 22, T], warlock: [4, 15, {level: 5, count: 4}], wizard: [5, 25, T]};
  for (const [cls, [cantrips, prepared, slots]] of Object.entries(CAST)) for (const [, sub, name] of SOLO.filter(x => x[0] === cls)) {
    const x = casting(up(name), cls);
    assert.deepEqual([x.cantripCount, x.preparedCount], [cantrips, prepared], `${cls}/${sub}`);
    assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${cls}/${sub}`);
    assert.equal(x.prepared.length - x.alwaysPrepared.length, prepared, `${cls}/${sub}: the list is full`);
  }
  for (const [name, cls] of [['fighter eldritch-knight 15', 'fighter'], ['rogue arcane-trickster 15', 'rogue']]) {
    const x = casting(up(name), cls);
    assert.deepEqual([x.preparedCount, clone(x.slotTiers)], [13, {1: 4, 2: 3, 3: 3, 4: 1}], name);
  }
  assert.equal(pools(up('paladin devotion 15'))['Возложение рук (хиты)'], 100);
  assert.equal(pools(up('monk mercy 15'))['Очки сосредоточенности'], 20);
  assert.equal(pools(up('sorcerer draconic 15'))['Очки чародейства'], 20);
  assert.equal(pools(up('warlock celestial 15'))['Лечащий свет (к6)'], 21);
  assert.equal(pools(up('barbarian berserker 15'))['Ярость'], 6);
  assert.match(feature(up('fighter champion 15'), 'Второе дыхание'), /1к10 \+ 20/);
  assert.match(feature(up('barbarian berserker 15'), 'Непреклонная ярость'), /равны 40/);
  assert.match(feature(up('rogue thief 15'), 'Коварная атака'), /\+10к6/);
});

test('2024 level 20: capstones add their text, their uses and keep older texts true', () => {
  const bard = up('bard valor 15');
  for (const id of ['power-word-heal', 'power-word-kill']) {
    const [entry, ...more] = spell(bard, id);
    assert.equal(more.length, 0, id);
    assert.equal(entry.status, 'prepared', id);
    assert.match(entry.usage, /Всегда подготовлено.*вторую цель/, id);
    assert.ok(casting(bard, 'bard').alwaysPrepared.includes(id), id);
  }
  const cleric = up('cleric life 15');
  assert.match(feature(cleric, 'Божественное вмешательство'), /«Желание»/);
  assert.match(feature(cleric, 'Великое божественное вмешательство'), /2к4 долгих отдыхов/);
  assert.equal(pools(cleric)['Божественное вмешательство'], 1);
  const druid = up('druid moon 15');
  assert.match(feature(druid, 'Архидруид'), /по 2 круга/);
  assert.equal(pools(druid)['Природный ворожей'], 1);
  const warlock = up('warlock fiend 15');
  assert.match(feature(warlock, 'Магическая искусность'), /все потраченные ячейки/);
  assert.doesNotMatch(feature(warlock, 'Магическая искусность'), /половина/);
  const ranger = up('ranger hunter 15');
  assert.match(feature(ranger, 'Избранный враг'), /к10/);
  assert.match(spell(ranger, 'hunters-mark')[0].usage, /к10/);
  assert.equal(pools(ranger)['Метка охотника без ячейки'], 6);
  const rogue = up('rogue assassin 15');
  assert.equal(rogue.extras.resources.find(r => r.name === 'Улыбка фортуны').rest, 'short-rest');
  for (const [sub, name] of Object.entries(OATHS)) {
    const s = up(`paladin ${sub} 15`);
    assert.match(feature(s, name), /ячейку 5-го круга/, sub);
    assert.equal(pools(s)[name], 1, sub);
  }
  const devotion = up('paladin devotion 15');
  assert.match(feature(devotion, 'Святой нимб'), new RegExp(`получает ${devotion.stats.modifiers.charisma + 6} урона`));
  const fighter = up('fighter champion 15');
  assert.match(feature(fighter, 'Три дополнительные атаки'), /четырежды/);
  assert.ok(fighter.extras.attacks.filter(a => a.group !== 'spell').every(a => a.notes.some(n => /четыре атаки/.test(n))));
});

// Scores, hit points and everything counted from them follow the capstone.
test('2024 level 20: Primal Champion raises Strength and Constitution up to 25', () => {
  const before = at19('barbarian berserker 15'), was = state(before), c = levelUp(before), now = state(c);
  for (const id of ['strength', 'constitution']) assert.equal(now.stats.abilities[id], Math.min(25, was.stats.abilities[id] + 4), id);
  assert.equal(now.stats.abilities.dexterity, was.stats.abilities.dexterity);
  const mod = score => Math.floor((score - 10) / 2), con = mod(now.stats.abilities.constitution);
  // 7 of the level, Constitution and the rise of the modifier for every level.
  assert.equal(now.stats.hp - was.stats.hp, 7 + con + 19 * (con - mod(was.stats.abilities.constitution)));
  const gain = L.hpGain(before, draft(before), context(before));
  assert.equal(gain.gain, now.stats.hp - was.stats.hp);
  assert.equal(now.stats.savingThrows.strength - was.stats.savingThrows.strength, mod(now.stats.abilities.strength) - mod(was.stats.abilities.strength));
  assert.equal(now.stats.ac - was.stats.ac, was.extras.armor ? 0 : con - mod(was.stats.abilities.constitution));
  assert.match(feature(now, 'Устрашающее присутствие'), new RegExp(`Сл ${8 + 6 + mod(now.stats.abilities.strength)}\\)`));
  const amounts = ['strength', 'constitution'].map(id => now.stats.abilities[id] - was.stats.abilities[id]);
  assert.equal(feature(now, 'Дикий чемпион'), `Сила +${amounts[0]}, Телосложение +${amounts[1]} (не выше 25).`);
});

test('2024 level 20: Body and Mind raises Dexterity and Wisdom and all that counts from them', () => {
  for (const sub of ['mercy', 'shadow', 'elements', 'open-hand']) {
    const before = at19(`monk ${sub} 15`), was = state(before), now = state(levelUp(before));
    const mod = score => Math.floor((score - 10) / 2), by = id => mod(now.stats.abilities[id]) - mod(was.stats.abilities[id]);
    for (const id of ['dexterity', 'wisdom']) assert.equal(now.stats.abilities[id], Math.min(25, was.stats.abilities[id] + 4), `${sub} ${id}`);
    assert.equal(now.stats.ac - was.stats.ac, was.extras.armor ? by('dexterity') : by('dexterity') + by('wisdom'), sub);
    assert.equal(now.stats.initiative - was.stats.initiative, by('dexterity'), sub);
    assert.equal(now.stats.savingThrows.wisdom - was.stats.savingThrows.wisdom, by('wisdom'), sub);
    assert.match(feature(now, 'Монашеская сосредоточенность'), new RegExp(`Сл[^.]*${8 + 6 + mod(now.stats.abilities.wisdom)}`), sub);
    // Martial Arts takes the better of Strength and Dexterity.
    const strike = now.extras.attacks.find(a => a.group === 'unarmed');
    assert.equal(strike.attackBonus, 6 + Math.max(mod(now.stats.abilities.strength), mod(now.stats.abilities.dexterity)), sub);
  }
});

test('2024 level 20: a score raised by an Epic Boon keeps what the capstone does not reach', () => {
  // The boon of level 19 lifts Strength above 20; level 20 adds only up to 25 and never lowers.
  const before18 = clone(require('./fixtures/ledger-2024-level18.json')['barbarian zealot 15'].character);
  const at = levelUp(before18, undefined, {picks: {asi_mode: 'feat', feat: 'boon-fate', feat_ability: 'strength'}});
  const was = state(at).stats.abilities.strength, c = levelUp(at), now = state(c).stats.abilities.strength;
  assert.ok(was > 20, String(was));
  assert.equal(now, Math.min(25, was + 4));
  sound(c, 'boon then capstone');
});

test('2024 wizard: Signature Spells are two level 3 spells of the book, always prepared and free once per rest', () => {
  for (const sub of ['abjurer', 'diviner', 'evoker', 'illusionist']) {
    const before = at19(`wizard ${sub} 15`), book = L.inspect(before, context(before)).state.classStates.wizard.book;
    const third = [...book.filter(id => L.spellLevel(id) === 3), 'fireball', 'fly', 'haste', 'slow'].filter((id, i, all) => all.indexOf(id) === i);
    const fresh = third.filter(id => !book.includes(id)).slice(0, 2);
    const pick = [...book.filter(id => L.spellLevel(id) === 3), ...fresh].slice(0, 2);
    const options = {picks: {book_add: fresh, signature_spells: pick}};
    const group = groups(before, draft(before, 'wizard', options)).find(g => g.id === 'signature_spells');
    assert.equal(group.count, 2, sub);
    assert.ok(group.options.every(o => L.spellLevel(o.value) === 3), sub);
    const c = levelUp(before, 'wizard', options), s = state(c);
    sound(c, sub);
    for (const id of pick) {
      const entries = spell(s, id);
      assert.ok(entries.some(x => /Фирменное заклинание/.test(x.usage)), `${sub} ${id}`);
      assert.ok(casting(s, 'wizard').alwaysPrepared.includes(id), `${sub} ${id}`);
      assert.ok(!entries.some(x => x.status === 'spellbook'), `${sub} ${id}`);
      const uses = s.extras.resources.find(r => r.name === `Фирменное заклинание: «${L.label(id)}»`);
      assert.deepEqual([uses.max, uses.rest], [1, 'short-rest'], `${sub} ${id}`);
      assert.match(feature(s, 'Фирменные заклинания'), new RegExp(`«${L.label(id)}»`), `${sub} ${id}`);
    }
    // They do not take places of the prepared list.
    const x = casting(s, 'wizard');
    assert.equal(x.prepared.length - x.alwaysPrepared.length, 25, sub);
    // Without a choice the level is refused.
    const p = draft(before, 'wizard', options), {signature_spells, ...rest} = p.choices;
    assert.ok(L.transition(before, {...p, choices: rest}, context(before)).errors.some(e => e.id === 'signature_spells'), sub);
  }
});

test('2024 wizard: a book without level 3 spells asks for them with the last two spells, never an empty group', () => {
  const before = at19('wizard evoker 15'), book = L.inspect(before, context(before)).state.classStates.wizard.book;
  assert.equal(book.filter(id => L.spellLevel(id) === 3).length, 0);
  const without = groups(before, draft(before));
  assert.match(without.find(g => g.id === 'book_add').description, /3-го круга/);
  assert.ok(without.every(g => g.options.length >= g.count && g.count > 0));
  const one = groups(before, draft(before, 'wizard', {picks: {book_add: ['fireball']}})).find(g => g.id === 'signature_spells');
  assert.deepEqual([one.count, one.options.map(o => o.value)], [1, ['fireball']]);
});

test('2024: ledgers of levels 10-19 are read unchanged and go up to 20', () => {
  for (const file of ['ledger-2024-level10', 'ledger-2024-level13', 'ledger-2024-level15', 'ledger-2024-level17', 'ledger-2024-level18', 'ledger-2024-level19']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, `${file} ${name}`);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
  }
});


// Character level 20 as the first level of a second class, for every pair the abilities allow, and a level 20 of the first class
// after a second one: no capstone without twenty levels of one class.
test('2024 level 20: every other class can be taken as the twentieth level, without a capstone or a second boon', () => {
  let taken = 0;
  for (const cls of Object.keys(CLASSES)) {
    const before = at19(SOLO.find(x => x[0] === cls)[2]);
    for (const option of L.classOptions(before, context(before)).filter(o => !o.level && o.eligible)) {
      const c = levelUp(before, option.value), s = state(c), where = `${cls} 19 + ${option.value}`;
      assert.equal(c.level, 20, where);
      sound(c, where);
      const boons = list => list.filter(n => /^Черта: Дар /.test(n)).length;
      assert.equal(boons(names(s)), boons(names(state(before))), where);
      assert.ok(!names(s).some(n => Object.values(CAPSTONE).includes(n) && n !== 'Три дополнительные атаки' || Object.values(OATHS).includes(n)), where);
      assert.ok(names(s).filter(n => /дополнительн\S+ атак/i.test(n)).length <= 1, where);
      assert.throws(() => L.begin(c, context(c)), /предел/, where);
      taken++;
    }
  }
  assert.ok(taken >= 100, String(taken));
});
