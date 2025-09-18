const status = document.getElementById('status');
function isRestricted(url) {
    return !url || url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('chromewebstore://');
}
async function active() { const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); return tab; }

document.getElementById('open').onclick = async () => {
    const tab = await active(); if (!tab || isRestricted(tab.url)) { status.textContent = 'Open a normal site first.'; return; }
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: ()=>window.dispatchEvent(new Event('omnibrain:open')) });
    status.textContent = 'Sidebar opened.';
};

document.getElementById('scan').onclick = async () => {
    await chrome.runtime.sendMessage({ type: 'scan:tabs' });
    const tab = await active(); if (!tab || isRestricted(tab.url)) { status.textContent = 'Scanned. (Open a normal site to view results)'; return; }
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: ()=>window.dispatchEvent(new Event('omnibrain:open')) });
    status.textContent = 'Scanned and opened sidebar.';
};
