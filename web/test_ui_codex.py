import os, threading, json, subprocess, tempfile
from pathlib import Path
from unittest.mock import patch
from playwright.sync_api import sync_playwright
import server
from test_server import AI
actual=subprocess.run
def fake(cmd, **kwargs):
    if cmd[0]=='codex':
        if cmd[1:3]==['login','status']: return subprocess.CompletedProcess(cmd,0,'Logged in using ChatGPT','')
        assert '--sandbox' in cmd and 'read-only' in cmd
        assert 'Coaching perspective: white' in kwargs['input']
        Path(cmd[cmd.index('--output-last-message')+1]).write_text(json.dumps(AI))
        return subprocess.CompletedProcess(cmd,0,'','')
    return actual(cmd,**kwargs)
with patch('server.shutil.which',return_value='/usr/bin/codex'), patch('server.subprocess.run',side_effect=fake):
    httpd=server.ThreadingHTTPServer(('127.0.0.1',0), server.Handler)
    httpd.depth=10
    threading.Thread(target=httpd.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--no-sandbox'])
            p=browser.new_page(viewport={'width':1280,'height':900})
            errors=[]
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.goto(f'http://127.0.0.1:{httpd.server_port}')
            p.click('#demo')
            p.click('#run')
            p.wait_for_selector('#moves button')
            p.wait_for_function("!document.querySelector('#codex-run').disabled")
            p.select_option('#codex-focus','white')
            p.click('#codex-run')
            p.wait_for_selector('#codex-report', timeout=30000)
            assert 'White wins.' in p.locator('#codex-overview').inner_text()
            p.click('#codex-positions button')
            assert 'Checkmate' in p.locator('#comment-move-title').inner_text()
            assert 'Qxf7#' in p.locator('#codex-move-text').inner_text()
            with tempfile.TemporaryDirectory() as temp:
                with p.expect_download() as dl: p.click('#create')
                dl.value.save_as(temp+'/test.key')
                p.click('#logout')
                p.wait_for_selector('#login')
                p.set_input_files('#key',temp+'/test.key')
                p.wait_for_selector('#codex-report')
                assert 'White wins.' in p.locator('#codex-overview').inner_text()
            p.set_viewport_size({'width':390,'height':844})
            assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            assert not errors, errors
            print('UI CODEx flow, replay, encrypted persistence and mobile width OK')
            browser.close()
    finally: httpd.shutdown(); httpd.server_close()
