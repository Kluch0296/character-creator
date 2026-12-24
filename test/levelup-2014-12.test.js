// Level 12 of the 2014 edition: increases, invocations, the arcanum swap. Old ledgers and speed are in levelup-2014-12-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(mode,...ids)=>({asi_mode:mode,asi_ability:mode==='plus2'?ids[0]:ids});

test('every class gets an increase at its class level 12 and the limit is 12',()=>{
 assert.equal(L.maxLevel,12);
 for(const [cls,sub] of [['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']]){
  const eleven=at(cls,sub,11);assert.ok(group(eleven,'asi_mode'),cls);
  const twelve=advance(eleven,sub);clean(twelve);assert.equal(twelve.level,12,cls);assert.equal(stats(twelve).proficiencyBonus,4,cls);
  assert.throws(()=>L.begin(twelve,context(twelve)),/12-й уровень/,cls);
 }
});

test('table rows of class level 12',()=>{
 const max=(cls,sub,id)=>[resources(at(cls,sub,11))[id],resources(at(cls,sub,12))[id]];
 assert.deepEqual(max('barbarian','zealot','rage'),[4,5]);
 assert.deepEqual(max('paladin','devotion','lay-on-hands'),[55,60]);
 assert.deepEqual(max('monk','open-hand','ki'),[11,12]);
 assert.deepEqual(max('sorcerer','draconic','sorcery-points'),[11,12]);
 const moon=c=>feature(c,'Формы круга').description;
 assert.match(moon(at('druid','moon',11)),/до ПО 3/);assert.match(moon(at('druid','moon',12)),/до ПО 4/);
 const lock=at('warlock','fiend',12);assert.equal(state(lock).invocations.length,6);assert.deepEqual(extras(lock).spellcasting.pactSlots,{level:5,count:3});
});

test('a fighter takes four increases; 20 is the limit and a mode nothing can fill is not offered',()=>{
 const c=at('fighter','champion',12,{4:up('plus2','strength'),6:up('plus2','strength'),8:up('plus2','constitution'),12:up('plus1x2','constitution','dexterity')});clean(c);
 assert.equal(c.advancement.entries.filter(e=>e.choices.asi_mode).length,4);
 assert.equal(stats(c).abilities.strength,20);assert.equal(stats(c).abilities.constitution,20);
 const full={strength:19,dexterity:19,constitution:19,intelligence:19,wisdom:19,charisma:19};
 // A human adds 1 to each score: every score is already 20.
 const eleven=at('fighter','champion',11,{4:{asi_mode:'feat',feat:'tough'},6:{asi_mode:'feat',feat:'alert'},8:{asi_mode:'feat',feat:'lucky'}},{abilities:full,abilityMethod:'manual'});
 assert.deepEqual(values(group(eleven,'asi_mode')),['feat']);
 const offered=values(group(eleven,'feat',{asi_mode:'feat'}));
 for(const taken of ['tough','alert','lucky'])assert.ok(!offered.includes(taken),taken);
 const twelve=advance(eleven,'champion');clean(twelve);assert.equal(twelve.advancement.entries.at(-1).choices.asi_mode,'feat');
 // One score below 20: +2 is offered, two different +1 are not.
 const one=at('fighter','champion',11,{4:{asi_mode:'feat',feat:'tough'},6:{asi_mode:'feat',feat:'alert'},8:{asi_mode:'feat',feat:'lucky'}},{abilities:{...full,charisma:13},abilityMethod:'manual'});
 assert.deepEqual(values(group(one,'asi_mode')),['plus2','feat']);
});

test('level-12 invocations need the warlock class level and their pact',()=>{
 const blade=at('warlock','fiend',11,{3:{pact:'blade'}}),talisman=at('warlock','fiend',11,{3:{pact:'talisman'}});
 const offered=c=>values(group(c,'invocation_new'));
 assert.ok(offered(blade).includes('lifedrinker')&&!offered(blade).includes('bond-of-the-talisman'));
 assert.ok(offered(talisman).includes('bond-of-the-talisman')&&!offered(talisman).includes('lifedrinker'));
 assert.ok(!values(group(at('warlock','fiend',10,{3:{pact:'blade'}}),'invocation_add',{invocation_remove:state(at('warlock','fiend',10,{3:{pact:'blade'}})).invocations[0]})||{options:[]}).includes('lifedrinker'));
 const drinker=advance(blade,'fiend',{invocation_new:'lifedrinker'});clean(drinker);
 const pact=extras(drinker).attacks.filter(a=>a.pactWeapon);
 assert.ok(pact.length&&pact.every(a=>a.notes.some(n=>n.startsWith('Пьющий жизнь'))));
 assert.ok(extras(drinker).attacks.filter(a=>!a.pactWeapon).every(a=>!(a.notes||[]).some(n=>n.startsWith('Пьющий жизнь'))));
 const bound=advance(talisman,'fiend',{invocation_new:'bond-of-the-talisman'});clean(bound);
 assert.equal(resources(bound)['bond-of-the-talisman'],4);
 // Character level 12 with warlock 11: no sixth invocation.
 const multi=mixed('warlock','fiend',11,[['fighter','champion',1]]);assert.equal(multi.level,12);
 assert.equal(state(multi).invocations.length,5);
});

test('eldritch versatility swaps an arcanum for another spell of circle 6 from warlock level 12',()=>{
 const eleven=at('warlock','fiend',11,{11:{arcanum_6:'eyebite'}});
 assert.ok(values(group(eleven,'versatility')).includes('arcanum'));
 assert.ok(!values(group(at('warlock','fiend',7),'versatility')).includes('arcanum'));
 const pins={versatility:'arcanum',versatility_remove:'eyebite'};
 const add=group(eleven,'versatility_add',pins);assert.equal(add.source,'TCE');assert.equal(add.section,'spells');
 assert.ok(!values(add).includes('eyebite'));assert.ok(add.options.every(o=>o.level===6));
 const twelve=advance(eleven,'fiend',{...pins,versatility_add:'circle-of-death'});clean(twelve);
 assert.equal(state(twelve).choices.arcanum_6,'circle-of-death');
 const spells=extras(twelve).spells.map(s=>s.id);assert.ok(spells.includes('circle-of-death')&&!spells.includes('eyebite'));
 assert.match(feature(twelve,'Таинственный арканум (6-й круг)').description,new RegExp(L.label('circle-of-death')));
 assert.equal(resources(twelve)['mystic-arcanum-6'],1);
 for(const bad of [{versatility_add:'disintegrate'},{versatility_add:'eyebite'},{versatility_remove:'hex',versatility_add:'circle-of-death'}]){
  const p=draft(eleven,{...pins,versatility_add:'circle-of-death'});Object.assign(p.choices,bad);
  assert.ok(L.transition(eleven,p,context(eleven)).errors.length,JSON.stringify(bad));
 }
 // The swap is optional.
 const kept=advance(eleven,'fiend');clean(kept);assert.equal(kept.advancement.entries.at(-1).choices.versatility,'none');
 assert.equal(state(kept).choices.arcanum_6,'eyebite');
});

test('improved divine smite also marks a thrown melee weapon, but not a bow',()=>{
 const c=at('paladin','devotion',11,{2:{style:'blessed-warrior'}}),sheet=extras(c);
 const smite=a=>(a.notes||[]).some(n=>n.startsWith('Улучшенная божественная кара'));
 assert.ok(sheet.attacks.filter(a=>['simple','martial'].includes(a.group)&&!(a.properties||[]).includes('ranged')).every(smite));
 assert.ok(sheet.attacks.filter(a=>(a.properties||[]).includes('ranged')).every(a=>!smite(a)));
});

test('a pact swapped at level 12 decides which pact invocations the same level offers',()=>{
 const eleven=at('warlock','fiend',11,{3:{pact:'blade'}});
 const offered=group(eleven,'invocation_new',{versatility:'pact',versatility_add:'talisman'}).options.map(o=>o.value);
 assert.ok(offered.includes('bond-of-the-talisman'));assert.ok(!offered.includes('lifedrinker'));
 const twelve=advance(eleven,'fiend',{versatility:'pact',versatility_add:'talisman',invocation_new:'bond-of-the-talisman'});
 clean(twelve);assert.equal(L.inspect(twelve,context(twelve)).state.choices.pact,'talisman');
});
