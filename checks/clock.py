"""A fast device clock must not change team timers or the meaning of a rest vote."""
import os
import secrets
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    # A client clock a minute ahead must still show the first 45-second buff.
    page.add_init_script('const wall = Date.now.bind(Date); Date.now = () => wall()+60000')
    page.goto(os.getenv('FARM_URL','http://localhost:3000').split('#')[0]+'#'+secrets.token_hex(6))
    expect(page.locator('#clock')).to_contain_text('第1日 · 清晨')
    page.locator('#tools [data-bag=craft]').click()
    bag = page.locator('#bag')
    bag.locator('[data-id=tea]').click()
    bag.locator('[data-op=craft]').click()
    expect(bag.locator('.bag-note')).to_contain_text('已制成药草茶')
    bag.locator('.bag-tabs button').first.click()
    expect(bag.locator('[data-id=tea] b')).to_have_text('×1')
    bag.locator('[data-op=eat]').click()
    expect(bag.locator('.bag-note')).to_contain_text('采集 +1 剩余 4')
    bag.locator('.bag-top button').click()

    # Cross the displayed boundary after rendering the choices, before the next UI tick.
    page.locator('#clock').click()
    day = page.locator('#skip button').first
    expect(day).to_contain_text('今天白昼')
    with page.expect_request('**/action') as request:
        day.evaluate('''button => {
            const old = Date.now
            Date.now = () => old()+101000
            try { button.click() } finally { Date.now = old }
        }''')
    assert request.value.post_data_json == {'action':'rest', 'target':1, 'cycle':0}
    expect(page.locator('#clock')).to_contain_text('第1日 · 白昼')
    browser.close()
    print('PASS: offset timer and captured voting period')
