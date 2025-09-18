export async function ensureSummarizer(opts = {}) {
    if (!('Summarizer' in self)) throw new Error('Summarizer API not supported on this device');
    const availability = await Summarizer.availability();
    if (availability === 'unavailable') throw new Error('Summarizer unavailable');
    return await Summarizer.create({
        type: 'key-points',
        length: 'medium',
        format: 'markdown',
        ...opts,
        monitor(m) { m.addEventListener('downloadprogress', e => console.debug('Summarizer model', Math.round((e.loaded||0)*100), '%')); }
    });
}

export async function summarizeText(text) {
    try {
        const s = await ensureSummarizer({ type: 'key-points', length: 'short', format: 'markdown' });
        return await s.summarize(text);
    } catch (e) {
        console.warn('Summarizer fallback:', e);
        // fallback: naive paragraph trim
        return (text || '').split('\n').slice(0, 10).join('\n');
    }
}

export async function summarizeMany(texts = []) {
    const out = [];
    for (const t of texts) out.push(await summarizeText(t));
    return out;
}
