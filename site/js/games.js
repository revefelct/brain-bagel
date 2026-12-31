// Add a game: one entry here, a 500x625 cover in /covers, and one row in the games table (supabase/schema.sql).
// Then give it a reader in R below: it finds the score in the text the game's Share button copies. Return a number, 'X' for a loss, or null.
(() => {
  // Reads each game's shared text. NAMES stop one game's match from running into the next game's result.
  const NAMES = { krillion: 'krillion', farflung: 'farflung', wordle: 'wordle', maptap: 'maptap', qbdimes: 'dimes\\s+no', minutecryptic: 'minute\\s*cryptic', satle: 'satle', squardle: 'squardle', waffle: '#\\s*waffle', travle: '#\\s*travle', bandle: 'bandle', perceptle: 'perceptle', connections: 'connections\\s+puzzle', strands: 'strands\\s*#', worldle: '#\\s*worldle', tradle: '#\\s*tradle' };
  // Up to n characters that don't run into another game's result.
  const gap = (id, n) => `(?:(?!${Object.keys(NAMES).filter(k => k !== id).map(k => NAMES[k]).join('|')})[\\s\\S]){0,${n}}?`;
  const NO = "\\d{1,3}(?:[,.\\s'’]\\d{3})+(?!\\d)|\\d+", rx = (s, f = 'giu') => new RegExp(s, f);
  const val = s => /^x$/i.test(s) ? 'X' : parseFloat(s.replace(/[,.\s'’](?=\d{3}(?!\d))/g, '').replace(',', '.'));
  // Two different scores for one game (a group chat) can't be told apart, so neither is taken.
  const only = v => new Set(v).size === 1 ? v[0] : null;
  const num = (t, re) => only([...t.matchAll(re)].map(m => val(m[1])));
  const clean = t => String(t).replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff*`]/g, '').replace(/[^\S\n]+/g, ' ');
  const lineEnd = '(?=[^\\p{L}\\d\\n]*(?:\\n|$)|[^\\p{L}\\d\\n]+(?:\\d[\\d,. ]*m\\b))', K = `\\bKrillion\\s*#\\s*(?:${NO})(?![\\d,])`, KG = gap('krillion', 80);
  const R = {
    krillion: t => { const s = num(t, rx(`${K}${KG}(?:(?<=\\n)[^\\p{L}\\d\\n]*|(?<=#[\\d,]+)[^\\p{L}\\d\\n]+|score:?\\s*)(\\d{1,3})(?![\\d,.]*\\d|\\s*(?:m|ft|km)\\b)(?:\\s*/\\s*700)?(?:\\s*(?:pts|points))?${lineEnd}`));
      if (s !== null) return s; const d = num(t, rx(`${K}${KG}(?<![\\d,.])(\\d{1,3}(?:[,.\\s]\\d{3})|\\d{1,4})\\s*m\\b`)); return d === null ? null : d / 10; },
    // "Farflung #85 · 335/500 km". The number before the slash is the score. Harder settings can take it past 500.
    farflung: t => { const H = `\\bFarflung\\b${gap('farflung', 120)}`, r = [...t.matchAll(rx(`${H}(?<![\\d,.])(\\d{1,3}(?:\\.\\d+)?)\\s*(?:\\/|(?:out )?of)\\s*500\\s*km\\b`))].map(m => +m[1]);
      return r.length ? only(r) : num(t, rx(`${H}(?:(?<=\\n)|(?<=#[\\d,]+\\s+)|[^\\p{L}\\d\\s,.#/]\\s*|(?:score|distance|got|away|by)\\s+)(?<![\\d,.])(\\d{1,3}(?:\\.\\d+)?|\\d{1,3}(?:[,.\\s]\\d{3})+|\\d{4,})\\s*km\\b`)); },
    wordle: t => num(t, rx(`\\bWordle\\s+#?(?:${NO}):?\\s+([1-6X])\\/6(?![\\d.]*\\d)`)),
    maptap: t => num(t, rx(`\\bmaptap${gap('maptap', 200)}Final score:?\\s*(\\d{1,3}(?:[,.\\s'’]\\d{3})(?!\\d)|\\d{1,4})(?!\\d|\\s*[-–]\\s*\\d)`)),
    qbdimes: t => num(t, rx(`\\bDimes No\\.?\\s*(?:${NO})(?!\\d|[^\\n]{0,12}Primetime|\\s*Primetime)${gap('qbdimes', 90)}(?<![\\d.,])(\\d{1,3}(?:[.,]\\d)?)\\s*passer rating`)),
    minutecryptic: t => { const G = `minute\\s*cryptic${gap('minutecryptic', 300)}`;
      const v = [...t.matchAll(rx(`${G}\\b(\\d+)\\s+(under|over)\\b[^\\n]{0,20}\\bpar\\b`))].map(m => /under/i.test(m[2]) ? -m[1] : +m[1]);
      return v.length ? only(v) : rx(`${G}(?<!\\bnot )\\b(?:on|at|equal(?:s|led)?)\\b[^\\n]{0,20}\\bpar\\b`, 'iu').test(t) ? 0 : null; },
    satle: t => num(t, rx(`\\bSatle\\s*#?\\s*(?:${NO})\\s*:?[^\\p{L}\\d\\n]*\\s*([1-6X])\\/6(?!\\d)`)),
    squardle: t => num(t, rx(`\\bDaily Squardle\\s*#?\\s*(?:${NO})(?!\\d)${gap('squardle', 60)}(?<!\\d)(\\d{1,2})\\s+guess(?:es)?\\s+(?:to spare|left|remaining)`)),
    waffle: t => num(t, rx(`#\\s*waffle\\s*(?:${NO})\\s+([0-5X])\\/5(?!\\d)`)),
    travle: t => { const H = `#\\s*travle\\s*#?\\s*(?:${NO})(?!\\d)`, v = num(t, rx(`${H}\\s*\\+\\s*(\\d{1,2})(?!\\d)`)); return v !== null ? v : rx(`${H}\\s*\\(\\s*\\d+\\s+away`, 'iu').test(t) && !rx(`${H}\\s*\\+`, 'iu').test(t) ? 'X' : null; },
    bandle: t => num(t, rx(`\\bBandle\\s*#?\\s*(?:${NO})\\s+([1-6X])\\/6(?!\\d)`)),
    // Connections shares only its rows of four squares. A row of one color is a solved group, any other row is a mistake, and four mistakes end the game.
    connections: t => only([...t.matchAll(rx(`\\bConnections\\s+Puzzle\\s*#?\\s*(?:${NO})\\s*((?:[🟨🟩🟦🟪]\\s*)+)`))].map(m => { const c = [...m[1].replace(/\s/g, '')], rows = []; while (c.length) rows.push(c.splice(0, 4).join(''));
      const right = rows.filter(r => /^(🟨{4}|🟩{4}|🟦{4}|🟪{4})$/u.test(r)).length, wrong = rows.length - right; return right === 4 && wrong < 4 ? 4 - wrong : right < 4 && wrong === 4 ? 'X' : null; })),
    // Strands can't be lost. The yellow dot is the spangram, so a result without one isn't finished. Each bulb is a hint.
    strands: t => only([...t.matchAll(rx(`\\bStrands\\s*#\\s*(?:${NO})[^\\n]*\\n(?:[^\\n🔵🟡💡]*\\n)?((?:[🔵🟡💡]\\s*)+)`))].map(m => m[1].includes('🟡') ? [...m[1]].filter(c => c === '💡').length : null)),
    worldle: t => num(t, rx(`#\\s*Worldle\\s*#?\\s*(?:${NO})(?!\\d)\\s*(?:\\([^)\\n]*\\)\\s*)?([1-6X])\\/6(?!\\d)`)),
    // The US edition is a different puzzle, so only the main one counts.
    tradle: t => num(t, rx(`#\\s*Tradle\\s*#\\s*(?:${NO})(?!\\d)\\s*([1-6X])\\/6(?!\\d)`)),
    // "Perceptle #165 - A (87)", then the five round scores. Many sites copy the name and score differently, so other addresses are refused and the grade has to fit the score.
    perceptle: t => { if (/perceptle\.(?!com\b)[a-z]{2,}|[a-z]perceptle\.|perceptle[a-z-]+\./i.test(t)) return null;
      const v = [...t.matchAll(rx(`\\bPerceptle\\s*#\\s*(?:${NO})[^\\p{L}\\d\\n]*\\n?[^\\p{L}\\d\\n]*([SABCDF])(?![\\p{L}\\d])[^\\p{L}\\d\\n]*(\\d{1,3})(?![\\d.,]*\\d|\\s*\\/\\s*(?!100(?!\\d))\\d)`))].filter(m => m[1].toUpperCase() === (m[2] >= 95 ? 'S' : m[2] >= 85 ? 'A' : m[2] >= 70 ? 'B' : m[2] >= 55 ? 'C' : m[2] >= 40 ? 'D' : 'F')).map(m => +m[2]);
      return only(v); }
  };
  window.GAMES = [
    { id: 'krillion', emoji: '🦐', name: 'Krillion', by: 'krillion.io', url: 'https://krillion.io/', cat: 'trivia', blurb: 'Rarer answers sink deeper',
      kind: 'max', max: 700, label: 'The big number, out of 700 (not the depth)' },
    { id: 'farflung', emoji: '🗺️', name: 'Farflung', by: 'Farflung LLC', url: 'https://farflung.game/', cat: 'maps', blurb: 'Pin the country nobody else picks',
      kind: 'max', max: 500, cap: 675, label: 'Distance in km', unit: ' km' },
    { id: 'wordle', emoji: '🟩', name: 'Wordle', by: 'The New York Times', url: 'https://www.nytimes.com/games/wordle/index.html', cat: 'words', blurb: 'Five letters, six tries', nocover: true,
      kind: 'guess', max: 6, label: 'Guesses used' },
    { id: 'connections', emoji: '🟪', name: 'Connections', by: 'The New York Times', url: 'https://www.nytimes.com/games/connections', cat: 'words', blurb: 'Sort 16 words into four groups', nocover: true,
      kind: 'left', max: 4, min: 1, mistakes: true, label: 'Mistakes made' },
    { id: 'strands', emoji: '💡', name: 'Strands', by: 'The New York Times', url: 'https://www.nytimes.com/games/strands', cat: 'words', blurb: 'A word search with a secret theme', nocover: true,
      kind: 'plus', max: 20, per: 'hint', label: 'Hints used' },
    { id: 'maptap', emoji: '📍', name: 'MapTap', by: 'MapTap Inc', url: 'https://maptap.gg/', cat: 'maps', blurb: 'Tap five places on the globe',
      kind: 'max', max: 1000, label: 'Final score out of 1000' },
    { id: 'qbdimes', emoji: '🏈', name: 'QB Dimes', by: 'QB Dimes', url: 'https://qbdimes.io/', cat: 'trivia', blurb: 'Read the coverage, make the throw',
      kind: 'max', max: 158.3, label: 'Passer rating, not points (0 to 158.3)', step: '0.1' },
    { id: 'minutecryptic', emoji: '🕵️', name: 'Minute Cryptic', by: 'Minute Cryptic', url: 'https://www.minutecryptic.com/', cat: 'words', blurb: 'One cryptic clue a day',
      kind: 'par', max: 30, label: 'How far from par?' },
    { id: 'satle', emoji: '🛰️', name: 'Satle', by: 'satle.ca', url: 'https://satle.ca/', cat: 'maps', blurb: 'Name the city from space',
      kind: 'guess', max: 6, label: 'Guesses used' },
    { id: 'squardle', emoji: '🔠', name: 'Squardle', by: 'Fubar Games', url: 'https://fubargames.se/squardle/', cat: 'words', blurb: 'Six words, one grid',
      kind: 'left', max: 12, label: 'Guesses left, the number in the blue box' },
    { id: 'waffle', emoji: '🧇', name: 'Waffle', by: 'Waffle Studio Ltd', url: 'https://wafflegame.net/daily', cat: 'words', blurb: 'Swap letters into six words',
      kind: 'stars', max: 5, label: 'Swaps remaining' },
    { id: 'travle', emoji: '🧭', name: 'Travle', by: 'travle.earth', url: 'https://travle.earth/', cat: 'maps', blurb: 'Cross the map border by border',
      kind: 'plus', max: 20, label: 'Extra guesses' },
    { id: 'worldle', emoji: '🌍', name: 'Worldle', by: 'Teuteuf', url: 'https://worldle.teuteuf.fr/', cat: 'maps', blurb: 'Name the country from its outline', nocover: true,
      kind: 'guess', max: 6, label: 'Guesses used' },
    { id: 'tradle', emoji: '📦', name: 'Tradle', by: 'The Observatory of Economic Complexity', url: 'https://games.oec.world/en/tradle/', cat: 'maps', blurb: 'Name the country from its exports', nocover: true,
      kind: 'guess', max: 6, label: 'Guesses used' },
    { id: 'bandle', emoji: '🎸', name: 'Bandle', by: 'bandle.app', url: 'https://bandle.app/', cat: 'trivia', blurb: 'Guess the song, one instrument at a time',
      kind: 'guess', max: 6, label: 'Step you got it on' },
    { id: 'perceptle', emoji: '👁️', name: 'Perceptle', by: 'Tucker Gardner', url: 'https://perceptle.com/', cat: 'trivia', blurb: 'Five quick tests of your senses',
      kind: 'max', max: 100, label: 'Your total out of 100, not one round' },
    // playonly: opens the game but takes no score. It has no daily puzzle, no top score to grade against and no result text to paste.
    { id: 'summitscramble', emoji: '🏔️', name: 'Summit Scramble', by: '8th Wall and Aircards', url: 'https://summitscramble.com/', cat: 'trivia', blurb: 'Race up the mountain in 3D', playonly: true }
  ];
  // The live site shows a screenshot of each game. Those belong to the games' makers, so they are left out of this repository.
  window.GAMES.forEach(g => { g.nocover = true; });
  // Puzzle numbers on 29 December 2026, for games whose number goes up by one a day. Used to turn away old results.
  const ON = { wordle: 2019, krillion: 167, farflung: 86, qbdimes: 22, perceptle: 165, connections: 1297, strands: 1031, worldle: 1803 };
  const old = (id, t) => { if (!ON[id]) return false; const m = clean(t).match(new RegExp(NAMES[id] + '[^\\n#\\d]{0,20}#?\\.?\\s*(\\d{1,3}(?:[,.\'’' + (id === 'wordle' ? ' ' : '') + ']\\d{3})+(?!\\d)|\\d+)', 'iu')); if (!m) return false;
    const d = new Date(), n = ON[id] + Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 29)) / 864e5); return Math.abs(val(m[1]) - n) > 1; };
  const read = (g, t) => { try { return R[g.id] ? R[g.id](clean(t)) : null; } catch { return null; } };   // very old phones lack part of this syntax: they can still type a score
  const some = (n, w) => n ? `${n} ${w}${n === 1 ? '' : 's'}` : `No ${w}s`;
  const lo = g => g.min || (g.kind === 'guess' ? 1 : g.kind === 'par' ? -20 : 0), hi = g => g.cap || g.max; // cap: the most a game can give once its bonuses are added. Points still stop at 100.
  window.Score = {
    lo, hi, old,
    // Same formula as calc_points() in schema.sql. The server's answer is the one that counts.
    points(g, raw, failed) {
      if (failed) return 0;
      const v = { max: 100 * raw / g.max, guess: 100 * (g.max + 1 - raw) / g.max, stars: 100 * (raw + 1) / (g.max + 1), left: 100 * (raw + 1) / (g.max + 1),
        plus: Math.max(10, 100 - 12 * raw), par: Math.max(10, 70 - 10 * raw) }[g.kind];
      return Math.max(0, Math.min(100, Math.round(v)));
    },
    valid: (g, raw) => Number.isFinite(raw) && raw >= lo(g) && raw <= hi(g) && (g.kind === 'max' || Number.isInteger(raw)),
    show(g, s) {
      if (s.failed) return g.kind === 'guess' ? 'X/' + g.max : 'Missed';
      const r = +s.raw; if (g.mistakes) return some(g.max - r, 'mistake'); if (g.per) return some(r, g.per);
      return { max: g.unit ? r + g.unit : g.max === 158.3 ? r.toFixed(1) : r + '/' + g.max, guess: r + '/' + g.max, stars: r + '/5 stars',
        left: r + ' left', plus: r ? '+' + r : 'No extra guesses', par: r === 0 ? 'On par' : Math.abs(r) + (r < 0 ? ' under' : ' over') }[g.kind];
    },
    // The raw score with what it's out of, for a player's full list.
    full(g, s) {
      if (s.failed) return window.Score.show(g, s);
      const r = +s.raw; if (g.mistakes || g.per) return window.Score.show(g, s);
      return g.kind === 'max' ? (g.max === 158.3 ? r.toFixed(1) : r) + '/' + g.max + (g.unit || '') : g.kind === 'left' ? r + '/' + g.max + ' left' : g.kind === 'plus' ? (r ? '+' + r + (r === 1 ? ' extra guess' : ' extra guesses') : 'No extra guesses') : g.kind === 'par' ? (r ? Math.abs(r) + (r < 0 ? ' under par' : ' over par') : 'On par') : window.Score.show(g, s);
    },
    // The possible results as one-tap buttons, for every game with a short list of them.
    picks(g) {
      const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), n = v => [v, String(v)];
      if (g.mistakes) return [...r(lo(g), g.max).reverse().map(v => [v, some(g.max - v, 'mistake')]), ['X', 'Lost']]; if (g.per) return r(0, 8).map(v => [v, some(v, g.per)]);
      return { guess: () => [...r(1, g.max).map(n), ['X', 'Missed']], stars: () => [...r(0, g.max).map(n), ['X', 'Missed']], left: () => [...r(0, g.max).map(n), ['X', 'Lost']],
        plus: () => [[0, 'Perfect or +0'], ...r(1, 8).map(v => [v, '+' + v]), ['X', 'Missed']],
        par: () => [[-3, '3+ under'], [-2, '2 under'], [-1, '1 under'], [0, 'On par'], [1, '1 over'], [2, '2 over'], [3, '3 over'], [4, '4 over'], [5, '5 over'], ['X', 'Gave up']] }[g.kind]?.();
    },
    // Finds every game's result in one pasted block of text.
    // A Brain Bagel day summary is skipped: it's usually a friend's, copied from a group chat.
    find: all => { const text = String(all).replace(/Brain Bagel, [^\n]*day,[\s\S]*?(?:Total: \d+ points|$)/g, ''); return window.GAMES.map(g => { const v = read(g, text); return v === null || Number.isNaN(v) ? null : v === 'X' ? { g, raw: null, failed: true } : window.Score.valid(g, v) ? { g, raw: v, failed: false } : null; }).filter(Boolean); }
  };
})();
