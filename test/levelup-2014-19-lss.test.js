// Level-19 sheets of the 2014 edition: a clean merge from level 18, the mark, the text of an increase and the reading without a mark.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,advance}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules'),X=require('../lss-export'),I=require('../lss-import'),D=require('../levelup-data');
const config=require('../config.json');

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));
const values=v=>[v].flat().filter(x=>x!==undefined);
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const standard={strength:15,dexterity:14,constitution:13,intelligence:12,wisdom:10,charisma:8};
const at=(cls,sub,pins={},to=19)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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
const cards=out=>[...['prepared','book','slotless'].flatMap(key=>out.wrapper.spells[key]),...out.wrapper.spells.granted.map(g=>g.id)];
const lines=(text,key)=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
const sorted=v=>values(v).slice().sort();

const BY_MARK=[['barbarian','berserker'],['bard','lore'],['cleric','life'],['druid','moon'],['fighter','champion'],['fighter','eldritch-knight'],['monk','open-hand'],['paladin','devotion'],['ranger','gloom-stalker'],['rogue','arcane-trickster'],['sorcerer','storm'],['warlock','genie'],['wizard','chronurgy'],['artificer','battle-smith']];
const sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});

test('a level-19 sheet is restored whole by the mark and merges from level 18 without stale lines',()=>{
 for(const [cls,sub] of BY_MARK){
  const eighteen=at(cls,sub,{},18),nineteen=advance(eighteen,sub),next=exportOf(nineteen,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,19);assert.equal(next.data.proficiency,6,label);
  const found=read(next);assert.equal(found.restore?.entries?.length,18,label+': the mark was read');
  let back=found.character;
  while(back.level<19){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  assert.deepEqual(journal(back),journal(nineteen),label);
  const previous=exportOf(eighteen,{mark:true});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('text only: every class of level 19 is read and offered its levels back',()=>{
 for(const [cls,sub] of BY_MARK){
  const c=at(cls,sub),out=exportOf(c);
  assert.equal(read(out).character.lssImport.sourceLevel,19,cls+':'+sub);
  assert.equal(restore(c).length,18,cls+':'+sub);
 }
});

test('text only: the feat and the raised ability of level 19 are read from the sheet',()=>{
 for(const [cls,sub] of [['fighter','champion'],['wizard','evocation']]){
  const c=at(cls,sub,{19:{asi_mode:'feat',feat:'alert'}}),plans=restore(c),last=plans.at(-1);
  assert.equal(last.plan.to,19);assert.equal(last.plan.choices.asi_mode,'feat',cls);assert.equal(last.plan.choices.feat,'alert',cls);
 }
});

test('the card of a circle-4 spell learned by a third caster at 19 is on the sheet',()=>{
 const eighteen=at('fighter','eldritch-knight',{},18),ctx=I.advancementContext(eighteen,deps),p=L.begin(eighteen,ctx);
 const fourth=L.getChoices(eighteen,p,ctx).find(g=>g.id==='learn').options.map(o=>o.value).filter(id=>D.spells[id].level===4&&X.SPELL_IDS[id]);
 const c=advance(eighteen,'eldritch-knight',{learn:fourth[0]}),out=exportOf(c);
 assert.ok(cards(out).includes(X.SPELL_IDS[fourth[0]]),fourth[0]);
 assert.equal(out.data.spells['slots-4']?.value,1);
});
