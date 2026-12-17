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
    hex:new T.CylinderGeometry(.5,.5,1,6),ring:new T.TorusGeometry(.48,.021,8,40)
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
      for(let j=0;j<5;j++){
        const b=a+j*1.26
        put(foliage,'leaf',j%2?0x39804c:0x83bd44,x+.78*Math.sin(b),.77+i%4*.42+.23*Math.sin(i+j),z+.78*Math.cos(b),.21,.58,.1,b).rotation.y=a
      }
      blossom(foliage,x,.45+i%3*.34,z+.62,.36)
      if(i%3===0)put(foliage,'ball',0x42602d,x,.44,z+.4,.24,.42,.24)
    }
    batch(foliage,crown)
  }
  const flower=blossom(world,...config.flower,.68)
  blossom(land,...config.other,.68)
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
  put(land,'box',navy,5.96,.93,1,2,.13,1.1)
  for(const x of [5.17,6.75])put(land,'box',white,x,.45,1,.12,.9,.92)
  put(land,'box',white,6,1.4,1,1.08,.8,.63)
  put(land,'box',navy,6,1.36,1.34,.84,.36,.04)
  put(land,'disc',0x30edcd,6,1.04,1.44,.58,.048,.46)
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
  const bee=group(world,-5.55,2,2.48)
  put(bee,'ball',gold,0,0,0,.65,.56,.65)
  put(bee,'ball',navy,0,.015,.18,.54,.37,.42)
  for(const side of [-1,1]){
    put(bee,'ball',0x84fff8,side*.132,.04,.384,.067,.115,.04)
    put(bee,'disc',navy,side*.17,.32,0,.028,.32,.03,-side*.4)
    put(bee,'ball',gold,side*.232,.47,0,.085)
    put(bee,'ball',white,side*.34,-.1,.1,.18)
  }
  // A mouth that opens with the narration volume (see game.mjs tick).
  const mouth=put(bee,'ball',0xff4f6d,0,-.1,.36,.15,.035,.05)
  mouth.name='bee-mouth'
  bee.name='guide-bee'
  bee.scale.setScalar(.58)
  put(bee,'ball',gold,0,-.04,-.38,.44,.44,.68)
  for(const z of [-.35,-.54]){
    const ring=put(bee,'disc',navy,0,-.04,z,z===-.35?.45:.4,.089,z===-.35?.45:.4)
    ring.rotation.x=Math.PI/2
  }
  const wings=[-1,1].map(side=>{
    const wing=group(bee,.18*side,.16,-.13)
    put(wing,'ball',0xbceffa,side*.35,0,0,.75,.3,.064)
    put(wing,'ball',0x83dfe9,side*.23,-.12,-.13,.5,.24,.05)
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
  const scope=group(world,6.76,1,1.24)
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
  copy.name='bee-under-lens';copy.position.set(0,0,0);copy.rotation.y=.78;copy.scale.setScalar(.61);insect.add(copy)
  const bloom=specimen()
  blossom(bloom,0,0,0,.94)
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
  function dispose(){
    world.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
    world.removeFromParent();trail.material.dispose()
    for(const resource of [...Object.values(shapes),...mats.values(),glass,sky.geometry,sky.material])resource.dispose()
  }
  return {world,ventAir,study,examine,inspectFrame,breeze,bee,mouth,wings,rotor,tag,flower,flag,meters,cartridge,plates,fibres,charge,vane,samples,display,dispose}
}
