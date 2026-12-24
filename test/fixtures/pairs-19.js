// Every ordered pair of classes up to total level 20: the increase follows the level of the CLASS, not of the hero. Split over files to keep each short.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,context,advance,enter,at,draft,groups,clean,fill}=require('./level-9');

const SUB={barbarian:'zealot',bard:'lore',cleric:'life',druid:'land',fighter:'champion',monk:'open-hand',paladin:'devotion',ranger:'hunter',rogue:'thief',sorcerer:'draconic',warlock:'fiend',wizard:'evocation',artificer:'alchemist'};
const asked=(c,cls)=>{const p=L.selectClass(c,L.begin(c,context(c)),cls,context(c));return groups(c,p).some(g=>g.id==='asi_mode');};
function up(c,cls,pins={}){let p=L.selectClass(c,L.begin(c,context(c)),cls,context(c));if(L.subclasses(cls).some(x=>x.level===p.to)&&!p.choices.subclass&&groups(c,p).some(g=>g.id==='subclass'))pins={subclass:SUB[cls],...pins};fill(c,p,pins);assert.deepEqual(L.transition(c,p,context(c)).errors,[],cls);return L.commit(c,p,context(c));}

module.exports=(firsts,name)=>test('class levels decide the increase for every pair starting with '+name,()=>{
 for(const a of firsts){
  const base=at(a,SUB[a],15);
  for(const b of Object.keys(SUB)){
   if(a===b)continue;
   const label=a+'+'+b;
   let c=enter(base,b,b==='cleric'?{[b+':creation_domain']:SUB[b]}:{});
   assert.ok(!asked(c,b),label+': '+b+' 2 has no increase');
   c=up(c,b);c=up(c,b);
   assert.equal(c.level,18,label);
   assert.ok(asked(c,a),label+': '+a+' 16');assert.ok(asked(c,b),label+': '+b+' 4');
   const next=up(c,a);assert.equal(next.level,19,label);clean(next);
   assert.ok(next.advancement.entries.at(-1).choices.asi_mode,label);
   const last=up(next,b);assert.equal(last.level,20,label);clean(last);
   assert.ok(last.advancement.entries.at(-1).choices.asi_mode,label+': '+b+' 4');
   assert.throws(()=>L.begin(last,context(last)),/20-й уровень/,label);
  }
 }
});
