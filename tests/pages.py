# Opens every plain page in a browser: the paste box, the tags search engines read, links, phone widths. Needs Playwright.
import subprocess,time,json,re,os,glob
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT); os.makedirs('tests/shots',exist_ok=True)
from playwright.sync_api import sync_playwright
s=subprocess.Popen(['python3','-m','http.server','8151','-d',ROOT],stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL); time.sleep(1); R='http://localhost:8151/site/'; bad=0
def ck(n,ok,x=''):
    global bad; bad+=not ok; print('PASS' if ok else 'FAIL',n,'' if ok else x)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':390,'height':844}); er=[]; g.on('pageerror',lambda e:er.append(str(e))); g.route(re.compile('fonts\\.g'),lambda r:r.abort())
    dirs=sorted(os.path.dirname(x)[5:] for x in glob.glob('site/*/index.html')); seen={'t':set(),'d':set()}
    for d in dirs:
        g.goto(R+d+'/'); t=g.title(); de=g.get_attribute('meta[name=description]','content'); seen['t'].add(t); seen['d'].add(de)
        ck(d+': one h1, canonical, lengths',g.locator('h1').count()==1 and g.get_attribute('link[rel=canonical]','href')=='https://brainbagel.app/'+d+'/' and len(t)<=70 and len(de)<=165,(len(t),len(de)))
        json.loads(g.inner_text('script[type="application/ld+json"]') or g.evaluate("document.querySelector('script[type=\"application/ld+json\"]').textContent"))
        if d!='daily-games':
            g.click('#sample'); ck(d+': example scored','is worth' in g.inner_text('#said') and g.locator('#said a').count()==0,g.inner_text('#said')); want=re.search(r'worth (\d+) points',g.inner_text('figcaption')).group(1); ck(d+': same points as the caption',f'worth {want} points' in g.inner_text('#said')); g.fill('#t','hello'); g.click('#try .main'); ck(d+': unreadable text explained',"couldn't find" in g.inner_text('#said'))
        for w in (320,390,1280):
            g.set_viewport_size({'width':w,'height':844}); ck(f'{d}: fits {w}',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        g.set_viewport_size({'width':390,'height':844})
        for u in g.evaluate("[...document.querySelectorAll('a')].map(a=>a.href).filter(u=>u.startsWith(location.origin))"):
            f=u.split('#')[0].replace(R,'site/'); ck('link '+f,os.path.exists(f+('index.html' if f.endswith('/') else '')),f) if not os.path.exists(f+('index.html' if f.endswith('/') else '')) else None
    ck('titles and descriptions all differ',len(seen['t'])==len(dirs)==len(seen['d']))
    m=re.findall('<loc>(.*?)</loc>',open('site/sitemap.xml').read()); ck('sitemap lists every page',set(m)=={'https://brainbagel.app/'}|{'https://brainbagel.app/'+d+'/' for d in dirs})
    g.goto(R); g.wait_for_timeout(600); ck('home links to every page',g.locator('.boards a').count()==len(dirs)); ck('home fits',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    n=(__import__('datetime').date.today()-__import__('datetime').date(2026,12,29)).days+2019; g.goto(R+'wordle-leaderboard/'); g.fill('#t',f'Wordle {n:,} 3/6\n⬛'); g.click('#try .main'); ck('own result can be saved',g.locator('#said a').count()==1,g.inner_text('#said')); g.screenshot(path='tests/shots/page.png',full_page=True); g.click('#said a'); g.wait_for_timeout(900); ck('save opens the app with the score',g.evaluate("document.querySelector('#sheet').open"),g.url); g.screenshot(path='tests/shots/saved.png')
    ck('no script errors',not er,er)
finally: s.terminate()
print('failed',bad)
