"""Exercise the real map, touch fishing, keyboard timing and a small viewport."""
import os
import secrets
import shutil
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 1376, 'height': 520}, has_touch=True)
    page.set_default_timeout(8500)
    errors, assets = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: assets.append(response.url))
    page.goto(os.environ['FARM_URL'].split('#')[0] + '#' + secrets.token_hex(6))
    expect(page.locator('#online')).to_have_text('1 / 4 在线')
    expect(page.locator('#map-stage canvas')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollHeight <= innerHeight')

    def shot(name):
        if 'FARM_SCREENSHOTS' in os.environ:
            page.screenshot(path=Path(os.environ['FARM_SCREENSHOTS']) / (name+'.png'))

    def go(zone):
        page.locator('#travel button[data-zone='+zone+']').click()
        expect(page.locator('main')).to_have_attribute('data-zone',zone)
        expect(page.locator('#map-stage canvas')).to_be_visible()

    go('mine')
    expect(page.locator('#mine-camp')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollHeight <= innerHeight')
    shot('mine')
    go('farm')
    page.locator('#lake').tap()
    box=page.locator('#activity')
    pond=page.locator('#pond')
    expect(pond.locator('canvas')).to_be_visible()
    assert not any(url.endswith('.png') for url in assets), assets
    assert sum('/art/lake-' in url and 'preview' not in url for url in assets)==1
    pond.tap(position={'x':190,'y':96})
    expect(box).to_have_attribute('data-cast','waiting')
    shot('fishing')
    page.keyboard.press('Space')
    expect(box).to_have_attribute('data-cast','lost')
    expect(box.locator('p')).to_contain_text('早')
    page.set_viewport_size({'width':390,'height':844})
    pond.tap()
    expect(box).to_have_attribute('data-cast','bite',timeout=7500)
    expect(page.locator('#bite-time')).to_be_visible()
    shot('bite')
    page.keyboard.press('Space')
    expect(box.locator('p')).to_contain_text('钓到')
    expect(box.locator('small')).to_contain_text('× 1')
    assert box.evaluate('el=>el.scrollWidth<=el.clientWidth')
    shot('catch')
    page.locator('#back').tap()
    expect(pond.locator('canvas')).to_have_count(0)
    page.locator('#lake').tap()
    expect(pond.locator('canvas')).to_be_visible()
    pond.tap()
    expect(box).to_have_attribute('data-cast','lost',timeout=9000)
    expect(box.locator('p')).to_contain_text('晚了')
    assert not errors, errors
    browser.close()
    print('PASS: Phaser maps, texture reuse, compact layout, touch, early, successful and late fishing')
