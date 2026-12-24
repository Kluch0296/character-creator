// Level 16 of the 2014 edition: the limit, grown numbers, the sixth and fifth increases, rune swaps at every fighter level and multiclass. Old ledgers and speed are in levelup-2014-16-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed,create}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(c,sub,pins)=>L.commit(c,draft(c,pins),context(c));
const text=(c,name)=>feature(c,name).description;
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 16 with an increase and the limit is 16',()=>{
 assert.equal(L.maxLevel,19);
 assert.equal(Math.max(...Object.values(D.spells).map(s=>s.level)),9);
 for(const [cls,sub] of CLASSES){
  const c=at(cls,sub,16);clean(c);assert.equal(c.level,16,cls);assert.equal(stats(c).proficiencyBonus,5,cls);
  assert.ok(c.advancement.entries.at(-1).choices.asi_mode,cls+': ability score improvement');
  assert.ok(!extras(c).spells.some(s=>s.level>8),cls);
  const top=advance(advance(advance(c,sub),sub),sub);assert.throws(()=>L.begin(top,context(top)),/19-й уровень/,cls);
 }
});

test('table numbers of class level 16',()=>{
 const rage=n=>text(at('barbarian','zealot',n),'Ярость');
 assert.match(rage(16),/\+4 к урону рукопашных/);assert.match(rage(15),/\+3 к урону рукопашных/);
 assert.equal(resources(at('barbarian','zealot',16)).rage,5);
 assert.equal(resources(at('monk','open-hand',16)).ki,16);
 assert.equal(resources(at('sorcerer','draconic',16))['sorcery-points'],16);
 assert.equal(resources(at('paladin','devotion',16))['lay-on-hands'],80);
 for(const [cls,sub,known] of [['bard','lore',19],['sorcerer','draconic',14],['warlock','fiend',13],['ranger','hunter',9]])assert.equal(extras(at(cls,sub,16)).spellcasting.knownCount,known,cls);
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){
  const casting=extras(at(cls,sub,16)).spellcasting;assert.equal(casting.knownCount,11,sub);assert.equal(casting.slotTiers[3],3,sub);
 }
 const wizard=at('wizard','evocation',15);assert.equal(state(advance(wizard,'evocation')).book.length,state(wizard).book.length+2);
 assert.deepEqual(extras(at('warlock','fiend',16)).spellcasting.pactSlots,{level:5,count:3});
 assert.equal(state(at('warlock','fiend',16)).invocations.length,7);
});

test('dragonborn breathes 5d6 at 16 and 4d6 at 15',()=>{
 const breath=n=>feature(at('barbarian','zealot',n,{},{race:'dragonborn',creation_dragonborn_ancestry:'gold'}),'Оружие дыхания').description;
 assert.match(breath(15),/4к6/);assert.match(breath(16),/5к6/);
});

test('Inspiring Leader names the total character level',()=>{
 const lead=n=>feature(at('bard','lore',n,{4:{asi_mode:'feat',feat:'inspiring-leader'}}),'Черта: Воодушевляющий лидер').description;
 assert.match(lead(16),/временные хиты: 16 \+ модификатор Харизмы/);assert.match(lead(15),/временные хиты: 15 \+/);
});

test('the sixth increase of a fighter and the fifth of a rogue keep the limit of 20 and do not repeat feats',()=>{
 const counts=c=>c.advancement.entries.filter(e=>e.choices.asi_mode).length;
 assert.equal(counts(at('fighter','champion',16)),6);
 assert.equal(counts(at('rogue','thief',16)),5);
 // The fixture hero is a human with +1 to every score: 19 here is 20 on the sheet.
 const full={strength:19,dexterity:19,constitution:19,intelligence:19,wisdom:19,charisma:19};
 const c=at('fighter','champion',15,{},{abilities:full}),mode=group(c,'asi_mode');
 assert.deepEqual(values(mode),['feat'],'only a feat is left when every score is 20');
 const offered=values(group(c,'feat',{asi_mode:'feat'}));
 assert.ok(offered.length);
 const held=c.advancement.entries.flatMap(e=>[e.choices.feat||[]].flat()).filter(id=>id!=='elemental-adept');
 for(const id of held)assert.ok(!offered.includes(id),id+' is not offered twice');
 const keep=Object.fromEntries([4,6,8,12,14].map(n=>[n,{asi_mode:'feat'}]));
 const nineteen=at('fighter','champion',15,keep,{abilities:{...full,strength:17}});
 const raised=up(nineteen,'champion',{asi_mode:'plus2',asi_ability:'strength'});clean(raised);
 assert.equal(stats(raised).abilities.strength,20);
 assert.ok(!values(group(nineteen,'asi_ability',{asi_mode:'plus2'})).includes('dexterity'),'a score of 20 is not raised');
});

test('multiclass order: the class level decides which level brings an increase',()=>{
 const c=mixed('fighter','champion',11,[['rogue','thief',4]]);clean(c);
 assert.equal(c.level,15);
 const p=L.selectClass(c,L.begin(c,context(c)),'fighter',context(c));
 assert.ok(groups(c,p).some(g=>g.id==='asi_mode'),'fighter 12');
 const q=L.selectClass(c,L.begin(c,context(c)),'rogue',context(c));
 assert.ok(!groups(c,q).some(g=>g.id==='asi_mode'),'rogue 5');
});

test('TCE replacements are offered on the increase of level 16, including the circle-8 arcanum',()=>{
 const c=at('warlock','fiend',15),old=state(c).choices.arcanum_8;
 const pins={versatility:'arcanum',versatility_remove:old};
 const spell=values(group(c,'versatility_add',pins)).find(id=>id!==old&&D.spells[id].level===8);
 assert.ok(spell);
 const next=up(c,'fiend',{...pins,versatility_add:spell});clean(next);
 assert.equal(state(next).choices.arcanum_8,spell);
 assert.deepEqual(extras(next).spells.filter(s=>s.level===8).map(s=>s.id),[spell]);
 for(const [cls,sub] of [['fighter','champion'],['bard','lore'],['cleric','life']])assert.ok(group(at(cls,sub,15),'versatility'),cls);
});

test('battle master: maneuvers and dice in the Combat Superiority text follow the level',()=>{
 for(const [level,words,die] of [[3,'Три приёма и четыре кости','к8'],[7,'Пять приёмов и пять костей','к8'],[10,'Семь приёмов и пять костей','к10'],[15,'Девять приёмов и шесть костей','к10'],[16,'Девять приёмов и шесть костей','к10']]){
  const c=at('fighter','battle-master',level);
  assert.ok(text(c,'Боевое превосходство').startsWith(words+' превосходства '+die),level+': '+text(c,'Боевое превосходство'));
  assert.equal(state(c).choices.maneuvers.length,{3:3,7:5,10:7,15:9,16:9}[level],String(level));
 }
});

test('rune knight: a rune can be swapped at every fighter level, and keeping them is the default',()=>{
 for(const level of [4,5,6,8,9,11,12,13,14,16]){
  const c=at('fighter','rune-knight',level-1),g=group(c,'rune_remove');
  assert.ok(g,'level '+level);assert.equal(g.default,'none');assert.equal(values(g)[0],'none');
  const held=state(c).choices.runes,fresh=values(group(c,'rune_add',{rune_remove:held[0]}))[0];
  const next=up(c,'rune-knight',{rune_remove:held[0],rune_add:fresh});clean(next);
  const now=state(next).choices.runes;
  assert.equal(now.length,held.length,'level '+level);assert.ok(now.includes(fresh)&&!now.includes(held[0]),'level '+level);
  // An entry without an answer — every journal written before this — keeps the runes.
  const kept=up(c,'rune-knight');delete kept.advancement.entries.at(-1).choices.rune_remove;clean(kept);
  assert.deepEqual(state(kept).choices.runes,held,'level '+level);
 }
 assert.ok(!group(at('fighter','rune-knight',2),'rune_remove'),'the level that teaches the first runes');
 assert.ok(!group(at('fighter','champion',15),'rune_remove'));
 const late=at('fighter','rune-knight',5),swap=group(late,'rune_add',{rune_remove:state(late).choices.runes[0]});
 assert.ok(!values(swap).some(id=>/storm|hill/.test(id)),'runes of level 7 are not offered at 6');
 const c=at('fighter','rune-knight',15),held=state(c).choices.runes;
 const stray=draft(c,{rune_remove:held[0]});delete stray.choices.rune_add;
 assert.ok(L.transition(c,stray,context(c)).errors.length,'a removed rune needs its replacement');
});

test('rune knight: a multiclass hero swaps only on fighter levels',()=>{
 const c=mixed('fighter','rune-knight',3,[['wizard','evocation',2]]);clean(c);
 const fighter=L.selectClass(c,L.begin(c,context(c)),'fighter',context(c)),wizard=L.selectClass(c,L.begin(c,context(c)),'wizard',context(c));
 assert.ok(groups(c,fighter).some(g=>g.id==='rune_remove'),'fighter 4');
 assert.ok(!groups(c,wizard).some(g=>g.id==='rune_remove'),'wizard 3');
});

test('multiclass to 16: features by class level, bonus and slots by the total',()=>{
 const c=mixed('barbarian','zealot',15,[['fighter','champion',1]]);clean(c);
 assert.equal(c.level,16);assert.match(text(c,'Ярость'),/\+3 к урону рукопашных/,'15 barbarian levels keep +3');
 const full=mixed('wizard','evocation',12,[['cleric','life',4]]);clean(full);
 assert.equal(stats(full).proficiencyBonus,5);assert.equal(extras(full).spellcasting.slotTiers[8],1);
 assert.ok(!extras(full).spells.some(s=>s.level>6),'class level 12 opens circle 6 at most');
 const top=advance(advance(advance(full,'evocation'),'evocation'),'evocation');assert.throws(()=>L.begin(top,context(top)),/19-й уровень/);
 const paladin=mixed('paladin','devotion',15,[['rogue','thief',1]]);clean(paladin);
 assert.equal(resources(paladin)['lay-on-hands'],75);
});
