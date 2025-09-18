// LOCAL-ONLY Translator API with progress callback
export async function translateLocal(text, sourceLanguage = 'auto', targetLanguage = 'en', onProgress) {
    if (!('Translator' in self)) throw new Error('UNSUPPORTED: Chrome Translator API not found (desktop Chrome 138+ required).');

    const availability = await Translator.availability({ sourceLanguage, targetLanguage });
    if (availability === 'unavailable') {
        throw new Error(`UNAVAILABLE: ${sourceLanguage} → ${targetLanguage} not supported locally on this device.`);
    }

    const translator = await Translator.create({
        sourceLanguage, targetLanguage,
        monitor(m) {
            m.addEventListener('downloadprogress', (e) => {
                try { typeof onProgress === 'function' && onProgress(e?.loaded ?? 0); } catch {}
            });
        }
    });

    return await translator.translate(text);
}
