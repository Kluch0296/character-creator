// Level 20 of the 2014 edition in LSS: the marked cycle, the merge of a level-19 sheet and the reading of a sheet without the mark.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,context,advance,extras,stats,fill}=require('./fixtures/level-9');
const R=require('../rules'),O=require('../creation-options'),X=require('../lss-export'),I=require('../lss-import');
const config=require('../config.json');
const saved=require('./fixtures/ledger-2014-level19.json');
const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));
function exportOf(c,mark){const ctx=I.advancementContext(c,deps),derived=L.derive(c,ctx,ctx.baseExtras),stats=R.derivedStats(c,derived);const page=id=>config.pages.find(p=>p.id===id);
 const subField=O.getChoices(c,ctx).find(g=>['creation_domain','creation_origin','creation_patron'].includes(g.id));
 const labels={class:page('class').elements[0].options.find(o=>o.value===c.class)?.label,race:page('race').options.find(o=>o.value===c.race)?.label,background:page('background').options.find(o=>o.value===c.background)?.label,subclass:derived.subclass?.label||subField?.options.find(o=>o.value===c[subField.id])?.label};
 const wrapper=clone(X.buildLssExport(c,labels,stats,derived)[0]);wrapper.disabledBlocks._id='6acff6dd4ee5a75e133287c9';const data=JSON.parse(wrapper.data);if(!mark)delete data.creatorSnapshot;wrapper.data=JSON.stringify(data);return {text:JSON.stringify([wrapper]),wrapper,derived};}
const read=o=>I.recognize(I.readLssFile(o.text).entries[0],deps);
function restoreFull(original){
 const base=read(exportOf(original)).character;
 let c={...base};for(const [k,v] of Object.entries(original))if(!['advancement','level','lssImport'].includes(k))c[k]=clone(v);
 for(const want of original.advancement.entries){
  const plan=I.buildRestorePlan(c,I.advancementContext(c,deps),deps,c.lssImport.restore);
  // the player picks the class taken at this level and fills what the plan left open
  let p=plan;const cls=want.classId||original.class;
  if(cls!==p.classId){p=L.selectClass(c,p,cls,context(c));}
  if(want.choices.subclass)p.choices.subclass=want.choices.subclass;
  for(let n=0;n<6;n++){const gs=L.getChoices(c,p,context(c));for(const g of gs){const sel=[p.choices[g.id]].flat().filter(x=>x!==undefined&&g.options.some(o=>o.value===x));for(const o of g.options){if(sel.length>=g.count)break;if(!sel.includes(o.value))sel.push(o.value);}p.choices[g.id]=g.count===1?sel[0]:sel.slice(0,g.count);}for(const k of Object.keys(p.choices))if(!gs.some(g=>g.id===k))delete p.choices[k];}
  c=L.commit(c,p,context(c));
 }
 return c;
}
const flat=node=>typeof node==='string'?node:node?.text??(node?.content||[]).map(flat).join('');
const paragraphs=block=>(block?.value?.data?.content||[]).map(flat);
const sheetOf=wrapper=>JSON.parse(wrapper.data);
const spellIds=c=>extras(c).spells.map(s=>s.id+'/'+(s.status||'')).sort();
const names=c=>extras(c).features.map(f=>f.name).sort();

test('a level-20 sheet is read back to the creation scores, with and without the mark',()=>{
 for(const name of ['barbarian zealot 14','wizard evocation 14','fighter champion 14']){
  const c=advance(saved[name].character,extras(saved[name].character).subclass.id);
  for(const mark of [true,false]){
   const result=read(exportOf(c,mark));
   assert.equal(result.character.class,c.class,name);
   assert.deepEqual(result.character.abilities,c.abilities,name+' mark '+mark);
  }
 }
});

test('a sheet without the mark restores a level-20 hero: abilities, spells and features',()=>{
 for(const name of ['barbarian zealot 14','wizard evocation 14']){
  const c=advance(saved[name].character,extras(saved[name].character).subclass.id),back=restoreFull(c);
  assert.equal(back.level,20,name);
  assert.deepEqual(stats(back).abilities,stats(c).abilities,name);
  assert.deepEqual(spellIds(back),spellIds(c),name);
  assert.deepEqual(names(back),names(c),name);
  if(c.class==='wizard')assert.deepEqual(back.advancement.entries.at(-1).choices.signature_spells.slice().sort(),c.advancement.entries.at(-1).choices.signature_spells.slice().sort(),'signature spells come from their own line');
 }
});

test('merging a level-19 sheet into level 20 leaves no line of the old level',()=>{
 for(const name of ['barbarian zealot 14','druid moon 14','fighter champion 14','wizard evocation 14','barbarian16 fighter3']){
  const before=saved[name].character,after=advance(before,extras(before).subclass?.id);
  const old=exportOf(before,true),next=exportOf(after,true);
  const [merged]=X.mergeLssExport([next.wrapper],old.wrapper,{baseline:{ac:sheetOf(old.wrapper).vitality.ac.value,speed:sheetOf(old.wrapper).vitality.speed.value}});
  for(const key of ['prof','traits','attacks']){
   const fresh=paragraphs(sheetOf(next.wrapper).text[key]);
   assert.deepEqual(paragraphs(sheetOf(merged).text[key]).filter(line=>!fresh.includes(line)),[],name+' '+key);
  }
 }
});

test('a sheet above level 20 is refused',()=>{
 const out=exportOf(saved['fighter champion 14'].character,false),sheet=sheetOf(out.wrapper);
 sheet.info.level.value=21;out.wrapper.data=JSON.stringify(sheet);
 const entry=I.readLssFile(JSON.stringify([out.wrapper])).entries[0];
 assert.equal(entry.support.code,'level_unsupported');assert.match(entry.support.message,/выше 20-го уровня персонажей не бывает/);
});

test('signature spells learnt into the book come back from a sheet without the mark',()=>{
 const before=saved['wizard evocation 14'].character,added=['fireball','fly'];
 let p=L.begin(before,context(before));fill(before,p,{book_add:added});fill(before,p,{book_add:added,signature_spells:added});
 const c=L.commit(before,p,context(before));
 const imported=read(exportOf(c,false)).character;
 let hero={...imported};for(const [key,value] of Object.entries(c))if(!['advancement','level','lssImport'].includes(key))hero[key]=clone(value);
 for(const want of c.advancement.entries){
  const plan=I.buildRestorePlan(hero,I.advancementContext(hero,deps),deps,hero.lssImport.restore);
  if(want===c.advancement.entries.at(-1)){
   for(const key of ['signature_spells','book_add'])assert.deepEqual([plan.choices[key]].flat().sort(),added,key);
   break;
  }
  const next={...plan,choices:clone(want.choices),hp:clone(want.hp)};
  hero=L.commit(hero,next,context(hero));
 }
});
