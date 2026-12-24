// Level-12 sheets of the 2014 edition: several increases on one sheet, a swapped arcanum, level-12 invocations and a merge from level 11.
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
const at=(cls,sub,pins={},to=12)=>{let c=create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),abilities:clone(standard),abilityMethod:'standard'});for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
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
// The text of the sheet, without the creator mark, gives the same picks and the same final scores.
function textOnly(original,keys){
 const plans=restore(original),last={};
 for(const {want,plan} of plans)for(const key of Object.keys(want.choices))if(keys.test(key))(last[key+'@'+want.to]=[plan.choices[key],want.choices[key]]);
 return last;
}
const same=(found,label)=>{for(const [key,[got,want]] of Object.entries(found))assert.deepEqual(values(got).sort(),values(want).sort(),label+' '+key);};
const scores=c=>{const ctx=context(c);return R.derivedStats(c,L.derive(c,ctx,ctx.baseExtras)).abilities;};
const up=(mode,...ids)=>({asi_mode:mode,asi_ability:mode==='plus2'?ids[0]:ids});

test('four increases of a fighter on one sheet, two of them equal, and the text gives them back',()=>{
 const c=at('fighter','champion',{4:up('plus2','strength'),6:up('plus2','strength'),8:up('plus1x2','dexterity','constitution'),12:up('plus1x2','dexterity','constitution')});
 const out=exportOf(c),text=out.wrapper.data;
 assert.equal(text.match(/Увеличение характеристик: /g).length,4);
 assert.match(text,/Получено повторно \(2\)/);
 const bare=read(out).character.lssImport.restore;
 assert.equal(bare.asiList.length,4);
 same(textOnly(c,/^asi_/),'fighter');
 let back=read(out).character;
 for(const [key,value] of Object.entries(c))if(!['advancement','level','lssImport'].includes(key))back[key]=clone(value);
 while(back.level<12){const ctx=I.advancementContext(back,deps);const {lssHpInferred,step,...p}=I.buildRestorePlan(back,ctx,deps,back.lssImport.restore);for(const g of L.getChoices(back,p,ctx))if(g.default!==undefined&&p.choices[g.id]===undefined)p.choices[g.id]=g.default;back=L.commit(back,p,ctx);}
 assert.deepEqual(scores(back),scores(c));
});

test('three increases and a feat with a score keep their levels in the text',()=>{
 const c=at('fighter','champion',{4:up('plus1x2','strength','constitution'),6:{asi_mode:'feat',feat:'resilient',feat_ability:'wisdom'},8:up('plus2','strength'),12:up('plus1x2','dexterity','charisma')});
 const out=exportOf(c),restored=read(out).character.lssImport.restore;
 assert.equal(restored.asiList.length,3);
 same(textOnly(c,/^(asi|feat)(_|$)/),'fighter with a feat');
});

test('an increase that meets the limit of 20 is written with what it added',()=>{
 const c=at('rogue','thief',{4:up('plus2','dexterity'),8:up('plus2','dexterity'),10:up('plus2','dexterity'),12:up('plus1x2','wisdom','charisma')});
 assert.equal(scores(c).dexterity,20);
 const out=exportOf(c);assert.match(out.wrapper.data,/Ловкость \+1\./);
 assert.equal(read(out).character.lssImport.restore.asiList.length,4);
 assert.equal(read(exportOf(c,{mark:true})).restore.entries.length,11);
});

test('a swapped arcanum: the sheet shows the new spell, the mark restores the swap, the text restores the result',()=>{
 const c=at('warlock','fiend',{11:{arcanum_6:'eyebite'},12:{versatility:'arcanum',versatility_remove:'eyebite',versatility_add:'circle-of-death'}});
 const out=exportOf(c);
 assert.ok(out.wrapper.spells.slotless.includes(X.SPELL_IDS['circle-of-death']));
 assert.ok(!out.wrapper.data.includes('Дурной глаз')&&!out.derived.spells.some(s=>s.id==='eyebite'));
 assert.equal(out.wrapper.data.split('Таинственный арканум (6-й круг)').length,out.wrapper.data.split('Таинственный арканум (6-й круг)').length);
 const last=restore(c)[9];assert.equal(last.want.to,11);assert.deepEqual(values(last.plan.choices.arcanum_6),['circle-of-death']);
 const marked=read(exportOf(c,{mark:true}));assert.deepEqual(marked.restore.entries.at(-1).choices,c.advancement.entries.at(-1).choices);
 const merged=X.mergeLssExport([clone(out.wrapper)],(prev=>({...prev.wrapper,data:JSON.parse(prev.wrapper.data)}))(exportOf(at('warlock','fiend',{11:{arcanum_6:'eyebite'}},11),{mark:true})));
 assert.ok(!merged[0].spells.slotless.includes(X.SPELL_IDS.eyebite),'the old arcanum card leaves the sheet');
 assert.ok(!JSON.parse(merged[0].data).text.prof.value.data.content.some(p=>(p.content||[]).some(t=>t.text===X.MERGE_MARKER)));
});

test('text only: the sixth invocation comes back, with its level-12 requirement',()=>{
 for(const [pact,id] of [['blade','lifedrinker'],['talisman','bond-of-the-talisman']]){
  const c=at('warlock','fiend',{3:{pact},12:{invocation_new:id}});
  assert.deepEqual(c.advancement.entries.at(-1).choices.invocation_new,id);
  assert.ok(read(exportOf(c)).character.lssImport.restore.invocationTexts.some(t=>t.includes(L.label(id)+": ")),id);
  const last=restore(c).at(-1),held=restore(c).flatMap(x=>['invocations','invocation_add','invocation_new'].flatMap(key=>values(x.plan.choices[key])));
  assert.ok(held.includes(id),id+': '+JSON.stringify(last.plan.choices));
 }
});

const BY_MARK=[['barbarian','berserker'],['bard','lore'],['cleric','life'],['druid','moon'],['fighter','champion'],['fighter','psi-warrior'],['monk','sun-soul'],['monk','four-elements'],['paladin','devotion'],['ranger','hunter'],['ranger','fey-wanderer'],['rogue','soulknife'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','battle-smith']];
test('a level-12 sheet of every class is restored whole by the mark and merges from level 11 without stale lines',()=>{
 const lines=(text,key)=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
 for(const [cls,sub] of BY_MARK){
  const eleven=at(cls,sub,{},11),twelve=advance(eleven,sub),next=exportOf(twelve,{mark:true}),label=cls+':'+sub;
  const found=read(next);assert.equal(found.restore?.entries?.length,11,label+': the mark was read');
  let back=found.character;
  while(back.level<12){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
    assert.deepEqual(journal(back),journal(twelve),label);
  const previous=exportOf(eleven,{mark:true}),sheet=out=>({...out.wrapper,data:JSON.parse(out.wrapper.data)});
  const merged=X.mergeLssExport([clone(next.wrapper)],sheet(previous)),text=JSON.parse(merged[0].data).text;
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(text,key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(text,key).join(' | '));
  const again=X.mergeLssExport([clone(next.wrapper)],{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
  assert.deepEqual(again[0].spells,merged[0].spells,label);
 }
});

test('a level-11 sheet with a feature under its former name merges without keeping the old line',()=>{
 for(const [cls,sub,now,before] of [['barbarian','berserker','Непреклонная ярость','Неослабевающая ярость'],['ranger','fey-wanderer','Подкрепление фей','Феи на подмогу'],['monk','shadow','Плащ теней','Покров теней']]){
  const eleven=at(cls,sub,{},11),previous=exportOf(eleven),next=exportOf(advance(eleven,sub));
  const old=clone(previous.data),line=old.text.traits.value.data.content.flatMap(p=>p.content||[]).find(t=>t.text.startsWith(now+':'));
  assert.ok(line,cls+': '+now);line.text=line.text.replace(now,before);
  const merged=X.mergeLssExport([clone(next.wrapper)],{...previous.wrapper,data:old});
  const text=JSON.parse(merged[0].data).text.traits.value.data.content.map(p=>(p.content||[]).map(t=>t.text).join(''));
  assert.ok(!text.includes(X.MERGE_MARKER)&&!text.some(t=>t.startsWith(before)),cls+': '+text.join(' | '));
 }
});
