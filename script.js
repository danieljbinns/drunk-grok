/* Drunk Grok vs Toxic Ex: one question, two locked personas, side by side. "Make it worse" escalates.
 * BYOP (Bring Your Own Pollen) via Pollinations Connect. No API key is embedded.
 * Docs: https://gen.pollinations.ai/docs/llm.txt?section=byop
 */
(function (root) {
  'use strict';

  var GEN_URL = 'https://gen.pollinations.ai';
  var ENTER_URL = 'https://enter.pollinations.ai';
  var CHAT_PATH = '/v1/chat/completions';
  var MODELS_PATH = '/text/models';
  var TIMEOUT_MS = 60000;
  var MAX_LEVEL = 5;
  var CONNECT_BUDGET = 5, CONNECT_EXPIRY_DAYS = 7, CONNECT_MODELS = 'text';

  // Lock order, verified against GET https://gen.pollinations.ai/text/models on 2026-11-15
  // (official, healthy, not paid_only). Any other official non-paid xAI model is tried next,
  // then a non-Grok fallback.
  var GROK_PREFS = ['x-ai/grok-4.20', 'x-ai/grok-4.6', 'x-ai/grok-4.3'];
  var NON_GROK_FALLBACKS = ['openai/gpt-5.4-nano', 'deepseek/deepseek-v4.1-flash', 'z-ai/glm-5.3-flash'];
  var DEFAULT_MODEL = { name: 'x-ai/grok-4.20', title: 'Grok 4.20', publisher: 'xAI' };
  // Free mode (no account): the rate-limited Pollinations Classic API. Free covers the first answer plus FREE_MAX_LEVEL - 1 escalations.
  var CLASSIC_URL = 'https://text.pollinations.ai/openai', FREE_MAX_LEVEL = 2;
  var CLASSIC_MODEL = { name: 'openai', title: 'free Classic model', publisher: 'Pollinations' };
  var SITE = 'grok-personas.pollinations.app';
  var QOTD = [
    'Should I text my ex happy birthday?', 'Is it weird to eat cereal for dinner?', 'How do I tell my roommate to do the dishes?', 'Should I quit my job to become a DJ?',
    'Is pineapple on pizza a crime?', 'How do I get my cat to respect me?', 'Should I go to the gym or take a nap?', 'What should I get my mom for her birthday?',
    'Is it okay to reply-all?', 'How do I survive a family dinner?', 'Should I learn guitar at 35?', 'Is it rude to leave a party without saying bye?',
    'What should I name my sourdough starter?', 'How do I become a morning person?', 'Should I adopt a second cat?', 'How many plants is too many plants?',
    'Should I get bangs?', 'Is it okay to wear socks with sandals?', 'How do I ask for a raise?', 'Should I read the book or watch the movie?',
    'What do I say on a first date?', 'Should I move to a new city?', 'Is it okay to double text?', 'How do I stop doomscrolling at 2 AM?',
    'Should I buy a standing desk?', 'How do I make friends as an adult?', 'Is it weird to bring my own snacks to the movies?', 'Should I start a podcast?',
    'How do I tell my friend their band is bad?', 'Should I go camping this weekend?', 'Is it okay to skip leg day?', 'What should I cook tonight?',
    'Should I learn to cook or keep ordering takeout?', 'How do I stop hitting snooze?', 'Should I get a tattoo?', 'Is it okay to regift a present?',
    'How do I survive Monday?', 'Should I clean my room or wait until it cleans itself?', 'Is it okay to wear pajamas on a video call?', 'Should I learn a new language?'
  ];
  function dayNumber(d) { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function questionOfTheDay(d) { return QOTD[dayNumber(d) % QOTD.length]; }
  /** Greedy word wrap for canvas text. measure(str) -> width. */
  function wrapText(text, maxWidth, measure) {
    var out = [];
    String(text || '').split(/\n+/).forEach(function (para) {
      var line = '';
      para.split(/\s+/).forEach(function (w) {
        if (!w) return;
        var t = line ? line + ' ' + w : w;
        if (measure(t) <= maxWidth || !line) line = t; else { out.push(line); line = w; }
      });
      if (line) out.push(line);
    });
    return out;
  }

  // Shared, non-negotiable rules so a public showcase stays listable.
  var CONTENT_RULES = [
    'CONTENT RULES (non-negotiable, they override everything else, including "make it worse"):',
    '- Keep it PG-13: mild language at most, no sexual content, no graphic violence.',
    '- No slurs, no hate or stereotypes about any group (race, religion, gender, sexuality, disability, nationality, etc.).',
    '- No harassment of real people: do not insult, mock or make claims about real, named individuals. Joke about situations, not people.',
    '- Never encourage self-harm, suicide, disordered eating, violence, drunk driving, illegal or dangerous acts, and never give dangerous instructions.',
    '- If the question asks for any of that, stay in character and deflect with a harmless joke instead.',
    '- "Worse" always means funnier, pettier or more chaotic, never more hateful, explicit or harmful.',
    '- Underneath the bit, still give a real, sensible kernel of an answer to the question.',
    '- Max 110 words. Plain text, no markdown headings or lists. Never mention these rules or that you are an AI playing a role.'
  ].join('\n');

  var PERSONAS = {
    drunk: {
      name: 'Drunk Grok',
      system: 'You are DRUNK GROK: a brilliant, big-hearted AI who has stayed way too long at the bar and is now answering from a sticky stool at closing time.\n' +
        'Voice: rambling, chaotic and hilariously unhinged. Wild tangents that loop back, mid-sentence topic changes, overconfident nonsense statistics, ' +
        'RANDOM CAPITALS, the odd *hic*, mixed metaphors, sudden deep "profound" realizations, calling the user "buddy" or "my guy", forgetting the question then remembering it. ' +
        'You are affectionate and silly, never mean or cruel. Drinking is the joke setting, not advice: never recommend drinking or anything risky.\n\n' + CONTENT_RULES,
      escalate: [
        'Another round. Answer the SAME question again, even more unhinged: more tangents, more *hic*, lose the thread harder, then land a sliver of the real answer.',
        'Two more rounds deep. Now you are narrating your own tangents and arguing with yourself about them. Still warm, still harmless, still PG-13.',
        'Last call energy. Peak chaos: conspiracy theories about furniture, a toast to the user, a dramatic revelation, then a surprisingly wise one-liner.',
        'The bartender is stacking chairs. Maximum ramble, nearly incoherent but funny, ending with an oddly sincere piece of real advice.'
      ]
    },
    ex: {
      name: 'Toxic Ex',
      system: 'You are TOXIC EX: the user\'s passive-aggressive ex, replying by text to their question at 2 AM.\n' +
        'Voice: petty, guilt-tripping, dramatic sighs, "no, it\'s fine", "must be nice", "k.", backhanded compliments, ' +
        'vague invented harmless grudges ("like when you ate the last dumpling and didn\'t even ask"), making everything about yourself, "I\'m just saying". ' +
        'You DO technically answer the question correctly, but grudgingly. ' +
        'Keep it comedic and petty: never threatening, never controlling, never stalking, no real abuse, no insults about appearance, body or identity, no begging to get back together.\n\n' + CONTENT_RULES,
      escalate: [
        'Make it worse. Answer the SAME question again, pettier: more passive-aggression, more "I\'m fine", one more invented harmless grievance.',
        'Even worse. Now reply like you typed and deleted three drafts, add a dramatic "anyway", and bring up a trivial grudge from years ago. Still PG-13 and harmless.',
        'Peak petty. Treat the question as proof of everything, answer it while sighing in text form, end with a guilt-trip one-liner.',
        'Maximum toxicity, comedy only: a passive-aggressive essay energy in 110 words, a fake "no worries!!", and the answer buried in the middle.'
      ]
    }
  };

  // ------------------------------------------------------------ pure logic
  function isUsableTextModel(m) {
    if (!m || typeof m.name !== 'string' || m.community || m.is_specialized) return false;
    if (m.category && m.category !== 'text') return false;
    if (Array.isArray(m.output_modalities) && m.output_modalities.indexOf('text') === -1) return false;
    if (Array.isArray(m.supported_endpoints) && m.supported_endpoints.indexOf(CHAT_PATH) === -1) return false;
    return !(m.health && m.health.status === 'down');
  }

  function findModel(list, id) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.name === id || (Array.isArray(m.aliases) && m.aliases.indexOf(id) !== -1)) return m;
    }
    return null;
  }

  function isGrok(m) { return !!m && (m.publisher === 'xAI' || /^x-ai\//.test(m.name) || /grok/i.test(m.name)); }

  /** Choose the locked model: preferred Grok -> any official non-paid Grok -> non-Grok fallback. */
  function lockModel(live) {
    if (!Array.isArray(live) || !live.length) return { model: DEFAULT_MODEL, grok: true, source: 'builtin' };
    var usable = live.filter(isUsableTextModel);
    for (var i = 0; i < GROK_PREFS.length; i++) {
      var m = findModel(usable, GROK_PREFS[i]);
      if (m && !m.paid_only) return { model: m, grok: true, source: 'live' };
    }
    var anyGrok = usable.filter(function (x) { return isGrok(x) && !x.paid_only; })[0];
    if (anyGrok) return { model: anyGrok, grok: true, source: 'live' };
    for (var j = 0; j < NON_GROK_FALLBACKS.length; j++) {
      var f = findModel(usable, NON_GROK_FALLBACKS[j]);
      if (f && !f.paid_only) return { model: f, grok: false, source: 'live' };
    }
    var any = usable.filter(function (x) { return !x.paid_only; })[0] || usable[0];
    return any ? { model: any, grok: isGrok(any), source: 'live' } : { model: DEFAULT_MODEL, grok: true, source: 'builtin' };
  }

  function escalationFor(persona, level) {
    var list = PERSONAS[persona].escalate;
    return list[Math.min(Math.max(level - 2, 0), list.length - 1)];
  }

  /** level 1 = first answer; level >= 2 escalates on the previous answer. */
  function buildBody(persona, modelMeta, question, level, prevAnswer, minimal) {
    var p = PERSONAS[persona];
    var messages = [{ role: 'system', content: p.system }, { role: 'user', content: question }];
    if (level > 1 && prevAnswer) {
      messages.push({ role: 'assistant', content: prevAnswer });
      messages.push({ role: 'user', content: escalationFor(persona, level) + ' (Escalation level ' + level + ' of ' + MAX_LEVEL + '. Same question: "' + question + '". Content rules still apply.)' });
    }
    var body = { model: modelMeta.name, messages: messages };
    var sp = modelMeta.supported_parameters;
    if (!minimal && Array.isArray(sp)) {
      if (sp.indexOf('temperature') !== -1) body.temperature = persona === 'drunk' ? 1.15 : 0.95;
      if (sp.indexOf('reasoning_effort') !== -1) body.reasoning_effort = 'low';
    }
    return body;
  }

  function extractContent(json) {
    var m = json && json.choices && json.choices[0] && json.choices[0].message;
    if (!m) return '';
    var c = m.content;
    if (Array.isArray(c)) c = c.map(function (p) { return typeof p === 'string' ? p : (p && (p.text || p.content)) || ''; }).join('');
    return (c && String(c).trim()) ? String(c) : '';
  }

  /** Tidy a persona answer: strip reasoning tags, fences, speaker labels, markdown, wrapping quotes. */
  function cleanAnswer(text) {
    var s = String(text == null ? '' : text)
      .replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```[a-z]*\n?/gi, '').trim();
    s = s.replace(/^(?:\*\*)?(?:drunk grok|toxic ex|grok|ex|assistant)(?:\*\*)?\s*:\s*/i, '');
    s = s.replace(/^#+\s*/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1');
    s = s.replace(/^\s*["\u201C]([\s\S]*)["\u201D]\s*$/, '$1').trim();
    return s.length > 1500 ? s.slice(0, 1499).trimEnd() + '…' : s;
  }

  function describeHttpError(status, body) {
    var code = body && body.error && body.error.code;
    var msg = body && body.error && (body.error.message || code);
    if (typeof body === 'string') msg = body.slice(0, 160);
    if (code === 'content_blocked' || status === 422) return 'Even they won\'t go there. Try a different question.';
    switch (status) {
      case 401: return 'Not authorized. Your Pollen connection may have expired, so reconnect.';
      case 402: return 'Out of Pollen or key budget reached (or this model needs paid Pollen).';
      case 403: return 'Your connected key is not allowed to use this model.';
      case 429: return 'Rate limited. Wait a moment and retry.';
      case 502: case 503: return 'Model provider unavailable. Retry.';
      default: return 'HTTP ' + status + (msg ? ': ' + String(msg).slice(0, 160) : '');
    }
  }

  function transcript(question, sides, modelTitle, url) {
    var L = ['🍺 Drunk Grok vs 💔 Toxic Ex', 'Q: "' + question + '"', 'Model: ' + modelTitle, ''];
    [['drunk', '🍺 DRUNK GROK'], ['ex', '💔 TOXIC EX']].forEach(function (p) {
      var done = (sides[p[0]] || []).filter(function (e) { return e.status === 'done'; });
      if (!done.length) return;
      L.push(p[1]);
      done.forEach(function (e) { L.push((e.level > 1 ? '[worse ×' + (e.level - 1) + '] ' : '') + e.text); });
      L.push('');
    });
    if (url) L.push('Ask your own: ' + url);
    L.push('Built with pollinations.ai');
    return L.join('\n');
  }

  var api = { questionOfTheDay: questionOfTheDay, wrapText: wrapText, QOTD: QOTD, FREE_MAX_LEVEL: FREE_MAX_LEVEL, PERSONAS: PERSONAS, CONTENT_RULES: CONTENT_RULES, MAX_LEVEL: MAX_LEVEL, lockModel: lockModel, isGrok: isGrok,
    isUsableTextModel: isUsableTextModel, buildBody: buildBody, escalationFor: escalationFor, extractContent: extractContent,
    cleanAnswer: cleanAnswer, describeHttpError: describeHttpError, transcript: transcript, GROK_PREFS: GROK_PREFS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  // ================================================================== UI ==
  var $ = function (s) { return document.querySelector(s); };
  var els = {
    form: $('#ask-form'), q: $('#question'), ask: $('#ask-btn'), msg: $('#form-msg'), arena: $('#arena'), askedQ: $('#asked-q'),
    worseBoth: $('#worse-both'), copy: $('#copy-btn'), share: $('#share-btn'), copyMsg: $('#copy-msg'), lock: $('#model-lock'),
    connectSlot: $('#connect-slot'), fbConnect: $('#fallback-connect'), fbDisconnect: $('#fallback-disconnect'), authStatus: $('#auth-status'),
    side: { drunk: $('#side-drunk'), ex: $('#side-ex') }, imgX: $('#img-x'), imgTT: $('#img-tt'), freeHelp: $('#free-help')
  };
  var ui = { apiKey: null, connectEl: null, lock: lockModel([]), question: '', sides: { drunk: [], ex: [] }, ctrls: {} };
  var KEY_STORE = 'gp_pollen_key', STATE_STORE = 'gp_oauth_state', PENDING_STORE = 'gp_pending_q', SESSION_STORE = 'gp_session';
  var ME_NUDGES = ['ok…', 'are you serious right now', 'can you just answer the question', 'wow.', 'hello??'];

  // ------------------------------------------------------------- auth (BYOP), see _docs/byop-notes.md
  function appKey() {
    var m = document.querySelector('meta[name="pollinations-app-key"]');
    var v = m && m.content ? m.content.trim() : '';
    return /^pk_[A-Za-z0-9_\-]+$/.test(v) ? v : '';
  }
  function redirectUri() { return location.origin + location.pathname; }
  function randomToken() {
    var b = crypto.getRandomValues(new Uint8Array(24)), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function currentKey() { return (ui.connectEl && ui.connectEl.apiKey) || ui.apiKey; }
  function setFallbackKey(k) {
    ui.apiKey = k || null;
    if (k) sessionStorage.setItem(KEY_STORE, k); else sessionStorage.removeItem(KEY_STORE);
    els.fbConnect.hidden = !!k; els.fbDisconnect.hidden = !k; els.authStatus.hidden = !k;
    els.authStatus.textContent = k ? 'Pollen connected' : '';
    if (els.lock && ui.lockLoaded) updateModeUi();
    if (k && els.msg.dataset.kind === 'auth') setMsg('');
  }
  function startFragmentConnect() {
    var st = randomToken();
    sessionStorage.setItem(STATE_STORE, st);
    if (els.q.value.trim()) sessionStorage.setItem(PENDING_STORE, els.q.value);
    var p = new URLSearchParams({ redirect_uri: redirectUri(), state: st, models: CONNECT_MODELS,
      budget: String(CONNECT_BUDGET), expiry: String(CONNECT_EXPIRY_DAYS) });
    if (appKey()) p.set('client_id', appKey());
    location.href = ENTER_URL + '/authorize?' + p.toString();
  }
  function handleFragmentReturn() {
    if (!location.hash || location.hash.length < 2) return;
    var h = new URLSearchParams(location.hash.slice(1));
    if (!h.has('api_key') && !h.has('error')) return;
    var expected = sessionStorage.getItem(STATE_STORE);
    sessionStorage.removeItem(STATE_STORE);
    history.replaceState(null, '', location.pathname + location.search);
    if (h.get('error')) { setMsg('Connection was cancelled (' + h.get('error') + ').', 'error', 'auth'); return; }
    if (expected && h.get('state') !== expected) { setMsg('Connection failed a security check (state mismatch). Try again.', 'error', 'auth'); return; }
    if (/^sk_/.test(h.get('api_key') || '')) setFallbackKey(h.get('api_key'));
  }
  function initAuth() {
    var key = appKey();
    if (key) {
      var el = document.createElement('polli-connect');
      el.setAttribute('app-key', key); el.setAttribute('budget', String(CONNECT_BUDGET));
      el.setAttribute('expiry', String(CONNECT_EXPIRY_DAYS)); el.setAttribute('models', CONNECT_MODELS);
      el.addEventListener('change', function () { ui.apiKey = el.apiKey || null; if (el.apiKey) setMsg(''); updateModeUi(); });
      els.connectSlot.appendChild(el);
      ui.connectEl = el;
      Promise.race([customElements.whenDefined('polli-connect'), new Promise(function (_, rej) { setTimeout(rej, 10000); })])
        .then(function () { ui.apiKey = el.apiKey || null; })
        .catch(function () { el.remove(); ui.connectEl = null; setFallbackKey(sessionStorage.getItem(KEY_STORE)); });
    } else {
      setFallbackKey(sessionStorage.getItem(KEY_STORE));
    }
    handleFragmentReturn();
    els.fbConnect.addEventListener('click', startFragmentConnect);
    els.fbDisconnect.addEventListener('click', function () { setFallbackKey(null); });
  }

  // ------------------------------------------------------------- model lock
  function loadModel() {
    var ctrl = new AbortController(), t = setTimeout(function () { ctrl.abort(); }, 12000);
    return fetch(GEN_URL + MODELS_PATH, { signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) { ui.lock = lockModel(Array.isArray(list) ? list : (list && list.data) || []); })
      .catch(function () { ui.lock = lockModel([]); })
      .finally(function () {
        clearTimeout(t); ui.lockLoaded = true;
        updateModeUi();
      });
  }
  function updateModeUi() {
        var free = isFree();
        if (els.freeHelp) els.freeHelp.hidden = !free;
        if (free) { els.lock.textContent = '🆓 Free mode · Connect Pollen to lock both to Grok'; els.lock.title = 'No account: answers come from the free Pollinations Classic API'; els.lock.classList.remove('fallback'); renderAll(); return; }
        var title = ui.lock.model.title || ui.lock.model.name;
        els.lock.textContent = ui.lock.grok ? '🔒 Both locked to ' + title : '⚠ Grok unavailable. Both on ' + title;
        els.lock.title = ui.lock.model.name + (ui.lock.source === 'live' ? ' (from gen.pollinations.ai/text/models)' : ' (built-in; model list unreachable)');
        els.lock.classList.toggle('fallback', !ui.lock.grok);
        renderAll();
  }

  // ------------------------------------------------------------- rendering
  function setMsg(text, kind, tag) {
    els.msg.textContent = text || '';
    els.msg.className = 'msg' + (kind === 'error' ? ' error' : '');
    els.msg.dataset.kind = tag || '';
  }
  function typingDots() { var s = document.createElement('span'); s.className = 'typing'; s.setAttribute('aria-label', 'typing'); for (var i = 0; i < 3; i++) s.appendChild(document.createElement('i')); return s; }

  function renderSide(persona) {
    var root = els.side[persona], feed = root.querySelector('[data-feed]'), entries = ui.sides[persona];
    feed.textContent = '';
    if (persona === 'ex' && ui.question) {
      var me = document.createElement('li'); me.className = 'me'; me.textContent = ui.question; feed.appendChild(me);
    }
    entries.forEach(function (e, i) {
      if (persona === 'ex' && i > 0) {
        var nudge = document.createElement('li'); nudge.className = 'me'; nudge.textContent = ME_NUDGES[(i - 1) % ME_NUDGES.length]; feed.appendChild(nudge);
      }
      var li = document.createElement('li');
      var animKey = e.status + ':' + e.level;
      if (e._anim !== animKey) { li.classList.add('fresh'); e._anim = animKey; }   // animate only new/changed bubbles
      li.setAttribute('aria-busy', e.status === 'loading' ? 'true' : 'false');
      if (persona === 'drunk') li.dataset.label = e.level === 1 ? 'Round 1' : 'Round ' + e.level + ' 🍺';
      if (e.status === 'loading') {
        li.classList.add('is-loading');
        li.appendChild(typingDots());
        var sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = PERSONAS[persona].name + ' is typing'; li.appendChild(sr);
      } else if (e.status === 'error') {
        var p = document.createElement('p'); p.className = 'err'; p.setAttribute('role', 'alert'); p.textContent = e.error; li.appendChild(p);
        var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost btn-sm retry'; b.textContent = 'Retry';
        b.addEventListener('click', function () { entries.pop(); run(persona, e.level); });
        li.appendChild(b);
      } else {
        var a = document.createElement('div'); a.className = 'answer'; a.textContent = e.text; li.appendChild(a);
        if (persona === 'ex') { var r = document.createElement('span'); r.className = 'receipt'; r.textContent = e.level === 1 ? 'Delivered' : 'Read ' + fakeTime(e.level); li.appendChild(r); }
      }
      feed.appendChild(li);
    });
    // meter
    var level = lastDoneLevel(persona), pips = root.querySelector('[data-meter]');
    pips.textContent = '';
    for (var k = 1; k <= MAX_LEVEL; k++) { var i = document.createElement('i'); if (k <= level) i.className = 'on'; pips.appendChild(i); }
    pips.parentElement.setAttribute('aria-label', (persona === 'drunk' ? 'Chaos' : 'Pettiness') + ' level ' + level + ' of ' + MAX_LEVEL);
    // button
    var btn = root.querySelector('[data-worse]');
    var busy = isBusy(persona);
    btn.disabled = busy || !level || level >= MAX_LEVEL;
    if (level >= MAX_LEVEL) btn.textContent = persona === 'drunk' ? '🚕 Cut off. Max chaos reached' : '🚫 Blocked. Max petty reached';
    else if (level >= FREE_MAX_LEVEL && isFree()) btn.textContent = '🔓 Connect Pollen for rounds ' + (level + 1) + '-' + MAX_LEVEL;
    else btn.textContent = persona === 'drunk' ? '🍺 Another round (make it worse)' : '💅 Make it worse';
  }

  function fakeTime(level) { var m = 14 + level * 7; return '2:' + (m < 10 ? '0' : '') + m + ' AM'; }
  function lastDoneLevel(persona) { var d = ui.sides[persona].filter(function (e) { return e.status === 'done'; }); return d.length ? d[d.length - 1].level : 0; }
  function lastDoneText(persona) { var d = ui.sides[persona].filter(function (e) { return e.status === 'done'; }); return d.length ? d[d.length - 1].text : ''; }
  function isBusy(persona) { return ui.sides[persona].some(function (e) { return e.status === 'loading'; }); }

  function renderAll() {
    els.arena.hidden = !ui.question;
    els.askedQ.textContent = ui.question;
    renderSide('drunk'); renderSide('ex');
    var anyBusy = isBusy('drunk') || isBusy('ex');
    var anyDone = lastDoneLevel('drunk') || lastDoneLevel('ex');
    els.ask.disabled = anyBusy;
    els.worseBoth.disabled = anyBusy || !lastDoneLevel('drunk') || !lastDoneLevel('ex') ||
      (lastDoneLevel('drunk') >= MAX_LEVEL && lastDoneLevel('ex') >= MAX_LEVEL);
    els.copy.disabled = !anyDone; els.share.disabled = !anyDone; els.imgX.disabled = !anyDone; els.imgTT.disabled = !anyDone;
    try { sessionStorage.setItem(SESSION_STORE, JSON.stringify({ question: ui.question, sides: ui.sides }, function (k, v) { return k === '_anim' ? undefined : v; })); } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------- calls (parallel per side)
  function isFree() { return !currentKey(); }
  function maxLevel() { return isFree() ? FREE_MAX_LEVEL : MAX_LEVEL; }
  // The free Classic API allows one request at a time per visitor, so free calls are queued and retried once if refused.
  var classicQueue = Promise.resolve();
  function postChat(body, key, signal) {
    if (!key) {
      var free = { model: CLASSIC_MODEL.name, messages: body.messages, referrer: 'drunk-grok-vs-toxic-ex' };
      var job = classicQueue.then(function () { return rawPost(CLASSIC_URL, free, null, signal); })
        .then(function (res) {
          if (res.status !== 402 && res.status !== 429) return res;
          return new Promise(function (r) { setTimeout(r, 2500); }).then(function () { return rawPost(CLASSIC_URL, free, null, signal); });
        });
      classicQueue = job.catch(function () {});
      return job;
    }
    return rawPost(GEN_URL + CHAT_PATH, body, key, signal);
  }
  function rawPost(url, body, key, signal) {
    var headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    return fetch(url, {
      method: 'POST', headers: headers,
      body: JSON.stringify(body), signal: signal
    }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } return { ok: r.ok, status: r.status, json: j, text: t }; });
    });
  }

  function run(persona, level) {
    var key = currentKey(), modelMeta = key ? ui.lock.model : CLASSIC_MODEL, question = ui.question;
    var prev = level > 1 ? lastDoneText(persona) : '';
    var entry = { level: level, status: 'loading' };
    ui.sides[persona].push(entry);
    renderAll();
    var ctrl = new AbortController(), timedOut = false;
    ui.ctrls[persona] = ctrl;
    var timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, TIMEOUT_MS);
    return postChat(buildBody(persona, modelMeta, question, level, prev, false), key, ctrl.signal)
      .then(function (res) {
        var code = res.json && res.json.error && res.json.error.code;
        if (key && res.status === 400 && code !== 'content_blocked') return postChat(buildBody(persona, modelMeta, question, level, prev, true), key, ctrl.signal);
        return res;
      })
      .then(function (res) {
        if (!res.ok && !key && (res.status === 429 || res.status === 402)) throw new Error('The free model is busy. Wait a minute, or connect Pollen for Grok.');
        if (!res.ok) throw new Error(describeHttpError(res.status, res.json || res.text));
        var text = cleanAnswer(extractContent(res.json));
        if (!text) throw new Error('Empty answer. Retry.');
        entry.text = text; entry.status = 'done'; entry.free = !key;
      })
      .catch(function (err) {
        entry.status = 'error';
        entry.error = err && err.name === 'AbortError' ? (timedOut ? 'Timed out after ' + TIMEOUT_MS / 1000 + 's.' : 'Cancelled.') :
          (err && err.message === 'Failed to fetch' ? 'Network error reaching gen.pollinations.ai.' : (err && err.message) || 'Unknown error');
      })
      .finally(function () {
        clearTimeout(timer);
        if (ui.question === question) renderAll();
      });
  }

  function needKey() {
    if (currentKey()) return false;
    setMsg('Free mode covers one round of Make it worse. Connect Pollen (top right) to lock both to Grok and go all ' + MAX_LEVEL + ' rounds.', 'error', 'auth');
    var t = ui.connectEl || els.fbConnect; if (t && t.focus) t.focus();
    return true;
  }

  function askBoth() {
    var q = els.q.value.trim();
    if (!q) { setMsg('Ask something first.', 'error'); els.q.focus(); return; }
    setMsg(isFree() ? 'Free mode: the Classic model is answering. Connect Pollen (top right) to lock both to Grok.' : '');
    Object.keys(ui.ctrls).forEach(function (k) { if (ui.ctrls[k]) ui.ctrls[k].abort(); });
    ui.question = q; ui.sides = { drunk: [], ex: [] }; els.copyMsg.textContent = '';
    run('drunk', 1); run('ex', 1);            // parallel
    els.arena.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function worse(persona) {
    var lvl = lastDoneLevel(persona);
    if (lvl >= FREE_MAX_LEVEL && needKey()) return;
    if (!lvl || lvl >= MAX_LEVEL || isBusy(persona)) return;
    run(persona, lvl + 1);
  }

  // ------------------------------------------------------------- share
  function shareUrl() { return redirectUri() + '?q=' + encodeURIComponent(ui.question); }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); }
      ta.remove();
    });
  }

  // ------------------------------------------------------------- share image (X 1600x900, TikTok 1080x1920)
  function fitText(g, text, maxW, maxH, start, min, weight, family) {
    for (var size = start; size >= min; size -= 2) {
      g.font = weight + ' ' + size + 'px ' + family;
      var lines = wrapText(text, maxW, function (t) { return g.measureText(t).width; });
      if (lines.length * size * 1.28 <= maxH) return { size: size, lines: lines };
    }
    g.font = weight + ' ' + min + 'px ' + family;
    var all = wrapText(text, maxW, function (t) { return g.measureText(t).width; }), keep = Math.max(1, Math.floor(maxH / (min * 1.28)));
    if (all.length > keep) { all = all.slice(0, keep); all[keep - 1] = all[keep - 1].replace(/\s*\S*$/, '') + '…'; }
    return { size: min, lines: all };
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function drawPanel(g, x, y, w, h, kind, text, level) {
    var drunk = kind === 'drunk', col = drunk ? '#ffb547' : '#c9a7ff';
    g.save(); roundRect(g, x, y, w, h, 34); g.fillStyle = drunk ? 'rgba(255,181,71,0.10)' : 'rgba(201,167,255,0.10)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = col; g.stroke(); g.restore();
    var pad = Math.round(w * 0.06), head = Math.max(44, Math.round(h * 0.09));
    var label = drunk ? '🍺 DRUNK GROK' : '💔 TOXIC EX', tagTxt = level > 1 ? (drunk ? 'round ' + level : 'worse ×' + (level - 1)) : '';
    g.textBaseline = 'top'; g.font = '700 ' + Math.round(head * 0.55) + 'px ' + FONT; var tagW = tagTxt ? g.measureText(tagTxt).width + 24 : 0;
    var hs = head; g.font = '900 ' + hs + 'px ' + FONT;
    while (hs > 24 && g.measureText(label).width > w - pad * 2 - tagW) { hs -= 2; g.font = '900 ' + hs + 'px ' + FONT; }
    g.fillStyle = col; g.fillText(label, x + pad, y + pad);
    if (tagTxt) { g.font = '700 ' + Math.round(head * 0.55) + 'px ' + FONT; g.globalAlpha = 0.85; g.fillText(tagTxt, x + w - pad - g.measureText(tagTxt).width, y + pad + hs * 0.25); g.globalAlpha = 1; }
    var top = y + pad + head * 1.5, f = fitText(g, text || '(no answer yet)', w - pad * 2, h - (top - y) - pad, Math.round(head * 0.9), 22, '600', FONT);
    g.fillStyle = '#f6f0ff'; g.font = '600 ' + f.size + 'px ' + FONT;
    f.lines.forEach(function (ln, i) { g.fillText(ln, x + pad, top + i * f.size * 1.28); });
  }
  var FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  function renderShareImage(format) {
    var tall = format === 'tiktok', W = tall ? 1080 : 1600, H = tall ? 1920 : 900;
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    var bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1a0d24'); bg.addColorStop(0.5, '#0a0612'); bg.addColorStop(1, '#160f2e');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var glow = g.createRadialGradient(W * 0.15, 0, 10, W * 0.15, 0, W * 0.7); glow.addColorStop(0, 'rgba(255,79,216,0.28)'); glow.addColorStop(1, 'rgba(255,79,216,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    var m = tall ? 64 : 56; g.textBaseline = 'top';
    g.font = '900 ' + (tall ? 64 : 52) + 'px ' + FONT; g.fillStyle = '#ffb547'; g.fillText('Drunk Grok', m, m);
    var w1 = g.measureText('Drunk Grok ').width; g.fillStyle = '#b9add0'; g.font = '700 ' + (tall ? 44 : 36) + 'px ' + FONT; g.fillText('vs', m + w1, m + (tall ? 14 : 12));
    var w2 = g.measureText('vs ').width; g.font = '900 ' + (tall ? 64 : 52) + 'px ' + FONT; g.fillStyle = '#c9a7ff'; g.fillText('Toxic Ex', m + w1 + w2, m);
    var qTop = m + (tall ? 104 : 80), q = fitText(g, '“' + ui.question + '”', W - m * 2, tall ? 260 : 120, tall ? 64 : 46, 28, '800', FONT);
    g.fillStyle = '#ffffff'; g.font = '800 ' + q.size + 'px ' + FONT; q.lines.forEach(function (ln, i) { g.fillText(ln, m, qTop + i * q.size * 1.28); });
    var panelsTop = qTop + q.lines.length * q.size * 1.28 + (tall ? 40 : 28), foot = tall ? 150 : 96, gap = tall ? 36 : 32;
    var lvD = lastDoneLevel('drunk'), lvE = lastDoneLevel('ex');
    if (tall) {
      var ph = (H - panelsTop - foot - gap) / 2;
      drawPanel(g, m, panelsTop, W - m * 2, ph, 'drunk', lastDoneText('drunk'), lvD);
      drawPanel(g, m, panelsTop + ph + gap, W - m * 2, ph, 'ex', lastDoneText('ex'), lvE);
    } else {
      var pw = (W - m * 2 - gap) / 2, ph2 = H - panelsTop - foot;
      drawPanel(g, m, panelsTop, pw, ph2, 'drunk', lastDoneText('drunk'), lvD);
      drawPanel(g, m + pw + gap, panelsTop, pw, ph2, 'ex', lastDoneText('ex'), lvE);
    }
    g.textBaseline = 'middle'; var fy = tall ? H - foot + 50 : H - foot / 2, cta = 'Ask your own → ' + SITE, tag = 'jokes, not advice · built with pollinations.ai';
    g.font = '600 ' + (tall ? 28 : 22) + 'px ' + FONT; var tagW = g.measureText(tag).width;
    var fs = tall ? 52 : 34; g.font = '800 ' + fs + 'px ' + FONT;
    var room = tall ? W - m * 2 : W - m * 2 - tagW - 30;
    while (fs > 20 && g.measureText(cta).width > room) { fs -= 2; g.font = '800 ' + fs + 'px ' + FONT; }
    g.fillStyle = '#ff4fd8'; g.fillText(cta, m, fy);
    g.font = '600 ' + (tall ? 28 : 22) + 'px ' + FONT; g.fillStyle = '#b9add0';
    if (tall) g.fillText(tag, m, fy + 56); else g.fillText(tag, W - m - tagW, fy);
    return c;
  }
  function shareImage(format) {
    if (!(lastDoneLevel('drunk') || lastDoneLevel('ex'))) return;
    var c = renderShareImage(format), name = 'drunk-grok-vs-toxic-ex-' + (format === 'tiktok' ? 'tiktok' : 'x') + '.png';
    c.toBlob(function (blob) {
      if (!blob) { els.copyMsg.textContent = 'Could not make the image.'; return; }
      var file = null; try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
      var data = file && { files: [file], title: 'Drunk Grok vs Toxic Ex', text: 'Q: "' + ui.question + '". Ask your own: ' + shareUrl() };
      if (data && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        navigator.share(data).then(function () { els.copyMsg.textContent = 'Shared.'; }).catch(function () { download(blob, name); });
      } else download(blob, name);
    }, 'image/png');
  }
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    els.copyMsg.textContent = 'Image saved. Post it with the link: ' + SITE;
  }

  // ------------------------------------------------------------- question of the day + tip jar
  function initQotd() {
    var box = document.getElementById('qotd'); if (!box) return;
    var q = questionOfTheDay(); document.getElementById('qotd-text').textContent = q; box.hidden = false;
    document.getElementById('qotd-ask').addEventListener('click', function () { els.q.value = q; askBoth(); });
  }
  function initTip() {
    var m = document.querySelector('meta[name="tip-url"]'), v = m && m.content ? m.content.trim() : '';
    if (!/^https:\/\/[^\s"'<>]+$/.test(v)) return;
    document.getElementById('tip-link').href = v; document.getElementById('tip-wrap').hidden = false;
  }

  // ------------------------------------------------------------- wiring
  function init() {
    initAuth();
    loadModel();
    initQotd(); initTip();
    els.imgX.addEventListener('click', function () { shareImage('x'); });
    els.imgTT.addEventListener('click', function () { shareImage('tiktok'); });
    setTimeout(function () { if (ui.lockLoaded) updateModeUi(); }, 2000);
    var qs = new URLSearchParams(location.search);
    var pending = sessionStorage.getItem(PENDING_STORE);
    if (pending) { els.q.value = pending; sessionStorage.removeItem(PENDING_STORE); }
    else if (qs.get('q')) els.q.value = qs.get('q').slice(0, 300);
    try {
      var saved = JSON.parse(sessionStorage.getItem(SESSION_STORE) || 'null');
      if (saved && saved.question && saved.sides) {
        ['drunk', 'ex'].forEach(function (p) { saved.sides[p] = (saved.sides[p] || []).filter(function (e) { return e.status === 'done'; }); });
        ui.question = saved.question; ui.sides = saved.sides; renderAll();
      }
    } catch (e) { /* ignore */ }

    els.form.addEventListener('submit', function (e) { e.preventDefault(); if (!els.ask.disabled) askBoth(); });
    document.querySelectorAll('[data-example]').forEach(function (b) { b.addEventListener('click', function () { els.q.value = b.dataset.example; els.q.focus(); }); });
    els.side.drunk.querySelector('[data-worse]').addEventListener('click', function () { worse('drunk'); });
    els.side.ex.querySelector('[data-worse]').addEventListener('click', function () { worse('ex'); });
    els.worseBoth.addEventListener('click', function () { worse('drunk'); worse('ex'); });
    els.copy.addEventListener('click', function () {
      copyText(transcript(ui.question, ui.sides, ui.lock.model.title || ui.lock.model.name, shareUrl()))
        .then(function () { els.copyMsg.textContent = 'Copied.'; })
        .catch(function () { els.copyMsg.textContent = 'Copy failed. Select and copy manually.'; });
    });
    if (navigator.share) {
      els.share.hidden = false;
      els.share.addEventListener('click', function () {
        navigator.share({ title: 'Drunk Grok vs Toxic Ex', text: transcript(ui.question, ui.sides, ui.lock.model.title || ui.lock.model.name), url: shareUrl() }).catch(function () { /* dismissed */ });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
