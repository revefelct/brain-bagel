import {PGlite} from '@electric-sql/pglite'; import fs from 'fs'; import vm from 'vm';
const db=new PGlite(); const S=fs.readFileSync('../supabase/schema.sql','utf8');
await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth,public to anon,authenticated;
create table auth.users(id uuid primary key, phone text, email text, phone_confirmed_at timestamptz, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$; grant execute on function auth.uid() to anon,authenticated;`);
await db.exec(S); await db.exec(S); console.log('schema runs twice ok');
const U=[1,2,3].map(i=>`00000000-0000-0000-0000-00000000000${i}`);
await db.exec(`insert into auth.users values('${U[0]}','15550000001',null,now(),null),('${U[1]}','15550000002',null,now(),null),('${U[2]}',null,'C@x.com',null,now())`);
const as=async(u,q,p=[])=>{await db.exec(`reset role; select set_config('app.uid','${u||''}',false); set role ${u?'authenticated':'anon'}`);try{return (await db.query(q,p)).rows}catch(e){return 'ERR '+e.message}finally{await db.exec('reset role')}};
const T=(await db.query("select (now() at time zone 'utc')::date::text d")).rows[0].d;
const L=(...a)=>console.log(...a.map(x=>typeof x=='string'?x:JSON.stringify(x)));
const fails=[];let checks=0;const ok=(n,c)=>{checks++;if(!c){fails.push(n);console.log('FAIL:',n)}};const isErr=x=>typeof x==='string'&&x.startsWith('ERR');
for(const [i,n] of ['Ann','Bob','Cy'].entries()) await as(U[i],'select set_name($1)',[n]);
L('log',await as(U[0],"select log_score('krillion',$1,420,false)",[T]),await as(U[1],"select log_score('wordle',$1,1,false)",[T]),await as(U[2],"select log_score('wordle',$1,null,true)",[T]));
{const r=[await as(U[0],"select log_score('krillion',$1,9999,false)",[T]),await as(U[0],"select log_score('krillion','2020-01-01',1,false)"),await as(null,"select log_score('krillion',$1,1,false)",[T]),await as(U[0],`insert into scores values('${U[0]}','maptap','${T}',1,false,100)`)];L('bad',...r);r.forEach((x,i)=>ok('write rejected: case '+i,isErr(x)));}
L('board anon',await as(null,"select * from leaderboard($1)",[T]));
const g=(await as(U[0],"select create_group('Pals') id"))[0].id; const mg=await as(U[0],'select * from my_groups()'); L('groups',mg);
{const r=[await as(U[1],"select * from leaderboard($1,1,null,$2)",[T,g]),await as(U[1],'select * from groups'),await as(U[1],'select * from scores'),await as(U[1],'select * from group_invites')];L('outsider',...r);ok('outsider cannot read group board',isErr(r[0]));ok('groups table is closed',isErr(r[1]));ok('scores table shows only your own rows',Array.isArray(r[2])&&r[2].every(x=>x.user_id===U[1]));ok('invites table is closed',isErr(r[3]));}
L('invite',await as(U[0],"select invite_contact($1,'15550000002')",[g]),await as(U[0],"select invite_contact($1,'c@x.com')",[g]),await as(U[1],"select * from my_invites()"),await as(U[2],"select * from my_invites()"));
L('accept',await as(U[1],"select answer_invite($1,true)",[g]),await as(U[1],"select answer_invite($1,true)",[g]),'join code',await as(U[2],"select join_group($1)",[mg[0].code.toLowerCase()]));
L('group board',await as(U[1],"select * from leaderboard($1,7,null,$2)",[T,g]));
L('detail group',await as(U[1],"select * from board($1,7,null,$2)",[T,g]));L('detail anon',await as(null,"select * from board($1)",[T]),'anon group:',await as(null,"select * from board($1,1,null,$2)",[T,g]));
await as(U[1],"select log_score('maptap',$1,961,false)",[T]);await as(U[0],"select log_score('maptap',$1,964,false)",[T]);L('one game',(await as(null,"select * from board($1,1,'maptap')",[T])).map(r=>r.place+r.name+r.points));L('guess',(await as(null,"select * from board($1,1,'wordle')",[T])).map(r=>r.place+r.name+r.points));
const X='00000000-0000-0000-0000-000000000009'; await db.exec(`insert into auth.users values('${X}','15550000009',null,now(),null)`); await as(X,"select set_name('Stranger')"); await as(X,"select log_score('krillion',$1,700,false)",[T]);
L('STRANGER sees',await as(X,"select name from board($1,7)",[T]),await as(X,"select name from leaderboard($1,7)",[T]),'friends see',(await as(U[0],"select name from board($1,7)",[T])).map(r=>r.name),(await as(U[0],"select name from leaderboard($1,7,'krillion')",[T])).map(r=>r.name));
L('FRIENDS outsider sees',(await as(U[2],"select name from board($1,7)",[T])).map(r=>r.name),'member sees',(await as(U[0],"select name from board($1,7)",[T])).map(r=>r.name),'old fn outsider',(await as(U[2],"select name from leaderboard($1,7)",[T])).map(r=>r.name),'signed out',(await as(null,"select name from board($1,7)",[T])).length,(await as(null,"select name from leaderboard($1,7)",[T])).length,'count',await as(null,"select scores_today($1)",[T]),'circle blocked?',await as(U[2],'select circle()'));
{const names=async(u,q,p)=>(await as(u,q,p)).map?.(r=>r.name)??[];
ok('a stranger sees only themselves',JSON.stringify(await names(X,"select name from board($1,7)",[T]))===JSON.stringify(['Stranger']));
ok('group members never see the stranger',!(await names(U[0],"select name from board($1,7)",[T])).includes('Stranger'));
ok('signed-out visitors see no names',(await as(null,"select name from board($1,7)",[T])).length===0&&(await as(null,"select name from leaderboard($1,7)",[T])).length===0);
ok('internal functions are not callable',isErr(await as(U[2],'select circle()'))&&isErr(await as(null,"select * from my_invites()")));
ok('suggestions are write-only',isErr(await as(U[0],'select * from game_requests')));
ok('one-character suggestion rejected',isErr(await as(null,"select suggest_game('x')")));
ok('a second accept of the same invite is refused',isErr(await as(U[1],"select answer_invite($1,true)",[g])));}
L('calc blocked?',await as(null,"select * from my_invites()"));
L('suggest',await as(null,"select suggest_game('Connections')"),await as(U[0],"select suggest_game('Globle')"),'read blocked:',await as(U[0],'select * from game_requests'),'too short:',await as(null,"select suggest_game('x')"));await as(U[0],'select delete_account()'); L('kept, unlinked',(await db.query('select name,user_id from game_requests')).rows);ok('deleting an account unlinks suggestions',(await db.query('select user_id from game_requests')).rows.every(r=>r.user_id===null)); L('after delete',(await db.query('select (select count(*) from scores)::int s,(select count(*) from groups)::int g')).rows);ok('deleting the owner removes their groups',(await db.query('select count(*)::int c from groups')).rows[0].c===0);
// parity + parsing
const w={};vm.runInNewContext(fs.readFileSync('../site/js/games.js','utf8'),{window:w}); let n=0,bad=0;
for(const G of w.GAMES.filter(g=>!g.playonly)){const row=(await db.query('select * from games where id=$1',[G.id])).rows[0]; if(!row||row.kind!==G.kind||+row.max!==G.max){bad++;L('mismatch',G.id)}
 for(let r=w.Score.lo(G);r<=w.Score.hi(G);r+=G.id=='qbdimes'?0.7:1){const v=Math.round(r*10)/10;const p=(await db.query('select calc_points($1,$2,$3,false) p',[G.kind,G.max,v])).rows[0].p;n++;if(p!==w.Score.points(G,v,false)){bad++;L(G.id,v,p,w.Score.points(G,v))}}}
L(`parity ${n} checked, ${bad} differ`);ok('site and database score every game identically',bad===0&&n>2000);
const F=t=>w.Score.find(t).map(x=>x.g.id+':'+(x.failed?'X':x.raw)).join(' ');
for(const t of ['Krillion #167\n412\n🐟⬛🦑','Krillion #167 412/700 🐟','www.maptap.gg December 9\n100🎯 97🔥\nFinal score: 964','Dimes No. 5\n⚪🔴🟢🟢🪙\n98.9 passer rating, 1 dime. Starter.\nqbdimes.io','Dimes No. 9 Primetime 🌙 💰\n🪙🔴\n70.4 passer rating','Wordle 1,654 4/6\n⬛🟨','Wordle 1,654 X/6*','Satle #1200 3/6','Bandle #900 X/6','#waffle1803 3/5','#travle #1100 +2','#travle #1100 +0 (Perfect)','Farflung Expedition #86\n🟩\n355 km','Minute Cryptic - 29 December, 2026\n🏆 1 hint – 2 under the community par','Wordle 1,654 4/6\n\nwww.maptap.gg December 9 99🔥 Final score: 928\nKrillion #167 300','Worldle #1803 2/6']) L(JSON.stringify(t.slice(0,40)),'→',F(t)||'(none)');
{const n=async v=>await as(U[1],'select set_name($1)',[v]);const E=r=>typeof r=='string'?r.slice(4,50):'ok';
{const a=[await n('WIN evil.com'),await n('\u200b\u200b\u200b'),await n('J. Smith'),await n('Bob')];L('names:',...a.map(E));ok('names with web addresses are rejected',isErr(a[0]));ok('invisible-character names are rejected',isErr(a[1]));ok('normal names are accepted',!isErr(a[2])&&!isErr(a[3]));}
const g=(await as(U[1],"select create_group('Two') id"))[0].id;const c0=(await as(U[1],'select * from my_groups()'))[0].code;await as(U[2],'select join_group($1)',[c0]);
L('non-owner kick:',E(await as(U[2],'select remove_member($1,$2)',[g,U[1]])),'| owner kick:',E(await as(U[1],'select remove_member($1,$2)',[g,U[2]])),'| people',(await as(U[1],'select * from group_people($1)',[g])).length,'| old code:',E(await as(U[2],'select join_group($1)',[c0])),'| outsider list:',E(await as(U[2],'select * from group_people($1)',[g])));
await as(U[1],"select invite_contact($1,'c@x.com')",[g]);await as(U[2],'select answer_invite($1,false)',[g]);await as(U[1],"select invite_contact($1,'c@x.com')",[g]);L('declined stays declined:',(await as(U[2],'select * from my_invites()')).length===0);ok('a declined invite stays declined',(await as(U[2],'select * from my_invites()')).length===0);}

// group games, main group, standings
{const V=[21,22,23].map(i=>`00000000-0000-0000-0000-0000000000${i}`);for(const [i,v] of V.entries()){await db.exec(`insert into auth.users values('${v}',null,'v${i}@x.com',null,now())`);await as(v,'select set_name($1)',['Vee'+i]);}
const D=n=>{const d=new Date(T+'T12:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)};
const g=(await as(V[0],"select create_group('Picks') id"))[0].id,code=(await as(V[0],'select code from my_groups()'))[0].code;await as(V[1],'select join_group($1)',[code]);
const put=(u,g,n,raw,pts)=>db.query('insert into public.scores(user_id,game_id,day,raw,points) values($1,$2,$3,$4,$5)',[u,g,D(n),raw,pts]);
await put(V[0],'krillion',0,700,100);await put(V[0],'krillion',1,350,50);await put(V[0],'wordle',5,1,100);
await put(V[1],'krillion',0,70,10);await put(V[1],'krillion',1,560,80);await put(V[1],'krillion',2,560,80);await put(V[1],'wordle',2,1,100);await put(V[2],'krillion',0,700,100);
const st=(u,r,o={})=>as(u,'select * from standings($1,$2,$3,$4,$5,$6)',[o.from||D(6),o.to||D(0),r,o.game||null,o.group===undefined?g:o.group,!!o.all]),v=r=>Array.isArray(r)?r.map(x=>x.name+':'+ +x.value).join():r;
ok('total',v(await st(V[0],'total'))==='Vee1:270,Vee0:250');ok('average',v(await st(V[0],'avg'))==='Vee0:83.3,Vee1:67.5');ok('days won',v(await st(V[0],'wins'))==='Vee0:2,Vee1:2');ok('streak',v(await st(V[0],'streak'))==='Vee1:3,Vee0:2');ok('best day',v(await st(V[0],'best'))==='Vee1:180,Vee0:100');
ok('one day only',v(await st(V[0],'total',{from:D(1),to:D(1)}))==='Vee1:80,Vee0:50');ok('average needs 3',(await st(V[0],'avg',{from:D(0)})).length===0);
ok('only the owner picks games',isErr(await as(V[1],"select set_group_games($1,array['krillion'])",[g])));ok('outsider cannot pick',isErr(await as(V[2],"select set_group_games($1,array['krillion'])",[g])));
ok('at most five',isErr(await as(V[0],"select set_group_games($1,array['krillion','wordle','satle','bandle','waffle','travle'])",[g])));ok('real games only',isErr(await as(V[0],"select set_group_games($1,array['nope'])",[g])));
await as(V[0],"select set_group_games($1,array['wordle','wordle'])",[g]);ok('picked games stored once',JSON.stringify((await as(V[1],'select games from my_groups()'))[0].games)==='["wordle"]');
ok('board counts only picked games',v(await st(V[1],'total'))==='Vee1:100,Vee0:100');ok('all games still available',v(await st(V[1],'total',{all:true}))==='Vee1:270,Vee0:250');ok('one other game still available',v(await st(V[1],'total',{game:'krillion'}))==='Vee1:170,Vee0:150');
await as(V[0],'select set_group_games($1,$2)',[g,null]);ok('back to every game',v(await st(V[1],'total'))==='Vee1:270,Vee0:250');
ok('standings closed to outsiders',isErr(await st(V[2],'total')));ok('standings: stranger sees only themselves',v(await st(V[2],'total',{group:null}))==='Vee2:100');ok('standings: signed out sees nobody',(await st(null,'total',{group:null})).length===0);
const g2=(await as(V[0],"select create_group('Another') id"))[0].id;await as(V[0],'select set_main_group($1)',[g]);await as(V[0],'select set_main_group($1)',[g2]);const mine=await as(V[0],'select id,main from my_groups()');ok('one main group, listed first',mine.filter(x=>x.main).length===1&&mine[0].id===g2);ok('main is personal',!(await as(V[1],'select main from my_groups()'))[0].main);
ok('cannot pin a group you are not in',isErr(await as(V[2],'select set_main_group($1)',[g])));await as(V[0],'select set_main_group(null)');ok('main can be cleared',!(await as(V[0],'select main from my_groups()')).some(x=>x.main));
ok('Farflung bonus score accepted, capped at 100 points',(await as(V[0],"select log_score('farflung',$1,610,false) p",[T]))[0].p===100);ok('impossible Farflung refused',isErr(await as(V[0],"select log_score('farflung',$1,700,false)",[T])));}

L(`${checks} database checks, ${fails.length} failed`);process.exit(fails.length?1:0);
