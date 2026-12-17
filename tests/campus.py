"""From repo root with Python Playwright and Chromium installed: python tests/campus.py"""
import os
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'

def test_game(page):
    errors = []
    def route(r):
        url = r.request.url
        if 'aframe-v1.6.0.min.js' in url:
            if os.getenv('AFRAME_JS'):
                return r.fulfill(path=os.environ['AFRAME_JS'], content_type='application/javascript')
            return r.continue_()
        if url == base+'config.js':
            return r.fulfill(body='window.RK_CONFIG={}', content_type='application/javascript')
        if not url.startswith(base):
            return r.abort()
        r.continue_()

    page.route('**/*', route)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base+'?mode=device')
    page.wait_for_function("localStorage.getItem('rk_vr_demo_v8')")
    page.evaluate("""()=>{
      const db=JSON.parse(localStorage.rk_vr_demo_v8)
      const school_id=db.devices.find(d=>d.pairing_code==='DEMO42').school_id
      const keys=['art-studio','geometry','solar','digestion','heart','robot-parts','robot-lab','bee787','ride-safe']
      db.content=keys.map(id=>({id,type:'webxr',url:'builtin:'+id}))
      db.content.push(
        {id:'custom',type:'world',world:{title:'מטע',items:[{name:'עץ',model:'tree'}]}},
        {id:'code',type:'world',world:{layout:'code',levels:[{map:['S.G'],dir:'E',blocks:['fwd']}]}},
        {id:'photo',type:'image360',url:'assets/env/forest.png'},
        {id:'external',type:'link',url:'https://example.org/'},
        {id:'broken',type:'world',world:{}},
        {id:'movie',type:'video360',url:'assets/vrkeff-promo.mp4'})
      db.allowed=db.content.map((c,i)=>{
        c.category='מדע';c.title=String(i+1).padStart(2,'0')+' '+c.id
        return {school_id,content_id:c.id}
      })
      db.sp=[]
      localStorage.rk_vr_demo_v8=JSON.stringify(db)
    }""")
    page.goto(base+'?mode=device&pair=DEMO42&open=__campus')
    page.wait_for_function("document.querySelector('#campusSet a-box.clickable')")
    page.evaluate("""()=>{
      const scene=window.scene=document.querySelector('a-scene')
      const refs=[scene,scene.camera,scene.renderer,...scene.querySelectorAll('[laser-controls]')]
      scene.addState('vr-mode')
      let transitions=0
      scene.exitVR=scene.enterVR=window.open=()=>{transitions++}
      window.check=()=>{
        const live=[document.querySelector('a-scene'),scene.camera,scene.renderer,...scene.querySelectorAll('[laser-controls]')]
        return refs.length===5&&refs.every((r,i)=>r===live[i])&&!transitions&&scene.is('vr-mode')&&scene.isConnected
      }
      window.clickLabel=t=>[...scene.querySelectorAll('.clickable')].find(n=>n.getAttribute('he-text')?.value.includes(t))?.emit('click')
      window.cards=()=>scene.querySelectorAll('#campusSet a-box.clickable')
      clickLabel('חיפוש בעברית')
    }""")
    page.wait_for_function("document.querySelectorAll('#campusSet .clickable').length>30")
    page.evaluate("""()=>{
      for(const k of ['ד','ב','ו','ר','י','ם','חפש']){
        [...scene.querySelectorAll('.clickable')].find(n=>n.getAttribute('he-text')?.value==='*'+k).emit('click')
      }
    }""")
    page.wait_for_function("cards().length===1")
    page.evaluate("""()=>{
      clickLabel('כל העולמות')
    }""")
    page.wait_for_function("cards().length===12")
    for i in [7,*range(7),*range(8,12)]:
        page.evaluate("""i=>{
          const box=cards()[i===7?0:i<7?i+1:i]
          ;(i%2?box.nextElementSibling:box).emit('click')
          clickLabel('האזור פנוי')
        }""",i)
        page.wait_for_function("""i=>document.querySelector('#ptitle').textContent.startsWith(String(i+1).padStart(2,'0'))
            &&(i===7?document.querySelector('.bee-ui'):scene.querySelector('[data-btn=exit]'))""",arg=i)
        if i==11:
            page.wait_for_function("scene.querySelector('#campusSet a-sky')?.getObject3D('mesh')?.material.map?.image?.naturalWidth>0")
        assert page.evaluate('check()')
        print('entered',page.locator('#ptitle').inner_text(),flush=True)
        page.evaluate("""i=>{if(i===7)clickLabel('חזור ללובי');else scene.querySelector('[data-btn=exit]').emit('click')}""",i)
        page.wait_for_function("cards().length===12")
        assert page.evaluate('check()')
    page.evaluate("clickLabel('הבא')")
    for i in (0,1):
        page.evaluate("i=>cards()[i].emit('click')",i)
        assert page.evaluate('cards().length===3&&check()')
    page.evaluate("cards()[2].emit('click')")
    page.wait_for_function("scene.querySelector('#campusSet a-sky')?.getObject3D('mesh')?.material.map?.isVideoTexture")
    page.evaluate("scene.querySelector('[data-btn=exit]').emit('click')")
    assert page.evaluate('cards().length===3&&check()')

    def command(kind, content_id, selector):
        page.evaluate("""([type,content_id])=>{
          const db=JSON.parse(localStorage.rk_vr_demo_v8)
          const device_id=db.devices.find(d=>d.device_token===sessionStorage.rk_dev_token).id
          db.commands.push({id:Date.now(),device_id,type,payload:{content_id}})
          localStorage.rk_vr_demo_v8=JSON.stringify(db)
        }""",[kind,content_id])
        page.wait_for_function(selector)
        assert page.evaluate('check()')

    command('open','solar',"scene.querySelector('#sInfo')")
    command('open','geometry',"scene.querySelector('#gInfo')")
    command('home',None,"cards().length===3")
    assert not errors, errors
    print('PASS: single scene, camera, renderer and both controllers; no browser or VR transitions')

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':540,'height':360},service_workers='block')
        page.set_default_timeout(18000)
        test_game(page)
finally:
    server.shutdown()
