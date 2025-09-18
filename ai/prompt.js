// ai/prompt.js — robust availability + helpful errors + small helpers

let session = null;

export async function isLanguageModelReady() {
    if (!('LanguageModel' in self)) {
        return { ok: false, reason: 'UNSUPPORTED: LanguageModel API not found (desktop Chrome with Built-in AI required).' };
    }
    try {
        const availability = await LanguageModel.availability();
        if (availability === 'unavailable') {
            return { ok: false, reason: 'UNAVAILABLE: On-device model not available on this device (policy/hardware or feature not enabled).' };
        }
        return { ok: true };
    } catch (e) {
        return { ok: false, reason: e?.message || 'LanguageModel check failed' };
    }
}

async function ensureSession() {
    if (session) return session;
    const ready = await isLanguageModelReady();
    if (!ready.ok) throw new Error(ready.reason);
    session = await LanguageModel.create({
        initialPrompts: [{ role: 'system', content: 'You are OmniBrain. Be concise, safe, and helpful.' }],
        monitor(m) { m.addEventListener('downloadprogress', e => console.debug('LanguageModel', Math.round((e.loaded||0)*100), '%')); }
    });
    return session;
}

async function ask(prompt) {
    const s = await ensureSession();
    return await s.prompt(prompt);
}

// ---------- Public helpers ----------
export async function restyle(text, { style = 'concise', platform = 'general' } = {}) {
    const p = `
Rewrite the user's text for ${platform} in a ${style} style.
Keep it crisp, safe-for-work, and ready to publish.
Return only the rewritten text.

TEXT:
${text}`.trim();
    return ask(p);
}

export async function clusterFindings(allDocsMarkdown) {
    const p = `
You are a research assistant. Given multiple documents (markdown), produce a structured digest:

## Pros
- item (Doc N)

## Cons
- item (Doc N)

## Gaps / Missing Evidence
- item (Doc N)

## Future Work
- item (Doc N)

Be neutral and concise. Use bullets and cite doc numbers.
DOCUMENTS:
${allDocsMarkdown}`.trim();
    return ask(p);
}

export async function phrasebook(list, { politeness = 'neutral' } = {}) {
    const p = `
Create a small phrasebook with translations and phonetic hints.
Style: ${politeness}.
Format: - Phrase (English): Translation — Pronunciation

Phrases:
${list}`.trim();
    return ask(p);
}

export async function flashcards(text) {
    const p = `
Generate 12 Anki-style flashcards.
Format each as:
Q: ...
A: ...
Keep each short.

TEXT:
${text}`.trim();
    return ask(p);
}

export async function qaFromText(text) {
    const p = `
Generate 8 self-test questions with concise answers.
Format:
1) Question
   Answer: ...

TEXT:
${text}`.trim();
    return ask(p);
}
