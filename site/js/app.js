{
  const C = window.DAILY, G = window.GAMES, S = window.Score, scored = G.filter(g => !g.playonly), $ = s => document.querySelector(s);
  const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem('daily.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('daily.' + k, JSON.stringify(v)); } catch {} } };
  // Games opened from here and not logged yet, kept per window so two side by side each ask about their own.
  const opened = { list() { try { return JSON.parse(sessionStorage.getItem('daily.opened')) || []; } catch { return opened.mem || []; } }, set(v) { opened.mem = v; try { sessionStorage.setItem('daily.opened', JSON.stringify(v)); } catch {} },
    add(id) { opened.set([...opened.list().filter(o => o.id !== id), { id, at: Date.now(), day: today(), asked: 0 }].slice(-12)); }, drop(id) { opened.set(opened.list().filter(o => o.id !== id)); } };
  // Scores typed or pasted before there's a name to save them under. Also kept in memory in case storage is blocked.
  const hold = { mem: null, get() { const h = ls.get('hold') || hold.mem; return h && h.list && h.list.length ? h : null; }, set(v) { hold.mem = v; ls.set('hold', v); },
    add(list, d) { const h = hold.get(), keep = h && h.day === d ? h.list.filter(x => !list.some(p => p.g.id === x[0])) : []; hold.set({ day: d, list: [...keep, ...list.map(p => [p.g.id, p.raw, p.failed])] }); } };
  const changed = () => ls.set('ping', Date.now());
  // Where are we? The iPhone/Android app, the claude.ai preview frame, a Home Screen icon, or a plain browser tab.
  const APP = window.DAILY_APP && window.ReactNativeWebView, post = m => window.ReactNativeWebView.postMessage(JSON.stringify(m));
  const framed = self !== top, installed = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
  // On a phone browser the game replaces this page, so a swipe back returns here. From a Home Screen icon it opens in a sheet with a Done button.
  const sameTab = !framed && !installed && matchMedia('(pointer:coarse)').matches, newTab = sameTab ? '' : 'target="_blank" rel="noopener"';
  const canRead = !framed && !APP && !!(navigator.clipboard && navigator.clipboard.readText);
  const cats = [['all', 'All'], ['left', 'Still to play'], ['words', 'Words'], ['maps', 'Maps'], ['trivia', 'Trivia and more']];
  let db, me = null, mine = [], groups = [], invites = [], cat = 'all', scope = '', view = 'games', lastDay = today(), away = true, todo = null;

  // Most-played first. A play is a day you opened the game here or logged a score, over the last 90 days. Ties keep the house order.
  const plays = () => { const o = ls.get('plays') || {}, from = daysAgo(90), n = {};
    G.forEach(g => n[g.id] = new Set([...(Array.isArray(o[g.id]) ? o[g.id] : []), ...mine.filter(s => s.game_id === g.id).map(s => s.day)].filter(d => d >= from)).size); return n; };
  const played = id => { const o = ls.get('plays') || {}, d = Array.isArray(o[id]) ? o[id] : []; if (!d.includes(today())) o[id] = [...d, today()].slice(-90); ls.set('plays', o); };
  const live = () => db && db.live, day = () => mine.filter(s => s.day === today()), scoreOf = (id, d = today()) => mine.find(s => s.game_id === id && s.day === d);
  const toast = t => { const e = $('#toast'); ($('#sheet').open ? $('#sheet') : document.body).append(e); void e.offsetWidth; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
  const niceDate = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  /* ---------- games ---------- */
  function drawGames() {
    $('#date').textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const n = day().length;
    const h = hold.get(), k = h && h.day === today() ? h.list.length : 0; $('#held').hidden = !k; $('#held').innerHTML = `<b>${k} ${k === 1 ? 'score' : 'scores'} waiting</b><span>Add a name to save ${k === 1 ? 'it' : 'them'}</span>`;
    $('#count').textContent = `${n} of ${scored.length} logged`;
    $('#prog').innerHTML = scored.map((g, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    $('#prog').setAttribute('aria-label', `${n} of ${scored.length} games logged today`);
    $('#chips').innerHTML = cats.map(([k, l]) => `<button data-do="cat" data-id="${k}" aria-pressed="${k === cat}">${l}</button>`).join('');
    const n90 = plays(), list = G.slice().sort((a, b) => n90[b.id] - n90[a.id]).filter(g => cat === 'all' || (cat === 'left' ? !g.playonly && !scoreOf(g.id) : g.cat === cat));
    const tiles = list.map((g, i) => { const s = scoreOf(g.id);
      return `<article class="tile"><a href="${g.url}" ${newTab} data-play="${g.id}" aria-label="Play ${g.name}, opens ${esc(g.by)}${s ? `. Logged ${S.show(g, s)}, ${s.points} points` : ''}">
        <div class="cover">${g.nocover ? `<div class="plain">${g.name}</div>` : `<img src="covers/${g.id}.jpg" alt="${g.name} start screen" ${i > 1 ? 'loading="lazy"' : ''}>`}${s ? `<div class="done"><span>${S.show(g, s)}</span><b>${s.points} pts</b></div>` : '<span class="play">Play</span>'}</div></a>
        <div class="meta"><div><strong>${g.name}</strong><small>${g.blurb}${g.playonly ? '. Just for fun, no score.' : ''}</small></div>${g.playonly ? '' : `<button data-do="log" data-id="${g.id}" aria-label="${s ? 'Edit' : 'Log'} ${g.name} score">${s ? 'Edit' : 'Log'}</button>`}</div></article>`; });
    if (tiles.length > 3 && (C.ADSENSE_CLIENT || !live())) tiles.splice(3, 0, '<aside class="ad" id="ad" aria-label="Advertisement"></aside>');
    $('#wall').innerHTML = tiles.join('') || '<div class="empty" style="grid-column:1/-1"><h2>That\'s every game for today</h2><p>New puzzles tomorrow.</p><button class="main" data-do="go" data-id="leaderboard">See the leaderboard</button></div>';
    drawAd(); drawHow();
  }
  // iPhone Duo, unfolded: about 951x600 on its side, 669x880 upright (WebKit's published Safari sizes).
  function drawDuo() {
    if (APP) return $('#duosteps').previousElementSibling.hidden = $('#duosteps').hidden = $('#duosteps').nextElementSibling.hidden = true;
    const w = innerWidth, h = innerHeight, open = matchMedia('(pointer:coarse)').matches && (w > 930 && w < 970 && h > 540 && h < 680 || w > 655 && w < 685 && h > 820 && h < 960);
    $('#duo').hidden = !open;
  }
  addEventListener('resize', drawDuo); drawDuo();
  // Logging a score by hand: copy in the game, come back, paste. Says "come back" the way this device does it.
  const ico = d => `<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></span>`;
  const I = { share: 'M12 15V3m0 0L8 7m4-4 4 4M6 11H5v10h14V11h-1', back: 'M9 6 4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3', paste: 'M9 4H6v17h12V4h-3M9 3h6v4H9zM9 13l2.2 2.2L15.5 11' };
  const phone = matchMedia('(pointer:coarse)').matches, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const comeBack = installed && phone ? ['Close the game', ios ? "Tap Done or the X in the corner and you're back here." : "Close the game's tab or tap back and you're back here."]
    : sameTab ? ['Come back here', ios ? 'Swipe right from the left edge of the screen, or tap the back arrow, until you see Brain Bagel.' : "Tap or swipe back until you see Brain Bagel."] : ['Come back here', 'Switch back to your Brain Bagel tab. The game opened in a new one.'];
  function drawHow() {
    const on = !APP && !!db && !mine.length && !hold.get() && !ls.get('howdone'); $('#how').hidden = !on; if (!on) return;
    $('#how').innerHTML = `<h2>Get your score on the board</h2><ol><li>${ico(I.share)}Finish a game, tap Share</li><li>${ico(I.back)}${comeBack[0]}</li><li>${ico(I.paste)}Tap Paste my score</li></ol><div class="acts"><button data-do="how">Show me how</button><button data-do="howdone">Got it</button></div>`;
  }
  function howSheet() {
    sheet('How to log a score', `<ol class="steps">
      <li>${ico(I.share)}<div><b>1. Copy your result</b>When the game ends, tap its Share or Copy button. If a share menu opens, choose Copy.</div></li>
      <li>${ico(I.back)}<div><b>2. ${comeBack[0]}</b>${comeBack[1]}</div></li>
      <li>${ico(I.paste)}<div><b>3. ${canRead ? 'Tap Paste my score' : 'Paste it in the box'}</b>${canRead ? `We'll ask how it went as soon as you're back.${ios ? ' If a small Paste bubble pops up, tap that too.' : ' If your browser asks, choose Allow.'}` : 'Press and hold in the box, then tap Paste.'}</div></li></ol>
      <p class="tip">No Share button, or it didn't copy? Tap Log under the game and enter your score by hand.</p><button class="main" data-do="howdone">Got it</button>`);
  }
  function drawAd() {
    const slot = $('#ad'); if (!slot) return;
    if (!C.ADSENSE_CLIENT || !C.ADSENSE_SLOT) { slot.textContent = 'Ad space. Shown in preview only.'; return; }
    window.adsbygoogle = window.adsbygoogle || [];
    if (ls.get('npa') || navigator.globalPrivacyControl) window.adsbygoogle.requestNonPersonalizedAds = 1;
    if (!drawAd.on) { drawAd.on = 1; const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous'; s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(C.ADSENSE_CLIENT); document.head.append(s); }
    slot.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${esc(C.ADSENSE_CLIENT)}" data-ad-slot="${esc(C.ADSENSE_SLOT)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    window.adsbygoogle.push({});
  }

  /* ---------- sheets ---------- */
  let sheetNo = 0, sheetAt = 0, from = '';
  const mark = el => !el || !el.dataset ? '' : el.dataset.play ? `[data-play="${el.dataset.play}"]` : el.dataset.do ? `[data-do="${el.dataset.do}"]` + (el.dataset.id ? `[data-id="${CSS.escape(el.dataset.id)}"]` : '') : el.id ? '#' + el.id : '';
  const refocus = m => { if (m && document.activeElement === document.body) { const e = document.querySelector(`main ${m}, header ${m}, nav ${m}`); if (e) e.focus({ preventScroll: true }); } };
  const sheet = (title, html) => { sheetNo++; sheetAt = performance.now(); $('#sheetbody').innerHTML = `<div class="shead"><h2 id="sheet-title" tabindex="-1" autofocus>${title}</h2><button data-do="close">Close</button></div>${html}<p class="err" id="err" role="alert"></p>`; if (!$('#sheet').open) { from = mark(document.activeElement); $('#sheet').showModal(); } $('#sheet').scrollTop = 0; fit(); };
  const close = () => { if ($('#sheet').open) { sheetNo++; sheetAt = performance.now(); $('#sheet').close(); } };
  $('#sheet').addEventListener('close', () => { if (APP && $('#name') && hold.get()) post({ named: false }); document.body.append($('#toast')); $('#sheet').style.cssText = ''; setTimeout(() => refocus(from), 0); if (db && view === 'games') redraw(); });
  // Keep the sheet above the iPhone keyboard.
  const vv = window.visualViewport;
  function fit() { if (!vv || !$('#sheet').open || innerWidth >= 620) return; const hid = Math.max(0, innerHeight - vv.height - vv.offsetTop); $('#sheet').style.marginBottom = hid > 60 ? hid + 'px' : ''; $('#sheet').style.maxHeight = hid > 60 ? vv.height - 12 + 'px' : ''; }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  const plain = m => /load failed|failed to fetch|networkerror|network request|timeout/i.test(m) ? 'No connection. Check your internet and try again.'
    : /not authorized/i.test(m) ? "Sign-in isn't open to everyone yet. Please check back soon." : /email rate limit/i.test(m) ? 'We\'ve hit our sign-in email limit. Try again in an hour.'
    : /token|otp/i.test(m) ? "That code didn't work. Check it, or send a new one." : /rate limit|too many|security purposes/i.test(m) ? 'Too many tries. Wait a minute, then try again.'
    : /profiles_name_check/.test(m) ? 'Names need 2 to 20 characters.' : /jwt|session|sign in first/i.test(m) ? "You've been signed out. Sign in and try again." : /violates|PGRST|syntax|function|relation|column|permission denied|undefined|null/i.test(m) ? 'Something went wrong. Try again.' : m;
  const fail = e => { if (e && e.signedOut) { me = null; $('#account').textContent = 'Sign in'; return accountSheet("You've been signed out."); } const m = plain(e && e.message || 'Something went wrong. Try again.'), el = $('#sheet').open && $('#err'); if (el) { el.textContent = m; el.scrollIntoView({ block: 'nearest' }); } else toast(m); };

  // The next unplayed game, in the same most-played order as the wall.
  const nextGame = () => { const n = plays(); return scored.slice().sort((a, b) => n[b.id] - n[a.id]).find(g => !scoreOf(g.id)); };
  const row = (p, extra = '') => `<div><span>${p.g.name}: ${S.show(p.g, p)}</span><span>${S.points(p.g, p.raw, p.failed)} pts</span>${extra}</div>`;
  let undo = null, review = null;
  function savedSheet(list) {
    const n = nextGame(), o = opened.list().map(x => G.find(g => g.id === x.id)).find(g => g && !scoreOf(g.id));
    sheet(n ? 'Saved' : 'All done for today', `<div class="found">${list.map(p => row(p)).join('')}</div>
      ${o ? `<button class="main big" data-do="log" data-id="${o.id}">Log ${o.name} too</button>` : n ? `<a class="next" href="${n.url}" ${newTab} data-play="${n.id}">${n.nocover ? '' : `<img src="covers/${n.id}.jpg" alt="">`}<span><small>Play next</small><b>${n.name}</b></span></a>` : ''}
      <div class="acts"><button data-do="board">Leaderboard</button>${inviteBtn('Invite friends')}<button data-do="undo">Undo</button></div>`);
  }
  // Several results, or a different score from the one you already logged: check before saving.
  function reviewSheet(list, d) {
    review = { list, d };
    sheet(list.length > 1 ? 'Are these all yours?' : 'Save this score?', `<div class="found">${list.map(p => { const s = scoreOf(p.g.id, d); return row(p, list.length > 1 ? `<button data-do="drop" data-id="${p.g.id}" aria-label="Leave out ${p.g.name}">Remove</button>` : '') + (s ? `<p class="or">Replaces your ${S.show(p.g, s)}</p>` : ''); }).join('')}</div>
      <button class="main big" data-do="keep">${list.length > 1 ? `Save ${list.length} scores` : 'Save'}</button>`);
  }
  // Yesterday's result can still be on the clipboard. Refuse text already used on an earlier day.
  const seen = { stale: (id, t) => { const s = (ls.get('seen') || {})[id]; return !!s && s.t === t.trim().slice(0, 300) && s.d !== today(); }, add(id, t) { const s = ls.get('seen') || {}; s[id] = { t: t.trim().slice(0, 300), d: today() }; ls.set('seen', s); } };
  // Reads pasted or shared text. One clear result saves at once; anything doubtful is shown first.
  async function take(text, id, d = today(), ask = false) {
    text = String(text || '').slice(0, 20000);
    const g = G.find(x => x.id === id), list = S.find(text).filter(p => !id || p.g.id === id);
    if (!list.length) throw new Error(g ? `No ${g.name} score there. Copy your result in ${g.name}, then paste.` : 'No score found. Copy your result in the game, then paste.');
    const fresh = list.filter(p => !seen.stale(p.g.id, text) && !S.old(p.g.id, text)); if (!fresh.length) throw new Error("That result is from another day.");
    fresh.forEach(p => seen.add(p.g.id, text));
    const differs = p => { const s = scoreOf(p.g.id, d); return s && (!!s.failed !== p.failed || (!p.failed && +s.raw !== p.raw)); };
    if (!APP && (ask || fresh.length > 1 || fresh.some(differs))) return reviewSheet(fresh, d);
    await commit(fresh, d); return fresh;
  }
  let saveOk = false;
  async function commit(list, d = today()) {
    saveOk = false;
    if (!me || !me.name) { hold.add(list, d); list.forEach(p => opened.drop(p.g.id)); return accountSheet(hold.get().list.length > 1 ? 'Your scores are waiting.' : 'Your score is waiting.'); }
    const no = sheetNo, before = list.map(p => [p.g.id, scoreOf(p.g.id, d)]);
    try { for (const p of list) await db.log(p.g.id, p.raw, p.failed, d); }
    catch (e) { if (e.signedOut) { me = null; hold.add(list, d); $('#account').textContent = 'Sign in'; return accountSheet("You've been signed out. Your score is waiting."); } throw e; }
    list.forEach(p => opened.drop(p.g.id)); undo = { before, d }; saveOk = true;
    const got = new Set(list.map(p => p.g.id)); mine = [...mine.filter(s => !(s.day === d && got.has(s.game_id))), ...list.map(p => ({ game_id: p.g.id, day: d, raw: p.raw, failed: p.failed, points: S.points(p.g, p.raw, p.failed) }))];
    refresh().catch(() => {}); changed(); if (APP) return;
    no === sheetNo ? savedSheet(list) : toast(list.length > 1 ? `${list.length} scores saved` : `${list[0].g.name} saved`);
  }

  function logSheet(id, d = today()) {
    const g = G.find(x => x.id === id), s = g && scoreOf(id, d), picks = g && S.picks(g), at = `data-id="${id || ''}" data-day="${d}"`;
    const box = `<label for="paste">${g ? `Paste your ${g.name} result` : 'Paste what the game gave you when you tapped Share. Several at once is fine.'}</label><textarea id="paste" ${at} autocomplete="off" spellcheck="false"></textarea>`;
    sheet(g ? `How'd ${g.name} go?` : 'Paste a result', `
      ${canRead ? `<button class="main big" data-do="clip" ${at}>Paste my score</button>` : box}
      ${g && !s && !mine.length && !APP ? `<p class="tip">First tap Share or Copy in ${g.name}, then come back and ${canRead ? 'tap this' : 'paste here'}.${canRead && ios ? ' If a small Paste bubble pops up, tap it too.' : ''}</p>` : ''}
      ${!g ? '' : picks ? `<fieldset class="picks"><legend>Or tap it: ${g.label.toLowerCase()}</legend>${picks.map(([v, l]) => `<button data-do="pick" ${at} data-v="${v}" ${s && (s.failed ? v === 'X' : v !== 'X' && +s.raw === v) ? 'aria-pressed="true"' : ''} class="${l.length > 3 ? 'wide' : ''}">${l}</button>`).join('')}</fieldset>`
        : `<form id="f-log" ${at} novalidate><label for="raw">Or type it: ${g.label.charAt(0).toLowerCase() + g.label.slice(1)}</label><div class="line"><input id="raw" type="number" inputmode="decimal" enterkeyhint="done" step="${g.step || 1}" value="${s && !s.failed ? +s.raw : ''}"><button class="main">Save</button></div></form>`}
      ${canRead ? `<details><summary>Paste into a box instead</summary>${box}</details>` : ''}
      ${g ? `<div class="acts"><a class="btn" href="${g.url}" ${newTab} data-play="${g.id}">Open ${g.name}</a>${s ? `<button class="red" data-do="unlog" ${at}>Remove score</button>` : ''}</div>` : ''}`);
  }
  async function afterName() {
    const code = ls.get('join'), t = todo, h = hold.get(); todo = null; let joined;
    if (code && live()) { try { await db.joinGroup(code); joined = 1; ls.set('join', null); } catch (e) { if (/No group/.test(e.message)) ls.set('join', null); joined = -1; toast(plain(e.message)); } }
    if (h) { await commit(h.list.map(([id, raw, failed]) => ({ g: G.find(g => g.id === id), raw, failed })), h.day); if (saveOk) hold.set(null); if (APP) { close(); post({ named: true }); } }
    else close();
    await refresh(); changed(); if (t) return t(); if (joined === 1) { if (!h) go('groups'); toast("You're in the group"); } else if (joined) return; else if (!h) toast(`Hi, ${me.name}`);
  }

  function accountSheet(lead = '') {
    if (me && !me.name || !live()) return sheet('Pick a name', `<form id="f-name"><p>${esc(lead)} This is what shows on leaderboards.</p><label for="name">Display name</label><input id="name" minlength="2" maxlength="20" required autofocus autocomplete="nickname" enterkeyhint="done" value="${esc(me && me.name || '')}"><button class="main">Save name</button></form>`);
    if (forms.who && Date.now() - forms.at < 6e5) return codeSheet();
    sheet('Sign in', `<form id="f-send"><p>${esc(lead)} We'll send a ${C.EMAIL_CODES ? 'code' : 'sign-in link'}. No password needed.</p><label for="who">${C.PHONE_SIGNIN ? 'Mobile number or email' : 'Email'}</label><input id="who" required ${C.PHONE_SIGNIN ? 'autocomplete="tel" inputmode="text"' : 'type="email" autocomplete="email" inputmode="email"'}>
      <label class="check"><input type="checkbox" id="ok" required><span>I'm 13 or older and agree to the <a href="#terms" target="_blank">terms</a> and <a href="#privacy" target="_blank">privacy policy</a></span></label>
      ${C.PHONE_SIGNIN ? `<p class="or">By phone, we'll text you a one-time code. Message and data rates may apply.</p>` : ''}<button class="main">${C.EMAIL_CODES ? 'Send code' : 'Send link'}</button></form>`);
  }
  // The emailed link opens in another tab. Once that tab is signed in, this one carries on by itself.
  function watchLink(sel) {
    const no = sheetNo, t = setInterval(async () => {
        if (no !== sheetNo || !$(sel) || !$('#sheet').open) return clearInterval(t);
        if (document.hidden) return; const m = await db.me().catch(() => null); if (!m || no !== sheetNo || !$('#sheet').open) return;
        clearInterval(t); forms.who = null; keepWho(); me = m; (m.name ? afterName() : Promise.resolve(accountSheet(hold.get() ? 'Your score is waiting.' : ''))).catch(fail);
      }, 2000);
  }
  function codeSheet() {
    if (forms.who.email && !C.EMAIL_CODES) {
      sheet('Check your email', `<p id="waitlink">We sent a sign-in link to <b>${esc(forms.who.email)}</b>. Tap it on this phone or computer and you're in. No email? Look in spam.</p><div class="acts"><button data-do="resend">Send a new link</button><button data-do="rewho">Change email</button></div>`);
      return watchLink('#waitlink');
    }
    sheet('Enter your code', `<form id="f-code"><label for="code">Sent to ${esc(forms.who.phone || forms.who.email)}</label><input id="code" inputmode="numeric" autocomplete="one-time-code" required maxlength="10" autofocus><button class="main">Sign in</button></form><div class="acts"><button data-do="resend">Send a new code</button><button data-do="rewho">${C.PHONE_SIGNIN ? 'Change number or email' : 'Change email'}</button></div>`);
    if (forms.who.email) watchLink('#f-code');
  }
  // US numbers can be typed without a country code; anything else needs a leading +.
  const contact = v => { v = v.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').trim(); if (/@/.test(v)) { if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)) throw new Error('That email address looks incomplete.'); return { email: v.toLowerCase() }; } if ($('#who') && !C.PHONE_SIGNIN) throw new Error('Enter your email address.'); const d = v.replace(/^(\+\d+\s*)\(0\)/, '$1').replace(/\D/g, '');
    if (v.startsWith('+') ? d.length < 8 || d.length > 15 || d[0] === '1' && d.length !== 11 : !(d.length === 10 || d.length === 11 && d[0] === '1')) throw new Error('Enter a full mobile number. Outside the US and Canada, start with + and the country code.');
    return { phone: '+' + (d.length === 10 && !v.startsWith('+') ? '1' + d : d) }; };

  /* ---------- leaderboard ---------- */
  // Which board: one game or all of them, today or the week. The game sticks, for people who only play one.
  const lb = { game: scored.some(g => g.id === ls.get('lbgame')) ? ls.get('lbgame') : '', days: 1 };
  // The row of pictures shows games someone on this board has logged in the last week, most players first.
  function drawPicker(rows) {
    document.querySelectorAll('#lb-bar button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.id === lb.days));
    const g = G.find(x => x.id === lb.game); $('#lb-what').textContent = g ? (lb.days > 1 ? `${g.name} points over the last 7 days.` : `Ranked by today's ${g.name} score.`) : 'Every game added together. Only your groups see your scores.';
    if (rows) { const n = {}; rows.forEach(r => new Set((r.games || []).map(s => s.game)).forEach(id => n[id] = (n[id] || 0) + 1)); lb.n = n; }
    const n = lb.n || {}, list = scored.filter(x => n[x.id] || x.id === lb.game).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0));
const row = $('#lb-games'), x = row.scrollLeft, m = mark(document.activeElement);
    row.innerHTML = `<button data-do="lbgame" data-id="" aria-pressed="${!lb.game}"><span class="all" aria-hidden="true">All</span>All games</button>` + list.map(g => `<button data-do="lbgame" data-id="${g.id}" aria-pressed="${g.id === lb.game}">${g.nocover ? `<span class="all" aria-hidden="true">${g.name[0]}</span>` : `<img src="covers/${g.id}.jpg" alt="">`}${g.name}</button>`).join('');
    row.scrollLeft = x; refocus(m); const on = lb.game && row.querySelector('[aria-pressed=true]');
    if (on && (on.offsetLeft < row.scrollLeft || on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = on.offsetLeft - 40;
  }
  // One player's games: the raw score, then the points it was worth in brackets.
  function playerSheet(i) {
    const r = (drawBoard.rows || [])[i]; if (!r) return; const week = lb.days > 1, days = [...new Set((r.games || []).map(s => s.day))];
    const name = d => d === today() ? 'Today' : d === daysAgo(1) ? 'Yesterday' : new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    sheet(esc(r.name) + (r.me ? ' (you)' : ''), `<p class="total"><b>${+r.points}</b> points from ${+r.played} ${+r.played === 1 ? 'game' : 'games'}</p>` + days.map(d => (week ? `<h3>${name(d)}</h3>` : '')
      + `<ul class="scores">${r.games.filter(s => s.day === d).map(s => { const g = G.find(x => x.id === s.game); return g ? `<li><span>${g.emoji} ${g.name}</span><b>${S.full(g, s)} <i>(${+s.points})</i></b></li>` : ''; }).join('')}</ul>`).join('')
      + '<p class="tip">In brackets: points out of 100, so different games can be added together.</p>');
  }
  async function drawBoard() {
    $('#scope').innerHTML = [['', groups.length ? 'All friends' : 'You'], ...groups.map(g => [g.id, g.name])].map(([id, n]) => `<button data-do="scope" data-id="${esc(id)}" aria-pressed="${id === scope}">${esc(n)}</button>`).join('') + '<button data-do="go" data-id="groups">Add a group</button>';
    drawPicker(); const one = G.find(g => g.id === lb.game), solo = one && lb.days === 1;
    const ask = drawBoard.n = (drawBoard.n || 0) + 1;
    if (live()) $('#board').innerHTML = '<p class="note" role="status">Loading scores</p>';
    let rows, week; try { const q = { days: lb.days, game: lb.game, group: scope }, w = { days: 7, game: '', group: scope };
      [rows, week] = await Promise.all([db.board(q), lb.days === 7 && !lb.game ? null : db.board(w).catch(() => [])]); } catch (e) { if (ask === drawBoard.n) $('#board').innerHTML = `<div class="empty"><p>${esc(plain(e.message))}</p><button data-do="reboard">Try again</button></div>`; return; }
    if (ask !== drawBoard.n) return;
    drawPicker(week || rows); drawBoard.rows = rows; const mi = rows.findIndex(r => r.me), up = mi > 0 && rows.slice(0, mi).reverse().find(r => +r.place < +rows[mi].place);
    const raw = r => solo && r.games && r.games[0], gap = up && (solo ? one.kind === 'max' && raw(up) && !rows[mi].games[0].failed ? +(raw(up).raw - raw(rows[mi]).raw).toFixed(1) : 0 : up.points - rows[mi].points);
    $('#board').innerHTML = (rows.length ? `<ol class="board" role="list">${rows.map((r, i) => `<li class="${r.me ? 'me' : ''} p${+r.place}"><button data-do="player" data-id="${i}" aria-haspopup="dialog"><span class="pl">${+r.place}</span><span><strong>${esc(r.name)}${r.me ? ' (you)' : ''}</strong><small>${solo ? `${+r.points} points` : `${+r.played} ${one ? (+r.played === 1 ? 'day' : 'days') : +r.played === 1 ? 'game' : 'games'}`}${r.me && gap > 0 ? `, ${gap} behind ${esc(up.name)}` : ''}</small></span><span class="pt">${raw(r) ? S.full(one, raw(r)) : `${+r.points}<span class="vh"> points</span>`}<span class="vh">. See their scores</span></span></button></li>`).join('')}</ol>`
      : live() && !me ? `<div class="empty"><h2>Friends only</h2><p>Scores are only shown to people in the same group. Sign in to see yours.</p><button class="main" data-do="account">Sign in</button></div>`
      : `<div class="empty"><h2>No ${one ? esc(one.name) + ' ' : ''}scores yet</h2><p>${one ? 'Play it' : 'Play a game'}, then paste your result. The first score takes the top spot.</p>${one ? `<a class="btn main" href="${one.url}" ${newTab} data-play="${one.id}">Play ${one.name}</a>` : '<button class="main" data-do="go" data-id="games">Pick a game</button>'}</div>`)
      + (me ? inviteBtn(groups.length ? 'Invite friends' : 'Invite friends to compete', 'big wide') : '')
      + '<p class="note">Tap a player to see their scores. <a href="#about">How points work</a></p>' + (live() ? '' : '<p class="note">Preview: this board only holds scores saved on this device. Other players appear once the site is connected to its database.</p>');
  }

  /* ---------- groups ---------- */
  const link = g => (C.SITE_URL ? C.SITE_URL.replace(/\/?$/, '/') : location.origin + location.pathname) + '?join=' + g.code;
  const copyIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg>';
  function drawGroups() {
    const wait = ls.get('join'); $('#invites').innerHTML = (wait && live() ? '<div class="empty" style="margin-bottom:14px"><p><b>You have a group invite.</b> Sign in to join.</p><button class="main" data-do="finish">Finish joining</button></div>' : '') + invites.map(i => `<div class="empty" style="margin-bottom:14px"><p><b>${esc(i.invited_by)}</b> invited you to <b>${esc(i.name)}</b></p><div class="acts"><button class="main" data-do="yes" data-id="${esc(i.group_id)}">Join</button><button data-do="no" data-id="${esc(i.group_id)}">Decline</button></div></div>`).join('');
    $('#grouplist').innerHTML = groups.map(g => `<div class="group"><div><h2>${esc(g.name)}</h2><p>${+g.members} ${+g.members === 1 ? 'member' : 'members'}</p></div>${g.code ? `<div class="share"><button data-do="copycode" data-id="${esc(g.id)}" aria-label="Copy group code ${esc(g.code)}">${esc(g.code)}${copyIco}</button><button data-do="copylink" data-id="${esc(g.id)}">Copy link${copyIco}</button></div>` : ''}<div class="acts"><button data-do="gboard" data-id="${esc(g.id)}">Leaderboard</button><button class="invite" data-do="invite" data-id="${esc(g.id)}">${plus}Invite</button>${live() ? `<button data-do="people" data-id="${esc(g.id)}">Members</button>` : ''}<button class="red" data-do="leave" data-id="${esc(g.id)}">${g.owner ? 'Delete' : 'Leave'}</button></div></div>`).join('')
      + (live() ? '' : '<p class="note">Preview: you can create groups here, but inviting and joining need the site connected to its database.</p>');
  }
  // Invite from anywhere: straight to the phone's own share menu when there's one group, otherwise pick or start one.
  const plus = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 20a6 6 0 0 0-12 0M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M16 11h6"/></svg>';
  const inviteBtn = (label, cls = '') => `<button class="invite ${cls}" data-do="invitefriends">${plus}${label}</button>`;
  const canShare = phone && !APP && !!navigator.share;
  async function shareGroup(g) {
    if (!canShare || !live()) return inviteSheet(g);
    try { await navigator.share({ text: `Play daily games with me on Brain Bagel. Join "${g.name}":`, url: link(g) }); if ($('#sheet').open) close(); } catch (e) { if (e.name !== 'AbortError') inviteSheet(g); }
  }
  function inviteFriends() {
    if (live() && !(me && me.name)) return accountSheet('Then you can invite friends.');
    if (groups.length === 1) return shareGroup(groups[0]);
    if (groups.length) return sheet('Invite friends to', `<div class="pickgroup">${groups.map(g => `<button data-do="sharegroup" data-id="${esc(g.id)}"><b>${esc(g.name)}</b><small>${+g.members} ${+g.members === 1 ? 'member' : 'members'}</small></button>`).join('')}</div><button data-do="newgroup">New group</button>`);
    newGroup();
  }
  const newGroup = () => sheet('Invite friends', `<p>Name your group, then send the link. Only people in it see your scores.</p><form id="f-quick"><label for="q-name">Group name</label><input id="q-name" maxlength="30" minlength="2" required autocomplete="off" value="${esc(((me && me.name || 'My').slice(0, 20)) + (me && me.name ? "'s group" : ' group'))}"><button class="main big">Next</button></form>`);
  function inviteSheet(g) {
    if (!live()) return sheet('Invite friends', '<p>On the live site you type a friend\'s mobile number or email here. The invite is waiting when they sign in, and your own Messages app opens with a link to send them. This preview has no database, so there is nobody to invite yet.</p>');
    sheet('Invite to ' + esc(g.name), `${canShare ? `<button class="invite big" data-do="sharegroup" data-id="${esc(g.id)}">${plus}Send the link</button><p class="or">Or invite one person:</p>` : ''}<form id="f-invite" data-id="${esc(g.id)}"><label for="friend">Friend's mobile number or email</label><input id="friend" required autocomplete="off"><button class="main">Invite</button><p class="or">They'll see the invite when they sign in. You send the message yourself, so it comes from you.</p></form><div id="sent"></div><p class="or">Or share it yourself:</p><div class="share"><button data-do="copycode" data-id="${esc(g.id)}" aria-label="Copy group code ${esc(g.code)}">${esc(g.code)}${copyIco}</button><button data-do="copylink" data-id="${esc(g.id)}">Copy link${copyIco}</button></div>`);
  }

  /* ---------- you ---------- */
  // What "Copy my day" puts on the clipboard: one line per game, best first.
  const dayText = () => { const d = day().filter(s => G.some(g => g.id === s.game_id)).sort((a, b) => b.points - a.points), url = (C.SITE_URL || '').replace(/^https?:\/\/|\/$/g, '');
    return `🧠🥯 Brain Bagel, ${niceDate()}\n\n` + d.map(s => { const g = G.find(x => x.id === s.game_id); return `${g.emoji} ${g.name}: ${S.full(g, s)} (${s.points})`; }).join('\n') + `\n\n🏆 Total: ${d.reduce((a, s) => a + s.points, 0)} points` + (url ? '\n' + url : ''); };
  function drawYou() {
    if (!me || !me.name) { $('#you').innerHTML = `<div class="head"><h1>You</h1></div><div class="empty"><h2>Keep your scores</h2><p>${live() ? `Sign in with your ${C.PHONE_SIGNIN ? 'phone number or email' : 'email'} to log scores and join groups.` : 'Pick a display name to start logging scores.'}</p><button class="main" data-do="account">${live() ? 'Sign in' : 'Pick a name'}</button></div>`; return; }
    const days = new Set(mine.map(s => s.day)); let k = 0, i = days.has(today()) ? 0 : 1; while (days.has(daysAgo(i))) { k++; i++; }
    const d = day(), pts = d.reduce((a, s) => a + s.points, 0), wk = mine.filter(s => s.day >= daysAgo(6)).reduce((a, s) => a + s.points, 0);
    $('#you').innerHTML = `<div class="head"><h1>${esc(me.name)}</h1><button data-do="rename">Edit name</button></div>
      <div class="stats"><div><b>${pts}</b><span>points today</span></div><div><b>${wk}</b><span>last 7 days</span></div><div><b>${k}</b><span>day streak</span></div></div>
      <h2>Today</h2>${d.length ? `<ul class="log">${d.map(s => { const g = G.find(x => x.id === s.game_id); return g ? `<li><span>${g.emoji} ${g.name}: ${S.full(g, s)}</span><b>${s.points}</b></li>` : ''; }).join('')}</ul><button class="main" data-do="copyday">Copy my day to share</button>` : '<p class="note">Nothing logged yet today.</p>'}
      <div class="acts" style="padding-top:26px">${live() ? '<button data-do="signout">Sign out</button>' : ''}<button class="red" data-do="wipe">${live() ? 'Delete account' : 'Clear everything on this device'}</button></div>`;
  }

  /* ---------- plumbing ---------- */
  const views = ['games', 'leaderboard', 'groups', 'you', 'about', 'privacy', 'terms'];
  function go(v) { if (location.hash.slice(1) !== v) location.hash = v; else show(); }
  const redraw = () => { const m = mark(document.activeElement); drawGames(); refocus(m); };
  function show(first) {
    const h = location.hash.slice(1), v = views.includes(h) ? h : 'games', moved = v !== view; view = v;
    views.forEach(x => $('#v-' + x).hidden = x !== v);
    document.querySelectorAll('.tabs a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const m = mark(document.activeElement);
    if (db) ({ games: drawGames, leaderboard: drawBoard, groups: drawGroups, you: drawYou })[v]?.();
    if (moved && !first) { scrollTo(0, 0); const t = $('#v-' + v + ' h1'); document.title = v === 'games' ? 'Brain Bagel' : (t ? t.textContent : v) + ' - Brain Bagel'; if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } } else refocus(m);
  }
  // The green dot: a real count of today's scores across every player.
  async function drawLive() {
    const n = +(await db.scoresToday().catch(() => 0)) || 0; $('#live').hidden = !n;
    $('#live').innerHTML = n ? `<i aria-hidden="true"></i>${n.toLocaleString('en-US')} ${n === 1 ? 'score' : 'scores'} logged today` : '';
  }
  setInterval(() => { if (db && live() && !document.hidden) drawLive(); }, 60000);
  async function refresh() {
    const [m, s, g, i] = await Promise.allSettled([db.me(), db.mine(), db.groups(), db.invites()]);
    if (m.status === 'fulfilled') me = m.value; else if (!me) throw m.reason;
    if (s.status === 'fulfilled') mine = s.value; if (g.status === 'fulfilled') groups = me ? g.value : []; if (i.status === 'fulfilled') invites = me ? i.value : [];
    $('.tabs a[href="#groups"]').classList.toggle('dot', invites.length > 0);
    if (scope && !groups.some(g => g.id === scope)) scope = '';
    $('#account').removeAttribute('aria-label'); $('#account').textContent = me && me.name ? me.name : live() ? 'Sign in' : 'Pick a name'; $('#topinvite').innerHTML = plus + 'Invite'; $('#topinvite').hidden = !(me && me.name); document.body.classList.toggle('named', !!(me && me.name)); show(); drawLive();
  }
  const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); toast(m); } catch { sheet('Copy this', `<textarea readonly id="copybox">${esc(t)}</textarea>`); $('#copybox').select(); } };
  const confirmSheet = (t, p, label, act, id = '') => sheet(t, `<p>${p}</p><button class="main danger" data-do="${act}" data-id="${esc(id)}">${label}</button>`);
  const grp = id => groups.find(g => g.id === id);

  const acts = {
    duo: () => sheet('Play two at once', $('#duosteps').outerHTML.replace('id="duosteps"', '')),
    close, board: () => { close(); go('leaderboard'); },
    // readText has to be the first thing in the tap or Safari refuses it.
    paste: async () => { if (!canRead) return logSheet(); let t; try { t = await navigator.clipboard.readText(); } catch { logSheet(); return openBox("Your browser didn't share the clipboard. Paste into the box instead."); } try { await take(t); } catch (e) { logSheet(); fail(e); } },
    clip: async (id, b) => { let t; try { t = await navigator.clipboard.readText(); } catch { return openBox('Tap the small Paste bubble when it appears, or paste into the box.'); } await take(t, id, b.dataset.day); },
    pick: (id, b) => { const x = b.dataset.v === 'X'; return commit([{ g: G.find(g => g.id === id), raw: x ? null : +b.dataset.v, failed: x }], b.dataset.day); },
    keep: () => commit(review.list, review.d), drop: id => { const l = review.list.filter(p => p.g.id !== id); l.length ? reviewSheet(l, review.d) : close(); },
    undo: async () => { const u = undo; for (const [id, s] of u.before) s ? await db.log(id, s.raw === null ? null : +s.raw, !!s.failed, u.d) : await db.unlog(id, u.d); close(); await refresh(); changed(); toast('Undone'); },
    log: id => logSheet(id), cat: id => { cat = id; redraw(); }, go: id => go(id), finish: () => me && me.name ? afterName() : accountSheet("Then you'll join the group."),
    npa: () => $('#npa').closest('label').scrollIntoView({ block: 'center' }), retry: () => location.reload(),
    resend: async () => { await db.sendCode(forms.who); forms.at = Date.now(); toast(forms.who.email && !C.EMAIL_CODES ? 'New link sent' : 'New code sent'); }, rewho: () => { forms.who = null; keepWho(); accountSheet(hold.get() ? 'Your score is waiting.' : ''); },
    lbgame: id => { lb.game = id; ls.set('lbgame', id); return drawBoard(); }, lbdays: d => { lb.days = +d; return drawBoard(); }, player: i => playerSheet(+i), how: () => howSheet(), howdone: () => { ls.set('howdone', 1); close(); drawHow(); },
    account: () => me && me.name ? go('you') : accountSheet(), rename: () => sheet('Edit name', `<form id="f-name"><label for="name">Display name</label><input id="name" minlength="2" maxlength="20" required value="${esc(me.name)}"><button class="main">Save name</button></form>`),
    clip: async id => { const show = () => { const d = $('#sheet details'); if (d) d.open = true; };
      const t = await navigator.clipboard.readText().catch(() => { show(); throw new Error('Tap the little Paste bubble when it appears, or paste into the box below.'); });
      try { await take(t, id); } catch (e) { show(); throw e; } },
    unlog: async (id, b) => { await db.unlog(id, b.dataset.day); close(); await refresh(); changed(); toast('Score removed'); },
    scope: id => { if (id !== scope) lb.n = null; scope = id; return drawBoard(); }, reboard: drawBoard, gboard: id => { if (id !== scope) lb.n = null; scope = id; go('leaderboard'); },
    invite: id => inviteSheet(grp(id)), invitefriends: () => inviteFriends(), sharegroup: id => shareGroup(grp(id)), newgroup: () => newGroup(), copylink: id => copy(link(grp(id)), 'Invite link copied'), copycode: id => copy(grp(id).code, 'Group code copied'),
    yes: async id => { try { await db.answer(id, true); toast("You're in"); } finally { await refresh(); } }, no: async id => { try { await db.answer(id, false); } finally { await refresh(); } },
    people: async id => { const g = grp(id), l = await db.people(id); sheet(esc(g.name), `<ul class="log">${l.map(p => `<li><span>${esc(p.name)}${p.owner ? ', owner' : ''}</span>${g.owner && !p.owner ? `<button class="red" data-do="kick" data-id="${esc(p.id)}" data-group="${esc(id)}">Remove</button>` : ''}</li>`).join('')}</ul>${g.owner ? '<p class="or">Removing someone also changes the group code.</p>' : ''}`); },
    kick: async (uid, b) => { const gid = b.dataset.group; await db.removeMember(gid, uid); await refresh(); await acts.people(gid); },
    leave: id => { const g = grp(id); g.owner ? confirmSheet('Delete ' + esc(g.name) + '?', 'The group and its leaderboard disappear for everyone in it. Personal scores stay.', 'Delete group', 'leave2', id) : confirmSheet('Leave ' + esc(g.name) + '?', 'You can rejoin later with the code.', 'Leave group', 'leave2', id); },
    leave2: async id => { await db.leaveGroup(id); close(); await refresh(); },
    copyday: () => copy(dayText(), 'Copied. Paste it in your group chat'),
    signout: async () => { await db.signOut(); await refresh(); },
    wipe: () => confirmSheet(live() ? 'Delete your account?' : 'Clear everything?', live() ? 'This removes your sign-in, name, scores and any groups you own. It can\'t be undone.' : 'This removes your name, scores and groups from this device. It can\'t be undone.', live() ? 'Delete account' : 'Clear everything', 'wipe2'),
    wipe2: async () => { await db.deleteAccount(); ls.set('plays', {}); ls.set('seen', {}); hold.set(null); opened.set([]); close(); await refresh(); toast('Deleted'); }
  };
  const forms = {
    'f-log': f => { const g = G.find(x => x.id === f.dataset.id), v = $('#raw').value.trim(), raw = Number(v); if (v === '' || !S.valid(g, raw)) throw new Error(`Enter a number from ${S.lo(g)} to ${S.hi(g)}.`); return commit([{ g, raw, failed: false }], f.dataset.day); },
    'f-name': async () => { const n = $('#name').value.trim(); if (n.length < 2) throw new Error('Use at least 2 characters.'); await db.setName(n); me = { name: n }; await afterName(); },
    'f-send': async () => { const who = contact($('#who').value); await db.sendCode(who); forms.who = who; forms.at = Date.now(); keepWho(); codeSheet(); },
    'f-code': async () => { await db.checkCode(forms.who, $('#code').value.replace(/\D/g, '')); forms.who = null; keepWho(); me = await db.me(); if (me && me.name) await afterName(); else accountSheet(hold.get() ? 'Your score is waiting.' : ''); },
    'f-suggest': async f => { const v = $('#suggest').value.trim(), key = t => t.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[^a-z0-9]/g, ''), k = key(v);
      if (k.length < 2) throw new Error('Type the name of a game.');
      const have = G.find(g => key(g.name) === k || k.startsWith(key(new URL(g.url).host.replace(/^www\./, ''))) && g.id !== 'wordle');
      if (have) { f.reset(); return $('#suggested').textContent = `Good news: ${have.name} is already on the list.`; }
      await db.suggest(v); f.reset(); $('#suggested').textContent = live() ? `Thanks! We'll look for ${v}.` : `Saved ${v} on this device. Suggestions reach you once the site is connected to its database.`; },
    'f-new': async f => { const n = $('#g-name').value.trim(); if (n.length < 2) throw new Error('Give the group a name.');
      const make = async () => { const id = await db.createGroup(n); f.reset(); await refresh(); changed(); go('groups'); toast(`${n} created`); if (live() && grp(id)) inviteSheet(grp(id)); };
      if (me && me.name) return make(); todo = make; accountSheet('Your friends will see it in the group.'); },
    'f-quick': async () => { const id = await db.createGroup($('#q-name').value.trim()); await refresh(); if (grp(id)) inviteSheet(grp(id)); },
    'f-join': async f => { const t = $('#g-code').value.trim(), c = (t.match(/[?&]join=([a-z0-9]{8})(?![a-z0-9])/i) || t.match(/^([a-z0-9]{8})$/i) || [])[1]; if (!c) throw new Error('Enter the 8-character code, or paste the whole invite link.'); if (live() && (!me || !me.name)) { ls.set('join', c); return accountSheet('Then you\'ll join the group.'); } await db.joinGroup(c); f.reset(); await refresh(); toast("You're in"); },
    'f-invite': async f => { const g = grp(f.dataset.id), who = contact($('#friend').value); await db.invite(g.id, who.phone ? who.phone.slice(1) : who.email);
      const msg = encodeURIComponent(`Join my group "${g.name}" on Brain Bagel: ${link(g)}`), href = who.phone ? `sms:${who.phone}?&body=${msg}` : `mailto:${encodeURIComponent(who.email)}?subject=${encodeURIComponent('Join my Brain Bagel group')}&body=${msg}`;
      f.reset(); $('#sent').innerHTML = `<p><b>Invite added.</b> Now send it:</p><a class="btn main" href="${esc(href)}">${who.phone ? 'Text them the link' : 'Email them the link'}</a>`; }
  };
  const keepWho = () => { try { sessionStorage.setItem('daily.who', JSON.stringify(forms.who ? { who: forms.who, at: forms.at } : null)); } catch {} };
  try { const w = JSON.parse(sessionStorage.getItem('daily.who')); if (w) { forms.who = w.who; forms.at = w.at; } } catch {}
  const openBox = m => { const d = $('#sheet details'); if (d) d.open = true; fail({ message: m }); if ($('#paste')) $('#paste').focus(); };
  const busy = async (el, fn) => { if (el && el.disabled) return; if (el) { el.disabled = true; el.setAttribute('aria-busy', 'true'); } const er = $('#err'); if (er) er.textContent = ''; try { await fn(); } catch (e) { fail(e); } finally { if (el) { el.disabled = false; el.removeAttribute('aria-busy'); } } };

  // The second half of a double tap must not hit whatever just appeared under the finger.
  document.addEventListener('click', e => { if (e.isTrusted && e.detail && performance.now() - sheetAt < 350) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-play]'); if (p) { const id = p.dataset.play; played(id); if (!APP && scored.some(g => g.id === id)) opened.add(id); if (APP) { e.preventDefault(); post({ play: id }); } return close(); }
    const b = e.target.closest('[data-do]'); if (b) return db || /^(close|retry|npa)$/.test(b.dataset.do) ? busy(b.tagName === 'BUTTON' ? b : null, () => acts[b.dataset.do](b.dataset.id, b)) : toast('Still connecting. Try again in a moment.');
    const t = e.target.closest('.tabs a, .logo'); if (t && t.hash === '#' + view) scrollTo({ top: 0, behavior: 'smooth' });
  });
  // Tapping outside closes the sheet, unless there's something typed in it to lose.
  $('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget && ![...e.currentTarget.querySelectorAll('input,textarea')].some(i => i.type !== 'checkbox' && i.value !== i.defaultValue)) close(); });
  document.addEventListener('submit', e => { e.preventDefault(); if (db) busy(e.submitter, () => forms[e.target.id](e.target)); else toast('Still connecting. Try again in a moment.'); });
  // Pasting into the box saves straight away.
  document.addEventListener('paste', e => { const b = e.target; if (b.id !== 'paste') return; setTimeout(() => busy(null, () => take(b.value, b.dataset.id, b.dataset.day)), 0); });
  document.addEventListener('input', e => { const b = e.target; if (b.id === 'code' && !(e.data && e.data.length === 1) && !/^delete/.test(e.inputType || '') && /^\d{6,10}$/.test(b.value.replace(/\D/g, ''))) busy(b.form.querySelector('button'), () => forms['f-code']());
    if (b.id === 'paste' && !/paste/i.test(e.inputType || '') && S.find(b.value).some(p => !b.dataset.id || p.g.id === b.dataset.id)) { clearTimeout(busy.t); busy.t = setTimeout(() => b.isConnected && busy(null, () => take(b.value, b.dataset.id, b.dataset.day)), 700); } });
  document.addEventListener('change', e => { if (e.target.id === 'npa') { ls.set('npa', e.target.checked); toast(e.target.checked ? 'Personalized ads are off' : 'Setting saved'); } });
  addEventListener('hashchange', () => { close(); show(); });

  // Coming back from a game: ask how it went, at most twice. Under 8 seconds counts as a mis-tap and is asked next time.
  function welcomeBack(e) {
    if (document.hidden || !db) return;
    if (lastDay !== today()) { lastDay = today(); refresh().catch(fail); }
    // Never redraw on focus: it can arrive in the middle of a tap and swallow it.
    else if (e && e.type !== 'focus' && view === 'games') redraw();
    if (!away || $('#sheet').open) return;
    const o = opened.list().filter(o => Date.now() - o.at > 8000 && Date.now() - o.at < 6 * 36e5 && o.asked < 2).pop(); if (!o) return;
    // Played before midnight, back just after: it still counts for the day it was played.
    const d = o.day !== today() && new Date().getHours() < 3 ? o.day : today(); away = false;
    if (scoreOf(o.id, d)) return opened.drop(o.id);
    opened.set(opened.list().map(x => x.id === o.id ? { ...x, asked: x.asked + 1 } : x)); logSheet(o.id, d); const no = sheetNo;
    // Browsers that already granted clipboard access (mostly Android) can show the result ready to save.
    if (canRead && navigator.permissions) navigator.permissions.query({ name: 'clipboard-read' }).then(p => p.state === 'granted' && navigator.clipboard.readText().then(t => no === sheetNo && take(t, o.id, d, true))).catch(() => {});
  }
  addEventListener('pagehide', () => { away = true; }); document.addEventListener('visibilitychange', () => { if (document.hidden) away = true; }); addEventListener('blur', () => { if (installed) away = true; });
  setInterval(() => { if (!document.hidden && db && lastDay !== today() && !$('#sheet').open) { lastDay = today(); refresh().catch(() => {}); } }, 20000);
  // Another window saved something: redraw this one, unless a form is open here.
  addEventListener('storage', e => { if (e.key === 'daily.ping' && db) refresh().catch(() => {}); });
  document.addEventListener('visibilitychange', welcomeBack); addEventListener('focus', welcomeBack); addEventListener('pageshow', welcomeBack);

  // The app calls this with whatever text a game's Share button produced.
  let ready; const started = new Promise(r => { ready = r; });
  if (APP) window.dailyReceive = async (id, text) => {
    await started;
    try {
      const list = await take(text, id), n = nextGame();
      post(me && me.name ? { saved: list.map(p => ({ name: p.g.name, show: S.show(p.g, p), points: S.points(p.g, p.raw, p.failed) })), id, next: n ? { id: n.id, name: n.name } : null } : { needName: true, id });
    } catch (e) { post({ failed: plain(e.message), id }); }
  };

  /* ---------- start ---------- */
  document.querySelectorAll('[data-contact]').forEach(e => e.textContent = C.CONTACT_EMAIL || '(contact email not set yet)');
  document.querySelectorAll('[data-operator]').forEach(e => e.textContent = C.OPERATOR || '(operator name not set yet)');
  $('#makers').innerHTML = G.map(g => `<li><b>${g.name}</b>: <a href="${g.url}" target="_blank" rel="noopener">${esc(g.by)}</a></li>`).join('');
  $('#npa').checked = !!ls.get('npa') || !!navigator.globalPrivacyControl;
  drawGames(); show(true);
  (async () => {
    const q = new URLSearchParams(location.search), join = q.get('join'), shared = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join('\n');
    if (join) ls.set('join', join);   // kept first, so a failed start can't lose the invite
    if (join || shared) { try { history.replaceState(null, '', location.pathname + location.hash); } catch {} }
    const back = new URLSearchParams(location.hash.slice(1)), cameIn = back.has('access_token'), badLink = back.has('error_code') || back.has('error');
    if (badLink) { try { history.replaceState(null, '', location.pathname); } catch {} }
    db = await window.openStore(); await refresh(); ready(); if (APP) post({ ready: true });
    if (badLink) return accountSheet('That link has expired or was already used.');
    if (cameIn) { if (!me) return accountSheet("That link didn't work."); return me.name ? await afterName() : accountSheet(hold.get() ? 'Your score is waiting.' : ''); }
    if (join && live()) { me && me.name ? await afterName() : accountSheet('A friend invited you to their group.'); }
    else if (shared) await take(shared).catch(e => { logSheet(); fail(e); }); else welcomeBack();
  })().catch(e => { ready(); if (db) return fail(e); $('#offline').hidden = false; });
}
try { console.log('%c Brain Bagel %c scores are checked by the database, not by the browser. Nice try though. github.com/revefelct/brain-bagel', 'background:#111;color:#fff;padding:3px 6px;border-radius:3px;font-weight:600', 'color:#888'); } catch { /* console blocked */ }
