"""Play a shared village day through the public browser controls."""
import os
import secrets
import shutil

from playwright.sync_api import expect, sync_playwright


def travel(page, zone):
    page.locator(f'#travel [data-zone="{zone}"]').click()
    expect(page.locator('main')).to_have_attribute('data-zone', zone)


def history(page):
    page.locator('#journal').click()
    page.locator('#book .tabs').get_by_text('回忆').click()
    page.locator('#book summary').get_by_text('给第七位的信', exact=False).click()
    expect(page.locator('#book details b')).to_have_text('你们选择了「先悄悄问问沿岸人家」')
    expect(page.locator('#book details p').last).to_contain_text('柏伯')
    page.locator('#book .dismiss').click()


def play_tower(page):
    page.locator('#explore .landmark').click()
    tower = page.locator('#chimes')
    tower.locator('.chime-mute').click()
    for length in (3, 5, 6):
        tower.locator('.chime-play').click()
        expect(tower).to_have_attribute('data-state', 'demo')
        # Read only the visible demonstration. Faint echoes do not fill a slot.
        filled = tower.locator('.chime-notes .filled')
        expect(filled).to_have_count(length, timeout=7500)
        melody = filled.all_text_contents()
        assert len(melody) == length
        expect(tower).to_have_attribute('data-state', 'input')
        for note in melody:
            tower.locator('.chime-bells button').nth('低中高'.index(note)).click()
    expect(tower).to_have_attribute('data-state', 'done')
    expect(tower.locator('.chime-cue')).to_contain_text('全队获得 28 金')
    tower.locator('.chime-exit').click()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    host = browser.new_page(viewport={'width': 1280, 'height': 800})
    guest = browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    url = os.getenv('FARM_URL', 'http://localhost:3000').split('#')[0] + '#' + secrets.token_hex(6)
    for n, page in enumerate((host, guest), 1):
        page.set_default_timeout(6000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        expect(host.locator('#online')).to_have_text(f'{n} / 4 在线')
        expect(page.locator('#clock')).to_contain_text('清晨')

    travel(host, 'woods')
    expect(guest.locator('#zones')).to_contain_text('松影林')
    expect(guest.locator('#player0')).to_be_hidden()
    expect(host.locator('#player1')).to_be_hidden()
    travel(guest, 'pier')
    expect(host.locator('#zones')).to_contain_text('归帆埠')
    wood = host.get_by_role('button', name='采集木材')
    wood.click()
    expect(wood).to_be_disabled()
    guest.locator('#tools [data-bag=craft]').click()
    bag = guest.locator('#bag')
    expect(bag.locator('.bag-cost')).to_contain_text('木材 3/2')
    bag.locator('[data-op=craft]').click()
    expect(bag.locator('.bag-cost')).to_contain_text('木材 1/2')
    expect(bag.locator('[data-op=craft]')).to_be_disabled()
    bag.locator('.bag-top button').click()
    host.locator('#tools [data-bag=bag]').click()
    expect(host.locator('#bag [data-id=plank] b')).to_have_text('×1')
    host.locator('#bag .bag-top button').click()

    travel(host, 'town')
    travel(guest, 'town')
    expect(host.locator('#player1')).to_be_visible()
    expect(guest.locator('#player0')).to_be_visible()
    host.get_by_role('button', name='与阿笺交谈', exact=True).first.click()
    talk = host.locator('#talk')
    talk.get_by_text('问候 +1').click()
    expect(talk.get_by_text('已问候')).to_be_disabled()
    talk.locator('.story').click()
    expect(talk.locator('.bio')).to_contain_text('给第七位的信')
    talk.locator('.next').click()
    talk.locator('.next').click()
    talk.get_by_text('先悄悄问问沿岸人家').click()
    expect(talk.locator('.gains')).to_contain_text('金币 +8')
    expect(guest.locator('#track')).to_contain_text('缺齿的邮戳')
    talk.locator('.dismiss').click()
    history(guest)
    history(host)

    play_tower(host)
    expect(guest.locator('#coins')).to_have_text('66')
    guest.locator('#explore .landmark').click()
    expect(guest.locator('#chimes')).to_contain_text('今日已领奖')
    guest.locator('.chime-exit').click()
    guest.locator('#tools [data-bag=shop]').click()
    expect(bag.locator('[data-op=buy]')).to_be_enabled()
    bag.locator('.bag-top button').click()

    host.locator('#clock').click()
    host.locator('#skip button').filter(has_text='今天夜晚').click()
    expect(guest.locator('#vote')).to_be_visible()
    expect(host.locator('#clock')).to_contain_text('清晨')
    guest.locator('#vote button').filter(has_text='同意等到 夜晚').click()
    for page in (host, guest):
        expect(page.locator('#clock')).to_contain_text('夜晚')
        expect(page.locator('#vote')).to_be_hidden()
        expect(page.locator('#explore [data-npc="0"]')).to_have_count(0)
        page.locator('#tools [data-bag=shop]').click()
        expect(page.locator('#bag .bag-note')).to_contain_text('已打烊')
        expect(page.locator('#bag [data-op=buy]')).to_be_disabled()
    browser.close()
    assert not errors, errors
    print('PASS: shared travel, gathering, crafting, postwoman, journal, bells, rest and shop hours')
