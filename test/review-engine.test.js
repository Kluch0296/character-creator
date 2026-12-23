// Codex review before release 3.8.0: feats at a score of 20 and the Sun Soul bolt die at monk level 5.
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./fixtures/characters'),two=require('./fixtures/level-2024');
const R=require('../rules'),L=require('../levelup-rules'),L24=require('../advancement-2024');

const abilities=o=>({...Object.fromEntries(R.ABILITIES.map(id=>[id,13])),...o});
const up=(c,sub,to)=>{while(c.level<to)c=F.advance(c,sub);return c;};

test('2014 a feat may name an ability that is already 20; the score stays 20',()=>{
 // Base 19 and +1 of the human.
 let c=up(F.create('fighter',undefined,{abilities:abilities({dexterity:19})}),L.subclasses('fighter')[0].id,3);
 const ctx=F.context(c);assert.equal(ctx.abilities.dexterity,20);
 const p=F.fill(c,L.begin(c,ctx),{asi_mode:'feat',feat:'resilient'});
 const groups=L.getChoices(c,p,ctx);
 assert.ok(groups.find(g=>g.id==='feat_ability').options.some(o=>o.value==='dexterity'),'no Dexterity');
 p.choices.feat_ability='dexterity';
 assert.deepEqual(L.transition(c,p,ctx).errors,[]);
 c=L.commit(c,p,ctx);const extras=F.extras(c);
 assert.equal(R.finalAbilities(c,extras).dexterity,20);
 assert.ok(R.resolveProficiencies(c,extras).savingThrows.includes('dexterity'));
 assert.deepEqual(L.inspect(c,F.context(c)).errors,[]);
 // The plain increase still stops at 20.
 const q=F.fill(up(F.create('fighter',undefined,{abilities:abilities({dexterity:19})}),L.subclasses('fighter')[0].id,3),L.begin(c,ctx),{asi_mode:'plus2'});
 const three=up(F.create('fighter',undefined,{abilities:abilities({dexterity:19})}),L.subclasses('fighter')[0].id,3);
 assert.ok(!L.getChoices(three,{...q,choices:{asi_mode:'plus2'}},F.context(three)).find(g=>g.id==='asi_ability').options.some(o=>o.value==='dexterity'));
});

test('2024 a feat may name an ability that is already 20; the score stays 20',()=>{
 let c=two.create({class:'fighter',abilities:abilities({dexterity:19,strength:19})});
 while(c.level<3)c=two.levelUp(c);
 const ctx=two.context(c);assert.equal(ctx.abilities.dexterity,20);
 let p=two.draft(c,'fighter',{picks:{asi_mode:'feat',feat:'resilient'}});
 const group=L24.getChoices(c,p,ctx).find(g=>g.id==='feat_ability');
 assert.ok(group.options.some(o=>o.value==='dexterity'),'no Dexterity');
 p=two.draft(c,'fighter',{picks:{asi_mode:'feat',feat:'resilient',feat_ability:'dexterity'}});
 assert.deepEqual(L24.transition(c,p,ctx).errors,[]);
 // A feat without a saving throw, both of whose abilities are 20.
 const athlete=two.draft(c,'fighter',{picks:{asi_mode:'feat',feat:'athlete',feat_ability:'strength'}});
 assert.deepEqual(L24.getChoices(c,athlete,ctx).find(g=>g.id==='feat_ability').options.map(o=>o.value).sort(),['dexterity','strength']);
 assert.deepEqual(L24.transition(c,athlete,ctx).errors,[]);
 const next=L24.commit(c,athlete,ctx);
 assert.equal(two.context(next).abilities.strength,20);
 assert.ok(!L24.getChoices(c,two.draft(c,'fighter',{picks:{asi_mode:'plus2'}}),ctx).find(g=>g.id==='asi_ability').options.some(o=>o.value==='strength'));
});

test('2014 the Sun Soul bolt takes the Martial Arts die of monk level 5',()=>{
 const monk=up(F.create('monk'),'sun-soul',4);
 assert.match(F.extras(monk).attacks.find(a=>a.id==='radiant-sun-bolt').damage,/^1d4/);
 assert.match(F.extras(up(monk,'sun-soul',5)).attacks.find(a=>a.id==='radiant-sun-bolt').damage,/^1d6\+/);
});
