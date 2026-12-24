// Ledgers saved by the level-18 build (fixture taken before level 19) and the speed of the step from 18 to 19.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,extras,stats,advance,clean,context}=require('./fixtures/level-9'),{copy}=require('./fixtures/characters');
const elapsed=require('./fixtures/timing');
const saved=require('./fixtures/ledger-2014-level18.json');
// Level 19 fixed two doubled texts of old heroes: Extra Attack of two classes is one entry now.
// Level 20 did the same to other doubled features and took the fighter's War Magic away from the war wizard.
const once=(names,hero)=>names.filter((name,i)=>!(name==='Боевая магия'&&hero.startsWith('wizard war'))&&(name!=='Дополнительная атака'||names.indexOf(name)===i));

test('level-18 ledgers read unchanged and go up to 19',()=>{
 for(const [name,{character,hp,features,spells}] of Object.entries(saved)){
  clean(character);
  const sheet=extras(character);
  assert.equal(stats(character).hp,hp,name);
  assert.deepEqual(sheet.features.map(f=>f.name),once(features,name),name);
  assert.deepEqual(sheet.spells.map(s=>s.id).sort(),spells,name);
  const next=advance(character,sheet.subclass?.id);clean(next);assert.equal(next.level,19,name);assert.equal(stats(next).proficiencyBonus,6,name);
 }
});

test('every call of the step from 18 to 19 of a three-class hero takes about 80 ms at most',()=>{
 const c=copy(saved['paladin6 ranger6 artificer6'].character),ctx=context(c);
 const p=L.begin(c,ctx);
 let n=0;
 // A new name is a new hero for the cache: the whole ledger is replayed.
 for(const [label,run,limit] of [['cold inspect',()=>L.inspect({...c,name:'x'+n++},ctx),160],['inspect',()=>L.inspect(c,ctx),80],['getChoices',()=>L.getChoices(c,p,ctx),80],['transition',()=>L.transition(c,p,ctx),80],['derive',()=>L.derive(c,ctx,ctx.baseExtras),80]]){
  run();run();
  const best=Math.min(...[0,1,2,3,4].map(()=>elapsed(run).ms));
  assert.ok(best<limit,label+': '+best.toFixed(1)+' ms');
 }
});
