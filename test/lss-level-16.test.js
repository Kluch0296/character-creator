// Level-16 sheets of the 2014 edition: invocations and runes read from the text, six increases, and a merge from level 15 without stale lines.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,advance}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules'),X=require('../lss-export'),I=require('../lss-import');
const config=require('../config.json');

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));
const values=v=>[v].flat().filter(x=>x!==undefined);
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const standard={strength:15,dexterity:14,constitution:13,intelligence:12,wisdom:10,charisma:8};
const at=(cls,sub,pins={},to=16)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
function exportOf(c,{mark=false}={}){
 const ctx=I.advancementContext(c,deps),derived=L.derive(c,ctx,ctx.baseExtras),stats=R.derivedStats(c,derived);
 const page=id=>config.pages.find(p=>p.id===id);
 const subField=O.getChoices(c,ctx).find(g=>['creation_domain','creation_origin','creation_patron'].includes(g.id));
 const labels={class:page('class').elements[0].options.find(o=>o.value===c.class)?.label,race:page('race').options.find(o=>o.value===c.race)?.label,
  background:page('background').options.find(o=>o.value===c.background)?.label,
  subclass:derived.subclass?.label||subField?.options.find(o=>o.value===c[subField.id])?.label};
 const wrapper=clone(X.buildLssExport(c,labels,stats,derived)[0]);
 wrapper.disabledBlocks._id='6acff6dd4ee5a75e133287c9';
 const data=JSON.parse(wrapper.data);if(!mark)delete data.creatorSnapshot;wrapper.data=JSON.stringify(data);
 return {text:JSON.stringify([wrapper]),data,derived,wrapper};
}
const read=out=>I.recognize(I.readLssFile(out.text).entries[0],deps);
// Creation answers come from the original hero; only the level picks are under test.
function restore(original){
 const base=read(exportOf(original)).character;
 let c={...base};for(const [key,value] of Object.entries(original))if(!['advancement','level','lssImport'].includes(key))c[key]=clone(value);
 const plans=[];
 for(const want of original.advancement.entries){
  plans.push({want,plan:I.buildRestorePlan(c,I.advancementContext(c,deps),deps,c.lssImport.restore)});
  c={...c,level:want.to,advancement:{version:2,entries:[...(c.advancement?.entries||[]),clone(want)]}};
 }
 return plans;
}

const journal=c=>c.advancement.entries.map(({to,choices,hp})=>({to,choices,hp}));
const ALIAS={'arcane-sword':'mordenkainens-sword','magnificent-mansion':'mordenkainens-magnificent-mansion'};
const cards=out=>[...['prepared','book','slotless'].flatMap(key=>out.wrapper.spells[key]),...out.wrapper.spells.granted.map(g=>g.id)];

const lines=(text,key)=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
const up=(mode,...ids)=>({asi_mode:mode,asi_ability:mode==='plus2'?ids[0]:ids});

test('text only: invocations of every level come back, also the one of level 12',()=>{
 for(const pins of [{},{12:{invocation_new:'witch-sight'}}].slice(0,1).concat({12:{invocation_new:'lifedrinker'},3:{pact:'blade'},15:{invocation_new:'witch-sight'}})){
  const c=at('warlock','fiend',pins),plans=restore(c);
  for(const {want,plan} of plans)for(const id of ['invocation_new','invocations'])if(want.choices[id])assert.deepEqual(values(plan.choices[id]).slice().sort(),values(want.choices[id]).slice().sort(),id+'@'+want.to);
 }
});

test('text only: six increases of a fighter and five of a rogue keep the final scores',()=>{
 for(const [cls,sub,pins] of [
  ['fighter','champion',{4:up('plus1x2','strength','constitution'),6:up('plus2','strength'),8:up('plus1x2','dexterity','wisdom'),12:up('plus2','constitution'),14:up('plus1x2','intelligence','charisma'),16:up('plus2','dexterity')}],
  ['rogue','thief',{4:up('plus2','dexterity'),8:up('plus1x2','strength','wisdom'),10:up('plus2','constitution'),12:up('plus1x2','intelligence','charisma'),16:up('plus2','intelligence')}]]){
  const c=at(cls,sub,pins);
  assert.equal(read(exportOf(c)).character.lssImport.restore.asiList.length,Object.keys(pins).length,cls);
  for(const {want,plan} of restore(c))for(const id of ['asi_mode','asi_ability'])if(want.choices[id])assert.deepEqual(values(plan.choices[id]).slice().sort(),values(want.choices[id]).slice().sort(),cls+' '+id+'@'+want.to);
 }
});

test('a rune swapped at level 16 is restored by the mark, and its old name leaves the merged sheet',()=>{
 const fifteen=at('fighter','rune-knight',{},15),ctx=I.advancementContext(fifteen,deps);
 const runes=L.inspect(fifteen,ctx).state.choices.runes;
 const fresh=L.getChoices(fifteen,{...L.begin(fifteen,ctx),choices:{rune_remove:runes[0]}},ctx).find(g=>g.id==='rune_add').options[0].value;
 const sixteen=advance(fifteen,'rune-knight',{rune_remove:runes[0],rune_add:fresh}),next=exportOf(sixteen,{mark:true});
 let back=read(next).character;
 while(back.level<16){const at16=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,at16,deps),at16);}
 assert.deepEqual(journal(back),journal(sixteen));
 const previous=exportOf(fifteen,{mark:true});
 const merged=X.mergeLssExport([clone(next.wrapper)],{...previous.wrapper,data:JSON.parse(previous.wrapper.data)});
 const all=Object.values(JSON.parse(merged[0].data).text).flatMap(v=>(v.value.data.content||[]).map(p=>(p.content||[]).map(x=>x.text).join(''))).join('\n');
 assert.ok(!all.includes(L.label(runes[0])),runes[0]+' is gone');assert.ok(all.includes(L.label(fresh)),fresh);
});

const BY_MARK=[['barbarian','storm-herald'],['bard','lore'],['cleric','war'],['druid','moon'],['fighter','battle-master'],['fighter','rune-knight'],['monk','open-hand'],['paladin','ancients'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','divination'],['artificer','alchemist']];
test('a level-16 sheet is restored whole by the mark and merges from level 15 without stale lines',()=>{
 for(const [cls,sub] of BY_MARK){
  const fifteen=at(cls,sub,{},15),sixteen=advance(fifteen,sub),next=exportOf(sixteen,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,16);assert.equal(next.data.proficiency,5,label);
  const found=read(next);assert.equal(found.restore?.entries?.length,15,label+': the mark was read');
  let back=found.character;
  while(back.level<16){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  assert.deepEqual(journal(back),journal(sixteen),label);
  const previous=exportOf(fifteen,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('text only: every class of level 16 is read and offered its levels back',()=>{
 for(const [cls,sub] of BY_MARK){
  const c=at(cls,sub,{}),out=exportOf(c);
  assert.equal(read(out).character.lssImport.sourceLevel,16,cls+':'+sub);
  assert.equal(restore(c).length,15,cls+':'+sub);
 }
});
