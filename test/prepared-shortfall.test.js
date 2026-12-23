// An ability raised by another class raises a prepared-spell limit: the missing spells are picked at that level.
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./fixtures/characters'),R=require('../rules'),L=require('../levelup-rules');

const low=Object.fromEntries(R.ABILITIES.map(id=>[id,15]));
const classLevel=(c,cls,pinned={})=>L.commit(c,F.fill(c,L.selectClass(c,L.begin(c,F.context(c)),cls,F.context(c)),pinned),F.context(c));
const prepared=(c,cls)=>L.inspect(c,F.context(c)).state.classStates[cls].state.prepared;

for(const [cls,ability,other] of [['wizard','intelligence','rogue'],['cleric','wisdom','fighter'],['druid','wisdom','fighter'],['artificer','intelligence','rogue']]){
 test('2014 '+cls+' 1 / '+other+' 4 picks the prepared spell its raised limit allows',()=>{
  let c=F.create(cls,undefined,{abilities:low});
  for(let i=0;i<3;i++)c=classLevel(c,other);
  const before=prepared(c,cls).length,ctx=F.context(c);
  const p=F.fill(c,L.selectClass(c,L.begin(c,ctx),other,ctx),{[other+':asi_mode']:undefined});
  delete p.choices[other+':asi_mode'];
  Object.assign(p.choices,{asi_mode:'plus2',asi_ability:[ability]});F.fill(c,p,{asi_mode:'plus2',asi_ability:[ability]});
  const group=L.getChoices(c,p,F.context(c)).find(g=>g.id==='prepared_'+cls);
  assert.ok(group,'no extra preparation');assert.equal(group.count,1);assert.equal(group.section,'spells');
  assert.ok(!group.options.some(o=>prepared(c,cls).includes(o.value)));
  assert.deepEqual(L.transition(c,p,F.context(c)).errors,[]);
  const next=L.commit(c,p,F.context(c));
  assert.deepEqual(L.inspect(next,F.context(next)).errors,[]);
  assert.equal(prepared(next,cls).length,before+1);assert.ok(prepared(next,cls).includes([].concat(p.choices['prepared_'+cls])[0]));
  assert.ok(F.extras(next).spells.some(s=>s.id===[].concat(p.choices['prepared_'+cls])[0]&&s.status==='prepared'));
  // A ledger saved before the question existed reads as before, with the smaller list.
  const old=F.copy(next);delete old.advancement.entries.at(-1).choices['prepared_'+cls];
  const read=L.inspect(old,F.context(old));assert.deepEqual(read.errors,[]);assert.equal(prepared(old,cls).length,before);
  // A new level without the answer is refused.
  delete p.choices['prepared_'+cls];assert.ok(L.transition(c,p,F.context(c)).errors.length);
 });
}

test('2014 a forged extra prepared spell is refused',()=>{
 let c=F.create('wizard',undefined,{abilities:low});
 for(let i=0;i<3;i++)c=classLevel(c,'rogue');
 const ctx=F.context(c),p=F.fill(c,L.selectClass(c,L.begin(c,ctx),'rogue',ctx),{asi_mode:'plus2',asi_ability:['intelligence']});
 const next=L.commit(c,p,F.context(c)),forged=F.copy(next);
 forged.advancement.entries.at(-1).choices.prepared_wizard='wish';
 assert.ok(L.inspect(forged,F.context(forged)).errors.length);
});
