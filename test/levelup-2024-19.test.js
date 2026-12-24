'use strict';
// PHB 2024 character level 19: the Epic Boon feature of every class, the growing numbers (XPHB class tables) and older journals.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), {CLASSES, OPTIONS} = require('../classes-2024.js');
const {levelUp, state, draft, context} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level18.json');

const clone = x => JSON.parse(JSON.stringify(x));
const at18 = name => clone(ledger[name].character);
const up = (name, options) => state(levelUp(at18(name), undefined, options));
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const feature = (s, name) => s.extras.features.find(f => f.name === name)?.description;
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const group = (c, id, picks = {}) => groups(c, draft(c, c.class, {picks})).find(g => g.id === id);
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}
const SOLO = Object.entries(CLASSES).flatMap(([cls, x]) => Object.keys(x.subclasses).map(sub => [cls, sub, `${cls} ${sub} 15`]));
const BOONS = Object.keys(OPTIONS.FEATS).filter(id => OPTIONS.FEATS[id].boon);

test('2024 level 19 is the limit of the engine', () => {
  assert.equal(L.maxLevel, 19);
  const top = levelUp(at18('fighter champion 15'));
  assert.equal(top.level, 19);
  assert.throws(() => L.begin(top, context(top)), /19-й уровень/);
});

for (const cls of Object.keys(CLASSES)) test(`2024 ${cls}: every subclass takes the Epic Boon at level 19`, () => {
  for (const [, sub, name] of SOLO.filter(x => x[0] === cls)) {
    const before = at18(name), where = `${cls}/${sub}`, p = draft(before), found = groups(before, p);
    for (const g of found) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    const mode = found.find(g => g.id === 'asi_mode'), feats = found.find(g => g.id === 'feat');
    assert.equal(mode.label, 'Эпический дар', where);
    assert.deepEqual(mode.options.map(o => o.value), ['feat', 'plus2', 'plus1x2'], where);
    assert.equal(p.choices.asi_mode, 'feat', where);
    // Boons come first; Spell Recall needs Spellcasting or Pact Magic.
    const casts = !!state(before).extras.spellcastingByClass.length;
    const offered = feats.options.map(o => o.value).filter(id => OPTIONS.FEATS[id]?.boon);
    assert.deepEqual(offered, BOONS.filter(id => casts || id !== 'boon-spell-recall'), where);
    assert.deepEqual(feats.options.slice(0, offered.length).map(o => o.value), offered, where);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 19, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 6, where);
    const had = state(before).extras.features.map(f => f.name), now = s.extras.features.map(f => f.name);
    assert.deepEqual(had.filter(n => !now.includes(n)), [], `${where}: nothing disappears`);
    assert.deepEqual(now.filter(n => !had.includes(n)), ['Черта: ' + OPTIONS.FEATS[offered[0]].label], `${where}: only the boon is new`);
  }
});

test('2024 level 19: growing numbers of the tables', () => {
  const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1}, H = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2};
  const CAST = {bard: [4, 21, T], cleric: [5, 21, T], druid: [4, 21, T], paladin: [0, 15, H], ranger: [0, 15, H], sorcerer: [6, 21, T], warlock: [4, 15, {level: 5, count: 4}], wizard: [5, 24, T]};
  for (const [cls, [cantrips, prepared, slots]] of Object.entries(CAST)) for (const [, sub, name] of SOLO.filter(x => x[0] === cls)) {
    const x = casting(up(name), cls);
    assert.deepEqual([x.cantripCount, x.preparedCount], [cantrips, prepared], `${cls}/${sub}`);
    assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${cls}/${sub}`);
  }
  for (const [name, cls] of [['fighter eldritch-knight 15', 'fighter'], ['rogue arcane-trickster 15', 'rogue']]) {
    const x = casting(up(name), cls);
    assert.deepEqual([x.preparedCount, clone(x.slotTiers)], [12, {1: 4, 2: 3, 3: 3, 4: 1}], name);
  }
  assert.equal(pools(up('paladin devotion 15'))['Возложение рук (хиты)'], 95);
  assert.equal(pools(up('monk mercy 15'))['Очки сосредоточенности'], 19);
  assert.equal(pools(up('sorcerer draconic 15'))['Очки чародейства'], 19);
  assert.equal(pools(up('warlock celestial 15'))['Лечащий свет (к6)'], 20);
  assert.equal(pools(up('wizard abjurer 15'))['Волшебный щит (хиты)'], 38 + state(at18('wizard abjurer 15')).stats.modifiers.intelligence);
  assert.match(feature(up('rogue thief 15'), 'Коварная атака'), /\+10к6/);
  assert.match(feature(up('fighter champion 15'), 'Второе дыхание'), /1к10 \+ 19/);
  assert.match(feature(up('barbarian berserker 15'), 'Непреклонная ярость'), /равны 38/);
});

test('2024 level 19: any other feat or the plain increase can be taken instead of a boon', () => {
  const before = at18('fighter champion 15');
  const offered = group(before, 'feat').options.map(o => o.value);
  for (const id of ['tough', 'speedy', 'great-weapon-master', 'skilled']) assert.ok(offered.includes(id), id);
  const c = levelUp(before, undefined, {picks: {asi_mode: 'plus1x2', asi_ability: ['constitution', 'wisdom']}});
  sound(c, 'plain increase');
  assert.equal(state(c).stats.abilities.constitution, state(before).stats.abilities.constitution + 2 - 1);
});

test('2024 level 19: the boon belongs to class level 19, not to character level 19', () => {
  for (const name of ['fighter wizard 6/6', 'ranger bard 6/6', 'rogue warlock 8/4', 'warlock fighter 10/2']) {
    const before = at18(name), found = groups(before, draft(before));
    // The next fighter level of the 13/5 hero brings a plain increase: its feats hold no boon.
    assert.ok(!found.some(g => g.label === 'Эпический дар'), name);
    assert.ok(!found.find(g => g.id === 'feat')?.options.some(o => OPTIONS.FEATS[o.value]?.boon), name);
    const c = levelUp(before);
    assert.equal(c.level, 19, name);
    sound(c, name);
    // A class level with an Ability Score Improvement offers no boon either.
    for (const option of L.classOptions(before, context(before)).filter(o => o.level && o.eligible)) {
      const p = L.selectClass(before, L.begin(before, context(before)), option.value, context(before));
      const feats = groups(before, {...p, choices: {asi_mode: 'feat'}}).find(g => g.id === 'feat');
      assert.ok(!feats || feats.options.every(o => !OPTIONS.FEATS[o.value]?.boon), `${name} ${option.value}`);
    }
  }
});

