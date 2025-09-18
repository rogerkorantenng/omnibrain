// Storage helpers from the SW side (used for large datasets)
const SW = {
    async set(k, v) { return chrome.storage.local.set({ [k]: v }); },
    async get(k) { const o = await chrome.storage.local.get([k]); return o[k]; }
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    (async () => {
        if (msg?.type === 'storage:get') {
            const v = await SW.get(msg.key);
            sendResponse(v ?? null);
            return;
        }
        if (msg?.type === 'storage:set') {
            await SW.set(msg.key, msg.value);
            sendResponse(true);
            return;
        }
        if (msg?.type === 'scan:tabs') {
            const tabs = await chrome.tabs.query({ currentWindow: true });
            // Only http(s) tabs we can inject
            const targets = tabs.filter(t => t.url && /^https?:\/\//.test(t.url));
            const results = [];
            for (const t of targets) {
                try {
                    const [res] = await chrome.scripting.executeScript({
                        target: { tabId: t.id },
                        files: ['content/extractor.js']
                    });
                    const payload = res?.result || null;
                    if (payload && payload.text && payload.text.trim()) {
                        results.push({
                            tabId: t.id,
                            url: t.url,
                            title: payload.title || t.title || '',
                            lang: payload.lang || '',
                            text: payload.text
                        });
                    }
                } catch (e) {
                    // Ignore pages we can't inject into
                    console.warn('extract failed', t.url, e);
                }
            }
            // Save dataset
            await SW.set('omnibrain:dataset', results);
            sendResponse({ count: results.length });
            return;
        }
    })();
    // Keep the message channel open
    return true;
});

chrome.commands.onCommand.addListener(async (command) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || tab.url.startsWith('chrome')) return;
    if (command === 'toggle_sidebar') {
        chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.dispatchEvent(new Event('omnibrain:toggle')) });
    }
    if (command === 'scan_tabs') {
        chrome.runtime.sendMessage({ type: 'scan:tabs' });
        chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.dispatchEvent(new Event('omnibrain:scanned')) });
    }
});
