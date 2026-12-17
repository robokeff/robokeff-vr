import {config} from './model.mjs'

export function orchard(root){
  const T=window.THREE, V=T.Vector3, world=new T.Group()
  root.object3D.add(world)
  const group=(parent,x=0,y=0,z=0)=>{
    const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
  }
  const shapes={
    box:new T.BoxGeometry(),ball:new T.SphereGeometry(.5,16,12),
    leaf:new T.IcosahedronGeometry(.5,1),disc:new T.CylinderGeometry(.5,.5,1,24),
    hex:new T.CylinderGeometry(.5,.5,1,6),ring:new T.TorusGeometry(.48,.021,8,40),
    smooth:new T.SphereGeometry(.5,32,24),cone:new T.ConeGeometry(.5,1,12)
  }
  const mats=new Map()
  function put(parent,shape,color,x,y,z,w,h=w,d=w,tilt=0){
    if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.72,flatShading:false}))
    const o=new T.Mesh(shapes[shape],mats.get(color))
    parent.add(o);o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=tilt;return o
  }
  const navy=0x0d2848,gold=0xffba1c,white=0xfff7dc,green=0x208464,brown=0x995635
  const land=group(world)
  const sky=new T.Mesh(new T.SphereGeometry(55,36,20),new T.ShaderMaterial({
    side:T.BackSide,vertexShader:'varying float h; void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying float h;void main(){gl_FragColor=vec4(mix(vec3(.99,.95,.76),vec3(.16,.64,.94),smoothstep(-.08,.62,h)),1.);}'
  }))
  world.add(sky)
  world.add(new T.HemisphereLight(0xfffaff,0xb8dbc1,1.15))
  const sun=new T.DirectionalLight(0xffedd1,1.45);sun.position.set(5,9,4);world.add(sun)
  put(land,'disc',0x94c858,0,-.13,0,80,.24,80)
  put(land,'box',0xf4cf89,0,.002,2,22,.012,2.2)
  put(land,'box',0xf4cf89,0,.003,5,3,.014,8)
  for(let i=0;i<36;i++){
    const a=i*2.4,x=Math.cos(a),z=Math.sin(a)
    put(land,'ball',[0x669f70,0x77b786,0x498d78][i%3],x*24,-1,z*24,14,5+i%7,13)
    put(land,'ball',0xfffdf2,x*23,8+i%6,z*23,6,1.4,3)
    put(land,'ball',0xfffdf2,x*23+1,8.5+i%6,z*23,3,2,2.5)
  }
  for(let i=0;i<320;i++){
    const x=Math.sin(13*i)*11,z=Math.cos(i*4.77)*10
    if(Math.abs(x)<2.6||Math.abs(z-2)<1.2)continue
    put(land,'leaf',0x41853b,x,.15,z,.041,.37,.04)
    for(const side of [-1,1])put(land,'leaf',0x529843,x+.069*side,.15,z,.095,.24,.064,-side*.82)
    const bloom=put(land,'leaf',[white,gold,0xff7950][i%3],x,.34,z,.2,.13,.19)
    bloom.rotation.x=.6
    put(land,'leaf',0xffab22,x,.39,z+.041,.09,.07,.085)
  }
  for(let i=-9;i<=9;i++){
    put(land,'box',white,i,.46,-7,.12,.92,.13)
    put(land,'box',white,i,.5,-7,1,.13,.1)
  }
  function blossom(parent,x,y,z,size){
    const g=group(parent,x,y,z);g.scale.setScalar(size)
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3
      put(g,'ball',i%2?0xfdf3b0:0xd6e878,Math.sin(a)*.22,Math.cos(a)*.22,0,.23,.49,.14,-a)
      put(g,'ball',gold,Math.sin(a)*.12,Math.cos(a)*.12,.12,.075)
    }
    put(g,'ball',0x80b735,0,0,.11,.2)
    return g
  }
  const crowns=[]
  for(const side of [-1,1]){
    const tree=group(land,side*4.7,0,-.65)
    put(tree,'disc',brown,0,1.36,0,.45,2.72,.46)
    put(tree,'disc',brown,-side*.34,1.46,.54,.15,1.3,.15,side*.6).rotation.x=.99
    const crown=group(world,side*4.7,1.8,-.65)
    crowns.push(crown)
    const foliage=new T.Group()
    for(let i=0;i<24;i++){
      const a=i*2.4,r=1.38-(i%4)*.23,x=Math.sin(a)*r,z=Math.cos(a)*r
      put(foliage,'leaf',[0x29754f,0x489948,0x6cb745][i%3],x,.88+i%4*.42,z,1.75,1.46,1.7,a)
      for(let j=0;j<7;j++){
        const b=a+j*.9,reach=.7+.16*(j%3)
        put(foliage,'leaf',[0x39804c,0x83bd44,0x2f6b3f,0x5fa64a][j%4],x+reach*Math.sin(b),.74+i%4*.42+.25*Math.sin(i+j),z+reach*Math.cos(b),.17,.62,.08,b).rotation.y=a
      }
      blossom(foliage,x,.45+i%3*.34,z+.62,.36)
      if(i%4===1)blossom(foliage,x*.8,.9+i%3*.3,z+.7,.28)
      if(i%3===0){
        // Avocado fruit: a pear shape hanging from a thin stalk.
        const fx=x*.94,fz=z+.42
        put(foliage,'disc',0x6b5a32,fx,.66,fz,.016,.2,.016)
        put(foliage,'ball',0x3f6a2c,fx,.5,fz,.15,.2,.15)
        put(foliage,'ball',0x335a24,fx,.36,fz,.23,.27,.23)
      }
    }
    batch(foliage,crown)
  }
  // A real avocado flower: six pale tepals in two whorls, nine stamens with yellow anthers,
  // orange nectaries and a single pistil with a white stigma. Opens toward +z.
  const glints=[]
  function avocadoFlower(parent,x,y,z,size,sparkle=false,merge=false){
    const g=group(parent,x,y,z);g.scale.setScalar(size)
    // merge: build in a loose group and batch it into a few instanced meshes (fewer draw calls).
    const base=merge?new T.Group():g
    put(base,'disc',0x5f9238,0,-.28,-.07,.03,.46,.03,.05)
    const f=group(base);f.rotation.x=Math.PI/2;f.scale.setScalar(1.3)
    for(let i=0;i<6;i++){
      const holder=group(f);holder.rotation.y=i*Math.PI/3
      const outer=i%2===0
      put(holder,'ball',outer?0xe2eea0:0xf1f5c2,outer?.2:.17,outer?-.005:.01,0,outer?.36:.3,.03,outer?.16:.14,outer?.2:.32)
      put(holder,'box',0xc5d77a,outer?.2:.17,outer?.018:.032,0,outer?.28:.22,.004,.012,outer?.2:.32)
      put(holder,'ball',0x7aa944,.07,-.035,0,.16,.04,.07,-.2)
    }
    for(let i=0;i<9;i++){
      const holder=group(f);holder.rotation.y=i*Math.PI*2/9+.2
      const r=i%3===2?.045:.075
      put(holder,'disc',0xeef3c4,r,.075,0,.013,.16,.013,-.48)
      put(holder,'ball',0xf3c21a,r+.075*Math.sin(.48),.075+.08*Math.cos(.48),0,.042,.058,.042)
      if(sparkle){
        const glint=new T.Mesh(shapes.ball,glow);glint.scale.setScalar(.018)
        glint.position.set(r+.04,.18,0);holder.add(glint);glints.push(glint)
      }
    }
    for(let i=0;i<6;i++)put(f,'ball',0xff9b2f,.055*Math.cos(i+.5),.03,.055*Math.sin(i+.5),.035,.025,.035)
    put(f,'ball',0xb7d65c,0,.02,0,.13,.05,.13)
    put(f,'disc',0x9ccf4a,0,.09,0,.034,.15,.034)
    put(f,'ball',0xfcfbe4,0,.17,0,.05,.035,.05)
    if(merge){
      base.updateMatrixWorld(true)
      const sparks=[]
      base.traverse(o=>{if(glints.includes(o))sparks.push(o)})
      for(const o of sparks){o.matrixWorld.decompose(o.position,o.quaternion,o.scale);o.removeFromParent();g.add(o)}
      batch(base,g)
    }
    return g
  }
  const glow=new T.MeshBasicMaterial({color:0xfff1a0}),glowWhite=new T.MeshBasicMaterial({color:0xffffff})
  const flower=avocadoFlower(world,...config.flower,.68,true,true)
  avocadoFlower(land,...config.other,.68)
  const tag=group(world,4.41,1.33,.54)
  put(tag,'box',gold,0,0,0,.37,.2,.06,-.14)
  put(tag,'disc',white,0,.2,0,.02,.35,.02)
  // Glass house, gable, roof rails and rows of seedlings.
  const glass=new T.MeshStandardMaterial({color:0x92e3da,transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide})
  const pane=(x,y,z,w,h,d)=>{const m=put(world,'box',white,x,y,z,w,h,d);m.material=glass;return m}
  pane(0,1.52,-2.8,5,3,4.2)
  for(let i=-5;i<=5;i++)put(land,'box',white,i*.5,1.53,-.72,.045,3.05,.06)
  for(let z=-.7;z>=-5;z-=1.05){
    for(const side of [-1,1]){
      put(land,'box',green,side*2.5,1.5,z,.11,3,.11)
      put(land,'box',white,side*1.26,3.57,z,2.83,.11,.13,-side*.42)
      for(let i=1;i<=3;i++)put(land,'leaf',0x60b945,side*i*.68,.57,z-.22,.5,1,.5)
    }
  }
  for(const side of [-1,1])pane(side*1.26,3.57,-2.8,2.8,.04,4.25).rotation.z=-side*.42
  for(const y of [.15,3])put(land,'box',green,0,y,-.7,5.28,.18,.15)
  put(land,'box',navy,0,1.65,-.68,1.62,1.56,.14)
  const rotor=group(world,0,1.65,-.53)
  put(rotor,'ring',white,0,0,0,1.42)
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3
    put(rotor,'ball',0x79cfcb,.34*Math.cos(a),.34*Math.sin(a),0,.6,.21,.08,a+.25)
  }
  put(rotor,'disc',gold,0,0,.08,.26,.1,.26).rotation.x=Math.PI/2
  // Turquoise streaks represent ventilation, never counted as particles.
  const airPaths=group(world)
  const currents=Array.from({length:9},(_,i)=>put(airPaths,'ball',0x53eadd,0,1.32+i*.083,0,.022,.022,.22))
  function ventAir(t,active,wind,speed){
    airPaths.visible=active
    if(!active)return
    currents.forEach((o,i)=>{
      const u=(t*speed*.006+i*.37)%1
      o.position.z=-.4+u*1.32
      o.position.x=.23*Math.sin(i*3.7)+wind*u*u*.93
      o.rotation.y=Math.atan2(wind*u*1.86,1.32)
      o.scale.z=.24*Math.sin(u*Math.PI)
    })
  }
  const cartridge=group(world)
  const plates=group(cartridge),fibres=group(cartridge),charge=group(cartridge)
  for(const side of [-1,1]){
    put(plates,'box',0x68bbd7,side*config.plateX,1.65,-.24,.045,1.03,.78)
    put(cartridge,'box',navy,0,1.65+side*.54,-.24,1.24,.06,.83)
  }
  for(let i=-5;i<=5;i++){
    put(cartridge,'box',white,i*.1,1.65,-.61,.012,1,.014)
    put(charge,'box',gold,i*.1,1.65,-.57,.014,1,.015)
    put(fibres,'box',0xffd997,i*.1,1.65,-.25,.038,1,.04,.12*Math.sin(i))
    put(fibres,'box',white,0,1.65+i*.09,-.26,1,.016,.025)
  }
  const vane=group(world,1.9,2.45,.2)
  put(land,'disc',navy,1.9,1.2,.2,.06,2.4,.06)
  put(vane,'box',gold,0,0,0,1,.09,.09)
  for(const sign of [-1,1])put(vane,'box',0xff6137,.38,sign*.1,0,.38,.09,.12,-sign*.62)
  const meters=[-1,1].map(side=>{
    const g=group(world,2.6*side,0,.6)
    put(g,'disc',navy,0,.76,0,.065,1.52,.065)
    put(g,'box',white,0,1.55,0,.43,.42,.26)
    put(g,'box',green,0,1.55,.14,.35,.26,.04)
    for(const x of [-.14,.14])put(g,'disc',navy,x,.1,0,.18,.09,.18).rotation.x=1.57
    return g
  })
  const flag=group(world)
  put(flag,'disc',navy,0,.85,0,.045,1.7,.045)
  put(flag,'box',0xff5635,.24,1.6,0,.45,.29,.04)
  // Hive, entrance arch and benchtop spectrometer.
  for(let i=0;i<5;i++)put(land,'hex',i%2?gold:0xe98b20,-6,.22+i*.32,2,1.28,.31,1.28)
  put(land,'box',navy,-6,1.11,2.59,.49,.15,.08)
  put(land,'box',green,-6,1.7,2,1.6,.16,1.45)
  for(const x of [-7.55,-4.45])put(land,'box',green,x,1.64,2,.17,3.28,.17)
  put(land,'box',navy,-6,3.2,2,3.5,.26,.3)
  // The identification bench (spectrometer + microscope) is its own group, hidden until the
  // story reaches the identification step, so it never stands in the orchard without a reason.
  const lab=group(world);lab.name='lab-bench';lab.visible=false
  put(lab,'box',navy,5.96,.93,1,2,.13,1.1)
  for(const x of [5.17,6.75])put(lab,'box',white,x,.45,1,.12,.9,.92)
  put(lab,'box',white,6,1.4,1,1.08,.8,.63)
  put(lab,'box',navy,6,1.36,1.34,.84,.36,.04)
  put(lab,'disc',0x30edcd,6,1.04,1.44,.58,.048,.46)
  // Batch the static scenery by geometry to limit headset draw calls.
  function batch(source,destination){
    const batches=new Map()
    source.updateMatrixWorld(true)
    source.traverse(o=>{
      if(!o.isMesh)return
      if(!batches.has(o.geometry))batches.set(o.geometry,[])
      batches.get(o.geometry).push(o)
    })
    for(const [geo,list] of batches){
      const mesh=new T.InstancedMesh(geo,mats.get(white),list.length)
      list.forEach((o,i)=>{mesh.setMatrixAt(i,o.matrixWorld);mesh.setColorAt(i,o.material.color)})
      destination.add(mesh)
    }
  }
  batch(land,world)
  world.remove(land)
  // The guide bee: round and fuzzy, striped abdomen, glossy eyes, curled antennae and
  // translucent wings. It faces +z; game.mjs turns it toward the child and flaps the wings.
  const bee=group(world,-5.55,2,2.48)
  bee.name='guide-bee'
  const velvet=c=>new T.Color(c)
  const fuzz=new T.MeshPhysicalMaterial({color:gold,roughness:.92,sheen:1,sheenRoughness:.45,sheenColor:velvet(0xfff3b8)})
  const stripes=(()=>{
    const c=document.createElement('canvas');c.width=4;c.height=256
    const x=c.getContext('2d'),grad=x.createLinearGradient(0,0,0,256)
    // Top of the canvas is the waist, bottom is the stinger; soft edges read as fur.
    for(const [s,col] of [[0,'#ffbe22'],[.2,'#ffba1c'],[.27,'#132a44'],[.38,'#0d2848'],[.45,'#ffba1c'],[.56,'#ffb51a'],
      [.63,'#132a44'],[.74,'#0d2848'],[.8,'#ffb51a'],[.86,'#ffb51a'],[.91,'#0d2848'],[1,'#0d2848']])grad.addColorStop(s,col)
    x.fillStyle=grad;x.fillRect(0,0,4,256)
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t
  })()
  const belly=new T.MeshPhysicalMaterial({map:stripes,roughness:.9,sheen:1,sheenRoughness:.5,sheenColor:velvet(0xfff0b0)})
  const rim=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.4);gl_FragColor=vec4(1.,.86,.5,f*.5);}'})
  const eyeMat=new T.MeshPhysicalMaterial({color:0x07142b,roughness:.12,clearcoat:1,clearcoatRoughness:.04})
  const wingMat=new T.MeshStandardMaterial({color:0xe8fbff,emissive:0x2b7486,emissiveIntensity:.3,roughness:.15,metalness:.1,
    transparent:true,opacity:.4,depthWrite:false,side:T.DoubleSide})
  const part=(mat,x,y,z,w,h,d,shell=false)=>{
    const m=new T.Mesh(shapes.smooth,mat);m.position.set(x,y,z);m.scale.set(w,h,d);bee.add(m)
    if(shell){const s=new T.Mesh(shapes.smooth,rim);s.scale.setScalar(1.08);m.add(s)}
    return m
  }
  part(fuzz,0,0,0,.56,.54,.56,true)
  part(fuzz,0,.07,.3,.62,.58,.54,true)
  const abdomen=part(belly,0,-.04,-.46,.52,.72,.5,true);abdomen.rotation.x=Math.PI/2
  put(bee,'cone',navy,0,-.05,-.86,.06,.13,.06).rotation.x=-Math.PI/2
  shapes.antenna=new T.TubeGeometry(new T.CatmullRomCurve3([new V(0,0,0),new V(.02,.12,.03),new V(.08,.24,.1),new V(.16,.29,.17)]),16,.016,6,false)
  for(const side of [-1,1]){
    const eye=put(bee,'smooth',0x07142b,side*.125,.12,.52,.15,.19,.09);eye.material=eyeMat
    put(bee,'ball',0xffffff,side*.1,.17,.555,.045,.05,.02).material=glowWhite
    put(bee,'ball',0xffffff,side*.145,.08,.56,.02,.022,.01).material=glowWhite
    put(bee,'ball',0xff9db0,side*.2,0,.5,.08,.045,.03)
    put(bee,'antenna',navy,side*.09,.33,.38,side,1,1)
    put(bee,'ball',gold,side*.25,.62,.55,.075)
    for(let k=0;k<3;k++){
      const z=[.1,-.02,-.14][k]
      put(bee,'disc',navy,side*.17,-.25,z,.035,.24,.035,side*(.5+k*.12))
      put(bee,'ball',navy,side*.235,-.36,z,.05)
    }
  }
  // A mouth that opens with the narration volume (see game.mjs tick).
  const mouth=put(bee,'ball',0x7a1430,0,-.06,.53,.15,.035,.05)
  mouth.name='bee-mouth'
  bee.scale.setScalar(.5)
  const wings=[-1,1].map(side=>{
    const wing=group(bee,.14*side,.25,-.05)
    const blade=group(wing);blade.rotation.y=side*.35
    for(const [x,z,w,d] of [[.3,0,.62,.27],[.22,-.17,.4,.19]]){
      put(blade,'ball',0xe8fbff,side*x,0,z,w,.02,d).material=wingMat
      put(blade,'ring',0x8cc9d8,side*x,0,z,w,d,1).rotation.x=Math.PI/2
    }
    return wing
  })
  const butterflies=[0xf27238,0x6e8cff,0xe74888].map(color=>{
    const body=group(world)
    put(body,'ball',navy,0,0,0,.035,.035,.18)
    const wings=[-1,1].map(side=>{
      const wing=group(body)
      put(wing,'ball',color,side*.105,0,.055,.24,.018,.19)
      put(wing,'ball',color,side*.078,0,-.064,.15,.018,.14)
      put(wing,'ball',white,side*.16,0,.075,.045,.024,.045)
      return wing
    })
    return {body,wings}
  })
  function breeze(t,wind){
    flower.rotation.z=.045*Math.sin(t*1.25)+.02*wind*Math.sin(t*.7)
    flower.rotation.x=.03*Math.sin(t*1.7)
    glints.forEach((o,i)=>o.scale.setScalar(.012+.014*Math.max(0,Math.sin(t*2.6+i*1.9))))
    crowns.forEach((c,i)=>{
      c.rotation.z=-wind*(.026+.032*Math.sin(t*1.45+i)+.012*Math.sin(t*3.1+i))
      c.rotation.x=.019*Math.sin(t*1.9+i)
    })
    butterflies.forEach(({body,wings},i)=>{
      const a=t*.76+i*2
      body.position.set([-7.45,5.3,1.5][i]+.7*Math.sin(a),1.28+.29*Math.sin(a*2.7),[1.7,1.1,3][i]+.58*Math.cos(a))
      body.rotation.y=a+Math.PI/2
      wings.forEach((w,j)=>w.rotation.z=(j?1:-1)*(.53+.67*Math.sin(26*t+i)))
    })
  }
  shapes.filament=new T.TubeGeometry(new T.CatmullRomCurve3([
    new V(-.06,-.13,0),new V(-.05,-.04,.01),new V(.048,.036,0),new V(.06,.13,.01)
  ]),18,.015,7,false)
  // A table microscope at the right end of the laboratory bench.
  const scope=group(lab,6.76,1,1.24)
  put(scope,'box',navy,0,.04,0,.44,.08,.38)
  put(scope,'disc',green,.12,.32,0,.065,.56,.065)
  put(scope,'box',navy,0,.24,0,.42,.035,.32)
  put(scope,'box',0x6cebd1,-.05,.27,0,.21,.013,.1)
  put(scope,'disc',white,-.02,.53,0,.15,.39,.15,-.39)
  put(scope,'disc',navy,.075,.76,0,.1,.17,.1,-.39)
  put(scope,'disc',gold,-.11,.36,0,.085,.09,.085)
  put(scope,'disc',navy,.12,.54,.05,.15,.1,.15).rotation.x=Math.PI/2

  const study=group(world)
  study.name='research-station'
  study.visible=false
  const lens=group(study)
  put(lens,'disc',0x092438,0,0,-.28,1.09,.03,1.09).rotation.x=Math.PI/2
  put(lens,'ring',gold,0,0,.04,1.13)
  const handle=put(lens,'disc',navy,.51,-.51,0,.088,.38,.088,.785)
  const specimens=[]
  const specimen=()=>{const o=group(lens);specimens.push(o);return o}
  const insect=specimen(),copy=bee.clone()
  copy.name='bee-under-lens';copy.position.set(0,0,0);copy.rotation.y=.78;copy.scale.setScalar(.55);insect.add(copy)
  const bloom=specimen()
  avocadoFlower(bloom,0,.06,0,.95,false,true)
  const avocado=specimen()
  put(avocado,'ball',0x88bd47,0,0,0,.51,.94,.07,-.23)
  put(avocado,'box',0xe6ef8c,0,0,.04,.014,.94,.01,-.23)
  for(let i=-3;i<=3;i++)for(const side of [-1,1]){
    put(avocado,'box',0xc9df83,i*.028+side*.083,i*.12+.04,.045,.009,.2,.008,-side*1.05)
  }
  const wild=specimen()
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5
    put(wild,'ball',white,.27*Math.sin(a),.27*Math.cos(a),0,.15,.4,.06,-a)
  }
  put(wild,'ball',gold,0,0,.045,.27,.27,.08)
  const crop=specimen()
  put(crop,'disc',green,0,0,0,.035,.86,.035)
  for(let i=0;i<3;i++)for(const s of [-1,1])
    put(crop,'leaf',i%2?0x58ac55:0xa0ce45,s*.15,i*.23-.19,0,.22,.4,.07,-s*.86)
  const fruit=specimen()
  put(fruit,'ball',0x689343,0,-.035,0,.66,.86,.11)
  put(fruit,'ball',0xe1ef91,0,-.035,.045,.59,.8,.07)
  put(fruit,'ball',brown,0,-.14,.1,.32,.34,.08)
  const flow=group(study)
  put(flow,'box',navy,0,0,-.26,2.05,.87,.05)
  const fan=rotor.clone();fan.scale.setScalar(.42);fan.position.set(-.34,0,-.16);flow.add(fan)
  const collectors=group(flow)
  for(const side of [-1,1])put(collectors,'box',gold,.15,side*.3,0,.62,.04,.12)
  const stream=Array.from({length:10},()=>put(flow,'ball',0x77ffea,0,0,0,.13,.015,.02))
  const flecks=Array.from({length:30},(_,i)=>put(study,'filament',0x2790ff,0,0,0,.23,.23,.23,i*2.4))
  let mode=0,source=[],filtered=false
  function examine(index,particles,filter){
    mode=index;filtered=filter;source=particles
    flow.visible=index===-1;lens.visible=!flow.visible
    collectors.visible=filter;handle.visible=index===0
    specimens.forEach((o,i)=>o.visible=i===index)
    flecks.forEach((o,i)=>o.visible=i<source.length)
  }
  function inspectFrame(t){
    if(mode===-1){
      fan.rotation.z=-t*6
      stream.forEach((o,i)=>o.position.set(-.93+1.86*((t*.47+i*.317)%1),.19*Math.sin(i*4),-.04))
    }else{
      const sway=.045*Math.sin(t*2)
      specimens[mode].rotation.z=sway
      if(mode===0)copy.position.y=.022*Math.sin(3*t)
    }
    source.forEach((p,i)=>{
      const dot=flecks[i]
      if(mode===-1){
        const u=(t*.27+p.start*1.85)%1
        const y=(p.path[0][1]-1.65)*.66
        const bend=Math.max(0,(u-.43)/.24)**2
        const trapped=filtered&&p.end==='caught'
        dot.position.set(-.96+1.92*(trapped?Math.min(.67,u):u),
          trapped?y+(Math.sign(y||1)*.28-y)*Math.min(1,bend):y,.085)
      }else{
        const a=i*2.4,r=.06+.165*((i*7)%13)/13
        const u=Math.min(1,Math.max(0,t*.76-p.start*2))
        dot.position.set(Math.sin(a)*r*(mode===0?1.24:1),Math.cos(a)*r*(mode===0?.62:1)+.48*(1-u),.29)
      }
    })
  }
  const samples=[0xffa813,0x906046,0x1679ff].map((color,i)=>{
    const g=group(world,3.74+i*.26,1.65,.87)
    if(i===2)put(g,'filament',color,0,0,0,1)
    else put(g,i===1?'leaf':'ball',color,0,0,0,.14,i===1?.1:.14,.14,.58)
    if(!i)for(let j=0;j<8;j++)put(g,'ball',color,.072*Math.cos(j*.785),.072*Math.sin(j*.785),0,.04)
    return g
  })
  const points=new T.InstancedMesh(shapes.ball,mats.get(white),config.inside+config.outside+config.ambient)
  world.add(points);points.frustumCulled=false;points.count=0
  const dummy=new T.Object3D(),next=new V(),ink=new T.Color()
  const trail=new T.InstancedMesh(shapes.disc,new T.MeshBasicMaterial({color:0x1662db}),10)
  const up=new V(0,1,0),start=new V(),delta=new V()
  world.add(trail);trail.count=0;trail.frustumCulled=false
  function drawTrail(p,u){
    for(let i=0;i<u;i++){
      start.fromArray(p.path[i]);delta.fromArray(p.path[i+1]).sub(start).multiplyScalar(Math.min(1,u-i))
      dummy.position.copy(start).addScaledVector(delta,.5)
      dummy.scale.set(.025,delta.length(),.025)
      dummy.quaternion.setFromUnitVectors(up,delta.normalize())
      dummy.updateMatrix()
      trail.setMatrixAt(trail.count++,dummy.matrix)
    }
    trail.instanceMatrix.needsUpdate=true
    dummy.quaternion.identity()
  }
  function display(particles,progress,reveal){
    let n=0;trail.count=0
    for(const p of particles){
      const t=(progress-p.start)/(1-p.start)
      if(t<0)continue
      const u=Math.min(1,t)*(p.path.length-1),i=Math.floor(u)
      if(particles.length===1)drawTrail(p,u)
      dummy.position.fromArray(p.path[i]).lerp(next.fromArray(p.path[i+1]||p.path[i]),u-i)
      dummy.scale.setScalar(particles.length<=2?.105:.048)
      if(p.kind==='plastic'&&reveal)dummy.scale.y*=2.2
      dummy.updateMatrix()
      points.setMatrixAt(n,dummy.matrix)
      points.setColorAt(n++,ink.set(reveal?({plastic:0x087aff,pollen:gold,dust:brown})[p.kind]:0xff6934))
    }
    points.count=n;points.instanceMatrix.needsUpdate=true
    if(n)points.instanceColor.needsUpdate=true
  }
  // A river of thousands of glowing points leaving the greenhouse vent with the wind.
  // An illustration only: the counted particles stay in display(). Animated on the GPU.
  const riverCount=3200, riverGeo=new T.BufferGeometry()
  {
    let r=787;const rnd=()=>((r=(1664525*r+1013904223)>>>0)/4294967296)
    const s1=new Float32Array(riverCount*4),s2=new Float32Array(riverCount*2)
    for(let i=0;i<riverCount;i++){s1.set([rnd(),rnd(),rnd(),rnd()],i*4);s2.set([rnd(),rnd()],i*2)}
    riverGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(riverCount*3),3))
    riverGeo.setAttribute('seed',new T.BufferAttribute(s1,4))
    riverGeo.setAttribute('seed2',new T.BufferAttribute(s2,2))
  }
  const riverMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{uTime:{value:0},uWind:{value:1},uDensity:{value:1},uSize:{value:30},uOpacity:{value:0}},
    vertexShader:`uniform float uTime,uWind,uDensity,uSize,uOpacity;
attribute vec4 seed;attribute vec2 seed2;varying float vA,vHue,vCaught;
vec3 bez(vec3 a,vec3 b,vec3 c,vec3 d,float u){float v=1.-u;return v*v*v*a+3.*v*v*u*b+3.*v*u*u*c+u*u*u*d;}
void main(){
  float caught=step(uDensity,seed.y);
  float u=fract(seed.x+uTime*(.075+.05*seed.w));
  float travel=mix(u,u*.13,caught);
  float dx=(seed.z-.5)*.8,dy=1.33+seed2.x*.65;
  vec3 p=bez(vec3(dx,dy,-.95),vec3(dx*1.1,dy,.45),vec3(uWind*2.4+dx,dy+.1,.6),
    vec3(uWind*(5.3+seed.w),dy+.7+seed2.y*.8,1.3+seed.z*.9),travel);
  float spread=.03+travel*.5;
  p+=vec3(sin(uTime*1.7+seed.x*61.),sin(uTime*2.3+seed.w*47.)*.6,cos(uTime*1.3+seed2.y*53.))*spread;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float d=-mv.z;
  float fade=smoothstep(0.,.06,u)*(1.-smoothstep(.72,1.,u))*mix(1.,1.-smoothstep(.5,1.,u),caught);
  vA=fade*uOpacity*smoothstep(.25,.8,d);vHue=seed2.y;vCaught=caught;
  gl_PointSize=min(48.,uSize*(.55+seed.w*.9)/max(d,.1))*step(.001,vA);
}`,
    fragmentShader:`varying float vA,vHue,vCaught;
void main(){
  float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;
  float glow=pow(1.-r,2.2),core=1.-smoothstep(0.,.35,r);
  vec3 col=mix(mix(vec3(.16,.45,1.),vec3(.3,.95,1.),vHue),vec3(1.,.72,.25),vCaught*.6);
  gl_FragColor=vec4(col+core*.7,(glow+core*.5)*vA);
}`})
  const river=new T.Points(riverGeo,riverMat);river.frustumCulled=false;river.renderOrder=5;river.visible=false
  world.add(river)
  // dt in seconds; density = share of particles that leave the vent (0..1).
  function riverFrame(dt,{wind,density,speed,opacity,size}){
    const u=riverMat.uniforms,k=Math.min(1,dt*2.2)
    u.uTime.value+=dt*speed
    u.uWind.value+=(wind-u.uWind.value)*Math.min(1,dt*.9)
    u.uDensity.value+=(density-u.uDensity.value)*k
    u.uOpacity.value+=(opacity-u.uOpacity.value)*k
    u.uSize.value=size
    river.visible=u.uOpacity.value>.01
  }
  function dispose(){
    world.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
    world.removeFromParent();trail.material.dispose()
    for(const resource of [...Object.values(shapes),...mats.values(),glass,sky.geometry,sky.material,fuzz,belly,stripes,rim,eyeMat,wingMat,glow,glowWhite,riverGeo,riverMat])resource.dispose()
  }
  return {world,lab,riverFrame,ventAir,study,examine,inspectFrame,breeze,bee,mouth,wings,rotor,tag,flower,flag,meters,cartridge,plates,fibres,charge,vane,samples,display,dispose}
}
