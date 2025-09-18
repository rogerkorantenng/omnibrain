// content/contentScript.js — patch: LM availability + responsive resize
(async () => {
    const [storage, util, promptApi, sumApi, translatorApi, proofApi] = await Promise.all([
        import(chrome.runtime.getURL('lib/storage.js')),
        import(chrome.runtime.getURL('lib/util.js')),
        import(chrome.runtime.getURL('ai/prompt.js')),      // now exports isLanguageModelReady()
        import(chrome.runtime.getURL('ai/summarizer.js')),
        import(chrome.runtime.getURL('ai/translator.js')),
        import(chrome.runtime.getURL('ai/proofreader.js')).catch(() => ({ proof: async t=>t })),
    ]);

    const { isLanguageModelReady, restyle, clusterFindings, phrasebook, flashcards, qaFromText } = promptApi;
    const { summarizeText, summarizeMany } = sumApi;
    const { translateLocal } = translatorApi;
    const { proof } = proofApi;

    // Shadow + CSS
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(host);
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = chrome.runtime.getURL('content/overlay.css'); shadow.appendChild(link);

    const root = document.createElement('div'); root.className = 'ob-root'; shadow.appendChild(root);
    const panel = document.createElement('div'); panel.className = 'ob-panel'; root.appendChild(panel);

    // --- RESIZE HANDLE (new) ---
    const resize = document.createElement('div');
    resize.className = 'ob-resize';
    panel.appendChild(resize);

    let userWidth = null;
    function applyWidth(px) {
        userWidth = Math.max(300, Math.min(px, 900));
        panel.style.width = `${userWidth}px`;
    }
    resize.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = panel.getBoundingClientRect().width;
        panel.classList.add('resizing');
        const mm = (ev) => { applyWidth(startW + (startX - ev.clientX)); };
        const mu = () => {
            panel.classList.remove('resizing');
            window.removeEventListener('mousemove', mm, true);
            window.removeEventListener('mouseup', mu, true);
        };
        window.addEventListener('mousemove', mm, true);
        window.addEventListener('mouseup', mu, true);
    });

    // Header + Tabs
    panel.innerHTML += `
    <div class="ob-header">
      <div><strong>OmniBrain</strong> <span style="opacity:.7; font-size:12px;">(Responsive)</span></div>
      <button id="ob-close" class="ob-btn">✕</button>
    </div>
    <div class="ob-tabs">
      <button class="ob-tab active" data-tab="research">Research</button>
      <button class="ob-tab" data-tab="copy">Copywriter</button>
      <button class="ob-tab" data-tab="travel">Travel</button>
      <button class="ob-tab" data-tab="study">Study</button>
    </div>
    <div class="ob-body">
      <section id="ob-research" class="ob-section open">
        <div class="ob-row">
          <button id="r-scan" class="ob-btn">🔎 Scan Open Tabs</button>
          <button id="r-sumall" class="ob-btn">🧠 Summarize All</button>
          <button id="r-cluster" class="ob-btn">🧩 Cluster Pros/Cons/Gaps/Future</button>
        </div>
        <div class="ob-row">
          <select id="r-lang" class="ob-select" style="max-width: 260px;">
            <option value="">— Output Language (Translate local) —</option>
            <option value="en">English</option><option value="fr">French</option><option value="es">Spanish</option>
            <option value="de">German</option><option value="ar">Arabic</option><option value="zh">Chinese</option>
            <option value="ja">Japanese</option>
          </select>
        </div>
        <div id="r-results" class="ob-grid"></div>
        <div id="r-digest" class="ob-card" style="display:none;">
          <h5>Clustered Findings</h5>
          <pre class="ob-mono" id="r-digest-text"></pre>
        </div>
      </section>

      <section id="ob-copy" class="ob-section">
        <div class="ob-row"><textarea id="c-input" rows="6" class="ob-textarea" placeholder="Paste your draft…"></textarea></div>
        <div class="ob-row ob-grid" style="grid-template-columns: 1fr 1fr;">
          <select id="c-style" class="ob-select">
            <option value="concise">Concise</option><option value="playful">Playful</option>
            <option value="poetic">Poetic</option><option value="formal">Formal</option><option value="quirky">Quirky</option>
          </select>
          <select id="c-platform" class="ob-select">
            <option value="linkedin">LinkedIn</option><option value="twitter">Twitter/X</option>
            <option value="tiktok">TikTok</option><option value="instagram">Instagram</option>
          </select>
        </div>
        <div class="ob-row ob-grid" style="grid-template-columns: 1fr 1fr 1fr;">
          <button id="c-rewrite" class="ob-btn primary">✨ Rewrite</button>
          <select id="c-lang" class="ob-select">
            <option value="">No translation</option>
            <option value="en">English</option><option value="ja">Japanese</option><option value="fr">French</option>
            <option value="es">Spanish</option><option value="de">German</option><option value="ar">Arabic</option><option value="zh">Chinese</option>
          </select>
          <button id="c-proof" class="ob-btn">🧹 Proofread</button>
        </div>
        <div class="ob-row"><div class="ob-card"><h5>Output</h5><pre id="c-out" class="ob-mono"></pre></div></div>
      </section>

      <section id="ob-travel" class="ob-section">
        <div class="ob-row ob-grid" style="grid-template-columns: 1fr 1fr;">
          <button id="t-3" class="ob-btn primary">🌟 3 Things to Know</button>
          <button id="t-phrase" class="ob-btn">🗣️ Phrasebook</button>
        </div>
        <div class="ob-row"><div class="ob-card"><h5>Output</h5><pre id="t-out" class="ob-mono"></pre></div></div>
      </section>

      <section id="ob-study" class="ob-section">
        <div class="ob-row ob-grid" style="grid-template-columns: 1fr 1fr;">
          <button id="s-flash" class="ob-btn primary">📚 Flashcards</button>
          <button id="s-qa" class="ob-btn">❓ Q&A</button>
        </div>
        <div class="ob-row"><textarea id="s-input" rows="6" class="ob-textarea" placeholder="(Optional) Paste text; otherwise we'll use this page"></textarea></div>
        <div class="ob-row"><div class="ob-card"><h5>Output</h5><pre id="s-out" class="ob-mono"></pre></div></div>
      </section>
    </div>
  `;

    // Tabs
    panel.querySelectorAll('.ob-tab').forEach(btn => {
        btn.onclick = () => {
            panel.querySelectorAll('.ob-tab').forEach(b=>b.classList.remove('active'));
            btn.classList.add('active');
            const tab = btn.getAttribute('data-tab');
            panel.querySelectorAll('.ob-section').forEach(s=>s.classList.remove('open'));
            panel.querySelector('#ob-'+tab).classList.add('open');
        };
    });
    panel.querySelector('#ob-close').onclick = () => panel.classList.remove('open');

    // Toast helper
    function toast(msg, ms=2000) {
        const t = document.createElement('div'); t.className = 'ob-toast'; t.textContent = msg;
        root.appendChild(t); setTimeout(()=>t.remove(), ms);
    }

    // === Availability gate for LanguageModel ===
    const lm = await isLanguageModelReady();
    const lmNeededBtns = [
        '#r-cluster', '#c-rewrite', '#t-3', '#t-phrase', '#s-flash', '#s-qa'
    ].map(sel => panel.querySelector(sel)).filter(Boolean);

    if (!lm.ok) {
        lmNeededBtns.forEach(b => { b.disabled = true; b.title = lm.reason; });
        toast('LanguageModel unavailable on this device. Some features are disabled.', 4000);
    }

    // === Wire up actions (with try/catch + graceful fallbacks) ===
    // Research
    panel.querySelector('#r-scan').onclick = async () => {
        await chrome.runtime.sendMessage({ type: 'scan:tabs' });
        toast('Scanned open tabs');
    };
    panel.querySelector('#r-sumall').onclick = async () => {
        try {
            const ds = await chrome.runtime.sendMessage({ type: 'storage:get', key: 'omnibrain:dataset' }) || [];
            if (!ds.length) return toast('No dataset yet (use Scan Open Tabs)');
            const res = await summarizeMany(ds.map(d => d.text));
            const lang = panel.querySelector('#r-lang').value;
            let out = res.join('\\n\\n---\\n\\n');
            if (lang) out = await translateLocal(out, 'auto', lang, p => {/* progress toast if you want */});
            const box = panel.querySelector('#r-digest'); const pre = panel.querySelector('#r-digest-text');
            pre.textContent = out; box.style.display = 'block';
        } catch (e) { toast('Summarizer/Translator unavailable'); }
    };
    panel.querySelector('#r-cluster')?.addEventListener('click', async () => {
        if (!lm.ok) return;
        const ds = await chrome.runtime.sendMessage({ type: 'storage:get', key: 'omnibrain:dataset' }) || [];
        if (!ds.length) return toast('No dataset yet');
        try {
            const packs = ds.map((d,i)=>`# Doc ${i+1}: ${d.title}\\n${d.text.slice(0,6000)}`);
            let digest = await clusterFindings(packs.join('\\n\\n'));
            const lang = panel.querySelector('#r-lang').value;
            if (lang) digest = await translateLocal(digest, 'auto', lang);
            const box = panel.querySelector('#r-digest'); const pre = panel.querySelector('#r-digest-text');
            pre.textContent = digest; box.style.display = 'block';
        } catch (e) { toast('LanguageModel/Translator unavailable'); }
    });

    // Copywriter
    panel.querySelector('#c-rewrite')?.addEventListener('click', async () => {
        if (!lm.ok) return;
        const text = panel.querySelector('#c-input').value.trim(); if (!text) return toast('Paste some text');
        const style = panel.querySelector('#c-style').value; const platform = panel.querySelector('#c-platform').value;
        try {
            let out = await restyle(text, { style, platform });
            const lang = panel.querySelector('#c-lang').value;
            if (lang) out = await translateLocal(out, 'auto', lang);
            panel.querySelector('#c-out').textContent = out;
        } catch (e) { toast('LanguageModel/Translator unavailable'); }
    });
    panel.querySelector('#c-proof').onclick = async () => {
        const text = panel.querySelector('#c-input').value.trim(); if (!text) return toast('Paste some text');
        try { panel.querySelector('#c-out').textContent = await proof(text, navigator.language.split('-')[0]); }
        catch { toast('Proofreader unavailable'); }
    };

    // Travel
    panel.querySelector('#t-3')?.addEventListener('click', async () => {
        if (!lm.ok) return;
        try {
            const text = document.body?.innerText?.slice(0,150000) || '';
            const brief = await summarizeText(text);
            const out = await restyle(`Summarize for travelers: ${brief}`, { style: 'bullet', platform: 'neutral' });
            panel.querySelector('#t-out').textContent = out;
        } catch { toast('Summarizer/LanguageModel unavailable'); }
    });
    panel.querySelector('#t-phrase')?.addEventListener('click', async () => {
        if (!lm.ok) return;
        try {
            const base = `Ask for directions; Order food; Ask price; Thank you; Where is the station?`;
            const out = await phrasebook(base, { politeness: 'polite' });
            panel.querySelector('#t-out').textContent = out;
        } catch { toast('LanguageModel unavailable'); }
    });

    // Study
    panel.querySelector('#s-flash')?.addEventListener('click', async () => {
        if (!lm.ok) return;
        const txt = (panel.querySelector('#s-input').value.trim() || document.body?.innerText || '').slice(0,150000);
        try { panel.querySelector('#s-out').textContent = await flashcards(txt); }
        catch { toast('LanguageModel unavailable'); }
    });
    panel.querySelector('#s-qa')?.addEventListener('click', async () => {
        if (!lm.ok) return;
        const txt = (panel.querySelector('#s-input').value.trim() || document.body?.innerText || '').slice(0,150000);
        try { panel.querySelector('#s-out').textContent = await qaFromText(txt); }
        catch { toast('LanguageModel unavailable'); }
    });

    // Toggle events
    window.addEventListener('omnibrain:toggle', () => panel.classList.toggle('open'));
    window.addEventListener('omnibrain:open', () => panel.classList.add('open'));
    window.addEventListener('omnibrain:scanned', () => toast('Scan complete'));
})();
