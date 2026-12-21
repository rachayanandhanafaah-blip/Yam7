// Yam7 Pure PWA host (V5.6.2-r11) · รัน yam7.js บนเบราว์เซอร์และ PWA ออฟไลน์ 100% แยกคลัง yam7_vault_v1 ขาดจาก Satta7
// รอบ 3: ยกระบบ AI Auto-Fallback 5 ค่าย (Groq/OpenAI/Gemini/Claude/Custom) + ตั้งค่า API Key + copySafe + Guardrails จาก Satta7
// แยกพื้นที่เก็บข้อมูลขาดจาก Satta7 100%: localStorage prefix y7fs:/y7dir: · IndexedDB Vault ชื่อ yam7_vault_v1 · Cache prefix yam7-
(function (G) {
  "use strict";
  const KEY = "y7fs:", DKEY = "y7dir:";
  const AI_KEY = "y7_ai_cfg_v1";
  const F_AI_CFG = "/Documents/yam7/ai_cfg.json";
  const VAULT_DB = "yam7_vault_v1";
  const VAULT_STORE = "kv";
  const VAULT_KEYS = [
    KEY + "/Documents/yam7/settings.json",
    KEY + "/Documents/yam7/snapshot.json",
    KEY + "/Documents/yam7/journal.json",
    KEY + F_AI_CFG,
    AI_KEY
  ];

  const AI_PROVIDERS = {
    groq:   { label: "Groq (เร็วมาก · GPT-OSS 120B)", url: "https://api.groq.com/openai/v1/chat/completions", model: "openai/gpt-oss-120b", style: "openai" },
    openai: { label: "OpenAI (ChatGPT API · GPT-5.4 mini)", url: "https://api.openai.com/v1/chat/completions", model: "gpt-5.4-mini", style: "openai" },
    gemini: { label: "Google Gemini API (Gemini 3.6 Flash)", url: "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", model: "gemini-3.6-flash", style: "gemini" },
    claude: { label: "Anthropic Claude API (Haiku 5.5)", url: "https://api.anthropic.com/v1/messages", model: "claude-haiku-5-5", style: "anthropic" },
    custom: { label: "Custom OpenAI-Compatible (OpenRouter / DeepSeek / อื่นๆ)", url: "https://openrouter.ai/api/v1/chat/completions", model: "openai/gpt-5.4-mini", style: "openai" }
  };

  function rewritePage(html) {
    return String(html || "").replace(/location\.href\s*=\s*(?=["'`]yam:\/\/)/g, "__y7loc=");
  }

  function withInsets(html, ins) {
    const v = ins || {}, px = n => (Math.max(0, Math.round(+n || 0))) + "px";
    const css = `<style id="y7sa">:root{--y7sat:${px(v.t)};--y7sar:${px(v.r)};--y7sab:${px(v.b)};--y7sal:${px(v.l)}}</style>`;
    const h = String(html || "");
    if (/<style id="y7sa">/.test(h)) return h.replace(/<style id="y7sa">[^<]*<\/style>/, css);
    return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, m => m + css) : css + h;
  }

  function parseVer(t) {
    const x = String(t || "");
    const m = /const BUILD_AT = "([^"]+)"/.exec(x);
    if (m && !isNaN(Date.parse(m[1]))) return { build: m[1], note: "" };
    try {
      const j = JSON.parse(x);
      if (j && typeof j.build === "string" && !isNaN(Date.parse(j.build))) {
        return { build: j.build, note: typeof j.note === "string" ? j.note : "" };
      }
    } catch (e) {}
    return null;
  }
  const buildNewer = (b, cur) => !!(b && cur && Date.parse(b) > Date.parse(cur));

  async function checkUpdate(E, force) {
    const now = E.now ? E.now() : Date.now();
    if (!force && E.last && now - E.last < (E.every || 0)) return null;
    E.last = now;
    const cur = E.cur && E.cur();
    if (!cur) return null;
    let r = null;
    try { r = parseVer(await E.get("version.json?t=" + now.toString(36))); } catch (e) {}
    if (!r) { try { r = parseVer(await E.get("yam7.js?t=" + now.toString(36))); } catch (e) { return null; } }
    if (!r || !buildNewer(r.build, cur) || (E.hidden && E.hidden.has(r.build))) return null;
    if (E.show) E.show(r);
    return r;
  }

  // คัดลอกข้อความแบบ Universal (รองรับทั้ง iOS Safari / Android / Desktop)
  async function copySafe(text, doc) {
    const s = String(text || "");
    try {
      if (G.navigator && G.navigator.clipboard && G.navigator.clipboard.writeText) {
        await G.navigator.clipboard.writeText(s);
        return true;
      }
    } catch (e) {}
    try {
      const d = doc || G.document;
      if (!d || !d.body) return false;
      const ta = d.createElement("textarea");
      ta.value = s;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      d.body.appendChild(ta);
      ta.select();
      try { ta.setSelectionRange(0, s.length); } catch (e) {}
      const ok = d.execCommand && d.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }

  // ระบบเรียก AI 5 ค่ายพร้อม Auto-Fallback (ยกโครงที่ผ่านการทดสอบจาก Satta7 v5.6.3-r010)
  async function executeAiCall(cfg, sysPrompt, usrPrompt, opts) {
    const fetchFn = (opts && opts.fetch) || G.fetch;
    if (typeof fetchFn !== "function") throw new Error("ไม่มีตัวเชื่อมต่อ fetch ในสภาพแวดล้อมนี้");
    const spec = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.groq;
    const rawUrl = (cfg.provider === "custom" && cfg.customUrl) ? cfg.customUrl : spec.url;
    let model = (cfg.model || "").trim() || spec.model;
    const cleanKey = String(cfg.apiKey || "").replace(/[\r\n\s]+/g, "");
    if (!cleanKey) throw new Error("ยังไม่ได้ใส่ API Key");
    if (!/^https?:\/\//i.test(rawUrl)) throw new Error("URL ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://)");
    if (/[^\x21-\x7E]/.test(cleanKey)) throw new Error("API Key มีอักขระที่ไม่รองรับหรือช่องว่าง กรุณาวางคีย์ใหม่");

    const maxTok = (opts && opts.maxTokens) || 1400;
    const isModelErr = (st, msg) => st === 404 || st === 403 || /does not exist|not have access|not found|decommissioned|deprecated|shut down|invalid.*model/i.test(String(msg || ""));
    let resp, text = "", usedModel = model;

    if (spec.style === "gemini") {
      const postGem = async (mName) => {
        const url = rawUrl.replace("{model}", encodeURIComponent(mName)) + `?key=${encodeURIComponent(cleanKey)}`;
        const r = await fetchFn(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: "user", parts: [{ text: usrPrompt }] }],
            generationConfig: { maxOutputTokens: maxTok, temperature: 0.45 }
          })
        });
        const d = await r.json().catch(() => ({}));
        return { r, d };
      };
      let res = await postGem(usedModel);
      resp = res.r; let data = res.d;
      if (!resp.ok && isModelErr(resp.status, data && data.error && data.error.message)) {
        const fallbacks = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash-lite"].filter(m => m !== usedModel);
        for (const fb of fallbacks) {
          const tryRes = await postGem(fb);
          resp = tryRes.r; data = tryRes.d;
          if (resp.ok || resp.status === 429) { usedModel = fb; break; }
        }
      }
      if (resp.status === 429) return { ok: false, status: 429, error: "โควตา AI เต็มชั่วคราว (HTTP 429) กรุณารอสักครู่แล้วลองใหม่" };
      if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${(data.error && data.error.message) || resp.statusText}`);
      text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else if (spec.style === "anthropic") {
      const postAnt = async (mName) => {
        const r = await fetchFn(rawUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": cleanKey,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true"
          },
          body: JSON.stringify({ model: mName, max_tokens: maxTok, system: sysPrompt, messages: [{ role: "user", content: usrPrompt }] })
        });
        const d = await r.json().catch(() => ({}));
        return { r, d };
      };
      let res = await postAnt(usedModel);
      resp = res.r; let data = res.d;
      if (!resp.ok && isModelErr(resp.status, data && data.error && data.error.message)) {
        const fallbacks = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-haiku-4-5"].filter(m => m !== usedModel);
        for (const fb of fallbacks) {
          const tryRes = await postAnt(fb);
          resp = tryRes.r; data = tryRes.d;
          if (resp.ok || resp.status === 429) { usedModel = fb; break; }
        }
      }
      if (resp.status === 429) return { ok: false, status: 429, error: "โควตา AI เต็มชั่วคราว (HTTP 429) กรุณารอสักครู่แล้วลองใหม่" };
      if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${(data.error && data.error.message) || resp.statusText}`);
      text = (data.content && data.content.find(c => c && c.type === "text")?.text) || data.content?.[0]?.text || "";
    } else {
      const isGroq = (cfg.provider === "groq") || /api\.groq\.com/i.test(rawUrl);
      const isOpenAi = (cfg.provider === "openai") || /api\.openai\.com/i.test(rawUrl);
      const postOai = async (mName, useMaxCompletion, omitTemp) => {
        const payload = { model: mName, messages: [{ role: "system", content: sysPrompt }, { role: "user", content: usrPrompt }] };
        if (!omitTemp) payload.temperature = 0.45;
        if (useMaxCompletion) payload.max_completion_tokens = maxTok; else payload.max_tokens = maxTok;
        const r = await fetchFn(rawUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${cleanKey}` },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        return { r, d };
      };
      const callWithCompat = async (mName) => {
        const preferMaxComp = isOpenAi && /^gpt-5|^o[1-9]/i.test(mName);
        let res = await postOai(mName, preferMaxComp, false);
        const errMsg = (res.d && res.d.error && res.d.error.message) || "";
        if (!res.r.ok && res.r.status === 400 && /max_tokens|max_completion_tokens|temperature/i.test(errMsg)) {
          const needMaxComp = /max_completion_tokens/i.test(errMsg) ? true : (/max_tokens/i.test(errMsg) ? !preferMaxComp : preferMaxComp);
          res = await postOai(mName, needMaxComp, /temperature/i.test(errMsg));
        }
        return res;
      };
      let res = await callWithCompat(usedModel);
      resp = res.r; let data = res.d;
      if (!resp.ok && isModelErr(resp.status, data && data.error && data.error.message)) {
        let fallbacks = [];
        if (isGroq) {
          fallbacks = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"].filter(m => m !== usedModel);
        } else if (isOpenAi) {
          fallbacks = ["gpt-5.4-mini", "gpt-5.4-nano", "gpt-4o-mini"].filter(m => m !== usedModel);
        }
        for (const fb of fallbacks) {
          const tryRes = await callWithCompat(fb);
          resp = tryRes.r; data = tryRes.d;
          if (resp.ok || resp.status === 429) { usedModel = fb; break; }
        }
      }
      if (resp.status === 429) return { ok: false, status: 429, error: "โควตา AI เต็มชั่วคราว (HTTP 429) กรุณารอสักครู่แล้วลองใหม่" };
      if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${(data.error && data.error.message) || resp.statusText}`);
      text = data.choices?.[0]?.message?.content || "";
    }

    if (opts && typeof opts.sanitize === "function") text = opts.sanitize(text);
    return { ok: true, text, provider: cfg.provider, providerLabel: spec.label.split(" ")[0], model: usedModel };
  }

  function createHost(A) {
    const st = A.store;
    const __AI_CACHE = {};
    const fmObj = {
      documentsDirectory: () => "/Documents",
      joinPath: (a, b) => String(a).replace(/\/+$/, "") + "/" + String(b).replace(/^\/+/, ""),
      fileExists: p => st.getItem(KEY + p) !== null || st.getItem(DKEY + p) !== null,
      isDirectory: p => st.getItem(DKEY + p) !== null,
      createDirectory: p => { st.setItem(DKEY + p, "1"); },
      readString: p => { const v = st.getItem(KEY + p); return v === null ? null : v; },
      writeString: (p, s) => { st.setItem(KEY + p, String(s)); if (A.onWrite) A.onWrite(p); },
      copy: (a, b) => { const v = st.getItem(KEY + a); if (v !== null) st.setItem(KEY + b, v); },
      remove: p => { st.removeItem(KEY + p); st.removeItem(DKEY + p); }
    };
    const FileManager = { local: () => fmObj, iCloud: () => fmObj };
    const Timer = {
      schedule: (ms, repeat, fn) => {
        const id = repeat ? setInterval(fn, ms) : setTimeout(fn, ms);
        return { invalidate: () => (repeat ? clearInterval(id) : clearTimeout(id)) };
      }
    };
    const Script = { complete: () => {}, name: () => "Yam7" };
    const config = { runsInApp: true };
    const args = { shortcutParameter: null, queryParameters: {}, widgetParameter: "" };
    const Calendar = { forEvents: async () => [] };
    const CalendarEvent = { between: async () => [] };
    const Pasteboard = { copy: s => copySafe(s), copyString: s => copySafe(s) };

    function getAiCfg() {
      try {
        const raw = fmObj.readString(F_AI_CFG) || st.getItem(AI_KEY) || "{}";
        const o = JSON.parse(raw);
        return {
          provider: o.provider || "groq",
          apiKey: String(o.apiKey || "").trim(),
          model: String(o.model || "").trim(),
          customUrl: String(o.customUrl || "").trim()
        };
      } catch (e) { return { provider: "groq", apiKey: "", model: "", customUrl: "" }; }
    }
    function setAiCfg(cfg) {
      const clean = {
        provider: (cfg && cfg.provider) || "groq",
        apiKey: String((cfg && cfg.apiKey) || "").replace(/[\r\n\s]+/g, ""),
        model: String((cfg && cfg.model) || "").trim(),
        customUrl: String((cfg && cfg.customUrl) || "").trim()
      };
      try { st.setItem(AI_KEY, JSON.stringify(clean)); } catch (e) {}
      try {
        if (!fmObj.isDirectory("/Documents/yam7")) fmObj.createDirectory("/Documents/yam7");
        fmObj.writeString(F_AI_CFG, JSON.stringify(clean));
      } catch (e) {}
      return clean;
    }
    function clearAiCfg() {
      try { st.removeItem(AI_KEY); } catch (e) {}
      try { fmObj.writeString(F_AI_CFG, "{}"); } catch (e) {}
    }

    async function askHoraryAi(req) {
      const cfg = getAiCfg();
      if (!cfg.apiKey) {
        return { ok: false, reason: "no_api_key", message: "ยังไม่ได้ตั้งค่า API Key (รองรับ Groq ฟรี, OpenAI, Gemini, Claude และค่ายอื่น)" };
      }
      const spec = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.groq;
      const cacheKey = [req.cacheId || "", req.mode || "user", req.question || "", cfg.provider, cfg.model || spec.model].join("|");
      if (!req.force && __AI_CACHE[cacheKey]) {
        return { ok: true, cached: true, text: __AI_CACHE[cacheKey], providerLabel: spec.label.split(" ")[0], model: cfg.model || spec.model };
      }
      try {
        const res = await executeAiCall(cfg, req.systemPrompt, req.userPrompt, {
          maxTokens: req.maxTokens || 1400,
          sanitize: req.sanitize,
          fetch: A.fetch || G.fetch
        });
        if (res.ok && res.text) __AI_CACHE[cacheKey] = res.text;
        return res;
      } catch (err) {
        return { ok: false, reason: "error", error: String(err && err.message || err) };
      }
    }

    const HOST_MENU = [];
    if (A.openAiSettings) HOST_MENU.push({ label: "🤖 ตั้งค่า API / AI (5 ค่าย)", run: () => A.openAiSettings() });
    if (A.refresh) HOST_MENU.push({ label: "🚀 อัปเดตแอป & เคลียร์แคช (API/ดวงไม่หาย)", run: () => A.refresh() });

    class Alert {
      constructor() { this.title = ""; this.message = ""; this._a = []; this._c = null; }
      addAction(t) { this._a.push(String(t)); }
      addDestructiveAction(t) { this._a.push(String(t)); }
      addCancelAction(t) { this._c = String(t); }
      async present() {
        const isMain = /^⏱️/.test(this.title);
        const extra = isMain ? HOST_MENU.map(x => x.label) : [];
        bump();
        const i = await A.dialog({ title: this.title, message: this.message, actions: this._a.concat(extra), cancel: this._c });
        if (i >= this._a.length && HOST_MENU[i - this._a.length]) {
          await HOST_MENU[i - this._a.length].run();
          return -1;
        }
        return i;
      }
      presentAlert() { return this.present(); }
      presentSheet() { return this.present(); }
    }

    const ShareSheet = {
      present: async items => {
        const t = (items || []).map(x => String(x)).join("\n");
        const r = A.share ? await A.share(t) : "none";
        bump();
        return { completed: r === "shared" || r === "copied", activity_type: r };
      }
    };

    let CUR = null, HTML = "", SEQ = 0, waiters = [];
    const bump = () => { SEQ++; const w = waiters; waiters = []; w.forEach(f => f()); };
    const waitNext = ms => new Promise(res => {
      const s0 = SEQ; let t = null;
      const f = () => { if (t) clearTimeout(t); res(SEQ !== s0); };
      waiters.push(f);
      t = setTimeout(() => { waiters = waiters.filter(x => x !== f); res(false); }, ms);
    });

    class WebView {
      constructor() { this.shouldAllowRequest = null; CUR = this; }
      async loadHTML(html) { HTML = rewritePage(html); await A.render(HTML); bump(); }
      async evaluateJavaScript(code) { return A.evalPage ? A.evalPage(String(code)) : null; }
      async present() { return new Promise(() => {}); }
    }

    function nav(u) {
      const url = String(u || "");
      if (url === "yam://aisettings" && A.openAiSettings) {
        A.openAiSettings();
        return false;
      }
      if (url === "yam://hardrefresh" && A.refresh) {
        A.refresh();
        return false;
      }
      if (url === "yam://journal" && A.openJournal) {
        A.openJournal();
        return false;
      }
      if (url === "yam://reflib" && A.openRefLibrary) {
        A.openRefLibrary();
        return false;
      }
      if (CUR && typeof CUR.shouldAllowRequest === "function") {
        return CUR.shouldAllowRequest({ url });
      }
      return false;
    }

    return {
      VAULT_DB, KEY, DKEY, AI_KEY, AI_PROVIDERS,
      nav, waitNext, html: () => HTML, copySafe,
      getAiCfg, setAiCfg, clearAiCfg, askHoraryAi,
      openAiSettings: () => (A.openAiSettings ? A.openAiSettings() : Promise.resolve(false)),
      promptProPin: verifyFn => (A.promptProPin ? A.promptProPin(verifyFn) : Promise.resolve(false)),
      refreshApp: () => (A.refresh ? A.refresh() : Promise.resolve()),
      openJournal: () => (A.openJournal ? A.openJournal() : Promise.resolve()),
      openRefLibrary: () => (A.openRefLibrary ? A.openRefLibrary() : Promise.resolve()),
      globals: { FileManager, WebView, Alert, Script, Timer, ShareSheet, Calendar, CalendarEvent, config, args, Pasteboard }
    };
  }

  G.Yam7HostCore = { createHost, executeAiCall, AI_PROVIDERS, rewritePage, withInsets, parseVer, buildNewer, checkUpdate, copySafe, VAULT_DB, KEY, DKEY, AI_KEY, VAULT_KEYS };

  // ================= adapter ฝั่งเบราว์เซอร์ =================
  if (typeof G.document === "undefined") return;
  const D = G.document, frame = D.getElementById("app");
  if (!frame) return;

  // สูตร Satta7: บน iOS standalone (black-translucent) ค่า 100%/100dvh/innerHeight สั้นกว่าจอจริงเท่าแถบนาฬิกา
  // วัดความสูงจอจริง (screen.height) แล้วยืด iframe ให้เต็มขอบล่างเฉพาะ iOS standalone (ไม่กระทบ Android)
  function fitFrame() {
    try {
      const sc = G.screen || {}, iw = G.innerWidth || 0, ih = G.innerHeight || 0;
      const portrait = ih >= iw;
      const full = portrait ? Math.max(sc.width || 0, sc.height || 0) : Math.min(sc.width || 0, sc.height || 0);
      const ua = (G.navigator && G.navigator.userAgent) || "";
      const isIOS = /iP(hone|ad|od)/.test(ua) || (G.navigator && G.navigator.platform === "MacIntel" && G.navigator.maxTouchPoints > 1);
      const iosStandalone = (G.navigator && G.navigator.standalone === true) ||
        (isIOS && G.matchMedia && G.matchMedia("(display-mode: standalone)").matches);
      const gap = full - ih;
      if (iosStandalone && gap > 0 && gap <= 160) {
        const px = full + "px";
        D.documentElement.style.height = px;
        D.body.style.height = px;
        frame.style.height = px;
      } else {
        D.documentElement.style.height = "";
        D.body.style.height = "";
        frame.style.height = "";
      }
    } catch (e) {}
  }
  function syncThemeColor() {
    try {
      if (!pageWin || !pageWin.document) return;
      const cs = pageWin.getComputedStyle(pageWin.document.documentElement);
      const bg = (cs.getPropertyValue("--bg1") || cs.getPropertyValue("--bg3") || "").trim();
      if (!bg) return;
      D.querySelectorAll('meta[name="theme-color"]').forEach(m => {
        m.removeAttribute("media");
        if (m.getAttribute("content") !== bg) m.setAttribute("content", bg);
      });
      D.documentElement.style.background = bg;
      D.body.style.background = bg;
      frame.style.background = bg;
    } catch (e) {}
  }
  fitFrame();
  G.addEventListener("resize", () => { fitFrame(); });
  G.addEventListener("orientationchange", () => { setTimeout(() => { fitFrame(); }, 300); });

  let store;
  try { G.localStorage.setItem("y7t", "1"); G.localStorage.removeItem("y7t"); store = G.localStorage; }
  catch (e) {
    const m = {};
    store = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
    G.__Y7_NOSTORE = true;
  }

  function el(tag, attrs, kids) {
    const e = D.createElement(tag);
    Object.assign(e, attrs || {});
    (kids || []).forEach(k => e.appendChild(typeof k === "string" ? D.createTextNode(k) : k));
    return e;
  }

  function vaultOpen() {
    return new Promise(res => {
      try {
        if (!G.indexedDB) return res(null);
        const rq = G.indexedDB.open(VAULT_DB, 1);
        rq.onupgradeneeded = () => { try { rq.result.createObjectStore(VAULT_STORE); } catch (e) {} };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function vaultBackup() {
    try {
      const db = await vaultOpen(); if (!db) return;
      const snap = {};
      VAULT_KEYS.forEach(k => { try { const v = store.getItem(k); if (v !== null && v !== undefined) snap[k] = v; } catch (e) {} });
      if (!Object.keys(snap).length) return;
      await new Promise(res => {
        try {
          const tx = db.transaction(VAULT_STORE, "readwrite");
          tx.objectStore(VAULT_STORE).put(snap, "backup");
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        } catch (e) { res(false); }
      });
    } catch (e) {}
  }
  async function vaultRestoreIfNeeded() {
    try {
      const db = await vaultOpen(); if (!db) return;
      const snap = await new Promise(res => {
        try {
          const tx = db.transaction(VAULT_STORE, "readonly");
          const rq = tx.objectStore(VAULT_STORE).get("backup");
          rq.onsuccess = () => res(rq.result || null);
          rq.onerror = () => res(null);
        } catch (e) { res(null); }
      });
      if (!snap || typeof snap !== "object") return;
      VAULT_KEYS.forEach(k => { try { if (snap[k] && !store.getItem(k)) store.setItem(k, snap[k]); } catch (e) {} });
      if (store.getItem(KEY + "/Documents/yam7/settings.json") || store.getItem(KEY + F_AI_CFG)) {
        try { store.setItem(DKEY + "/Documents/yam7", "1"); } catch (e) {}
      }
    } catch (e) {}
  }

  vaultRestoreIfNeeded().then(() => vaultBackup());
  G.addEventListener("pagehide", () => { vaultBackup(); });
  D.addEventListener("visibilitychange", () => { if (D.visibilityState === "hidden") vaultBackup(); });

  let closeDlg = null;
  function dialog(o) {
    return new Promise(res => {
      const box = el("div", { className: "dlg" }), wrap = el("div", { className: "dlgw" }, [box]);
      const done = i => { wrap.remove(); closeDlg = null; res(i); };
      if (o.title) box.appendChild(el("div", { className: "dt" }, [o.title]));
      if (o.message) box.appendChild(el("div", { className: "dm" }, [String(o.message)]));
      (o.actions || []).forEach((t, i) => box.appendChild(el("button", { className: "db", onclick: () => done(i) }, [t])));
      if (o.cancel) box.appendChild(el("button", { className: "db dc", onclick: () => done(-1) }, [o.cancel]));
      wrap.addEventListener("click", e => { if (e.target === wrap && o.cancel) done(-1); });
      closeDlg = () => done(-1);
      D.body.appendChild(wrap);
    });
  }

  function openAiSettings() {
    return new Promise(res => {
      const cur = H.getAiCfg();
      const box = el("div", { className: "dlg" }), wrap = el("div", { className: "dlgw" }, [box]);
      const done = saved => { wrap.remove(); closeDlg = null; res(saved); };
      box.appendChild(el("div", { className: "dt" }, ["🤖 ตั้งค่า AI โหราจับยาม (5 ค่าย)"]));
      box.appendChild(el("div", { className: "dm" }, ["คีย์ของคุณเก็บเฉพาะในเครื่องนี้และสำรองใน yam7_vault_v1 แยกขาดจาก Satta7"]));

      const sel = el("select", { className: "db", style: "margin-bottom:8px;" });
      Object.keys(AI_PROVIDERS).forEach(k => {
        const opt = el("option", { value: k }, [AI_PROVIDERS[k].label]);
        sel.appendChild(opt);
      });
      sel.value = cur.provider || "groq";
      const inKey = el("input", { type: "password", className: "db", placeholder: "วาง API Key ที่นี่...", value: cur.apiKey || "" });
      const inMod = el("input", { type: "text", className: "db", placeholder: "ชื่อ Model (เว้นว่างเพื่อใช้ค่าแนะนำ + Auto-Fallback)", value: cur.model || "" });
      const inUrl = el("input", { type: "text", className: "db", placeholder: "Custom Endpoint URL (เฉพาะโหมด Custom)", value: cur.customUrl || "", style: cur.provider === "custom" ? "" : "display:none" });
      sel.onchange = () => { inUrl.style.display = sel.value === "custom" ? "" : "none"; };

      const btnSave = el("button", { className: "db", style: "background:#ecdaae;color:#141a2b;text-align:center;", onclick: () => {
        H.setAiCfg({ provider: sel.value, apiKey: inKey.value, model: inMod.value, customUrl: inUrl.value });
        vaultBackup();
        done(true);
      } }, ["💾 บันทึกการตั้งค่า AI"]);
      const btnClr = el("button", { className: "db dc", onclick: () => { H.clearAiCfg(); vaultBackup(); done(true); } }, ["🗑️ ล้าง API Key"]);
      const btnX = el("button", { className: "db dc", onclick: () => done(false) }, ["ปิด"]);

      [sel, inKey, inMod, inUrl, btnSave, btnClr, btnX].forEach(n => box.appendChild(n));
      wrap.addEventListener("click", e => { if (e.target === wrap) done(false); });
      closeDlg = () => done(false);
      D.body.appendChild(wrap);
    });
  }

  function openProPinDialog(verifyFn) {
    return new Promise(res => {
      const box = el("div", { className: "dlg" }), wrap = el("div", { className: "dlgw" }, [box]);
      const done = ok => { wrap.remove(); closeDlg = null; res(!!ok); };
      box.appendChild(el("div", { className: "dt" }, ["🔒 ปลดล็อกโหมดนักทำนาย"]));
      box.appendChild(el("div", { className: "dm" }, ["กรุณาใส่รหัสผ่านเพื่อเข้าใช้งานโหมดนักทำนาย"]));
      const inPin = el("input", { type: "password", inputMode: "numeric", autocomplete: "off", className: "db", placeholder: "ใส่รหัสผ่าน..." });
      const errEl = el("div", { className: "dm", style: "color:#f87171;margin-top:8px;margin-bottom:4px;display:none;" }, ["รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่"]);
      const submit = () => {
        if (typeof verifyFn === "function" && verifyFn(inPin.value)) {
          done(true);
        } else {
          errEl.style.display = "";
          inPin.value = "";
          try { inPin.focus(); } catch (e) {}
        }
      };
      inPin.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
      const btnGo = el("button", { className: "db", style: "background:#ecdaae;color:#141a2b;text-align:center;", onclick: submit }, ["🔓 ปลดล็อก"]);
      const btnX = el("button", { className: "db dc", onclick: () => done(false) }, ["ยกเลิก"]);
      [inPin, errEl, btnGo, btnX].forEach(n => box.appendChild(n));
      wrap.addEventListener("click", e => { if (e.target === wrap) done(false); });
      closeDlg = () => done(false);
      D.body.appendChild(wrap);
      setTimeout(() => { try { inPin.focus(); } catch (e) {} }, 60);
    });
  }

  function openJournalModal() {
    return new Promise(res => {
      const wrap = el("div", { className: "dlgw" });
      const box = el("div", { className: "dlg" });
      wrap.appendChild(box);
      const done = () => { wrap.remove(); closeDlg = null; res(); };
      const draw = () => {
        box.innerHTML = "";
        const y7 = G.YAM7 || {};
        const list = y7.readJournal ? y7.readJournal() : [];
        const st = y7.journalStats ? y7.journalStats(list) : { total: 0, resolved: 0, hit: 0, partial: 0, miss: 0, hitRatePct: 0 };
        const omMap = y7.OUTCOME_META || { pending: { ic: "⏳", label: "รอเฉลย" }, hit: { ic: "✅", label: "ตรง" }, partial: { ic: "〰️", label: "ใกล้เคียง" }, miss: { ic: "❌", label: "ไม่ตรง" } };
        box.appendChild(el("div", { className: "dt" }, ["📓 สมุดบันทึกผลจับยาม"]));
        box.appendChild(el("div", { className: "dm" }, [
          st.total
            ? `ทั้งหมด ${st.total} เรื่อง · เฉลยแล้ว ${st.resolved} (ตรง ${st.hit} · ใกล้เคียง ${st.partial} · ไม่ตรง ${st.miss}${st.resolved ? ` · แม่นยำ ${st.hitRatePct}%` : ""})`
            : "ยังไม่มีรายการบันทึก กดปุ่มด้านล่างเพื่อบันทึกผังจับยามตอนนี้ลง yam7_vault_v1"
        ]));
        const qIn = el("input", {
          type: "text",
          placeholder: "พิมพ์เรื่องที่ถาม (เว้นว่างได้)",
          style: "width:100%;padding:10px 11px;border-radius:11px;border:1px solid rgba(165,190,235,.22);background:#0f172a;color:#edf1fa;font-size:14px;font-family:inherit;margin-bottom:8px;box-sizing:border-box;"
        });
        box.appendChild(qIn);
        box.appendChild(el("button", {
          className: "db",
          style: "background:#ecdaae;color:#141a2b;text-align:center;margin-bottom:10px;",
          onclick: async () => {
            const qTxt = (qIn.value || "").trim() || "บันทึกผังจับยาม";
            if (y7.computeAll && y7.saveJournalEntry) {
              const snap = await y7.computeAll(new Date(), { source: "pwa" });
              y7.saveJournalEntry(snap, qTxt);
              await vaultBackup();
              draw();
            } else {
              H.nav("yam://jadd?q=" + encodeURIComponent(qTxt));
              setTimeout(draw, 250);
            }
          }
        }, ["➕ บันทึกผังจับยามตอนนี้"]));

        if (list.length) {
          list.slice(0, 20).forEach(e => {
            const om = omMap[e.outcome] || omMap.pending;
            const cs = e.chartSnapshot || {};
            const card = el("div", { style: "padding:10px 11px;border-radius:12px;background:#0f172a;border:1px solid rgba(165,190,235,.16);margin-bottom:8px;" });
            card.appendChild(el("div", { style: "font-weight:700;font-size:13.5px;color:#edf1fa;margin-bottom:3px;" }, [`${e.question} (${e.dateThai} ${e.hm})`]));
            card.appendChild(el("div", { style: "font-size:12px;color:#9eb0d0;margin-bottom:7px;line-height:1.45;" }, [
              `${(e.decision && e.decision.badge) || ""} · ยาม ${cs.yamNo || "-"} ${cs.yamLord || ""} (${cs.subName || ""}) · ลัคนา${cs.lagnaHouse || ""} · ${om.ic} ${om.label}`
            ]));
            const row = el("div", { style: "display:flex;gap:5px;flex-wrap:wrap;" });
            [["hit", "✅ ตรง"], ["partial", "〰️ ใกล้เคียง"], ["miss", "❌ ไม่ตรง"]].forEach(([code, lbl]) => {
              const on = e.outcome === code;
              row.appendChild(el("button", {
                style: `border:0;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;background:${on ? "#ecdaae" : "#212e4d"};color:${on ? "#141a2b" : "#edf1fa"};`,
                onclick: () => { if (y7.resolveJournalEntry) { y7.resolveJournalEntry(e.id, code); vaultBackup(); draw(); } }
              }, [lbl]));
            });
            row.appendChild(el("button", {
              style: "border:0;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;background:#2a1b24;color:#f87171;margin-left:auto;",
              onclick: () => { if (y7.deleteJournalEntry) { y7.deleteJournalEntry(e.id); vaultBackup(); draw(); } }
            }, ["🗑️ ลบ"]));
            card.appendChild(row);
            box.appendChild(card);
          });
        }
        box.appendChild(el("button", { className: "db dc", onclick: done }, ["ปิด"]));
      };
      draw();
      wrap.addEventListener("click", e => { if (e.target === wrap) done(); });
      closeDlg = done;
      D.body.appendChild(wrap);
    });
  }


  function openRefLibraryModal() {
    return new Promise(res => {
      const wrap = el("div", { className: "dlgw" });
      const box = el("div", { className: "dlg", style: "max-width:520px;max-height:86vh;" });
      wrap.appendChild(box);
      const done = () => { wrap.remove(); closeDlg = null; res(); };
      let tab = 0;
      const draw = () => {
        box.innerHTML = "";
        const y7 = G.YAM7 || {};
        const data = y7.getRefLibraryData ? y7.getRefLibraryData() : { general: [], tipsByGrp: {}, yamRules: [] };
        box.appendChild(el("div", { className: "dt" }, ["📚 คลังตำรา & หลักการอ่าน"]));
        box.appendChild(el("div", { className: "dm" }, ["รวมหลักการอ่าน เกร็ดจับยาม และวิธีไล่ยามสำหรับศึกษาเพิ่มเติม (โหมดนักพยากรณ์)"]));
        const tabs = [
          ["หลักการอ่าน", data.general.length],
          ["เกร็ดจับยาม", Object.values(data.tipsByGrp).reduce((s, a) => s + a.length, 0)],
          ["วิธีไล่ยาม", data.yamRules.length]
        ];
        const tbar = el("div", { style: "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px;" });
        tabs.forEach(([lbl, cnt], i) => {
          const on = tab === i;
          tbar.appendChild(el("button", {
            style: `border:1px solid rgba(165,190,235,.22);border-radius:10px;padding:8px 6px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;background:${on ? "#ecdaae" : "#0f172a"};color:${on ? "#141a2b" : "#edf1fa"};`,
            onclick: () => { tab = i; draw(); }
          }, [`${lbl} (${cnt})`]));
        });
        box.appendChild(tbar);

        const body = el("div", { style: "display:grid;gap:8px;margin-bottom:10px;" });
        const mkCard = (title, text) => {
          const c = el("div", { style: "padding:10px 12px;border-radius:12px;background:#0f172a;border:1px solid rgba(165,190,235,.16);" });
          c.appendChild(el("div", { style: "font-weight:800;font-size:13.5px;color:#ecdaae;margin-bottom:4px;" }, [title]));
          c.appendChild(el("div", { style: "font-size:13px;line-height:1.58;color:#dfe5f2;" }, [text]));
          return c;
        };
        if (tab === 0) {
          data.general.forEach(item => body.appendChild(mkCard(item.title, item.text)));
        } else if (tab === 1) {
          Object.entries(data.tipsByGrp).forEach(([grp, arr]) => {
            body.appendChild(el("div", { style: "font-weight:800;font-size:13px;color:#9eb0d0;margin-top:6px;" }, [`▸ ${grp} (${arr.length})`]));
            arr.forEach(item => body.appendChild(mkCard(item.title, item.text)));
          });
        } else {
          data.yamRules.forEach(item => body.appendChild(mkCard(item.title, item.text)));
        }
        box.appendChild(body);
        box.appendChild(el("button", { className: "db dc", onclick: done }, ["ปิด"]));
      };
      draw();
      wrap.addEventListener("click", e => { if (e.target === wrap) done(); });
      closeDlg = done;
      D.body.appendChild(wrap);
    });
  }

  async function refreshApp() {
    await vaultBackup();
    try {
      const sw = G.navigator.serviceWorker, here = new URL("./", G.location.href).href;
      if (sw && sw.getRegistrations) {
        const rs = await sw.getRegistrations();
        await Promise.all(rs.filter(r => !r.scope || r.scope.indexOf(here) === 0).map(r => r.unregister()));
      }
    } catch (e) {}
    try {
      if (G.caches) {
        const ks = await G.caches.keys();
        await Promise.all(ks.filter(k => /^yam7-/.test(k)).map(k => G.caches.delete(k)));
      }
    } catch (e) {}
    try {
      await Promise.all(["./", "index.html", "host.js", "yam7.js", "version.json", "sw.js"].map(f => G.fetch(f, { cache: "reload" }).catch(() => null)));
    } catch (e) {}
    try {
      const u = new URL(G.location.href);
      u.searchParams.set("u", Date.now().toString(36));
      G.location.replace(u.toString());
    } catch (e) { G.location.reload(); }
  }

  async function share(text) {
    try { if (G.navigator.share) { await G.navigator.share({ text }); return "shared"; } } catch (e) { if (e && e.name === "AbortError") return "cancel"; }
    if (await copySafe(text, D)) {
      await dialog({ title: "คัดลอกข้อความแล้ว", message: text, actions: [], cancel: "ปิด" });
      return "copied";
    }
    await dialog({ title: "ข้อความสรุป", message: text, actions: [], cancel: "ปิด" });
    return "shown";
  }

  let pageWin = null;
  function render(html) {
    return new Promise(res => {
      const onLoad = () => {
        frame.removeEventListener("load", onLoad);
        try {
          pageWin = frame.contentWindow;
          const doc = pageWin.document;
          Object.defineProperty(pageWin, "__y7loc", { configurable: true, set: v => { H.nav(v); } });
          doc.addEventListener("click", e => {
            const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
            if (!a) return;
            const href = a.getAttribute("href") || "";
            if (/^yam:\/\//.test(href)) { e.preventDefault(); H.nav(href); }
          });
        } catch (e) {}
        fitFrame(); syncThemeColor();
        res();
      };
      frame.addEventListener("load", onLoad);
      const readSafeInsets = () => {
        try {
          const p = D.createElement("div");
          p.style.cssText = "position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
          D.body.appendChild(p);
          const cs = G.getComputedStyle(p);
          const ins = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
          p.remove();
          return ins;
        } catch (e) { return { t: 0, r: 0, b: 0, l: 0 }; }
      };
      frame.srcdoc = withInsets(html, readSafeInsets());
    });
  }

  function evalPage(code) {
    try { return pageWin ? pageWin.eval(code) : null; } catch (e) { return null; }
  }

  const H = createHost({
    store, render, evalPage, dialog, share,
    openAiSettings,
    promptProPin: openProPinDialog,
    openJournal: openJournalModal,
    openRefLibrary: openRefLibraryModal,
    refresh: refreshApp,
    onWrite: () => { vaultBackup(); }
  });

  Object.assign(G, H.globals);
  G.Y7HOST = H;

  const UPD = {
    every: 10 * 60e3, hidden: new Set(), last: 0,
    cur: () => G.Y7_BUILD_AT || "",
    get: async u => { const r = await G.fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.text(); },
    show: r => {
      if (D.getElementById("y7upd")) return;
      const go = el("button", { className: "go", onclick: async () => { go.disabled = true; go.textContent = "กำลังอัปเดต…"; await refreshApp(); } }, ["อัปเดต"]);
      const x = el("button", { className: "x", onclick: () => { UPD.hidden.add(r.build); bar.remove(); } }, ["✕"]);
      const bar = el("div", { id: "y7upd", role: "status" }, [el("span", {}, ["มีรุ่นใหม่ของ Yam7"]), go, x]);
      D.body.appendChild(bar);
    }
  };

  if (/^https?:$/.test(G.location.protocol)) {
    G.addEventListener("load", () => { setTimeout(() => checkUpdate(UPD, true), 1500); });
    D.addEventListener("visibilitychange", () => { if (D.visibilityState === "visible") checkUpdate(UPD); });
    setInterval(() => checkUpdate(UPD), 30 * 60e3);
    if ("serviceWorker" in G.navigator) {
      G.addEventListener("load", () => { G.navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {}); });
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
