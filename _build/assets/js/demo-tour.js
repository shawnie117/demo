/* =====================================================================
 * MI-BTrack guided demo - tour runtime (v3)
 * ---------------------------------------------------------------------
 * DEMO-ONLY FILE. It loads the real page in an iframe and drives that
 * page's own controls, so the website the audience sees is the website
 * the customer gets. The one change it makes to a page is a mib-tour-*
 * marker on the sidebar entry being demonstrated (see markSidebar); the
 * normal application, outside the tour, never shows it.
 *
 * Design rules this file is built on, in order of importance:
 *
 *  1. HONESTY. Connected demo saves must be confirmed by the session API.
 *     Steps that only explain a screen say so.
 *  2. ONE EPOCH, ONE STEP. Every step runs under an epoch number. Any
 *     navigation (next / previous / language / replay / take control)
 *     bumps the epoch, and every async continuation checks it before
 *     touching the DOM. Nothing from an old step can survive.
 *  3. EVERYTHING IS DISPOSABLE. Timers, intervals, animation frames,
 *     audio handlers, speech handlers and iframe load handlers are all
 *     registered for disposal and torn down on every transition.
 *  4. PAUSE MEANS PAUSE. A pause gate is awaited between every single
 *     micro-operation, including between two typed characters, so Pause
 *     freezes typing mid-word and Resume continues from that character.
 *  5. SESSION-ONLY SAVES. Connected story steps reuse their session-owned
 *     sample records. They do not write to production data.
 *  6. EXPLICIT ACTIONS. Data changes belong to a declared story preparation
 *     or on-screen save cue; explanation-only steps do not submit forms.
 *
 * Author note for the next developer: prefer adding a new cue "kind" over
 * adding a special case inside runStep(). The step list should stay
 * declarative so that the narration and the on-screen action can never
 * drift apart.
 * ===================================================================== */

(function () {
    'use strict';

    // =================================================================
    // 0. Bootstrap and constants
    // =================================================================

    var BASE = window.MIB_TOUR_BASE || '/';
    var CONTENT = window.MIB_TOUR_CONTENT || {};

    // How long we are willing to wait for the real application before we
    // stop and explain the problem instead of silently carrying on.
    var TIMEOUT = {
        pageLoad: 25000,   // the vendor page's own load event
        docReady: 15000,   // document.readyState === 'complete'
        element: 15000,    // a field or table appearing (covers AJAX tables)
        options: 12000     // a dependent dropdown filling in
    };

    // Values are user-facing playback rates. Internal timing uses the
    // reciprocal so typing, cues and narration remain synchronized.
    var SPEED = { '0.5': 2, '1': 1, '1.5': 2 / 3, '2': 0.5, '3': 1 / 3 };

    var dom = {};
    [
        'tour-frame', 'tour-spotlight', 'tour-chapter', 'tour-title', 'tour-caption',
        'tour-counter', 'tour-progress-bar', 'tour-status', 'tour-prev', 'tour-play',
        'tour-next', 'tour-control', 'tour-replay', 'tour-language', 'tour-speed',
        'tour-reset', 'tour-audio', 'tour-start', 'tour-start-btn', 'tour-error',
        'tour-error-title', 'tour-error-text', 'tour-retry', 'tour-skip',
        'tour-setup', 'tour-error-manual', 'tour-mode-label', 'tour-cue',
        'tour-percent', 'tour-modules', 'tour-location', 'tour-overview', 'tour-topic', 'tour-industry'
    ].forEach(function (id) {
        dom[id.replace('tour-', '').replace(/-(\w)/g, function (m, c) { return c.toUpperCase(); })] =
            document.getElementById(id);
    });
    dom.stage = document.querySelector('.tour-stage');

    var state = {
        tourId: document.body.getAttribute('data-tour') || 'short',
        lang: document.body.getAttribute('data-lang') || 'mr',
        steps: [],
        index: 0,
        epoch: 0,
        started: false,
        paused: false,
        manual: false,
        speed: 1,
        disposers: [],
        resumeWaiters: [],
        cueLedger: {},  // cues already performed for the current step
        cueLog: [],     // timing evidence for the current recording
        cueComplete: true,

        // Observable progress, exposed on window.MIB_TOUR. Lets the live test
        // wait for a step to genuinely settle instead of guessing with a
        // timeout, and makes it obvious in the console where a step stalled.
        //   idle | intro | loading | cueing | narrating | manual | error | finished
        phase: 'idle',
        lastError: null
    };

    function setPhase(phase) {
        state.phase = phase;
        document.body.setAttribute('data-phase', phase);
        if (progress) { renderProgress(); }
    }

    state.steps = (CONTENT[state.tourId] || CONTENT.short || []).slice();
    if (state.tourId === 'short') {
        var available = state.steps.concat(CONTENT.full || [], window.MIB_EXTRA_TOPICS || []);
        var shortOrder = ['f01','f02','f03','f04','f10','f12','customer-dashboard','f11','f16','f17','f18','f13','complaints','f06','f08','lead-pipeline','f19','f20','renewals','inventory','f15','integrations'];
        state.shortSteps = shortOrder.map(function (id) {
            var source = ['f15', 'f17', 'f18'].indexOf(id) !== -1 ? CONTENT.full : available;
            return source.find(function (step) { return step.id === id; });
        }).filter(Boolean);
        state.steps = state.shortSteps;
    }

    function applyIndustryTopics() {
        var current = state.steps[state.index];
        var profile = (window.MIB_INDUSTRIES || {})[state.industry];
        state.steps = state.shortSteps.filter(function (step) { return step.id !== 'f02' || (profile && profile.product); });
        state.index = Math.max(0, state.steps.findIndex(function (step) { return current && step.id === current.id; }));
        progress.covered = {};
        buildModules();
        fillTopics();
    }

    async function saveTourForm(cue, epoch) {
        await gate(epoch);
        var form = frameDoc().querySelector(cue.selector);
        if (!form) { throw new StepError('The form could not be found.'); }
        var controller = new AbortController();
        track(function () { controller.abort(); });
        var response = await fetch(form.action, {method:'POST', body:new FormData(form), signal:controller.signal});
        guard(epoch);
        var url = new URL(response.url);
        if (!response.ok || url.pathname.replace(/\/$/,'').split('/').pop() !== cue.target) {
            throw new StepError('The record could not be saved.', 'Retry or take control to check the form.');
        }
        if (cue.id === 'save-amc-customer') { state.customerPage = response.url; }
        if (cue.id === 'save-industry-lead') { state.leadPage = response.url; }
        state.cueLedger[cue.id] = true;
        await ensurePage(response.url, epoch, true);
    }

    // =================================================================
    // 1. Cancellation, disposal and the pause gate
    // =================================================================

    /** Thrown when a step is abandoned. Never shown to the user. */
    function Cancelled() { this.cancelled = true; }

    /**
     * Thrown when the real application did not do what the step needed.
     * The message is written for a non-technical presenter, because it is
     * displayed verbatim in the recovery panel.
     */
    function StepError(message, hint) {
        this.stepError = true;
        this.message = message;
        this.hint = hint || '';
    }

    function guard(epoch) {
        if (epoch !== state.epoch) { throw new Cancelled(); }
    }

    /** Register a teardown function for the current step. */
    function track(dispose) {
        state.disposers.push(dispose);
        return dispose;
    }

    /** Tear down everything the previous step created. */
    function disposeStep() {
        var list = state.disposers;
        state.disposers = [];
        for (var i = list.length - 1; i >= 0; i--) {
            try { list[i](); } catch (e) { /* teardown must never throw */ }
        }
        // Release anything blocked on the pause gate so it can observe the
        // epoch change and unwind instead of waiting forever.
        var waiters = state.resumeWaiters;
        state.resumeWaiters = [];
        waiters.forEach(function (w) { w(); });
        state.segmentTypingMs = 0;
        state.segmentIndex = -1;
        state.segmentPlaying = false;
        state.segmentActive = false;
    }

    /**
     * The pause gate. Awaited between every micro-operation. While paused
     * this never resolves, which is exactly why Pause is able to freeze a
     * half-typed word instead of letting the typing interval run on.
     */
    function gate(epoch) {
        guard(epoch);
        if (!state.paused) { return Promise.resolve(); }
        return new Promise(function (resolve) {
            state.resumeWaiters.push(resolve);
        }).then(function () {
            guard(epoch);
        });
    }

    function releaseGate() {
        var waiters = state.resumeWaiters;
        state.resumeWaiters = [];
        waiters.forEach(function (w) { w(); });
    }

    /** Cancellable, pause-aware sleep. */
    function sleep(ms, epoch) {
        return gate(epoch).then(function () {
            return new Promise(function (resolve, reject) {
                var timer = setTimeout(function () {
                    if (epoch !== state.epoch) { reject(new Cancelled()); return; }
                    resolve();
                }, ms * state.speed);
                track(function () { clearTimeout(timer); reject(new Cancelled()); });
            });
        });
    }

    // =================================================================
    // 2. Talking to the real page inside the iframe
    // =================================================================

    function frameWin() {
        try { return dom.frame.contentWindow; } catch (e) { return null; }
    }

    function frameDoc() {
        try { return dom.frame.contentDocument || dom.frame.contentWindow.document; }
        catch (e) { return null; }
    }

    function absolute(url) {
        return new URL(url, BASE).href;
    }

    /**
     * Where the iframe actually is right now.
     *
     * Deliberately reads contentWindow.location rather than frame.src: the
     * presenter may have navigated by hand in Take control mode, and src
     * still holds the last value we assigned. Using src here was why the
     * old player could "load" a page that was not on screen.
     */
    function liveUrl() {
        var win = frameWin();
        try { return win && win.location ? win.location.href : null; }
        catch (e) { return null; }
    }

    function onceFrameLoad(epoch, timeout, what) {
        return new Promise(function (resolve, reject) {
            var settled = false;
            function done(ok, err) {
                if (settled) { return; }
                settled = true;
                dom.frame.removeEventListener('load', onLoad);
                clearTimeout(timer);
                ok ? resolve() : reject(err);
            }
            function onLoad() {
                if (epoch !== state.epoch) { done(false, new Cancelled()); return; }
                done(true);
            }
            dom.frame.addEventListener('load', onLoad);
            var timer = setTimeout(function () {
                done(false, new StepError(
                    'The page took too long to open.',
                    'The demo server may have stopped. Check that it is still running, then choose Retry step.'
                ));
            }, timeout);
            track(function () { done(false, new Cancelled()); });
            if (what) { setCue(what); }
        });
    }

    function awaitDocReady(epoch) {
        var deadline = Date.now() + TIMEOUT.docReady;
        function check() {
            guard(epoch);
            var doc = frameDoc();
            if (doc && doc.readyState === 'complete' && doc.body) { return Promise.resolve(); }
            if (Date.now() > deadline) {
                throw new StepError(
                    'The page opened but did not finish loading.',
                    'Choose Retry step. If it keeps happening, open the page yourself with Take control.'
                );
            }
            return sleep(120, epoch).then(check);
        }
        return Promise.resolve().then(check);
    }

    /**
     * Put the requested vendor page on screen.
     *
     * Reloads only when the iframe is not already on that URL, but unlike
     * the old player it compares against the live location, so returning
     * from Take control re-loads the page the step actually needs.
     */
    function ensurePage(url, epoch, force) {
        return gate(epoch).then(function () {
            var wanted = absolute(url);
            var here = liveUrl();

            if (!force && here && here.split('#')[0] === wanted.split('#')[0]) {
                return awaitDocReady(epoch);
            }

            // The iframe may already be fetching the page we want. That happens
            // on the very first step, because the shell points the iframe at the
            // dashboard in its own markup and the tour can be started before
            // that finishes. During that window contentWindow.location still
            // reads about:blank, so a naive comparison concludes we are on the
            // wrong page. Reassigning src mid-flight can cancel the in-flight
            // load and leave the tour waiting for an event that never comes.
            // Attaching to the load already running avoids that entirely.
            var pending = dom.frame.getAttribute('src');
            var loadingWhatWeWant = (!here || here === 'about:blank') &&
                pending && absolute(pending).split('#')[0] === wanted.split('#')[0];

            if (loadingWhatWeWant) {
                if (dom.frame.contentDocument &&
                    dom.frame.contentDocument.readyState === 'complete') {
                    return awaitDocReady(epoch);
                }
                return onceFrameLoad(epoch, TIMEOUT.pageLoad, 'Opening the page…')
                    .then(function () {
                        guard(epoch);
                        return awaitDocReady(epoch);
                    });
            }

            var load = onceFrameLoad(epoch, TIMEOUT.pageLoad, 'Opening the page…');
            dom.frame.src = wanted;
            return load.then(function () {
                guard(epoch);
                return awaitDocReady(epoch);
            });
        });
    }

    /**
     * Decide which page a step should be looking at.
     *
     * Most steps name their own URL. A step marked `stay` describes whatever
     * page the previous step's save produced - for example the lead detail
     * screen, whose address contains a generated record id we cannot know in
     * advance. If we are not on that page (because the save was skipped, or
     * the presenter navigated away), fall back to the step's own url so the
     * tour still shows something truthful instead of narrating a blank.
     */
    function resolvePage(step, epoch) {
        if (state.customerPage && ['f11','f12','f13'].indexOf(step.id) !== -1) {
            return ensurePage(state.customerPage, epoch);
        }
        if (state.leadPage && step.id === 'f08') {
            return ensurePage(state.leadPage, epoch);
        }
        if (state.reloadIndustryPage) {
            state.reloadIndustryPage = false;
            return ensurePage(step.url, epoch, true);
        }
        if (!step.stay) { return ensurePage(step.url, epoch, state.tourId === 'full'); }
        var here = liveUrl() || '';
        if (step.stayIfUrlContains && here.indexOf(step.stayIfUrlContains) === -1) {
            return ensurePage(step.url, epoch);
        }
        return gate(epoch).then(function () { return awaitDocReady(epoch); });
    }

    function saveStory(action, epoch) {
        function request(options) {
            var controller=new AbortController();
            var timer=setTimeout(function(){controller.abort();},10000);
            track(function(){controller.abort();clearTimeout(timer);});
            options.signal=controller.signal;
            return fetch(BASE+'vendor/dashboard/story',options).finally(function(){clearTimeout(timer);});
        }
        return gate(epoch).then(function () {
            return request({credentials:'same-origin',cache:'no-store'});
        }).then(function (r) { if(!r.ok || r.redirected) throw new Error('Demo login required.'); return r.json(); })
        .then(function (s) {
            guard(epoch);
            var body = new URLSearchParams({action:action,token:s.token});
            if (action === 'ticket_prepare' && state.customerPage) {
                body.set('customer', new URL(state.customerPage).searchParams.get('id'));
            }
            return request({method:'POST',credentials:'same-origin',
                body:body});
        }).then(function (r) { return r.json().then(function(s){if(!r.ok || !s.ok) throw new Error(s.message || 'Demo save failed.');}); })
        .then(function () { return gate(epoch); });
    }

    /**
     * Wait for an element to exist and be visible.
     *
     * Report tables arrive by AJAX after the page load event, so polling is
     * required. A missing element raises a StepError naming the selector,
     * which the recovery panel shows along with the step's setup link. The
     * old player ignored a missing selector silently, which is how the tour
     * ended up narrating fields nobody could see.
     */
    function awaitElement(selector, epoch, options) {
        options = options || {};
        var timeout = options.timeout || TIMEOUT.element;
        var deadline = Date.now() + timeout;

        function visible(el) {
            if (options.requireVisible === false) { return true; }
            if (!el.offsetParent && el.offsetWidth === 0 && el.offsetHeight === 0) {
                // Fixed-position and collapsed elements report no offsetParent.
                var rect = el.getBoundingClientRect();
                return rect.width > 0 || rect.height > 0;
            }
            return true;
        }

        function check() {
            guard(epoch);
            var doc = frameDoc();
            if (doc) {
                var el = doc.querySelector(selector);
                if (el && visible(el)) {
                    var textReady = !options.expectedText ||
                        (el.textContent || '').indexOf(options.expectedText) !== -1;
                    var rowsReady = !options.minRows ||
                        el.querySelectorAll('tr').length >= options.minRows;
                    if (textReady && rowsReady) { return Promise.resolve(el); }
                }
            }
            if (Date.now() > deadline) {
                if (options.optional) { return Promise.resolve(null); }
                throw new StepError(
                    options.message || 'This part of the screen did not appear.',
                    options.hint || 'The screen may be waiting on data that this demo does not have yet. You can skip this step or take control and look around.'
                );
            }
            return sleep(150, epoch).then(check);
        }
        return Promise.resolve().then(check);
    }

    /** Wait until a <select> has real choices, not just its placeholder. */
    function awaitOptions(selector, epoch, minimum) {
        var need = minimum || 2;
        var deadline = Date.now() + TIMEOUT.options;
        function check() {
            guard(epoch);
            var doc = frameDoc();
            var el = doc && doc.querySelector(selector);
            if (el && el.options && el.options.length >= need) { return Promise.resolve(el); }
            if (Date.now() > deadline) {
                throw new StepError(
                    'A drop-down list on this screen stayed empty.',
                    'That list is filled from another setup screen. Use the button below to open the screen that fills it.'
                );
            }
            return sleep(150, epoch).then(check);
        }
        return Promise.resolve().then(check);
    }

    // =================================================================
    // 3. Spotlight
    // =================================================================

    /**
     * Position the highlight over an element inside the iframe.
     *
     * The spotlight is absolutely positioned inside .tour-stage, so the
     * element rectangle has to be converted from the iframe's viewport into
     * stage coordinates. The old player added the iframe's viewport offset
     * on top of that, which pushed the highlight down by the height of the
     * top bar. Measuring both rectangles and subtracting keeps it correct
     * whatever the surrounding layout does.
     */
    function visibleTargetRect(el) {
        if (!el) { return null; }
        var frameRect = dom.frame.getBoundingClientRect();
        var stageRect = dom.stage.getBoundingClientRect();
        var rect = el.getBoundingClientRect();
        var offsetX = frameRect.left - stageRect.left;
        var offsetY = frameRect.top - stageRect.top;
        var rawTop = offsetY + rect.top;
        var rawLeft = offsetX + rect.left;
        var rawBottom = rawTop + rect.height;
        var rawRight = rawLeft + rect.width;

        // A selector may intentionally name a whole page, long menu or form.
        // Highlight only the visible intersection. Drawing a 1900px ring from
        // a negative top made the cyan box appear detached from the screen.
        var top = Math.max(0, rawTop);
        var left = Math.max(0, rawLeft);
        var bottom = Math.min(dom.stage.clientHeight, rawBottom);
        var right = Math.min(dom.stage.clientWidth, rawRight);
        if (bottom <= top || right <= left) { return null; }

        return { top: top, left: left, width: right - left, height: bottom - top };
    }

    function place(el) {
        if (!el || state.manual) { return; }
        var visible = visibleTargetRect(el);
        if (!visible) { dom.spotlight.style.display = 'none'; return; }
        var pad = 6;

        var top = Math.max(0, visible.top - pad), left = Math.max(0, visible.left - pad);
        dom.spotlight.style.setProperty('--spot-top',top+'px');
        dom.spotlight.style.setProperty('--spot-left',left+'px');
        dom.spotlight.style.top = Math.round(top) + 'px';
        dom.spotlight.style.left = Math.round(left) + 'px';
        dom.spotlight.style.width = Math.round(Math.min(dom.stage.clientWidth, visible.left + visible.width + pad) - left) + 'px';
        dom.spotlight.style.height = Math.round(Math.min(dom.stage.clientHeight, visible.top + visible.height + pad) - top) + 'px';
        dom.spotlight.style.display = 'block';
    }

    var activeTarget = null;
    function dismissPickers(keepFocus) {
        var doc = frameDoc();
        if (!doc || state.manual) return;
        if (!keepFocus && doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
        var jq = doc.defaultView.jQuery;
        if (!jq) return;
        jq('input').each(function () {
            var field = jq(this);
            ['datepicker', 'datetimepicker', 'DateTimePicker', 'daterangepicker'].forEach(function (key) {
                var picker = field.data(key);
                if (picker && typeof picker.hide === 'function') picker.hide();
            });
        });
    }
    function hideSpotlight() {
        activeTarget = null;
        dom.spotlight.style.display = 'none';
    }

    /**
     * Scroll the element into view, wait for the scroll to actually settle,
     * then highlight it and keep the highlight glued to it for as long as
     * the step is active. Waiting for a stable rectangle replaces the old
     * fixed 350 ms guess, which measured long smooth scrolls mid-flight.
     */
    function focusOn(selector, epoch, options) {
        if (!selector) { hideSpotlight(); return Promise.resolve(null); }

        return awaitElement(selector, epoch, options).then(function (el) {
            if (!el) { hideSpotlight(); return null; }
            guard(epoch);
            dismissPickers();
            activeTarget = el;
            var before = el.getBoundingClientRect();
            var block = before.height > dom.frame.clientHeight * 0.8 ? 'start' : 'center';
            var inline = before.width > dom.frame.clientWidth * 0.8 ? 'start' : 'center';
            try { el.scrollIntoView({ behavior: 'smooth', block: block, inline: inline }); }
            catch (e) { try { el.scrollIntoView(); } catch (e2) { /* ancient engine */ } }

            var lastTop = null;
            var stableFrames = 0;
            var deadline = Date.now() + 2500;

            function settle() {
                guard(epoch);
                var bounds = el.getBoundingClientRect();
                var top = [bounds.top, bounds.left, bounds.width, bounds.height].map(Math.round).join(',');
                if (lastTop !== null && top === lastTop) { stableFrames++; }
                else { stableFrames = 0; }
                lastTop = top;
                if (stableFrames >= 3 || Date.now() > deadline) { return Promise.resolve(); }
                return sleep(50, epoch).then(settle);
            }

            return settle().then(function () {
                guard(epoch);
                // Some vendor forms interrupt smooth scrolling before a
                // short field is fully visible, especially on laptop-height
                // screens. Finish that scroll immediately before drawing.
                var rect = el.getBoundingClientRect();
                var frameHeight = dom.frame.clientHeight;
                if (rect.height < frameHeight * 0.8 &&
                    (rect.top < 24 || rect.bottom > frameHeight - 24)) {
                    try { el.scrollIntoView({ behavior: 'auto', block: 'center', inline: inline }); }
                    catch (e) { try { el.scrollIntoView(); } catch (e2) { /* old browser */ } }
                }
                place(el);

                // Follow the element: the page may scroll, the window may be
                // resized, or a validation message may shift the layout.
                var raf = 0;
                function follow() {
                    if (epoch !== state.epoch || activeTarget !== el) { return; }
                    // A scene can change pages while its recording continues.
                    // Never redraw the old page's highlight over the new one.
                    if (!el.isConnected || el.ownerDocument !== frameDoc()) { hideSpotlight(); return; }
                    place(el);
                    raf = requestAnimationFrame(follow);
                }
                raf = requestAnimationFrame(follow);
                track(function () { cancelAnimationFrame(raf); });
                return el;
            });
        });
    }

    // =================================================================
    // 4. Cues - the visible actions
    // =================================================================

    function setCue(text) {
        if (dom.cue) {
            dom.cue.textContent = text || '';
            dom.cue.style.display = text ? 'block' : 'none';
        }
    }

    function fire(el, type, extra) {
        var event;
        if (type === 'keydown' || type === 'keyup' || type === 'keypress') {
            event = new KeyboardEvent(type, { bubbles: true, cancelable: true, key: extra || '' });
        } else if (type === 'click') {
            event = new MouseEvent('click', { bubbles: true, cancelable: true, view: el.ownerDocument.defaultView });
        } else {
            event = new Event(type, { bubbles: true, cancelable: true });
        }
        el.dispatchEvent(event);
    }

    /**
     * Type a value one character at a time, awaiting the pause gate between
     * characters so this can be frozen and continued.
     *
     * Dispatches keydown / input / keyup per character and change + blur at
     * the end. That exact sequence matters on the real pages: the AMC form's
     * name suggestion box listens on keyup, and its service-interval field
     * is recalculated by an inline onchange handler. Setting .value alone
     * would leave the page looking filled in but internally untouched.
     */
    function typeInto(el, value, epoch, characterTimes, targetWindowMs) {
        value = String(value === null || value === undefined ? '' : value);
        try { el.focus({preventScroll:true}); } catch (e) { /* not focusable */ }
        // Date controls open popovers on focus. The guided typing already
        // shows the chosen value, so don't leave a picker over that value.
        dismissPickers(true);
        el.value = '';
        fire(el, 'input');

        var calmDelayMs = 115;
        if (targetWindowMs && targetWindowMs > 0) {
            var computed = Math.round((targetWindowMs * 0.72) / Math.max(1, value.length));
            calmDelayMs = Math.max(95, Math.min(155, computed));
        }

        var i = 0;
        function step() {
            return gate(epoch).then(function () {
                if (i >= value.length) {
                    fire(el, 'change');
                    el.blur();
                    dismissPickers();
                    return null;
                }
                if (characterTimes && characterTimes[i] !== undefined && dom.audio.currentTime < characterTimes[i]) {
                    return sleep(20,epoch).then(step);
                }
                var ch = value.charAt(i++);
                el.value = value.slice(0, i);
                fire(el, 'keydown', ch);
                fire(el, 'input');
                fire(el, 'keyup', ch);
                return sleep(characterTimes ? 20 : (state.segmentTypingMs || calmDelayMs), epoch).then(step);
            });
        }
        return step();
    }

    /** Choose an option by value, or by the text the user would read. */
    function selectOption(el, cue, epoch) {
        var chosen = null;
        var options = Array.prototype.slice.call(el.options || []);

        if (cue.value !== undefined && cue.value !== null) {
            chosen = options.filter(function (o) { return String(o.value) === String(cue.value); })[0] || null;
        }
        if (!chosen && cue.label) {
            var want = String(cue.label).toLowerCase();
            chosen = options.filter(function (o) {
                return o.textContent.trim().toLowerCase().indexOf(want) !== -1;
            })[0] || null;
        }
        // The approved demonstration script can name a record that is not
        // part of an older cloned database. In that case show the exact
        // approved value in this unsaved practice form instead of stopping
        // the entire tour. No database record is created by this fallback.
        if (!chosen && state.tourId !== 'full' && cue.allowDemoValue && cue.label && el.tagName === 'SELECT') {
            chosen = el.ownerDocument.createElement('option');
            chosen.value = '__demo__' + String(cue.label).replace(/\s+/g, '_');
            chosen.textContent = cue.label;
            chosen.setAttribute('data-tour-demo-option', 'true');
            el.appendChild(chosen);
        }
        if (!chosen) {
            throw new StepError(
                'The choice this step needs is not in the list yet.',
                'That list comes from a setup screen. Open it with the button below, add the missing entry, then come back.'
            );
        }

        try { el.focus(); } catch (e) { /* not focusable */ }
        el.value = chosen.value;
        fire(el, 'input');
        fire(el, 'change');   // dependent drop-downs load from this event
        return gate(epoch);
    }

    /**
     * Run one cue. Each kind is small and self-contained on purpose: adding
     * a new kind here is safer than adding a branch inside runStep().
     */
    function runCue(cue, epoch, cueWindowMs) {
        return gate(epoch).then(function () {
            var ledgerKey = cue.id || (cue.kind + ':' + (cue.selector || ''));
            if (state.cueLedger[ledgerKey]) { return null; }   // already done for this step

            if (cue.word) { setCue(local(cue.word)); }

            switch (cue.kind) {

                case 'focus':
                    return focusOn(cue.selector, epoch).then(function () {
                        state.cueLedger[ledgerKey] = true;
                    });

                case 'storySave':
                    return focusOn(cue.selector,epoch).then(function () {
                        return saveStory(cue.value,epoch);
                    }).then(function () {
                        setCue('Saved to your private demo session.');
                        state.cueLedger[ledgerKey]=true;
                    });

                case 'saveForm':
                    return saveTourForm(cue, epoch);

                case 'type':
                    return focusOn(cue.selector, epoch).then(function (el) {
                        if (!el) { return null; }
                        return typeInto(el, cue.value, epoch, cue.characterTimes, cueWindowMs);
                    }).then(function () {
                        state.cueLedger[ledgerKey] = true;
                    });

                case 'date':
                case 'dateTime':
                    return focusOn(cue.selector, epoch).then(function (el) {
                        var date = new Date();
                        var pad = function (n) { return ('0' + n).slice(-2); };
                        var month = cue.kind === 'date' ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][date.getMonth()] : pad(date.getMonth() + 1);
                        var value = pad(date.getDate()) + '-' + month + '-' + date.getFullYear() + (cue.kind === 'dateTime' ? ' 10:00 AM' : '');
                        return typeInto(el, value, epoch);
                    }).then(function () { state.cueLedger[ledgerKey] = true; });

                case 'select':
                    return (cue.allowDemoValue
                        ? focusOn(cue.selector, epoch)
                        : awaitOptions(cue.selector, epoch, cue.minOptions).then(function () {
                            return focusOn(cue.selector, epoch);
                        })).then(function (el) {
                        // Clear server-rendered choices in a dependent list so
                        // the wait observes the new AJAX response, not stale
                        // options that a late response would overwrite.
                        if (cue.awaitOptions) {
                            var dependent = frameDoc() && frameDoc().querySelector(cue.awaitOptions);
                            if (dependent && dependent.tagName === 'SELECT') {
                                dependent.innerHTML = '<option value="">Loading...</option>';
                            }
                        }
                        return selectOption(el, cue, epoch);
                    }).then(function () {
                        // A dependent list (district -> city) loads from the
                        // change event we just fired. Wait for it so the next
                        // step is not looking at an empty box.
                        if (cue.awaitOptions) {
                            return awaitOptions(cue.awaitOptions, epoch, cue.awaitMinOptions || 2);
                        }
                        return null;
                    }).then(function () {
                        state.cueLedger[ledgerKey] = true;
                    });

                case 'click':
                    return focusOn(cue.selector, epoch).then(function (el) {
                        if (!el) { return null; }
                        guard(epoch);
                        el.click();
                        function ready() {
                            guard(epoch);
                            var mobile = frameWin() && frameWin().MIB_MOBILE_DEMO;
                            if (mobile && mobile.pending) return sleep(100,epoch).then(ready);
                            if (mobile && mobile.error) throw new StepError('Demo record could not be saved.',mobile.error);
                            return sleep(450,epoch);
                        }
                        return ready().then(function () {
                            // A radio/checkbox may reveal rows and move itself.
                            // Settle on its new position before describing it.
                            if (el.isConnected && el.ownerDocument === frameDoc()) return focusOn(cue.selector,epoch);
                            hideSpotlight();
                        });
                    }).then(function () {
                        state.cueLedger[ledgerKey] = true;
                    });

                case 'expand':
                    // Open a collapsed section, then wait for its contents.
                    return focusOn(cue.selector, epoch).then(function (el) {
                        if (!el) { return null; }
                        guard(epoch);
                        var doc = frameDoc();
                        var target = cue.target ? doc.querySelector(cue.target) : null;
                        var alreadyOpen = target && target.className.indexOf('in') !== -1;
                        if (!alreadyOpen) { el.click(); }
                        if (!cue.target) { return sleep(400, epoch); }
                        return awaitElement(cue.target + ' input, ' + cue.target + ' select, ' + cue.target + ' a', epoch, {
                            timeout: 6000, optional: true
                        });
                    }).then(function () {
                        state.cueLedger[ledgerKey] = true;
                    });

                case 'navigate':
                    // A mid-sentence page change may take seconds. Do not let
                    // the speaker describe a blank loading frame; the clip is
                    // the cue clock, so pausing it also preserves later timing.
                    var wasPlaying = dom.audio && !dom.audio.paused;
                    if (wasPlaying) { dom.audio.pause(); }
                    hideSpotlight();
                    return ensurePage(cue.selector, epoch).then(function () {
                        return focusOn(cue.target, epoch);
                    }).then(function () {
                        state.cueLedger[ledgerKey] = true;
                        if (wasPlaying && !state.paused && epoch === state.epoch) {
                            var resume = dom.audio.play();
                            if (resume && typeof resume.catch === 'function') {
                                resume.catch(function () {
                                    if (epoch !== state.epoch) { return; }
                                    showError(new StepError(
                                        'The recording could not resume after opening the page.',
                                        'Choose Retry step, or take control and continue by hand.'
                                    ), state.steps[state.index]);
                                });
                            }
                        }
                    });

                default:
                    return null;
            }
        });
    }

    // =================================================================
    // 5. Narration
    // =================================================================

    function local(bundle) {
        if (!bundle) { return ''; }
        if (typeof bundle === 'string') { return bundle; }
        return bundle[state.lang] || bundle.en || '';
    }

    function audioUrl(step) {
        return BASE + 'assets/tour/audio/' + state.lang + '/' + step.id + '.mp3?v=20260930-enquiry';
    }

    function audioCandidates(step) {
        var list = [];
        if (state.tourId === 'short') {
            var clipId = (step.id === 'lead-pipeline' && state.industry === 'pest') ? 'lead-pipeline-pest' : step.id;
            list.push(BASE + 'assets/tour/audio/short-v2/' + state.lang + '/' + clipId + '.mp3');
        }
        list.push(audioUrl(step));
        return list;
    }

    /** Measured sentence playback for the reviewed Marathi/Hindi Full Demo.
     * One chapter recording, sliced at provider character timestamps. The
     * next sentence waits for its screen action and a calm reading pause.
     */
    function narrateSegments(step, epoch) {
        var recording = step.narration[state.lang];
        var audio = dom.audio;
        state.segmentIndex = -1;
        state.segmentPlaying = false;
        state.segmentTypingMs = 65;

        function load() {
            return new Promise(function (resolve, reject) {
                var settled = false;
                var timer = setTimeout(function () { finish(new StepError('The narration did not load.', 'Retry this chapter.')); }, TIMEOUT.pageLoad);
                function finish(error) {
                    if (settled) return;
                    settled = true;
                    clearTimeout(timer);
                    audio.onloadedmetadata = null;
                    audio.onerror = null;
                    if (error) reject(error); else resolve();
                }
                track(function () { finish(new Cancelled()); audio.pause(); state.segmentPlaying = false; });
                audio.onloadedmetadata = function () { finish(); };
                audio.onerror = function () { finish(new StepError('The recorded narration could not play.', 'Retry this chapter. The tour needs its matching recording.')); };
                audio.pause();
                // A complete local Blob supports exact seeking even on PHP's
                // development server or tunnels that do not support Range.
                var controller = new AbortController();
                track(function () { controller.abort(); });
                audio.dataset.recording = absolute(recording.url);
                fetch(absolute(recording.url),{signal:controller.signal}).then(function(response){
                    if(!response.ok)throw new Error('HTTP '+response.status);
                    return response.blob();
                }).then(function(blob){
                    guard(epoch);
                    var url=URL.createObjectURL(blob);
                    track(function(){URL.revokeObjectURL(url);});
                    audio.src=url;
                    audio.load();
                }).catch(function(error){finish(epoch!==state.epoch?new Cancelled():new StepError('The narration did not load.',error.message));});
            });
        }

        function playRange(timing) {
            return gate(epoch).then(function () {
                return new Promise(function (resolve, reject) {
                    var settled = false, raf = 0;
                    function finish(error) {
                        if (settled) return;
                        settled = true;
                        cancelAnimationFrame(raf);
                        if (error || timing.pause) audio.pause();
                        audio.onerror = null;
                        state.segmentPlaying = !audio.paused;
                        state.segmentActive = !audio.paused;
                        if (error) reject(error); else resolve();
                    }
                    track(function () { finish(new Cancelled()); });
                    audio.onerror = function () { finish(new StepError('The recording stopped.', 'Retry the chapter to resume matching audio and actions.')); };
                    // Resume at the exact sample we paused on. Seeking to each
                    // alignment boundary used to skip word endings and repeat sounds.
                    audio.playbackRate = 1 / state.speed;
                    state.segmentActive = true;
                    state.segmentPlaying = false;
                    var attempt = audio.play();
                    if (attempt && attempt.catch) attempt.catch(function () { finish(new StepError('The recording could not play.', 'Press Retry step to try again.')); });
                    function tick() {
                        if (settled) return;
                        if (epoch !== state.epoch) { finish(new Cancelled()); return; }
                        state.segmentPlaying = !audio.seeking && !audio.paused;
                        if (!state.paused && (audio.currentTime >= timing.stop || audio.ended)) { finish(); return; }
                        raf = requestAnimationFrame(tick);
                    }
                    raf = requestAnimationFrame(tick);
                });
            });
        }

        function waitForTime(seconds) {
            return gate(epoch).then(function () {
                if (audio.currentTime >= seconds && !audio.seeking) return;
                return sleep(20,epoch).then(function () { return waitForTime(seconds); });
            });
        }

        function perform(cues, timing) {
            var chain = Promise.resolve();
            cues.forEach(function (cue, index) {
                chain = chain.then(function () {
                    var item = Object.assign({},cue,{id:timing.id+'-'+index});
                    if(item.kind==='type')item.characterTimes=timing.typingTimes;
                    var count = item.kind === 'type' ? String(item.value || '').length : 0;
                    if (count) state.segmentTypingMs = Math.max(45,Math.min(100,(timing.end-timing.at)*1000/count));
                    var log = {id:item.id,segment:timing.id,kind:item.kind,selector:item.selector,startedAt:audio.currentTime,finishedAt:null,duration:audio.duration};
                    state.cueLog.push(log);
                    return runCue(item,epoch).then(function () { log.finishedAt=audio.currentTime; });
                });
            });
            return chain.then(function () { guard(epoch); setCue(''); });
        }

        return load().then(function () {
            return perform(step.narratedSetup || [],{id:'setup',start:0,at:0,end:2});
        }).then(function () {
            var chain = Promise.resolve();
            step.narratedSegments.forEach(function (segment,index) {
                chain = chain.then(function () { return gate(epoch); }).then(function () {
                    guard(epoch);
                    state.segmentIndex=index;
                    renderProgress();
                    var timing=Object.assign({},recording.segments[index]);
                    var next=recording.segments[index+1];
                    timing.pause = !next || typeof timing.pauseAt === 'number';
                    timing.stop = next ? (timing.pause ? timing.pauseAt : timing.end) : audio.duration;
                    dom.caption.textContent=local(segment.text);
                    var cues=segment.actions || [];
                    // Page changes and button responses complete before this
                    // sentence describes their result. Typing follows its value phrase.
                    var typing=cues.some(function(c){return c.kind==='type'||c.kind==='select'||c.kind==='date'||c.kind==='dateTime';});
                    if (!typing) {
                        return perform(cues,timing).then(function(){ return playRange(timing); });
                    }
                    var speech=playRange(timing);
                    var action=waitForTime(timing.at).then(function(){return perform(cues,timing);});
                    return Promise.all([speech,action]);
                }).then(function () { return audio.paused ? sleep(900,epoch) : gate(epoch); });
            });
            return chain;
        }).then(function () {
            guard(epoch);
            state.cueComplete=true;
            state.segmentTypingMs=0;
            state.segmentPlaying=false;
        });
    }

    /**
     * Speak the step and resolve when the narration finishes.
     *
     * Tries the recorded clip first, falls back to the browser voice, and
     * falls back again to a timed read. A single `settled` flag guarantees
     * exactly one outcome per call, which is what stops the double-advance
     * the old player suffered when a missing mp3 fired both onerror and a
     * rejected play() promise.
     */
    function narrate(step, epoch) {
        var text = local(step.text);
        if (!text) { return Promise.resolve(); }

        return gate(epoch).then(function () {
            return new Promise(function (resolve, reject) {
                var settled = false;
                var audio = dom.audio;

                function finish() {
                    if (settled) { return; }
                    settled = true;
                    cleanup();
                    if (epoch !== state.epoch) { reject(new Cancelled()); return; }
                    resolve();
                }
                function abandon() {
                    if (settled) { return; }
                    settled = true;
                    cleanup();
                    reject(new Cancelled());
                }
                function cleanup() {
                    if (audio) {
                        audio.onended = null;
                        audio.onerror = null;
                        try { audio.pause(); } catch (e) { /* already stopped */ }
                    }
                }

                track(function () {
                    abandon();
                    stopSpeech();
                });

                if (!audio) { return timedRead(); }

                var candidates = audioCandidates(step);
                var candidateIdx = 0;

                function tryNextAudio() {
                    if (settled) { return; }
                    if (candidateIdx >= candidates.length) {
                        useBrowserVoice();
                        return;
                    }
                    var url = candidates[candidateIdx++];
                    audio.onended = finish;
                    audio.onerror = tryNextAudio;
                    audio.src = url;
                    audio.dataset.recording = url;
                    // Assign after src: Chromium resets playbackRate to 1 when a
                    // new media resource is selected.
                    audio.playbackRate = 1 / state.speed;

                    var attempt = audio.play();
                    if (attempt && typeof attempt.catch === 'function') {
                        attempt.catch(function (err) {
                            if (settled) { return; }
                            if (err && err.name === 'NotAllowedError') {
                                useBrowserVoice();
                            } else {
                                tryNextAudio();
                            }
                        });
                    }
                }

                tryNextAudio();

                // ---- fallbacks -------------------------------------------

                function useBrowserVoice() {
                    if (settled) { return; }
                    if (state.tourId === 'full') {
                        settled = true;
                        cleanup();
                        reject(new StepError('The recorded narration could not play.',
                            'Retry this chapter. Full Demo needs its matching recording; it will not silently switch to another voice or continue without audio.'));
                        return;
                    }
                    cleanup();
                    if (!('speechSynthesis' in window)) { return timedRead(); }

                    stopSpeech();
                    var spoken = text.replace(/\s*\n+\s*/g, ' ');
                    var utter = new SpeechSynthesisUtterance(spoken);
                    var targetLang = state.lang === 'hi' ? 'hi-IN' : state.lang === 'mr' ? 'mr-IN' : 'en-IN';
                    var langPrefix = targetLang.slice(0, 2);
                    utter.lang = targetLang;
                    try {
                        var voices = window.speechSynthesis.getVoices() || [];
                        var voice = voices.find(function (v) { return (v.lang || '').toLowerCase() === targetLang.toLowerCase(); })
                            || voices.find(function (v) { return (v.lang || '').toLowerCase().indexOf(langPrefix) === 0; });
                        if (voice) { utter.voice = voice; }
                    } catch (e) { /* use default voice */ }
                    utter.rate = Math.max(0.5, Math.min(2, 0.88 / state.speed));
                    utter.onend = function () { if (!speech.cancelling) { finish(); } };
                    utter.onerror = function () { timedRead(); };
                    speech.current = utter;
                    speech.cancelling = false;
                    window.speechSynthesis.speak(utter);

                    // Watchdog. Some engines drop onend entirely, especially
                    // for languages with no installed voice, which used to
                    // stall the tour forever.
                    var budget = estimateMs(spoken) + 12000;
                    var watchdog = setTimeout(function () {
                        if (!settled) { stopSpeech(); finish(); }
                    }, budget);
                    track(function () { clearTimeout(watchdog); });
                }

                function timedRead() {
                    if (settled) { return; }
                    cleanup();
                    var timer = setTimeout(finish, estimateMs(text));
                    track(function () { clearTimeout(timer); });
                }
            });
        });
    }

    var speech = { current: null, cancelling: false };

    /**
     * Stop the browser voice without letting the resulting onend event be
     * mistaken for the narration finishing. Chrome fires onend on cancel().
     */
    function stopSpeech() {
        if (!('speechSynthesis' in window)) { return; }
        speech.cancelling = true;
        try { window.speechSynthesis.cancel(); } catch (e) { /* nothing playing */ }
        speech.current = null;
    }

    function estimateMs(text) {
        // Calm reading speed (~11 chars/sec), floor of 5.5 seconds.
        return Math.max(5500, Math.round(text.length * 90 * state.speed));
    }

    /**
     * Wait until the recording reaches the sentence that describes the
     * visible action. `cue.at` is a 0..1 position in the narration. When a
     * step does not provide one, use a sensible action-specific default.
     * Watching audio.currentTime (rather than a plain timeout) means Pause
     * also pauses the cue clock.
     */
    function waitForCueMoment(step, cue, epoch) {
        var ratio = Number(cue.at !== undefined ? cue.at : step.cueAt);
        if (!isFinite(ratio)) {
            ratio = cue.kind === 'expand' ? 0.72 : 0.60;
        }
        ratio = Math.max(0, Math.min(0.95, ratio));

        var text = local(step.text);
        var fallbackTarget = Math.max(5500, text.length * 90) * ratio;
        var fallbackElapsed = 0;

        function tick() {
            return gate(epoch).then(function () {
                guard(epoch);
                var audio = dom.audio;
                if (audio && isFinite(audio.duration) && audio.duration > 0 && !audio.error) {
                    if (audio.currentTime >= audio.duration * ratio) { return null; }
                } else if (fallbackElapsed >= fallbackTarget) {
                    return null;
                }
                return sleep(50, epoch).then(function () {
                    fallbackElapsed += 50;
                    return tick();
                });
            });
        }
        return tick();
    }

    // =================================================================
    // 6. Step execution
    // =================================================================

    // -----------------------------------------------------------------
    // Demo progress: completion percentage, modules covered, and the
    // highlighted sidebar entry for the screen being demonstrated.
    // -----------------------------------------------------------------

    // Chapters grouped into the product modules a customer recognises.
    // Kept here, not in demo-tour-content.js, because that file is
    // regenerated by tools/build_full_demo_content.js. Unknown step ids
    // fall back to guessModule(), so a new chapter still gets a module.
    var MODULES = [
        { key: 'dashboard',  label: 'Dashboard',  ids: ['f01'] },
        { key: 'masters',    label: 'Masters',    ids: ['f02', 'f03', 'f04', 'f05'] },
        { key: 'leads',      label: 'Leads',      ids: ['f06', 'f07', 'f08', 'f09'] },
        { key: 'customers',  label: 'Customers',  ids: ['f10', 'f11', 'f12', 'f13'] },
        { key: 'employees',  label: 'Employees',  ids: ['f14', 'f15'] },
        { key: 'tickets',    label: 'Tickets',    ids: ['f16', 'f17', 'f18'] },
        { key: 'quotations', label: 'Quotations', ids: ['f19', 'f20'] },
        { key: 'reports',    label: 'Reports',    ids: ['f21', 'f22', 'f23'] }
    ];

    // covered[i] is set once the tour has moved forward past step i (by
    // auto-advance, Next or Skip) or finished on it. Going back with
    // Previous does not un-cover anything: the audience has seen it.
    var progress = { modules: [], covered: {} };

    function guessModule(step) {
        if (step.module) { return step.module; }
        var title = String((step.title && (step.title.en || step.title)) || '').toLowerCase();
        var url = String(step.url || '').toLowerCase();
        var rules = [
            ['masters', /^master|\/masters\//], ['leads', /^lead|\/leads\//],
            ['customers', /^customer|\/customers\/(add|view)_customer/],
            ['employees', /^employee|\/admin\/(add|view)_employee|employee_report/],
            ['tickets', /ticket/], ['quotations', /quotation/],
            ['reports', /report|analysis/], ['dashboard', /dashboard/]
        ];
        for (var i = 0; i < rules.length; i++) {
            if (rules[i][1].test(title) || rules[i][1].test(url)) {
                for (var j = 0; j < MODULES.length; j++) {
                    if (MODULES[j].key === rules[i][0]) { return MODULES[j]; }
                }
            }
        }
        return { key: 'other', label: 'Other' };
    }

    function buildModules() {
        var byId = {}, seen = {};
        MODULES.forEach(function (m) { m.ids.forEach(function (id) { byId[id] = m; }); });
        progress.modules = [];
        state.steps.forEach(function (step, index) {
            var def = byId[step.id] || guessModule(step);
            var entry = seen[def.key];
            if (!entry) {
                entry = seen[def.key] = { key: def.key, label: def.label, steps: [] };
                progress.modules.push(entry);
            }
            entry.steps.push(index);
        });
        if (!dom.modules) { return; }
        dom.modules.textContent = '';
        progress.modules.forEach(function (m) {
            var li = document.createElement('li');
            li.setAttribute('data-module', m.key);
            var dot = document.createElement('span');
            dot.className = 'tour-module-dot';
            dot.setAttribute('aria-hidden', 'true');
            var name = document.createElement('span');
            name.className = 'tour-module-name';
            name.textContent = m.label;
            var count = document.createElement('span');
            count.className = 'tour-module-count';
            li.appendChild(dot);
            li.appendChild(name);
            li.appendChild(count);
            dom.modules.appendChild(li);
            m.el = li;
            m.count = count;
        });
    }

    function markCovered(index) {
        if (index >= 0 && index < state.steps.length) { progress.covered[index] = true; }
    }

    function resetProgress() {
        progress.covered = {};
        renderProgress();
    }

    /** Whole covered steps, plus the finished sentences of the current one. */
    function percentComplete() {
        var total = state.steps.length;
        if (!total) { return 0; }
        var done = Object.keys(progress.covered).length;
        var step = state.steps[state.index];
        if (state.started && step && !progress.covered[state.index]) {
            var segments = step.narratedSegments;
            if (segments && segments.length && state.segmentIndex > 0) {
                done += Math.min(state.segmentIndex / segments.length, 0.99);
            }
        }
        return Math.max(0, Math.min(100, Math.floor(done / total * 100)));
    }

    function renderProgress() {
        var pct = percentComplete();
        dom.progressBar.style.width = pct + '%';
        if (dom.percent) { dom.percent.textContent = pct + '%'; }
        var currentEl = null;
        progress.modules.forEach(function (m) {
            if (!m.el) { return; }
            var done = m.steps.filter(function (i) { return progress.covered[i]; }).length;
            var complete = done === m.steps.length;
            var current = state.started && state.phase !== 'finished' && m.steps.indexOf(state.index) !== -1;
            m.el.classList.toggle('is-done', complete);
            m.el.classList.toggle('is-current', current);
            m.count.textContent = m.steps.length > 1 && !complete ? done + '/' + m.steps.length : '';
            m.el.title = m.label + ': ' + (complete ? 'completed' : current ? 'being demonstrated now' : done ? done + ' of ' + m.steps.length + ' sections covered' : 'not covered yet');
            if (current) { currentEl = m.el; }
        });
        // Keep the active chip in view when the row scrolls on narrow screens.
        var strip = dom.modules;
        if (currentEl && strip && strip.scrollWidth > strip.clientWidth) {
            strip.scrollLeft = currentEl.offsetLeft - (strip.clientWidth - currentEl.offsetWidth) / 2;
        }
    }

    // --- Sidebar highlight inside the real page ----------------------

    var ACRONYMS = { amc: 'AMC', ots: 'OTS', gst: 'GST', roi: 'ROI', faq: 'FAQ', sms: 'SMS' };

    function humanize(slug) {
        return slug.split('_').map(function (w) {
            return ACRONYMS[w] || (w.charAt(0).toUpperCase() + w.slice(1));
        }).join(' ');
    }

    /** "vendor/masters/add_amc" style path of a URL, relative to BASE. */
    function appPath(href) {
        try {
            var url = new URL(href, BASE);
            if (url.protocol !== 'http:' && url.protocol !== 'https:') { return null; }
            var basePath = new URL(BASE, window.location.href).pathname;
            var path = url.pathname;
            if (path.indexOf(basePath) === 0) { path = path.slice(basePath.length); }
            return path.replace(/^\/+|\/+$/g, '');
        } catch (e) { return null; }
    }

    // Styles for the tour marker only. Injected into the real page because
    // the sidebar lives there; every rule is scoped to a mib-tour-* class,
    // so the normal application never shows any of it.
    var NAV_STYLE =
        '.page-sidebar-menu li.nav-item.mib-tour-current > a.nav-link{' +
            'background:linear-gradient(90deg,#2563eb,#1d9bd8)!important;color:#fff!important;font-weight:600!important;' +
            'border-radius:10px;transform:none!important;' +
            'box-shadow:0 0 0 2px #32c8d9,0 6px 16px rgba(37,99,235,.35)!important;animation:mibTourPulse 1.6s ease-in-out 3}' +
        '.page-sidebar-menu li.nav-item.mib-tour-current > a.nav-link i,' +
        '.page-sidebar-menu li.nav-item.mib-tour-current > a.nav-link .title{color:#fff!important;background:transparent!important}' +
        '.page-sidebar-menu > li.nav-item.mib-tour-group > a.nav-link{background:#eef2ff!important;color:#2563eb!important;font-weight:600}' +
        '.page-sidebar-menu > li.nav-item.mib-tour-group > a.nav-link .title{color:#2563eb!important}' +
        '.mib-tour-screen{display:block;width:fit-content;margin:5px 0 1px 26px;padding:2px 9px;border-radius:10px;' +
            'background:rgba(255,255,255,.25);color:#fff;font-size:11px;font-weight:600;white-space:normal}' +
        '.mib-tour-screen:before{content:"\\25B8  "}' +
        '@media (min-width:992px){.page-sidebar.mib-tour-pinned{position:fixed!important;float:none!important;' +
            'margin:0!important;overflow-y:auto!important;overflow-x:hidden!important;z-index:5;scrollbar-width:thin}}' +
        '@keyframes mibTourPulse{0%,100%{box-shadow:0 0 0 2px #32c8d9,0 6px 16px rgba(37,99,235,.35)}' +
            '50%{box-shadow:0 0 0 6px rgba(50,200,217,.45),0 6px 16px rgba(37,99,235,.35)}}';

    function textOf(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }

    /**
     * Mark the sidebar entry for the page on screen and open its group.
     * Add/edit/view pages have no menu entry of their own, so they map to
     * their module's report entry (add_amc -> amc_report) and the screen
     * name is shown beneath it, e.g. Masters > AMC Master > Add New AMC.
     */
    function markSidebar(doc, path) {
        var menu = doc.querySelector('.page-sidebar-menu');
        if (!menu) { return null; }
        var route = path.replace(/^vendor\//, '');
        var candidates = [route], screen = '';
        var parts = route.split('/');
        var action = parts.length === 2 && /^(add|edit|view)_(.+)$/.exec(parts[1]);
        if (action) {
            candidates.push(parts[0] + '/' + action[2] + '_report');
            screen = action[1] === 'add' ? 'Add New ' + humanize(action[2])
                : action[1] === 'edit' ? 'Edit ' + humanize(action[2])
                : humanize(action[2]) + ' Details';
        }

        var links = Array.prototype.slice.call(menu.querySelectorAll('a.nav-link[href]'));
        var link = null;
        for (var c = 0; c < candidates.length && !link; c++) {
            for (var i = 0; i < links.length; i++) {
                var p = appPath(links[i].getAttribute('href'));
                if (p !== null && p.replace(/^vendor\//, '') === candidates[c]) { link = links[i]; break; }
            }
        }
        if (!link) { return null; }

        if (!doc.getElementById('mib-tour-nav-style')) {
            var style = doc.createElement('style');
            style.id = 'mib-tour-nav-style';
            style.textContent = NAV_STYLE;
            (doc.head || doc.documentElement).appendChild(style);
        }

        var item = link.closest('li.nav-item');
        var trail = [];
        if (!item) { return null; }
        item.classList.add('active', 'mib-tour-current');
        var sub = item.parentElement;
        var group = sub && sub.closest && sub.closest('li.nav-item');
        if (group && group !== item) {
            group.classList.add('active', 'open', 'mib-tour-group');
            sub.classList.add('open');
            sub.style.display = 'block';
            var toggle = group.querySelector('a.nav-toggle');
            var arrow = toggle && toggle.querySelector('.arrow');
            if (arrow) { arrow.classList.add('open'); }
            trail.push(textOf(toggle && toggle.querySelector('.title')));
        }
        trail.push(textOf(link.querySelector('.title')) || textOf(link));
        if (screen) {
            var tag = doc.createElement('span');
            tag.className = 'mib-tour-screen';
            tag.textContent = screen;
            link.appendChild(tag);
            trail.push(screen);
        }
        pinSidebar(doc, item);
        return trail.filter(Boolean);
    }

    /**
     * Keep the highlighted entry on screen while the tour scrolls the page.
     *
     * The vendor sidebar normally scrolls away with the page, and the menu
     * is taller than the stage, so lower modules (Employee, Reports) would
     * be highlighted out of sight. On desktop widths the sidebar is pinned
     * in place - Metronic's own "fixed sidebar" layout - and scrolled within
     * itself to centre the entry. The content column already reserves the
     * sidebar's width, so nothing on the page moves. Phone widths keep the
     * collapsed menu; the player's "You are here" line covers those.
     */
    function pinSidebar(doc, item) {
        var win = doc.defaultView;
        var bar = doc.querySelector('.page-sidebar');
        if (!win || !bar || win.innerWidth < 992) { return; }
        if (!bar.classList.contains('mib-tour-pinned')) {
            var scrollY = win.pageYOffset || 0;
            var rect = bar.getBoundingClientRect();
            var header = doc.querySelector('.page-header');
            var footer = doc.querySelector('.page-footer');
            var headerBottom = header ? header.getBoundingClientRect().bottom : 0;
            var top = Math.max(headerBottom + 8, rect.top + scrollY);
            bar.style.top = Math.min(top, headerBottom + 24) + 'px';
            bar.style.left = rect.left + 'px';
            bar.style.width = rect.width + 'px';
            bar.style.bottom = ((footer ? footer.offsetHeight : 0) + 8) + 'px';
            bar.classList.add('mib-tour-pinned');
        }
        var barRect = bar.getBoundingClientRect();
        var itemRect = item.getBoundingClientRect();
        bar.scrollTop += (itemRect.top - barRect.top) - (barRect.height - itemRect.height) / 2;
    }

    function renderLocation(trail) {
        if (!dom.location) { return; }
        var text = trail && trail.length ? 'You are here: ' + trail.join(' \u203A ') : '';
        dom.location.textContent = text;
        dom.location.title = text;
        dom.location.classList.toggle('is-visible', !!text);
    }

    /** Runs on every iframe load, including pages opened in Take control. */
    function onFrameLoaded() {
        try {
            var doc = frameDoc();
            if (!doc || !doc.body) { renderLocation(null); return; }
            var path = appPath(doc.location.href) || '';
            var trail = markSidebar(doc, path);
            if (!trail && /^assets\/demo-mobile\//.test(path)) { trail = ['MI-BTrack mobile app']; }
            state.location = trail || [];
            renderLocation(trail);
        } catch (e) {
            // Never let the marker break the tour itself.
            renderLocation(null);
        }
    }

    function renderChrome(step) {
        var total = state.steps.length;
        dom.counter.textContent = 'Step ' + (state.index + 1) + ' of ' + total;
        renderProgress();
        dom.chapter.textContent = local(step.chapter);
        dom.title.textContent = local(step.title);
        dom.caption.textContent = local(!step.readAlong && step.narration && step.narration[state.lang] && step.narratedSegments ? step.narratedSegments[0].text : step.text);
        dom.prev.disabled = state.index === 0;
        dom.next.disabled = state.index >= total - 1;
        dom.modeLabel.textContent = state.tourId === 'short' ? 'Short Demo' : 'Full Demo';
        if (dom.topic) { dom.topic.value = step.id; }
        if (dom.overview) { dom.overview.hidden = !state.started || !window.MIB_FEATURE_INTROS || !window.MIB_FEATURE_INTROS.has(step.id, state.tourId); }
        hideError();
    }

    /** The overview finishes before page preparation, typing or recorded speech starts. */
    function featureIntro(step, epoch, options) {
        if (options.skipIntro || !window.MIB_FEATURE_INTROS) { return Promise.resolve(); }
        var preview = window.MIB_FEATURE_INTROS.show({
            id: step.id, mode: state.tourId, lang: state.lang,
            isPaused: function () { return state.paused; },
            onContinue: resume
        });
        if (!preview) { return Promise.resolve(); }
        setPhase('intro');
        dom.caption.textContent = preview.summary;
        dom.status.textContent = 'Feature preview. Explore a stage or continue to the real screen.';
        track(preview.cancel);
        return preview.finished.then(function () {
            guard(epoch);
            renderChrome(step);
        });
    }

    /**
     * Run the step at state.index.
     *
     * options.skipCues - legacy Short Demo narration-only replay. Full Demo
     * reopens the chapter and repeats its unsaved actions alongside the audio.
     */
    function runStep(options) {
        options = options || {};
        state.epoch++;
        var epoch = state.epoch;

        disposeStep();
        stopSpeech();
        hideSpotlight();
        setCue('');
        if (!options.keepLedger) { state.cueLedger = {}; }
        state.cueLog = [];

        var step = industryStep(state.steps[state.index]);
        if (!step) { return; }
        renderChrome(step);
        state.lastError = null;
        state.cueComplete = !(state.tourId === 'full' && step.narration && step.narration[state.lang]) && (!step.cue || !!options.skipCues);
        setPhase('loading');

        var chain = featureIntro(step, epoch, options)
            .then(function () {
                guard(epoch);
                setPhase('loading');
                dom.status.textContent = 'Playing. You can pause or take control at any time.';
                return step.prepare ? saveStory(step.prepare, epoch) : Promise.resolve();
            })
            .then(function () { return resolvePage(step, epoch); })
            .then(function () {
                setCue('');
                if (epoch === state.epoch) { setPhase('cueing'); }
                return focusOn(step.selector, epoch, {
                    optional: !!step.optional,
                    expectedText: step.expectedText,
                    minRows: step.minRows,
                    message: step.missingMessage,
                    hint: step.missingHint
                });
            });

        chain.then(function () {
                guard(epoch);
                setCue('');
                setPhase('narrating');
                if (state.tourId === 'full' && step.narration && step.narration[state.lang]) {
                    return narrateSegments(step,epoch);
                }
                var narration = narrate(step, epoch);

                // Run the on-screen action while the recording is speaking
                // about it. The main caption stays visible throughout, and
                // cue.word gives a short live status directly below it.
                var action = Promise.resolve();
                if (!options.skipCues && step.cue) {
                    var cues = Array.isArray(step.cue) ? step.cue : [step.cue];
                    cues.forEach(function (cue, cueIndex) {
                        var syncedCue = (cue.at !== undefined)
                            ? cue
                            : Object.assign({}, cue, { at: 0.08 + (cueIndex / Math.max(1, cues.length)) * 0.70 });
                        action = action.then(function () {
                            return waitForCueMoment(step, syncedCue, epoch);
                        }).then(function () {
                            var audio = dom.audio;
                            var hasDur = audio && isFinite(audio.duration) && audio.duration > 0;
                            var cueWindowMs = hasDur ? Math.round((audio.duration * 1000 * 0.72) / Math.max(1, cues.length)) : 0;
                            var record = {
                                id: cue.id,
                                at: syncedCue.at,
                                startedAt: audio ? audio.currentTime : 0,
                                duration: audio ? audio.duration : 0,
                                finishedAt: null
                            };
                            state.cueLog.push(record);
                            return runCue(cue, epoch, cueWindowMs).then(function () {
                                record.finishedAt = audio ? audio.currentTime : 0;
                            });
                        });
                    });
                    action = action.then(function () {
                        guard(epoch);
                        state.cueComplete = true;
                    });
                }

                return Promise.all([narration, action]);
            })
            // Give a completed save time to remain visible even if the clip
            // ended while the server was responding. Pause still freezes here.
            .then(function () { return sleep(900, epoch); })
            .then(function () { return gate(epoch); })
            .then(function () { return showTopicSummary(step, epoch); })
            .then(function () {
                guard(epoch);
                if (state.index < state.steps.length - 1) { goTo(state.index + 1); }
                else { finishTour(); }
            })
            .catch(function (err) {
                if (!err || err.cancelled) { return; }          // normal transition
                if (err.stepError) { showError(err, step); return; }
                showError(new StepError(
                    'Something unexpected happened on this step.',
                    'You can retry it, skip it, or take control and continue by hand. Technical detail: ' + (err.message || err)
                ), step);
            });
    }

    function goTo(index) {
        if (index < 0 || index >= state.steps.length) { return; }
        if (index > state.index) { markCovered(state.index); }
        state.index = index;
        runStep();
    }

    function showTopicSummary(step, epoch) {
        var profile = (window.MIB_INDUSTRIES || {})[state.industry];
        var content = (window.MIB_TOPIC_SUMMARIES || {})[step.id];
        var panel = document.getElementById('tour-summary');
        if (state.tourId !== 'short' || !profile || !content || !panel) { return Promise.resolve(); }
        guard(epoch);
        var langIndex = {en: 0, hi: 1, mr: 2}[state.lang] || 0;
        var next = document.getElementById('tour-summary-next');
        var finalStep = state.index === state.steps.length - 1;
        var titleText = ['Why this matters', 'यह क्यों ज़रूरी है', 'हे का महत्त्वाचे आहे'][langIndex];
        var bodyText = content[langIndex].replace(/\{(\w+)\}/g, function (_, key) { return profile[key]; });
        var btnLabel = (finalStep ? ['Finish demo', 'डेमो पूरा करें', 'डेमो पूर्ण करा'] : ['Continue', 'आगे बढ़ें', 'पुढे चला'])[langIndex];
        document.getElementById('tour-summary-title').textContent = titleText;
        document.getElementById('tour-summary-text').textContent = bodyText;
        next.textContent = btnLabel;
        hideSpotlight();
        panel.hidden = false;
        dom.status.textContent = titleText;
        setPhase('summary');
        next.focus({preventScroll: true});

        var audio = dom.audio;
        var summaryUrl = BASE + 'assets/tour/audio/short-v2/summary/' + state.lang + '/' + step.id + '.mp3';

        return new Promise(function (resolve, reject) {
            var settled = false;
            var countdownTimer = null;

            function stopSummaryAudio() {
                if (audio) {
                    audio.onended = null;
                    audio.onerror = null;
                    try { audio.pause(); } catch (e) { /* already stopped */ }
                }
                stopSpeech();
            }

            function finish(cancelled) {
                if (settled) { return; }
                settled = true;
                if (countdownTimer) { clearTimeout(countdownTimer); countdownTimer = null; }
                stopSummaryAudio();
                panel.hidden = true;
                next.onclick = null;
                if (cancelled || epoch !== state.epoch) { reject(new Cancelled()); return; }
                resolve();
            }

            track(function () { finish(true); });

            next.onclick = function () {
                state.paused = false;
                dom.play.textContent = 'Pause';
                finish(false);
            };

            function waitBeforeAdvance() {
                if (settled) { return; }
                var remaining = 3;
                function tick() {
                    if (settled || epoch !== state.epoch) { return; }
                    if (state.paused) {
                        countdownTimer = setTimeout(tick, 150);
                        return;
                    }
                    if (remaining <= 0) {
                        finish(false);
                        return;
                    }
                    dom.status.textContent = btnLabel + ' in ' + remaining + 's…';
                    remaining--;
                    countdownTimer = setTimeout(tick, Math.round(1000 * state.speed));
                }
                tick();
            }

            function fallbackSpeak() {
                if (settled) { return; }
                if (!('speechSynthesis' in window)) { waitBeforeAdvance(); return; }
                stopSpeech();
                var utter = new SpeechSynthesisUtterance(titleText + '. ' + bodyText);
                var targetLang = state.lang === 'hi' ? 'hi-IN' : state.lang === 'mr' ? 'mr-IN' : 'en-IN';
                utter.lang = targetLang;
                utter.rate = Math.max(0.5, Math.min(2, 0.88 / state.speed));
                utter.onend = function () { if (!speech.cancelling) { waitBeforeAdvance(); } };
                utter.onerror = function () { waitBeforeAdvance(); };
                speech.current = utter;
                speech.cancelling = false;
                window.speechSynthesis.speak(utter);
                var budget = estimateMs(titleText + ' ' + bodyText) + 10000;
                var wd = setTimeout(function () { if (!settled) { stopSpeech(); waitBeforeAdvance(); } }, budget);
                track(function () { clearTimeout(wd); });
            }

            if (!audio) { fallbackSpeak(); return; }
            audio.onended = waitBeforeAdvance;
            audio.onerror = fallbackSpeak;
            audio.src = summaryUrl;
            audio.dataset.recording = summaryUrl;
            audio.playbackRate = 1 / state.speed;
            var attempt = audio.play();
            if (attempt && typeof attempt.catch === 'function') {
                attempt.catch(function () { fallbackSpeak(); });
            }
        });
    }

    function finishTour() {
        setCue('');
        markCovered(state.index);
        setPhase('finished');
        dom.status.textContent = 'Tour complete. Use Replay to watch it again, or Take control to explore.';
        dom.play.textContent = 'Replay';
        state.paused = true;
    }

    // =================================================================
    // 7. Recovery panel
    // =================================================================

    function showError(err, step) {
        state.epoch++;
        disposeStep();
        try { dom.audio.pause(); } catch (e) { /* no recording */ }
        stopSpeech();
        hideSpotlight();
        setCue('');
        state.paused = true;
        state.lastError = { message: err.message, hint: err.hint, step: step && step.id };
        setPhase('error');
        dom.play.textContent = 'Resume';

        dom.errorTitle.textContent = err.message;
        dom.errorText.textContent = err.hint || '';
        dom.error.style.display = 'block';

        if (step && step.setup && step.setup.path) {
            dom.setup.style.display = 'inline-block';
            dom.setup.textContent = local(step.setup.label) || 'Open the setup screen';
            dom.setup.onclick = function () {
                dom.frame.src = absolute(step.setup.path);
                enterManual(true);
            };
        } else {
            dom.setup.style.display = 'none';
        }
    }

    function hideError() {
        dom.error.style.display = 'none';
    }

    // =================================================================
    // 8. Controls
    // =================================================================

    function pause() {
        state.paused = true;
        dom.play.textContent = 'Resume';
        try { dom.audio.pause(); } catch (e) { /* nothing playing */ }
        if ('speechSynthesis' in window) {
            try { window.speechSynthesis.pause(); } catch (e) { /* no voice active */ }
        }
        dom.status.textContent = 'Paused. Nothing is moving until you press Resume.';
    }

    function resume() {
        if (state.phase === 'error') {
            state.paused = false;
            runStep();
            return;
        }
        if (state.index >= state.steps.length - 1 && dom.play.textContent === 'Replay') {
            progress.covered = {};   // a fresh run of the demo starts at 0%
            state.index = 0;
            state.paused = false;
            dom.play.textContent = 'Pause';
            runStep();
            return;
        }
        state.paused = false;
        dom.play.textContent = 'Pause';
        dom.status.textContent = 'Playing.';
        var segmented = state.steps[state.index] && state.steps[state.index].narration && state.steps[state.index].narration[state.lang];
        if (state.phase === 'narrating' && (!segmented || state.segmentActive)) {
            try {
                var playing = dom.audio.play();
                if (playing && playing.catch) { playing.catch(function () {}); }
            } catch (e) { /* fallback voice in use */ }
        }
        if ('speechSynthesis' in window) {
            try { window.speechSynthesis.resume(); } catch (e) { /* no voice active */ }
        }
        releaseGate();   // let the frozen typing / sleep continue where it was
    }

    function enterManual(on) {
        state.manual = on;
        dom.stage.classList.toggle('manual', on);
        dom.control.textContent = on ? 'Return to tour' : 'Take control';
        if (on) {
            if (state.phase === 'intro') {
                state.epoch++;
                disposeStep();
                renderChrome(state.steps[state.index]);
                setPhase('manual');
                // The intro appears before the chapter page is loaded. Hand
                // control to that page, rather than the previous chapter.
                dom.frame.src = absolute(state.steps[state.index].url);
            }
            hideSpotlight();
            pause();
            dom.status.textContent = 'You are driving. The tour will not touch the screen until you return.';
        } else {
            hideError();
            state.paused = false;
            dom.play.textContent = 'Pause';
            // Full Demo restarts its unsaved practice scene and narration.
            runStep(state.tourId === 'full' ? { skipIntro: true } : { skipCues: true, skipIntro: true });
        }
    }

    dom.next.onclick = function () {
        if (state.index < state.steps.length - 1) {
            state.paused = false;
            dom.play.textContent = 'Pause';
            goTo(state.index + 1);
        }
    };

    dom.prev.onclick = function () {
        if (state.index > 0) {
            state.paused = false;
            dom.play.textContent = 'Pause';
            // Repeat Full Demo visuals too, so the old filled form cannot
            // stay on screen while its introduction starts again.
            state.index--;
            runStep(state.tourId === 'full' ? {} : { skipCues: true });
        }
    };

    dom.play.onclick = function () { state.paused ? resume() : pause(); };

    dom.control.onclick = function () { enterManual(!state.manual); };

    dom.replay.onclick = function () {
        state.paused = false;
        dom.play.textContent = 'Pause';
        runStep(state.tourId === 'full' ? { skipIntro: true } : { skipCues: true, skipIntro: true });
    };

    if (dom.overview) {
        dom.overview.onclick = function () {
            if (!state.started || state.manual) { return; }
            state.paused = false;
            dom.play.textContent = 'Pause';
            runStep();
        };
    }

    if (dom.language) {
        dom.language.value = state.lang;
        dom.language.onchange = function () {
            var wasIntro = state.phase === 'intro';
            state.lang = this.value;
            document.body.setAttribute('data-lang', state.lang);
            document.documentElement.lang = state.lang;
            fillTopics();
            if (!state.started) { renderChrome(state.steps[state.index]); return; }
            runStep(state.tourId === 'full' ? { skipIntro: !wasIntro } : { skipCues: true, keepLedger: true, skipIntro: !wasIntro });
        };
    }

    if (dom.speed) {
        dom.speed.onchange = function () {
            state.speed = SPEED[this.value] || 1;
            if (dom.audio) { dom.audio.playbackRate = Number(this.value) || 1; }
            dom.status.textContent = 'Playback speed set to ' + this.value + '×.';
        };
    }

    dom.retry.onclick = function () {
        hideError();
        state.paused = false;
        dom.play.textContent = 'Pause';
        runStep(state.tourId === 'full' ? { skipIntro: true } : { keepLedger: true, skipIntro: true });
    };

    dom.skip.onclick = function () {
        hideError();
        state.paused = false;
        dom.play.textContent = 'Pause';
        if (state.index < state.steps.length - 1) { goTo(state.index + 1); }
        else { finishTour(); }
    };

    dom.errorManual.onclick = function () { hideError(); enterManual(true); };

    /**
     * Clear every record created in this private demo session.
     *
     * Deliberately worded as "all demo records", because that is what it
     * does: it empties the whole session overlay, including anything a
     * trainee created outside the tour. The old wording promised to reset
     * only the tour's own changes, which was not true.
     */
    dom.reset.onclick = function () {
        var warning = 'Clear ALL records created in this private demo session?\n\n' +
            'This removes every lead, plan, customer and payment added in this browser ' +
            'session - including anything you created yourself outside the tour. ' +
            'The built-in sample data is not affected.';
        if (!window.confirm(warning)) { return; }

        var form = new FormData();
        form.append('action', 'reset');
        fetch(BASE + 'vendor/dashboard/tour_action', {
            method: 'POST', body: form, credentials: 'same-origin'
        }).then(function (response) {
            if (!response.ok) { throw new Error('HTTP ' + response.status); }
            return response.json();
        }).then(function (payload) {
            if (!payload || payload.ok !== true) { throw new Error(payload && payload.message); }
            dom.status.textContent = 'Demo records cleared. Starting again from step one.';
            progress.covered = {};
            state.index = 0;
            runStep();
        }).catch(function (err) {
            dom.status.textContent = 'Could not clear the demo records: ' + (err.message || err) +
                '. Nothing was changed.';
        });
    };

    // =================================================================
    // 9. Start
    // =================================================================

    /**
     * The tour waits for a real click before it begins.
     *
     * Browsers block audio that starts without a user gesture, so an
     * autoplaying tour was silent for its own first step. Requiring Start
     * also gives the presenter a moment to get the room's attention.
     */
    function start(index) {
        if (state.started) { return; }
        if (Number.isInteger(index)) { state.index = index; }
        state.started = true;
        dom.start.style.display = 'none';
        state.paused = false;
        dom.play.textContent = 'Pause';
        dom.status.textContent = 'Playing. You can pause or take control at any time.';
        runStep();
    }

    dom.startBtn.onclick = start;

    function fillTopics() {
        if (!dom.topic) { return; }
        dom.topic.options.length = 1;
        state.steps.forEach(function (step, index) {
            dom.topic.add(new Option((index + 1) + '. ' + local(step.title), step.id));
        });
        dom.topic.value = state.started ? state.steps[state.index].id : '';
    }

    function startTopic(id) {
        var index = state.steps.findIndex(function (step) { return step.id === id; });
        if (index < 0) { return; }
        if (!state.started) { start(index); return; }
        state.index = index;
        state.manual = false;
        state.paused = false;
        dom.stage.classList.remove('manual');
        dom.control.textContent = 'Take control';
        dom.play.textContent = 'Pause';
        runStep();
    }

    function industryStep(step) {
        var key = state.industry;
        var profile = (window.MIB_INDUSTRIES || {})[key];
        if (!profile || !step) { return step; }
        var plan = profile.plan;
        if (step.id === 'f02' && !profile.product) { return step; }
        var guidance = {
            f01: [`1. Start on the dashboard.\n2. Check due visits, renewals, and pending payments from customers like ${profile.customer}.\n3. Open any reminder card to jump straight to that work.`, `1. डैशबोर्ड से शुरुआत करें।\n2. ${profile.customer} जैसी विज़िट, भुगतान और नवीनीकरण देखें।\n3. किसी भी कार्ड पर क्लिक कर सीधे काम खोलें।`, `१. डॅशबोर्डवरून सुरुवात करा.\n२. ${profile.customer} सारख्या भेटी, देयके व नूतनीकरण पाहा.\n३. कोणत्याही कार्डवर क्लिक करून थेट काम उघडा.`],
            f06: [`1. Record ${profile.lead}’s enquiry and its source.\n2. Enquiry details: ${profile.request}\n3. Submit to track every lead in one place.`, `1. ${profile.lead} की पूछताछ और उसका स्रोत दर्ज करें।\n2. विवरण लिखें ताकि टीम को पूरा संदर्भ मिले।\n3. सेव करें ताकि सभी लीड एक जगह रहें।`, `१. ${profile.lead} ची चौकशी आणि स्रोत नोंदवा.\n२. कामाचा तपशील लिहा.\n३. सेव्ह केल्यावर सर्व लीड्स एकाच ठिकाणी दिसतात.`],
            f08: [`1. Open the enquiry from ${profile.lead}.\n2. Record the next action and follow-up date.\n3. Today’s follow-ups automatically appear on the dashboard.`, `1. ${profile.lead} की पूछताछ खोलें।\n2. अगला कदम और फ़ॉलो-अप तारीख दर्ज करें।\n3. आज के फ़ॉलो-अप डैशबोर्ड पर अपने आप दिखते हैं।`, `१. ${profile.lead} ची चौकशी उघडा.\n२. पुढील कृती व पाठपुराव्याची तारीख नोंदवा.\n३. आजचे पाठपुरावे डॅशबोर्डवर आपोआप दिसतात.`],
            'lead-pipeline': [
                key === 'pest'
                    ? '1. Track leads across Site Survey → Inspection Report → Quotation Sent → Approval.\n2. Separate small 1/2/3 BHK jobs from bungalow, restaurant, warehouse, and factory surveys.\n3. Customize stage names anytime in Masters → Pipeline Stages.'
                    : '1. Track every lead visually across each stage.\n2. Drag or update a card as work moves from enquiry to approval.\n3. Customize stage names anytime in Masters → Pipeline Stages.',
                key === 'pest'
                    ? '1. लीड को Site Survey → Inspection Report → Quotation Sent → Approval में देखें।\n2. छोटे फ्लैट बनाम बंगला, रेस्तरां, वेयरहाउस और फ़ैक्टरी सर्वे अलग ट्रैक करें।\n3. Masters → Pipeline Stages से चरण बदलें।'
                    : '1. हर लीड को हर चरण में एक बोर्ड पर देखें।\n2. काम बढ़ने पर कार्ड अगले चरण में ले जाएँ।\n3. Masters → Pipeline Stages से चरण बदलें।',
                key === 'pest'
                    ? '१. लीड्स Site Survey → Inspection Report → Quotation Sent → Approval या टप्प्यांत पाहा.\n२. छोटे काम आणि बंगला, रेस्टॉरंट, गोदाम व फॅक्टरी सर्व्हे वेगळे ट्रॅक करा.\n३. Masters → Pipeline Stages मधून टप्पे बदला.'
                    : '१. प्रत्येक लीड प्रत्येक टप्प्यात बोर्डवर पाहा.\n२. काम पुढे गेल्यावर कार्ड पुढच्या टप्प्यात हलवा.\n३. Masters → Pipeline Stages मधून टप्पे बदला.'
            ],
            complaints: [`1. Select ${profile.customer}.\n2. Enter the complaint details and priority.\n3. Every complaint creates a ticket visible in the Customer Master Report.`, `1. ${profile.customer} चुनें।\n2. शिकायत का विवरण और प्राथमिकता भरें।\n3. शिकायत का टिकट Customer Master Report में दिखता है।`, `१. ${profile.customer} निवडा.\n२. तक्रारीचा तपशील व प्राधान्य भरा.\n३. तक्रारीचे तिकीट Customer Master Report मध्ये दिसते.`],
            f03: [`1. Set up ${plan} with duration, visits, and price.\n2. IMPORTANT: Whatever you write in AMC Description prints verbatim on the customer invoice.\n3. Clearly list what is covered vs. charged separately.`, `1. ${plan} की अवधि, विज़िट और कीमत भरें।\n2. ज़रूरी: AMC Description में लिखा हर शब्द ग्राहक के इनवॉइस पर हूबहू छपता है।\n3. शामिल सेवाएँ और अतिरिक्त शुल्क स्पष्ट लिखें।`, `१. ${plan} चा कालावधी, भेटी व किंमत भरा.\n२. महत्त्वाचे: AMC Description मध्ये लिहिलेला मजकूर ग्राहकाच्या बिलावर जसाचा तसा येतो.\n३. समाविष्ट सेवा आणि वेगळे शुल्क स्पष्ट लिहा.`],
            f02: [`1. Add ${profile.product && profile.product[0]}.\n2. Enter its brand, model number, and sale price.\n3. Reuse this product across quotations and sales.`, '1. प्रोडक्ट का नाम और ब्रांड भरें।\n2. मॉडल नंबर और कीमत दर्ज करें।\n3. यही प्रोडक्ट कोटेशन और बिक्री में काम आता है।', '१. उत्पादनाचे नाव व ब्रँड भरा.\n२. मॉडेल नंबर व किंमत नोंदवा.\n३. हेच उत्पादन कोटेशन आणि विक्रीत वापरता येते.'],
            f04: ['1. Enter the one-time service name and price.\n2. IMPORTANT: The OTS Name and Description also print verbatim on the invoice.\n3. Clearly describe what the single visit covers.', '1. एक बार की सेवा का नाम और कीमत भरें।\n2. ज़रूरी: OTS का नाम और विवरण भी ग्राहक के इनवॉइस पर हूबहू छपता है।\n3. विज़िट में क्या शामिल है वह स्पष्ट लिखें।', '१. एकदाच्या सेवेचे नाव व किंमत भरा.\n२. महत्त्वाचे: OTS चे नाव व वर्णनही बिलावर जसेचे तसे येते.\n३. या भेटीत काय समाविष्ट आहे ते स्पष्ट लिहा.'],
            f12: ['1. Your company name, address, email, website & GSTIN appear at the top.\n2. AMC/OTS name and verbatim description appear in the item section.\n3. Base price, GST percentage, and total are calculated automatically.\n4. Update bank details & UPI QR yourself in Admin → My Account.\n5. Update terms & conditions in Admin → Invoice Terms and Conditions.', '1. ऊपर आपकी कंपनी का नाम, पता, ईमेल, वेबसाइट और GSTIN दिखता है।\n2. AMC/OTS का नाम और विवरण हूबहू छपता है।\n3. मूल राशि, GST और कुल रकम अपने आप जुड़ती है।\n4. बैंक विवरण और QR कोड Admin → My Account से बदलें।\n5. नियम व शर्तें Admin → Invoice Terms and Conditions से बदलें।', '१. वर कंपनीचे नाव, पत्ता, ईमेल, वेबसाइट व GSTIN दिसते.\n२. AMC/OTS चे नाव आणि वर्णन जसेचे तसे येते.\n३. मूळ रक्कम, GST व एकूण रक्कम आपोआप मोजली जाते.\n४. बँक तपशील व QR कोड Admin → My Account मध्ये बदला.\n५. अटी व शर्ती Admin → Invoice Terms and Conditions मध्ये बदला.'],
            f10: [`1. Add ${profile.customer} and choose ${plan}.\n2. Four AMC visit dates generate automatically—and you can edit any date right here.\n3. Save to auto-create the invoice, payment balance, and Customer Master Report (ledger) in under a minute.`, `1. ${profile.customer} को जोड़ें और ${plan} चुनें।\n2. चार विज़िट की तारीखें अपने आप बनती हैं—आप इन्हें यहीं बदल सकते हैं।\n3. सेव करते ही एक मिनट से कम में इनवॉइस, बकाया और लेज़र तैयार हो जाते हैं।`, `१. ${profile.customer} जोडा आणि ${plan} निवडा.\n२. चार भेटींच्या तारखा आपोआप तयार होतात—तुम्ही त्या इथेच बदलू शकता.\n३. सेव्ह करताच मिनिटभरात बिल, थकबाकी व लेजर तयार होते.`],
            f11: [`1. Open ${profile.customer}’s Customer Master Report (ledger).\n2. Review contract dates, payments, complaints, and upcoming ${plan} visits in one place.\n3. Schedule the next service straight from this record.`, `1. ${profile.customer} की Customer Master Report (लेज़र) खोलें।\n2. अनुबंध, भुगतान, शिकायतें और ${plan} विज़िट एक साथ देखें।\n3. यहीं से अगली सेवा तय करें।`, `१. ${profile.customer} चा Customer Master Report (लेजर) उघडा.\n२. करार, देयके, तक्रारी आणि ${plan} भेटी एकाच ठिकाणी पाहा.\n३. इथूनच पुढील सेवा ठरवा.`],
            f16: [`1. Select ${profile.customer} and write clear instructions for the technician (for example: herbal/gel or inspection steps).\n2. Choose the Ticket Owner and add assistant technicians in Ticket Team Members (one ticket, multiple technicians).\n3. Set the date and time, then submit to notify the field team.`, `1. ${profile.customer} चुनें और तकनीशियन के लिए स्पष्ट निर्देश लिखें।\n2. Ticket Owner चुनें और सहायक तकनीशियन Ticket Team Members में जोड़ें (एक टिकट, कई तकनीशियन)।\n3. तारीख-समय चुनकर सेव करें।`, `१. ${profile.customer} निवडा आणि तंत्रज्ञासाठी स्पष्ट सूचना लिहा.\n२. Ticket Owner निवडा व मदतनीस तंत्रज्ञ Ticket Team Members मध्ये जोडा (एक तिकीट, अनेक तंत्रज्ञ).\n३. तारीख-वेळ ठरवून सेव्ह करा.`],
            f17: [`1. On the mobile app, the technician opens the ${plan} ticket and taps Start Work.\n2. After completing the job, they enter the review, resolve status, location, work photo, and customer signature.\n3. Every update syncs immediately to the office web app.`, `1. मोबाइल ऐप पर तकनीशियन ${plan} टिकट खोलकर Start Work दबाता है।\n2. काम पूरा होने पर समीक्षा, लोकेशन, फ़ोटो और ग्राहक के हस्ताक्षर जमा करता है।\n3. हर अपडेट तुरंत ऑफ़िस वेब ऐप पर दिखता है।`, `१. मोबाइल अ‍ॅपवर तंत्रज्ञ ${plan} तिकीट उघडून Start Work दाबतो.\n२. काम पूर्ण झाल्यावर नोंद, लोकेशन, फोटो आणि ग्राहकाची सही जमा करतो.\n३. प्रत्येक अपडेट लगेच ऑफिस वेब अ‍ॅपवर दिसते.`],
            f18: ['1. Back in the office, verify the technician’s update, photo, location, and signature.\n2. Close the ticket after calling the customer to confirm.\n3. Remaining AMC visits drop by one automatically.', '1. ऑफ़िस में तकनीशियन का अपडेट, फ़ोटो, लोकेशन और हस्ताक्षर जाँचें।\n2. ग्राहक से पुष्टि करके टिकट बंद करें।\n3. बाकी AMC विज़िट अपने आप एक कम हो जाती हैं।', '१. ऑफिसमध्ये तंत्रज्ञाचा अपडेट, फोटो, लोकेशन व सही तपासा.\n२. ग्राहकाशी खात्री करून तिकीट बंद करा.\n३. उर्वरित AMC भेटी आपोआप एकने कमी होतात.'],
            f13: [`1. Record the next payment or onboarding follow-up for ${profile.customer}.\n2. Pick the follow-up date and time.\n3. That reminder automatically appears on the dashboard on the due date.`, `1. ${profile.customer} का अगला भुगतान या ऑनबोर्डिंग फ़ॉलो-अप दर्ज करें।\n2. तारीख और समय चुनें।\n3. तय दिन पर यह डैशबोर्ड पर अपने आप दिखता है।`, `१. ${profile.customer} चा पुढील देयक किंवा सुरुवातीचा पाठपुरावा नोंदवा.\n२. तारीख व वेळ निवडा.\n३. त्या दिवशी ही आठवण डॅशबोर्डवर आपोआप दिसते.`],
            f19: [`1. Prepare a quotation for ${plan}.\n2. Select the customer/lead and AMC package.\n3. Review the service scope, price, and GST before sharing.`, `1. ${plan} का कोटेशन तैयार करें।\n2. ग्राहक/लीड और AMC चुनें।\n3. भेजने से पहले दायरा, कीमत और GST जाँचें।`, `१. ${plan} चे कोटेशन तयार करा.\n२. ग्राहक/लीड व AMC निवडा.\n३. पाठवण्यापूर्वी कामाची व्याप्ती, किंमत व GST तपासा.`],
            f20: ['1. All sent quotations stay centralized in the Quotation Report.\n2. Track quotation follow-ups separately and link them with the Lead Pipeline.\n3. Open any quotation to switch between saved versions (Version 1, Version 2, etc.).', '1. सभी भेजे गए कोटेशन Quotation Report में एक जगह रहते हैं।\n2. कोटेशन के फ़ॉलो-अप अलग से ट्रैक करें और Lead Pipeline से जोड़ें।\n3. किसी भी कोटेशन में पुराने संस्करण (Version 1, Version 2) देखें।', '१. पाठवलेली सर्व कोटेशने Quotation Report मध्ये एकत्र राहतात.\n२. कोटेशन पाठपुरावा वेगळा ट्रॅक करा व Lead Pipeline शी जोडा.\n३. कोणत्याही कोटेशनमधील मागील आवृत्त्या (Version 1, Version 2) पाहा.'],
            renewals: [`1. Find ${plan} in AMC Renewal on the dashboard.\n2. Check the customer and expiry date.\n3. Follow up before coverage ends.`, `1. डैशबोर्ड के AMC Renewal में ${plan} देखें।\n2. ग्राहक और समाप्ति तारीख जाँचें।\n3. अवधि खत्म होने से पहले संपर्क करें।`, `१. डॅशबोर्डवरील AMC Renewal मध्ये ${plan} पाहा.\n२. ग्राहक आणि शेवटची तारीख तपासा.\n३. मुदत संपण्यापूर्वी संपर्क करा.`],
            inventory: [`1. Add a sample stock item: ${profile.item}.\n2. Review the pre-filled cost, price, GST, and opening quantity.\n3. Use Take control to pick a supplier and save to the Item Report.`, `1. नमूना स्टॉक आइटम जोड़ें: ${profile.item}।\n2. भरी हुई लागत, कीमत, GST और मात्रा जाँचें।\n3. Take control से सप्लायर चुनकर सेव करें।`, `१. नमुना साठा वस्तू जोडा: ${profile.item}.\n२. भरलेली किंमत, GST व प्रमाण तपासा.\n३. Take control वापरून पुरवठादार निवडा आणि सेव्ह करा.`]
        }[step.id];
        if (!guidance) { return step; }
        var values = {
            '#amc_name': plan, '#amcSearch': plan, '#ticket_desc': 'Service visit for ' + plan,
            '#p_quote_subject': 'Quotation for ' + plan,
            '#tbl_service_details input[name="desc1[]"]': profile.visits + ' scheduled service visits.',
            '#p_name': profile.item, '#p_desc': profile.description, '#p_code': profile.code,
            '#p_price': profile.cost, '#p_price2': profile.price
        };
        Object.assign(values, {
            '#amc_desc': profile.amc_terms,
            '#ots_name': profile.ots_name, '#ots_desc': profile.ots_terms,
            '#lead_name': profile.lead, '#lead_desc': profile.request,
            '#followup_feedback': step.id === 'f13' ? 'Confirm the next visit date with ' + profile.customer + '.' : profile.work,
            '#ticket-review': 'Scheduled service completed.', '#ticket-description': profile.work,
            '#cust_name': profile.customer, '#cust_contact_email': 'service@' + profile.slug + '.example',
            '#cust_address': profile.area, '#p_quote_name': profile.customer, '#p_quote_address': profile.area,
            '#p_quote_desc': profile.work, '#tkt_title': plan + ' visit', '#ticket_desc': profile.work
        });
        if (profile.product) {
            Object.assign(values, {'#pdt_name': profile.product[0], '#p_model_name': profile.product[1],
                '#pdt_desc': profile.product[0] + ' supplied with installation and warranty details on the sale record.',
                '#pdt_regular_price': profile.product[3], '#pdt_comm_price': profile.product[4]});
        }
        var cues = (step.cue || []).map(function (cue) {
            if (step.id === 'f11' && state.customerPage && cue.kind === 'navigate' && cue.selector.indexOf('/view_customer') !== -1) {
                return Object.assign({}, cue, {selector: state.customerPage});
            }
            if (cue.selector === '#ref_id' && cue.kind === 'select') {
                if (state.customerPage && step.id === 'f16') {
                    return Object.assign({}, cue, {label: null, value: atob(new URL(state.customerPage).searchParams.get('id')), allowDemoValue: false});
                }
                return Object.assign({}, cue, {label: profile.customer, allowDemoValue: false});
            }
            if (step.id === 'f16' && cue.selector === '#ticket_date') {
                return Object.assign({}, cue, {kind: 'dateTime'});
            }
            if (cue.selector === '#tbl_service_details select[name="service_id[]"]') {
                return Object.assign({}, cue, {label: plan, allowDemoValue: false});
            }
            if (Object.prototype.hasOwnProperty.call(values, cue.selector)) {
                return Object.assign({}, cue, {kind: 'type', value: values[cue.selector]});
            }
            return cue;
        });
        if (step.id === 'f06') {
            cues.push(
                {id:'lead-contact',kind:'type',selector:'#lead_contact',value:'90000' + String(Date.now()).slice(-5)},
                {id:'lead-reference-section',kind:'click',selector:'[data-target="#reference_section"]'},
                {id:'lead-source',kind:'select',selector:'#lead_refby',label:'Google'},
                {id:'industry-enquiry',kind:'type',selector:'#lead_desc',value:profile.request},
                {id:'save-industry-lead',kind:'saveForm',selector:'form:has(#lead_name)',target:'view_lead'}
            );
        }
        if (step.id === 'f03') {
            cues.unshift({id: 'industry-product', kind: 'select', selector: '#amc_product_id', value: profile.products[0]});
            cues.push(
                {id: 'industry-duration', kind: 'type', selector: '#amc_duration', value: '365'},
                {id: 'industry-visits', kind: 'type', selector: '#amc_noofservices', value: String(profile.visits)},
                {id: 'industry-terms', kind: 'type', selector: '#amc_desc', value: profile.amc_terms},
                {id: 'industry-invoice-description', kind: 'focus', selector: '#amc_desc'}
            );
        }
        if (step.id === 'f02') {
            cues = cues.map(function (cue) {
                return cue.selector === '#p_brand_id' ? Object.assign({}, cue, {label: profile.product[2]}) : cue;
            });
            cues.push({id:'industry-model',kind:'type',selector:'#p_model_name',value:profile.product[1]});
        }
        if (step.id === 'f10') {
            var customerDemo = (CONTENT.full || []).find(function (candidate) { return candidate.id === 'f10'; });
            cues = customerDemo.cue.filter(function (cue) {
                return ['click-10', 'focus-13', 'select-14', 'type-15', 'select-16', 'type-17'].indexOf(cue.id) === -1;
            }).map(function (cue) {
                if (cue.id === 'click-9') { return Object.assign({}, cue, {selector: '#tbl_service_id input[type="checkbox"][value="' + profile.plans[0] + '"]'}); }
                if (cue.id === 'focus-11') { return Object.assign({}, cue, {selector: '#serviceModal1 input[name^="cust_service_dates_"]'}); }
                if (cue.selector === '#cust_contact') { return Object.assign({}, cue, {value: '9000000186'}); }
                if (cue.selector === '#cust_gstno') { return Object.assign({}, cue, {value: ''}); }
                if (Object.prototype.hasOwnProperty.call(values, cue.selector)) { return Object.assign({}, cue, {value: values[cue.selector]}); }
                return cue;
            });
            cues.splice(2, 0, {id:'customer-type',kind:'select',selector:'#cust_type',label:'Regular'});
            cues.push({id:'save-amc-customer',kind:'saveForm',selector:'form:has(#cust_name)',target:'view_customer'});
        }
        if (step.id === 'f13') {
            cues.push({id:'save-customer-followup',kind:'saveForm',selector:'form:has(#followup_feedback)',target:'view_customer'});
        }
        if (step.id === 'f16') {
            cues.push(
                {id:'ticket-team-members',kind:'focus',selector:'#ticket_team_members'},
                {id:'schedule-demo-ticket',kind:'saveForm',selector:'form:has(#tkt_title)',target:'ticket_report'}
            );
        }
        if (step.id === 'f12') {
            cues.push({id:'invoice-action',kind:'focus',selector:'a[title="Download Invoice"]'});
        }
        if (step.id === 'f08') {
            cues.push(
                {id:'lead-follow-up-status',kind:'select',selector:'#followupstatusid',label:'Pending'},
                {id:'lead-follow-up-purpose',kind:'select',selector:'#followupfor',label:'Quotation'},
                {id:'lead-follow-up-medium',kind:'click',selector:'label[for="callRadio"]'},
                {id:'lead-follow-up-date',kind:'dateTime',selector:'#next_update_date'},
                {id:'save-lead-followup',kind:'saveForm',selector:'form:has(#followup_feedback)',target:'view_lead'},
                {id:'dashboard-followups',kind:'navigate',selector:'vendor/dashboard',target:'.todays-my-followups'}
            );
        }
        if (step.id === 'complaints') {
            var customer = state.customerPage ? atob(new URL(state.customerPage).searchParams.get('id')) : '6013';
            cues = [
                {id:'complaint-customer',kind:'select',selector:'#customer_id',value:customer},
                {id:'complaint-title',kind:'type',selector:'#tkt_title',value:profile.ots_name + ' follow-up'},
                {id:'complaint-details',kind:'type',selector:'#ticket_desc',value:'Customer requested a follow-up visit after the service.'},
                {id:'save-complaint',kind:'saveForm',selector:'form:has(#tkt_title)',target:'complaint_report'}
            ];
        }
        if (step.id === 'f18') {
            step = Object.assign({}, step, {url: 'vendor/dashboard/story_ticket', selector: '.page-content table'});
            cues = [{id:'close-verified-ticket',kind:'storySave',selector:'.page-content table',value:'ticket_close'},
                {id:'show-ticket-status',kind:'navigate',selector:'vendor/dashboard/story_ticket',target:'.page-content table'}];
        }
        return Object.assign({}, step, {text: {en: guidance[0], hi: guidance[1], mr: guidance[2]}, cue: cues, readAlong: true});
    }

    if (dom.topic) {
        fillTopics();
        dom.topic.onchange = function () { startTopic(this.value); };
    }
    if (dom.industry) {
        state.industry = dom.industry.value;
        applyIndustryTopics();
        dom.industry.onchange = function () {
            var key = this.value;
            var wasPlaying = state.started && !state.paused;
            if (state.started) { pause(); }
            dom.industry.disabled = true;
            if (dom.topic) { dom.topic.disabled = true; }
            fetch(BASE + 'vendor/dashboard/tour_action', {
                method: 'POST', credentials: 'same-origin',
                body: new URLSearchParams({action: 'industry', industry: key, token: window.MIB_INDUSTRY_TOKEN})
            }).then(function (response) {
                if (!response.ok) { throw new Error('Industry change failed'); }
                return response.json();
            }).then(function (result) {
                if (!result.ok) { throw new Error('Industry change failed'); }
                state.industry = key;
                state.customerPage = null;
                state.leadPage = null;
                applyIndustryTopics();
                state.reloadIndustryPage = true;
                if (state.started) { startTopic(state.steps[state.index].id); }
                else { dom.frame.src = absolute('vendor/dashboard'); }
            }).catch(function () {
                dom.industry.value = state.industry;
                if (wasPlaying) { resume(); }
                dom.status.textContent = 'Could not switch industries. Please try again.';
            }).finally(function () {
                dom.industry.disabled = false;
                if (dom.topic) { dom.topic.disabled = false; }
            });
        };
    }

    // Show the first step's text before Start so the screen is never blank.
    if (state.steps.length) {
        var first = state.steps[0];
        dom.chapter.textContent = local(first.chapter);
        dom.title.textContent = local(first.title);
        dom.caption.textContent = local(first.narration && first.narration[state.lang] && first.narratedSegments ? first.narratedSegments[0].text : first.text);
        dom.counter.textContent = 'Step 1 of ' + state.steps.length;
        dom.modeLabel.textContent = state.tourId === 'short' ? 'Short Demo' : 'Full Demo';
        buildModules();
        renderProgress();
    } else {
        dom.title.textContent = 'No tour steps were found.';
        dom.caption.textContent = 'Check that demo-tour-content.js loaded before demo-tour.js.';
        dom.startBtn.disabled = true;
    }

    // Mark the sidebar entry on every page the iframe opens, whether the
    // tour or the presenter (Take control) navigated there.
    dom.frame.addEventListener('load', onFrameLoaded);
    try {
        if (dom.frame.contentDocument && dom.frame.contentDocument.readyState === 'complete' &&
            dom.frame.contentDocument.location.href !== 'about:blank') { onFrameLoaded(); }
    } catch (e) { /* not loaded yet; the load listener will run */ }

    // Keep the highlight correct when the browser window is resized.
    window.addEventListener('resize', function () {
        if (!state.started || state.manual) { return; }
        if (activeTarget && activeTarget.isConnected) { place(activeTarget); }
    });
    // Mobile captions can resize the stage without a window resize. Update
    // before painting so a full-page ring never covers the player below it.
    if (window.ResizeObserver) {
        new ResizeObserver(function () {
            if (!state.started || state.manual) return;
            if (activeTarget && activeTarget.isConnected) place(activeTarget);
            else hideSpotlight();
        }).observe(dom.stage);
    }

    /**
     * Small surface for debugging and for the automated live test.
     *
     * Read-only apart from goTo and the control helpers, and it exposes no
     * behaviour the on-screen buttons do not already offer - so it cannot be
     * used to get the tour into a state a presenter could not reach.
     */
    window.MIB_TOUR = {
        version: 3,
        get phase() { return state.phase; },
        get index() { return state.index; },
        get total() { return state.steps.length; },
        get lang() { return state.lang; },
        get paused() { return state.paused; },
        get manual() { return state.manual; },
        get cueComplete() { return state.cueComplete; },
        get segmentIndex() { return state.segmentIndex === undefined ? -1 : state.segmentIndex; },
        get segmentPlaying() { return !!state.segmentPlaying; },
        get cueLog() { return state.cueLog.slice(); },
        get lastError() { return state.lastError; },
        get step() { return state.steps[state.index] || null; },
        get percent() { return percentComplete(); },
        get location() { return (state.location || []).slice(); },
        get modules() {
            return progress.modules.map(function (m) {
                return {
                    key: m.key, label: m.label, steps: m.steps.length,
                    covered: m.steps.filter(function (i) { return progress.covered[i]; }).length,
                    done: !!(m.el && m.el.classList.contains('is-done')),
                    current: !!(m.el && m.el.classList.contains('is-current'))
                };
            });
        },
        stepIds: function () { return state.steps.map(function (s) { return s.id; }); },
        goTo: goTo,
        next: function () { dom.next.click(); },
        prev: function () { dom.prev.click(); },
        toggle: function () { dom.play.click(); },
        sayAgain: function () { dom.replay.click(); },
        start: start,

        /** Where the spotlight is, in stage coordinates. For geometry checks. */
        spotlightRect: function () {
            if (dom.spotlight.style.display === 'none') { return null; }
            var rect = dom.spotlight.getBoundingClientRect(), stage = dom.stage.getBoundingClientRect();
            return {
                top: rect.top-stage.top,
                left: rect.left-stage.left,
                width: rect.width,
                height: rect.height
            };
        },

        /** Where the highlighted element is, in the same coordinates. */
        targetRect: function () {
            return activeTarget && activeTarget.isConnected ? visibleTargetRect(activeTarget) : null;
        }
    };
})();
