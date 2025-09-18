(() => {
    // Simple text extractor: grabs article/section text or falls back to body
    const title = document.title || '';
    const lang = document.documentElement.lang || '';

    // Prefer common article/section containers
    const candidates = Array.from(document.querySelectorAll(
        'article, main, .article, .post, .entry, [role="main"], .content, .post-content, .entry-content'
    ));
    let text = '';
    if (candidates.length) {
        text = candidates.map(el => el.innerText).join('\n\n');
    }
    if (!text || text.trim().length < 400) {
        text = document.body?.innerText || '';
    }
    // Truncate very long pages (keep it reasonable for on-device summarize)
    if (text.length > 150000) text = text.slice(0, 150000);

    return { title, lang, text };
})();
