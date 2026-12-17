"""From repo root with Python Playwright and Chromium installed: python tests/bee787.py"""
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
    page.goto(base+'?bee=787')
    page.evaluate("window.scores=[]; document.addEventListener('rk-quiz',e=>scores.push(e.detail))")
    page.locator('[data-play]').tap()
    page.wait_for_selector('.bee-ui footer button')
    def hit(label):
        page.locator('.bee-ui button').filter(has_text=label).first.evaluate('e=>e.click()')
    hit('מזעור')
    assert not page.locator('.bee-ui footer').is_visible()
    hit('הצגת חלון')
    hit('פינת מחקר')
    def snap(name):
        if os.getenv('STUDY_SHOTS'):page.screenshot(path='/tmp/'+name+'.jpg')
    snap('flow')
    assert '30 יוצאים' in page.inner_text('.bee-ui footer')
    hit('מצב ·')
    assert '30 יוצאים' not in page.inner_text('.bee-ui footer')
    hit('מצב ·')
    assert ' 0 יוצאים' in page.inner_text('.bee-ui footer')
    hit('מצב ·')
    hit('זכוכית מגדלת')
    page.wait_for_timeout(2000)
    snap('lens')
    assert page.evaluate("""()=>document.querySelector('a-scene').object3D.getObjectByName('bee-under-lens').position.length()<.1""")
    hit('מיקרוסקופ')
    for sample in ['פרח אבוקדו','עלה אבוקדו','פרח בר','שתיל חממה','פרי אבוקדו']:
        assert sample in page.inner_text('.bee-ui footer')
        hit('דגימה הבאה')
    hit('חזרה למשימה')
    assert 'הכוורת' in page.inner_text('.bee-ui footer')
    page.evaluate("""()=>{
      const sc=window.sc=document.querySelector('a-scene')
      sc.addState('vr-mode');sc.emit('enter-vr')
      window.pick=t=>[...sc.querySelectorAll('.clickable')].find(e=>e.getAttribute('he-text')?.value.includes(t)).emit('click')
    }""")
    page.wait_for_timeout(700)
    page.evaluate("pick('זכוכית מגדלת')")
    page.wait_for_timeout(900)
    snap('vrstudy')
    page.evaluate("pick('מיקרוסקופ')")
    page.wait_for_timeout(500)
    page.evaluate("pick('חזרה למשימה')")
    assert not errors,errors
    print('PASS: 3 filter modes, loupe, 5 samples and XR return')
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        test_game(browser.new_page(viewport={'width':840,'height':560},service_workers='block',has_touch=True))
finally:
    server.shutdown()
