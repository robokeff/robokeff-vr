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
    def choose(sequence):
        page.evaluate("""async text=>{
          for(const label of text.split('|')){
            const find=()=>[...document.querySelectorAll('.bee-ui footer button')].find(
              b=>label==='אבק'?b.innerText===label:b.innerText.includes(label))
            const until=performance.now()+20000
            while(!find()&&performance.now()<until)await new Promise(resolve=>setTimeout(resolve,100))
            if(!find())throw Error(label+' missing: '+document.querySelector('footer').innerText)
            find().click()
          }
        }""", sequence)

    choose('גם מקור|לשאלה|הסיב מחממה|הדבורה נגעה|ממשיכים|תצפית|אל הפרח|הצמדת|ראיית|אבקה|אבק|סיב כחול|לקיחת')
    choose('בבדיקה|ממשיכים|הנחת|אל יריעת|לשאלה|צריך לבדוק|ממשיכים|המזרחי|ממזרח|ממשיכים|ממערב|ממשיכים')
    choose('למחקר|לשאלה|8|ממשיכים|הריכוז|ממשיכים|אחיזה|הכנסה|הפעלת מאוורר|שיגור|עצירת|מתעקל|ממשיכים')
    choose('הפעלת השדה|למשימת|לשאלה|פחות חלקיקים|ממשיכים|ניסוי בסיס|כמעט בלי|הרצה עם|בדיקה ליד|נחזור|ממשיכים')
    choose('בחירת סיב|חלקם|ממשיכים|הצג את')
    page.wait_for_function("document.querySelector('footer').innerText.includes('עקף את המסנן')")
    choose('למסקנה|ירידה קטנה בפרח · האוורור מספיק|ממשיכים')
    score, = page.evaluate('scores')
    assert score['correct']==11 and score['total']==12 and score['answers']['כוורת']['complete']
    assert not score['answers']['כוורת']['correct']
    choose('חקר חופשי|מאוורר|מחסנית|רוח|חשיפת|ניסוי בסיס|כמעט|הרצה עם|שינוי התנאים')
    page.locator('.bee-ui nav button').last.click()
    page.wait_for_selector('#campusSet a-box.clickable',state='attached')
    page.evaluate("document.querySelector('#campusSet a-box.clickable').emit('click')")
    page.evaluate("""[...document.querySelectorAll('#campusSet .clickable')]
      .find(n=>n.getAttribute('he-text')?.value.includes('האזור פנוי'))?.emit('click')""")
    page.wait_for_selector('.bee-ui footer button')
    assert 'הכוורת' in page.locator('.bee-ui footer').inner_text()
    assert not errors, errors
    print('PASS: both inputs, seven missions, retry, external route, score, exploration and lobby reentry')

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        test_game(browser.new_page(viewport={'width':840,'height':560},service_workers='block',has_touch=True))
finally:
    server.shutdown()
