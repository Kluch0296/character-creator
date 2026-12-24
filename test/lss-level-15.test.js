// Level-15 sheets of the 2014 edition: circle-8 cards, the level-15 picks on both import paths and a merge from level 14 that leaves no stale lines.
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
const at=(cls,sub,pins={},to=15)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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

// Picks of level 15 read from the text alone, each into its own level.
const RESTORED=[
 ['fighter','battle-master',{},['maneuvers_15@15']],
 ['fighter','arcane-archer',{},['arcane_shot_15@15']],
 ['fighter','rune-knight',{},['rune_15@15']],
 ['ranger','hunter',{15:{superior_defense:'uncanny-dodge'}},['superior_defense@15']],
 ['warlock','fiend',{15:{arcanum_8:'power-word-stun',invocation_new:'witch-sight'}},['arcanum_8@15','invocation_new@15']]
];
test('text only: the level-15 picks come back',()=>{
 for(const [cls,sub,pins,wanted] of RESTORED){
  const plans=restore(at(cls,sub,pins));
  for(const key of wanted){
   const [id,level]=key.split('@'),found=plans.find(x=>x.want.to===Number(level));
   assert.deepEqual(values(found.plan.choices[id]).slice().sort(),values(found.want.choices[id]).slice().sort(),cls+':'+sub+' '+key);
  }
 }
});

const picked=(plans,pattern)=>plans.flatMap(({want,plan})=>Object.keys(want.choices).filter(id=>pattern.test(id)).map(id=>({id:id+'@'+want.to,want:values(want.choices[id]).slice().sort(),got:values(plan.choices[id]).slice().sort()})));
test('text only: favoured-enemy languages and artificer infusions come back',()=>{
 for(const [cls,sub,pattern] of [['ranger','hunter',/enemy_language/],['artificer','alchemist',/(^|:)(infusions|infusion_new)$/]]){
  const found=picked(restore(at(cls,sub)),pattern);
  assert.ok(found.length,cls);
  // The sheet lists all of them together, so only the whole set is certain, not the level of each.
  const all=key=>found.flatMap(x=>x[key]).sort();
  assert.deepEqual(all('got'),all('want'),cls+': '+JSON.stringify(found));
 }
});

test('circle-8 spells that LSS has go out as cards',()=>{
 const out=exportOf(at('sorcerer','draconic',{15:{learn:'earthquake'}}));
 assert.ok(cards(out).includes(X.SPELL_IDS.earthquake));
 assert.equal(catalog.find(([slug])=>slug==='earthquake')[1],X.SPELL_IDS.earthquake);
 const lock=exportOf(at('warlock','fiend',{15:{arcanum_8:'power-word-stun'}}));
 assert.ok(lock.wrapper.spells.slotless.includes(X.SPELL_IDS['power-word-stun']));
});

test('Slippery Mind: the export marks the Wisdom save',()=>{
 assert.equal(exportOf(at('rogue','thief')).data.saves.wis.isProf,true);
 assert.equal(exportOf(at('rogue','thief',{},14)).data.saves.wis.isProf,false);
});

test('a replaced Magical Secrets spell is not left in the feature line',()=>{
 const fourteen=at('bard','lore',{},14),secret=fourteen.advancement.entries.find(e=>e.to===10).choices.secrets_10[0];
 const out=exportOf(advance(fourteen,'lore',{spell_remove:secret}));
 const line=Object.values(out.data.text).flatMap(v=>(v.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''))).filter(x=>x.startsWith('Тайны магии'));
 assert.ok(line.length);
 for(const x of line)assert.ok(!x.includes(L.label(secret)),x);
});

const BY_MARK=[['barbarian','storm-herald'],['bard','lore'],['cleric','war'],['druid','moon'],['fighter','battle-master'],['monk','open-hand'],['paladin','ancients'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','divination'],['artificer','alchemist']];
test('a level-15 sheet is restored whole by the mark and merges from level 14 without stale lines',()=>{
 for(const [cls,sub] of BY_MARK){
  const fourteen=at(cls,sub,{},14),fifteen=advance(fourteen,sub),next=exportOf(fifteen,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,15);assert.equal(next.data.proficiency,5,label);
  const found=read(next);assert.equal(found.restore?.entries?.length,14,label+': the mark was read');
  let back=found.character;
  while(back.level<15){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  assert.deepEqual(journal(back),journal(fifteen),label);
  const previous=exportOf(fourteen,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('text only: every class of level 15 is read and offered its levels back',()=>{
 for(const [cls,sub] of BY_MARK){
  const c=at(cls,sub,{}),out=exportOf(c);
  assert.equal(read(out).character.lssImport.sourceLevel,15,cls+':'+sub);
  assert.equal(restore(c).length,14,cls+':'+sub);
 }
});
