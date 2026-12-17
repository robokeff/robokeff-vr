// Illustrative classroom parameters only. Coordinates in orchard metres, flow in relative units.
export const config = {
  seed:787, seconds:6, inside:60, outside:48, ambient:8, target:80,
  fans:[0,65,100,135], resistance:{none:0,plates:.1,fibre:.32},
  charge:.91, attraction:1.6, fibreEfficiency:.86, travel:4, weakChange:.15,
  scenarios:[
    {label:'מהחממה לפרח', outside:0, land:.65},
    {label:'גם מקור חיצוני', outside:48, land:.07}
  ],
  outdoorLand:.84, kinds:['plastic','dust','plastic','pollen'],
  flower:[4,1.55,.55], other:[-4,1.55,.55], plateX:.54, ventZ:.12
}
export function run({wind=1,scenario=0,fan=100,filter='none',field=true,seed=config.seed}={}){
  const c=config, preset=c.scenarios[scenario], particles=[]
  const air=Math.round(fan*(1-c.resistance[filter]))
  let state=seed
  const rand=()=>((state=(1664525*state+1013904223)>>>0)/4294967296)
  const meters={east:0,west:0}
  for(let id=0;id<c.inside+preset.outside+c.ambient;id++){
    // Draw in the same order even when a particle is caught.
    const [x,y,a,b,h,t,j,k]=Array.from({length:8},rand)
    const source=id<c.inside?'vent':id<c.inside+preset.outside?'outside':'ambient'
    const kind=c.kinds[id%c.kinds.length], inside=source==='vent'
    const charged=inside&&air>0&&filter==='plates'&&field&&a<c.charge
    const caught=inside&&air>0&&(filter==='fibre'?b<c.fibreEfficiency:
      charged&&b<1-Math.exp(-c.attraction*100/air))
    const dx=(x-.5)*.8, dy=1.33+y*.65
    const path=inside?[[dx,dy,-.95],[dx,dy,-.64]]:[[source==='ambient'?-2:2,dy,.8]]
    let end='dispersed', sensor=null
    if(inside&&!air)end='still'
    else if(caught){
      if(filter==='plates') {
        const plate=Math.sign(dx||1)*c.plateX
        for(let i=1;i<=5;i++)path.push([dx+(plate-dx)*(i/5)**2,dy,-.64+i*.13])
      } else path.push([dx,dy,-.25])
      end='caught'
    }else{
      if(inside)path.push([charged?dx*1.2:dx,dy,c.ventZ])
      const side=source==='ambient'?-1:wind
      sensor=side===1?'east':'west'
      meters[sensor]++
      path.push([side*2.6,dy,.5+j*.2])
      const lands=h<(inside?preset.land:c.outdoorLand)&&source!=='ambient'
      if(lands){
        end=side===1?'tagged':'other'
        path.push([...(side===1?c.flower:c.other)])
      }else path.push([side*(c.travel+1+j),2.2+k,1.2+t])
    }
    particles.push({id,kind,source,charged,end,path,sensor,start:t*.54,
      position:path.at(-1),emitted:inside&&air>0&&!caught})
  }
  const count=fn=>particles.filter(fn).length
  return {particles,meters,air,wind,fan,scenario,filter,field,seed,
    caught:count(p=>p.kind==='plastic'&&p.end==='caught'),out:count(p=>p.emitted),
    flower:count(p=>p.end==='tagged'),plastic:count(p=>p.end==='tagged'&&p.kind==='plastic'),
    external:count(p=>p.end==='tagged'&&p.source!=='vent')}
}
export function pair(opts){
  return [run({...opts,filter:'none',field:false}),run(opts)]
}
export function conclusion([before,after]){
  const delta=before.flower-after.flower
  const effect=!delta?'אין שינוי בפרח':delta<=before.flower*config.weakChange?'ירידה קטנה בפרח':'פחות חלקיקים בפרח'
  return effect+' · '+(after.air>=config.target?'האוורור מספיק':'האוורור נמוך מהיעד')
}
