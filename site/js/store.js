// One interface, two back ends. With Supabase keys in config.js scores are shared; without them everything stays on this device.
(() => {
  const C = window.DAILY, KEY = 'daily.v1';
  const live = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
  const byId = id => window.GAMES.find(g => g.id === id);

  function local() {
    let mem = { name: '', scores: [], groups: [] };
    // Read before every use: on iPhone Duo two windows of the site can be open side by side.
    const load = () => { try { mem = { ...mem, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {} };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { throw new Error("This browser won't let us save. Turn off Private Browsing or free up space, then try again."); } };
    const only = () => { throw new Error('This needs the live site. Connect the database first.'); };
    return {
      live, async me() { load(); return mem.name ? { name: mem.name } : null; },
      async setName(n) { load(); mem.name = n.trim(); save(); },
      async log(id, raw, failed, day = iso(new Date())) { load(); const g = byId(id), points = window.Score.points(g, raw, failed);
        mem.scores = mem.scores.filter(s => !(s.game_id === id && s.day === day)); mem.scores.push({ game_id: id, day, raw, failed, points }); save(); return points; },
      async unlog(id, day = iso(new Date())) { load(); mem.scores = mem.scores.filter(s => !(s.game_id === id && s.day === day)); save(); },
      async mine() { load(); return mem.scores.slice(); },
      async board({ from, to, rank, game, group, all }) { load(); const gr = mem.groups.find(g => g.id === group), only5 = !game && !all && gr && gr.games && gr.games.length ? gr.games : null;
        const r = mem.scores.filter(s => s.day >= from && s.day <= to && (!game || s.game_id === game) && (!only5 || only5.includes(s.game_id))), pts = r.reduce((a, s) => a + s.points, 0), by = {}; r.forEach(s => by[s.day] = (by[s.day] || 0) + s.points);
        let run = 0, best = 0, last = 0; Object.keys(by).sort().forEach(d => { const n = Math.round(Date.parse(d) / 864e5); run = n === last + 1 ? run + 1 : 1; last = n; best = Math.max(best, run); });
        if (rank === 'avg' && r.length < 3) return [];
        return r.length ? [{ place: 1, name: mem.name || 'You', points: pts, played: r.length, me: true, value: { avg: Math.round(10 * pts / r.length) / 10, wins: Object.values(by).filter(Boolean).length, streak: best, best: Math.max(...Object.values(by)) }[rank] ?? pts, games: r.map(s => ({ game: s.game_id, day: s.day, raw: s.raw, failed: s.failed, points: s.points })).sort((a, b) => b.day.localeCompare(a.day) || b.points - a.points) }] : []; },
      async scoresToday() { return 0; }, async groups() { load(); return mem.groups.map(g => ({ ...g, members: 1, owner: true })).sort((a, b) => !!b.main - !!a.main); },
      async setGames(id, games) { load(); mem.groups.find(g => g.id === id).games = games && games.length ? games : null; save(); }, async setMain(id) { load(); mem.groups.forEach(g => g.main = g.id === id); save(); }, async invites() { return []; },
      async createGroup(n) { load(); const id = 'g' + Date.now(); mem.groups.push({ id, name: n.trim(), code: '' }); save(); return id; },
      async leaveGroup(id) { load(); mem.groups = mem.groups.filter(g => g.id !== id); save(); },
      joinGroup: async () => only(), invite: async () => only(), answer: async () => only(), sendCode: async () => only(), checkCode: async () => only(),
      async suggest(n) { load(); mem.ideas = [...(mem.ideas || []), n].slice(-50); save(); },
      async signOut() { mem = { name: '', scores: [], groups: [] }; save(); }, async deleteAccount() { await this.signOut(); }
    };
  }

  function remote(sb) {
    const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const uid = async () => ok(await sb.auth.getSession()).session?.user?.id;
    const open = async (f, a) => ok(await sb.rpc(f, a));
    // Everything except the board (empty when signed out), the day's count and suggestions needs a signed-in player.
    const rpc = async (f, a) => { if (!await uid()) throw Object.assign(new Error('Sign in first'), { signedOut: true }); return open(f, a); };
    return {
      live,
      async me() { const id = await uid(); if (!id) return null; const p = ok(await sb.from('profiles').select('name').eq('id', id).maybeSingle()); return { name: p ? p.name : '' }; },
      setName: n => rpc('set_name', { p_name: n }),
      log: (id, raw, failed, day) => rpc('log_score', { p_game: id, p_day: day || iso(new Date()), p_raw: raw, p_failed: failed }),
      unlog: (id, day) => rpc('delete_score', { p_game: id, p_day: day || iso(new Date()) }),
      async mine() { if (!await uid()) return []; return ok(await sb.from('scores').select('game_id,day,raw,failed,points').gte('day', ago(90))); },
      board: ({ from, to, rank, game, group, all }) => (group ? rpc : open)('standings', { p_from: from, p_to: to, p_rank: rank || 'total', p_game: game || null, p_group: group || null, p_all: !!all }),
      scoresToday: () => open('scores_today', { p_day: iso(new Date()) }),
      async groups() { return await uid() ? rpc('my_groups') : []; }, async invites() { return await uid() ? rpc('my_invites') : []; },
      setGames: (id, games) => rpc('set_group_games', { p_group: id, p_games: games }), setMain: id => rpc('set_main_group', { p_group: id }),
      createGroup: n => rpc('create_group', { p_name: n }), joinGroup: c => rpc('join_group', { p_code: c }), leaveGroup: id => rpc('leave_group', { p_group: id }),
      invite: (id, c) => rpc('invite_contact', { p_group: id, p_contact: c }), answer: (id, yes) => rpc('answer_invite', { p_group: id, p_accept: yes }),
      people: id => rpc('group_people', { p_group: id }), removeMember: (id, u) => rpc('remove_member', { p_group: id, p_user: u }),
      suggest: n => open('suggest_game', { p_name: n }),
      sendCode: async who => ok(await sb.auth.signInWithOtp(who)),
      checkCode: async (who, token) => ok(await sb.auth.verifyOtp({ ...who, token, type: who.phone ? 'sms' : 'email' })),
      signOut: async () => { ok(await sb.auth.signOut()); }, async deleteAccount() { await rpc('delete_account'); await sb.auth.signOut({ scope: 'local' }); }
    };
  }

  window.openStore = async () => {
    if (!live) return local();
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/supabase.js'; // supabase-js 2.45.4, served from this site so no third-party script runs here
      s.onload = res; s.onerror = () => rej(new Error('Could not reach the server. Check your connection and reload.')); document.head.append(s); });
    return remote(window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY));
  };
  window.today = () => iso(new Date()); window.daysAgo = ago; window.isoDay = iso;
})();
