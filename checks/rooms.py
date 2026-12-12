"""Exercise all four slots, overflow handling and saved room history."""
import os
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    pages = [browser.new_page(viewport={'width':390, 'height':844}) for _ in range(5)]
    host, guest, _, _, extra = pages
    host.goto(os.getenv('FARM_URL','http://localhost:3000'))
    expect(host.locator('#online')).to_have_text('1 / 4 在线')
    original = host.url
    for n, page in enumerate(pages[1:4], 2):
        page.goto(original)
        expect(host.locator('#online')).to_have_text(f'{n} / 4 在线')
    extra.goto(original)
    expect(extra.locator('#online')).to_have_text('房间已满')
    expect(extra.locator('#journal')).to_be_disabled()
    expect(extra.locator('#deliver')).to_be_disabled()
    extra.locator('#notice').click()
    expect(extra.locator('#online')).to_have_text('1 / 4 在线')
    assert extra.url != original
    host.locator('#me').click()
    host.locator('#settings input').fill('青禾')
    host.locator('#settings form button').click()
    expect(host.locator('#feedback')).to_contain_text('已被使用')
    host.locator('#settings input').fill('秋日小农')
    host.locator('#settings form button').click()
    expect(guest.locator('#player0')).to_have_text('秋日小农')
    host.wait_for_timeout(100)
    host.keyboard.press('ArrowRight')
    guest.wait_for_function("document.querySelector('#player0').style.left === '32%'")
    host.locator('#me').click()
    host.locator('#create').click()
    host.wait_for_url(lambda url: url != original)
    expect(host.locator('#online')).to_have_text('1 / 4 在线')
    host.locator('#me').click()
    host.locator('#recent a').nth(1).click()
    expect(host.locator('#online')).to_have_text('4 / 4 在线')
    expect(host.locator('#me')).to_have_text('秋日小农')
    assert host.url == original
    browser.close()
    print('PASS: four slots, full room, rename, movement and room history')
