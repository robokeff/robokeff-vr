// Run with Playwright, CHROMIUM and a local AFRAME_JS (A-Frame 1.6.0).
// No school account, remote scripts, real headset or backend required.
const fs=require('node:fs'), assert=require('node:assert/strict'), {chromium}=require('playwright');
const src=fs.readFileSync('index.html','utf8');
function part(a,b){
  const start=src.indexOf(a),end=src.indexOf(b,start);
  assert.ok(start>=0 && end>start,a);
  return src.slice(start,end);
}
const code=[
  part('const TYPES = {','\n};')+'\n};',
  part('function cardImg(c)','function imgFallback'),
  part('function registerHebrewText()', 'const SOLIDS'),
  part('function registerXR()', 'function registerWorldMove'),
  part('function registerWorldMove()', '  // תפיסת דגם:')+'}',
  part('  const SUBJ = {','  const imgOf = cardImg;')+'const imgOf=cardImg;',
  part('  let campus = null;', '  function goHome()')
].join('\n');
const fixture=`
const $=s=>document.querySelector(s), RKX={stop(){},init(){}}, loadAframe=async()=>{}, registerGfx=()=>{},
 isLocked=()=>false,onBreak=()=>false,header=()=>{},goHome=()=>{},toast=console.error,
 SOLAR={}, HEART={}, DIGEST={}, PARTS={}, open=c=>window.selected=c.id;
const P={school:{name:'בית הספר למדעים'},content:Array.from({length:15},(_,i)=>({
 id:i,title:'מסע '+(i+1),type:Object.keys(TYPES)[i%9],category:['אמנות','אנגלית','גאוגרפיה ומולדת','היסטוריה','מוזיקה'][i]||'מקצוע '+(i+1),
 world:{grades:[i?'ב':'א'], subjects:['מדע וטכנולוגיה']}}))};
window.ready=startCampus();`;
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM, args:['--no-sandbox','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:960,height:620}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,120))});
 await page.route('**/*',r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/')return r.fulfill({contentType:'text/html',body:'<style>#stage{position:fixed;inset:0}</style><script src="/aframe.js"></script><div id="stage"></div>'});
   if(path==='/aframe.js')return r.fulfill({path:process.env.AFRAME_JS});
   if(/^\/assets\/env\/[a-z]+\.png$/.test(path))return r.fulfill({path:'.'+path});
   return r.abort();
 });
 await page.goto('http://localhost/');
 await page.addScriptTag({content:code+'\n'+fixture});
 await page.evaluate(()=>window.ready);
 const labels=()=>page.locator('[data-title].clickable').evaluateAll(ns=>ns.map(n=>n.dataset.title));
 async function click(label){
   await page.waitForTimeout(180);
   const point=await page.evaluate(label=>{
     const sc=document.querySelector('a-scene'),n=[...sc.querySelectorAll('.clickable[data-title]')].find(n=>n.dataset.title.endsWith(label));
     if(!n)throw Error(label);
     const p=n.object3D.getWorldPosition(new THREE.Vector3()).project(sc.camera);
     return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2];
   },label);
   await page.mouse.move(...point);await page.waitForTimeout(140);await page.mouse.click(...point);
   await page.waitForTimeout(120);
 }
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
 await page.waitForTimeout(850);await shot('home');
 await click('כל המקצועות');await click('אזור פנוי ובטוח');
 await page.waitForTimeout(420);await shot('subjects');await click('הבא ←');await click('הבא ←');
 assert.ok((await labels()).some(s=>s.endsWith('מקצוע 15')));
 await click('מקצוע 15');assert.ok((await labels()).some(s=>s.endsWith('מסע 15')));await click('חזרה');assert.ok((await labels()).includes('→ הקודם'));await click('⌂ לובי');await click('לפי כיתה');
 await click('כיתה א');assert.ok(!(await labels()).includes('הבא ←'));await click('כל המקצועות');await click('מדע וטכנולוגיה');
 await click('הבא ←');await click('הבא ←');await click('מסע 15');
 assert.equal(await page.evaluate(()=>window.selected),14);
 assert.deepEqual(errors,[]);
 console.log('Campus navigation passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
