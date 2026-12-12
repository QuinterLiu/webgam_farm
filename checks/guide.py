"""Two farmers follow the first recommendation without auto-spending shared stock."""
import os
import re
import secrets
import shutil
import time

from playwright.sync_api import expect, sync_playwright

ORDER = {'胡萝卜': 2, '草莓': 1, '玉米': 1}


def open_guide(page):
    page.locator('#journal').click()
    book = page.locator('#book')
    expect(book.locator('.tabs [aria-pressed=true]')).to_have_text('成长')
    expect(book.locator('#guide-current [data-go]')).to_be_visible()
    assert book.evaluate('el => el.scrollWidth <= el.clientWidth')
    return book.locator('#guide-current')


def check_stock(current, stock):
    for name, required in ORDER.items():
        expect(current).to_contain_text(re.compile(rf'{name}\s*{stock[name]}\s*/\s*{required}'))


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

    stock = dict.fromkeys(ORDER, 0)
    current = open_guide(phone)
    expect(current).to_contain_text('交付第一单')
    progress = phone.locator('#guide progress')
    expect(progress).to_have_attribute('value', '0')
    check_stock(current, stock)

    # Preview later goals and follow the prerequisite back to the first order.
    steps = phone.locator('#guide [data-step]')
    expect(steps).to_have_count(12)
    phone.locator('#guide [data-step=coop]').tap()
    expect(current).to_contain_text('从鸡舍收蛋')
    current.locator('.guide-resume').tap()
    expect(current).to_contain_text('交付第一单')
    phone.locator('#guide [data-step=chest]').tap()
    expect(current).to_contain_text('领取宝箱')
    current.locator('[data-go]').tap()
    expect(current).to_contain_text('交付第一单')
    current.locator('[data-go]').tap()
    expect(phone.locator('#book')).not_to_be_visible()
    highlights = phone.locator('#field .harvest.guide-target')
    expect(highlights).to_have_count(4)
    target = highlights.first
    expect(target).to_be_visible()
    expect(phone.locator('#picked')).to_have_text('累计收获 0')
    name = target.get_attribute('title').split(' · ')[0]
    target.tap()
    stock[name] += 1
    expect(desk.locator('#picked')).to_have_text('累计收获 1')
    expect(highlights).to_have_count(3)
    open_guide(phone)
    check_stock(current, stock)

    # A partner supplies the missing produce while the mobile guide stays open.
    for name, required in ORDER.items():
        while stock[name] < required:
            desk.locator(f'#field .harvest[title^="{name}"]').first.click()
            stock[name] += 1
            check_stock(current, stock)

    ready = open_guide(desk)
    ready.locator('[data-go]').click()
    expect(desk.locator('#book')).not_to_be_visible()
    delivery = desk.locator('#deliver.guide-target')
    expect(delivery).to_be_enabled()
    expect(desk.locator('#round')).to_have_text('第 1 单')
    expect(desk.locator('#coins')).to_have_text('30')
    delivery.click()
    expect(phone.locator('#round')).to_have_text('第 2 单')
    expect(desk.locator('.guide-target')).to_have_count(0)
    expect(current).to_be_visible()
    expect(progress).to_have_attribute('value', '1')
    expect(current).to_contain_text('从鸡舍收蛋')
    phone.locator('#guide [data-step=order]').tap()
    expect(current).to_contain_text('全队已完成')
    expect(current.locator('[data-go]')).to_have_count(0)
    phone.reload()
    expect(open_guide(phone)).to_contain_text('从鸡舍收蛋')
    expect(progress).to_have_attribute('value', '1')

    # Check that travel highlights the camp control without starting a fight.
    def slow_travel(route):
        time.sleep(.55)  # wait past the next scene tick before the server sees travel
        route.continue_()

    phone.route('**/action', slow_travel)
    phone.locator('#guide [data-step=mine]').tap()
    current.locator('[data-go]').tap()
    expect(phone.locator('#mine-start.guide-target')).to_be_visible()
    expect(phone.locator('#mine')).to_have_attribute('data-mode', 'camp')
    phone.unroute('**/action', slow_travel)

    # The story shortcut in town must still take players directly to the main quest.
    desk.locator('#travel [data-zone=town]').click()
    desk.locator('#track').click()
    expect(desk.locator('#book .tabs [aria-pressed=true]')).to_have_text('主线')
    expect(desk.locator('#book')).to_contain_text('给第七位的信')
    assert not errors, errors
    browser.close()
    print('PASS: growth preview, highlighted targets, manual delivery, shared updates and story shortcut')
