"""Invite, deploy and raise pets through two clients on the isolated test farm."""
import os
import re
import secrets
import shutil

from playwright.sync_api import expect, sync_playwright


def travel(page, zone):
    page.locator(f'#travel [data-zone="{zone}"]').click()
    expect(page.locator('main')).to_have_attribute('data-zone', zone)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    phone = browser.new_page(viewport={'width': 320, 'height': 700}, has_touch=True)
    desk = browser.new_page(viewport={'width': 1280, 'height': 800})
    url = os.environ['FARM_URL'].split('#')[0] + '#' + secrets.token_hex(6)
    errors = []
    for n, page in enumerate((phone, desk), 1):
        page.set_default_timeout(7500)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        expect(phone.locator('#online')).to_have_text(f'{n} / 4 在线')

    home = phone.locator('#companions')
    other = desk.locator('#companions')
    bag = phone.locator('#bag')
    invite = home.locator('[data-op=raise]')
    choose = home.locator('[data-op=select]')
    phone.locator('#farm-pet').tap()
    expect(home.locator('.pet-title')).to_contain_text('嫩芽兔')
    home.locator('[data-pet="2"]').tap()
    expect(invite).to_be_disabled()
    expect(home.locator('[data-item=corn]')).to_contain_text('玉米 0/1')
    assert home.evaluate('dialog => dialog.scrollWidth <= dialog.clientWidth')
    home.locator('[data-item=berry]').tap()
    expect(bag.locator('.bag-line strong')).to_have_text('野莓')
    expect(bag.locator('.bag-source')).to_contain_text('林地')
    bag.locator('.bag-top button').tap()
    home.locator('.pet-bar button').tap()

    phone.locator('#field button').nth(4).tap()
    desk.locator('#field button').first.click()
    expect(phone.locator('#picked')).to_have_text('累计收获 2')
    travel(phone, 'woods')
    berry = phone.locator('.find[data-id=berry]')
    berry.tap()
    expect(berry).to_be_disabled()
    travel(phone, 'farm')
    phone.locator('#farm-pet').tap()
    home.locator('[data-pet="2"]').tap()
    desk.locator('#farm-pet').click()
    other.locator('[data-pet="2"]').click()
    expect(home.locator('[data-item=berry]')).to_contain_text('野莓 1/1')
    expect(invite).to_be_enabled()
    invite.tap()
    expect(other.locator('.pet-title')).to_contain_text('1 级')
    choose.tap()
    expect(choose).to_be_disabled()
    expect(other.locator('[data-op=select]')).to_be_enabled()
    for panel in (home, other):
        panel.locator('.pet-bar button').click()

    # A shared invitation must not change the other player's chosen pet.
    for page, panel, name in ((phone, home, '炭尾狐'), (desk, other, '嫩芽兔')):
        travel(page, 'mine')
        expect(page.locator('#mine-pet')).to_contain_text(name)
        page.locator('#mine-pet').click()
        expect(panel.locator('.pet-title')).to_contain_text(name)
        expect(panel.locator('[data-op=select]')).to_be_disabled()
        panel.locator('.pet-bar button').click()
    phone.locator('#mine-start').tap()
    expect(desk.locator('#mine-start')).to_contain_text('加入第 1 层')
    desk.locator('#mine-start').click()
    expect(phone.locator('#arena .hero')).to_have_count(2)
    fire = phone.locator('[data-skill=assist]')
    heal = desk.locator('[data-skill=assist]')
    expect(fire).to_contain_text('星火')
    expect(heal).to_contain_text('春露')
    expect(fire).to_have_accessible_name(re.compile('默契 40/100'))
    expect(fire).to_be_disabled()

    # Two bell hits and two rocks charge the fox. Positions vary each run.
    ring = phone.locator('[data-skill=ring]')
    ring.tap()
    expect(phone.locator('#arena .enemy')).to_have_count(1)
    for remaining in (5, 4):
        phone.locator('[data-skill=pick]').tap()
        expect(phone.locator('#arena .rock')).to_have_count(remaining)
    expect(fire).to_be_enabled()
    expect(fire).to_have_accessible_name(re.compile('默契 100/100'))
    expect(heal).to_be_disabled()
    expect(heal).to_have_accessible_name(re.compile('默契 40/100'))
    fire.tap()
    expect(fire).to_be_disabled()
    expect(fire).to_have_accessible_name(re.compile('默契 0/100'))
    # A level-one fox takes six points from the remaining spirit (8 or 10).
    for page in (phone, desk):
        meter = page.locator('#arena .enemy .meter > div')
        expect(meter).to_have_attribute('style', re.compile(r'width:\s*(25|40)%'))
    ring.tap()
    expect(desk.locator('#mine-goal')).to_be_enabled()
    for page in (phone, desk):
        page.locator('#mine-retreat').click()
        expect(page.locator('#mine-start')).to_be_visible()
        travel(page, 'farm')
        page.locator('#farm-pet').click()
    expect(home.locator('.pet-goal')).to_contain_text('随队开梯 1/1')
    home.locator('[data-pet="0"]').tap()
    expect(home.locator('.pet-goal')).to_contain_text('随队开梯 1/1')
    expect(home.locator('[data-item=carrot]')).to_contain_text('胡萝卜 1/1')
    expect(other.locator('.pet-bio')).to_contain_text('全队回复 8 生命')
    invite.tap()
    expect(other.locator('.pet-bio')).to_contain_text('全队回复 12 生命')
    expect(other.locator('.pet-goal')).to_contain_text('随队开梯 1/3')
    expect(invite).to_be_disabled()
    home.locator('[data-item=cake]').tap()
    expect(bag.locator('.bag-line strong')).to_have_text('草莓蛋糕')
    expect(bag.locator('.bag-cost')).to_contain_text('草莓 0/1')
    expect(bag.locator('[data-op=craft]')).to_be_disabled()
    bag.locator('.bag-top button').tap()
    phone.reload()
    phone.locator('#farm-pet').tap()
    expect(home.locator('.pet-title')).to_contain_text('炭尾狐')
    home.locator('[data-pet="0"]').tap()
    expect(home.locator('.pet-title')).to_contain_text('2 级')
    assert not errors, errors
    browser.close()
    print('PASS: touch recruitment, personal deployment, team assist, shared growth and reload')
