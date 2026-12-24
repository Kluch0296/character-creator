'use strict';
// Mistakes found by levelling random heroes and comparing the sheets with dnd.su (2026-12-24).
const test=require('node:test'),assert=require('node:assert/strict');
const {L,context,create,fill,advance,enter,extras,at,draft,groups,values,resources,feature,clean}=require('./fixtures/level-9');
const O=require('../creation-options'),C24=require('../creation-2024.js');
const A=Object.fromEntries(['strength','dexterity','constitution','intelligence','wisdom','charisma'].map(id=>[id,14]));
const offered=(c,id)=>O.getChoices(c,context(c)).find(g=>g.id===id)?.options.map(o=>o.value);

test('a racial cantrip is not offered again as a class cantrip',()=>{
 const elf=create('wizard',null,{race:'elf',race_sub:'high_elf',high_elf_cantrip:'light'});
 assert.ok(!offered(elf,'creation_cantrips').includes('light'));assert.ok(offered(elf,'creation_cantrips').includes('fire-bolt'));
 assert.ok(!offered(create('sorcerer','draconic',{race:'aasimar',race_sub:'fallen-aasimar'}),'creation_cantrips').includes('light'));
 assert.ok(offered(create('cleric','life',{race:'aasimar',race_sub:'fallen-aasimar'}),'creation_cantrips').includes('light'));
 // Another ability gives the cantrip another save DC or attack: that repeat is a real choice.
 assert.ok(offered(create('wizard',null,{race:'yuan-ti-pureblood'}),'creation_cantrips').includes('poison-spray'));
 assert.ok(!offered(create('sorcerer','draconic',{race:'yuan-ti-pureblood'}),'creation_cantrips').includes('poison-spray'));
 const fighter=create('fighter',null,{race:'gnome',race_sub:'forest-gnome'}),p=L.selectClass(fighter,L.begin(fighter,context(fighter)),'wizard',context(fighter));
 assert.ok(!values(groups(fighter,p).find(g=>g.id==='wizard:creation_cantrips')).includes('minor-illusion'));
 // Drafts of level 1 are asked to choose again; a hero already levelled keeps the old answer.
 const old={...elf,creation_cantrips:['light','fire-bolt','mending']};
 assert.ok(O.validate(old,context(old)).some(e=>e.id==='creation_cantrips'));
 assert.deepEqual(O.validate({...old,level:2},context(old)),[]);
});

test('Magic Initiate and the class do not take the same cantrip',()=>{
 const c=create('wizard',null,{human_feature:'human_alt',creation_feat:'magic-initiate',creation_feat_class:'wizard',abilityBonusChoices:{slot_0:'strength',slot_1:'dexterity'}});
 assert.equal(new Set([...c.creation_feat_cantrips,...c.creation_cantrips]).size,5);
 const twice={...c,creation_cantrips:[c.creation_feat_cantrips[0],...c.creation_cantrips.slice(1)]};
 assert.ok(O.validate(twice,context(twice)).some(e=>e.id==='creation_cantrips'));
 for(const id of c.creation_feat_cantrips)assert.ok(!offered(c,'creation_cantrips').includes(id));
});

test('the variant human sees only the feats whose requirements are met',()=>{
 const c={level:1,class:'fighter',race:'human',human_feature:'human_alt',background:'sage',abilities:{...A,charisma:10,intelligence:10,wisdom:10},abilityBonusChoices:{slot_0:'strength',slot_1:'dexterity'}};
 const list=offered(c,'creation_feat');
 for(const id of ['inspiring-leader','ritual-caster','elemental-adept','war-caster','spell-sniper'])assert.ok(!list.includes(id),id);
 for(const id of ['grappler','defensive-duelist','heavy-armor-master','lucky'])assert.ok(list.includes(id),id);
 // An unmet choice is reported once and says why.
 const errors=O.validate({...c,creation_feat:'inspiring-leader'},context({...c,creation_feat:'inspiring-leader'})).filter(e=>e.id==='creation_feat');
 assert.equal(errors.length,1);assert.match(errors[0].message,/Харизма 13/);
 // Scores that are not entered yet hide nothing.
 assert.ok(offered({...c,class:'wizard',abilities:{}},'creation_feat').includes('inspiring-leader'));
});

test('uses and texts tied to the proficiency bonus grow with it',()=>{
 for(const [level,uses] of [[3,2],[5,3],[9,4]])assert.equal(resources(at('warlock','fiend',level,{3:{pact:'talisman'}}))['pact-talisman'],uses);
 assert.match(O.FEATS['defensive-duelist'].text,/бонус мастерства/);
 assert.match(C24.raceSpells({race:'gnome',race_sub:'forest-gnome'}).find(s=>s.id==='speak-with-animals').usage,/бонус мастерства/);
});

test('a second class with the Order or Peace domain never gets stuck on a known skill',()=>{
 for(const [background,domain,left] of [['soldier','order',['persuasion']],['noble','order',['intimidation']],['acolyte','peace',['performance','persuasion']]]){
  const c=create('wizard',null,{background,abilities:A});
  const p=fill(c,L.selectClass(c,L.begin(c,context(c)),'cleric',context(c)),{'cleric:creation_domain':domain});
  const known=context(c).proficiencies.skills;
  assert.deepEqual(values(groups(c,p).find(g=>g.id==='cleric:creation_domain_skill')),left.filter(id=>!known.includes(id)));
  clean(L.commit(c,p,context(c)));
 }
 // Both skills are known: nothing is asked.
 const c=create('fighter',null,{background:'noble',abilities:A,proficiencyChoices:{'class:fighter:0:0':'intimidation'}});
 assert.ok(['persuasion','intimidation'].every(id=>context(c).proficiencies.skills.includes(id)));
 const p=fill(c,L.selectClass(c,L.begin(c,context(c)),'cleric',context(c)),{'cleric:creation_domain':'order'});
 assert.ok(!groups(c,p).some(g=>g.id==='cleric:creation_domain_skill'));clean(L.commit(c,p,context(c)));
});

test('a swapped pact replaces the invocations it no longer allows',()=>{
 const seven=at('warlock','fiend',7,{3:{pact:'tome',invocation_remove:'none'},4:{invocation_remove:'none'},5:{invocation_new:'book-of-ancient-secrets',invocation_remove:'none'},6:{invocation_remove:'none'},7:{invocation_remove:'none'}});
 const before=L.inspect(seven,context(seven)).state;assert.ok(before.invocations.includes('book-of-ancient-secrets'));
 const pins={invocation_remove:'none',versatility:'pact',versatility_add:'blade'},g=groups(seven,draft(seven,pins)).find(x=>x.id==='versatility_invocations');
 assert.equal(g.count,1);assert.ok(values(g).includes('thirsting-blade'));assert.ok(!values(g).includes('aspect-of-the-moon'));
 const eight=advance(seven,'fiend',{...pins,versatility_invocations:'thirsting-blade'}),s=L.inspect(eight,context(eight)).state;clean(eight);
 assert.equal(s.choices.pact,'blade');assert.equal(s.invocations.length,before.invocations.length);
 assert.ok(s.invocations.includes('thirsting-blade'));assert.ok(!s.invocations.includes('book-of-ancient-secrets'));assert.equal(s.choices.book_rituals,undefined);
 // Without the replacement the level is refused.
 const p=draft(seven,pins);delete p.choices.versatility_invocations;
 assert.ok(L.transition(seven,p,context(seven)).errors.some(e=>e.id==='versatility_invocations'));
});

test('Lucky has a counter at creation and at a later level',()=>{
 assert.equal(resources(at('fighter','champion',4,{4:{asi_mode:'feat',feat:'lucky'}})).lucky,3);
 const c=create('fighter',null,{human_feature:'human_alt',creation_feat:'lucky',abilityBonusChoices:{slot_0:'strength',slot_1:'dexterity'}});
 assert.equal(extras(c).resources.filter(r=>r.id==='lucky').length,1);
 assert.equal(extras(advance(c)).resources.filter(r=>r.id==='lucky').length,1);
});

test('power surges, Tranquility and the elemental disciplines read as in the book',()=>{
 assert.match(extras(at('wizard','war',6)).resources.find(r=>r.id==='power-surge').recovery,/после долгого отдыха в запасе 1/);
 assert.equal(feature(at('monk','open-hand',11),'Умиротворение').description.match(/Убежища/g).length,1);
 for(const id of ['breath-of-winter','eternal-mountain-defense','river-of-hungry-flame','wave-of-rolling-earth'])assert.match(L.label(id),/^[А-Яа-яЁё ]+$/);
});
