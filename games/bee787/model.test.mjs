import test from 'node:test'
import assert from 'node:assert/strict'
import {run,pair,config,conclusion} from './model.mjs'

test('controlled pairs preserve sources and repeat under every setting',()=>{
  for(const fan of config.fans)for(const scenario of [0,1])for(const wind of [-1,1])for(const filter of ['plates','fibre']){
    const options={fan,scenario,wind,filter}
    const [a,b]=pair(options)
    assert.deepEqual(pair(options),[a,b])
    const start=r=>r.particles.map(p=>[p.id,p.source,p.start,p.kind,p.path[0]])
    assert.deepEqual(start(a),start(b))
    assert.equal(b.particles.filter(p=>p.emitted).length,b.out)
    assert.equal(b.particles.filter(p=>p.end==='caught'&&p.kind==='plastic').length,b.caught)
    assert.equal(b.particles.filter(p=>p.end==='tagged').length,b.flower)
    for(const p of b.particles){
      assert.deepEqual(p.path.at(-1),p.position)
      if(p.end==='tagged')assert.deepEqual(p.position,config.flower)
      if(p.end==='caught'){
        assert.equal(p.source,'vent')
        if(filter==='plates')assert.equal(Math.abs(p.position[0]),config.plateX)
        else assert.equal(p.position[2],-.25)
      }
    }
  }
})
test('airflow and field controls are independent',()=>{
  const off=run({filter:'plates',field:false})
  const on=run({filter:'plates'})
  assert.equal(off.caught,0)
  assert.ok(!off.particles.some(p=>p.charged))
  assert.equal(on.air,off.air)
  assert.ok(on.caught>0&&on.out>0)
  assert.ok(run({fan:65,filter:'plates'}).caught>run({fan:135,filter:'plates'}).caught)
  assert.ok(run({filter:'fibre'}).air<on.air)
  assert.equal(run({fan:0}).out,0)
})
test('wind and external contribution change the inference',()=>{
  const first=pair({filter:'plates'}),second=pair({filter:'plates',scenario:1})
  assert.match(conclusion(first),/פחות/)
  assert.match(conclusion(second),/קטנה/)
  assert.equal(second[0].external,second[1].external)
  assert.ok(second[1].particles.some(p=>p.source==='outside'&&p.kind==='plastic'&&p.end==='tagged'))
  const reverse=pair({filter:'plates',wind:-1})
  assert.equal(reverse[0].flower,0)
  assert.match(conclusion(reverse),/אין שינוי/)
})
