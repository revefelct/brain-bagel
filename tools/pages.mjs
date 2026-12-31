// Writes the plain pages search engines read: one per game, the full list, sitemap.xml, robots.txt and 404.html.
// Points tables come from the same code the site scores with, so they can't drift. Run: node tools/pages.mjs [site folder]
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const SITE = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../site')), URL_ = 'https://brainbagel.app/', DAY = JSON.parse(fs.readFileSync(SITE + '/version.json', 'utf8')).v.split('.').slice(0, 3).join('-');
const w = {}; vm.runInNewContext(fs.readFileSync(SITE + '/js/games.js', 'utf8'), { window: w }); const S = w.Score, G = Object.fromEntries(w.GAMES.map(g => [g.id, g]));
const h = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// share: what the game's own Share button copies. raws: the results worth showing in the table ('X' is a loss).
export const PAGES = {
  krillion: { time: '3 minutes', share: 'Krillion #167\n412\n🐟⬛🦑🐟🐟⬛🐟', raws: [700, 600, 500, 400, 300, 200, 100],
    lead: 'Krillion asks for the answer nobody else will think of. Scores run from 0 to 700 and swing hard from day to day, so one good dive proves nothing. An average over a week does.',
    play: ['You get seven prompts and 25 seconds for each. Any answer that fits counts, and rarer ones sink deeper.', 'Your seven depths add up to a score out of 700.'],
    read: 'We take the big number, not the depth. If your copy only shows metres, we divide by ten, so 4,120m becomes 412.', also: ['farflung', 'perceptle', 'maptap'] },
  farflung: { time: '3 minutes', share: 'Farflung #85 · 335/500 km\nElusive · Rare · Uncommon · Uncommon · Rare\nhttps://farflung.game', raws: [500, 425, 350, 275, 200, 120],
    lead: 'Farflung rewards the country your friends forgot. Everyone gets the same five prompts, so comparing picks is half the fun, and the kilometres settle it.',
    play: ['Five prompts, one pin each on a world map. Several countries fit every prompt.', 'The fewer people who would pick your country, the farther you travel.'],
    read: 'We take the number before the slash. Bonuses can push it past 500 km. That still counts as 100 points, and your real distance stays on the board.', also: ['krillion', 'maptap', 'worldle', 'travle'] },
  wordle: { time: '3 minutes', share: 'Wordle 2,021 4/6\n\n⬛🟨⬛⬛⬛\n🟨⬛🟨⬛⬛\n⬛🟩🟩⬛🟩\n🟩🟩🟩🟩🟩', raws: [1, 2, 3, 4, 5, 6, 'X'],
    lead: 'The New York Times has its own Wordle leaderboard for friends with Times accounts. This one is for groups whose morning doesn’t stop at Wordle, because it adds your guesses to every other game you play.',
    play: ['One five-letter word, six guesses.', 'Green is the right letter in the right place. Yellow is the right letter in the wrong place.'],
    read: 'We read the guess count, in normal or hard mode. A result from another day is turned away, so nobody can save up a good one.', also: ['connections', 'strands', 'waffle', 'squardle'] },
  connections: { time: '5 minutes', share: 'Connections\nPuzzle #1299\n🟨🟨🟩🟨\n🟨🟨🟨🟨\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪', raws: [4, 3, 2, 1, 'X'],
    lead: 'Connections gives you a grid of squares and no score, which is how group chats end up arguing. We count the mistakes, so a clean grid beats a messy one.',
    play: ['Sort 16 words into four groups of four.', 'Four mistakes and the game is over.'],
    read: 'Each row of squares is one guess. A row of a single color is a group you got, and any other row is a mistake. The order you solved them in doesn’t change your points.', also: ['wordle', 'strands', 'minutecryptic', 'waffle'] },
  strands: { time: '5 minutes', share: 'Strands #1033\n“Ring in the new”\n🔵💡🔵🟡\n🔵🔵🔵', raws: [0, 1, 2, 3, 4, 5],
    lead: 'Nobody loses at Strands, so the only thing left to compare is who needed help. We rank by hints.',
    play: ['Find every themed word in a grid of letters, plus the spangram that touches two opposite sides.', 'Three words outside the theme earn you a hint.'],
    read: 'Each light bulb in your result is one hint. We wait for the yellow dot, which is the spangram, so half a result is never logged.', also: ['connections', 'wordle', 'squardle'] },
  maptap: { time: '2 minutes', share: 'www.maptap.gg December 9\n100🎯 97🔥 95🏅 95🏅 97🔥\nFinal score: 964', raws: [1000, 950, 900, 850, 800, 700, 600],
    lead: 'MapTap has groups of its own. Use this one if your friends also play Farflung, Worldle or Wordle and you want a single table for all of it.',
    play: ['Tap where you think five places are on a globe.', 'Closer is better, and later rounds are worth more. A perfect day is 1,000.'],
    read: 'We take the final score, not the five round scores above it.', also: ['worldle', 'farflung', 'tradle', 'satle', 'travle'] },
  qbdimes: { time: '3 minutes', share: 'Dimes No. 22\n🟢⚫🔴🟢🟢\n79.8 passer rating, 0 dimes. Backup QB.', raws: [158.3, 130, 110, 90, 70, 50, 25],
    lead: 'QB Dimes hands everyone the same five snaps, so there are no excuses about the defense. Put your passer ratings side by side and see who reads coverage and who throws into it.',
    play: ['Five plays a day. Count the safeties, snap it, then throw a bullet or a lob before the rush gets there.', 'The day ends as a passer rating, and 158.3 is perfect.'],
    read: 'We read the passer rating, not the 0 to 1,000 points. Primetime results are a different set of plays, so they are left out.', also: ['krillion', 'maptap', 'perceptle'] },
  minutecryptic: { time: '2 minutes', share: 'Minute Cryptic - 29 December, 2026\n🟣⚪\n🏆 1 hint – 2 under par', raws: [-3, -2, -1, 0, 1, 2, 3, 'X'],
    lead: 'Minute Cryptic scores like golf, which makes it awkward to compare with anything else. Par is worth 70 points here, and every stroke moves you by 10.',
    play: ['One cryptic crossword clue a day.', 'Hints and revealed letters cost strokes, and the community sets par.'],
    read: 'We read how far over or under par you finished. “On par” works too.', also: ['wordle', 'connections', 'squardle'] },
  satle: { time: '2 minutes', share: 'Satle #412 🛰️ 3/6', raws: [1, 2, 3, 4, 5, 6, 'X'],
    lead: 'Satle shows you a city from space and lets you work it out. It pairs well with the other map games, and one board can hold all of them.',
    play: ['Name the city from satellite pictures.', 'You have six guesses.'],
    read: 'We read the guess count.', also: ['worldle', 'maptap', 'tradle', 'travle'] },
  squardle: { time: '10 minutes', share: 'I won Daily Squardle #1790 with 7 guesses to spare!\nWord found after 4 guesses:\n🟩🟩\nWord found after 9 guesses:\n🟨', raws: [12, 9, 7, 5, 3, 1, 0, 'X'],
    lead: 'Squardle is six words crossing in one grid, and finishing at all is worth bragging about. We score the guesses you had left.',
    play: ['Solve six crossing words together.', 'Each guess fills a row and a column, so one word tests several others.'],
    read: 'We look for “guesses to spare” in the daily result. The weekly puzzle is separate and isn’t counted.', also: ['waffle', 'wordle', 'connections'] },
  waffle: { time: '3 minutes', share: '#waffle1803 5/5\n\n🟩🟩🟩🟩🟩\n🟩⭐🟩⭐🟩\n🟩🟩⭐🟩🟩\n🟩⭐🟩⭐🟩\n🟩🟩🟩🟩🟩', raws: [5, 4, 3, 2, 1, 0, 'X'],
    lead: 'Every Waffle can be solved with five swaps to spare, so your stars show exactly how close to perfect you were.',
    play: ['Swap letters until all six words are right.', 'Each swap you have left at the end is a star, up to five.'],
    read: 'We count the stars in the daily result. Special editions such as Deluxe are left out.', also: ['wordle', 'squardle', 'connections'] },
  travle: { time: '4 minutes', share: '#travle #1234 +2 (1 hint)\n✅✅🟧✅✅\nhttps://travle.earth', raws: [0, 1, 2, 3, 5, 7, 'X'],
    lead: 'Travle gives a different route every day, so a raw guess count means little. We rank by extra guesses past the shortest path.',
    play: ['Get from one country to another by naming the countries between them.', 'The shortest route is the target. Wrong turns cost you guesses.'],
    read: 'We read the plus number, and +0 is a perfect route. Regional versions such as the US map are left out, because not everyone plays the same one.', also: ['worldle', 'maptap', 'farflung', 'tradle'] },
  worldle: { time: '2 minutes', share: '#Worldle #1805 (31.12.2026) 3/6 (100%)\n🟩🟩🟩🟨⬜↗️\n🟩🟩🟩🟩🟨➡️\n🟩🟩🟩🟩🟩🎉\nhttps://worldle.teuteuf.fr', raws: [1, 2, 3, 4, 5, 6, 'X'],
    lead: 'That is Worldle with an extra L, the one with the country outlines. It lives on the same board as Wordle without the two getting mixed up.',
    play: ['Name the country from its outline in six guesses.', 'Each miss tells you how far away you are and which way to go.'],
    read: 'We read the guess count and ignore the percentage and the bonus rounds.', also: ['tradle', 'travle', 'maptap', 'satle'] },
  tradle: { time: '3 minutes', share: '#Tradle #1395 3/6\n🟩🟩⬜⬜⬜\n🟩🟩🟩🟩🟨\n🟩🟩🟩🟩🟩\nhttps://oec.world/en/tradle', raws: [1, 2, 3, 4, 5, 6, 'X'],
    lead: 'Tradle shows what a country sells to the world and asks you to name it. Bring a friend who reads the business section and find out if it helps.',
    play: ['Guess the country from a chart of its exports in six tries.', 'Each miss gives you a distance and a direction.'],
    read: 'We read the guess count from the main puzzle. The US edition asks about states, so it is left out.', also: ['worldle', 'travle', 'maptap', 'satle'] },
  bandle: { time: '2 minutes', share: 'Bandle #1234 3/6\n⬛🟥🟩⬜⬜⬜', raws: [1, 2, 3, 4, 5, 6, 'X'],
    lead: 'Bandle plays a song one instrument at a time. Naming it from the drums alone is worth 100 points here, and waiting for more of the band costs you.',
    play: ['Listen, guess, and add another instrument if you miss.', 'Six steps in all.'],
    read: 'We read the step you got it on.', also: ['krillion', 'perceptle', 'wordle'] },
  perceptle: { time: '2 minutes', share: 'Perceptle #165 - A (87)\n🔢 90 🎯 36 📐 98 🥁 77 ✂️ 100\nperceptle.com', raws: [100, 95, 85, 70, 55, 40, 20],
    lead: 'Perceptle tests your eye and your timing in five quick rounds. It needs no general knowledge at all, which makes it a great leveler in a group with one trivia person.',
    play: ['Five rounds, each scored from 0 to 100.', 'Your score is the average, with a letter grade beside it.'],
    read: 'We take the total, not a single round. Several sites use this name, so we only accept results from perceptle.com.', also: ['krillion', 'bandle', 'qbdimes'] }
};
const slug = id => G[id].name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-leaderboard', show = (g, v) => S.full(g, v === 'X' ? { failed: true } : { raw: v });
const KINDS = [['words', 'Word games'], ['maps', 'Map games'], ['trivia', 'Trivia, music, football and the senses']];

const head = (title, desc, at, extra = '') => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${h(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="${h(desc)}">
<link rel="canonical" href="${URL_}${at}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Brain Bagel"><meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(desc)}"><meta property="og:url" content="${URL_}${at}"><meta property="og:image" content="${URL_}share.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../icon-192.png"><link rel="apple-touch-icon" href="../icon-180.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gabarito:wght@400;500;600;800&display=swap">
<link rel="stylesheet" href="../app.css"><link rel="stylesheet" href="../page.css">
${extra}</head>
<body class="page">
`;
const logo = fs.readFileSync(SITE + '/index.html', 'utf8').match(/<a class="logo"[\s\S]*?<\/a>/)[0].replace('href="#games"', 'href="../"');
const top = `<header class="top">${logo}<a class="btn main" href="../">Open Brain Bagel</a></header>\n`;
const foot = `<footer><a href="../daily-games/">All games</a><a href="../#about">About</a><a href="../#privacy">Privacy</a><a href="../#terms">Terms</a></footer>\n`;
const crumbs = (name, at) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Brain Bagel', item: URL_ }, ...(at === 'daily-games/' ? [] : [{ '@type': 'ListItem', position: 2, name: 'Daily games', item: URL_ + 'daily-games/' }]), { '@type': 'ListItem', position: at === 'daily-games/' ? 2 : 3, name, item: URL_ + at }] })}</script>\n`;
const out = (at, html) => { fs.mkdirSync(path.join(SITE, at), { recursive: true }); fs.writeFileSync(path.join(SITE, at, 'index.html'), html); };

for (const [id, p] of Object.entries(PAGES)) {
  const g = G[id], at = slug(id) + '/', n = g.name, got = S.find(p.share); if (got.length !== 1 || got[0].g.id !== id) throw Error(id + ': the sample result is not read');
  const mine = got[0], title = `${n} leaderboard for friends | Brain Bagel`, desc = `Paste your ${n} result and see it on a private leaderboard with your friends. Free, no app to install, and it counts your other daily games too.`;
  out(at, head(title, desc, at, crumbs(n + ' leaderboard', at)) + top + `<main>
<h1>${n} leaderboard for you and your friends</h1>
<p class="lead">${p.lead}</p>
<form class="try" id="try" data-game="${id}" data-sample="${h(p.share)}">
  <label for="t">Paste your ${n} result</label>
  <textarea id="t" rows="4" spellcheck="false" autocomplete="off" placeholder="${h(p.share.split('\n').slice(0, 2).join('\n'))}"></textarea>
  <div class="acts"><button class="btn main">See my points</button><button type="button" class="btn" id="sample">Use an example</button></div>
  <p id="said" role="status"></p>
</form>
<h2>What your ${n} score is worth</h2>
<p>Every game on Brain Bagel becomes 0 to 100 points, so ${n} can sit next to ${p.also.slice(0, 2).map(x => G[x].name).join(' and ')} on one board.</p>
<table><thead><tr><th scope="col">${n} result</th><th scope="col">Points</th></tr></thead><tbody>${p.raws.map(v => `<tr><td>${h(show(g, v))}</td><td>${S.points(g, v === 'X' ? null : v, v === 'X')}</td></tr>`).join('')}</tbody></table>
<h2>What we read from your result</h2>
<p>${p.read}</p>
<figure><pre>${h(p.share)}</pre><figcaption>This one is logged as ${h(show(g, mine.failed ? 'X' : mine.raw))}, worth ${S.points(g, mine.raw, mine.failed)} points.</figcaption></figure>
<h2>Start a ${n} group</h2>
<ol><li>Open <a href="../#groups">Groups</a>, sign in with your email and name your group.</li><li>Pick ${n}, plus up to four other games if you want them to count.</li><li>Send the invite link to your group chat. Only people in the group see its scores.</li></ol>
<p><a class="btn main" href="../#groups">Start a group</a></p>
<h2>How ${n} works</h2>
<p>${p.play.join(' ')} It takes about ${p.time}. Play it on the maker’s own site: <a href="${g.url}" rel="noopener">${h(g.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>.</p>
<h2>Other games people add</h2>
<ul class="links">${p.also.map(x => `<li><a href="../${slug(x)}/">${G[x].name} leaderboard</a><span>${h(G[x].blurb)}</span></li>`).join('')}</ul>
<p class="fine">${n} is made by ${h(g.by)}. Brain Bagel isn’t affiliated with, sponsored by or endorsed by its maker, and scores are self-reported.</p>
</main>
${foot}<script src="../js/games.js"></script>
<script src="../js/try.js"></script>
</body>
</html>
`);
}
const ids = Object.keys(PAGES), list = 'daily-games/', LT = `${ids.length} daily games you can score with friends | Brain Bagel`, LD = `The daily games Brain Bagel can score, sorted by type, with how long each takes and what a good result is worth. Free to play on each maker's own site.`;
out(list, head(LT, LD, list, crumbs('Daily games', list)) + top + `<main>
<h1>Daily games you can score with friends</h1>
<p class="lead">These are the ${ids.length} games Brain Bagel turns into points. Each has one puzzle a day, the same for everyone, and a result you can copy. Play on the maker’s site, paste the result, and see who won the morning.</p>
${KINDS.map(([c, t]) => `<h2>${t}</h2>\n<ul class="links">${ids.filter(i => G[i].cat === c).map(i => `<li><a href="../${slug(i)}/">${G[i].name}</a><span>${h(G[i].blurb)}. About ${PAGES[i].time}.</span></li>`).join('')}</ul>`).join('\n')}
<h2>If you only have ten minutes</h2>
<p>Wordle, MapTap, Worldle and Perceptle fit in about ten minutes together and use four different parts of your brain. That mix also keeps one person from winning every day.</p>
<h2>Missing one you play?</h2>
<p>Tell us at the bottom of the <a href="../">games page</a>. Connections and Tradle were both added because a player asked.</p>
<p><a class="btn main" href="../">See today’s games</a></p>
<p class="fine">Each game belongs to its own maker. Brain Bagel isn’t affiliated with, sponsored by or endorsed by any of them.</p>
</main>
${foot}</body>
</html>
`);
fs.writeFileSync(SITE + '/404.html', head('Page not found | Brain Bagel', 'That page does not exist.', '').replace(/<link rel="canonical"[^>]*>\n/, '<meta name="robots" content="noindex">\n').replaceAll('../', '/') + top.replaceAll('../', '/') + `<main><h1>That page isn’t here</h1><p class="lead">The link may be old or mistyped.</p><p><a class="btn main" href="/">See today’s games</a></p></main>\n` + foot.replaceAll('../', '/') + '</body>\n</html>\n');
const urls = ['', list, ...ids.map(i => slug(i) + '/')];
fs.writeFileSync(SITE + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${URL_}${u}</loc><lastmod>${DAY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(SITE + '/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${URL_}sitemap.xml\n`);
// the list of game pages at the foot of the home page
const home = SITE + '/index.html', links = `<!-- pages --><nav class="boards" aria-label="Leaderboards by game"><h2>Leaderboards by game</h2><p>${ids.map(i => `<a href="${slug(i)}/">${G[i].name}</a>`).join(' ')} <a href="daily-games/">All games</a></p></nav><!-- /pages -->`;
fs.writeFileSync(home, fs.readFileSync(home, 'utf8').replace(/<!-- pages -->[\s\S]*?<!-- \/pages -->/, links));
console.log(ids.length + 2, 'pages,', urls.length, 'in the sitemap');
