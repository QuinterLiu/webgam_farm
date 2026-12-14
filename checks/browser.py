"""Run against an isolated development server with Python Playwright and Chromium."""
import os
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which('chromium'))
    errors = []
    def client(width, height, url):
        page = browser.new_page(viewport={'width': width, 'height': height})
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        return page

    desktop = client(1280, 800, os.getenv('FARM_URL', 'http://localhost:3000'))
    expect(desktop.locator('#online')).to_have_text('1 / 4 在线')
    desktop.locator('#invite').click()
    url = desktop.get_by_label('房间链接').input_value()
    desktop.locator('#close').click()
    mobile = client(390, 844, url)
    expect(desktop.locator('#online')).to_have_text('2 / 4 在线')
    for page in (desktop, mobile):
        field = page.locator('#field').bounding_box()
        assert field['y'] + field['height'] < page.locator('#seeds').bounding_box()['y']
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
    mobile.get_by_label('聊天内容').fill('一起种田！')
    mobile.locator('#social form button').click()
    expect(desktop.locator('#chat')).to_contain_text('一起种田！')

    def tile(page, index):
        return page.locator('#field button').nth(index)

    for index in (0, 1, 4, 6):
        tile(desktop, index).click()
        expect(tile(mobile,index)).to_have_class('plant')
    mobile.locator('#deliver').click()
    expect(desktop.locator('#coins')).to_have_text('91')
    expect(mobile.locator('#season')).to_contain_text('夏')
    tile(desktop, 22).click()
    expect(tile(mobile,22)).to_have_class('water')
    tile(mobile,22).click()
    expect(tile(desktop,22)).to_have_class('grow')
    expect(tile(desktop,22)).to_have_class('harvest', timeout=33000)
    tile(desktop,22).click()
    expect(mobile.locator('#picked')).to_have_text('累计收获 5')
    mobile.reload()
    expect(mobile.locator('#picked')).to_have_text('累计收获 5')
    tile(desktop,5).click()
    expect(tile(mobile,5)).to_have_class('plant')
    mobile.locator('#coop').click()
    mobile.locator('#perform').click()
    expect(desktop.locator('#coop span')).to_have_text('30s')
    desktop.locator('#lake').click()
    desktop.locator('#perform').click()
    expect(desktop.locator('#perform')).to_have_class('ready',timeout=7000)
    desktop.locator('#perform').click()
    expect(desktop.locator('#activity p')).to_contain_text('钓到')
    desktop.locator('#back').click()
    expect(desktop.locator('#coop span')).to_have_text('收蛋',timeout=32000)
    desktop.locator('#coop').click()
    desktop.locator('#perform').click()
    expect(mobile.locator('#chest')).to_have_class('spot ready')
    mobile.locator('#chest').click()
    mobile.locator('#perform').click()
    expect(desktop.locator('#chest')).to_have_class('spot')
    desktop.locator('#shop').click()
    desktop.locator('#perform').click()
    expect(mobile.locator('#shop span')).to_have_text('已开启')
    tile(mobile,23).click()
    expect(tile(desktop,23)).to_have_class('grow')
    mobile.close()
    expect(desktop.locator('#online')).to_have_text('1 / 4 在线')
    assert not errors, errors
    browser.close()
    print('PASS: invitation, responsive controls, chat, shared order, farming, reload, fishing, eggs, achievement, sprinkler, disconnect')
