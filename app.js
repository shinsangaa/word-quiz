'use strict';
{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const p2=n=>String(n).padStart(2,'0');
const today=(d=new Date())=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
// 예시 퀴즈용 단어. 저장되지 않는다.
const SAMPLE=[
 {id:'x1',word:'과적합',mean:'모델이 학습 데이터에 지나치게 맞춰져 새 데이터에서는 성능이 떨어지는 현상',ex:'학습 정확도만 높고 검증 정확도가 낮으면 과적합을 의심한다.',rel:'일반화, 정규화'},
 {id:'x2',word:'트랜잭션',mean:'데이터베이스에서 전부 처리되거나 전부 취소되어야 하는 하나의 작업 단위',ex:'계좌 이체는 출금과 입금을 한 트랜잭션으로 묶는다.',rel:'커밋, 롤백'},
 {id:'x3',word:'기본키',mean:'테이블에서 각 행을 유일하게 구분하는 열 또는 열의 조합',ex:'학번은 학생 테이블의 기본키로 쓰기 좋다.',rel:'외래키, 유일성'},
 {id:'x4',word:'임베딩',mean:'단어나 문장을 의미가 담긴 숫자 벡터로 바꾼 것',ex:'문장을 임베딩으로 바꾸면 비슷한 문서를 찾을 수 있다.',rel:'벡터, 유사도'},
 {id:'x5',word:'이상치',mean:'다른 값들과 크게 동떨어진 데이터 값',ex:'평균은 이상치 하나에도 크게 흔들린다.',rel:'중앙값, 사분위수'}];

const DEFAULT={when:'open',time:'08:00',count:5,mode:'mix',last:0};
let words=[],cfg={...DEFAULT};
let ready=false,booted=false,tab='quiz',editing=null,dateTouched=false,Q=null,store=null,noteT=0;

/* ---------- 저장소: 먼저 이 기기에 저장하고, 로그인했으면 온라인에도 올린다 ---------- */
const KEY='word-quiz',OUT='word-quiz-outbox',OWNER='word-quiz-owner';
const load=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch{return{}}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const waiting=()=>Object.keys(load(OUT)).length; // 아직 온라인에 올리지 못한 항목 수
function localStore(){
  const show=()=>{const m=load(KEY);apply(Object.entries(m).map(([id,v])=>({...v,id})))};
  // OUT에는 바뀐 항목의 id와 변경 표시를 적어 둔다. 온라인에 올라간 뒤에만 지운다.
  const change=async(ids,f)=>{
    const m=load(KEY),out=load(OUT);f(m);
    for(const id of ids)out[id]=Date.now()+'-'+Math.random();
    save(OUT,out);save(KEY,m);show();sync()};
  // 온라인 저장을 붙이기 전에 적은 단어도 첫 로그인 때 올라가게 한다
  if(localStorage.getItem(OUT)===null&&localStorage.getItem(KEY))save(OUT,Object.fromEntries(Object.keys(load(KEY)).map(id=>[id,'old'])));
  addEventListener('storage',e=>{if(e.key===KEY)show();if(e.key===OUT)account()});
  return{start:show,all:()=>load(KEY),
    set:(id,v)=>change([id],m=>{m[id]=v}),patch:(id,v)=>change([id],m=>{m[id]={...m[id],...v}}),
    del:id=>change([id],m=>{delete m[id]}),merge:rows=>change(Object.keys(rows),m=>Object.assign(m,rows)),
    // 온라인 내용을 받아 온다. 아직 못 올린 항목은 이 기기의 내용을 지킨다.
    receive(rows){const m=load(KEY),out=load(OUT),next={};
      for(const id in rows)if(!(id in out))next[id]=rows[id];
      for(const id in out)if(m[id])next[id]=m[id];
      save(KEY,next);show()},
    clear(){save(KEY,{});save(OUT,{});localStorage.removeItem(OWNER);show()}};
}

/* ---------- 온라인 저장 (Firebase) ---------- */
let cloud=null,user=null,busy=false,trouble='';
const TROUBLE={'permission-denied':'온라인 저장이 거절됐어요. Firestore 보안 규칙을 확인해 주세요.','not-found':'Firestore 데이터베이스가 아직 없어요. Firebase 콘솔에서 만들어 주세요.','resource-exhausted':'오늘 무료 사용량을 다 썼어요. 단어는 이 기기에 있고 나중에 다시 올려요.'};
async function sync(){
  account();
  if(!user||busy)return;
  busy=true;const uid=user.uid;
  try{
    while(waiting()&&user?.uid===uid){
      const out=load(OUT);
      await Promise.all(Object.keys(out).map(async id=>{
        await cloud.write(uid,id,load(KEY)[id]||null);
        const now=load(OUT);if(now[id]===out[id]){delete now[id];save(OUT,now)} // 올리는 사이 또 바뀌었으면 남겨 둔다
      }));
    }
    trouble='';
  }catch(e){trouble=TROUBLE[e.code]||'온라인에 저장하지 못했어요. 단어는 이 기기에 남아 있어요.'}
  busy=false;account();
}
function account(){
  $('acct').hidden=!cloud;$('a-in').hidden=!!user;$('a-out').hidden=!user;
  const n=waiting();
  $('a-text').textContent=!user?'로그인하면 폰을 바꿔도 단어가 남고, PC에서도 같은 단어장을 볼 수 있어요.'
    :`${user.email} 계정. `+(trouble||(n?`${n}개 저장 대기 중이에요.`:'모두 온라인에 저장됐어요.'));
  $('b-note').textContent=user?'단어는 이 기기와 내 계정에 함께 저장돼요.':'단어는 이 기기의 브라우저에 저장돼요. 가끔 백업해 두세요.';
}
function signedIn(u){
  user=u;trouble='';
  if(u){
    const owner=localStorage.getItem(OWNER);
    if(owner&&owner!==u.uid){
      if(waiting()){user=null;cloud.logout();account();return say('이 기기에 다른 계정의 저장 안 된 단어가 있어요. 전에 쓰던 계정으로 로그인해 주세요.',0)}
      store.clear();
    }
    localStorage.setItem(OWNER,u.uid);
    cloud.watch(u.uid,rows=>{if(user?.uid===u.uid)store.receive(rows)},e=>{trouble=TROUBLE[e.code]||'온라인 단어장을 불러오지 못했어요.';account()});
    sync();
  }
  account();
}
async function connect(){
  try{
    const{firebaseConfig:c}=await import('./firebase-config.js');
    if(!c.apiKey||!c.projectId)return; // 설정 전에는 이 기기에만 저장하는 앱으로 동작한다
    const m=await import('./cloud.js');
    cloud=m;m.onUser(signedIn);account();
  }catch(e){console.warn('Firebase 연결 실패',e)} // 오프라인이면 다음에 열 때 다시 연결한다
}
$('a-in').onclick=()=>cloud.login().catch(e=>{
  if(/popup-closed|cancelled-popup/.test(e.code))return;
  say({'auth/popup-blocked':'로그인 창이 막혔어요. 팝업을 허용하고 다시 눌러 주세요.',
    'auth/unauthorized-domain':'이 주소가 Firebase 승인된 도메인에 없어요. Authentication 설정에서 추가해 주세요.',
    'auth/operation-not-allowed':'Firebase에서 Google 로그인을 아직 켜지 않았어요.',
    'auth/configuration-not-found':'Firebase에서 Authentication을 아직 시작하지 않았어요.',
    'auth/network-request-failed':'인터넷 연결을 확인해 주세요.'}[e.code]||`로그인하지 못했어요. (${e.code||e.message})`,0);scrollTo(0,0)});
$('a-out').onclick=async()=>{
  if(waiting()){sync();scrollTo(0,0);return say('아직 온라인에 저장 안 된 내용이 있어요. 저장이 끝난 뒤 로그아웃해 주세요.',0)}
  try{await cloud.logout();store.clear();clearForm();Q=null;home();scrollTo(0,0);say('로그아웃했어요. 단어는 계정에 남아 있어요.')}catch{say('로그아웃하지 못했어요. 다시 시도해 주세요.')}};
addEventListener('online',()=>cloud?sync():connect());

function apply(rows){
  const s=rows.find(r=>r.id==='settings');
  cfg={...DEFAULT,...s};
  words=rows.filter(r=>r.id!=='settings'&&r.word);
  ready=true;
  showCfg();drawList();
  if(!booted){booted=true;if(!Q){if(tab==='quiz'&&due())start();else home()}}
  else if(!Q)home();
}
const fail=()=>say('저장하지 못했어요. 브라우저 저장 공간이나 시크릿 모드인지 확인해 주세요.',0);
function saveCfg(){store&&store.set('settings',{when:cfg.when,time:cfg.time,count:cfg.count,mode:cfg.mode,last:cfg.last}).catch(fail)}

function say(t,ms=5000,act){
  const n=$('note');clearTimeout(noteT);n.textContent=t+' ';
  if(act){const b=document.createElement('button');b.className='txt';b.textContent=act[0];b.onclick=()=>{hideNote();act[1]()};n.append(b)}
  n.hidden=false;if(ms)noteT=setTimeout(hideNote,ms);
}
function hideNote(){$('note').hidden=true}

/* ---------- 언제 풀지 ---------- */
function slot(){const[h,m]=cfg.time.split(':').map(Number),d=new Date();d.setHours(h,m,0,0);return d.getTime()}
function due(){
  if(!pool().length||cfg.when==='off')return false;
  if(cfg.when==='open')return true;
  return Date.now()>=slot()&&cfg.last<slot();
}
let nagged=0;
setInterval(()=>{ // 켜 둔 채로 시간이 되면 알려 준다
  if(ready&&cfg.when==='time'&&!Q&&due()&&nagged!==slot()){nagged=slot();say('퀴즈 풀 시간이에요.',0,['지금 풀기',()=>{go('quiz');start()}])}
},20000);
function showCfg(){
  $('s-when').value=cfg.when;$('s-count').value=String(cfg.count);$('s-mode').value=cfg.mode;
  if(document.activeElement!==$('s-time'))$('s-time').value=cfg.time;
  $('timebox').hidden=cfg.when!=='time';
  $('s-help').textContent={open:'앱을 열면 바로 문제가 나와요.',time:'정한 시간이 지난 뒤 앱을 처음 열면 문제가 나와요. 앱을 닫아 두면 알림은 오지 않아요.',off:'시작 버튼을 누를 때만 문제가 나와요.'}[cfg.when];
}
for(const[i,k]of[['s-when','when'],['s-time','time'],['s-count','count'],['s-mode','mode']])
  $(i).addEventListener('change',e=>{if(!e.target.value)return showCfg();cfg[k]=k==='count'?+e.target.value:e.target.value;showCfg();if(ready)saveCfg()});

/* ---------- 문제 만들기 ---------- */
const pool=()=>words.filter(w=>(w.mean||'').trim());
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// 새 단어와 자주 틀린 단어일수록 무게가 커서 더 잘 뽑힌다
const weight=w=>{const ok=w.ok||0,ng=w.ng||0;return ok+ng?0.5+4*(ng+0.5)/(ok+ng+1):3};
const pick=(a,n)=>a.map(w=>[Math.random()**(1/weight(w)),w]).sort((x,y)=>y[0]-x[0]).slice(0,n).map(x=>x[1]);
function make(w,all,mode){
  const others=(k)=>shuffle([...new Set(all.map(o=>o[k].trim()).filter(t=>t!==w[k].trim()))]).slice(0,3);
  const kinds=[];
  if(mode!=='flip'&&all.length>1){
    if(others('word').length)kinds.push('m2w');
    if(others('mean').length)kinds.push('w2m');
    if((w.ex||'').includes(w.word)&&others('word').length)kinds.push('blank');
  }
  if(mode!=='choice'||!kinds.length)kinds.push('flip');
  const kind=kinds[Math.floor(Math.random()*kinds.length)],k=kind==='w2m'?'mean':'word';
  return{w:{...w},kind,opts:kind==='flip'?[]:shuffle([w[k].trim(),...others(k)]),ans:w[k].trim(),pick:null,right:null,open:false};
}
function start(list,sample){
  const all=sample?SAMPLE:pool();
  if(!all.length)return home();
  Q={items:(list||pick(all,cfg.count)).map(w=>make(w,all,cfg.mode)),i:0,sample:!!sample,end:false};
  if(!sample){cfg.last=Date.now();saveCfg()}
  hideNote();draw();
}
function answer(right,choice){
  const it=Q.items[Q.i];if(it.right!==null)return;
  it.right=right;it.pick=choice??null;it.open=true;
  if(!Q.sample){const w=words.find(x=>x.id===it.w.id);
    if(w){const k=right?'ok':'ng';w[k]=(w[k]||0)+1;store.patch(w.id,{[k]:w[k]}).catch(fail)}}
  draw();$('next')?.focus({preventScroll:true});
}
function next(){Q.i++;if(Q.i>=Q.items.length)Q.end=true;draw()}

/* ---------- 카드 그리기 ---------- */
const facts=(w,skip)=>'<dl>'+[['뜻','mean'],['예시','ex'],['관련 단어','rel'],['출처','src'],['적은 날','date']].filter(([,k])=>w[k]&&k!==skip).map(([t,k])=>{
  const v=esc(w[k]);return`<div><dt>${t}</dt><dd>${k==='src'&&/^https?:\/\/\S+$/.test(w[k])?`<a href="${v}" target="_blank" rel="noopener" style="color:var(--blue)">${v}</a>`:v}</dd></div>`}).join('')+'</dl>';
function home(){
  Q=null;const n=pool().length,e=words.length-n;
  $('stage').innerHTML=!words.length?`<p class="big">첫 단어를<br>적어 볼까요?</p><p>모르는 단어를 적어 두면 여기서 랜덤 문제로 나와요.</p>
   <div class="row end"><button class="go" data-a="add">단어 적기</button><button data-a="sample">예시 단어로 풀어 보기</button></div>`
  :!n?`<p class="big">뜻을 채우면<br>문제가 나와요</p><p>적어 둔 단어 ${e}개에 아직 뜻이 없어요.</p><div class="row end"><button class="go" data-a="empty">뜻 채우러 가기</button></div>`
  :`<p class="big">${n}개 중에서<br>${Math.min(n,cfg.count)}문제 풀기</p><p>새로 적은 단어와 자주 틀린 단어가 더 잘 나와요.</p>
   ${e?`<p class="meta">뜻이 비어 있는 단어 ${e}개는 빼고 나와요. <button class="txt" data-a="empty">채우러 가기</button></p>`:''}
   <div class="row end"><button class="go" data-a="start">시작하기</button></div>`;
}
function draw(){
  if(!Q)return home();
  const S=$('stage'),tag=Q.sample?'<p class="meta">예시 단어예요. 결과는 저장되지 않아요.</p>':'';
  if(Q.end){
    const bad=Q.items.filter(x=>!x.right);
    S.innerHTML=`<p class="big">${Q.items.length}문제 중<br>${Q.items.length-bad.length}문제 맞혔어요</p>${tag}
    ${bad.length?`<p>다시 볼 단어</p><dl>${bad.map(b=>`<div><dt style="color:var(--red)">${esc(b.w.word)}</dt><dd>${esc(b.w.mean)}</dd></div>`).join('')}</dl>`:'<p>모두 맞혔어요.</p>'}
    <div class="row end">${bad.length?'<button class="go" data-a="retry">틀린 것만 다시</button>':''}<button data-a="${Q.sample?'add':'start'}">${Q.sample?'내 단어 적기':'새 문제 풀기'}</button><button class="txt" data-a="home">처음으로</button></div>`;return}
  const it=Q.items[Q.i],w=it.w,done=it.right!==null;
  const ask={m2w:'이 뜻에 맞는 단어는?',w2m:'이 단어의 뜻은?',blank:'빈칸에 들어갈 단어는?',flip:'뜻을 떠올려 보세요'}[it.kind];
  const body={m2w:`<p class="q">${esc(w.mean)}</p>`,blank:`<p class="q">${esc(w.ex.replaceAll(w.word,'____'))}</p>`}[it.kind]||`<p class="big">${esc(w.word)}</p>`;
  S.innerHTML=`<span id="prog">${Q.i+1} / ${Q.items.length}</span>${tag}<p class="meta">${ask}</p>${body}`+
   (it.opts.length?`<div class="opts">${it.opts.map((o,i)=>`<button data-o="${i}" ${done?'disabled':''} class="${done?(o===it.ans?'ok':i===it.pick?'no':''):''}"><b>${i+1}</b><span>${esc(o)}</span>${done&&o===it.ans?'<em>정답</em>':done&&i===it.pick?'<em>내 답</em>':''}</button>`).join('')}</div>`:'')+
   (it.open?((it.kind==='m2w'||it.kind==='blank')&&done?`<p class="big" style="font-size:26px">${esc(w.word)}</p>`:'')+facts(w,it.kind==='m2w'?'mean':''):'')+
   `<div class="row end">${done?`<strong style="color:var(--${it.right?'blue':'red'})">${it.right?'맞았어요':'틀렸어요'}</strong><button class="go" id="next" data-a="next">${Q.i+1<Q.items.length?'다음 문제':'결과 보기'}</button>`
    :it.kind==='flip'?(it.open?'<button class="go" data-a="knew">알고 있었어요</button><button data-a="forgot">몰랐어요</button>':'<button class="go" data-a="flip">카드 뒤집기</button>'):'<button data-a="dunno">모르겠어요</button>'}
    ${done?'':'<button class="txt" data-a="home">그만하기</button>'}</div>`;
}
const act={start:()=>start(),sample:()=>start(null,true),home,next,add:()=>{Q=null;home();go('add');$('f-word').focus()},
  empty:()=>{$('l-sort').value='empty';$('l-q').value='';go('list')},
  retry:()=>{const s=Q.sample;start(Q.items.filter(x=>!x.right).map(x=>x.w),s)},
  flip:()=>{Q.items[Q.i].open=true;draw()},knew:()=>answer(true),forgot:()=>answer(false),dunno:()=>answer(false)};
$('stage').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.o!==undefined){const it=Q.items[Q.i],i=+b.dataset.o;answer(it.opts[i]===it.ans,i)}else act[b.dataset.a]?.()});
addEventListener('keydown',e=>{if(tab!=='quiz'||!Q||Q.end||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
  const b=document.querySelector(`#stage [data-o="${+e.key-1}"]`);if(b&&!b.disabled)b.click()});

/* ---------- 화면 전환 ---------- */
function go(t){tab=t;for(const k of['quiz','add','list']){$(k).hidden=k!==t;const b=$('t-'+k);k===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')}
  if(t==='add'&&!editing&&!dateTouched)$('f-date').value=today();if(t==='list')drawList();scrollTo(0,0)}
for(const k of['quiz','add','list'])$('t-'+k).onclick=()=>go(k);

/* ---------- 단어 적기 ---------- */
const F={word:'f-word',mean:'f-mean',rel:'f-rel',src:'f-src',ex:'f-ex',date:'f-date'};
function clearForm(){editing=null;dateTouched=false;for(const k in F)$(F[k]).value='';$('f-date').value=today();formMode()}
function formMode(){$('f-title').textContent=editing?'단어 고치기':'새 단어 적기';$('f-save').textContent=editing?'고친 내용 저장':'저장하기';$('f-cancel').hidden=!editing}
function edit(id){const w=words.find(x=>x.id===id);if(!w)return;editing=id;for(const k in F)$(F[k]).value=w[k]||'';dateTouched=true;$('f-msg').textContent='';formMode();go('add')}
$('f-date').addEventListener('input',()=>dateTouched=true);
$('f-cancel').onclick=()=>{clearForm();go('list')};
$('form').addEventListener('submit',async e=>{e.preventDefault();
  if(!ready)return $('f-msg').textContent='단어장을 불러온 뒤에 저장할 수 있어요.';
  const v={};for(const k in F)v[k]=$(F[k]).value.trim();
  if(!v.word)return $('f-word').focus();
  if(!dateTouched||!v.date)v.date=today();
  const dup=words.find(w=>w.id!==editing&&w.word.trim().toLowerCase()===v.word.toLowerCase());
  if(dup){say(`"${v.word}"은(는) 이미 단어장에 있어요.`,0,['그 단어 고치기',()=>edit(dup.id)]);return scrollTo(0,0)}
  $('f-save').disabled=true;const was=editing;
  try{
    if(was)await store.patch(was,v);
    else await store.set('w'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),{...v,ok:0,ng:0,at:Date.now()});
    clearForm();
    if(was){go('list');say(`"${v.word}"을(를) 고쳤어요.`)}
    else{$('f-msg').textContent=`"${v.word}" 저장했어요.`;$('f-word').focus()}
  }catch{fail();scrollTo(0,0)}
  $('f-save').disabled=false});

/* ---------- 단어장 ---------- */
function drawList(){
  const q=$('l-q').value.trim().toLowerCase(),s=$('l-sort').value;
  let a=words.filter(w=>!q||[w.word,w.mean,w.rel,w.ex,w.src].join(' ').toLowerCase().includes(q));
  if(s==='empty')a=a.filter(w=>!(w.mean||'').trim());
  a.sort(s==='abc'?(x,y)=>x.word.localeCompare(y.word,'ko'):s==='bad'?(x,y)=>(y.ng||0)-(x.ng||0):(x,y)=>(y.date||'').localeCompare(x.date||'')||(y.at||0)-(x.at||0));
  $('l-title').textContent=words.length?`단어장 ${words.length}개`:'단어장';
  $('items').innerHTML=a.map(w=>`<article><div class="top"><h3>${esc(w.word)}</h3><span>${(w.ok||0)+(w.ng||0)?`맞힘 ${+w.ok||0}, 틀림 ${+w.ng||0}`:'아직 안 풀었어요'}</span></div>
   ${(w.mean||'').trim()?'':'<p class="warn">뜻이 비어 있어요</p>'}${facts(w)}
   <div class="row"><button data-e="${esc(w.id)}">고치기</button><button class="txt" data-d="${esc(w.id)}">지우기</button></div></article>`).join('')
   ||`<article><p>${!ready?'불러오는 중이에요.':words.length?'조건에 맞는 단어가 없어요.':'아직 적은 단어가 없어요. 위의 단어 적기에서 시작해 보세요.'}</p></article>`;
}
$('l-q').oninput=$('l-sort').onchange=drawList;
$('items').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.e)return edit(b.dataset.e);
  const w=words.find(x=>x.id===b.dataset.d);if(!w)return;const{id,...v}=w;
  if(editing===id)clearForm();
  store.del(id).then(()=>{say(`"${w.word}"을(를) 지웠어요.`,10000,['되돌리기',()=>store.set(id,v).catch(fail)]);scrollTo(0,0)}).catch(fail)});

/* ---------- 백업 ---------- */
$('b-save').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(store.all(),null,2)],{type:'application/json'}));
  a.download=`word-quiz-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)};
$('b-load').onclick=()=>$('b-file').click();
$('b-file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  let rows={};
  try{ // 단어 형식에 맞는 항목만 받는다
    for(const[id,v]of Object.entries(JSON.parse(await f.text())))
      if(/^w[a-z0-9]+$/.test(id)&&v&&typeof v.word==='string'&&v.word){
        const w={ok:+v.ok||0,ng:+v.ng||0,at:+v.at||0};for(const k in F)w[k]=typeof v[k]==='string'?v[k]:'';rows[id]=w}
  }catch{rows={}}
  const n=Object.keys(rows).length;scrollTo(0,0);
  if(!n)return say('단어 백업 파일이 아니에요.');
  store.merge(rows).then(()=>say(`단어 ${n}개를 불러왔어요.`)).catch(fail)};

/* ---------- 시작 ---------- */
$('f-date').value=today();
store=localStore();store.start();connect();
navigator.storage?.persist?.().catch(()=>{}); // 브라우저가 데이터를 함부로 지우지 않게 요청
// 홈 화면 앱은 닫지 않고 다시 켜는 일이 많아서, 30분 넘게 지나 돌아오면 새로 연 것으로 본다
let left=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){left=Date.now();return}
  if(left&&Date.now()-left>30*60000){if(!dateTouched)$('f-date').value=today();if(tab==='quiz'&&(!Q||Q.end)&&due())start()}});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
