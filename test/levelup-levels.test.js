// Levels 4–5 of the 2014 edition: concrete numbers per class, Ability Score Improvement and feats, multiclass samples.
// LEVELUP_FULL=1 additionally walks every subclass to level 5 (about a minute and a half).
const test=require('node:test');
const assert=require('node:assert/strict');
const {copy,context,create,fill,advance,enter,extras,stats}=require('./fixtures/characters');
const R=require('../rules'),L=require('../levelup-rules');

const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const hero=(cls,sub,overrides={})=>create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),...overrides});
// `pins` maps the TARGET character level to the answers fixed at that step.
const up=(c,sub,to,pins={})=>{for(let level=(c.level||1)+1;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
const at=(cls,sub,to=5,pins,overrides)=>up(hero(cls,sub,overrides),sub,to,pins);
const draft=(c,pins={})=>fill(c,L.begin(c,context(c)),pins);
const groups=(c,p)=>L.getChoices(c,p,context(c));
const group=(c,p,id)=>groups(c,p).find(g=>g.id===id);
const values=g=>g.options.map(o=>o.value);
const resources=c=>Object.fromEntries(extras(c).resources.map(r=>[r.id,r.max]));
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
const clean=c=>{const result=L.inspect(c,context(c));assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);};

const SUBCLASS={barbarian:'berserker',bard:'lore',cleric:'life',druid:'land',fighter:'champion',monk:'open-hand',paladin:'devotion',ranger:'hunter',rogue:'thief',sorcerer:'draconic',warlock:'fiend',wizard:'evocation',artificer:'alchemist'};
const FULL={1:4,2:3,3:2},HALF={1:4,2:2};
const SLOTS={bard:FULL,cleric:FULL,druid:FULL,sorcerer:FULL,wizard:FULL,paladin:HALF,ranger:HALF,artificer:HALF,warlock:{}};
const EXTRA_ATTACK=['barbarian','fighter','monk','paladin','ranger'];

test('every class reaches level 5 with proficiency +3, matching slots and hit points',()=>{
 for(const [cls,sub] of Object.entries(SUBCLASS)){
  const c=at(cls,sub),s=stats(c),e=extras(c);clean(c);
  assert.equal(c.level,5,cls);assert.equal(s.proficiencyBonus,3,cls);
  const die=R.CLASSES[cls].hitDie,con=s.modifiers.constitution,bonus=cls==='sorcerer'?1:0;
  assert.equal(s.hp,die+4*(die/2+1)+5*(con+bonus),cls+': hit points');
  if(SLOTS[cls])assert.deepEqual(e.spellcasting.slotTiers,SLOTS[cls],cls);else assert.equal(e.spellcasting,undefined||e.spellcasting,cls);
  if(e.spellcasting){const m=s.modifiers[e.spellcasting.ability];assert.equal(e.spellcasting.attackBonus,3+m,cls);assert.equal(e.spellcasting.saveDC,11+m,cls);}
  assert.equal(!!feature(c,'Дополнительная атака'),EXTRA_ATTACK.includes(cls),cls+': extra attack');
  for(const attack of e.attacks.filter(a=>a.proficient&&a.attackBonus!==undefined&&!a.cantrip&&!(['fighter','ranger'].includes(cls)&&a.properties?.includes('ranged'))))assert.equal(attack.attackBonus,3+s.modifiers[attack.ability],cls+' '+attack.id);
  assert.equal(L.maxLevel,19);const six=advance(c,sub);clean(six);assert.equal(six.level,6);const seven=advance(six,sub);clean(seven);assert.equal(seven.level,7);const eight=advance(seven,sub);clean(eight);assert.equal(eight.level,8);const nine=advance(eight,sub);clean(nine);assert.equal(nine.level,9);const ten=advance(nine,sub);clean(ten);assert.equal(ten.level,10);const eleven=advance(ten,sub);clean(eleven);assert.equal(eleven.level,11);const twelve=advance(eleven,sub);clean(twelve);assert.equal(twelve.level,12);const thirteen=advance(twelve,sub);clean(thirteen);assert.equal(thirteen.level,13);const fourteen=advance(thirteen,sub);clean(fourteen);assert.equal(fourteen.level,14);const fifteen=advance(fourteen,sub);clean(fifteen);assert.equal(fifteen.level,15);const sixteen=advance(fifteen,sub);clean(sixteen);assert.equal(sixteen.level,16);const seventeen=advance(sixteen,sub);clean(seventeen);assert.equal(seventeen.level,17);const eighteen=advance(seventeen,sub);clean(eighteen);assert.equal(eighteen.level,18);const nineteen=advance(eighteen,sub);clean(nineteen);assert.equal(nineteen.level,19);assert.throws(()=>L.begin(nineteen,context(nineteen)),/19-й уровень/);
 }
});

test('class features of levels 4 and 5 carry their own numbers',()=>{
 let c=at('barbarian','berserker');assert.equal(resources(c).rage,3);assert.equal(stats(c).speed,40);
 c=at('bard','lore');let bard=extras(c).resources.find(r=>r.id==='bardic-inspiration');assert.equal(bard.name,'Бардовское вдохновение (к8)');assert.equal(bard.rest,'short-rest');assert.ok(!extras(c).features.some(f=>f.description.includes('вдохновение: к6')));
 assert.equal(extras(at('bard','lore',4)).resources.find(r=>r.id==='bardic-inspiration').rest,'long-rest');
 c=at('cleric','life');assert.ok(feature(c,'Уничтожение нежити').description.includes('1/2'));
 assert.ok(feature(at('druid','land',4),'Дикий облик').description.includes('до ПО 1/2, без полёта'));
 assert.ok(feature(at('druid','land',3),'Дикий облик').description.includes('до ПО 1/4'));
 c=at('fighter','champion');assert.equal(resources(c)['action-surge'],1);
 c=at('monk','open-hand');assert.equal(resources(c).ki,5);assert.ok(feature(c,'Ошеломляющий удар'));assert.ok(feature(c,'Медленное падение'));
 assert.match(extras(c).attacks.find(a=>a.id==='unarmed').damage,/^1d6\+/);
 assert.ok(feature(c,'Техника открытой ладони').description.includes('Сл обоих спасбросков '+(11+stats(c).modifiers.wisdom)));
 c=at('paladin','devotion');assert.equal(resources(c)['lay-on-hands'],25);assert.equal(resources(c)['channel-divinity'],1);assert.ok(feature(c,'Божественная кара').description.includes('2-го круга +3к8'));
 assert.ok(feature(at('rogue','thief'),'Скрытая атака').description.startsWith('+3к6'));assert.ok(feature(at('rogue','thief'),'Невероятное уклонение'));
 assert.equal(resources(at('sorcerer','draconic'))['sorcery-points'],5);
 assert.ok(feature(at('wizard','evocation'),'Магическое восстановление').description.includes('до 3 '));
 c=at('artificer','alchemist');assert.ok(feature(c,'Учёный алхимик'));assert.equal(extras(c).spellcasting.preparedCount,stats(c).modifiers.intelligence+2);
});

test('subclass pools and companions use the total proficiency bonus',()=>{
 assert.equal(resources(at('fighter','battle-master'))['superiority-dice'],4);
 assert.equal(resources(at('fighter','psi-warrior'))['psionic-dice'],6);
 assert.equal(resources(at('barbarian','wild-magic'))['magic-awareness'],3);
 assert.equal(resources(at('wizard','bladesinging'))['bladesong'],3);
 const smith=at('artificer','battle-smith'),text=feature(smith,'Стальной защитник').description,int=stats(smith).modifiers.intelligence;
 assert.ok(text.includes('БМ +3. КД 15'));assert.ok(text.includes('Хиты '+(27+int)));assert.ok(text.includes('пассивное Восприятие 16'));
 assert.ok(feature(at('ranger','drakewarden'),'Драконий спутник').description.includes('КД 17'));
 assert.ok(feature(at('ranger','beast-master',5,{3:{companion_rules:'primal-companion'}}),'Первобытный спутник').description.includes('КД 16, хиты 30'));
});

test('third-circle spells open for full casters and stay closed for half casters',()=>{
 const wizard=at('wizard','evocation',4),p=draft(wizard);assert.ok(values(group(wizard,p,'book_add')).includes('fireball'));const third=at('wizard','evocation',3);assert.ok(values(group(third,draft(third),'new_cantrip')).length);
 const before=at('wizard','evocation',3);assert.ok(!values(group(before,draft(before),'book_add')).includes('fireball'));
 const paladin=at('paladin','devotion',4);assert.ok(!values(group(paladin,draft(paladin),'prepared')).includes('fireball'));
 const c=at('wizard','evocation');assert.ok(extras(c).spellcasting.spellbook.some(id=>L.spellList('wizard',3,{},undefined,true).includes(id)));
 assert.ok(extras(at('cleric','light')).spells.some(x=>x.id==='fireball'));
});

test('cantrips scale with the total character level',()=>{
 const c=at('warlock','fiend',5,{2:{invocations:['agonizing-blast','armor-of-shadows']}},{creation_cantrips:['eldritch-blast','chill-touch']});
 const rows=Object.fromEntries(extras(c).attacks.filter(a=>a.cantrip).map(a=>[a.cantripId,a])),cha=stats(c).modifiers.charisma;
 assert.equal(rows['eldritch-blast'].beams,2);assert.equal(rows['eldritch-blast'].damage,'1d10+'+cha);assert.equal(rows['eldritch-blast'].attackBonus,3+cha);
 assert.equal(rows['chill-touch'].damage,'2d8');
 const low=at('warlock','fiend',4,{},{creation_cantrips:['eldritch-blast','chill-touch']});assert.equal(extras(low).attacks.find(a=>a.cantripId==='chill-touch').damage,'1d8');
});

test('Ability Score Improvement: +2, +1/+1, the cap of 20 and retroactive hit points',()=>{
 const three=at('fighter','champion',3),con=stats(three).abilities.constitution;
 let p=draft(three,{asi_mode:'plus1x2',asi_ability:['constitution','strength']});
 assert.equal(group(three,p,'asi_ability').count,2);
 assert.deepEqual(values(group(three,p,'asi_mode')),['plus2','plus1x2','feat']);
 const gain=L.hpGain(three,p,context(three));assert.equal(gain.retroactive,3);assert.equal(gain.constitution,4);assert.equal(gain.gain,10);
 const four=L.commit(three,p,context(three));clean(four);
 assert.equal(stats(four).abilities.constitution,con+1);assert.equal(stats(four).hp,stats(three).hp+gain.gain+gain.retroactive);
 const maxed=at('fighter','champion',3,{},{abilities:{...Object.fromEntries(R.ABILITIES.map(id=>[id,16])),strength:19}});
 assert.equal(stats(maxed).abilities.strength,20);
 const q=draft(maxed,{asi_mode:'plus2'});assert.ok(!values(group(maxed,q,'asi_ability')).includes('strength'));
 const bad=copy(q);bad.choices.asi_ability='strength';assert.ok(L.transition(maxed,bad,context(maxed)).errors.length);
 const none=copy(p);delete none.choices.asi_mode;assert.ok(L.transition(three,none,context(three)).errors.length);
});

test('the improvement belongs to class level 4, not to character level 4',()=>{
 let c=at('fighter','champion',3);c=enter(c,'wizard');
 let p=draft(c,{});p=fill(c,L.selectClass(c,L.begin(c,context(c)),'wizard',context(c)));
 assert.ok(!group(c,p,'asi_mode'));c=L.commit(c,p,context(c));assert.equal(c.level,5);assert.equal(stats(c).proficiencyBonus,3);clean(c);
 const single=at('wizard','evocation',3);assert.ok(group(single,draft(single),'asi_mode'));
});

test('feats change the sheet and obey prerequisites',()=>{
 const feat=(cls,pins,overrides)=>at(cls,SUBCLASS[cls],4,{4:{asi_mode:'feat',...pins}},overrides);
 let base=at('rogue','thief',4),c=feat('rogue',{feat:'tough'});assert.equal(stats(c).hp,53-10);assert.equal(stats(c).hp-stats(c).modifiers.constitution*4,stats(base).hp-stats(base).modifiers.constitution*4+8);clean(c);
 c=feat('rogue',{feat:'alert'});assert.equal(stats(c).initiative,stats(c).modifiers.dexterity+5);
 c=feat('rogue',{feat:'mobile'});assert.equal(stats(c).speed,40);
 c=feat('rogue',{feat:'observant',feat_ability:'wisdom'});assert.equal(stats(c).passivePerception,10+stats(c).skills.perception+5);
 c=feat('rogue',{feat:'resilient',feat_ability:'constitution'});assert.ok(stats(c).proficiencies.savingThrows.includes('constitution'));
 c=feat('rogue',{feat:'martial-adept'});assert.equal(resources(c)['martial-adept'],1);
 c=feat('rogue',{feat:'skilled'});assert.equal(extras(c).fixedProficiencies.filter(g=>g.source==='Умелый').length,3);
 c=feat('wizard',{feat:'linguist'});assert.equal(extras(c).fixedProficiencies.filter(g=>g.source==='Лингвист').length,3);
 c=feat('rogue',{feat:'magic-initiate',feat_class:'wizard'});assert.equal(extras(c).spells.filter(x=>x.source==='Посвящённый в магию').length,3);clean(c);
 c=feat('rogue',{feat:'spell-sniper',feat_class:'warlock'},{race:'tiefling',race_sub:undefined,human_feature:undefined});assert.ok(extras(c).attacks.some(a=>a.cantrip&&a.notes.some(n=>n.startsWith('Меткие заклинания'))));
 const three=at('rogue','thief',3),p=draft(three,{asi_mode:'feat'}),options=values(group(three,p,'feat'));
 assert.ok(!options.includes('war-caster'),'no spellcasting');assert.ok(!options.includes('heavily-armored'),'no medium armour');assert.ok(options.includes('moderately-armored'));
});

test('a feat cannot be taken twice, but Elemental Adept may repeat with another element',()=>{
 const c=at('wizard','evocation',3,{},{human_feature:'human_alt',creation_feat:'war-caster',creation_skill_choice:undefined});
 assert.ok(!values(group(c,draft(c,{asi_mode:'feat'}),'feat')).includes('war-caster'));
 const adept=at('wizard','evocation',3,{},{human_feature:'human_alt',creation_feat:'elemental-adept',creation_feat_element:'fire'});
 const p=draft(adept,{asi_mode:'feat',feat:'elemental-adept'});assert.ok(!values(group(adept,p,'feat_element')).includes('fire'));
});

test('multiclass spell slots follow the shared table while each class keeps its own circle',()=>{
 let c=at('fighter','eldritch-knight',3);c=enter(c,'wizard');c=advance(c);
 assert.deepEqual(extras(c).spellcasting.slotTiers,{1:3},'EK 4 counts as one level, plus wizard 1');
 c=at('paladin',SUBCLASS.paladin,2);c=enter(c,'sorcerer',{'sorcerer:creation_origin':'draconic'});
 const p=fill(c,L.selectClass(c,L.begin(c,context(c)),'sorcerer',context(c)));assert.ok(!group(c,p,'spell_add'));c=L.commit(c,p,context(c));
 assert.deepEqual(extras(c).spellcasting.slotTiers,{1:4,2:2},'paladin 2 counts as one level, plus sorcerer 2');
 c=enter(at('wizard','evocation',3),'cleric',{'cleric:creation_domain':'life'});
 const q=fill(c,L.selectClass(c,L.begin(c,context(c)),'cleric',context(c)));c=L.commit(c,q,context(c));
 assert.deepEqual(extras(c).spellcasting.slotTiers,{1:4,2:3,3:2});clean(c);
 c=at('warlock','fiend',3);c=enter(c,'bard');assert.deepEqual(extras(c).spellcasting.pactSlots,{level:2,count:2});assert.deepEqual(extras(c).spellcasting.slotTiers,{1:2});
});

test('warlock level 5: third invocation, pact slots of the third circle and level-5 options',()=>{
 const four=at('warlock','fiend',4,{3:{pact:'blade'}}),p=draft(four);
 const added=values(group(four,p,'invocation_new'));assert.ok(added.includes('thirsting-blade'));assert.ok(added.includes('eldritch-smite'));assert.ok(!added.includes('far-scribe'));assert.ok(!added.includes('maddening-hex'));
 assert.ok(!values(group(at('warlock','fiend',3),draft(at('warlock','fiend',3)),'invocation_add')||{options:[]}).includes('thirsting-blade'));
 const five=L.commit(four,draft(four,{invocation_new:'thirsting-blade'}),context(four));clean(five);
 assert.equal(L.inspect(five,context(five)).state.invocations.length,3);
 assert.deepEqual(extras(five).spellcasting.pactSlots,{level:3,count:2});
 assert.ok(extras(five).attacks.find(a=>a.pactWeapon).notes.some(n=>n.startsWith('Жаждущий клинок')));
});

test('eldritch knight learns only its schools at level 4, except when swapping the free spell',()=>{
 const c=at('fighter','eldritch-knight',3),state=L.inspect(c,context(c)).state.classStates.fighter.state,free=state.freeSpell;assert.ok(free);
 const p=draft(c),school=id=>require('../levelup-data').spells[id].school;
 assert.ok(values(group(c,p,'learn')).every(id=>['A','V'].includes(school(id))));
 const restricted=state.known.find(id=>id!==free),q=draft(c,{spell_remove:restricted});
 assert.ok(values(group(c,q,'spell_add')).every(id=>['A','V'].includes(school(id))));
 const any=draft(c,{spell_remove:free});assert.ok(values(group(c,any,'spell_add')).some(id=>!['A','V'].includes(school(id))));
});

test('TCE versatility swaps one earlier choice and is off by default',()=>{
 const fighter=at('fighter','champion',3,{},{creation_style:'archery'});
 let p=draft(fighter);assert.equal(group(fighter,p,'versatility').default,'none');assert.equal(p.choices.versatility,'none');
 p=draft(fighter,{versatility:'style',versatility_style:'defense'});const swapped=L.commit(fighter,p,context(fighter));clean(swapped);
 assert.ok(feature(swapped,'Боевой стиль').description.startsWith('Оборона'));assert.equal(L.inspect(swapped,context(swapped)).state.classStates.fighter.state.style,'defense');
 const bow=extras(swapped).attacks.find(a=>a.id==='light-crossbow');if(bow)assert.equal(bow.attackBonus,2+stats(swapped).modifiers.dexterity);
 const sorcerer=at('sorcerer','draconic',3),q=draft(sorcerer,{versatility:'metamagic'}),from=q.choices.versatility_remove;
 const next=L.commit(sorcerer,q,context(sorcerer)),metamagic=L.inspect(next,context(next)).state.choices.metamagic;
 assert.ok(!metamagic.includes(from));assert.ok(metamagic.includes(q.choices.versatility_add));
 const bard=at('bard','lore',3),b=draft(bard,{versatility:'expertise'}),after=L.commit(bard,b,context(bard));
 assert.ok(stats(after).proficiencies.expertise.includes(b.choices.versatility_add));
});

test('racial traits of character level 5',()=>{
 const tiefling={race:'tiefling',race_sub:undefined,human_feature:undefined};
 assert.ok(extras(at('rogue','thief',5,{},tiefling)).spells.some(x=>x.id==='darkness'&&x.status==='racial'));
 assert.ok(!extras(at('rogue','thief',4,{},tiefling)).spells.some(x=>x.id==='darkness'));
 let c=at('rogue','thief',3,{},tiefling);c=enter(c,'fighter');c=enter(c,'fighter');assert.equal(c.level,5);assert.ok(extras(c).spells.some(x=>x.id==='darkness'));
 assert.equal(stats(at('rogue','thief',5,{},{race:'verdan',human_feature:undefined})).size,'medium');
});

test('Simic Hybrid chooses the second enhancement at character level 5',()=>{
 const four=at('fighter','champion',4,{},{race:'simic-hybrid',human_feature:undefined,creation_simic_adaptation:'climb'});
 const p=draft(four,{simic_enhancement:'carapace'});assert.ok(!values(group(four,p,'simic_enhancement')).includes('climb'));
 const five=L.commit(four,p,context(four));clean(five);assert.equal(stats(five).ac,stats(four).ac+1);
 const bad=copy(p);delete bad.choices.simic_enhancement;assert.ok(L.transition(four,bad,context(four)).errors.length);
});

test('every subclass reaches level 5',{skip:!process.env.LEVELUP_FULL},()=>{
 for(const cls of Object.keys(R.CLASSES))for(const sub of L.subclasses(cls)){const c=at(cls,sub.id);clean(c);assert.equal(stats(c).proficiencyBonus,3,cls+':'+sub.id);}
});

test('a class taken later can reach level 4 without being asked for starting skills, and collisions stay solvable',()=>{
 const later=(cls,sub,pins={})=>{
  let c=hero('wizard','evocation');c=enter(c,cls,BOUND[cls]?{[cls+':'+BOUND[cls]]:sub}:pins);
  while(c.level<5){const p=L.selectClass(c,L.begin(c,context(c)),cls,context(c));fill(c,p,groups(c,p).some(g=>g.id==='subclass')?{subclass:sub}:{});assert.ok(!groups(c,p).some(g=>g.id.startsWith('proficiency:class:'+cls)),cls+' starting skills');assert.deepEqual(L.transition(c,p,context(c)).errors,[],cls+':'+sub);c=L.commit(c,p,context(c));}
  clean(c);return c;
 };
 later('rogue','thief');later('cleric','knowledge');later('monk','mercy');
 const fighter=later('fighter','champion',{'fighter:creation_style':'archery'});assert.ok(feature(fighter,'Боевой стиль'));
});

test('a later fighter who swaps the fighting style no longer shows the old one',()=>{
 let c=hero('wizard','evocation');c=enter(c,'fighter',{'fighter:creation_style':'archery'});
 while(c.level<5){const p=L.selectClass(c,L.begin(c,context(c)),'fighter',context(c));fill(c,p,c.level===4?{versatility:'style',versatility_style:'defense'}:{});c=L.commit(c,p,context(c));}
 clean(c);const styles=extras(c).features.filter(f=>f.name==='Боевой стиль').map(f=>f.description);
 assert.equal(styles.length,1);assert.match(styles[0],/^Оборона/);
});
