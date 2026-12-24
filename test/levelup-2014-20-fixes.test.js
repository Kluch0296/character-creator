// Old faults fixed together with level 20: an expertise nobody could answer, one feature written twice by two classes,
// the war wizard with the fighter's War Magic, and the preparations of two classes read from a sheet without the mark.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,context,advance,enter,fill,hero,at,groups,clean,extras,feature,mixed,low}=require('./fixtures/level-9');
const R=require('../rules'),O=require('../creation-options'),X=require('../lss-export'),I=require('../lss-import');
const config=require('../config.json');
const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const clone=x=>JSON.parse(JSON.stringify(x));

function up(c,cls,pins={}){const p=L.selectClass(c,L.begin(c,context(c)),cls,context(c));fill(c,p,pins);assert.deepEqual(L.transition(c,p,context(c)).errors,[],cls);return L.commit(c,p,context(c));}

test('expertise asks for no more skills and tools than are left without it',()=>{
 // A valor bard of 10 with low abilities holds seven proficiencies, six of them already doubled.
 let c=at('bard','valor',10,{},{abilities:low});
 c=enter(c,'rogue');
 for(let n=2;n<=5;n++)c=up(c,'rogue',n===3?{subclass:'thief'}:{});
 const p=L.selectClass(c,L.begin(c,context(c)),'rogue',context(c)),asked=groups(c,p).find(g=>g.id==='expertise');
 assert.equal(asked.count,1);assert.equal(asked.options.length,1);assert.equal(asked.name||asked.label,'Компетентность: ещё одно владение');
 const next=up(c,'rogue');clean(next);assert.equal(next.level,16);
});

test('a feature that two classes bring is written once, and Channel Divinity counts the larger class',()=>{
 for(const [args,title] of [[['monk','open-hand',9,[['rogue','thief',9]]],'Увёртливость'],[['druid','land',8,[['ranger','hunter',8]]],'Тропами земли'],[['fighter','psi-warrior',5,[['rogue','soulknife',5]]],'Псионическая сила'],[['cleric','life',9,[['paladin','devotion',9]]],'Божественный канал'],[['paladin','devotion',12,[['cleric','war',6]]],'Божественный канал']]){
  const c=mixed(...args),sheet=extras(c),names=sheet.features.map(f=>f.name);
  assert.equal(names.filter(n=>n===title).length,1,title);
  clean(c);
 }
 for(const args of [['cleric','life',9,[['paladin','devotion',9]]],['paladin','devotion',12,[['cleric','war',6]]]]){
  const c=mixed(...args),pool=extras(c).resources.filter(r=>/channel-divinity$/.test(r.id));
  assert.equal(pool.length,1);assert.equal(pool[0].max,2);
  assert.match(feature(c,'Божественный канал').description,/^Два применения/);
 }
});

test('the war wizard has no line of the fighter\'s War Magic',()=>{
 const c=at('wizard','war',6);
 assert.equal(feature(c,'Боевая магия'),undefined);
 assert.ok(feature(c,'Магическое отражение'));
 assert.ok(feature(at('fighter','eldritch-knight',7),'Боевая магия'));
});

function exportUnmarked(c){
 const ctx=I.advancementContext(c,deps),derived=L.derive(c,ctx,ctx.baseExtras),stats=R.derivedStats(c,derived);
 const page=id=>config.pages.find(p=>p.id===id);
 const subField=O.getChoices(c,ctx).find(g=>['creation_domain','creation_origin','creation_patron'].includes(g.id));
 const labels={class:page('class').elements[0].options.find(o=>o.value===c.class)?.label,race:page('race').options.find(o=>o.value===c.race)?.label,
  background:page('background').options.find(o=>o.value===c.background)?.label,subclass:derived.subclass?.label||subField?.options.find(o=>o.value===c[subField.id])?.label};
 const wrapper=clone(X.buildLssExport(c,labels,stats,derived)[0]);
 wrapper.disabledBlocks._id='6acff6dd4ee5a75e133287c9';
 const data=JSON.parse(wrapper.data);delete data.creatorSnapshot;wrapper.data=JSON.stringify(data);
 return JSON.stringify([wrapper]);
}

test('text only: each class of two casters gets its own preparation back',()=>{
 for(const args of [['cleric','life',5,[['wizard','evocation',5]]],['druid','land',5,[['cleric','war',5]]],['paladin','devotion',6,[['sorcerer','draconic',4]]],['cleric','life',8,[['druid','moon',4]]],['artificer','alchemist',5,[['wizard','war',5]]],['ranger','hunter',6,[['druid','land',5]]]]){
  const original=mixed(...args),base=I.recognize(I.readLssFile(exportUnmarked(original)).entries[0],deps).character;
  let c={...base};for(const [key,value] of Object.entries(original))if(!['advancement','level','lssImport'].includes(key))c[key]=clone(value);
  // The last preparation of each class is the one the sheet shows.
  const last=new Map();original.advancement.entries.forEach((entry,i)=>{if(entry.choices.prepared)last.set(entry.classId||original.class,i);});
  assert.ok(last.size,args[0]);
  original.advancement.entries.forEach((entry,i)=>{
   const cls=entry.classId||original.class;
   if(last.get(cls)===i){
    const plan=I.buildRestorePlan(c,I.advancementContext(c,deps),deps,c.lssImport.restore);
    assert.deepEqual([plan.choices.prepared].flat().sort(),[entry.choices.prepared].flat().sort(),args[0]+'+'+args[3][0][0]+': '+cls+' at '+entry.to);
   }
   c={...c,level:entry.to,advancement:{version:2,entries:[...(c.advancement?.entries||[]),clone(entry)]}};
  });
 }
});

test('an older ledger of a bard who doubled a doubled skill is still read',()=>{
 let c=at('rogue','thief',1);
 c=enter(c,'bard');c=up(c,'bard');
 const held=R.resolveProficiencies(c,extras(c)).expertise.filter(id=>id!=='thieves_tools').slice(0,2);
 assert.ok(held.length,'the rogue holds a doubled skill');
 const p=L.selectClass(c,L.begin(c,context(c)),'bard',context(c));fill(c,p,{subclass:'lore'});
 const asked=groups(c,p).find(g=>g.id==='expertise');
 assert.ok(!asked.options.some(o=>held.includes(o.value)),'a new choice does not offer it');
 // What the build before level 20 wrote.
 const old=clone(L.commit(c,p,context(c)));
 old.advancement.entries.at(-1).choices.expertise=[held[0],asked.options[0].value];
 clean(old);assert.equal(old.level,4);
});
