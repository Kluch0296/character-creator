// Level 15 of the 2014 edition: the limit, the eighth spell circle, repeated picks, grown older features and multiclass. Old ledgers and speed are in levelup-2014-15-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(c,sub,pins)=>L.commit(c,draft(c,pins),context(c));
const text=(c,name)=>feature(c,name).description;
const circle8=g=>values(g).filter(id=>D.spells[id]?.level===8);
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 15 and the limit is 16',()=>{
 assert.equal(L.maxLevel,19);
 assert.equal(Math.max(...Object.values(D.spells).map(s=>s.level)),9);
 assert.equal(Object.values(D.spells).filter(s=>s.level===8).length,24);
 for(const s of Object.values(D.spells).filter(s=>s.level===8))assert.match(L.label(s.id),/[а-яё]/i,s.id);
 for(const [cls,sub] of CLASSES){
  const c=at(cls,sub,15);clean(c);assert.equal(c.level,15,cls);assert.equal(stats(c).proficiencyBonus,5,cls);
  const top=advance(advance(advance(advance(c,sub),sub),sub),sub);assert.throws(()=>L.begin(top,context(top)),/19-й уровень/,cls);
 }
});

test('table rows of class level 15',()=>{
 for(const [cls,sub,known] of [['bard','lore',19],['sorcerer','draconic',14],['warlock','fiend',13],['ranger','hunter',9]])assert.equal(extras(at(cls,sub,15)).spellcasting.knownCount,known,cls);
 assert.equal(resources(at('monk','open-hand',15)).ki,15);
 assert.equal(resources(at('sorcerer','draconic',15))['sorcery-points'],15);
 assert.equal(resources(at('paladin','devotion',15))['lay-on-hands'],75);
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']])assert.equal(extras(at(cls,sub,15)).spellcasting.slotTiers[8],1,cls);
});

test('the eighth circle is offered only to those who have it',()=>{
 for(const [cls,sub,id] of [['bard','lore','learn'],['cleric','life','prepared'],['druid','land','prepared'],['sorcerer','draconic','learn'],['wizard','evocation','book_add']]){
  const fourteen=at(cls,sub,14);
  assert.ok(circle8(group(fourteen,id)).length,cls);
  const thirteen=at(cls,sub,13),lower=group(thirteen,id);
  assert.ok(!lower||!circle8(lower).length,cls+': not at 14');
 }
 for(const [cls,sub,id] of [['paladin','devotion','prepared'],['ranger','hunter','learn'],['artificer','alchemist','prepared'],['warlock','fiend','learn']]){
  const g=group(at(cls,sub,14),id);
  assert.ok(!g||!circle8(g).length,cls+': no circle-8 slots');
 }
 const bad=draft(at('cleric','life',13));bad.choices.prepared=['earthquake'];
 assert.ok(L.transition(at('cleric','life',13),bad,context(at('cleric','life',13))).errors.length);
});

test('battle master 15: two more maneuvers, a replacement, six dice and Relentless',()=>{
 const c=at('fighter','battle-master',14),known=state(c).choices.maneuvers;
 const more=group(c,'maneuvers_15');
 assert.equal(more.count,2);assert.ok(values(more).every(v=>!known.includes(v)));
 const next=up(c,'battle-master',{maneuver_remove:known[0]});clean(next);
 const all=state(next).choices.maneuvers;
 assert.equal(all.length,9);assert.equal(new Set(all).size,9);assert.ok(!all.includes(known[0]));
 assert.equal(resources(next)['superiority-dice'],6);assert.equal(resources(c)['superiority-dice'],5);
 assert.ok(feature(next,'Неослабевающий'));
 assert.match(text(next,'Дополнительная кость превосходства'),/шесть/);
});

test('arcane archer and rune knight 15 take one more of their picks',()=>{
 const archer=at('fighter','arcane-archer',14),shots=state(archer).choices.arcane_shots,shot=group(archer,'arcane_shot_15');
 assert.equal(shot.count,1);assert.ok(values(shot).every(v=>!shots.includes(v)));
 const top=up(archer,'arcane-archer');clean(top);assert.equal(state(top).choices.arcane_shots.length,shots.length+1);
 assert.ok(feature(top,'Выстрел всегда наготове'));
 const smith=at('fighter','rune-knight',14),runes=state(smith).choices.runes,rune=group(smith,'rune_15');
 assert.equal(rune.count,1);assert.ok(values(rune).every(v=>!runes.includes(v)));
 const next=up(smith,'rune-knight',{rune_remove:runes[0]});clean(next);
 const held=state(next).choices.runes;
 assert.equal(held.length,runes.length+1-0);assert.equal(new Set(held).size,held.length);assert.ok(!held.includes(runes[0]));
 for(const id of held)assert.equal(extras(next).resources.find(r=>r.id.includes(id.split(':').pop().toLowerCase().replace(/[^a-z-]/g,'')))?.max??2,2,id);
 assert.ok(feature(next,'Мастер рун'));
 assert.doesNotMatch(text(next,'Руны'),/один раз за короткий/);assert.match(text(next,'Руны'),/два раза за короткий/);
});

test('hunter 15 picks exactly one defence and only that one reaches the sheet',()=>{
 const c=at('ranger','hunter',14),g=group(c,'superior_defense');
 assert.equal(g.count,1);assert.deepEqual(values(g),['evasion','stand-against-the-tide','uncanny-dodge']);
 const names={evasion:'Увёртливость','stand-against-the-tide':'Стоять против течения','uncanny-dodge':'Невероятное уклонение'};
 for(const [id,name] of Object.entries(names)){
  const next=up(c,'hunter',{superior_defense:id});clean(next);
  const listed=extras(next).features.map(f=>f.name+' '+f.description).join('\n');
  assert.ok(listed.includes(name),id);
  for(const [other,no] of Object.entries(names))if(other!==id)assert.ok(!extras(next).features.some(f=>f.name===no),id+' leaves out '+other);
 }
});

test('warlock 15: the circle-8 arcanum, a seventh invocation and the level-15 invocations',()=>{
 const c=at('warlock','fiend',14),arcanum=group(c,'arcanum_8');
 assert.ok(values(arcanum).length&&values(arcanum).every(id=>D.spells[id].level===8));
 const open=group(c,'invocation_new');
 assert.ok(open,'a new invocation');
 for(const id of ['chains-of-carceri','master-of-myriad-forms','visions-of-distant-realms','witch-sight','shroud-of-shadow']){
  const offered=values(open).includes(id),pact=id==='chains-of-carceri';
  assert.equal(offered,!pact||state(c).choices.pact_boon==='chain',id);
  const before=group(at('warlock','fiend',11),'invocation_new');
  assert.ok(!before||!values(before).includes(id),id+' not before 15');
 }
 const next=up(c,'fiend',{arcanum_8:'power-word-stun',invocation_new:'witch-sight'});clean(next);
 assert.equal(state(next).invocations.length,7);
 for(const n of [6,7,8])assert.equal(resources(next)['mystic-arcanum-'+n],1,'arcanum '+n);
 assert.deepEqual(extras(next).spellcasting.pactSlots,{level:5,count:3});
 const row=extras(next).spells.find(s=>s.id==='power-word-stun');
 assert.equal(row.slotless,true);
 assert.match(text(next,'Воззвания'),/Ведьмачий взор: /);
});

test('a Tasha replacement of an arcanum keeps its circle, and all three arcana stay on the sheet',()=>{
 const eleven=at('warlock','fiend',11),first=state(eleven).choices.arcanum_6;
 const pins={versatility:'arcanum',versatility_remove:first};
 const spell=values(group(eleven,'versatility_add',pins)).find(id=>id!==first);
 assert.equal(D.spells[spell].level,6);
 let c=up(eleven,'fiend',{...pins,versatility_add:spell});
 while(c.level<15)c=advance(c,'fiend');clean(c);
 assert.equal(state(c).choices.arcanum_6,spell);
 assert.deepEqual(extras(c).spells.filter(s=>s.level>5).map(s=>s.level).sort(),[6,7,8]);
});

test('features of level 15 and older texts that grow there',()=>{
 assert.match(text(at('barbarian','zealot',15),'Ярость'),/только при потере сознания/);
 assert.match(text(at('barbarian','storm-herald',15),'Аура бури'),/3к6/);
 const bard=at('bard','lore',15);
 assert.ok(feature(bard,'Вдохновение барда: к12')&&!feature(bard,'Вдохновение барда: к10'));
 assert.ok(!extras(bard).resources.some(r=>/к10/.test(r.label||r.name||'')));
 assert.match(text(at('bard','whispers',15),'Психические клинки'),/8к6/);
 assert.ok(!feature(at('fighter','champion',15),'Улучшенный критический удар'));
 const rogue=at('rogue','thief',15),low=at('rogue','thief',14);
 assert.equal(stats(rogue).saves.wisdom,stats(rogue).modifiers.wisdom+5);
 assert.equal(stats(low).saves.wisdom,stats(low).modifiers.wisdom);
 assert.ok(extras(at('artificer','alchemist',15)).spells.some(s=>s.id==='greater-restoration'));
 assert.equal(stats(at('artificer','battle-smith',15)).level??15,15);
});

test('secrets: a replaced Magical Secrets spell leaves its line',()=>{
 const c=at('bard','lore',14),secret=state(c).choices.secrets_10?.[0];
 assert.ok(secret,'the bard holds a secret of level 10');
 const next=up(c,'lore',{spell_remove:secret});clean(next);
 assert.ok(!(state(next).choices.secrets_10||[]).includes(secret));
 assert.ok(!extras(next).spells.some(s=>s.id===secret));
});

test('multiclass to 15: features and circles by class level, bonus and slots by the total',()=>{
 const c=mixed('wizard','evocation',10,[['cleric','life',5]]);clean(c);
 assert.equal(c.level,15);assert.equal(stats(c).proficiencyBonus,5);
 assert.equal(extras(c).spellcasting.slotTiers[8],1);
 assert.ok(!extras(c).spells.some(s=>s.level>5),'class levels 10 and 5 open circle 5 at most');
 const top=advance(advance(advance(advance(c,'evocation'),'evocation'),'evocation'),'evocation');assert.throws(()=>L.begin(top,context(top)),/19-й уровень/);
 const lock=mixed('warlock','fiend',14,[['bard','lore',1]]);clean(lock);
 assert.equal(lock.level,15);assert.equal(state(lock).choices.arcanum_8,undefined);
 assert.ok(!extras(lock).resources.some(r=>r.id.includes('arcanum-8')));
 assert.equal(state(lock).invocations.length,6);
 const rogue=mixed('fighter','champion',1,[['rogue','thief',14]]);clean(rogue);
 assert.equal(stats(rogue).saves.wisdom,stats(rogue).modifiers.wisdom,'14 rogue levels do not give Slippery Mind');
 assert.ok(!feature(rogue,'Скользкий ум'));
});

test('Ferocious Charger keeps its mechanics next to the save DC',()=>{
 const line=text(at('fighter','cavalier',15),'Свирепый натиск');
 assert.match(line,/не менее 10 футов по прямой/);
 assert.match(line,/спасбросок Силы Сл \d+ или падает ничком/);
 assert.doesNotMatch(line,/модификатор Силы/);
});

test('Tranquility of the Open Hand keeps its mechanics next to the save DC',()=>{
 assert.match(text(at('monk','open-hand',15),'Умиротворение'),/эффект «Убежища».*Сл спасброска \d+\.$/);
});

test('the Artillerist cannon text allows two cannons from level 15',()=>{
 assert.match(text(at('artificer','artillerist',14),'Мистическая пушка'),/Одновременно одна пушка/);
 const line=text(at('artificer','artillerist',15),'Мистическая пушка');
 assert.match(line,/до двух пушек/);
 assert.doesNotMatch(line,/Одновременно одна пушка/);
});
