"""Exercise a live counter and compare rendered warnings with server hit tests."""
import os
import re
import secrets
import shutil

from playwright.sync_api import expect, sync_playwright


def check_warnings(page):
    return page.locator('#arena').evaluate("""async arena => {
        const {cast, inDanger} = await import('/hazards.js')
        const {tell} = await import('/mine-signals.js')
        const bounds = arena.getBoundingClientRect()
        const prey = {x:55, y:47}
        const attacks = []
        for (const kind of [0,1,2,3]) {
            for (const hp of kind === 3 ? [100,50] : [100]) {
                const enemy = {kind, hp, max:100, x:41, y:36}
                // The last guardian goes through all four boss patterns.
                for (let i=0; i<(kind === 3 ? 4 : 1); i++) {
                    const w = cast(enemy, prey, 15, 0)
                    const node = document.createElement('div')
                    node.className = 'warning'
                    arena.append(node)
                    tell(node, w, 0, false)
                    const path = node.querySelector('path')
                    const inverse = path.getScreenCTM().inverse()
                    let hits = 0, misses = 0
                    // Offset the grid so no sample lands on the join of two SVG arcs.
                    for (let y=1.375; y<100; y+=2) for (let x=1.25; x<100; x+=2) {
                        const expected = inDanger(w, {x,y})
                        // Exclude exact edges where SVG and floating point rounding differ.
                        if ([-.1,.1].some(d => inDanger(w,{x:x+d,y}) !== expected ||
                                                inDanger(w,{x,y:y+d}) !== expected)) continue
                        const screen = new DOMPoint(bounds.left+bounds.width*x/100,
                                                    bounds.top+bounds.height*y/100)
                        const filled = path.isPointInFill(screen.matrixTransform(inverse))
                        if (expected !== filled)
                            throw Error(JSON.stringify({w,hp,x,y,expected,filled,bounds}))
                        if (filled) hits++
                        else misses++
                    }
                    if (!hits || !misses) throw Error('Insufficient samples for '+w.shape)
                    attacks.push([w.shape,hp])
                    node.remove()
                }
            }
        }
        return attacks
    }""")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.set_default_timeout(8500)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.environ['FARM_URL'].split('#')[0] + '#' + secrets.token_hex(6))
    expect(page.locator('#online')).to_have_text('1 / 4 在线')
    page.locator('#travel [data-zone=mine]').click()
    page.locator('#mine-start').click()
    expect(page.locator('#arena .enemy')).to_have_count(2)
    health = page.locator('#mine-hp').inner_text()
    assist = page.locator('[data-skill=assist]')
    expect(assist).to_have_accessible_name(re.compile('默契 40/100'))

    # Stay at spawn and use the first telegraph. Observe both cues on one frame
    # so polling multiple locators cannot consume the 450 ms dodge window.
    page.wait_for_function("""() => document.querySelector('#arena .warning.perfect path')
        && document.querySelector('[data-skill=dash].primed:enabled')
        && document.querySelector('#mine-cue[data-state=gold]')?.textContent.includes('现在闪避')""")
    # Hold long enough to clear the server's 30 ms action throttle.
    page.keyboard.press('Shift', delay=60)
    expect(page.locator('#arena .mine-fx.perfect')).to_have_text('完美闪避')
    expect(page.locator('[data-skill=dash]')).to_be_disabled()
    expect(page.locator('[data-skill=ring].primed')).to_be_enabled()
    expect(assist).to_have_accessible_name(re.compile('默契 80/100'))
    page.keyboard.press('Space')
    expect(page.locator('#arena .impact.counter path')).to_be_attached()
    expect(page.locator('#arena .enemy')).to_have_count(1)
    expect(page.locator('[data-skill=ring].primed')).to_have_count(0)
    expect(assist).to_have_accessible_name(re.compile('默契 90/100'))
    expect(page.locator('#mine-hp')).to_have_text(health)

    for width, height in ((1280, 800), (320, 700)):
        page.set_viewport_size({'width': width, 'height': height})
        attacks = check_warnings(page)
        expected = ['leap', 'echo', 'rush']
        boss = ['smash', 'ring', 'cross', 'rush']
        assert sorted(attacks) == sorted([[shape, 100] for shape in expected + boss] +
                                         [[shape, 50] for shape in boss]), attacks
    assert not errors, errors
    browser.close()
    print('PASS: desktop and phone SVG hit areas, perfect dodge, counter and bond')
