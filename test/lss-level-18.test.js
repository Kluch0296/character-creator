// Level-18 sheets of the 2014 edition: the new picks read from the text, spells of Spell Mastery, monk and fighter cards and a merge from level 17.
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
const at=(cls,sub,pins={},to=18)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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

test('spells granted at 18 have cards; a mastered spell keeps its slots, so it is not slotless',()=>{
 for(const [cls,sub,id] of [['monk','open-hand','astral-projection'],['fighter','psi-warrior','telekinesis']]){
  const out=exportOf(at(cls,sub));assert.ok(X.SPELL_IDS[id],id);assert.ok(cards(out).includes(X.SPELL_IDS[id]),id);
 }
 const wizard=at('wizard','evocation',{18:{spell_mastery_1:'shield',spell_mastery_2:'misty-step',book_add:['shield','misty-step']}}),out=exportOf(wizard);
 for(const id of ['shield','misty-step']){
  assert.ok(cards(out).includes(X.SPELL_IDS[id]),id);assert.ok(!out.wrapper.spells.slotless.includes(X.SPELL_IDS[id]),id);
 }
 const all=Object.values(out.data.text).flatMap(v=>(v.value.data.content||[]).map(p=>(p.content||[]).map(x=>x.text).join(''))).join('\n');
 assert.match(all,/Мастерство заклинателя[^\n]*Щит[^\n]*Туманный шаг/);
});

// The note of a mastered spell must not read as a grant: the spell stays a pick of the book and of the prepared list.
test('text only: a mastered spell taken at level 1 returns to the book and the prepared list',()=>{
 const c=at('wizard','evocation',{18:{spell_mastery_1:'burning-hands',spell_mastery_2:'misty-step',book_add:['shield','misty-step']}});
 const back=read(exportOf(c)).character;
 for(const key of ['creation_spellbook','creation_prepared'])assert.ok(values(back[key]).includes('burning-hands'),key+': '+values(back[key]).join(' '));
});

test('text only: the picks of level 18 come back',()=>{
 for(const [cls,sub,ids,pins] of [['bard','lore',['secrets_18']],['bard','valor',['secrets_18']],['fighter','arcane-archer',['arcane_shot_18']],['wizard','evocation',['spell_mastery_1','spell_mastery_2']],['wizard','scribes',['spell_mastery_1','spell_mastery_2'],{2:{book_add:['shield','sleep']},3:{book_add:['misty-step','web']},18:{spell_mastery_1:'shield',spell_mastery_2:'misty-step'}}],['warlock','fiend',['invocation_new']]]){
  const c=at(cls,sub,pins),plans=restore(c),last=plans.at(-1);
  for(const id of ids)assert.deepEqual(sorted(last.plan.choices[id]),sorted(last.want.choices[id]),cls+':'+sub+' '+id);
 }
});

const BY_MARK=[['barbarian','berserker'],['bard','lore'],['cleric','life'],['druid','moon'],['fighter','psi-warrior'],['fighter','arcane-archer'],['fighter','rune-knight'],['monk','open-hand'],['paladin','devotion'],['ranger','gloom-stalker'],['rogue','arcane-trickster'],['sorcerer','storm'],['sorcerer','lunar'],['warlock','genie'],['wizard','chronurgy'],['artificer','artillerist']];
test('a level-18 sheet is restored whole by the mark and merges from level 17 without stale lines',()=>{
 for(const [cls,sub] of BY_MARK){
  const seventeen=at(cls,sub,{},17),eighteen=advance(seventeen,sub),next=exportOf(eighteen,{mark:true}),label=cls+':'+sub;
  assert.equal(next.data.info.level.value,18);assert.equal(next.data.proficiency,6,label);
  const found=read(next);assert.equal(found.restore?.entries?.length,17,label+': the mark was read');
  let back=found.character;
  while(back.level<18){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  assert.deepEqual(journal(back),journal(eighteen),label);
  const previous=exportOf(seventeen,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('text only: every class of level 18 is read and offered its levels back',()=>{
 for(const [cls,sub] of BY_MARK){
  const c=at(cls,sub),out=exportOf(c);
  assert.equal(read(out).character.lssImport.sourceLevel,18,cls+':'+sub);
  assert.equal(restore(c).length,17,cls+':'+sub);
 }
});
