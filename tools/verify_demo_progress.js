'use strict';
// Browser check for the demo progress features:
//   1. the sidebar entry of the screen being demonstrated is highlighted
//   2. the completion percentage
//   3. module-wise progress chips
// Usage: node tools/verify_demo_progress.js   (demo server on 127.0.0.1:8765)
const assert = require('assert'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const BASE = process.env.DEMO_BASE_URL || 'http://127.0.0.1:8765';
const SHOTS = path.join(__dirname, 'live_shots', 'demo-progress');
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe')].find(p => fs.existsSync(p));

const snapshot = page => page.evaluate(() => {
    const doc = document.querySelector('#tour-frame').contentDocument;
    const cur = doc && doc.querySelector('.page-sidebar-menu li.mib-tour-current');
    const group = cur && cur.parentElement.closest('li.nav-item');
    const sub = cur && cur.parentElement;
    const r = cur && cur.querySelector('a').getBoundingClientRect();
    return {
        id: MIB_TOUR.step.id, index: MIB_TOUR.index, phase: MIB_TOUR.phase,
        frame: doc && doc.location.pathname, percent: MIB_TOUR.percent,
        percentText: document.querySelector('#tour-percent').textContent,
        bar: document.querySelector('#tour-progress-bar').style.width,
        location: document.querySelector('#tour-location').textContent,
        locationVisible: getComputedStyle(document.querySelector('#tour-location')).display !== 'none',
        item: cur ? cur.querySelector('a').textContent.replace(/\s+/g, ' ').trim() : null,
        itemBg: cur ? getComputedStyle(cur.querySelector('a')).backgroundImage : null,
        groupOpen: group && group !== cur ? group.classList.contains('open') && getComputedStyle(sub).display !== 'none' : null,
        itemOnScreen: r ? r.top >= 0 && r.bottom <= doc.defaultView.innerHeight && r.width > 0 : null,
        modules: MIB_TOUR.modules
    };
});

(async () => {
    fs.mkdirSync(SHOTS, { recursive: true });
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true,
        args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
    let failures = 0;
    const check = (ok, label, detail) => {
        console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || !detail ? '' : '  ' + JSON.stringify(detail)));
        if (!ok) failures++;
    };
    try {
        const page = await browser.newPage(), errors = [];
        await page.setViewport({ width: 1440, height: 900 });
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(BASE + '/login');
        await page.type('[name="username"]', 'demo'); await page.type('[name="password"]', 'demo123');
        await Promise.all([page.waitForNavigation(), page.click('button[type="submit"]')]);

        // ---- Full demo, before Start
        await page.goto(BASE + '/vendor/dashboard/tour?tour=full&lang=mr');
        await page.waitForFunction(() => window.MIB_TOUR && document.querySelector('#tour-frame').contentDocument.readyState === 'complete');
        let s = await snapshot(page);
        check(s.percentText === '0%' && s.bar === '0%', 'shows 0% before the demo starts', s.percentText);
        check(s.modules.map(m => m.label).join(',') === 'Dashboard,Masters,Leads,Customers,Employees,Tickets,Quotations,Reports',
            'lists the 8 Full Demo modules in order', s.modules.map(m => m.label));
        check(s.modules.every(m => !m.done && !m.current), 'no module is marked before Start');

        await page.$eval('#tour-start-btn', b => b.click());
        await page.select('#tour-speed', '3');
        const settle = id => page.waitForFunction(i => MIB_TOUR.step.id === i && (MIB_TOUR.phase === 'narrating' || MIB_TOUR.phase === 'error'), { timeout: 90000 }, id);

        // ---- Walk every chapter in order, as the presenter's Next button does
        const ids = await page.evaluate(() => MIB_TOUR.stepIds());
        let last = -1;
        for (let i = 0; i < ids.length; i++) {
            if (i > 0) await page.evaluate(() => MIB_TOUR.next());
            await settle(ids[i]);
            s = await snapshot(page);
            const expectedPct = Math.floor(i / ids.length * 100);
            const current = s.modules.find(m => m.current);
            const doneBefore = s.modules.filter(m => m.done).map(m => m.label);
            console.log(`  ${s.id} ${s.frame}  ${s.percentText}  [${current && current.label}]  done=${doneBefore.join('/') || '-'}  ${s.location}`);
            check(s.phase === 'narrating', `${s.id} runs normally`, s.phase);
            check(s.percent >= expectedPct && s.percent < expectedPct + Math.ceil(100 / ids.length) + 1 && s.percent >= last,
                `${s.id} percentage ${s.percentText} matches progress`, { expectedPct, got: s.percent });
            check(s.percentText === s.percent + '%', `${s.id} percentage text and bar agree`, s);
            check(!!current && current.covered < current.steps + 1, `${s.id} has a current module`, s.modules);
            if (!/demo-mobile/.test(s.frame)) {
                check(!!s.item && /linear-gradient/.test(s.itemBg), `${s.id} sidebar entry highlighted (${s.item})`, s);
                check(s.groupOpen !== false, `${s.id} parent menu expanded`, s);
                check(s.itemOnScreen, `${s.id} highlighted entry is visible on screen`, s);
                await new Promise(r => setTimeout(r, 1500));   // the tour scrolls the page to its fields
                const later = await snapshot(page);
                if (later.id === s.id && later.frame === s.frame) {
                    check(later.itemOnScreen, `${s.id} highlighted entry stays visible while the page scrolls`, later);
                }
            }
            check(s.locationVisible && s.location.startsWith('You are here:'), `${s.id} shows "You are here"`, s.location);
            if (s.id === 'f03') {
                check(/AMC Master/.test(s.item) && /Add New AMC/.test(s.item), 'f03 sidebar shows Masters > AMC Master > Add New AMC', s.item);
                check(s.location === 'You are here: Masters \u203A AMC Master \u203A Add New AMC', 'f03 trail text', s.location);
                check(s.itemOnScreen, 'f03 highlighted entry is visible on screen', s);
                await page.screenshot({ path: path.join(SHOTS, 'f03-add-amc.png') });
            }
            if (s.id === 'f10') await page.screenshot({ path: path.join(SHOTS, 'f10-add-customer.png') });
            if (s.id === 'f14') await page.screenshot({ path: path.join(SHOTS, 'f14-add-employee.png') });
            last = s.percent;
        }

        // Mid-chapter page change (f06 opens Add Lead from the dashboard)
        await page.evaluate(() => MIB_TOUR.goTo(5));
        await page.waitForFunction(() => /leads\/add_lead/.test(document.querySelector('#tour-frame').contentDocument.location.pathname) &&
            /Add New Lead/.test(document.querySelector('#tour-location').textContent), { timeout: 120000 });
        s = await snapshot(page);
        check(s.location === 'You are here: Leads \u203A All Lead Report \u203A Add New Lead', 'mid-chapter navigation updates the highlight (Add New Lead)', s.location);
        check(s.percent >= last, 'Previous/jump back keeps covered progress', { last, now: s.percent });
        check(s.modules.find(m => m.label === 'Reports').covered === 2, 'modules covered earlier stay marked after going back', s.modules);

        // Finish: let the last chapter play to the end
        await page.evaluate(n => MIB_TOUR.goTo(n), ids.length - 1);
        await page.waitForFunction(() => MIB_TOUR.phase === 'finished', { timeout: 240000 });
        s = await snapshot(page);
        check(s.percentText === '100%' && s.bar === '100%', 'shows 100% when the demo finishes', s.percentText);
        check(s.modules.every(m => m.done && !m.current), 'every module marked completed at the end', s.modules);
        await page.screenshot({ path: path.join(SHOTS, 'finished.png') });

        // Replay from the end starts a fresh run at 0%
        await page.$eval('#tour-play', b => b.click());
        await settle('f01');
        s = await snapshot(page);
        check(s.percent === 0 && s.modules.every(m => !m.done) && s.modules[0].current, 'Replay after finishing resets progress', s);

        // Take control: a page opened by hand is also highlighted
        await page.$eval('#tour-control', b => b.click());
        await page.evaluate(() => { document.querySelector('#tour-frame').src = MIB_TOUR_BASE + 'vendor/masters/add_reference'; });
        await page.waitForFunction(() => /Add New Reference/.test(document.querySelector('#tour-location').textContent), { timeout: 30000 });
        s = await snapshot(page);
        check(/Reference Master/.test(s.item) && s.groupOpen, 'Take control navigation highlights Masters > Reference Master', s);

        // Outside the tour the normal page has no marker
        const plain = await browser.newPage();
        await plain.goto(BASE + '/vendor/masters/add_amc');
        check(await plain.evaluate(() => !document.querySelector('.mib-tour-current, #mib-tour-nav-style')), 'normal (non-tour) page is untouched');
        await plain.close();

        // ---- Short demo
        await page.goto(BASE + '/vendor/dashboard/tour?tour=short&lang=en');
        await page.waitForFunction(() => window.MIB_TOUR);
        s = await snapshot(page);
        check(s.modules.length === 8 && s.modules.find(m => m.label === 'Masters').steps === 1, 'Short Demo builds its own module list', s.modules);

        // ---- Phone-sized layout
        await page.setViewport({ width: 390, height: 844 });
        await page.goto(BASE + '/vendor/dashboard/tour?tour=full&lang=mr');
        await page.$eval('#tour-start-btn', b => b.click());
        await page.evaluate(() => MIB_TOUR.goTo(2));
        await settle('f03');
        const layout = await page.evaluate(() => {
            const strip = document.querySelector('#tour-modules'), cur = strip.querySelector('.is-current');
            const a = strip.getBoundingClientRect(), c = cur.getBoundingClientRect();
            return { rows: new Set([...strip.children].map(li => li.offsetTop)).size, visible: c.left >= a.left - 1 && c.right <= a.right + 1,
                stage: document.querySelector('.tour-stage').getBoundingClientRect().height };
        });
        check(layout.rows === 1 && layout.visible && layout.stage > 300, 'phone layout: one chip row, current chip scrolled into view', layout);
        await page.screenshot({ path: path.join(SHOTS, 'phone-f03.png') });

        check(errors.length === 0, 'no JavaScript errors', errors);
    } finally {
        await browser.close();
    }
    console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
    process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
