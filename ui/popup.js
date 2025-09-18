// Advanced popup controller with diagnostics & loading indicators

const statusEl = document.getElementById('status');
const badgesEl = document.getElementById('badges');
const openBtn = document.getElementById('open');
const scanBtn = document.getElementById('scan');
const diagBtn = document.getElementById('diagnose');

function setStatus(msg){ statusEl.textContent = msg || ''; }

function isRestricted(url){
    return !url ||
        url.startsWith('chrome://') ||
        url.startsWith('chrome-extension://') ||
        url.startsWith('chromewebstore://');
}
async function active(){ const [tab] = await chrome.tabs.query({ active:true, currentWindow:true }); return tab; }

function getBadge(label){
    return Array.from(badgesEl.children).find(b => b.textContent.trim().includes(label));
}
function dot(el, state){
    // state: ok | warn | bad | muted
    const d = el.querySelector('.dot');
    d.className = 'dot ' + (state || 'muted');
}
function paintBadges(state){
    const map = (v) => {
        if (!v) return 'muted';
        const s = String(v).toLowerCase();
        if (s.includes('available') || s === 'present') return 'ok';
        if (s.includes('download') || s.includes('downloading')) return 'warn';
        if (s.includes('unavailable') || s === 'missing') return 'bad';
        return 'muted';
    };
    const set = (label, value) => { const b = getBadge(label); b && dot(b, map(value)); };
    set('LanguageModel', state?.LanguageModel);
    set('Summarizer', state?.Summarizer);
    set('Translator', state?.Translator);
    set('Proofreader', state?.Proofreader);
}

// --- Loading helper for buttons ---
function withLoading(btn, run, labelWhenBusy = 'Working…'){
    return async () => {
        if (!btn) return;
        const prevDisabled = btn.disabled;
        const txt = btn.querySelector('.txt');
        const prevText = txt ? txt.textContent : '';
        const spinner = document.createElement('span');
        spinner.className = 'ob-spinner';
        try {
            btn.disabled = true;
            if (txt) txt.textContent = labelWhenBusy;
            // add spinner at start
            btn.insertBefore(spinner, btn.firstChild);
            await run();
        } catch (e) {
            console.warn(e);
            setStatus('Something went wrong. Check the console for details.');
        } finally {
            spinner.remove();
            if (txt) txt.textContent = prevText;
            btn.disabled = prevDisabled;
        }
    };
}

async function diagnoseOnActiveTab(){
    const tab = await active();
    if (!tab || isRestricted(tab.url)) {
        setStatus('Open a normal site first, then click Diagnose.');
        return null;
    }
    // Run a small probe inside the page
    const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: async () => {
            const out = { LanguageModel:'missing', Summarizer:'missing', Translator:'missing', Proofreader:'missing' };
            try { if ('LanguageModel' in self) out.LanguageModel = await LanguageModel.availability?.() ?? 'present'; } catch {}
            try { if ('Summarizer' in self) out.Summarizer = await Summarizer.availability?.() ?? 'present'; } catch {}
            try { if ('Translator' in self) out.Translator = 'present'; } catch {}
            try { if ('Proofreader' in self) out.Proofreader = 'present'; } catch {}
            return out;
        }
    });
    return result || null;
}

async function openSidebar(){
    const tab = await active();
    if (!tab || isRestricted(tab.url)) { setStatus('Open a normal site first.'); return; }
    await chrome.scripting.executeScript({ target:{ tabId: tab.id }, func: () => window.dispatchEvent(new Event('omnibrain:open')) });
    setStatus('Sidebar opened.');
}

async function scanTabs(){
    await chrome.runtime.sendMessage({ type: 'scan:tabs' });
    const tab = await active();
    if (!tab || isRestricted(tab.url)) {
        setStatus('Scanned. (Open a normal site to view results)');
        return;
    }
    await chrome.scripting.executeScript({ target:{ tabId: tab.id }, func: () => window.dispatchEvent(new Event('omnibrain:open')) });
    setStatus('Scanned and opened sidebar.');
}

// Wire actions (with loading)
openBtn.onclick = withLoading(openBtn, openSidebar, 'Opening…');
scanBtn.onclick = withLoading(scanBtn, scanTabs, 'Scanning…');
diagBtn.onclick = withLoading(diagBtn, async () => {
    setStatus('Diagnosing…');
    const info = await diagnoseOnActiveTab();
    if (!info) return;
    paintBadges(info);

    const lm = String(info.LanguageModel || '').toLowerCase();
    if (lm.includes('unavailable') || lm === 'missing') {
        setStatus('LanguageModel unavailable. Enable flags / allow on-device model download.');
    } else if (lm.includes('download')) {
        setStatus('LanguageModel downloadable/downloading — keep Chrome open.');
    } else {
        setStatus('All good! Ready to use.');
    }
}, 'Diagnosing…');

// On load: gray badges; soft auto-diagnose if possible
(async () => {
    paintBadges({});
    const tab = await active();
    if (tab && !isRestricted(tab.url)) {
        diagnoseOnActiveTab().then(info => info && paintBadges(info)).catch(()=>{});
    }
})();
