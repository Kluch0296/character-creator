// Level 6 of the 2014 edition: every class, every new choice, multiclass samples, older journals and the LSS circle.
// The subclass walk is one hero per subclass; combinations of picks are sampled, not enumerated.
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,fill,advance,enter,extras,stats}=require('./fixtures/characters');
const R=require('../rules'),L=require('../levelup-rules'),D=require('../levelup-data'),O=require('../creation-options');
const X=require('../lss-export'),I=require('../lss-import');
const config=require('../config.json');

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS};
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const hero=(cls,sub,overrides={})=>create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),...overrides});
// `pins` maps the TARGET character level to the answers fixed at that step.
const up=(c,sub,to,pins={})=>{for(let level=(c.level||1)+1;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
const at=(cls,sub,to=6,pins,overrides)=>up(hero(cls,sub,overrides),sub,to,pins);
const draft=(c,pins={})=>fill(c,L.begin(c,context(c)),pins);
const groups=(c,p)=>L.getChoices(c,p,context(c));
const group=(c,p,id)=>groups(c,p).find(g=>g.id===id);
const values=g=>g.options.map(o=>o.value);
const resources=c=>Object.fromEntries(extras(c).resources.map(r=>[r.id,r.max]));
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
// Proficiencies of the levelled hero (context() only knows the level-1 ones).
const profs=c=>R.resolveProficiencies(c,extras(c));
const clean=c=>{const result=L.inspect(c,context(c));assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);};
const errorsOf=(c,p)=>L.transition(c,p,context(c)).errors;
const apply=(c,p)=>{assert.deepEqual(errorsOf(c,p),[]);const next=L.commit(c,p,context(c));clean(next);return next;};

const NEW_IDS=['enemy_new','humanoids_new','enemy_language_new','terrain_new','totem_aspect','tiger_skills','kensei_weapon','magical_secrets'];
// One feature that must be present at 6 for every subclass that gets one. Fighters only get an ability score improvement.
const FEATURE={
 barbarian:{berserker:'Бездумная ярость','totem-warrior':'Аспект зверя',battlerager:'Полное безрассудство','ancestral-guardian':'Щит предков','storm-herald':'Душа бури',zealot:'Концентрация фанатика',beast:'Звериная душа','wild-magic':'Поддерживающая магия',giant:'Стихийный тесак'},
 bard:{lore:'Дополнительные секреты магии',valor:'Дополнительная атака',glamour:'Мантия величия',swords:'Дополнительная атака',whispers:'Мантия шёпотов',creation:'Оживляющее выступление',eloquence:'Неисчерпаемое вдохновение',spirits:'Спиритический сеанс'},
 cleric:{knowledge:'Божественный канал: чтение мыслей',life:'Благословенный целитель',light:'Улучшенная вспышка',nature:'Сдерживание стихий',tempest:'Удар грома',trickery:'Божественный канал: плащ теней',war:'Божественный канал: благословение бога войны',death:'Неизбежное разрушение',arcana:'Разрушитель заклинаний',forge:'Душа кузницы',grave:'Страж на пороге смерти',order:'Воплощение закона',peace:'Защитная связь',twilight:'Шаги ночи'},
 druid:{land:'Тропами земли',moon:'Природный удар',dreams:'Очаг лунного света и тени',shepherd:'Могущественный призыватель',spores:'Грибковая инфекция',stars:'Космическое знамение',wildfire:'Усиленная связь'},
 monk:{shadow:'Шаг тени','four-elements':'Энергетические удары','open-hand':'Исцеление тела','long-death':'Час жатвы','drunken-master':'Пьяная походка',kensei:'Единство с клинком','sun-soul':'Удар пылающей дуги',mercy:'Прикосновение целителя','astral-self':'Лик астрального тела','ascendant-dragon':'Расправленные крылья'},
 paladin:{devotion:'Аура защиты',ancients:'Аура защиты',vengeance:'Аура защиты',oathbreaker:'Аура защиты',crown:'Аура защиты',conquest:'Аура защиты',redemption:'Аура защиты',glory:'Аура защиты',watchers:'Аура защиты'},
 ranger:Object.fromEntries(D.subclasses.filter(s=>s.class==='ranger').map(s=>[s.id,'Ещё один избранный враг'])),
 rogue:Object.fromEntries(D.subclasses.filter(s=>s.class==='rogue').map(s=>[s.id,'Компетентность'])),
 sorcerer:{draconic:'Родство со стихией',wild:'Подчинение удачи','divine-soul':'Усиленное лечение',shadow:'Гончая дурного знамения',storm:'Сердце шторма','aberrant-mind':'Псионическое чародейство','clockwork-soul':'Бастион закона',lunar:'Лунные дары'},
 warlock:{archfey:'Туманное исчезновение',fiend:'Удача Темнейшего','great-old-one':'Энтропическая опека',undying:'Отринув смерть',celestial:'Сияющая душа',hexblade:'Проклятый спектр',fathomless:'Океаническая душа',genie:'Стихийный дар',undead:'Затронутый могилой'},
 wizard:{abjuration:'Проекция защиты',conjuration:'Безопасное перемещение',divination:'Эксперт прорицания',enchantment:'Инстинктивное очарование',evocation:'Мощный заговор',illusion:'Пластичные иллюзии',necromancy:'Неживые рабы',transmutation:'Камень преобразования',war:'Всплеск мощи',chronurgy:'Кратковременный стазис',graviturgy:'Гравитационный колодец',bladesinging:'Дополнительная атака',scribes:'Пробуждение разума'},
 artificer:Object.fromEntries(D.subclasses.filter(s=>s.class==='artificer').map(s=>[s.id,'Компетентность во владении инструментами'])),
 fighter:{}
};

test('every subclass of the catalogue reaches level 6 with its own feature and a clean journal',()=>{
 for(const sub of D.subclasses){
  const five=at(sub.class,sub.id,5),name=FEATURE[sub.class][sub.id];
  const c=advance(five,sub.id);clean(c);
  assert.equal(c.level,6,sub.class+':'+sub.id);assert.equal(stats(c).proficiencyBonus,3);
  if(sub.class==='fighter'){assert.ok(c.advancement.entries.at(-1).choices.asi_mode,sub.id);continue;}
  assert.ok(name,'no expectation for '+sub.class+':'+sub.id);
  assert.ok(feature(c,name),sub.class+':'+sub.id+': '+name);
  // Extra attack and Expertise exist earlier elsewhere, so only the others are checked to be new.
  if(!['Дополнительная атака','Компетентность'].includes(name))assert.ok(!feature(five,name),sub.class+':'+sub.id+': '+name+' appeared before level 6');
 }
});

test('class tables at level 6: slots, known spells, resources and dice',()=>{
 const full={1:4,2:3,3:3};
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,full,cls);
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:2},cls);
 for(const [sub,cls] of [['eldritch-knight','fighter'],['arcane-trickster','rogue']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:3},cls);
 assert.deepEqual(extras(at('warlock','fiend')).spellcasting.pactSlots,{level:3,count:2});

 const barbarian=at('barbarian','berserker');assert.equal(resources(barbarian).rage,4);
 const bard=at('bard','lore');assert.ok(feature(bard,'Контрочарование'));assert.equal(bard.advancement.entries.at(-1).choices.learn?[bard.advancement.entries.at(-1).choices.learn].flat().length:0,1);
 const monk=at('monk','open-hand');assert.equal(resources(monk).ki,6);assert.equal(stats(monk).speed,45);assert.ok(extras(monk).attacks.find(a=>a.id==='unarmed').notes.some(note=>note.includes('ци')));
 assert.equal(resources(monk)['wholeness-of-body'],1);
 const paladin=at('paladin','devotion');assert.equal(resources(paladin)['lay-on-hands'],30);assert.ok(feature(paladin,'Аура защиты').description.includes('+'+stats(paladin).modifiers.charisma));
 assert.equal(resources(at('sorcerer','draconic'))['sorcery-points'],6);
 assert.equal(resources(at('cleric','life'))['channel-divinity'],2);
 assert.equal(resources(at('cleric','life',5))['channel-divinity'],1);
 const moon=at('druid','moon');assert.ok(feature(moon,'Дикий облик').description.includes('до ПО 2'));
 assert.equal(resources(at('artificer','alchemist'))['experimental-elixir'],2);
 assert.ok(feature(at('wizard','evocation'),'Мощный заговор'));
 assert.equal(resources(at('warlock','celestial'))['healing-light'],7);
 assert.equal(resources(at('wizard','abjuration'))['arcane-ward'],2*6+stats(at('wizard','abjuration')).modifiers.intelligence);
});

test('ability score improvements follow the class level: fighter at 4 and 6, rogue only at 4',()=>{
 const five=at('fighter','champion',5),p=draft(five,{asi_mode:'plus2',asi_ability:'charisma'});
 assert.ok(group(five,p,'asi_mode'));assert.ok(!group(five,p,'new_cantrip'));
 const six=apply(five,p);assert.equal(six.advancement.entries.filter(entry=>entry.choices.asi_mode).length,2);
 assert.equal(stats(six).abilities.charisma,stats(five).abilities.charisma+2);
 const rogue=at('rogue','thief',5);assert.ok(!group(rogue,draft(rogue),'asi_mode'));
 assert.equal(L.asiAt('fighter',6),true);assert.equal(L.asiAt('rogue',6),false);assert.equal(L.asiAt('wizard',6),false);
});

test('rogue gains expertise in two more proficiencies and keeps the first two',()=>{
 const five=at('rogue','thief',5),p=draft(five),pick=group(five,p,'expertise'),held=profs(five).expertise;
 assert.equal(pick.count,2);assert.equal(held.length>=2,true);
 for(const id of held)assert.ok(!values(pick).includes(id),id);
 assert.ok(values(pick).includes('thieves_tools')||held.includes('thieves_tools'));
 const six=apply(five,p),now=profs(six).expertise;
 assert.equal(now.length,held.length+2);for(const id of [...held,...[p.choices.expertise].flat()])assert.ok(now.includes(id),id);
 const twice={...p,choices:{...p.choices,expertise:[held[0],values(pick)[0]]}};assert.ok(errorsOf(five,twice).length);
});

test('ranger picks a second enemy with its language and a second terrain',()=>{
 const five=at('ranger','hunter',5,{},{creation_favored_enemy:'beasts',creation_terrain:'forest'});
 let p=draft(five,{enemy_new:'dragons',terrain_new:'swamp'});
 assert.ok(!values(group(five,p,'enemy_new')).includes('beasts'));assert.ok(!values(group(five,p,'terrain_new')).includes('forest'));
 const language=[p.choices.enemy_language_new].flat()[0];assert.ok(language);
 const six=apply(five,p);
 assert.ok(profs(six).languages.includes(language));
 assert.ok(feature(six,'Ещё один избранный враг').description.toLowerCase().includes('дракон'));
 assert.ok(feature(six,'Ещё одна избранная местность').description.toLowerCase().includes('болот'));
 // Humanoids are two kinds, not repeating the ones chosen at creation.
 const hunter=at('ranger','hunter',5,{},{creation_favored_enemy:'humanoids'});
 p=draft(hunter,{enemy_new:'humanoids'});
 const kinds=group(hunter,p,'humanoids_new');assert.equal(kinds.count,2);
 for(const id of [hunter.creation_humanoids].flat())assert.ok(!values(kinds).includes(id),id);
 apply(hunter,p);
});

test('ranger with the TCE replacements gets the growing mark and roving instead of new picks',()=>{
 const five=at('ranger','hunter',5,{},{creation_favored_feature:'favored-foe',creation_explorer_feature:'deft-explorer'});
 const p=draft(five);assert.ok(!group(five,p,'enemy_new'));assert.ok(!group(five,p,'terrain_new'));
 const six=apply(five,p),before=stats(five).speed;
 assert.equal(stats(six).speed,before+5);assert.equal(stats(six).climb,stats(six).speed);assert.equal(stats(six).swim,stats(six).speed);
});

test('totem warrior takes an aspect; the tiger aspect adds skills',()=>{
 const five=at('barbarian','totem-warrior',5);
 let p=draft(five,{totem_aspect:'bear'});assert.ok(!group(five,p,'tiger_skills'));apply(five,p);
 assert.deepEqual(values(group(five,p,'totem_aspect')),['bear','eagle','wolf','elk','tiger']);
 p=draft(five,{totem_aspect:'tiger'});const skills=group(five,p,'tiger_skills');assert.ok(skills);
 const six=apply(five,p);
 for(const id of [p.choices.tiger_skills].flat())assert.ok(profs(six).skills.includes(id),id);
});

test('way of the four elements learns a discipline and may swap an old one',()=>{
 const five=at('monk','four-elements',5),held=c=>[L.inspect(c,context(c)).state.choices.discipline].flat(),known=held(five);
 let p=draft(five,{discipline_remove:'none'});assert.ok(!group(five,p,'discipline_add'));
 let six=apply(five,p);assert.equal(held(six).length,known.length+1);
 p=draft(five,{discipline_remove:known.at(-1)});assert.ok(group(five,p,'discipline_add'));
 six=apply(five,p);
 const now=held(six);
 assert.equal(now.length,known.length+1);assert.ok(!now.includes(known.at(-1)));
});

test('kensei adds one more weapon that was not chosen before',()=>{
 const five=at('monk','kensei',5),p=draft(five),pick=group(five,p,'kensei_weapon'),first=five.advancement.entries.flatMap(entry=>[entry.choices.kensei_melee,entry.choices.kensei_ranged].flat()).filter(Boolean);
 assert.ok(first.length);for(const id of first)assert.ok(!values(pick).includes(id),id);
 assert.ok(!values(pick).includes('greatsword'));
 const six=apply(five,p);assert.ok(profs(six).weapons.includes([p.choices.kensei_weapon].flat()[0]));
});

test('lore bard learns two secrets from any class, up to the third circle',()=>{
 const five=at('bard','lore',5);let p=draft(five,{magical_secrets:['fireball','guidance']});
 const pick=group(five,p,'magical_secrets');assert.equal(pick.count,2);
 for(const id of values(pick)){assert.ok(D.spells[id].level<=3,id);}
 for(const id of ['fireball','guidance','spirit-guardians'])assert.ok(values(pick).includes(id),id);
 const six=apply(five,p),held=extras(six).spells.map(x=>x.id);
 assert.ok(held.includes('fireball'));assert.ok(held.includes('guidance'));
 const valor=at('bard','valor',5);assert.ok(!group(valor,draft(valor),'magical_secrets'));
});

test('artificer learns two more infusions, holds three items and may replicate level-6 items',()=>{
 const five=at('artificer','armorer',5),before=L.inspect(five,context(five)).state.infusions||[];
 const p=draft(five),pick=group(five,p,'infusion_new');assert.equal(pick.count,2);
 assert.ok(values(pick).includes('resistant-armor'));assert.ok(values(pick).includes('boots-of-the-winding-path'));
 assert.ok(values(pick).some(id=>D.replicaItemsByLevel[6].some(item=>id.endsWith(item))),'level-6 replicas');
 assert.ok(!values(group(at('artificer','armorer',4),draft(at('artificer','armorer',4)),'infusion_remove')||{options:[]}).includes('resistant-armor'));
 const six=apply(five,p),after=L.inspect(six,context(six)).state.infusions||[];
 if(before.length)assert.equal(after.length,6);
 assert.ok(extras(six).features.some(f=>f.description.includes('одновременно 3')||f.description.includes('до 3')),'three infused items');
});

test('necromancer gets animate dead in the book without spending a pick',()=>{
 const five=at('wizard','necromancy',5),p=draft(five);
 assert.ok(!values(group(five,p,'book_add')).includes('animate-dead'));
 const six=apply(five,p);assert.ok(extras(six).spellcasting.spellbook.includes('animate-dead'));
 // It is written in the book, not prepared for free.
 assert.ok(!six.advancement.entries.at(-1).choices.prepared?.includes('animate-dead'));assert.ok(!extras(six).spells.some(s=>s.id==='animate-dead'&&s.status!=='spellbook'));
});

test('multiclass keeps class levels apart from the character level',()=>{
 let c=at('fighter','champion',5);c=enter(c,'wizard');clean(c);
 assert.equal(c.level,6);assert.equal(stats(c).proficiencyBonus,3);assert.ok(!c.advancement.entries.at(-1).choices.asi_mode,'no improvement from a new class');
 assert.deepEqual(extras(c).spellcasting.slotTiers,{1:2});assert.throws(()=>L.begin(c,context(c)),/6-й уровень/);
 // A fighter of class level 5 inside a character of level 6 takes the sixth-level improvement only when the class reaches 6.
 c=at('fighter','champion',4);c=enter(c,'wizard');let p=draft(c);assert.ok(!group(c,p,'asi_mode'),'fighter 5 has no improvement');apply(c,p);
 c=at('wizard','evocation',3);c=enter(c,'cleric',{'cleric:creation_domain':'life'});c=advance(c);c=advance(c);clean(c);
 assert.equal(c.level,6);assert.deepEqual(extras(c).spellcasting.slotTiers,{1:4,2:3,3:3});
 c=at('paladin','devotion',3);c=enter(c,'sorcerer',{'sorcerer:creation_origin':'draconic'});c=advance(c);c=advance(c);clean(c);
 assert.equal(c.level,6);assert.ok(!feature(c,'Аура защиты'));
});

test('racial damage and speed that depend on the character level change at 6',()=>{
 const at5=at('fighter','champion',5,{},{race:'dragonborn',dragonborn_ancestry:'red'}),at6=advance(at5,'champion');
 assert.ok(feature(at5,'Оружие дыхания').description.includes('2к6'));assert.ok(feature(at6,'Оружие дыхания').description.includes('3к6'));
});

test('journals of levels 1–5 read as before: no new groups, no level-6 features',()=>{
 for(const [cls,sub] of [['barbarian','totem-warrior'],['bard','lore'],['ranger','hunter'],['rogue','thief'],['monk','kensei'],['artificer','alchemist'],['paladin','devotion']]){
  let c=hero(cls,sub);
  for(let level=2;level<=5;level++){
   const p=draft(c,L.subclasses(cls).some(x=>x.level===level)?{subclass:sub}:{});
   const ids=groups(c,p).map(g=>g.id);
   // Lore is the only one of these that has a choice sharing an id with a later level.
   for(const id of NEW_IDS)assert.ok(!ids.includes(id),cls+' '+level+': '+id);
   c=apply(c,p);
  }
  const old=JSON.parse(JSON.stringify(c));clean(old);
  assert.ok(!feature(old,FEATURE[cls][sub])||FEATURE[cls][sub]==='Компетентность',cls);
  const six=advance(old,sub);clean(six);
  assert.deepEqual(six.advancement.entries.slice(0,old.advancement.entries.length),old.advancement.entries,cls+': the old journal is kept');
 }
});

// The labels the UI passes to buildLssExport (script.js getExportData).
function exportOf(c){
 const ctx=I.advancementContext(c,deps),e=L.derive(c,ctx,ctx.baseExtras),s=R.derivedStats(c,e);
 const page=id=>config.pages.find(p=>p.id===id),race=page('race').options.find(o=>o.value===c.race),sub=race?.suboptions?.find(o=>o.value===c.race_sub);
 const subField=O.getChoices(c,ctx).find(g=>Object.values(BOUND).includes(g.id));
 const labels={class:page('class').elements[0].options.find(o=>o.value===c.class)?.label,race:race?.label,subrace:sub?.label,
  background:page('background').options.find(o=>o.value===c.background)?.label,alignment:page('general').elements.find(x=>x.id==='alignment').options.find(o=>o.value===c.alignment)?.label,
  subclass:e.subclass?.label||subField?.options.find(o=>o.value===c[subField.id])?.label};
 return X.buildLssExport(c,labels,s,e);
}
const fileOf=out=>{const wrapper=JSON.parse(JSON.stringify(out[0]));wrapper.disabledBlocks._id='6acff6dd4ee5a75e133287c9';return JSON.stringify([wrapper]);};

test('LSS circle: a level-6 sheet of our own imports back whole and merges without stale lines',()=>{
 const sample=[['barbarian','totem-warrior'],['bard','lore'],['cleric','life'],['druid','moon'],['fighter','champion'],['monk','kensei'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','storm'],['warlock','genie'],['wizard','necromancy'],['artificer','alchemist']];
 for(const [cls,sub] of sample){
  const five=at(cls,sub,5),six=advance(five,sub),out=exportOf(six),label=cls+':'+sub;
  const read=I.readLssFile(fileOf(out));assert.deepEqual(read.errors,[],label);
  assert.equal(read.entries[0].level,6,label);
  // The mark carries the journal: the hero comes back at level 1 and the recorded picks are replayed one level at a time.
  const found=I.recognize(read.entries[0],deps);assert.equal(found.restore?.entries?.length,5,label+': the mark was read');
  let back=found.character;
  while(back.level<6){const ctx=I.advancementContext(back,deps);back=L.commit(back,I.buildRestorePlan(back,ctx,deps),ctx);}
  // The replay marks its entries as inferred; what the player picked must be identical.
  const picks=c=>c.advancement.entries.map(({to,classId,choices,hp})=>({to,classId,choices,hp}));
  assert.deepEqual(picks(back),picks(six),label+': journal');clean(back);
  assert.deepEqual(resources(back),resources(six),label);
  const previous=exportOf(five)[0],original={...previous,data:JSON.parse(previous.data)};
  const merged=X.mergeLssExport(out,original),text=JSON.parse(merged[0].data).text;
  const lines=key=>(text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
  for(const key of ['prof','traits','attacks'])assert.ok(!lines(key).includes(X.MERGE_MARKER),label+': stale line in '+key+': '+lines(key).join(' | '));
  const again=X.mergeLssExport(out,{...merged[0],data:JSON.parse(merged[0].data)});
  assert.deepEqual(JSON.parse(again[0].data).text,text,label+': idempotent');
 }
});

test('LSS text of a level-6 fighter carries both ability score improvements',()=>{
 const c=at('fighter','champion',6,{4:{asi_mode:'plus2',asi_ability:'strength'},6:{asi_mode:'plus2',asi_ability:'constitution'}});
 const out=exportOf(c),data=JSON.parse(out[0].data);delete data.creatorSnapshot;out[0].data=JSON.stringify(data);
 const read=I.readLssFile(fileOf(out)),recognized=I.recognize(read.entries[0],deps);
 assert.equal(recognized.character.lssImport.sourceLevel,6);
 assert.equal(recognized.restore.asiList.length,2);
 assert.deepEqual(recognized.restore.asiList.map(x=>x.ids),[['strength'],['constitution']]);
});

test('two feats of a level-6 fighter keep their own abilities when the sheet is read by its text',()=>{
 const c=at('fighter','champion',6,{4:{asi_mode:'feat',feat:'resilient',feat_ability:'intelligence'},6:{asi_mode:'feat',feat:'athlete',feat_ability:'dexterity'}});
 const out=exportOf(c),data=JSON.parse(out[0].data);delete data.creatorSnapshot;out[0].data=JSON.stringify(data);
 const found=I.recognize(I.readLssFile(fileOf(out)).entries[0],deps);
 assert.deepEqual(found.restore.featAbilities,['intelligence','dexterity']);
 // Levels 2-6 as the wizard restores them, one plan per level, on the creation of the same hero.
 let next={...hero('fighter','champion'),lssImport:found.character.lssImport};
 for(let level=2;level<=6;level++){const {lssHpInferred,step,...plan}=I.buildRestorePlan(next,context(next),deps);if(level===4)assert.equal(plan.choices.feat_ability,'intelligence');if(level===6)assert.equal(plan.choices.feat_ability,'dexterity');next=L.commit(next,fill(next,plan,{...plan.choices}),context(next));}
 assert.deepEqual(stats(next).abilities,stats(c).abilities);
});

test('two equal improvements stay two lines of the sheet and both come back',()=>{
 const c=at('fighter','champion',6,{4:{asi_mode:'plus2',asi_ability:'charisma'},6:{asi_mode:'plus2',asi_ability:'charisma'}},{abilities:Object.fromEntries(R.ABILITIES.map(id=>[id,14]))});
 const out=exportOf(c),data=JSON.parse(out[0].data);delete data.creatorSnapshot;out[0].data=JSON.stringify(data);
 const found=I.recognize(I.readLssFile(fileOf(out)).entries[0],deps);
 assert.deepEqual(found.restore.asiList.map(x=>x.ids),[['charisma'],['charisma']]);
});

test('a sheet whose hero has expertise with a tool is still read by the mark',()=>{
 const rogue=create('rogue','thief',{proficiencyChoices:{'class:rogue:expertise:0':'thieves_tools'}});
 assert.ok(profs(rogue).expertise.includes('thieves_tools'));
 const read=I.readLssFile(fileOf(exportOf(rogue)));
 assert.equal(I.recognize(read.entries[0],deps).report[0].field,'snapshot');
});
