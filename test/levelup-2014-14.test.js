// Level 14 of the 2014 edition: tables, repeated picks, grown older features and multiclass. Old ledgers and speed are in levelup-2014-14-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed}=require('./fixtures/level-9');
const R=require('../rules');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(c,sub,pins)=>L.commit(c,draft(c,pins),context(c));
const text=(c,name)=>feature(c,name).description;
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 14 and the limit is 14',()=>{
 assert.equal(L.maxLevel,14);
 for(const [cls,sub] of CLASSES){
  const c=at(cls,sub,14);clean(c);assert.equal(c.level,14,cls);assert.equal(stats(c).proficiencyBonus,5,cls);
  assert.throws(()=>L.begin(c,context(c)),/14-й уровень/,cls);
 }
});

test('table rows of class level 14',()=>{
 for(const [cls,sub,known] of [['bard','lore',18],['sorcerer','draconic',13],['warlock','fiend',12],['ranger','hunter',8]])assert.equal(extras(at(cls,sub,14)).spellcasting.knownCount,known,cls);
 assert.equal(resources(at('monk','open-hand',14)).ki,14);assert.equal(resources(at('sorcerer','draconic',14))['sorcery-points'],14);
 assert.equal(resources(at('paladin','devotion',14))['lay-on-hands'],70);
 assert.match(text(at('monk','open-hand',14),'Ци'),/\+25 футов/);
 const artificer=at('artificer','alchemist',14);
 assert.equal(state(artificer).cantrips.length,4);assert.equal(state(artificer).infusions.length,10);
 assert.equal(resources(at('rogue','thief',14)).rage,undefined);assert.match(text(at('rogue','thief',14),'Скрытая атака'),/\+7к6/);
});

test('bard: second Magical Secrets adds to the first pick and offers nothing already held',()=>{
 const thirteen=at('bard','lore',13),p=draft(thirteen),g=groups(thirteen,p).find(x=>x.id==='secrets_14');
 assert.equal(g.count,2);
 const held=new Set([...state(thirteen).known,...state(thirteen).cantrips,...state(thirteen).choices.magical_secrets]);
 assert.ok(!values(g).some(id=>held.has(id)));
 assert.ok(!groups(thirteen,p).some(x=>x.id==='secrets_10'||x.id==='learn'));
 const c=L.commit(thirteen,p,context(thirteen)),s=state(c);clean(c);
 const picked=[p.choices.secrets_14].flat();
 assert.equal(s.choices.secrets_10.length,4);assert.ok(picked.every(id=>s.known.includes(id)&&s.choices.secrets_10.includes(id)));
 for(const id of s.choices.secrets_10)assert.match(text(c,'Тайны магии'),new RegExp(L.label(id).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),id);
});

test('artificer: a fourth cantrip that is not one already known, and level-14 replicas and armour infusion',()=>{
 const c=at('artificer','armorer',13),p=draft(c),g=groups(c,p).find(x=>x.id==='new_cantrip');
 assert.ok(!values(g).some(id=>state(c).cantrips.includes(id)));
 const infusions=values(groups(c,p).find(x=>x.id==='infusion_new'));
 for(const id of D.replicaItemsByLevel[14])assert.ok(infusions.includes('replicate:'+id),id);
 assert.ok(infusions.includes('arcane-propulsion-armor'));assert.equal(L.label('arcane-propulsion-armor'),'Движимый магией доспех');
 assert.ok(!values(groups(at('artificer','armorer',12),draft(at('artificer','armorer',12))).find(x=>x.id==='infusion_add'||x.id==='infusion_remove')).includes('replicate:amulet-of-health'));
});

test('ranger: a third favoured enemy and its language, never the two known ones; Favoured Foe grows instead',()=>{
 const thirteen=at('ranger','hunter',13,{6:{enemy_new:'dragons'}}),p=draft(thirteen,{enemy_14:'humanoids'});
 const list=groups(thirteen,p),enemies=values(list.find(x=>x.id==='enemy_14'));
 assert.ok(!enemies.includes('dragons')&&!enemies.includes(thirteen.creation_favored_enemy));
 assert.equal(list.find(x=>x.id==='humanoids_14').count,2);
 const c=L.commit(thirteen,p,context(thirteen));clean(c);
 assert.match(text(c,'Третий избранный враг'),/гуманоидов/);assert.match(text(c,'Ещё один избранный враг'),/Драконы/);
 const foe=at('ranger','hunter',13,{},{creation_favored_feature:'favored-foe'});
 assert.ok(!group(foe,'enemy_14'));assert.match(text(foe,'Избранный противник'),/1к6/);
 assert.match(text(advance(foe,'hunter'),'Избранный противник'),/1к8/);
});

test('totem attunement is its own pick, separate from the spirit and the aspect',()=>{
 const c=at('barbarian','totem-warrior',14,{3:{totem:'bear'},6:{totem_aspect:'eagle'},14:{totem_attunement:'tiger'}});clean(c);
 assert.match(text(c,'Гармония тотема'),/^Тигр/);
 assert.deepEqual([state(c).choices.totem,state(c).choices.totem_aspect,state(c).choices.totem_attunement],['bear','eagle','tiger']);
});

test('older features grow at 14',()=>{
 const war=at('cleric','war',14);assert.match(text(war,'Божественный удар'),/2к8/);assert.ok(extras(war).attacks.some(a=>(a.notes||[]).some(n=>n.startsWith('Божественный удар: раз за свой ход +2к8'))));
 assert.match(text(at('cleric','war',13),'Божественный удар'),/1к8/);
 assert.match(text(war,'Уничтожение нежити'),/опасности 3/);
 assert.match(text(at('barbarian','ancestral-guardian',14),'Щит предков'),/на 4к6/);
 assert.match(text(at('druid','spores',14),'Ореол спор'),/1к10/);
 assert.match(text(at('bard','creation',14),'Представление созидания'),/Огромный или меньше/);
 assert.match(text(at('barbarian','giant',14),'Стихийный тесак'),/\+2к6/);
 const seer=at('wizard','divination',14);assert.equal(resources(seer).portent,3);assert.match(text(seer,'Предзнаменование'),/три к20/);
});

test('Diamond Soul gives every saving throw; Blessed Strikes stays 1к8',()=>{
 const monk=at('monk','open-hand',14),s=stats(monk);
 assert.deepEqual([...R.resolveProficiencies(monk,extras(monk)).savingThrows].sort(),['charisma','constitution','dexterity','intelligence','strength','wisdom']);
 for(const [id,value] of Object.entries(s.saves))assert.equal(value,s.modifiers[id]+5,id);
 const blessed=at('cleric','war',14,{8:{'variant_blessed-strikes':'yes'}});
 assert.match(text(blessed,'Благословенные удары'),/1к8/);assert.ok(!feature(blessed,'Божественный удар'));
});

test('harness divine power: the paladin gains uses at 7 and 15, the cleric at 6 and 18',()=>{
 const uses=c=>resources(c)['harness-divine-power'];
 const paladin={3:{'variant_harness-divine-power':'yes'}},cleric={2:{'variant_harness-divine-power':'yes'}};
 assert.equal(uses(at('paladin','devotion',6,paladin)),1);assert.equal(uses(at('paladin','devotion',7,paladin)),2);assert.equal(uses(at('paladin','devotion',14,paladin)),2);
 assert.equal(uses(at('cleric','life',5,cleric)),1);assert.equal(uses(at('cleric','life',6,cleric)),2);assert.equal(uses(at('cleric','life',14,cleric)),2);
});

test('multiclass up to total 14: class features follow the class level, the bonus the total',()=>{
 const c=mixed('cleric','war',13,[['fighter','champion',1]]);clean(c);assert.equal(c.level,14);assert.equal(stats(c).proficiencyBonus,5);
 assert.match(text(c,'Божественный удар'),/1к8/);assert.match(text(c,'Уничтожение нежити'),/опасности 2/);
 const monk=mixed('fighter','champion',1,[['monk','open-hand',13]]);clean(monk);
 assert.ok(!feature(monk,'Алмазная душа'));
 const pair=mixed('bard','valor',13,[['fighter','champion',1]]);assert.equal(pair.level,14);assert.ok(!feature(pair,'Боевая магия'));
});
