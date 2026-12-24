// Level 11 of the 2014 edition: tables, growing numbers and the new picks. The sheet is in lss-level-11.test.js,
// the features of every subclass in the walk (levelup-2014-walk-*.test.js).
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,resources,feature,clean,state,context}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const dice=(c,id)=>extras(c).attacks.find(a=>a.cantripId===id)?.damage;

test('full casters open circle 6 and cannot choose circle 7',()=>{
 assert.equal(L.maxLevel,14);
 assert.equal(Math.max(...Object.values(D.spells).map(s=>s.level)),7);
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']]){
  const ten=at(cls,sub,10),id=cls==='wizard'?'book_add':cls==='bard'||cls==='sorcerer'?'learn':'prepared';
  assert.ok(!group(ten,id)?.options.some(o=>o.value&&D.spells[o.value].level>6),cls);
  assert.ok(group(ten,id).options.some(o=>D.spells[o.value].level===6),cls);
  const eleven=advance(ten,sub);clean(eleven);assert.deepEqual(extras(eleven).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:2,6:1},cls);
 }
 const half=at('paladin','devotion',11);assert.deepEqual(extras(half).spellcasting.slotTiers,{1:4,2:3,3:3});
 assert.deepEqual(extras(at('fighter','eldritch-knight',11)).spellcasting.slotTiers,{1:4,2:3});
});

test('mystic arcanum: one warlock spell of circle 6, outside slots and known spells',()=>{
 const ten=at('warlock','fiend',10),before=state(ten).known.length,g=group(ten,'arcanum_6');
 assert.equal(g.count,1);assert.ok(g.options.every(o=>D.spells[o.value].level===6&&D.spells[o.value].classes.includes('warlock')));
 assert.ok(!group(ten,'learn').options.some(o=>D.spells[o.value].level>5));
 const eleven=advance(ten,'fiend',{arcanum_6:'eyebite'});clean(eleven);
 const e=extras(eleven),spell=e.spells.find(s=>s.id==='eyebite');
 assert.ok(spell.limitExempt&&spell.slotless);assert.equal(state(eleven).known.length,before+1);assert.ok(!state(eleven).known.includes('eyebite'));
 assert.equal(resources(eleven)['mystic-arcanum-6'],1);assert.deepEqual(e.spellcasting.pactSlots,{level:5,count:3});
 assert.match(feature(eleven,'Таинственный арканум (6-й круг)').description,/долгий отдых/);
 const bad=draft(ten,{arcanum_6:'disintegrate'});assert.ok(L.transition(ten,bad,context(ten)).errors.some(x=>x.field==='arcanum_6'));
});

test('cantrips get a third die or beam at character level 11',()=>{
 const wizard=at('wizard','evocation',10,{},{creation_cantrips:['fire-bolt','ray-of-frost','light']});
 assert.equal(dice(wizard,'fire-bolt'),'2d10');assert.equal(dice(advance(wizard,'evocation'),'fire-bolt'),'3d10');
 const warlock=at('warlock','fiend',11,{},{creation_cantrips:['eldritch-blast','mage-hand']});
 assert.equal(extras(warlock).attacks.find(a=>a.cantripId==='eldritch-blast').beams,3);
});
