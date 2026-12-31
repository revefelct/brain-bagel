// The "paste your result" box on each game's page. Everything happens in the browser; nothing is sent until the player chooses to save.
(() => {
  const $ = id => document.getElementById(id), form = $('try'), said = $('said'), box = $('t'), S = window.Score;
  if (!form) return;
  const say = (text, link) => { said.textContent = text; if (link) { const a = document.createElement('a'); a.className = 'btn main'; a.href = link; a.textContent = 'Save it to a leaderboard'; said.append(a); } };
  const check = example => {
    const g = window.GAMES.find(x => x.id === form.dataset.game), text = box.value.trim();
    if (!text) { say(`Tap Share or Copy in ${g.name}, then paste here.`); return box.focus(); }
    const p = S.find(text).find(x => x.g.id === g.id);
    if (!p) return say(`We couldn't find a finished ${g.name} result in that. Copy it from the game's Share button and try again.`);
    if (!example && S.old(g.id, text)) return say('That result is from another day, so it would not count today.');
    say(`${S.full(g, p)} is worth ${S.points(g, p.raw, p.failed)} points.`, example ? '' : '../?text=' + encodeURIComponent(text.slice(0, 1500)));
  };
  form.addEventListener('submit', e => { e.preventDefault(); check(box.value.trim() === form.dataset.sample); });
  $('sample').addEventListener('click', () => { box.value = form.dataset.sample; check(true); });
})();
