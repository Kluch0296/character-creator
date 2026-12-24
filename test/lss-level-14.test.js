// Level-14 sheets of the 2014 edition: the level-14 picks on both import paths, the saves of Diamond Soul and a merge from level 13 that leaves no stale lines.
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
const at=(cls,sub,pins={},to=14)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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

// Picks of level 14 read from the text alone, each into its own level.
const RESTORED=[
 ['barbarian','totem-warrior',{6:{totem_aspect:'wolf'},14:{totem_attunement:'eagle'}},['totem_aspect@6','totem_attunement@14']],
 ['ranger','hunter',{6:{enemy_new:'dragons'},14:{enemy_14:'giants'}},['enemy_new@6','enemy_14@14']],
 ['ranger','hunter',{6:{enemy_new:'dragons'},14:{enemy_14:'humanoids',humanoids_14:['elves','dwarves']}},['enemy_14@14','humanoids_14@14']],
 ['bard','valor',{},['secrets_10@10','secrets_14@14']],
 ['artificer','armorer',{},['new_cantrip@14']]
];
test('text only: the level-14 picks come back, the two Magical Secrets of one line to their own levels',()=>{
 for(const [cls,sub,pins,wanted] of RESTORED){
  const c=at(cls,sub,pins),plans=restore(c);
  for(const key of wanted){
   const [id,level]=key.split('@'),found=plans.find(x=>x.want.to===Number(level));
   assert.deepEqual(values(found.plan.choices[id]).slice().sort(),values(found.want.choices[id]).slice().sort(),cls+':'+sub+' '+key);
  }
 }
});

test('text only: an artificer gets both later cantrips back, at 10 and at 14',()=>{
 const cantrips=restore(at('artificer','armorer')).filter(x=>x.want.to===10||x.want.to===14);
 const picked=key=>cantrips.map(x=>values(x[key].choices.new_cantrip)[0]).sort();
 assert.deepEqual(picked('plan'),picked('want'));
});

test('Diamond Soul:the export marks every saving throw',()=>{
 const saves=out=>Object.values(out.data.saves).map(x=>x.isProf);
 assert.deepEqual(saves(exportOf(at('monk','open-hand'))),[true,true,true,true,true,true]);
 assert.equal(saves(exportOf(at('monk','open-hand',{},13))).filter(Boolean).length,2);
});

const BY_MARK=[['barbarian','totem-warrior'],['barbarian','storm-herald'],['bard','lore'],['cleric','war'],['druid','dreams'],['fighter','eldritch-knight'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','storm'],['warlock','celestial'],['wizard','divination'],['artificer','armorer']];
test('a level-14 sheet is restored whole by the mark and merges from level 13 without stale lines',()=>{
 for(const [cls,sub] of BY_MARK){
  const thirteen=at(cls,sub,{},13),fourteen=advance(thirteen,sub),next=exportOf(fourteen,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,14);assert.equal(next.data.proficiency,5,label);
  const found=read(next);assert.equal(found.restore?.entries?.length,13,label+': the mark was read');
  let back=found.character;
  while(back.level<14){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  assert.deepEqual(journal(back),journal(fourteen),label);
  const previous=exportOf(thirteen,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('text only: every class of level 14 is read and offered its levels back',()=>{
 for(const [cls,sub] of BY_MARK){
  const c=at(cls,sub,{}),out=exportOf(c);
  assert.equal(read(out).character.lssImport.sourceLevel,14,cls+':'+sub);
  assert.equal(restore(c).length,13,cls+':'+sub);
 }
});

test('Alter Self of a Moon druid takes no slot on the LSS sheet',()=>{
 const spells=exportOf(at('druid','moon',{},14)).wrapper.spells;
 assert.ok(spells.slotless.includes(X.SPELL_IDS['alter-self']));
});
