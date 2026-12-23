// Level-10 sheets: restored whole by the mark, read without it, and a merge cycle from level 9 that leaves no stale lines.
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,advance,extras}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules'),X=require('../lss-export'),I=require('../lss-import');
const config=require('../config.json');

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));
const values=v=>[v].flat().filter(x=>x!==undefined);
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const standard={strength:15,dexterity:14,constitution:13,intelligence:12,wisdom:10,charisma:8};
const at=(cls,sub,pins={},to=10,overrides={})=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard',...overrides});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};

function exportOf(c,{mark=false}={}){
 const ctx=I.advancementContext(c,deps),derived=L.derive(c,ctx,ctx.baseExtras),stats=R.derivedStats(c,derived);
 const page=id=>config.pages.find(p=>p.id===id);
 const race=page('race').options.find(o=>o.value===c.race);
 const subField=O.getChoices(c,ctx).find(g=>['creation_domain','creation_origin','creation_patron'].includes(g.id));
 const labels={class:page('class').elements[0].options.find(o=>o.value===c.class)?.label,race:race?.label,
  background:page('background').options.find(o=>o.value===c.background)?.label,
  subclass:derived.subclass?.label||subField?.options.find(o=>o.value===c[subField.id])?.label};
 const wrapper=clone(X.buildLssExport(c,labels,stats,derived)[0]);
 wrapper.disabledBlocks._id='6acff6dd4ee5a75e133287c9';
 const data=JSON.parse(wrapper.data);if(!mark)delete data.creatorSnapshot;wrapper.data=JSON.stringify(data);
 return {text:JSON.stringify([wrapper]),data,stats,derived,wrapper};
}

// Creation answers come from the original hero; only the level picks are under test.
function restore(original){
 const entry=I.readLssFile(exportOf(original).text).entries[0];assert.equal(entry.support.ok,true,entry.support.message);assert.equal(entry.level,original.level);
 const result=I.recognize(entry,deps),base=result.character;
 let c={...base};for(const [key,value] of Object.entries(original))if(!['advancement','level','lssImport'].includes(key))c[key]=clone(value);
 const plans=[];
 for(const want of original.advancement.entries){
  const plan=I.buildRestorePlan(c,I.advancementContext(c,deps),deps,c.lssImport.restore);
  plans.push({want,plan});
  c={...c,level:want.to,advancement:{version:2,entries:[...(c.advancement?.entries||[]),clone(want)]}};
 }
 return {result,plans};
}
const picks=/(^|:)(maneuvers_new|maneuvers_10|arcane_shot_new|arcane_shot_10|rune_new|rune_10|metamagic_10|secrets_10|style_10|terrain_10|primal_skill_10|expertise)$/;
// Every later pick named by one line of the sheet is restored at its level.
function restoresPicks(cls,sub,expected,pins){
 const {plans}=restore(at(cls,sub,pins));const seen=[];
 for(const {want,plan} of plans)for(const [key,value] of Object.entries(want.choices))if(picks.test(key)&&expected.includes(key+'@'+want.to)){
  assert.deepEqual(values(plan.choices[key]).sort(),values(value).sort(),sub+' '+key+' at '+want.to);seen.push(key+'@'+want.to);
 }
 assert.deepEqual(seen.sort(),[...expected].sort(),sub);
}

test('text only: picks of level 10 come back, also where level 7 wrote on the same line',()=>{
 restoresPicks('fighter','battle-master',['maneuvers_new@7','maneuvers_10@10']);
 restoresPicks('fighter','arcane-archer',['arcane_shot_new@7','arcane_shot_10@10']);
 restoresPicks('fighter','rune-knight',['rune_new@7','rune_10@10']);
 restoresPicks('fighter','champion',['style_10@10']);
});

test('text only: metamagic, secrets, expertise of both levels, terrain and the second skill of Primal Knowledge',()=>{
 restoresPicks('sorcerer','wild',['metamagic_10@10']);
 restoresPicks('bard','valor',['expertise@3','expertise@10','secrets_10@10']);
 restoresPicks('bard','lore',['secrets_10@10'],{10:{secrets_10:['fireball','eldritch-blast'],spell_remove:'none'}});
 restoresPicks('ranger','hunter',['terrain_10@10']);
 restoresPicks('barbarian','berserker',['primal_skill_10@10'],{3:{'variant_primal-knowledge':'yes'}});
});

const BY_MARK=[['barbarian','storm-herald'],['bard','lore'],['cleric','life'],['druid','stars'],['fighter','champion'],['fighter','rune-knight'],['monk','kensei'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fathomless'],['wizard','transmutation'],['artificer','battle-smith']];
test('a level-10 sheet of every class is restored whole by the mark and merges from level 9 without stale lines',()=>{
 const lines=(text,key)=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
 for(const [cls,sub] of BY_MARK){
  const nine=at(cls,sub,{},9),ten=advance(nine,sub),next=exportOf(ten,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,10,label);
  const found=I.recognize(I.readLssFile(next.text).entries[0],deps);
  assert.equal(found.restore?.entries?.length,9,label+': the mark was read');
  let back=found.character;
  while(back.level<10){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  const journal=c=>c.advancement.entries.map(({to,choices,hp})=>({to,choices,hp}));
  assert.deepEqual(journal(back),journal(ten),label);
  const previous=exportOf(nine,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});
