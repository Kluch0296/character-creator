// The rage bonus is +4 from barbarian level 16: the Rage text and the Path of the Beast rows, on the sheet and in LSS.
const test=require('node:test');
const assert=require('node:assert/strict');
const {at,advance,extras,stats,feature,mixed}=require('./fixtures/level-9');
const text=(c,name)=>feature(c,name).description;

test('the rage bonus of the Path of the Beast rows follows the barbarian level',()=>{
 const rows=c=>extras(c).attacks.filter(a=>a.id.startsWith('beast-'));
 const expect=(c,rage)=>{
  assert.equal(rows(c).length,3);
  for(const row of rows(c)){assert.equal(row.damageBonus,stats(c).modifiers.strength+rage,row.id);assert.match(row.notes.join(' '),new RegExp('бонус ярости \\+'+rage+' '),row.id);}
  assert.match(text(c,'Ярость'),new RegExp('\\+'+rage+' к урону'));
 };
 const fifteen=at('barbarian','beast',15);expect(fifteen,3);expect(advance(fifteen,'beast'),4);
 expect(mixed('barbarian','beast',9,[['fighter','champion',7]]),3);
 expect(mixed('fighter','champion',1,[['barbarian','beast',8]]),2);
});

test('the sheet of a level-16 Path of the Beast barbarian carries rage +4',()=>{
 const c=at('barbarian','beast',16),derived=extras(c),final=stats(c);
 const data=JSON.parse(require('../lss-export').buildLssExport(c,{},final,derived)[0].data);
 const bite=data.weaponsList.find(w=>/Укус/.test(w.name.value));
 assert.equal(bite.dmg.value,'1d8+'+(final.modifiers.strength+4));
});
