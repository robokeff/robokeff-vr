import {orchard} from './orchard.mjs'
import {config, pair, run, conclusion} from './model.mjs'

const team='המובילים 787'
const locations={
  hive:[-6,5],flower:[4,2.65],lab:[6,3.25],wind:[1.8,3.65],
  close:[0,1.48],vent:[0,2.55],wide:[0,7.8],wall:[-1.62,2.8],sheet:[-1.7,2.7]
}
const phases=['הכוורת','בלשי הפרח','אתגר הרוח','הרכבת המסנן','בגודל של חלקיק','משימת החקלאי','חזרה לפרח','חוקר 787','חקר חופשי']
const goals=['לעזור לדבורה ולמצוא את הפרח שעליו מצאה את הסיב','לבדוק את החלקיקים על הפרח ולזהות את הסיב',
  'לגלות לאן הרוח לוקחת את החלקיקים','להרכיב את המסנן בפתח החממה','לראות איך המסנן תופס סיב',
  'למצוא מסנן שמוריד חלקיקים ומשאיר אוויר לצמחים','לבדוק אם פחות חלקיקים מגיעים לפרח','סיימתם! קיבלתם את תג החוקרים',
  'לנסות תנאים אחרים בעצמכם']
const greetText='היי, אני דבורת המחקר של המובילים 787! על פרח אבוקדו מצאתי סיב כחול קטנטן, אולי של פלסטיק. המשימה שלנו: לגלות מאיפה הוא הגיע, ולבנות מסנן שישמור על הפרחים ועל הדבורות. לחצו על יוצאים למשימה כדי להתחיל.'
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
    // 17.12 (בקשת ברוך): גם החיות מגיבות ללחיצה, קופצות עם צליל
    animal.classList.add('clickable')
    animal.addEventListener('click',()=>{if(intro)return;sfx('boing')
      animal.setAttribute('animation__hop',{property:'position',from:{x,y:0,z},to:{x,y:.45,z},dir:'alternate',loop:2,dur:260,easing:'easeOutQuad'})})
  }
  controls.object3D.scale.set(.77,.77,1)
  // ---------- 17.12 (בקשת ברוך): כל חפץ בעולם מגיב ללחיצה ----------
  // הדבורה מחייכת ועושה סיבוב, הפרח נפתח ונסגר, מהכוורת יוצאות דבורים קטנות, החיות קופצות. כל אחד עם צליל משלו
  function sfx(...k){k.forEach(n=>{try{voice.fx(n)}catch{}});try{voice.haptic?.('click')}catch{}}
  let smileUntil=0,flipAt=0,bloom=null
  const smile=new THREE.Mesh(new THREE.TorusGeometry(.11,.024,8,20,Math.PI),new THREE.MeshBasicMaterial({color:0x7a1430}))
  smile.rotation.z=Math.PI;smile.position.set(0,-.02,.54);smile.visible=false;g.bee.add(smile)
  function tapSpot(x,y,z,r,fn){const h=entity();h.setAttribute('geometry',{primitive:'sphere',radius:r})
    h.setAttribute('material','opacity:0;transparent:true;depthWrite:false');h.object3D.position.set(x,y,z)
    h.classList.add('clickable');h.addEventListener('click',()=>{if(!intro&&!study)fn()});return h}
  const beeSpot=tapSpot(0,0,0,.2,()=>{smileUntil=performance.now()+2600;flipAt=performance.now();sfx('chime','buzz')})
  tapSpot(config.flower[0],config.flower[1],config.flower[2],.28,()=>{
    if(!bloom)bloom={at:performance.now(),base:g.flower.scale.x,set:g.flower.scale.x};sfx('pop','chime')})
  tapSpot(-6,.9,2.1,.62,()=>{sfx('buzz')
    for(let i=0;i<7;i++){const b=entity(),a=i/7*6.283,r=.9+Math.random()*.8
      b.setAttribute('geometry',{primitive:'sphere',radius:.045});b.setAttribute('material','color:#ffc21a;emissive:#ff9d00;emissiveIntensity:.5')
      b.object3D.position.set(-6,1.11,2.68)
      b.setAttribute('animation',{property:'position',to:{x:-6+Math.cos(a)*r,y:1.4+Math.random()*1.2,z:2.68+Math.abs(Math.sin(a))*r},dur:1400,easing:'easeOutQuad'})
      setTimeout(()=>b.remove(),1500)}})
  let phase,place,opts,answers,findings,trial,flight,animation,flagSide,reading,
    chosen,holding,installed,fanOn,fieldOn,reveal,muted=false,screen,windPrediction,seen,quizDone
  // ---------- Narration ----------
  // Every sentence is recorded once (Leda, teen) and kept in shared storage. A sentence that was not
  // recorded yet used to be dropped when the child moved on before the recording finished, so the
  // headset stayed silent. Now one queue loads or records each sentence and speaks it only when ready,
  // and in the background it prepares the next few sentences of the story, so the next screens are ready too.
  // Only a few ahead, so a headset never downloads the whole story at once.
  const VOICE='Leda',STYLE='teen'
  const spoken=text=>{
    const t=text.replaceAll('787','שבע, שמונה, שבע')
      .replaceAll('31 חלקיקי','שלושים ואחד חלקיקי').replaceAll('ו־23 בחוץ','ועשרים ושלושה בחוץ')
      .replaceAll('7 מתוך 7 משימות','שבע מתוך שבע משימות').replaceAll(' · ','. ')
    return voice.norm?voice.norm(t):t
  }
  const tts={jobs:new Map(),queue:[],working:false,stopped:false,said:0,pending:false}
  const canRecord=()=>!!voice.ttsBuffer&&voice.voice!=='off'&&voice.on!==false&&(!voice.canTts||voice.canTts(VOICE))
  function want(line,urgent=false){
    let job=tts.jobs.get(line)
    if(!job){job={line,state:'waiting'};job.promise=new Promise(r=>job.resolve=r);tts.jobs.set(line,job)}
    if(job.state==='waiting'){
      tts.queue=tts.queue.filter(j=>j!==job)
      if(urgent)tts.queue.unshift(job);else tts.queue.push(job)
      work()
    }
    return job.promise
  }
  const sleep=ms=>new Promise(r=>setTimeout(r,ms))
  async function work(){
    if(tts.working)return
    tts.working=true
    while(tts.queue.length&&!tts.stopped&&!abort.signal.aborted){
      const job=tts.queue.shift();job.state='busy'
      try{await voice.ttsBuffer(job.line,VOICE,STYLE);job.state='ready';job.resolve(true)}
      catch(e){
        const m=String(e?.message||e)
        if(/no_key|503/.test(m)){job.state='failed';job.resolve(false);tts.stopped=true;break}
        if(/quota/.test(m)){
          // The voice service allows only a few new sentences a minute. Wait and try again.
          job.state='waiting';tts.queue.unshift(job)
          await sleep(Math.max(3000,(voice.quotaUntil||0)-Date.now()+800));continue
        }
        job.state='failed';job.resolve(false);tts.jobs.delete(job.line)
      }
    }
    tts.working=false
  }
  function speak(){
    voice.shutUp()
    const id=++tts.said
    tts.pending=false
    if(muted||!screen?.text)return
    voice.init()
    const line=spoken(screen.text)
    if(!canRecord()){voice.speak(line,null,{voice:VOICE,style:STYLE,cloudOnly:true});return}
    const job=tts.jobs.get(line)
    if(job?.state!=='ready'){tts.pending=true;setTimeout(()=>{if(id===tts.said&&tts.pending)draw()},900)}
    const ready=want(line,true);prepareNext(line)
    ready.then(ok=>{
      if(id!==tts.said||muted||abort.signal.aborted)return
      const late=tts.pending;tts.pending=false
      if(late)draw()
      if(ok)voice.speak(line,null,{voice:VOICE,style:STYLE,cloudOnly:true})
    })
  }
  // The story's fixed sentences, in story order, read from this file so the list never falls behind.
  const story=[],hintFor=new Map()
  let cursor=-1
  function prepareNext(line){
    const i=story.indexOf(line)
    if(i>=0)cursor=i
    if(hintFor.has(line))want(hintFor.get(line))
    for(const next of story.slice(cursor+1,cursor+6))want(next)
  }
  async function recordStory(){
    if(!canRecord())return
    let source=''
    try{source=await (await fetch(import.meta.url,{signal:abort.signal})).text()}catch{return}
    const lines=[],hints=[]
    for(const m of source.matchAll(/(?:show|info)\('([^'\n]{12,})'[,)]|animate\([^'\n]*?'([^'\n]{12,})'|quiz\('[^']*','([^']+)',\[[^\]]*\],\d+,\s*'([^']*)',\s*'([^']+)'/g)){
      if(m[1]||m[2])lines.push(m[1]||m[2])
      else{lines.push(m[3],m[5]);hints.push([m[3],'רמז: '+m[4]+' '+m[3]])}
    }
    if(abort.signal.aborted)return
    story.push(...new Set(lines.map(spoken)))
    hints.forEach(([question,hint])=>hintFor.set(spoken(question),spoken(hint)))
    prepareNext(screen?.text?spoken(screen.text):'')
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
  // A glowing arrow that bobs above the next thing to press.
  function pointer(parent,x,y,z){
    const arrow=entity(parent)
    arrow.setAttribute('position',{x,y,z})
    arrow.setAttribute('animation','property: position; to: '+x+' '+(y+.12)+' '+z+'; dir: alternate; loop: true; dur: 650; easing: easeInOutSine')
    const head=document.createElement('a-cone')
    head.setAttribute('radius-bottom',.09);head.setAttribute('radius-top',0);head.setAttribute('height',.2)
    head.setAttribute('rotation','180 0 0');head.setAttribute('material','shader:flat;color:#ffd21f')
    const shaft=document.createElement('a-cylinder')
    shaft.setAttribute('radius',.03);shaft.setAttribute('height',.18);shaft.setAttribute('position','0 .18 0')
    shaft.setAttribute('material','shader:flat;color:#ffd21f')
    const ring=document.createElement('a-torus')
    ring.setAttribute('radius',.13);ring.setAttribute('radius-tubular',.008);ring.setAttribute('position','0 -.14 0');ring.setAttribute('rotation','90 0 0')
    ring.setAttribute('material','shader:flat;color:#fff3a8;transparent:true;opacity:.8')
    ring.setAttribute('animation','property: scale; from: .6 .6 .6; to: 1.3 1.3 1.3; dir: alternate; loop: true; dur: 650')
    arrow.append(head,shaft,ring)
    return arrow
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
  let study=null,anchorNeeded=true,collapsed=false,menuOpen=false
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
    if(intro)endIntro()
    if(study)closeStudy()
    const m=mover();if(m)rig.object3D.rotation.y-=m.yaw()
    const keep=place;jump('hive');place=keep
    anchorNeeded=true;draw()
  }
  // ---------- Opening: fade from black, the team logo, the bee flies in buzzing ----------
  let intro=null,introSeen=false
  const introSkip=['דלג על הפתיחה',()=>endIntro()]
  function opening(done){
    voice.playMusic?.('forest')
    const card=entity()
    card.object3D.scale.setScalar(.001)
    const art=document.createElement('a-image')
    art.setAttribute('material','shader:flat;transparent:true;alphaTest:.02;anisotropy:8')
    art.setAttribute('src',logo.src)
    art.setAttribute('width',.74);art.setAttribute('height',.74);art.setAttribute('position','0 .5 0')
    card.append(art)
    const halo=new T.Mesh(new T.TorusGeometry(.43,.012,8,64),new T.MeshBasicMaterial({color:0xffd34a,transparent:true,opacity:.85}))
    halo.position.set(0,.5,-.02);card.object3D.add(halo)
    label(card,'בעקבות הדבורה',0,-.05,0,1.9,.32,null,'#0a2c46')
    label(card,team+' · המנחיל, רמת גן',0,-.33,0,1.9,.17,null,'#0a2c46')
    // The rig's own fade sphere (the one teleport uses) follows the head in the headset too.
    const fade=rig.querySelector('#rkFade')?.getObject3D('mesh')?.material||null
    if(fade)fade.opacity=1
    intro={start:null,card,halo,fade,done,path:null}
    // 17.12 (בקשת ברוך): בזמן הפתיחה רק לוגו אחד, הלוגו הקבוע בסצנה מוסתר עד סוף הפתיחה
    sceneLogos.forEach(i=>i.object3D.visible=false)
    screen={text:'',actions:[introSkip],detail:'',target:null};draw()
  }
  function placeIntro(now){
    const eye=new T.Vector3(),dir=new T.Vector3()
    sc.camera.getWorldPosition(eye);sc.camera.getWorldDirection(dir);dir.y=0;dir.normalize()
    const right=new T.Vector3(-dir.z,0,dir.x),at=(f,r,u)=>eye.clone().addScaledVector(dir,f).addScaledVector(right,r).add(new T.Vector3(0,u,0))
    intro.start=now
    intro.card.object3D.position.copy(at(2.5,0,.1))
    intro.card.object3D.rotation.y=Math.atan2(-dir.x,-dir.z)
    intro.path=[at(15,-7,4.2),at(6,5,2.4),at(3.4,-1.7,.7),at(1.92,.81,.06)]
    g.bee.position.copy(intro.path[0])
  }
  function endIntro(proceed=true){
    if(!intro)return
    const {card,halo,fade,done}=intro
    intro=null
    card.remove();halo.geometry.dispose();halo.material.dispose()
    sceneLogos.forEach(i=>i.object3D.visible=true)
    if(fade)fade.opacity=0
    landUntil=0
    if(proceed)done()
  }
  const ease=u=>u<.5?4*u*u*u:1-(-2*u+2)**3/2
  const pop=u=>{const c=1.70158;return 1+(c+1)*(u-1)**3+c*(u-1)**2}
  const curve=(p,u,out)=>{
    const v=1-u
    return out.set(0,0,0).addScaledVector(p[0],v*v*v).addScaledVector(p[1],3*v*v*u)
      .addScaledVector(p[2],3*v*u*u).addScaledVector(p[3],u*u*u)
  }
  const ahead=new T.Vector3()
  function introFrame(now){
    if(!intro.start)placeIntro(now)
    // 17.12 (בקשת ברוך): כרטיס הפתיחה (לוגו, שם וקבוצה) מצויר מעל הכוורת, העצים והשלטים שבדרך, בטלפון, במחשב ובמשקפת
    intro.card.object3D.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{if(m.depthTest){m.depthTest=false;m.transparent=true}});if(o.isMesh)o.renderOrder=60})
    const s=(now-intro.start)/1000
    if(intro.fade)intro.fade.opacity=Math.max(0,1-s/1.6)
    const fly=Math.min(1,Math.max(0,(s-.4)/6.2)),e=ease(fly)
    curve(intro.path,e,g.bee.position)
    if(fly<1){curve(intro.path,Math.min(1,e+.02),ahead);g.bee.lookAt(ahead)}else g.bee.lookAt(eye)
    const grow=s<1.8?0:s<2.5?pop((s-1.8)/.7):s<8.2?1:Math.max(.001,1-(s-8.2)/.5)
    intro.card.object3D.scale.setScalar(Math.max(.001,grow))
    intro.halo.rotation.z=s*.8;intro.halo.material.opacity=.55+.3*Math.sin(s*3)
    if(s>8.7)endIntro()
  }
  // ---------- Sound: forest music, wind, the greenhouse fan and a buzz that comes from the bee ----------
  // The bus is RKX's ambience bus, so switching worlds (RKX.stop / stopAllSound) silences it too.
  let sound=null
  function soundscape(){
    if(!voice.init?.()||!voice.ctx)return null
    const c=voice.ctx
    voice.stopAmb?.()
    const bus=c.createGain();bus.gain.value=0;bus.connect(voice.bus?.music||voice.master);voice.amb=bus // rk-audio-ok: through RKX (music bus); RKX moves the listener with the head every frame
    bus.gain.setTargetAtTime(1,c.currentTime,.8)
    const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const sources=[]
    const noise=()=>{const n=c.createBufferSource();n.buffer=buffer;n.loop=true;n.start();sources.push(n);return n}
    const osc=(type,f)=>{const o=c.createOscillator();o.type=type;o.frequency.value=f;o.start();sources.push(o);return o}
    const filter=(type,f,q=.7)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b}
    const gain=v=>{const x=c.createGain();x.gain.value=v;return x}
    const panner=()=>{const p=c.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=1.2;p.rolloffFactor=1;p.connect(bus);return p}
    // Wind: low rumbling noise with slow gusts.
    const wind=gain(.05),gust=osc('sine',.09),gustDepth=gain(.03),windTone=filter('lowpass',420)
    gust.connect(gustDepth);gustDepth.connect(wind.gain)
    noise().connect(windTone);windTone.connect(wind);wind.connect(bus)
    // Fan: a hum and filtered air hiss, placed at the vent.
    const fanPan=panner(),fan=gain(0),hum=osc('sawtooth',46),humTone=filter('lowpass',160),hiss=filter('bandpass',900,.6)
    hum.connect(humTone);humTone.connect(fan);noise().connect(hiss);hiss.connect(fan);fan.connect(fanPan)
    setPos(fanPan,{x:0,y:1.65,z:-.5})
    // Buzz: two detuned saws with a fast wobble, placed on the bee.
    const buzzPan=panner(),buzz=gain(0),wing=gain(1),tone=filter('bandpass',640,1.1),wobble=osc('sine',23),wobbleDepth=gain(.35)
    osc('sawtooth',228).connect(tone);osc('sawtooth',231.5).connect(tone)
    wobble.connect(wobbleDepth);wobbleDepth.connect(wing.gain)
    tone.connect(wing);wing.connect(buzz);buzz.connect(buzzPan)
    return {bus,fan,buzz,buzzPan,last:{},
      stop(){
        sources.forEach(n=>{try{n.stop()}catch{}})
        if(voice.amb===bus)voice.stopAmb?.()
        else try{bus.disconnect()}catch{}
      }}
  }
  function setPos(p,v){
    try{if(p.positionX){p.positionX.value=v.x;p.positionY.value=v.y;p.positionZ.value=v.z}else p.setPosition(v.x,v.y,v.z)}catch{}
  }
  function level(node,key,value){
    if(Math.abs((sound.last[key]??-1)-value)<.004)return
    sound.last[key]=value;node.gain.setTargetAtTime(value,voice.ctx.currentTime,.25)
  }
  function soundFrame(spinning){
    if(!sound||voice.amb!==sound.bus)return
    setPos(sound.buzzPan,g.bee.getWorldPosition(beePos))
    const talking=!!voice.vo
    level(sound.buzz,'buzz',(intro?(intro.start&&(performance.now()-intro.start)<7000?.32:.06):flight!==null?.2:.035)*(talking?.35:1))
    level(sound.fan,'fan',spinning?.09*opts.fan/100:0)
  }
  const beePos=new T.Vector3()
  // ---------- River of glowing particles ----------
  const outShare=new Map()
  function riverDensity(){
    if(!opts.fan)return 0
    const filter=installed?opts.filter:'none',field=installed&&fieldOn
    const key=[opts.scenario,opts.fan,filter,field].join()
    if(!outShare.has(key))outShare.set(key,run({...opts,filter,field}).out/config.inside)
    return outShare.get(key)
  }
  function pointScale(){
    const r=sc.renderer
    if(r?.xr?.isPresenting)return .03*1900/2
    const h=r?.domElement?.height||900,fov=(sc.camera.fov||80)*Math.PI/360
    return .03*h/(2*Math.tan(fov))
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
    if(intro){
      ui.classList.add('bee-opening')
      nav.replaceChildren();aside.replaceChildren();footer.replaceChildren()
      button(nav,introSkip[0],introSkip[1])
      controls.replaceChildren();objects.replaceChildren()
      if(xr)label(controls,introSkip[0],0,-1.2,-2.45,1.3,.28,introSkip[1],'#056456')
      return refresh()
    }
    ui.classList.remove('bee-opening')
    const title=study?(study.index<0?'חתך החממה':specimens[study.index][0]):phase<7?'שלב '+(phase+1)+' מתוך 7 · '+phases[phase]:phases[phase]
    const goal=study?'חוקרים מקרוב. "חזרה למשימה" ממשיך מאיפה שעצרתם':'המשימה עכשיו: '+goals[phase]
    const common=[['🏠 נקודת ההתחלה',goHome],[study?'מרכוז':'חזור לדבורה',()=>{anchorNeeded=true;if(!study)jump(place);draw()}],
      ...(study?[]:[['פינת מחקר',()=>research()],['זכוכית מגדלת',()=>research(0)],['מיקרוסקופ',()=>research(1)]]),['שמע שוב',()=>{muted=false;speak()}],
      [muted?'הפעל קול':'השתק',()=>{muted=!muted;draw();speak()}],['התחל מחדש',reset],['חזור ללובי',leave]]
    const toggle=[collapsed?'הצגת חלון':'מזעור',()=>{collapsed=!collapsed;draw()}]
    common.splice(common.length-1,0,toggle)
    ui.classList.toggle('collapsed',collapsed)
    nav.replaceChildren();aside.replaceChildren();footer.replaceChildren()
    for(const [name,fn] of common)button(nav,name,fn)
    if(detail)aside.textContent=detail
    if(!study&&phase===7){const img=new Image();img.src=new URL('branch.jpg',import.meta.url).href;img.alt='הענף שסימנתם';aside.prepend(img)}
    const caption=document.createElement('strong');caption.textContent=title
    const aim=document.createElement('em');aim.className='bee-goal';aim.textContent=goal
    if(tts.pending)aim.textContent+=' · הקול נטען…'
    caption.append(aim)
    const choices=document.createElement('div')
    const message=document.createElement('section');message.append(caption,text)
    footer.append(message,choices);footer.scrollTop=0
    actions.forEach(([name,fn])=>button(choices,name,fn))
    controls.replaceChildren();objects.replaceChildren()
    labels.object3D.visible=objects.object3D.visible=!study
    if(target){
      const [x,y,z,index=0]=target
      label(objects,actions[index][0],x,y,z,1.15,.24,actions[index][1],'#006658')
      pointer(objects,x,y+.36,z)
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
      // Title and the current objective sit on top, the menu button right beside them.
      label(controls,title+'|'+goal+(tts.pending?' · הקול נטען':''),0,-.37,-2.45,2.95,.32,null,'#0b3e5c')
      label(controls,menuOpen?'סגירת התפריט':'תפריט',1.95,-.37,-2.45,.82,.32,()=>{menuOpen=!menuOpen;draw()},'#c25a08')
      if(menuOpen){
        label(controls,'תפריט · בחרו פעולה',0,-.75,-2.45,2.95,.3)
        common.forEach(([name,fn],i)=>label(controls,name,(1-i%3)*1,-1.1-Math.floor(i/3)*.32,-2.45,.95,.29,()=>{menuOpen=false;fn()},'#0c4953'))
      }else{
        label(controls,wrap(text,46),0,-.815,-2.45,2.95,.54)
        actions.forEach(([name,fn],i)=>{
          const cols=actions.length===1?1:2
          label(controls,wrap(name,22),cols===1?0:(.5-i%2)*1.5,-1.265-Math.floor(i/2)*.32,-2.45,cols===1?2.95:1.45,.29,fn,i===0&&!target?'#b8560b':'#056456')
        })
        if(detail)label(controls,detail.replaceAll('\n','|'),-2.46,-.52,-2.45,1.8,1.32)
      }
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
    if(g.lab.visible)label(labels,'מעבדת זיהוי',6,1.94,1.03,1.25,.27)
    if(g.tag.visible)label(labels,'787',4.4,1.33,.58,.34,.17)
    if(text)label(labels,text.replaceAll('\n','|'),-1.66,1.69,-.48,1.62,1.65)
    if(installed){
      label(labels,fanOn?'מאוורר פועל':'מאוורר כבוי',-.39,.78,.11,.7,.22)
      label(labels,opts.filter==='fibre'?'סיבים':fieldOn?'שדה פעיל':'שדה כבוי',.39,.78,.11,.7,.22)
    }
    if(reading)g.meters.forEach((m,i)=>label(labels,String(i?reading.east:reading.west),m.position.x,1.55,.76,.33,.2))
  }
  const logo=new Image(),sceneLogos=[]
  logo.onload=()=>{
    if(abort.signal.aborted)return
    for(const [x,y,z,size] of [[-6,2.63,2.12,.78],[.98,2.1,-.45,.55]]){
      const img=document.createElement('a-image');img.setAttribute('src',logo.src)
      img.setAttribute('position',{x,y,z});img.setAttribute('width',size);img.setAttribute('height',size);root.append(img)
      sceneLogos.push(img);if(intro)img.setAttribute('visible',false)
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
    g.lab.visible=false
    g.samples[2].position.set(4.26,1.65,.87)
    g.flower.scale.setScalar(.68)
    g.bee.position.set(-5.52,2,2.4);g.vane.rotation.y=0;g.display([],0,false)
    board('עמדת החקלאי|נתוני הדמיה');jump('hive')
    const greet=()=>show(greetText,
      [['יוצאים למשימה',()=>{opts.scenario=0;hive()}],['משימה מתקדמת · '+config.scenarios[1].label,()=>{opts.scenario=1;hive()}]])
    menuOpen=false
    if(intro)endIntro(false)
    if(introSeen)return greet()
    introSeen=true;opening(greet)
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
        g.lab.visible=true;board();jump('lab')
        show('המעבדה מוכנה. הניחו את הסיב במגש המואר.',[['הנחת הדגימה',()=>{
          g.samples[2].position.set(6,1.11,1.44);g.samples[2].visible=true
          show('זיהוי מדומה: הסיב עשוי פלסטיק. חיישן השטח סופר חלקיקים מכל הסוגים. הוא לא מזהה חומר.',[['אל יריעת החממה',sheet]])
        }]],'',[6,1.39,1.42])
      })
  }
  function sheet(){
    g.lab.visible=false;g.samples[2].visible=false;board()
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
    g.riverFrame(dt,{wind:opts.wind,density:riverDensity(),speed:opts.fan/100,
      opacity:spinning&&!study?(animation?.18:1):0,size:pointScale()})
    soundFrame(spinning)
    if(study){g.inspectFrame((now-study.since)/1000);return}
    sc.camera.getWorldPosition(eye)
    sc.camera.getWorldDirection(heading)
    heading.y=0;heading.normalize()


    // Fast wing beats, faster while flying, plus a gentle hover bob.
    const beat=intro||flight!==null?.13:.105
    g.wings.forEach((o,i)=>o.rotation.z=(i?1:-1)*(.28+.52*Math.sin(now*beat)))
    talk+=((voice.level?.()||0)-talk)*Math.min(1,dt*18)
    g.mouth.scale.set(.15-.03*talk,.035+.17*talk,.05)
    const smiling=now<smileUntil;smile.visible=smiling;g.mouth.visible=!smiling||talk>.15
    beeSpot.object3D.position.copy(g.bee.position)
    if(bloom){const u=Math.min(1,(now-bloom.at)/1300)
      // אם הסיפור שינה את גודל הפרח בינתיים, עוצרים את האנימציה ומשאירים את הגודל החדש
      if(Math.abs(g.flower.scale.x-bloom.set)>1e-4)bloom=null
      else{bloom.set=bloom.base*(1+.42*Math.sin(Math.PI*u));g.flower.scale.setScalar(u<1?bloom.set:bloom.base);if(u===1)bloom=null}}
    if(intro){
      introFrame(now)
    }else if(flight!==null){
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
    if(!intro)g.bee.lookAt(eye)
    if(now-flipAt<900)g.bee.rotateY(Math.PI*2*Math.min(1,(now-flipAt)/900))
    g.bee.rotateZ(.065*Math.sin(t*2))
    g.bee.rotateX(.05*Math.sin(t*1.3))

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
  try{sound=soundscape()}catch(e){console.warn('bee787 sound',e);sound=null}
  reset()
  // The greeting first (while the opening plays), then the rest of the story in order.
  try{want(spoken(greetText),true);recordStory()}catch(e){console.warn('bee787 narration',e)}
  return ()=>{
    abort.abort();tts.stopped=true;tts.queue.length=0;delete rig.rkHome;root.removeAttribute('bee-clock');delete root.beeFrame
    endIntro(false)
    try{sound?.stop()}catch{};sound=null
    voice.stopMusic?.();voice.shutUp()
    ui.remove();g.dispose()
  }
}
