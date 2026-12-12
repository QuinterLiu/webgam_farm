"""A desktop adventurer and a phone player clear a floor using only visible controls."""
import os
import secrets
import shutil

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    host = browser.new_page(viewport={'width': 1280, 'height': 800})
    guest = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
    errors = []
    url = os.getenv('FARM_URL', 'http://localhost:3000').split('#')[0] + '#' + secrets.token_hex(6)
    for n, page in enumerate((host, guest), 1):
        page.set_default_timeout(6500)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        expect(host.locator('#online')).to_have_text(f'{n} / 4 在线')
        page.locator('#travel [data-zone=mine]').click()
        expect(page.locator('#mine-start')).to_be_enabled()
        expect(page.locator('#mine-routes [data-start="6"]')).to_be_disabled()

    # Neither player starts with equipment materials. Inspect the mobile guide.
    guest.locator('[data-foundry=guide]').tap()
    panel = guest.locator('#foundry')
    expect(panel.locator('.camp-route')).to_contain_text('熔心窟')
    panel.locator('.camp-tabs').get_by_text('装备').tap()
    expect(panel.locator('[data-id=bell]')).to_be_disabled()
    panel.locator('.camp-top button').tap()

    host.locator('#mine-start').click()
    expect(guest.locator('#mine-start')).to_contain_text('加入第 1 层')
    guest.locator('#mine-start').tap()
    expect(host.locator('#arena .hero')).to_have_count(2)
    expect(guest.locator('#arena .enemy')).to_have_count(2)
    expect(guest.locator('#mine-goal')).to_be_disabled()
    host.keyboard.press('Space')
    guest.locator('[data-skill=ring]').tap()
    for page in (host, guest):
        expect(page.locator('#arena .enemy')).to_have_count(0)
        expect(page.locator('#coins')).to_have_text('39')
        expect(page.locator('#mine-goal')).to_be_disabled()

    # Select by ore type because positions vary between runs.
    host.get_by_role('button', name='开采铜矿').first.click()
    guest.get_by_role('button', name='开采星晶矿').first.tap()
    for page in (host, guest):
        expect(page.locator('#mine-goal')).to_be_enabled(timeout=8500)
        expect(page.locator('#mine-stats')).to_contain_text('星晶 2 铜矿 2')
        expect(page.locator('#mine-best')).to_contain_text('1 / 15')
    guest.get_by_role('button', name='开采灰岩').first.tap()
    expect(host.locator('#mine-stats')).to_contain_text('石料 2')
    host.locator('#arena .stairs').click()
    for page in (host, guest):
        expect(page.locator('h1')).to_contain_text('· 2 层')
        expect(page.locator('#mine-goal')).to_be_disabled()
    # Both players have independent energy and cooldowns after descending.
    host.keyboard.press('q')
    expect(host.locator('[data-skill=pulse]')).to_be_disabled()
    expect(guest.locator('[data-skill=pulse]')).to_be_enabled()
    guest.locator('[data-skill=dash]').tap()
    expect(guest.locator('[data-skill=dash]')).to_be_disabled()
    expect(host.locator('[data-skill=dash]')).to_be_enabled()
    guest.locator('#mine-retreat').tap()
    expect(host.locator('#arena .hero')).to_have_count(1)
    expect(guest.locator('#mine-start')).to_contain_text('加入第 2 层')
    host.locator('#mine-retreat').click()
    expect(guest.locator('#mine-tip')).to_contain_text('掉落已入库')

    # Upgrade from the phone and turn in the first errand from the desktop.
    guest.locator('[data-foundry=gear]').tap()
    panel.locator('[data-id=bell]').tap()
    expect(host.locator('#mine-levels')).to_contain_text('共鸣铃 1')
    expect(host.locator('#mine-stats')).to_contain_text('星晶 1 铜矿 0')
    host.locator('[data-foundry=errands]').click()
    host.locator('#foundry [data-id=errand]').click()
    expect(guest.locator('#mine-party')).to_contain_text('1/5')
    expect(panel.locator('.camp-top b')).to_contain_text('星晶 2 · 41 金')
    panel.locator('.camp-top button').tap()
    guest.locator('#travel [data-zone=farm]').tap()
    expect(guest.locator('#field')).to_be_visible()
    guest.locator('#tools [data-bag=bag]').tap()
    expect(guest.locator('#bag [data-id=stone] b')).to_have_text('×1')
    browser.close()
    assert not errors, errors
    print('PASS: two-player combat, mining, shared staircase, retreat, gear, errand and inventory')
