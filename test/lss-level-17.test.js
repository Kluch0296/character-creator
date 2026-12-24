// Level-17 sheets of the 2014 edition: circle-9 cards, the four Arcana, the new picks read from the text and a merge from level 16.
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
const at=(cls,sub,pins={},to=17)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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

test('every circle-9 spell of the LSS snapshot has its card id',()=>{
 const nine=require('./fixtures/lss-catalog-2014-6-9.json').filter(row=>row[2]===9);
 assert.equal(nine.length,15);
 for(const [id,hex] of nine){assert.ok(D.spells[id],id);assert.equal(X.SPELL_IDS[id],hex,id);}
});

test('a circle-9 spell is exported as a card with a ninth-circle slot; an Arcanum lies among the slotless ones',()=>{
 const wizard=exportOf(at('wizard','evocation',{17:{book_add:['wish','meteor-swarm']}}));
 assert.ok(cards(wizard).includes(X.SPELL_IDS.wish));
 assert.equal(wizard.data.spells['slots-9'].value,1);
 const warlock=at('warlock','fiend',{17:{arcanum_9:'power-word-kill'}}),out=exportOf(warlock);
 assert.ok(out.wrapper.spells.slotless.includes(X.SPELL_IDS['power-word-kill']));
 assert.equal(out.wrapper.spells.slotless.length>=4,true);
 const all=Object.values(out.data.text).flatMap(v=>(v.value.data.content||[]).map(p=>(p.content||[]).map(x=>x.text).join(''))).join('\n');
 for(const circle of [6,7,8,9])assert.match(all,new RegExp('Таинственный арканум \\('+circle+'-й круг\\)'),'circle '+circle);
 // The replayed level-up can read the fourth Arcanum back from the text.
 const last=restore(warlock).at(-1);assert.equal(values(last.plan.choices.arcanum_9)[0],'power-word-kill');
});

test('text only: the picks of level 17 come back',()=>{
 for(const [cls,sub,ids] of [['sorcerer','draconic',['metamagic_17']],['monk','kensei',['kensei_weapon_17']],['monk','four-elements',['discipline_17']],['cleric','arcana',['arcane_mastery_6','arcane_mastery_7','arcane_mastery_8','arcane_mastery_9']],['warlock','fiend',['arcanum_9']]]){
  const c=at(cls,sub),plans=restore(c),last=plans.at(-1);
  for(const id of ids)assert.deepEqual(sorted(last.plan.choices[id]),sorted(last.want.choices[id]),cls+' '+id);
 }
});

const BY_MARK=[['barbarian','berserker'],['bard','lore'],['cleric','arcana'],['cleric','forge'],['druid','moon'],['fighter','psi-warrior'],['monk','four-elements'],['monk','kensei'],['paladin','devotion'],['ranger','gloom-stalker'],['rogue','arcane-trickster'],['sorcerer','divine-soul'],['warlock','genie'],['wizard','chronurgy'],['artificer','artillerist']];
test('a level-17 sheet is restored whole by the mark and merges from level 16 without stale lines',()=>{
 for(const [cls,sub] of BY_MARK){
  const sixteen=at(cls,sub,{},16),seventeen=advance(sixteen,sub),next=exportOf(seventeen,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,17);assert.equal(next.data.proficiency,6,label);
  const found=read(next);assert.equal(found.restore?.entries?.length,16,label+': the mark was read');
  let back=found.character;
  while(back.level<17){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  assert.deepEqual(journal(back),journal(seventeen),label);
  const previous=exportOf(sixteen,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('text only: every class of level 17 is read and offered its levels back',()=>{
 for(const [cls,sub] of BY_MARK){
  const c=at(cls,sub),out=exportOf(c);
  assert.equal(read(out).character.lssImport.sourceLevel,17,cls+':'+sub);
  assert.equal(restore(c).length,16,cls+':'+sub);
 }
});
