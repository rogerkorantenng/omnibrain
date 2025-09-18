let pr = null;

export async function ensureProofreader(expectedInputLanguages = ['en']) {
    if (!('Proofreader' in self)) throw new Error('Proofreader API not supported or origin trial missing');
    pr = await Proofreader.create({
        expectedInputLanguages,
        monitor(m) { m.addEventListener('downloadprogress', e => console.debug('Proofreader', Math.round((e.loaded||0)*100), '%')); }
    });
    return pr;
}

export async function proof(text, langHint = 'en') {
    try {
        const p = pr || await ensureProofreader([langHint]);
        const res = await p.proofread(text);
        return res.corrected ?? text;
    } catch (e) {
        console.warn('Proofreader unavailable:', e);
        return text;
    }
}
