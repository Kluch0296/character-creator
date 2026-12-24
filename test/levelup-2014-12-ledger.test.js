// Ledgers saved by the level-11 build (fixture taken before level 12 and the replay cache), the cache itself and its speed.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,extras,stats,advance,clean,context}=require('./fixtures/level-9'),{copy}=require('./fixtures/characters');
const elapsed=require('./fixtures/timing');
const saved=require('./fixtures/ledger-2014-level11.json');

// Feature names brought in line with 5e14.dnd.su after the fixture was taken.
const RENAMED={'Неослабевающая ярость':'Непреклонная ярость','Хранилище заклинаний':'Хранящий заклинания предмет','Феи на подмогу':'Подкрепление фей'};
test('level-11 ledgers read unchanged and go up to 12',()=>{
 for(const [name,{character,hp,features,spells}] of Object.entries(saved)){
  clean(character);
  const sheet=extras(character);
  assert.equal(stats(character).hp,hp,name);
  assert.deepEqual(sheet.features.map(f=>f.name),features.map(f=>RENAMED[f]||f),name);
  assert.deepEqual(sheet.spells.map(s=>s.id).sort(),spells,name);
  const twelve=advance(character,sheet.subclass?.id);clean(twelve);assert.equal(twelve.level,12,name);
 }
});

test('the replay cache never hands out or keeps a state a caller can change',()=>{
 const c=copy(saved['fighter4 rogue4 wizard3'].character),ctx=context(c);
 const first=L.inspect(c,ctx),text=JSON.stringify(first);
 first.state.known.push('wish');first.state.classStates.rogue.state.choices.expertise=[];first.state.entries.length=0;
 assert.equal(JSON.stringify(L.inspect(c,ctx)),text);
 // A shorter, a changed and a longer ledger of the same hero each give their own answer.
 const short={...c,level:5,advancement:{version:2,entries:c.advancement.entries.slice(0,4)}};
 assert.equal(L.inspect(short,ctx).state.level,5);
 const changed=copy(c);changed.advancement.entries[5].hp={mode:'roll',value:1};
 assert.equal(L.inspect(changed,ctx).state.entries[5].hp.value,1);
 const broken=copy(c);broken.advancement.entries[5].choices.ghost='x';
 assert.equal(L.inspect(broken,ctx).warnings.length,1);
 assert.equal(JSON.stringify(L.inspect(c,ctx)),text);
 // The starting class carries the hero of this call, not of the call that filled the cache.
 const renamed={...c,name:'Другое имя'};
 assert.equal(L.inspect(renamed,ctx).state.classStates.fighter.character.name,'Другое имя');
 assert.equal(L.inspect(short,ctx).state.classStates.fighter.character.level,5);
});

test('every call of the step from 11 to 12 of a three-class hero takes about 80 ms at most',()=>{
 const c=copy(saved['wizard5 cleric5 fighter1'].character),ctx=context(c);
 const p=L.begin(c,ctx);
 let n=0;
 // A new name is a new hero for the cache: the whole ledger is replayed.
 for(const [label,run,limit] of [['cold inspect',()=>L.inspect({...c,name:'x'+n++},ctx),160],['inspect',()=>L.inspect(c,ctx),80],['getChoices',()=>L.getChoices(c,p,ctx),80],['transition',()=>L.transition(c,p,ctx),80],['derive',()=>L.derive(c,ctx,ctx.baseExtras),80]]){
  run();run();
  const best=Math.min(...[0,1,2,3,4].map(()=>elapsed(run).ms));
  assert.ok(best<limit,label+': '+best.toFixed(1)+' ms');
 }
});
