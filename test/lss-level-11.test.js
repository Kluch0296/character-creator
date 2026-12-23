// Level-11 sheets of the 2014 edition: circle-6 cards, both import paths and a merge cycle from level 10 that leaves no stale lines.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,advance}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules'),X=require('../lss-export'),I=require('../lss-import');
const D=require('../levelup-data').spells,config=require('../config.json'),catalog=require('./fixtures/lss-catalog-2014-6-9.json');

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));
const values=v=>[v].flat().filter(x=>x!==undefined);
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const standard={strength:15,dexterity:14,constitution:13,intelligence:12,wisdom:10,charisma:8};
const at=(cls,sub,pins={},to=11)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
// SRD names lack the author of these three spells.
const ALIAS={'freezing-sphere':'otilukes-freezing-sphere','irresistible-dance':'ottos-irresistible-dance','instant-summons':'drawmijs-instant-summons'};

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
const cards=out=>[...['prepared','book','slotless'].flatMap(key=>out.wrapper.spells[key]),...out.wrapper.spells.granted.map(g=>g.id)];

test('circle 6: the card table is the SRD part of the official LSS catalogue',()=>{
 const sixth=catalog.filter(entry=>entry[2]===6);
 assert.equal(sixth.length,31);
 for(const [slug,id] of sixth){const ours=ALIAS[slug]||slug;assert.equal(D[ours]?.level,6,ours);assert.equal(X.SPELL_IDS[ours],id,ours);}
 assert.equal(Object.keys(X.SPELL_IDS).filter(id=>D[id]?.level===6).length,31);
});

test('circle 6 goes as cards with its slot and is read back with and without the mark',()=>{
 for(const [cls,sub,pins] of [['wizard','evocation',{11:{book_add:['disintegrate','chain-lightning']}}],['cleric','life',{}],['bard','lore',{11:{learn:['mass-suggestion']}}],['warlock','fiend',{11:{arcanum_6:'circle-of-death'}}]]){
  const c=at(cls,sub,pins),out=exportOf(c);
  const sixth=out.derived.spells.filter(s=>s.level===6&&X.SPELL_IDS[s.id]);
  assert.ok(sixth.length,cls+': no carded spell of circle 6');
  for(const spell of sixth)assert.ok(cards(out).includes(X.SPELL_IDS[spell.id]),cls+' '+spell.id);
  if(cls==='warlock'){
   assert.equal(out.data.spellsPact['slots-5'].value,3);assert.ok(!out.data.spells['slots-6']);
   assert.ok(out.wrapper.spells.slotless.includes(X.SPELL_IDS['circle-of-death']),'the arcanum takes no slot');
  }else assert.equal(out.data.spells['slots-6'].value,1,cls);
  assert.equal(out.data.info.level.value,11,cls);
  const bare=read(out);assert.equal(bare.character.lssImport.sourceLevel,11,cls);
  for(const spell of sixth)assert.ok(bare.character.lssImport.restore.spellIds.includes(spell.id),cls+' '+spell.id);
  assert.equal(read(exportOf(c,{mark:true})).restore?.entries?.length,10,cls+': the mark was read');
 }
});

test('text only: the picks of level 11 come back',()=>{
 for(const [cls,sub,key,pins] of [['warlock','fiend','arcanum_6',{11:{arcanum_6:'eyebite'}}],['ranger','hunter','hunter_multiattack',{11:{hunter_multiattack:'whirlwind-attack'}}],['monk','four-elements','discipline_11',{}],['monk','kensei','kensei_weapon_11',{}]]){
  const last=restore(at(cls,sub,pins)).at(-1);
  assert.deepEqual(values(last.plan.choices[key]),values(last.want.choices[key]),sub+' '+key);
 }
});

const BY_MARK=[['barbarian','berserker'],['bard','lore'],['cleric','life'],['druid','moon'],['fighter','champion'],['fighter','psi-warrior'],['monk','sun-soul'],['monk','four-elements'],['paladin','devotion'],['ranger','hunter'],['ranger','fey-wanderer'],['rogue','soulknife'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','battle-smith']];
test('a level-11 sheet of every class is restored whole by the mark and merges from level 10 without stale lines',()=>{
 const lines=(text,key)=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
 for(const [cls,sub] of BY_MARK){
  const ten=at(cls,sub,{},10),eleven=advance(ten,sub),next=exportOf(eleven,{mark:true}),label=cls+':'+sub;
  const found=read(next);assert.equal(found.restore?.entries?.length,10,label+': the mark was read');
  let back=found.character;
  while(back.level<11){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  const journal=c=>c.advancement.entries.map(({to,choices,hp})=>({to,choices,hp}));
  assert.deepEqual(journal(back),journal(eleven),label);
  const previous=exportOf(ten,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});
