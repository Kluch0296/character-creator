// Level 10 of the 2014 edition: class tables and every new pick. Multiclass and journals are in levelup-2014-10-multi.test.js,
// the sheet in lss-level-10.test.js, the features of every subclass in the walk (levelup-2014-walk-*.test.js).
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context}=require('./fixtures/level-9');
const R=require('../rules');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const own=(c,id)=>state(c).choices[id]||[];

test('bard: two skills of expertise, the d10 die and Magical Secrets inside the known spells',()=>{
 const nine=at('bard','lore',9),p=draft(nine),all=groups(nine,p),secrets=all.find(g=>g.id==='secrets_10');
 assert.equal(secrets.count,2);assert.ok(!all.some(g=>g.id==='learn'),'both new spells are the secrets');
 assert.ok(secrets.options.some(o=>o.value==='fireball')===!state(nine).choices.magical_secrets.includes('fireball'));
 assert.ok(secrets.options.some(o=>D.spells[o.value].level===0),'a cantrip of any class is allowed');
 assert.ok(secrets.options.every(o=>D.spells[o.value].level<=5));
 for(const id of [...state(nine).known,...state(nine).cantrips,...state(nine).choices.magical_secrets])assert.ok(!values(secrets).includes(id),id+' is held');
 const replacing=group(nine,'spell_add',{spell_remove:state(nine).known[0],secrets_10:['fireball','eldritch-blast']});
 assert.ok(!values(replacing).includes('fireball'));
 const ten=advance(nine,'lore',{secrets_10:['fireball','eldritch-blast'],spell_remove:'none'});clean(ten);
 assert.equal(state(ten).known.length,state(nine).known.length+2);
 const spells=extras(ten).spells;
 assert.equal(spells.find(s=>s.id==='eldritch-blast').status,'cantrip');assert.equal(spells.find(s=>s.id==='fireball').status,'known');
 assert.equal(own(ten,'expertise').length,4);assert.equal(new Set(own(ten,'expertise')).size,4);
 assert.ok(extras(ten).resources.some(r=>r.name==='Бардовское вдохновение (к10)'));
 assert.match(feature(ten,'Острое словцо').description,/бросьте его кость/);
 assert.match(feature(at('bard','glamour',10),'Мантия вдохновения').description,/получает 11 временных/);
 assert.match(feature(at('bard','whispers',10),'Психические клинки').description,/5к6/);
 assert.match(feature(at('bard','swords',10),'Росчерк клинка').description,/к10/);
 assert.match(feature(at('bard','spirits',10),'Истории из-за пределов').description,/10\. Дракон[\s\S]*Кость к10\./);
});

test('sorcerer takes a third metamagic option and never one already held',()=>{
 const nine=at('sorcerer','wild',9),held=own(nine,'metamagic'),g=group(nine,'metamagic_10');
 assert.ok(g.options.length&&held.every(id=>!values(g).includes(id)));
 const ten=advance(nine,'wild');assert.equal(own(ten,'metamagic').length,3);
 for(const id of own(ten,'metamagic'))assert.ok(feature(ten,'Метамагия').description.includes(L.label(id)),id);
});

test('battle master, arcane archer and rune knight learn more and may swap',()=>{
 const nine=at('fighter','battle-master',9),known=own(nine,'maneuvers'),p=draft(nine,{maneuver_remove:known[0]}),add=groups(nine,p).find(g=>g.id==='maneuver_add');
 assert.ok(add&&!values(add).some(id=>known.includes(id)||p.choices.maneuvers_10.includes(id)));
 const ten=advance(nine,'battle-master',{maneuver_remove:known[0]});clean(ten);
 assert.equal(own(ten,'maneuvers').length,7);assert.ok(!own(ten,'maneuvers').includes(known[0]));
 assert.ok(extras(ten).resources.some(r=>r.name==='Кости превосходства (к10)'&&r.max===5));
 const archer=at('fighter','arcane-archer',10);clean(archer);assert.equal(own(archer,'arcane_shots').length,4);assert.equal(new Set(own(archer,'arcane_shots')).size,4);
 const before=at('fighter','rune-knight',9),runes=own(before,'runes'),swap=advance(before,'rune-knight',{rune_remove:runes[0]});clean(swap);
 assert.equal(own(swap,'runes').length,4);assert.ok(!own(swap,'runes').includes(runes[0]));
 assert.match(feature(swap,'Мощь великана').description,/\+1к8 урона/);
});

test('champion: the second fighting style is new and counts in the numbers',()=>{
 const nine=at('fighter','champion',9),first=nine.creation_style,g=group(nine,'style_10');
 assert.ok(g.options.length&&!values(g).some(id=>id.replace(/-fighting$|-weapon$/,'')===String(first).replace('_','-')));
 for(const id of values(g)){
  const ten=advance(nine,'champion',{style_10:id});clean(ten);
  assert.equal(feature(ten,'Дополнительный боевой стиль').description.startsWith(L.label(id)),true,id);
  assert.equal(feature(ten,'Боевой стиль').description,feature(nine,'Боевой стиль').description,id);
 }
 const attacks=c=>Object.fromEntries(extras(c).attacks.map(a=>[a.id,[a.attackBonus,a.damageBonus]]));
 if(values(g).includes('defense'))assert.equal(stats(advance(nine,'champion',{style_10:'defense'})).ac,stats(nine).ac+(extras(nine).armor?1:0));
 if(values(g).includes('archery')){const ten=advance(nine,'champion',{style_10:'archery'});for(const a of extras(ten).attacks.filter(x=>x.properties?.includes('ranged')))assert.equal(a.attackBonus,attacks(nine)[a.id][0]+2,a.id);}
 if(values(g).includes('superior-technique')){
  const ten=advance(nine,'champion',{style_10:'superior-technique'});clean(ten);
  assert.equal(resources(ten)['superior-technique'],1);assert.ok(feature(ten,'Превосходная техника'));
 }
});

test('ranger: a third terrain, Hide in Plain Sight or Nature’s Veil, and Tireless with the Deft Explorer',()=>{
 const nine=at('ranger','hunter',9),terrain=group(nine,'terrain_10');
 assert.ok(!values(terrain).includes(nine.creation_terrain)&&!values(terrain).includes(state(nine).choices.terrain_new));
 const kept=advance(nine,'hunter',{'variant_natures-veil':'no'});assert.ok(feature(kept,'Маскировка на виду'));assert.ok(!resources(kept)['natures-veil']);
 const veil=advance(nine,'hunter',{'variant_natures-veil':'yes'});assert.ok(!feature(veil,'Маскировка на виду'));assert.equal(resources(veil)['natures-veil'],4);
 const deft=at('ranger','hunter',10,{},{creation_explorer_feature:'deft-explorer'});clean(deft);
 assert.ok(feature(deft,'Ловкий исследователь: Неутомимый'));assert.equal(resources(deft).tireless,4);assert.ok(!own(deft,'terrain_10').length);
});

test('barbarian: Primal Knowledge gives a second skill, storm and spirit numbers grow',()=>{
 const yes={3:{'variant_primal-knowledge':'yes'}},nine=at('barbarian','berserker',9,yes),g=group(nine,'primal_skill_10');
 assert.ok(g.options.length);const ten=advance(nine,'berserker');clean(ten);
 assert.ok(R.resolveProficiencies(ten,extras(ten)).skills.includes(ten.advancement.entries.at(-1).choices.primal_skill_10));
 const no=at('barbarian','berserker',9);assert.ok(!group(no,'primal_skill_10'));
 for(const [environment,text] of [['desert','по 4 урона огнём'],['tundra','получает 4 временных хита'],['sea','получает 2к6 урона молнией']])
  assert.ok(feature(at('barbarian','storm-herald',10,{3:{storm_environment:environment}}),'Аура бури').description.includes(text),environment);
 assert.match(feature(at('barbarian','ancestral-guardian',10),'Щит предков').description,/на 3к6/);
});

test('subclass numbers of level 10: spores, stars, samurai, tentacles, spells and enhanced infusions',()=>{
 assert.match(feature(at('druid','spores',10),'Ореол спор').description,/1к8/);
 assert.match(extras(at('druid','stars',10)).attacks.find(a=>a.id==='starry-archer').damage,/^2d8/);
 assert.match(feature(at('fighter','samurai',10),'Боевой дух').description,/10 временных/);
 const fathomless=at('warlock','fathomless',10);assert.match(feature(fathomless,'Щупальце глубин').description,/2к8 урона холодом/);
 assert.ok(extras(fathomless).spells.some(s=>s.id==='evards-black-tentacles'));
 const transmuter=at('wizard','transmutation',10);assert.ok(state(transmuter).book.includes('polymorph'));assert.equal(resources(transmuter).shapechanger,1);
 assert.equal(state(transmuter).book.filter(id=>id==='polymorph').length,1);
 const smith=at('artificer','battle-smith',9,{2:{infusions:['enhanced-weapon','enhanced-defense','homunculus-servant','mind-sharpener']}}),ten=advance(smith,'battle-smith');
 const bonus=c=>extras(c).attacks.find(a=>a.id.endsWith('-battle-ready-enhanced-weapon'));
 if(bonus(smith))assert.equal(bonus(ten).attackBonus,bonus(smith).attackBonus+1);
 assert.match(feature(ten,'Инфузии').description,/Улучшенное оружие|Улучшенное/);assert.ok(feature(ten,'Инфузии').description.includes('+2'));
 assert.equal(state(ten).infusions.length,8);
 const offered=values(group(smith,'infusion_new'));
 for(const id of ['replicate:cloak-of-protection','replicate:winged-boots','helm-of-awareness'])assert.ok(offered.includes(id),id);
 assert.ok(!values(group(at('artificer','battle-smith',8),'infusion_add',{infusion_remove:'mind-sharpener'})||{options:[]}).includes('replicate:winged-boots'));
});

test('rogue takes an ability score improvement at class level 10',()=>{
 const nine=at('rogue','thief',9),ten=advance(nine,'thief',{asi_mode:'plus2',asi_ability:'dexterity'});clean(ten);
 assert.equal(stats(ten).abilities.dexterity,Math.min(20,stats(nine).abilities.dexterity+2));
 const top=advance(advance(advance(advance(advance(ten,'thief'),'thief'),'thief'),'thief'),'thief');assert.equal(top.level,15);const last=advance(advance(advance(advance(top,'thief'),'thief'),'thief'),'thief');assert.equal(last.level,19);assert.throws(()=>L.begin(last,context(last)),/19-й уровень/);
});

test('Tireless adds the real Wisdom modifier: the minimum of 1 is for the total',()=>{
 for(const wisdom of [6,16]){
  const abilities={strength:16,dexterity:16,constitution:16,intelligence:16,wisdom,charisma:16},deft=at('ranger','hunter',10,{},{creation_explorer_feature:'deft-explorer',abilities});
  const modifier=stats(deft).modifiers.wisdom,text=feature(deft,'Ловкий исследователь: Неутомимый').description;
  assert.equal(modifier<0,wisdom===6);assert.ok(text.includes('1к8 '+(modifier<0?'− ':'+ ')+Math.abs(modifier)+' временных хитов'),text);assert.match(text,/в сумме не меньше 1/);
 }
});

test('the d10 inspiration die replaces the d8 entry for every kind of bard',()=>{
 for(const branch of ['lore','valor']){
  const nine=at('bard',branch,9),ten=at('bard',branch,10);
  assert.ok(feature(nine,'Вдохновение барда: к8'));assert.ok(!feature(nine,'Вдохновение барда: к10'));
  assert.ok(feature(ten,'Вдохновение барда: к10'));assert.ok(!feature(ten,'Вдохновение барда: к8'));
 }
});
