// Packs ../site into site.js so the app works before the site is hosted. Run again after changing the site.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const S = process.argv[2] || '../site', rd = f => fs.readFileSync(path.join(S, f), 'utf8'), b64 = f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(S, f)).toString('base64');
const w = {}; vm.runInNewContext(rd('js/games.js'), { window: w });
const covers = Object.fromEntries(w.GAMES.filter(g => !g.nocover).map(g => [g.id, b64(`covers/${g.id}.jpg`)]));
let h = rd('index.html').replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>\n/g, '').replace('<link rel="stylesheet" href="app.css">', () => `<style>${rd('app.css')}</style>`);
for (const f of ['config', 'games', 'store', 'app']) h = h.replace(`<script src="js/${f}.js"></script>`, () => `<script>${f === 'config' ? 'window.DAILY_APP = true;\n' : ''}${f === 'app' ? `const COVERS = ${JSON.stringify(covers)};\n` + rd('js/app.js').replaceAll('src="covers/${g.id}.jpg"', 'src="${COVERS[g.id]}"').replaceAll('src="covers/${n.id}.jpg"', 'src="${COVERS[n.id] || \'\'}"') : rd(`js/${f}.js`)}</script>`);
h = h.replace("'vendor/supabase.js'", "'https://brainbagel.app/vendor/supabase.js'");
fs.writeFileSync('site.js', `export const GAMES = ${JSON.stringify(Object.fromEntries(w.GAMES.map(g => [g.id, { name: g.name, url: g.url }])))};\nexport const SITE_HTML = ${JSON.stringify(h)};\n`);
console.log('site.js', Math.round(h.length / 1024) + ' KB', /src="(js|covers)\//.test(h) ? 'LEFTOVER FILE LINKS' : 'self-contained');
