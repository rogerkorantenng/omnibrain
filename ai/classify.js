export async function classifyText(text) {
    // Minimal heuristic; you can wire LanguageModel here for finer signals
    const t = (text || '').toLowerCase();
    if (/\btravel|hotel|flight|tour|itinerary|museum|visa\b/.test(t)) return { topic: 'travel' };
    if (/\bproof|theorem|lemma|equation|experiment|dataset|citation|abstract\b/.test(t)) return { topic: 'research' };
    if (/\bexam|lecture|syllabus|homework|assignment|chapter|definition\b/.test(t)) return { topic: 'study' };
    return { topic: 'general' };
}
