const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('index.html','utf8');
const {campusIndex,TYPES}=new Function(src.slice(src.indexOf('const TYPES = {'),src.indexOf('\n};',src.indexOf('const TYPES = {'))+3)+
  src.slice(src.indexOf('  function campusIndex('),src.indexOf('  function campusAtrium('))+';return {campusIndex,TYPES}')();
const content=Object.keys(TYPES).map((type,id)=>({id,type,category:'מקצוע '+id,world:{grades:[' א '],subjects:['מדע',' מדע ']}}));
test('all player types are reachable once through secondary subject',()=>{
  const c=campusIndex([...content,{type:'invalid'}],'א','מדע');
  assert.deepEqual(c.worlds,content);
  assert.equal(c.subjects.length,content.length+1);
});
test('expired selection resets when the school removes access',()=>{
  const c=campusIndex([{type:'world',id:43,grades:['ב'],subjects:['שפה']}],'א','מדע');
  assert.equal(c.grade,'');assert.equal(c.subject,'');assert.deepEqual(c.worlds.map(i=>i.id),[43]);
  assert.deepEqual(c.grades,['ב']);assert.deepEqual(c.subjects,['שפה']);
});
test('untagged content remains in general',()=>{
  assert.equal(campusIndex([{type:'world'}],'','כללי').worlds.length,1);
  assert.deepEqual(campusIndex([]).worlds,[]);
});
