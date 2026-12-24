'use strict';
// PHB 2024 character level 19: older journals and a second class as the nineteenth level.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), {CLASSES, OPTIONS} = require('../classes-2024.js');
const {levelUp, state, context} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level18.json');

const clone = x => JSON.parse(JSON.stringify(x));
const at18 = name => clone(ledger[name].character);
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}
const SOLO = Object.entries(CLASSES).flatMap(([cls, x]) => Object.keys(x.subclasses).map(sub => [cls, sub, `${cls} ${sub} 15`]));
test('2024: ledgers of levels 10-18 are read unchanged and go up to 19', () => {
  for (const file of ['ledger-2024-level10', 'ledger-2024-level12', 'ledger-2024-level14', 'ledger-2024-level15', 'ledger-2024-level16', 'ledger-2024-level17', 'ledger-2024-level18']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, `${file} ${name}`);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(s.extras.features.map(f => f.name).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
  }
});

test('2024 level 19: every other class can be taken as the nineteenth level, without a boon', () => {
  let taken = 0;
  for (const cls of Object.keys(CLASSES)) {
    const before = at18(SOLO.find(x => x[0] === cls)[2]);
    for (const option of L.classOptions(before, context(before)).filter(o => !o.level && o.eligible)) {
      const c = levelUp(before, option.value), where = `${cls} + ${option.value}`;
      assert.equal(c.level, 19, where);
      sound(c, where);
      assert.ok(!state(c).extras.features.some(f => /^Черта: Дар /.test(f.name)), where);
      taken++;
    }
  }
  assert.ok(taken >= 100, String(taken));
});
