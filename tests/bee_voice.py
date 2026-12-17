"""Run with AFRAME_JS set as in bee787.py. No live synthesis requests."""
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

def check(browser, online):
    page=browser.new_page(viewport={'width':840,'height':560},service_workers='block',has_touch=True)
    page.add_init_script("""window.clips=0;window.browserCalls=0;
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration>1)clips++
        return start.apply(this,args)
      }
      speechSynthesis.getVoices=()=>[{lang:'he-IL'}]
      speechSynthesis.speak=()=>browserCalls++
    """)
    requests=[]
    def route(r):
        url=r.request.url
        if url==base+'config.js':
            return r.fulfill(body=f"window.RK_CONFIG={{SUPABASE_URL:'{base}mock',SUPABASE_ANON_KEY:'test'}}",content_type='application/javascript')
        if url==base+'mock/functions/v1/vr-tts':
            requests.append(r.request.post_data_json)
            return r.fulfill(json={'url':base+'assets/music/lab.mp3'},status=200 if online else 503)
        if 'aframe-v1.6.0.min.js' in url:
            if os.getenv('AFRAME_JS'):
                return r.fulfill(path=os.environ['AFRAME_JS'],content_type='application/javascript')
            return r.continue_()
        if not url.startswith(base):return r.abort()
        r.continue_()
    page.route('**/*',route)
    page.goto(base+'?bee=787')
    with page.expect_response(base+'mock/functions/v1/vr-tts'):
        page.locator('[data-play]').tap()
    assert requests[0]['voice']=='Leda' and requests[0]['style']=='teen'
    assert 'שבע, שמונה, שבע' in requests[0]['text']
    if online:
        page.wait_for_function('clips>0')
        n=page.evaluate('clips')
        page.get_by_text('שמע שוב', exact=True).first.click()
        page.wait_for_function('clips>'+str(n))
        assert len(requests)==1
    else:
        page.wait_for_timeout(500)
        assert page.locator('.bee-ui').is_visible()
    assert page.evaluate('browserCalls')==0
    page.close()

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
        check(browser,True)
        check(browser,False)
        print('PASS: cloud voice, replay, captions on failure, no browser voice')
finally:
    server.shutdown()
