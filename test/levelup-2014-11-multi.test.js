// Multiclass totals up to character level 11.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,clean,context,mixed,advance}=require('./fixtures/level-9');

test('multiclass to eleven: circles by class level, slots and cantrips by the total',()=>{
 const c=mixed('wizard','evocation',5,[['cleric','life',5],['fighter','champion',1]]);clean(c);
 assert.equal(c.level,11);assert.deepEqual(extras(c).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:2});
 assert.ok(!extras(c).spells.some(s=>s.level>3));
 const six=mixed('cleric','life',8,[['wizard','evocation',3]]);clean(six);
 assert.equal(extras(six).spellcasting.slotTiers[6],1);assert.ok(!extras(six).spells.some(s=>s.level>4));
 const lock=mixed('warlock','fiend',10,[['bard','lore',1]]);clean(lock);
 assert.ok(!extras(lock).spells.some(s=>s.level===6));
 const top=advance(advance(advance(advance(lock))));assert.equal(top.level,15);const last=advance(advance(advance(advance(top))));assert.equal(last.level,19);assert.throws(()=>L.begin(last,context(last)),/19-й уровень/);
});
