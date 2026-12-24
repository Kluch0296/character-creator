// Level 7 of the 2014 edition: every class, every new choice, multiclass samples, older journals.
// One hero per subclass is walked in levelup-2014-walk-*.test.js; the sheet and circle 4 are in lss-circle-4.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,fill,advance,enter,extras,stats}=require('./fixtures/characters');
const R=require('../rules'),L=require('../levelup-rules'),D=require('../levelup-data');

const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const hero=(cls,sub,overrides={})=>create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),...overrides});
// `pins` maps the TARGET character level to the answers fixed at that step.
const at=(cls,sub,to=7,pins={},overrides)=>{let c=hero(cls,sub,overrides);for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
const draft=(c,pins={})=>fill(c,L.begin(c,context(c)),pins);
const groups=(c,p)=>L.getChoices(c,p,context(c));
const group=(c,p,id)=>groups(c,p).find(g=>g.id===id);
const values=g=>g.options.map(o=>o.value);
const resources=c=>Object.fromEntries(extras(c).resources.map(r=>[r.id,r.max]));
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
const profs=c=>R.resolveProficiencies(c,extras(c));
const clean=c=>{const result=L.inspect(c,context(c));assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);};
const apply=(c,p)=>{assert.deepEqual(L.transition(c,p,context(c)).errors,[]);const next=L.commit(c,p,context(c));clean(next);return next;};
const state=c=>L.inspect(c,context(c)).state;
const picked=(p,id)=>[p.choices[id]].flat();

const NEW_IDS=['maneuvers_new','maneuver_remove','maneuver_add','arcane_shot_new','rune_new','rune_remove','rune_add','envoy_skill','courtier_save','iron_mind_save','defensive_tactics'];

test('class tables at level 7: slots, circle, known spells, resources and dice',()=>{
 assert.equal(L.maxLevel,19);
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:3,3:3,4:1},cls);
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:3},cls);
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){const casting=extras(at(cls,sub)).spellcasting;assert.deepEqual(casting.slotTiers,{1:4,2:2},sub);assert.equal(casting.knownCount,5,sub);}
 assert.deepEqual(extras(at('warlock','fiend')).spellcasting.pactSlots,{level:4,count:2});
 for(const [cls,sub,known] of [['bard','lore',10],['sorcerer','draconic',8],['warlock','fiend',8],['ranger','hunter',5]])assert.equal(extras(at(cls,sub)).spellcasting.knownCount,known,cls);

 assert.equal(resources(at('barbarian','berserker')).rage,4);
 const monk=at('monk','open-hand');assert.equal(resources(monk).ki,7);assert.equal(stats(monk).speed,45);
 assert.ok(feature(at('rogue','thief'),'Скрытая атака').description.startsWith('+4к6'));
 assert.equal(resources(at('sorcerer','draconic'))['sorcery-points'],7);
 assert.equal(resources(at('cleric','life'))['channel-divinity'],2);
 assert.ok(feature(at('druid','moon'),'Дикий облик').description.includes('до ПО 2'));
 assert.equal(resources(at('fighter','battle-master'))['superiority-dice'],5);
 assert.equal(resources(at('fighter','battle-master',6))['superiority-dice'],4);
 assert.equal(resources(at('fighter','psi-warrior'))['psionic-dice'],6);
 assert.equal(resources(at('paladin','devotion'))['lay-on-hands'],35);
 const artificer=at('artificer','alchemist');assert.equal(resources(artificer)['flash-of-genius'],Math.max(1,stats(artificer).modifiers.intelligence));
 for(const [sub,id] of [['cavalier','warding-maneuver'],['horizon-walker','ethereal-step']]){const cls=sub==='cavalier'?'fighter':'ranger';assert.ok(resources(at(cls,sub))[id],sub);}
 assert.equal(resources(at('fighter','rune-knight'))['runic-shield'],3);
 assert.equal(resources(at('ranger','swarmkeeper'))['writhing-tide'],3);
});

test('classes with a level-7 feature of their own show it only from level 7',()=>{
 for(const [cls,sub,name] of [['barbarian','berserker','Дикий инстинкт'],['monk','open-hand','Увёртливость'],['monk','open-hand','Спокойствие разума'],['rogue','thief','Увёртливость'],['artificer','alchemist','Проблеск гениальности']]){
  assert.ok(!feature(at(cls,sub,6),name),cls+' 6: '+name);assert.ok(feature(at(cls,sub),name),cls+' 7: '+name);
 }
});

test('domain, circle, patron and origin spells of circle 4 arrive at level 7',()=>{
 const spells=c=>extras(c).spells.map(x=>x.id),learned=c=>extras(c).spellcasting.alwaysPrepared;
 assert.ok(learned(at('cleric','life')).includes('death-ward'));assert.ok(learned(at('cleric','life')).includes('guardian-of-faith'));
 assert.ok(learned(at('cleric','peace')).includes('otilukes-resilient-sphere'));
 assert.ok(spells(at('druid','wildfire')).includes('fire-shield'));
 assert.ok(spells(at('druid','land',7,{3:{land:'coast'}})).includes('control-water'));
 assert.ok(spells(at('sorcerer','aberrant-mind')).includes('evards-black-tentacles'));
 assert.ok(spells(at('sorcerer','clockwork-soul')).includes('freedom-of-movement'));
 // Patrons only widen the list to choose from.
 const six=at('warlock','fiend',6),p=draft(six);assert.ok(values(group(six,p,'learn')).includes('wall-of-fire'));
 const divine=at('sorcerer','divine-soul',6);assert.ok(values(group(divine,draft(divine),'learn')).includes('guardian-of-faith'));
});

test('warlock takes a fourth invocation; the level-7 ones are offered from level 7',()=>{
 const six=at('warlock','fiend',6),p=draft(six);
 const pick=group(six,p,'invocation_new');assert.ok(pick);
 for(const id of ['bewitching-whispers','dreadful-word','sculptor-of-flesh','ghostly-gaze','tricksters-escape'])assert.ok(values(pick).includes(id),id);
 const five=at('warlock','fiend',5);assert.ok(!values(group(five,draft(five,{invocation_remove:state(five).invocations[0]}),'invocation_add')).includes('ghostly-gaze'));
 const seven=apply(six,draft(six,{invocation_remove:'none',invocation_new:'sculptor-of-flesh'}));
 assert.equal(state(seven).invocations.length,4);
 assert.ok(extras(seven).spells.some(x=>x.id==='polymorph'&&x.status==='invocation'));
});

test('battle master learns two more manoeuvres and may swap an old one',()=>{
 const six=at('fighter','battle-master',6),known=[state(six).choices.maneuvers].flat();assert.equal(known.length,3);
 let p=draft(six,{maneuver_remove:'none'});const pick=group(six,p,'maneuvers_new');assert.equal(pick.count,2);
 for(const id of known)assert.ok(!values(pick).includes(id),id);
 assert.ok(!group(six,p,'maneuver_add'));
 let seven=apply(six,p);assert.deepEqual([state(seven).choices.maneuvers].flat(),[...known,...picked(p,'maneuvers_new')]);
 p=draft(six,{maneuver_remove:known[0]});assert.ok(group(six,p,'maneuver_add'));
 seven=apply(six,p);const now=[state(seven).choices.maneuvers].flat();
 assert.equal(now.length,5);assert.equal(new Set(now).size,5);assert.ok(!now.includes(known[0]));
});

test('arcane archer and rune knight add one more shot and rune',()=>{
 const archer=at('fighter','arcane-archer',6),a=draft(archer),shot=group(archer,a,'arcane_shot_new');assert.equal(shot.count,1);
 assert.equal([state(apply(archer,a)).choices.arcane_shots].flat().length,3);
 const knight=at('fighter','rune-knight',6),known=[state(knight).choices.runes].flat();
 let p=draft(knight,{rune_new:'storm-rune',rune_remove:'none'});
 assert.ok(values(group(knight,p,'rune_new')).includes('hill-rune'));for(const id of known)assert.ok(!values(group(knight,p,'rune_new')).includes(id),id);
 let seven=apply(knight,p);assert.deepEqual([state(seven).choices.runes].flat(),[...known,'storm-rune']);assert.equal(resources(seven)['storm-rune'],1);
 p=draft(knight,{rune_new:'storm-rune',rune_remove:known[0],rune_add:'hill-rune'});seven=apply(knight,p);
 assert.deepEqual([state(seven).choices.runes].flat().sort(),[...known.slice(1),'hill-rune','storm-rune'].sort());
});

test('banneret gains Persuasion with doubled proficiency, or another skill when it is known',()=>{
 const six=at('fighter','banneret',6),p=draft(six);
 assert.ok(!profs(six).skills.includes('persuasion'));assert.ok(!group(six,p,'envoy_skill'));
 const seven=apply(six,p);assert.ok(profs(seven).skills.includes('persuasion'));assert.ok(profs(seven).expertise.includes('persuasion'));
 assert.equal(stats(seven).skills.persuasion,stats(seven).modifiers.charisma+6);
 const talker=at('fighter','banneret',6,{},{background:'noble'});assert.ok(profs(talker).skills.includes('persuasion'));
 const q=draft(talker),other=group(talker,q,'envoy_skill');assert.ok(other);assert.ok(!values(other).includes('persuasion'));
 const taken=apply(talker,q);assert.ok(profs(taken).skills.includes(picked(q,'envoy_skill')[0]));assert.ok(profs(taken).expertise.includes('persuasion'));
 // A hero who knows all four other skills has nothing to choose and still advances.
 const full=at('fighter','banneret',6,{},{race:'half-elf',background:'noble',proficiencyChoices:{'race:half-elf:0:0':'intimidation','race:half-elf:0:1':'performance','class:fighter:0:0':'animal_handling','class:fighter:0:1':'insight'}}),r=draft(full);
 assert.ok(!group(full,r,'envoy_skill'));assert.ok(profs(apply(full,r)).expertise.includes('persuasion'));
});

test('samurai and gloom stalker gain the Wisdom save, or another one when they hold it',()=>{
 for(const [cls,sub,id] of [['fighter','samurai','courtier_save'],['ranger','gloom-stalker','iron_mind_save']]){
  const six=at(cls,sub,6);assert.ok(!group(six,draft(six),id),sub);
  const seven=advance(six,sub);assert.ok(profs(seven).savingThrows.includes('wisdom'),sub);
  assert.equal(stats(seven).saves.wisdom,stats(seven).modifiers.wisdom+3,sub);
  // Resilient (Wisdom) taken earlier leaves a choice between the other two.
  const wise=at(cls,sub,6,{4:{asi_mode:'feat',feat:'resilient',feat_ability:'wisdom'}},{abilities:Object.fromEntries(R.ABILITIES.map(a=>[a,14]))});
  const p=draft(wise),pick=group(wise,p,id);assert.ok(pick,sub);
  assert.ok(values(pick).every(v=>['intelligence','charisma'].includes(v)),sub);
  assert.ok(profs(apply(wise,p)).savingThrows.includes(picked(p,id)[0]),sub);
 }
 const samurai=at('fighter','samurai');
 assert.equal(stats(samurai).skills.persuasion,stats(samurai).modifiers.charisma+stats(samurai).modifiers.wisdom+(profs(samurai).skills.includes('persuasion')?3:0));
});

test('champion adds half proficiency, rounded up, to untrained physical checks',()=>{
 const six=at('fighter','champion',6),seven=advance(six,'champion'),held=profs(seven).skills;
 for(const [id,ability] of Object.entries(R.SKILL_ABILITIES||{athletics:'strength',acrobatics:'dexterity',stealth:'dexterity',arcana:'intelligence'})){
  const expected=held.includes(id)?3:['strength','dexterity','constitution'].includes(ability)?2:0;
  assert.equal(stats(seven).skills[id]-stats(seven).modifiers[ability],expected,id);
 }
 assert.equal(stats(seven).initiative,stats(six).initiative+2);
});

test('hunter chooses a defensive tactic; drake and oath numbers change',()=>{
 const six=at('ranger','hunter',6),p=draft(six,{defensive_tactics:'steel-will'});
 assert.deepEqual(values(group(six,p,'defensive_tactics')),['escape-the-horde','multiattack-defense','steel-will']);
 assert.ok(feature(apply(six,p),'Оборонительная тактика').description.includes('Стальная воля'));
 assert.ok(feature(at('ranger','drakewarden'),'Драконий спутник').description.includes('Средний дракон'));
 const glory=at('paladin','glory',6);assert.equal(stats(advance(glory,'glory')).speed,stats(glory).speed+10);
 const watch=at('paladin','watchers',6);assert.equal(stats(advance(watch,'watchers')).initiative,stats(watch).initiative+3);
 const oath=at('paladin','oathbreaker',6),broken=advance(oath,'oathbreaker'),bonus=Math.max(1,stats(broken).modifiers.charisma);
 const melee=c=>extras(c).attacks.filter(a=>!['unarmed','natural'].includes(a.group)&&!(a.properties||[]).includes('ranged')&&!String(a.id).endsWith('-thrown'));
 assert.ok(melee(oath).length);
 for(const attack of melee(broken))assert.equal(attack.damageBonus,melee(oath).find(a=>a.id===attack.id).damageBonus+bonus,attack.id);
});

test('Aura of Protection is counted in every saving throw of the paladin',()=>{
 const five=at('paladin','devotion',5),six=advance(five,'devotion'),bonus=Math.max(1,stats(six).modifiers.charisma);
 for(const id of R.ABILITIES)assert.equal(stats(six).saves[id],stats(five).saves[id]+bonus,id);
 assert.ok(feature(six,'Аура защиты').description.includes('LSS'));
 // Charisma below 12 still gives +1.
 const dull=at('paladin','devotion',6,{},{abilities:{...Object.fromEntries(R.ABILITIES.map(a=>[a,14])),charisma:8}});
 assert.equal(stats(dull).saves.strength,stats(dull).modifiers.strength+1);
});

test('multiclass: class level sets the circle, the total sets slots and the limit',()=>{
 let c=at('wizard','evocation',4);c=enter(c,'cleric',{'cleric:creation_domain':'life'});c=advance(c);c=advance(c);clean(c);
 assert.equal(c.level,7);assert.deepEqual(extras(c).spellcasting.slotTiers,{1:4,2:3,3:3,4:1});
 assert.ok(!extras(c).spells.some(x=>x.level===4),'no 4th-circle spells from a lower class level');
 const top=advance(advance(advance(advance(advance(advance(advance(advance(c))))))));assert.equal(top.level,15);const last=advance(advance(advance(advance(top))));assert.equal(last.level,19);assert.throws(()=>L.begin(last,context(last)),/19-й уровень/);
 c=at('paladin','devotion',6);c=enter(c,'sorcerer',{'sorcerer:creation_origin':'draconic'});clean(c);
 assert.equal(c.level,7);assert.equal(stats(c).saves.dexterity,stats(c).modifiers.dexterity+Math.max(1,stats(c).modifiers.charisma));
 c=at('fighter','champion',5);c=enter(c,'wizard');c=advance(c);clean(c);assert.equal(c.level,7);assert.ok(!feature(c,'Выдающийся атлет'));
});

test('racial and arcane texts follow level 7',()=>{
 assert.ok(feature(at('wizard','evocation'),'Магическое восстановление').description.includes('круга до 4'));
});

test('journals of levels 1–6 read as before: no new groups, no level-7 features',()=>{
 for(const [cls,sub,name] of [['barbarian','totem-warrior','Дикий инстинкт'],['monk','kensei','Увёртливость'],['fighter','battle-master','Познай своего врага'],['fighter','rune-knight','Рунический щит'],['ranger','hunter','Оборонительная тактика'],['warlock','fiend',null]]){
  let c=hero(cls,sub);
  for(let level=2;level<=6;level++){
   const p=draft(c,L.subclasses(cls).some(x=>x.level===level)?{subclass:sub}:{});
   // The rune swap of levels 4–6 came later: an old journal has no answer to it.
   const swap=sub==='rune-knight'&&level>3;
   for(const id of groups(c,p).map(g=>g.id))assert.ok(!NEW_IDS.includes(id)||(swap&&id==='rune_remove'),cls+' '+level+': '+id);
   c=apply(c,p);
   if(swap)delete c.advancement.entries.at(-1).choices.rune_remove;
  }
  const old=JSON.parse(JSON.stringify(c));clean(old);
  if(name)assert.ok(!feature(old,name),cls+': '+name);
  const seven=advance(old,sub);clean(seven);
  assert.deepEqual(seven.advancement.entries.slice(0,old.advancement.entries.length),old.advancement.entries,cls+': the old journal is kept');
 }
});

test('every level-7 entry of the catalogue has a text or is a container',()=>{
 const containers=new Set(['martial-archetype-feature','sacred-oath-feature','ranger-archetype-feature','escape-the-horde','multiattack-defense','steel-will']);
 for(const f of D.features.filter(f=>f.level===7&&!containers.has(f.id))){
  const label=L.label(f.id);assert.ok(/[А-Яа-яЁё]/.test(label),f.class+':'+f.subclass+': '+f.id);
 }
});

test('manoeuvres at level 7 follow earlier swaps and include the one of Superior Technique',()=>{
 const style={creation_style:'superior-technique',creation_superior_maneuver:'riposte'};
 const swapped=at('fighter','battle-master',6,{4:{versatility:'maneuver',versatility_remove:'riposte',versatility_add:'parry'}},style);
 const p=draft(swapped,{maneuver_remove:'none'}),offered=values(group(swapped,p,'maneuvers_new'));
 assert.ok(!offered.includes('parry'));assert.ok(offered.includes('riposte'));
 // Replacing the style's manoeuvre changes that one and keeps the four of the subclass apart.
 const q=draft(swapped,{maneuver_remove:'parry',maneuver_add:'trip-attack',maneuvers_new:['rally','lunging-attack']});
 assert.ok(values(group(swapped,q,'maneuver_remove')).includes('parry'));
 const seven=apply(swapped,q);
 assert.equal(state(seven).choices.superior_maneuver,'trip-attack');
 assert.ok(feature(seven,'Превосходная техника').description.startsWith('Подсечка')||feature(seven,'Превосходная техника').description.startsWith(L.label('trip-attack')));
 assert.equal([state(seven).choices.maneuvers].flat().length,5);
});
