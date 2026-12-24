// Level-13 sheets of the 2014 edition: circle-7 cards, the circle-7 arcanum, both import paths and a merge from level 12 that leaves no stale lines.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,advance}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules'),X=require('../lss-export'),I=require('../lss-import');
const config=require('../config.json'),catalog=require('./fixtures/lss-catalog-2014-6-9.json'),D=require('../levelup-data').spells;

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));
const values=v=>[v].flat().filter(x=>x!==undefined);
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const standard={strength:15,dexterity:14,constitution:13,intelligence:12,wisdom:10,charisma:8};
const at=(cls,sub,pins={},to=13)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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

test('circle 7: the card table is the SRD part of the official LSS catalogue',()=>{
 const seventh=catalog.filter(entry=>entry[2]===7);
 assert.equal(seventh.length,20);
 for(const [slug,id] of seventh){const ours=ALIAS[slug]||slug;assert.equal(D[ours]?.level,7,ours);assert.equal(X.SPELL_IDS[ours],id,ours);}
 assert.equal(Object.keys(X.SPELL_IDS).filter(id=>D[id]?.level===7).length,20);
});

const PICKS=[['wizard','evocation',{13:{book_add:['finger-of-death','forcecage']}}],['cleric','life',{13:{prepared:undefined}}],['bard','lore',{13:{learn:['etherealness']}}],['sorcerer','draconic',{13:{learn:['teleport']}}],['warlock','fiend',{13:{arcanum_7:'forcecage'}}]];
test('circle 7 goes as cards with its slot and is read back with and without the mark',()=>{
 for(const [cls,sub,pins] of PICKS){
  const clean13=Object.fromEntries(Object.entries(pins).map(([level,x])=>[level,Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined))]));
  const c=at(cls,sub,clean13),out=exportOf(c);
  const top=out.derived.spells.filter(s=>s.level===7&&X.SPELL_IDS[s.id]);
  if(cls!=='cleric')assert.ok(top.length,cls+': no carded spell of circle 7');
  for(const spell of top)assert.ok(cards(out).includes(X.SPELL_IDS[spell.id]),cls+' '+spell.id);
  if(cls==='warlock'){
   assert.equal(out.data.spellsPact['slots-5'].value,3);assert.ok(!out.data.spells['slots-7']);
   assert.ok(out.wrapper.spells.slotless.includes(X.SPELL_IDS.forcecage),'the arcanum takes no slot');
  }else assert.equal(out.data.spells['slots-7'].value,1,cls);
  const marked=read(exportOf(c,{mark:true}));assert.deepEqual(marked.restore.entries.at(-1).choices,c.advancement.entries.at(-1).choices,cls+': mark');
  const restored=read(out).character.lssImport.restore;
  for(const spell of top)assert.ok([...restored.spellIds||[],...restored.grantedIds||[]].includes(spell.id),cls+': text keeps '+spell.id);
 }
});

test('text only: both arcana come back to their own levels',()=>{
 const c=at('warlock','fiend',{11:{arcanum_6:'eyebite'},13:{arcanum_7:'forcecage'}});
 const plans=restore(c);
 const six=plans.find(x=>x.want.to===11).plan.choices,seven=plans.find(x=>x.want.to===13).plan.choices;
 assert.deepEqual(values(six.arcanum_6),['eyebite']);assert.deepEqual(values(seven.arcanum_7),['forcecage']);
});

test('text only: a fighter and a rogue of level 13 are offered back their level picks',()=>{
 for(const [cls,sub] of [['rogue','soulknife'],['rogue','phantom'],['rogue','inquisitive'],['paladin','vengeance'],['rogue','inquisitive'],['monk','four-elements'],['fighter','champion']]){
  const c=at(cls,sub,{}),out=exportOf(c);
  assert.equal(out.data.info.level.value,13);assert.equal(out.data.proficiency,5,cls+':'+sub);
  assert.equal(read(out).character.lssImport.sourceLevel,13,cls+':'+sub);
  assert.equal(restore(c).length,12);
 }
});

const BY_MARK=[['barbarian','berserker'],['bard','lore'],['cleric','life'],['druid','moon'],['fighter','champion'],['fighter','psi-warrior'],['monk','sun-soul'],['monk','four-elements'],['paladin','devotion'],['ranger','hunter'],['ranger','fey-wanderer'],['rogue','soulknife'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','battle-smith']];
test('a level-13 sheet of every class is restored whole by the mark and merges from level 12 without stale lines',()=>{
 const lines=(text,key)=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
 for(const [cls,sub] of BY_MARK){
  const twelve=at(cls,sub,{},12),thirteen=advance(twelve,sub),next=exportOf(thirteen,{mark:true}),label=cls+':'+sub;
  const found=read(next);assert.equal(found.restore?.entries?.length,12,label+': the mark was read');
  let back=found.character;
  while(back.level<13){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
    assert.deepEqual(journal(back),journal(thirteen),label);
  const previous=exportOf(twelve,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('an invocation swapped away at level 13 leaves no attack line behind after a merge',()=>{
 const twelve=at('warlock','fiend',{2:{invocations:['armor-of-shadows','mask-of-many-faces']}},12),thirteen=advance(twelve,'fiend',{invocation_remove:'armor-of-shadows'});
 const name=L.label('armor-of-shadows'),next=exportOf(thirteen,{mark:true}),previous=exportOf(twelve,{mark:true});
 const body=data=>JSON.stringify(JSON.parse(data).text);
 assert.ok(body(previous.wrapper.data).includes(name),'level 12 names the invocation');
 const merged=X.mergeLssExport([clone(next.wrapper)],{...previous.wrapper,data:JSON.parse(previous.wrapper.data)});
 assert.ok(!body(merged[0].data).includes(name),body(merged[0].data));
});
