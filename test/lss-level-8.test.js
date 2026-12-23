// Level 8 sheets: the export, a sheet read without the creator's mark, and a merge cycle that leaves no stale lines.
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
const at=(cls,sub,pins={},to=8,overrides={})=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard',...overrides});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};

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
const picks=/(^|:)(maneuvers_new|arcane_shot_new|rune_new|discipline_new|totem_aspect|defensive_tactics|enemy_new|humanoids_new|terrain_new|expertise|kensei_weapon|magical_secrets|invocation_new)$/;
// Every later pick named by one line of the sheet is restored at its level.
function restoresPicks(cls,sub,expected,pins){
 const {plans}=restore(at(cls,sub,pins));const seen=[];
 for(const {want,plan} of plans)for(const [key,value] of Object.entries(want.choices))if(picks.test(key)&&expected.includes(key+'@'+want.to)){
  assert.deepEqual(values(plan.choices[key]).sort(),values(value).sort(),sub+' '+key+' at '+want.to);seen.push(key+'@'+want.to);
 }
 assert.deepEqual(seen.sort(),[...expected].sort(),sub);
}

test('text only: manoeuvres, shots and runes of level 7 come back from their lines',()=>{
 restoresPicks('fighter','battle-master',['maneuvers_new@7']);
 restoresPicks('fighter','arcane-archer',['arcane_shot_new@7']);
 restoresPicks('fighter','rune-knight',['rune_new@7']);
});

test('text only: totem aspect, favoured enemy and terrain, tactics, disciplines, weapon, secrets, expertise and the later invocation',()=>{
 restoresPicks('barbarian','totem-warrior',['totem_aspect@6']);
 restoresPicks('ranger','hunter',['enemy_new@6','terrain_new@6','defensive_tactics@7']);
 restoresPicks('ranger','hunter',['enemy_new@6','humanoids_new@6'],{6:{enemy_new:'humanoids',humanoids_new:['elves','dwarves']}});
 restoresPicks('monk','four-elements',['discipline_new@6']);
 restoresPicks('monk','kensei',['kensei_weapon@6']);
 restoresPicks('rogue','thief',['expertise@6']);
 restoresPicks('bard','lore',['magical_secrets@6']);
 restoresPicks('warlock','fiend',['invocation_new@7']);
});

const plus2=id=>({asi_mode:'plus2',asi_ability:id});
const feat=(id,extra={})=>({asi_mode:'feat',feat:id,...extra});
function restoresImprovements(pins){
 const original=at('fighter','champion',pins);
 const {plans}=restore(original);
 for(const {want,plan} of plans)for(const key of ['asi_mode','asi_ability','feat','feat_ability'])
  if(want.choices[key]!==undefined)assert.deepEqual(values(plan.choices[key]).sort(),values(want.choices[key]).sort(),key+' at '+want.to);
}

test('text only: three increases come back in their order',()=>{
 restoresImprovements({4:plus2('strength'),6:plus2('constitution'),8:{asi_mode:'plus1x2',asi_ability:['dexterity','wisdom']}});
 restoresImprovements({4:plus2('constitution'),6:plus2('constitution'),8:plus2('dexterity')});
});

test('text only: feats that raise a score keep their own ability and stand in level order among increases',()=>{
 restoresImprovements({4:feat('resilient',{feat_ability:'wisdom'}),6:feat('athlete',{feat_ability:'dexterity'}),8:plus2('strength')});
 restoresImprovements({4:feat('athlete',{feat_ability:'strength'}),6:plus2('constitution'),8:feat('resilient',{feat_ability:'charisma'})});
 restoresImprovements({4:plus2('strength'),6:feat('actor'),8:feat('athlete',{feat_ability:'dexterity'})});
 // A feat without a raised score at level 4 leaves the increase of level 6 to level 6.
 const {plans}=restore(at('fighter','champion',{4:feat('alert'),6:plus2('constitution'),8:feat('athlete',{feat_ability:'dexterity'})}));
 const later=plans.find(x=>x.want.to===6).plan.choices;assert.equal(later.asi_mode,'plus2');assert.deepEqual(values(later.asi_ability),['constitution']);
});

test('the sheet of a level-8 cleric names the strike or the spellcasting bonus and keeps the scores',()=>{
 for(const [sub,name] of [['life','Божественный удар'],['light','Мощное колдовство']]){
  const c=at('cleric',sub,{4:plus2('wisdom'),8:plus2('wisdom')}),out=exportOf(c,{mark:true});
  assert.equal(out.data.info.level.value,8);assert.equal(out.data.proficiency,3);
  assert.ok(out.wrapper.data.includes(name),sub);assert.equal(out.data.stats.wis.score,out.stats.abilities.wisdom);
  const snapshot=I.recognize(I.readLssFile(out.text).entries[0],deps);
  assert.equal(snapshot.character.abilities.wisdom,c.abilities.wisdom,'the mark restores the creation scores');
 }
});

test('merge cycle from level 7 to 8 leaves no stale line and repeats without growth',()=>{
 for(const [cls,sub,pins] of [['cleric','life'],['cleric','light'],['cleric','war',{8:{'variant_blessed-strikes':'yes'}}],['druid','moon'],['ranger','hunter'],['fighter','champion',{8:plus2('dexterity')}]]){
  const seven=at(cls,sub,pins,7),eight=advance(seven,sub,pins?.[8]||{});
  const previous=exportOf(seven,{mark:true}),next=exportOf(eight,{mark:true});
  const sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous));
  assert.ok(!merged[0].data.includes(X.MERGE_MARKER),cls+' '+sub);
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,JSON.parse(merged[0].data).text,cls+' '+sub);
 }
});
