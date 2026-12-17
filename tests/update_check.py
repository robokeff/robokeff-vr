"""From repo root with Python Playwright and Chromium installed: python tests/update_check.py"""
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
    page.add_init_script("localStorage.rk_demo_uid='u1'")
    page.goto(base)
    page.wait_for_selector('[data-tab=perm]')
    page.evaluate("""()=>{
      const db=JSON.parse(localStorage.rk_vr_demo_v8)
      const school_id=db.devices.find(d=>d.pairing_code==='DEMO42').school_id
      db.content=Array.from({length:38},(_,i)=>({id:'item'+i,title:'עולם '+i,type:'webxr',url:'builtin:solar',category:'מדע'}))
      db.sp=[]
      db.allowed=db.content.map(c=>({school_id,content_id:c.id}))
      localStorage.rk_vr_demo_v8=JSON.stringify(db)
    }""")
    device=base+'?mode=device&pair=DEMO42'
    page.goto(device)
    page.wait_for_function("document.querySelector('.hh-stats')?.textContent.includes('38 עולמות')")
    for name in ['בדיקה','בית ספר בדיקה']:
        page.evaluate("""name=>{
          const db=JSON.parse(localStorage.rk_vr_demo_v8)
          const id=db.allowed[0].school_id
          db.schools.find(s=>s.id===id).name=name
          localStorage.rk_vr_demo_v8=JSON.stringify(db)
        }""",name)
        page.goto(device)
        page.wait_for_function("document.querySelector('.hh-stats')?.textContent.includes('39 עולמות')")
        assert 'בעקבות הדבורה' in page.locator('.tile').first.inner_text()
    page.goto(base)
    page.locator('[data-tab=content]').evaluate('e=>e.click()')
    page.wait_for_selector('.cgrid .card')
    assert page.locator('.cgrid .card').count()==39
    assert 'בעקבות הדבורה' in page.locator('.cgrid .card').first.inner_text()
    page.locator('[data-tab=perm]').evaluate('e=>e.click()')
    school=page.evaluate("JSON.parse(localStorage.rk_vr_demo_v8).allowed[0].school_id")
    page.select_option('#beeSchool',school)
    page.locator('#beeAssign').evaluate('e=>e.click()')
    page.wait_for_function("""id=>{
      const db=JSON.parse(localStorage.rk_vr_demo_v8)
      const bee=db.content.find(c=>c.url==='builtin:bee787')
      return bee && bee.school_id===id && db.allowed.some(a=>a.school_id===id&&a.content_id===bee.id)
    }""",arg=school)
    page.goto(base+'?mode=device&pair=DEMO42')
    import json
    v=json.loads((root/'version.json').read_text())['v']
    page.wait_for_function("v=>document.querySelector('#pver')?.textContent.includes(v)",arg='#'+v[-6:])
    print(page.inner_text('#pver'))
    page.locator(".vw-go").click()
    assert '39 עולמות' in page.inner_text('.hh-stats')
    assert 'המובילים 787' in page.locator('.tile').first.inner_text()
    page.locator('[data-hekeys]').click()
    for k in ['ד','ב','ו','ר','ה','חפש']:
        page.get_by_role('button',name=k,exact=True).click()
    page.wait_for_selector('.tile')
    assert 'בעקבות הדבורה' in page.inner_text('.hgrid')
    page.route('**/version.json*',lambda r:r.abort())
    page.locator('#pupd').evaluate('e=>e.click()')
    page.wait_for_function("document.querySelector('#pupd').textContent.includes('לא ניתן')")
    assert not errors, errors
    print('PASS')
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1600,'height':960},service_workers='block')
        page.set_default_timeout(4500)
        test_game(page)
finally:
    server.shutdown()
