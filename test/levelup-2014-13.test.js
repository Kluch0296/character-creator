// Level 13 of the 2014 edition: circle 7, proficiency bonus +5, grown features and the multiclass fixes. Old ledgers and speed are in levelup-2014-13-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {L,D,extras,stats,at,advance,enter,create,fill,draft,groups,values,resources,feature,clean,state,context,mixed,low}=require('./fixtures/level-9');
const R=require('../rules');
const {createDOM,loadScript,flush,editionConfigs}=require('./fixtures/dom.js');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const slots=c=>extras(c).spellcasting.slotTiers;
const text=(c,name)=>feature(c,name).description;
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 13 with proficiency bonus +5 and the limit is 13',()=>{
 assert.equal(L.maxLevel,13);
 for(const [cls,sub] of CLASSES){
  const c=at(cls,sub,13);clean(c);assert.equal(c.level,13,cls);assert.equal(stats(c).proficiencyBonus,5,cls);
  assert.throws(()=>L.begin(c,context(c)),/13-й уровень/,cls);
  const e=extras(c),s=stats(c);
  if(e.spellcasting){const m=s.modifiers[e.spellcasting.ability];assert.equal(e.spellcasting.attackBonus,5+m,cls);assert.equal(e.spellcasting.saveDC,13+m,cls);}
  for(const attack of e.attacks.filter(a=>a.proficient&&a.attackBonus!==undefined&&!a.cantrip&&a.group==='simple'&&!(a.properties||[]).includes('ranged')))assert.equal(attack.attackBonus-s.modifiers[attack.ability],5,cls+' '+attack.id);
 }
});

test('halves and doubles of the bonus: Jack of All Trades, Remarkable Athlete, expertise and saves',()=>{
 const bard=at('bard','lore',13),b=stats(bard),without=Object.entries(b.skills).filter(([id])=>!extrasSkills(bard).includes(id));
 assert.ok(without.length);for(const [id,value] of without)assert.equal(value-b.modifiers[skillAbility(id)],2,id);
 const champion=at('fighter','champion',13),ch=stats(champion);
 assert.equal(ch.initiative,ch.modifiers.dexterity+3);
 assert.equal(ch.saves.strength,ch.modifiers.strength+5);
 const rogue=at('rogue','thief',13),r=stats(rogue),expert=extras(rogue).fixedExpertise[0];
 assert.equal(r.skills[expert],r.modifiers[skillAbility(expert)]+10,expert);
 assert.equal(resources(at('fighter','rune-knight',13))['giants-might'],5);
 assert.equal(resources(at('fighter','psi-warrior',13))['psionic-dice'],10);
});
const skillAbility=id=>R.SKILL_ABILITIES[id];
const extrasSkills=c=>R.resolveProficiencies(c,extras(c)).skills;

test('table rows of class level 13 open circle 7, circle 4 of half casters and circle 3 of third casters',()=>{
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']]){
  const twelve=at(cls,sub,12);assert.equal(slots(twelve)[7],undefined,cls);assert.equal(slots(advance(twelve,sub))[7],1,cls);
 }
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','armorer']]){const c=at(cls,sub,13);assert.equal(slots(c)[4],1,cls);assert.equal(slots(c)[5],undefined,cls);}
 for(const sub of ['eldritch-knight','arcane-trickster']){const cls=sub==='eldritch-knight'?'fighter':'rogue';assert.equal(slots(at(cls,sub,12))[3],undefined,sub);assert.equal(slots(at(cls,sub,13))[3],2,sub);}
 for(const [cls,sub,known] of [['bard','lore',16],['sorcerer','draconic',13],['warlock','fiend',12],['ranger','hunter',8]])assert.equal(extras(at(cls,sub,13)).spellcasting.knownCount,known,cls);
 assert.equal(resources(at('monk','open-hand',13)).ki,13);assert.equal(resources(at('paladin','devotion',13))['lay-on-hands'],65);
 assert.equal(resources(at('sorcerer','draconic',13))['sorcery-points'],13);assert.equal(resources(at('barbarian','zealot',13)).rage,5);
 assert.match(text(at('rogue','thief',13),'Скрытая атака'),/\+7к6/);
});

test('older features grow at level 13 and are replaced, not repeated',()=>{
 const barbarian=at('barbarian','berserker',12),after=advance(barbarian,'berserker');
 assert.match(text(barbarian,'Сильный критический удар'),/одну дополнительную/);assert.match(text(after,'Сильный критический удар'),/две дополнительные/);
 assert.equal(extras(after).features.filter(f=>f.name==='Сильный критический удар').length,1);
 const bard=at('bard','valor',13);assert.ok(feature(bard,'Песнь отдыха (к10)'));
 assert.ok(!extras(bard).features.some(f=>/Песнь отдыха \(к[68]\)/.test(f.name)));
 const fighter=at('fighter','champion',13);assert.equal(resources(fighter).indomitable,2);assert.match(text(fighter,'Упорный'),/Два применения/);
 assert.match(text(at('monk','four-elements',13),'Предел ци на заклинание'),/не больше 5 ци/);
 const paladin=at('paladin','devotion',13);assert.match(text(paladin,'Божественная кара'),/4-го круга \+5к8/);
 assert.doesNotMatch(text(at('paladin','devotion',12),'Божественная кара'),/4-го круга/);
 const spells=extras(paladin).spells.map(s=>s.id);for(const id of ['freedom-of-movement','guardian-of-faith'])assert.ok(spells.includes(id),id);
 const ranger=at('ranger','gloom-stalker',13,{2:{'variant_primal-awareness':'yes'},3:{'variant_primal-awareness':'yes'}});
 if(state(ranger).choices['variant_primal-awareness']==='yes')assert.ok(extras(ranger).spells.some(s=>s.id==='locate-creature'));
 assert.ok(extras(ranger).spells.some(s=>s.id==='greater-invisibility'));
});

test('Harness Divine Power restores a slot up to half the proficiency bonus',()=>{
 for(const [to,circle] of [[4,1],[5,2],[9,2],[13,3]]){
  const c=at('cleric','life',to,{2:{'variant_harness-divine-power':'yes'}});
  assert.match(text(c,'Использование божественной силы'),new RegExp('не выше '+circle+'-го круга'),String(to));
 }
});

test('rogue archetype features of level 13 with their uses',()=>{
 for(const [sub,name,id,max] of [['inquisitive','Безошибочный взгляд','unerring-eye'],['phantom','Призрачная походка','ghost-walk',1],['soulknife','Психическая завеса','psychic-veil',1],['arcane-trickster','Многогранный ловкач'],['assassin','Самозванец'],['thief','Использование магических предметов'],['mastermind','Подмена'],['scout','Мастер засад'],['swashbuckler','Элегантный манёвр']]){
  const twelve=at('rogue',sub,12),c=advance(twelve,sub);clean(c);assert.ok(feature(c,name),name);assert.ok(!feature(twelve,name),name+' too early');
  if(id)assert.equal(resources(c)[id],max??Math.max(1,stats(c).modifiers.wisdom),id);
 }
 // A wisdom penalty still leaves one use.
 const dull=at('rogue','inquisitive',13,{},{abilities:{...low,dexterity:16,wisdom:6},abilityMethod:'manual'});
 assert.ok(stats(dull).modifiers.wisdom<0);assert.equal(resources(dull)['unerring-eye'],1);
 const monk=at('monk','shadow',13);assert.ok(feature(monk,'Язык солнца и луны'));
});

test('warlock 13 takes a circle-7 arcanum: a slotless spell of its own with one use',()=>{
 const twelve=at('warlock','fiend',12),g=group(twelve,'arcanum_7');
 assert.ok(g.options.length&&g.options.every(o=>o.level===7));assert.ok(values(g).includes('finger-of-death'));
 const c=advance(twelve,'fiend',{arcanum_7:'forcecage'});clean(c);
 assert.equal(state(c).choices.arcanum_7,'forcecage');assert.equal(resources(c)['mystic-arcanum-7'],1);assert.equal(resources(c)['mystic-arcanum-6'],1);
 const sheet=extras(c),spell=sheet.spells.find(s=>s.id==='forcecage');
 assert.equal(spell.slotless,true);assert.equal(spell.limitExempt,true);
 assert.deepEqual(sheet.spellcasting.pactSlots,{level:5,count:3});assert.match(text(c,'Таинственный арканум (7-й круг)'),new RegExp(L.label('forcecage')));
 // The arcanum does not count as a known spell and is not offered for the known ones.
 assert.ok(!state(c).known.includes('forcecage'));
 assert.ok(!values(group(twelve,'learn')).includes('forcecage'));
 for(const bad of ['disintegrate','power-word-stun','hex']){const p=draft(twelve);p.choices.arcanum_7=bad;assert.ok(L.transition(twelve,p,context(twelve)).errors.length,bad);}
});

test('no spell above the circle of the class level is offered or accepted',()=>{
 for(const [cls,sub,to,top] of [['wizard','evocation',12,7],['cleric','life',12,7],['bard','lore',12,7],['paladin','devotion',12,4],['ranger','hunter',12,4],['fighter','eldritch-knight',12,3]]){
  const c=at(cls,sub,to),offered=groups(c,draft(c)).filter(g=>g.section==='spells'&&!['versatility_add','secrets_10'].includes(g.id)).flatMap(g=>g.options.map(o=>D.spells[o.value]?.level));
  assert.ok(offered.every(level=>level===undefined||level<=top),cls+': '+Math.max(...offered.filter(Boolean)));
 }
 const book=group(at('wizard','evocation',12),'book_add');assert.ok(book.options.some(o=>o.level===7));
 // Multiclass: slots of circle 7 by the total, spells by the class level.
 const c=mixed('wizard','evocation',7,[['cleric','life',6]]);clean(c);
 assert.equal(c.level,13);assert.equal(slots(c)[7],1);assert.ok(!extras(c).spells.some(s=>s.level>4));
});

test('multiclass to 13: the bonus follows the total, the arcanum the warlock level',()=>{
 const lock=mixed('warlock','fiend',11,[['fighter','champion',2]]);clean(lock);
 assert.equal(lock.level,13);assert.equal(stats(lock).proficiencyBonus,5);assert.ok(!resources(lock)['warlock:mystic-arcanum-7']&&!resources(lock)['mystic-arcanum-7']);
 assert.equal(state(lock).choices.arcanum_7,undefined);
 const rogue=mixed('rogue','thief',9,[['bard','lore',4]]);clean(rogue);assert.equal(stats(rogue).proficiencyBonus,5);
});

test('a ranger entry that already speaks every language of the favored enemy asks for none',()=>{
 const c=create('fighter',null,{proficiencyChoices:{'race:human:0:0':'draconic'}});
 const pins={'ranger:creation_favored_enemy':'dragons'};
 const p=L.selectClass(c,L.begin(c,context(c)),'ranger',context(c));fill(c,p,pins);
 assert.ok(!groups(c,p).some(g=>g.id.includes('favored-enemy-language')));
 assert.deepEqual(L.transition(c,p,context(c)).errors,[]);
 const next=L.commit(c,p,context(c));clean(next);assert.equal(next.level,2);
 assert.ok(extras(advance(next)).features.length);
 // An unknown language is still asked for and required.
 const q=L.selectClass(c,L.begin(c,context(c)),'ranger',context(c));fill(c,q,{'ranger:creation_favored_enemy':'giants'});
 const asked=groups(c,q).find(g=>g.id.includes('favored-enemy-language'));assert.deepEqual(values(asked),['giant']);
 delete q.choices[asked.id];assert.ok(L.transition(c,q,context(c)).errors.length);
});

test('a cleric entry whose domain gives a proficiency the hero has asks for no replacement',()=>{
 for(const [domain,key,id,hero] of [['arcana','skills','arcana',{}],['forge','tools','smith',{race:'dwarf',race_sub:'hill-dwarf',human_feature:undefined}]]){
  const c=create('fighter',null,hero),held=x=>R.resolveProficiencies(x,extras(x))[key].filter(value=>value===id).length;
  assert.equal(held(c),1,domain);
  const next=enter(c,'cleric',{'cleric:creation_domain':domain});clean(next);
  assert.deepEqual(R.resolveProficiencies(next,extras(next)).errors,[],domain);assert.equal(held(next),1,domain);
  clean(advance(next));
 }
});

test('the cards that keep everything do not borrow the text of the armour called none',async()=>{
 const dom=createDOM(),page=loadScript(dom,editionConfigs);await flush();
 const describe=option=>{page.probe=JSON.stringify(option);return vm.runInContext('describeOption(JSON.parse(probe))',page);};
 const keep=(c,id)=>group(c,id).options.find(o=>o.value==='none');
 for(const option of [keep(at('fighter','champion',3),'versatility'),keep(at('warlock','fiend',3),'invocation_remove'),{value:'none',label:'Не заменять'}])assert.equal(describe(option),'',option.label);
 assert.match(describe({value:'none',label:'Без доспеха'}),/^КД 10/);
});

test('Flexible Casting names the price of every circle the sorcerer can make',()=>{
 for(const [to,prices] of [[5,'3-й — 5 единиц'],[7,'4-й — 6 единиц'],[9,'5-й — 7 единиц'],[13,'3-й — 5, 4-й — 6, 5-й — 7 единиц']]){
  const description=text(at('sorcerer','draconic',to),'Гибкое колдовство');
  assert.ok(description.includes(prices),String(to));assert.doesNotMatch(description,/6-й —/,String(to));
 }
});

test('a multiclass paladin smites with the highest slot the hero has',()=>{
 const caster=mixed('wizard','evocation',11,[['paladin','devotion',2]]);clean(caster);assert.match(text(caster,'Божественная кара'),/4-го круга \+5к8/);
 const low2=mixed('paladin','devotion',2,[['bard','lore',5]]);clean(low2);
 assert.match(text(low2,'Божественная кара'),/2-го круга \+3к8, 3-го круга \+4к8, ещё/);assert.doesNotMatch(text(low2,'Божественная кара'),/4-го круга/);
 const pact=mixed('paladin','devotion',2,[['warlock','fiend',5]]);clean(pact);assert.match(text(pact,'Божественная кара'),/3-го круга \+4к8, ещё/);
});
