import {orchard} from './orchard.mjs'
import {config, pair, run, conclusion} from './model.mjs'

const team='המובילים 787'
const locations={
  hive:[-6,5],flower:[4,2.65],lab:[6,3.25],wind:[1.8,3.65],
  close:[0,1.48],vent:[0,2.55],wide:[0,7.8],wall:[-1.62,2.8],sheet:[-1.7,2.7]
}
const phases=['הכוורת','בלשי הפרח','אתגר הרוח','הרכבת המסנן','בגודל של חלקיק','משימת החקלאי','חזרה לפרח','חוקר 787','חקר חופשי']
const filters={plates:'לוחות',fibre:'סיבים',none:'ללא מסנן'}
const values=(a,b)=>'לפני '+a+' · אחרי '+b
const results=([a,b])=>[
 'נתוני הדמיה  ·  בסיס / ניסוי',
 'מיקרופלסטיק שנלכד    '+values(a.caught,b.caught),
 'כל החלקיקים שיצאו    '+values(a.out,b.out),
 'הגיעו לפרח המסומן    '+values(a.flower,b.flower),
 'מתוכם פלסטיק    '+values(a.plastic,b.plastic),
 'זרימה (יעד '+config.target+')    '+values(a.air,b.air)
].join('\n')

export function play({root,sc,rig,el,voice,leave}){
  const T=THREE, g=orchard(root), abort=new AbortController(), events={signal:abort.signal}
  const ui=document.createElement('div')
  ui.className='bee-ui'
  ui.innerHTML='<nav></nav><aside></aside><footer aria-live="polite"></footer>'
  el.append(ui)
  const [nav,aside,footer]=ui.children
  function entity(parent=root){
    const e=document.createElement('a-entity');parent.append(e);return e
  }
  const controls=entity(), labels=entity(), objects=entity()
  for(const [name,x,z,h,yaw] of [['fox',-7.55,.3,.64,48],['deer',7.8,-1,1.38,-52]]){
    const animal=entity()
    animal.setAttribute('position',{x,y:0,z})
    animal.setAttribute('rotation',{x:0,y:yaw,z:0})
    animal.setAttribute('rk-glb',{src:'assets/models/'+name+'.glb',fit:'h',size:h})
  }
  controls.object3D.scale.set(.77,.77,1)
  let phase,place,opts,answers,findings,trial,flight,animation,flagSide,reading,
    chosen,holding,installed,fanOn,fieldOn,reveal,muted=false,screen,windPrediction,seen,quizDone
  function speak(){
    voice.shutUp()
    if(!muted){
      voice.init()
      const spoken=screen.text.replaceAll('787','שבע, שמונה, שבע')
        .replaceAll('31 חלקיקי','שלושים ואחד חלקיקי').replaceAll('ו־23 בחוץ','ועשרים ושלושה בחוץ')
        .replaceAll('7 מתוך 7 משימות','שבע מתוך שבע משימות').replaceAll(' · ','. ')
      voice.speak(spoken,null,{voice:'Leda',style:'teen',cloudOnly:true})
    }
  }
  function label(parent,text,x,y,z,width,height,fn,bg='#103650'){
    const n=entity(parent)
    n.setAttribute('position',{x,y,z})
    const lines=text.split('|').flatMap(l=>l.length>42?wrap(l,40).split('|'):[l])
    if(parent!==controls){width*=.86;height*=.86}
    const size=Math.floor(Math.min(1350/Math.max(7,...lines.map(l=>l.length)),600*height/width/lines.length))
    n.setAttribute('he-text',{value:lines.map(l=>'*'+l).join('|'),width,height,size,bg,border:'#ffe197'})
    if(parent===controls){
      // Keep the seated panel legible even beside the greenhouse wall.
      const overlay=()=>{
        const mesh=n.getObject3D('mesh')
        if(mesh){mesh.renderOrder=1000;mesh.material.depthTest=false;mesh.material.depthWrite=false}
      }
      n.addEventListener('object3dset',overlay);overlay()
    }
    if(fn){
      n.classList.add('clickable')
      n.addEventListener('click',()=>{if(n.isConnected)fn()})
      n.addEventListener('mouseenter',()=>n.setAttribute('he-text','border','#66ffde'))
      n.addEventListener('mouseleave',()=>n.setAttribute('he-text','border','#ffe197'))
    }
    return n
  }
  function button(parent,title,fn){
    const b=document.createElement('button');b.textContent=title;b.onclick=fn;parent.append(b)
  }
  function wrap(text,length=36){
    const lines=['']
    for(const word of text.split(' ')){
      if(lines.at(-1).length+word.length>length)lines.push('')
      lines[lines.length-1]+=' '+word
    }
    return lines.join('|')
  }
  const specimens=[
    ['זכוכית מגדלת · דבורה','סיבים כחולים עשויים להיצמד לשערות הגוף בביקור בפרח.'],
    ['פרח אבוקדו','גרגרי האבקה נמצאים על האבקנים סביב מרכז הפרח.'],
    ['עלה אבוקדו','העורק הראשי מסתעף לעורקים קטנים שמובילים מים.'],
    ['פרח בר','השוו את עלי הכותרת למבנה של פרח האבוקדו.'],
    ['שתיל חממה','העלים הצעירים צומחים לאורך הגבעול וקולטים אור.'],
    ['פרי אבוקדו','בחתך רואים קליפה, ציפה וגלעין המכיל את הזרע.']
  ]
  let study=null,anchorNeeded=true,collapsed=false
  const comparisons=pair({filter:'plates',field:true,wind:1,fan:100,scenario:0})
  function closeStudy(){
    const saved=study
    if(!saved)return
    const elapsed=performance.now()-saved.start
    if(animation&&!animation.paused)animation.start+=elapsed
    if(flight!==null)flight+=elapsed
    study=null;g.study.visible=false;g.bee.visible=true
    screen=saved.screen;draw();speak()
  }
  function research(index=-1,level=study?.level??0){
    if(!study){
      study={start:performance.now(),screen}
      anchorNeeded=true
      g.study.visible=true;g.bee.visible=false
    }
    Object.assign(study,{index,level,since:performance.now()})
    const flow=index===-1
    const particles=comparisons[Math.min(level,1)].particles.filter(p=>p.source==='vent'&&p.kind==='plastic')
    const sample=level===2?particles.map(p=>({...p,end:'caught'})):particles
    const deposits=sample.filter(p=>p.end==='tagged')
    const out=sample.filter(p=>p.end!=='caught').length
    g.examine(index,flow?sample:deposits,level>0)
    const mode=['ללא מסנן','מסנן לוחות','סינון מלא להמחשה'][level]
    const text=flow?'משמאל נכנסים סיבים כחולים עם האוויר. מימין יוצא אוויר בצבע טורקיז.':specimens[index][1]
    const caption=flow?'מתוך '+sample.length+' סיבים נכנסים, '+out+' יוצאים.':
      'סיבים שהגיעו לפרח בניסוי: '+deposits.length+'. ההיצמדות לדגימה מומחשת בלבד.'
    const actions=[
      ['מצב · '+mode,()=>research(index,(level+1)%3)],
      [flow?'זכוכית מגדלת':'זרימת אוויר',()=>research(flow?0:-1)],
      [index>0?'דגימה הבאה':'מיקרוסקופ',()=>research(index>0?index%5+1:1)],
      [index===0?'פרח אבוקדו':'בדיקת הדבורה',()=>research(index===0?1:0)],
      ['חזרה למשימה',closeStudy]
    ]
    show(text+' '+caption,actions,level===2?'מצב אידיאלי בלבד. בעולם האמיתי חלקיקים יכולים לעבור או להגיע ממקור אחר.':'נתוני הדמיה בתנאים זהים. ההשפעה על בריאות הצמח והדבורה עדיין נחקרת.')
  }
  // Back to the starting corner facing the hive. The current station is kept for "חזור לדבורה".
  const mover=()=>rig.components['rk-move']
  function goHome(){if(mover())mover().home();else rig.rkHome()}
  rig.rkHome=()=>{
    if(study)closeStudy()
    const m=mover();if(m)rig.object3D.rotation.y-=m.yaw()
    const keep=place;jump('hive');place=keep
    anchorNeeded=true;draw()
  }
  function jump(key){
    anchorNeeded=true
    const [x,z]=locations[key],pos=new T.Vector3()
    sc.camera.getWorldPosition(pos)
    rig.object3D.position.x+=x-pos.x;rig.object3D.position.z+=z-pos.z
    place=key
  }
  function refresh(){
    sc.querySelectorAll('[raycaster]').forEach(r=>r.components.raycaster?.refreshObjects())
  }
  function show(text,actions=[],detail='',target=null){
    collapsed=false
    screen={text,actions,detail,target}
    draw();speak()
  }
  function anchorPanel(){
    if(!anchorNeeded)return
    const dir=new T.Vector3()
    sc.camera.getWorldPosition(controls.object3D.position)
    sc.camera.getWorldDirection(dir)
    controls.object3D.rotation.y=Math.atan2(-dir.x,-dir.z)
    if(study){
      g.study.rotation.copy(controls.object3D.rotation)
      // Smaller and above the text panels, so no sign covers the magnifier.
      g.study.position.set(0,.24,-1.35).applyQuaternion(g.study.quaternion).add(controls.object3D.position)
      g.study.scale.setScalar(.5)
    }
    anchorNeeded=false
  }
  function draw(){
    anchorPanel()
    const {text,actions,detail,target}=screen
    const xr=sc.is('vr-mode')
    ui.hidden=xr
    const title=study?(study.index<0?'חתך החממה':specimens[study.index][0]):phase<7?(phase+1)+' / 7 · '+phases[phase]:phases[phase]
    const common=[['🏠 נקודת ההתחלה',goHome],[study?'מרכוז':'חזור לדבורה',()=>{anchorNeeded=true;if(!study)jump(place);draw()}],
      ...(study?[]:[['פינת מחקר',()=>research()],['זכוכית מגדלת',()=>research(0)]]),['שמע שוב',()=>{muted=false;speak()}],
      [muted?'הפעל קול':'השתק',()=>{muted=!muted;draw();speak()}],['התחל מחדש',reset],['חזור ללובי',leave]]
    const toggle=[collapsed?'הצגת חלון':'מזעור',()=>{collapsed=!collapsed;draw()}]
    common.splice(common.length-1,0,toggle)
    ui.classList.toggle('collapsed',collapsed)
    nav.replaceChildren();aside.replaceChildren();footer.replaceChildren()
    for(const [name,fn] of common)button(nav,name,fn)
    if(detail)aside.textContent=detail
    if(!study&&phase===7){const img=new Image();img.src=new URL('branch.jpg',import.meta.url).href;img.alt='הענף שסימנתם';aside.prepend(img)}
    const caption=document.createElement('strong');caption.textContent=title
    const choices=document.createElement('div')
    const message=document.createElement('section');message.append(caption,text)
    footer.append(message,choices);footer.scrollTop=0
    actions.forEach(([name,fn])=>button(choices,name,fn))
    controls.replaceChildren();objects.replaceChildren()
    labels.object3D.visible=objects.object3D.visible=!study
    if(!study){
      label(objects,'מיקרוסקופ',6.76,1.96,1.29,1,.22,()=>research(1),'#075c54')
    }
    if(target){
      const [x,y,z,index=0]=target
      label(objects,actions[index][0],x,y,z,1.15,.24,actions[index][1],'#006658')
    }
    // Direct selection on the three specimens as well as the seated controls.
    if(!study&&g.flower.scale.x>1 && actions.length>=3){
      g.samples.forEach((o,i)=>{
        const hit=document.createElement('a-sphere')
        hit.setAttribute('radius',.125)
        hit.setAttribute('position',o.position.clone())
        hit.setAttribute('material','opacity:0; transparent:true; depthWrite:false')
        hit.classList.add('clickable');hit.addEventListener('click',actions[i][1]);objects.append(hit)
      })
    }
    if(target&&target[0]===4&&g.samples[2].visible){
      const fiber=document.createElement('a-sphere')
      fiber.setAttribute('radius',.16);fiber.setAttribute('position',g.samples[2].position.clone())
      fiber.setAttribute('material','transparent:true;opacity:0;depthWrite:false')
      fiber.classList.add('clickable');fiber.addEventListener('click',actions[0][1]);objects.append(fiber)
    }
    if(!study&&(phase===5||phase===8)){
      const fan=actions.findIndex(([name])=>name.startsWith('מאוורר ·'))
      const field=actions.findIndex(([name])=>name.endsWith(' שדה'))
      if(fan>=0)label(objects,actions[fan][0],-.42,.78,.18,.79,.24,actions[fan][1],'#056456')
      if(field>=0)label(objects,actions[field][0],.42,.78,.18,.79,.24,actions[field][1],'#056456')
    }
    if(xr&&collapsed){
      label(controls,toggle[0],1.94,-.86,-2.45,1.15,.28,toggle[1])
    }else if(xr){
      // Fixed in world space between actions. Reposition only on explicit selections.
      if(!study&&phase===7){
        const img=document.createElement('a-image')
        img.setAttribute('src',new URL('branch.jpg',import.meta.url).href)
        img.setAttribute('width',1.35);img.setAttribute('height',.76)
        img.setAttribute('position','-2.85 1.26 -2.7');controls.append(img)
      }
      // All panel slots are fixed relative to the station, independent of gaze and copy length.
      label(controls,title,0,-.43,-2.45,2.95,.2)
      label(controls,wrap(text,46),0,-.815,-2.45,2.95,.54)
      actions.forEach(([name,fn],i)=>{
        const cols=actions.length===1?1:2
        label(controls,wrap(name,22),cols===1?0:(.5-i%2)*1.5,-1.265-Math.floor(i/2)*.32,-2.45,cols===1?2.95:1.45,.29,fn,'#056456')
      })
      common.forEach(([name,fn],i)=>label(controls,name,2.11,.23-i*.29,-2.45,1.07,.25,fn))
      if(detail)label(controls,detail.replaceAll('\n','|'),-2.46,-.52,-2.45,1.8,1.32)
    }
    refresh()
  }
  function syncView(){anchorNeeded=true;if(screen)draw()}
  sc.addEventListener('enter-vr',syncView,events)
  sc.addEventListener('exit-vr',syncView,events)
  function board(text){
    labels.replaceChildren()
    label(labels,team+' · המנחיל רמת גן',-6,3.19,2.18,3.26,.34)
    label(labels,team,0,2.49,-.42,1.52,.26)
    label(labels,'מערב',-4,2.26,.66,.76,.22)
    label(labels,'מזרח',4,2.26,.66,.76,.22)
    label(labels,'מעבדת זיהוי',6,1.94,1.03,1.25,.27)
    if(g.tag.visible)label(labels,'787',4.4,1.33,.58,.34,.17)
    if(text)label(labels,text.replaceAll('\n','|'),-1.66,1.69,-.48,1.62,1.65)
    if(installed){
      label(labels,fanOn?'מאוורר פועל':'מאוורר כבוי',-.39,.78,.11,.7,.22)
      label(labels,opts.filter==='fibre'?'סיבים':fieldOn?'שדה פעיל':'שדה כבוי',.39,.78,.11,.7,.22)
    }
    if(reading)g.meters.forEach((m,i)=>label(labels,String(i?reading.east:reading.west),m.position.x,1.55,.76,.33,.2))
  }
  const logo=new Image()
  logo.onload=()=>{
    if(abort.signal.aborted)return
    for(const [x,y,z,size] of [[-6,2.63,2.12,.78],[.98,2.1,-.45,.55]]){
      const img=document.createElement('a-image');img.setAttribute('src',logo.src)
      img.setAttribute('position',{x,y,z});img.setAttribute('width',size);img.setAttribute('height',size);root.append(img)
    }
  }
  logo.src=new URL('logo.png',import.meta.url).href
  function quiz(key,question,choices,correct,hint,why,next,detail=''){
    const ask=(prefix='')=>show(prefix+question,choices.map((answer,i)=>[answer,()=>{
      const record=answers[key]??={first:answer,correct:i===correct,complete:false}
      if(i!==correct)return ask('רמז: '+hint+' ')
      record.complete=true
      show(why,[['ממשיכים',next]],detail)
    }]),detail)
    ask()
  }
  function info(text,next){show(text,[['לשאלה',next]])}
  function reset(){
    study=null;g.study.visible=false;g.bee.visible=true
    animation=flight=reading=flagSide=null;landUntil=0
    opts={scenario:0,wind:1,fan:100,filter:'plates',field:true}
    answers={};trial=findings=null;phase=0;seen=new Set()
    chosen=holding=installed=fanOn=fieldOn=reveal=quizDone=false
    g.tag.visible=g.flag.visible=g.cartridge.visible=false
    g.meters.forEach(o=>o.visible=false)
    g.samples.forEach(o=>{o.visible=false;o.scale.setScalar(1)})
    g.samples[2].position.set(4.26,1.65,.87)
    g.flower.scale.setScalar(.68)
    g.bee.position.set(-5.52,2,2.4);g.vane.rotation.y=0;g.display([],0,false)
    board('עמדת החקלאי|נתוני הדמיה');jump('hive')
    show('היי, אני דבורת המחקר של המובילים 787! מצאתי משהו מוזר על פרח אבוקדו. תעזרו לי לגלות איך הוא הגיע לשם?',
      config.scenarios.map(({label},i)=>[label,()=>{opts.scenario=i;hive()}]))
  }
  function hive(){
    info('כשאני עוברת מפרח לפרח, גרגרי אבקה נדבקים אליי ועוזרים להאבקה. חוקרים מצאו על דבורי דבש גם סיבים ושברי פלסטיק.',()=>
      quiz('כוורת','מצאתם סיב על דבורה. מה אפשר להסיק?',['הדבורה נגעה בסיב','הסיב מחממה מסוימת','הדבורה חלתה'],0,
        'מה ראינו ממש?','נכון! ראינו מגע. מה המקור, והאם נפגעה בריאות הדבורה? אלה שאלות למחקר נוסף.',fly))
  }
  function fly(){
    flight=performance.now()
    show('אני עפה לעץ המזרחי. אפשר לעקוב אחריי בשביל או לעבור ישר אל הפרח.',[
      ['אל הפרח',()=>{flight=null;landUntil=performance.now()+1500;g.bee.position.set(4.49,1.91,.77);jump('flower');tag()}],
      ['תצפית על המטע',()=>{jump('wide');draw()}]])
  }
  function tag(){
    show('סמנו את הענף בתג צהוב. בסוף הניסוי נחזור בדיוק לכאן.',[['הצמדת תג',()=>{
      g.tag.visible=true;board();phase=1
      show('חלקיקי פלסטיק קטנים מחמישה מילימטרים נקראים מיקרופלסטיק. יש שברים ויש סיבים דקים. בואו נגדיל את הפרח.',[['ראיית חלקיקים',inspect]])
    }]],'',[4,1.07,.81])
  }
  function inspect(){
    g.flower.scale.setScalar(1.5)
    const names=['אבקה','אבק','סיב כחול']
    const desc=['גרגר אבקה. שימו לב לבליטות שעוזרות לו להיצמד.','גרגר אבק מחוספס. הוא שונה מהאבקה העגולה.','סיב דק וכחול. הצורה לבדה לא מגלה ממה הוא עשוי.']
    g.samples.forEach(o=>o.visible=true)
    function look(text){
      const actions=names.map((name,i)=>[(seen.has(i)?'✓ ':'')+name,()=>{
        seen.add(i);g.samples.forEach((s,j)=>s.scale.setScalar(i===j?1.7:1))
        if(i===2){
          const p=run({...opts,filter:'none'}).particles.find(p=>p.kind==='plastic'&&p.end==='tagged')
          replay(p,()=>{jump('flower');look(desc[i])})
        }else look(desc[i])
      }])
      if(seen.size===3)actions.push(['לקיחת הסיב',identify])
      show(text,actions)
    }
    look('בחרו כל אחד משלושת החלקיקים. מה שונה בצורה שלהם? בחירת הסיב תשחזר את מסלולו.')
  }
  function identify(){
    g.samples.forEach(o=>o.visible=false);g.flower.scale.setScalar(.68)
    quiz('חומר','איך נבדוק אם הסיב הכחול הוא פלסטיק?',['לפי הצבע','בבדיקה שמזהה את החומר','לפי מספר החלקיקים'],1,
      'גם צמר אפשר לצבוע בכחול.','צבע הוא רמז בלבד. בואו נניח את הדגימה בעמדת הזיהוי.',()=>{
        jump('lab')
        show('המעבדה מוכנה. הניחו את הסיב במגש המואר.',[['הנחת הדגימה',()=>{
          g.samples[2].position.set(6,1.11,1.44);g.samples[2].visible=true
          show('זיהוי מדומה: הסיב עשוי פלסטיק. חיישן השטח סופר חלקיקים מכל הסוגים. הוא לא מזהה חומר.',[['אל יריעת החממה',sheet]])
        }]],'',[6,1.39,1.42])
      })
  }
  function sheet(){
    jump('sheet')
    info('שמש, רוח ושחיקה יכולות לפורר יריעות חממה, שקיות ושלטים ישנים. גם בגדים סינתטיים משחררים סיבים שהרוח נושאת למטע.',()=>
      quiz('מקור','מצאנו חלקיק ליד החממה. האם הוא בהכרח מהיריעה שלה?',['כן, היא הכי קרובה','צריך לבדוק עוד מקורות'],1,
        'רוח יכולה להביא סיב מרחוק.','נבדוק את סוג הפלסטיק, את כיוון הרוח ואת המקורות בסביבה.',wind))
  }
  function wind(){
    phase=2;g.display([],0,false);jump('wind')
    show('השבשבת מצביעה מזרחה. אם הרוח תתהפך, גם עץ היעד עשוי להשתנות. סמנו בדגל לאן יגיעו יותר חלקיקים מהפתח.',[1,-1].map(side=>[side===1?'לעץ המזרחי':'לעץ המערבי',()=>{
      windPrediction=flagSide=side;g.flag.visible=true;g.flag.position.set(side*3.4,0,.7)
      jump('wide');placeMeter(0)
    }]))
  }
  function placeMeter(n){
    const side=n?-1:1
    const question=n?'איפה תציבו את תחנת ההשוואה?':'איפה נציב את התחנה במורד הרוח?'
    quiz(n?'השוואה':'רוח',question,['ממזרח','ממערב'],n,'הרוח נעה מזרחה. נשווה בין שני הצדדים.',
      n?'אותו גובה, אותו מרחק ושני צדדים שונים. עכשיו נמדוד.':'ממזרח נמדוד את האוויר שמגיע מהפתח.',()=>{
        g.meters[n?0:1].visible=true
        if(!n)return placeMeter(1)
        const r=run({...opts,filter:'none'})
        fanOn=true
        animate(r.particles,'עוקבים אחרי האוויר. החיישנים סופרים את כל סוגי החלקיקים.',()=>{
          reading=r.meters;board()
          const right=reading.east>reading.west?1:-1
          show((windPrediction===right?'התחזית התאימה!':'התחזית השתנתה בעקבות המדידה.')+' ממזרח נספרו '+reading.east+' חלקיקים וממערב '+reading.west+'.',
            [[right===flagSide?'למחקר בספרד':'תיקון הדגל',()=>{g.flag.position.x=right*3.4;spain()}]])
        })
      })
  }
  function spain(){
    jump('wind')
    info('במחקר בספרד נמצאו בממוצע 31 חלקיקי מיקרופלסטיק למטר מעוקב בתוך חממות ו־23 בחוץ. דמיינו קובייה שאורך כל צלע שלה מטר.',()=>
      quiz('הפרש','כמה חלקיקים נוספים יש בדגימה של מטר מעוקב בפנים?',['54','8','23'],1,'חסרו 23 מ־31.',
      'שמונה! כדי לדעת כמה חלקיקים יוצאים בשעה צריך למדוד גם כמה אוויר עובר בפתח.',()=>
      quiz('מסקנת המחקר','מה מלמדים שני הממוצעים?',['הריכוז בפנים גבוה יותר','כל הסיבים בחוץ מהחממה'],0,'המדידה נתנה ריכוזים.',
      'הממוצע בפנים גבוה יותר. מקור החלקיקים עדיין דורש בדיקה.',install),'נתוני מחקר מספרד\nבפנים 31 · בחוץ 23\nחלקיקים למטר מעוקב'))
  }
  function equipment(){
    g.cartridge.visible=holding||installed&&opts.filter!=='none'
    g.cartridge.position.set(installed ? 0 : .74,holding ? .23 : 0,holding ? .85 : 0)
    g.plates.visible=opts.filter==='plates'
    g.fibres.visible=opts.filter==='fibre'
    g.charge.visible=g.plates.visible&&fieldOn&&fanOn
    g.vane.rotation.y=opts.wind===1?0:Math.PI
    board(findings?results(findings):'נתוני הדמיה|רשת כניסה ← טעינה|לוחות איסוף ← יציאה')
  }
  function install(){
    phase=3;jump('vent');fanOn=false;g.display([],0,false)
    g.cartridge.visible=true;g.cartridge.position.set(1.28,-.33,.29)
    show('זה מסנן המובילים 787. תפסו את המחסנית בצד ימין והכניסו אותה לפתח.',[['אחיזה במחסנית',()=>{
      holding=true;equipment()
      show('המחסנית בידיכם. בחרו בפתח כדי לחבר אותה. האוויר יזרום בין הלוחות.',[['הכנסה לפתח',()=>{
        holding=false;installed=true;equipment()
        show('עקבו אחר האוויר מהרשת, דרך אזור הטעינה ובין הלוחות. הפעילו את המאוורר והשאירו את השדה כבוי.',[['הפעלת מאוורר',()=>{
          fanOn=true;equipment();particle()
        }]],'',[-.38,.78,.17])
      }]],'',[0,1.55,.32])
    }]],'',[1.21,1.17,.6])
  }
  function particle(){
    phase=4
    jump('close')
    const off=run({...opts,field:false}),on=run(opts)
    const p=on.particles.find(p=>p.kind==='plastic'&&p.end==='caught')
    const original=off.particles[p.id]
    function compare(){
      fieldOn=false;equipment()
      animate([original],'בלי שדה הסיב ממשיך עם האוויר. שימו לב לנקודת ההתחלה.',()=>{
        show('עכשיו נשגר את אותו סיב מאותה נקודה ונפעיל את השדה.',[['הפעלת השדה',()=>{
          fieldOn=true;equipment()
          animate([p],'הסיב נטען. הביטו איך המסלול מתעקם עד ללוח.',()=>{
            show('הסיב נצמד ללוח! בזרימה מהירה נשאר פחות זמן לסטייה. סיבים אחרים יכולים לצאת.',[['למשימת החקלאי',farmer],['השוואה חוזרת',compare]])
          },true)
        }]],'',[.38,.78,.17])
      },true)
    }
    show('בואו נסתכל מקרוב כמו חלקיק זעיר. כשמפעילים את השדה, אזור הטעינה מעניק לסיב מטען חשמלי. עצרו את הסיב לפני ההשוואה.',[['שיגור סיב',()=>{
      animate([original],'לחצו כדי לעצור את הסיב באזור הטעינה.',freeze,true,freeze)
    }]])
    function freeze(){
      animation=null;g.display([original],original.start+(1-original.start)/4,true)
      quiz('מסלול','איזה מסלול אפשרי לסיב טעון כשהשדה פועל?',['ישר בלבד ↑','מתעקל אל הלוח ↗'],1,
        'השדה מושך את הסיב הצידה.','השדה עשוי להסיט את הסיב ללוח. נשווה למסלול ללא שדה ונבדוק אם הספיק להגיע.',compare)
    }
  }
  function farmer(){
    phase=5;g.display([],0,false);jump('wall')
    info('החקלאי צריך אוויר לצמחים. בלוחות השדה מסיט חלקיקים. במסנן סיבי שכבת סיבים לוכדת אותם, אבל מקשה על מעבר האוויר.',()=>
      quiz('אוורור','מה ייחשב הצלחה?',['לכבות את המאוורר','פחות חלקיקים ועמידה ביעד האוורור'],1,
      'גם לצמחים דרוש אוויר.','כיבוי המאוורר עוצר את הפליטה וגם את האוורור. היעד שלנו הוא לפחות 80 יחידות זרימה.',setup))
  }
  function setup(){
    const free=phase===8
    findings=null;trial=null;g.display([],0,false)
    fieldOn=opts.field;fanOn=opts.fan>0;installed=true;reading=null;equipment()
    const cycle=(key,list)=>()=>{opts[key]=list[(list.indexOf(opts[key])+1)%list.length];setup()}
    const actions=[['ניסוי בסיס',predict],['מאוורר · '+opts.fan,cycle('fan',config.fans)],
      ['מחסנית · '+filters[opts.filter],cycle('filter',['plates','fibre'])]]
    if(free){
      actions.push(['רוח '+(opts.wind===1?'מזרחה':'מערבה'),cycle('wind',[1,-1])],
        [config.scenarios[opts.scenario].label,cycle('scenario',[0,1])],
        [reveal?'הסתרת סוגים':'חשיפת סוגים',()=>{reveal=!reveal;setup()}])
      if(opts.filter==='plates')actions.push([opts.field?'כיבוי שדה':'הפעלת שדה',cycle('field',[true,false])])
    }
    show('בחרו מהירות ומסנן. נבדוק קודם בלי מסנן ואחר כך עם המחסנית. הרוח, המקורות והזמן יישארו זהים.',actions,
      'נתוני הדמיה\nיעד אוורור 80 יחידות\n'+config.scenarios[opts.scenario].label+(reveal?'\nכחול • פלסטיק\nזהוב • אבקה\nחום • אבק':''))
  }
  function predict(){
    show('מה לדעתכם יקרה בפרח אחרי שנוסיף את המסנן?', ['פחות חלקיקים','כמעט בלי שינוי'].map((guess,i)=>[guess,()=>{
      chosen=i;trial=pair(opts);installed=false;fieldOn=false;equipment();jump('wide')
      animate(trial[0].particles,'הרצת בסיס ללא מסנן. שימו לב לכיוון הרוח ולחלקיקים שעוברים מחוץ לחממה.',()=>{
        const a=trial[0]
        reading=a.meters;board()
        show('זו נקודת ההשוואה. עכשיו נשנה רק את המסנן.',[['הרצה עם מסנן',filtered]],'נתוני הדמיה · בסיס\nיצאו '+a.out+'\nבפרח '+a.flower+'\nזרימה '+a.air+' מתוך יעד 80')
      })
    }]))
  }
  function filtered(){
    installed=true;fieldOn=opts.field;equipment()
    animate(trial[1].particles,'שימו לב לחלקיקים שנעצרו ולחלקיקים שיצאו. האם כולם עברו דרך הפתח?',()=>{
      findings=trial;reading=trial[1].meters
      jump('wall');equipment()
      const [a,b]=trial
      const small=a.flower-b.flower<=a.flower*config.weakChange
      const msg=(small===!!chosen?'התחזית התאימה. ':'הנתונים מפתיעים! ')+conclusion(trial)+'.'
      if(phase===8)return show(msg,[['שינוי התנאים',setup],['אל הפרח',returnFlower],['החלפת רוח',reverse]],results(trial))
      show(msg,[['בדיקה ליד הדבורה',()=>{
        quiz('בדיקה','איך נבדוק אם היה שינוי ליד הדבורה?',['נספור רק על הלוחות','נחזור לענף המסומן'],1,
          'איפה התחלנו את המדידה?','נשווה את אותו פרח באותם תנאים. ספירה על המסנן לבדה לא מספיקה.',returnFlower,results(trial))
      }],['ניסוי חדש',setup]],results(trial))
    })
  }
  function returnFlower(){
    if(phase!==8)phase=6
    jump('flower')
    const b=findings[1]
    const fiber=b.particles.filter(p=>p.kind==='plastic'&&p.end==='tagged')
    const target=fiber.find(p=>p.source==='outside')||fiber[0]
    g.display([],0,false);g.samples[2].position.set(4,1.63,.83);g.samples[2].visible=!!target
    const next=phase===8?explore:finalQuestion
    function trace(){
      if(!target)return next()
      show('בחרתם סיב שהגיע לפרח. נבדוק בדיוק מאין הגיע.',[['הצג את המסלול שלי',()=>replay(target,()=>{
        jump('flower')
        show(target.source==='outside'?'הסיב הזה הגיע מבחוץ ועקף את המסנן. גם מסנן טוב לא יעצור אותו.':'הסיב הזה עבר דרך הפתח ויצא עם האוויר. הלכידה אינה מושלמת.',[['למסקנה',next]],results(findings))
      })]])
    }
    const action=target?'בחירת סיב כחול':'בדיקת ההסבר'
    show('אותו תג, אותו פרח. לפני הסינון הגיעו '+findings[0].flower+' חלקיקים ואחריו '+b.flower+'. '+(target?'בואו נחקור סיב שנחת כאן.':'לא נחת כאן סיב פלסטיק בהרצה הזאת.'),[[action,()=>{
      if(phase===8)return trace()
      quiz('עקיפה','איך ייתכן שנלכדו הרבה חלקיקים ובפרח היה שינוי קטן?',['כולם חייבים לעבור במסנן','חלקם הגיעו ממקור אחר'],1,
        'חשבו על הרוח מחוץ לחממה.','חלקיקים יכולים לעקוף את הפתח. נבדוק מה מראים המסלולים בניסוי שלנו.',trace)
    }]],results(findings),target?[4,1.17,.92]:null)
  }
  function finalQuestion(){
    const correct=conclusion(findings)
    const options=[correct,correct.replace(/ · .+$/,findings[1].air>=config.target?' · האוורור נמוך מהיעד':' · האוורור מספיק'),
      (findings[0].flower===findings[1].flower?'פחות חלקיקים בפרח':'אין שינוי בפרח')+' · '+correct.split(' · ')[1]]
    const index=findings[1].flower%3
    options.unshift(...options.splice(3-index))
    quiz('מסקנה','מה גילית בניסוי שלך?',options,index,'השוו את הספירות בפרח ואת הזרימה ליעד 80.',
      correct+'. למדנו על הגעת חלקיקים. השפעתם על בריאות הדבורים נשארת שאלת מחקר.',finish,results(findings))
  }
  function finish(){
    phase=7
    const records=Object.entries(answers),correct=records.filter(([,r])=>r.correct).length
    const hints=records.filter(([,r])=>!r.correct).map(([k])=>k)
    if(!quizDone){
      quizDone=true
      document.dispatchEvent(new CustomEvent('rk-quiz',{detail:{correct,total:records.length,kind:'bee787',answers:structuredClone(answers)}}))
    }
    show('בעקבות הדבורה · '+team+'. השלמתם 7 מתוך 7 משימות! קיבלתם את התג חוקר 787. עניתם נכון בניסיון הראשון על '+correct+' מתוך '+records.length+' שאלות.',
      [['נסה רוח אחרת',reverse],['חקר חופשי',explore],['חזור ללובי',leave]],
      results(findings)+'\nהושלמו לאחר רמז: '+(hints.join(', ')||'אין'))
  }
  function explore(){phase=8;jump('wall');g.samples[2].visible=false;setup()}
  function reverse(){opts.wind*=-1;explore()}
  function animate(particles,text,done,trace=false,stop=null){
    const anim=animation={particles,start:performance.now(),done,trace}
    show(text,stop?[['עצירת הסיב',stop]]:[['השהיה',()=>pause(anim,text)]])
  }
  function pause(anim,text){
    if(animation!==anim)return
    const at=performance.now()
    anim.paused=true
    show('עצרנו את הזמן. התבוננו במיקום החלקיקים.',[['המשך',()=>{
      anim.start+=performance.now()-at;anim.paused=false
      show(text,[['השהיה',()=>pause(anim,text)]])
    }]])
  }
  function replay(p,done){
    jump('wide')
    animate([p],'הילוך חוזר של הסיב הכחול. שימו לב מאיפה הוא יוצא ואיפה הוא נעצר.',done,true)
  }
  const eye=new T.Vector3(),heading=new T.Vector3(),goal=new T.Vector3()
  let lastTick=0,landUntil=0,talk=0
  function tick(now){
    const dt=Math.min(.08,(now-lastTick)/1000),t=now*.001
    lastTick=now
    g.breeze(t,opts.wind)
    const spinning=fanOn||phase<3
    if(spinning)g.rotor.rotation.z-=dt*opts.fan*.06
    g.ventAir(t,spinning&&!study&&!animation,opts.wind,opts.fan)
    if(study){g.inspectFrame((now-study.since)/1000);return}
    sc.camera.getWorldPosition(eye)
    sc.camera.getWorldDirection(heading)
    heading.y=0;heading.normalize()


    g.wings.forEach((o,i)=>o.rotation.z=(i?1:-1)*(.55+.36*Math.sin(now*.027)))
    talk+=((voice.level?.()||0)-talk)*Math.min(1,dt*18)
    g.mouth.scale.set(.15-.03*talk,.035+.17*talk,.05)
    if(flight!==null){
      const u=Math.min(1,(now-flight)/6700)
      g.bee.position.set(-5.52+10.01*u,2-.09*u+Math.sin(Math.PI*u)*.87,2.4-1.63*u)
      if(u===1){flight=null;landUntil=now+1500}
    }else if(now>landUntil){
      // Follow the player's horizontal heading without moving the camera.
      const side=.81+.065*Math.sin(t*1.6)
      goal.copy(eye).addScaledVector(heading,1.92)
      goal.x-=heading.z*side;goal.z+=heading.x*side
      goal.y+=.06+.065*Math.sin(t*2.7)
      g.bee.position.lerp(goal,1-Math.exp(-dt*3.4))
    }
    g.bee.lookAt(eye)
    g.bee.rotateZ(.065*Math.sin(t*2))

    const a=animation
    if(a&&!a.paused){
      const t=Math.min(1,(now-a.start)/(config.seconds*1000))
      g.display(a.particles,t,reveal||a.trace)
      if(t===1){animation=null;a.done()}
    }
  }
  if(!AFRAME.components['bee-clock'])AFRAME.registerComponent('bee-clock',{
    tick(){this.el.beeFrame?.(performance.now())}
  })
  root.beeFrame=tick;root.setAttribute('bee-clock','')
  reset()
  return ()=>{abort.abort();delete rig.rkHome;root.removeAttribute('bee-clock');delete root.beeFrame;ui.remove();g.dispose();voice.shutUp()}
}
