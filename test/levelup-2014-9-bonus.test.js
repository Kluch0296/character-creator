// Level 9 of the 2014 edition: proficiency +4 wherever it shows, and the class features of the level.
const test=require('node:test');
const assert=require('node:assert/strict');
const {extras,stats,at,resources,feature,mixed}=require('./fixtures/level-9');

test('texts that grow with the class level: the unwavering mark, awareness spells and the ki limit',()=>{
 assert.ok(extras(at('fighter','cavalier')).features.some(f=>f.description.includes('+4 к урону (половина уровня воина')));
 const ranger=extras(at('ranger','hunter',9,{3:{'variant_primal-awareness':'yes'}}));
 for(const id of ['speak-with-animals','beast-sense','speak-with-plants'])assert.ok(ranger.spells.some(x=>x.id===id&&x.source==='Первобытная осведомлённость'),id);
 assert.ok(feature(at('monk','four-elements'),'Предел ци на заклинание'));assert.ok(!feature(at('monk','four-elements',8),'Предел ци на заклинание'));
});

test('proficiency bonus +4 reaches skills, saves, attacks, spell numbers and feature texts',()=>{
 const c=at('wizard','evocation'),e=extras(c),s=stats(c),int=s.modifiers.intelligence;
 assert.equal(s.proficiencyBonus,4);
 assert.equal(s.saves.intelligence,int+4);assert.equal(e.spellcasting.attackBonus,4+int);assert.equal(e.spellcasting.saveDC,12+int);
 for(const attack of e.attacks.filter(a=>a.proficient&&a.attackBonus!==undefined))assert.equal(attack.attackBonus,4+s.modifiers[attack.ability],attack.id);
 for(const attack of e.attacks.filter(a=>a.cantrip&&a.save))assert.equal(attack.save.dc,12+s.modifiers[attack.ability],attack.id);
 assert.ok(feature(at('monk','open-hand'),'Ци').description.startsWith('Сл '+(12+stats(at('monk','open-hand')).modifiers.wisdom)));
 const beast=at('barbarian','beast'),bs=stats(beast);
 for(const attack of extras(beast).attacks.filter(a=>a.id.startsWith('beast-'))){assert.equal(attack.attackBonus,4+bs.modifiers.strength,attack.id);assert.equal(attack.damageBonus,bs.modifiers.strength+3,attack.id+': rage damage +3');}
 assert.ok(feature(beast,'Ярость').description.includes('+3 к урону'));
 assert.ok(feature(at('barbarian','beast',8),'Ярость').description.includes('+2 к урону'));
 // Resources that are worth the proficiency bonus.
 assert.equal(resources(at('wizard','bladesinging')).bladesong,4);
 assert.equal(resources(at('fighter','psi-warrior'))['psionic-dice'],8);
 assert.equal(resources(at('artificer','armorer'))['defensive-field'],4);
 assert.equal(resources(at('artificer','armorer',8))['defensive-field'],3);
 assert.ok(feature(at('artificer','battle-smith'),'Стальной защитник').description.includes('БМ +4'));
 assert.ok(feature(at('ranger','drakewarden'),'Драконий спутник').description.includes('БМ +4'));
});

test('Jack of All Trades is half the proficiency bonus and does not stack with Remarkable Athlete',()=>{
 for(const [level,half] of [[5,1],[8,1],[9,2]]){
  const c=at('bard','lore',level),s=stats(c),skill=Object.keys(s.skills).find(id=>!s.proficiencies.skills.includes(id));
  const ability=require('../rules').SKILL_ABILITIES[skill];
  assert.equal(s.skills[skill],s.modifiers[ability]+half,'level '+level);
  assert.equal(s.initiative,s.modifiers.dexterity+half,'initiative at level '+level);
  assert.ok(feature(c,'Мастер на все руки').description.startsWith('+'+half+' '),'text at level '+level);
 }
 const c=mixed('fighter','champion',7,[['bard',null,2]]),s=stats(c);
 assert.equal(c.level,9);assert.equal(s.proficiencyBonus,4);
 assert.equal(s.initiative,s.modifiers.dexterity+2);
 const R=require('../rules'),skill=Object.keys(s.skills).find(id=>!s.proficiencies.skills.includes(id)&&R.SKILL_ABILITIES[id]==='strength'||!s.proficiencies.skills.includes(id)&&R.SKILL_ABILITIES[id]==='dexterity');
 assert.equal(s.skills[skill],s.modifiers[R.SKILL_ABILITIES[skill]]+2);
});

test('class features of level 9 carry their own numbers',()=>{
 assert.ok(feature(at('barbarian','berserker'),'Сильный критический удар'));
 const bard=at('bard','lore');assert.ok(feature(bard,'Песнь отдыха (к8)'));assert.ok(!feature(bard,'Песнь отдыха (к6)'));
 assert.equal(resources(at('fighter','champion')).indomitable,1);
 const scout=at('rogue','scout'),eight=at('rogue','scout',8);assert.equal(stats(scout).speed,stats(eight).speed+10);
 assert.equal(stats(at('rogue','scout',9,{},{race:'tabaxi',race_sub:undefined,human_feature:undefined})).climb,30);
 const alchemist=at('artificer','alchemist');
 assert.equal(resources(alchemist)['restorative-reagents'],Math.max(1,stats(alchemist).modifiers.intelligence));
 assert.ok(extras(alchemist).spells.some(s=>s.id==='lesser-restoration'&&s.slotless));
 assert.equal(resources(at('artificer','battle-smith'))['arcane-jolt'],3);
 assert.ok(feature(at('artificer','armorer'),'Инфузии').description.includes('ещё 2 предмета'));
 assert.ok(feature(at('artificer','artillerist'),'Мистическая пушка').description.includes('+1к8'));
 assert.ok(feature(at('paladin','devotion'),'Божественная кара').description.includes('3-го круга +4к8'));
 assert.ok(feature(at('wizard','evocation'),'Магическое восстановление').description.includes('до 5 '));
});
