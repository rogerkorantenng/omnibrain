export async function get(key) {
    return await chrome.runtime.sendMessage({ type: 'storage:get', key });
}
export async function set(key, value) {
    return await chrome.runtime.sendMessage({ type: 'storage:set', key, value });
}
