// ПАНЕЛЬ ИГРОКА. Здесь нет ни кода, ни ссылок на панель куратора: путь к ней хранится в базе и приходит только куратору.
import {firebaseConfig} from './config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import * as F from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {COL,HEROES,ITEMS,BANNERS,CH,GLOSS,STD,SHARD,ENDINGS,GIFTSET,H,IT,imgH,imgI,SPK,BIO,GARAGE,UI} from './data.js';

const app = initializeApp(firebaseConfig), auth = A.getAuth(app), db = F.getFirestore(app);
const $ = s => document.querySelector(s);
const E = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rnd = a => a[Math.floor(Math.random()*a.length)], wait = ms => new Promise(r => setTimeout(r, ms));
const day = () => new Date().toLocaleDateString('sv'), nf = n => (n||0).toLocaleString('ru');
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
let S = null, SET = {}, uid, ref, tab = 'home', bsel = 'lim', flt = {s:0, k:'all'}, sound = localStorage.snd !== '0', fxOn = 0, started = 0, busy = 0, PEEK = null;
const ACT = {}, GS = new Set(), FL = new Set(), CUT = new Map(), PEND = new Set();

// ---------- картинки: показ, подпись-заглушка и автоматическое удаление белого фона ----------
const srcOf = id => IT(id) ? imgI(id) : imgH(id);
const pic = id => {                                       // нет файла: остаётся заглушка с первой буквой
  const s = srcOf(id), nm = (IT(id) || H(id)).n, u = CUT.get(s);
  return `<span class=pw><span class=ph>${E([...nm.replace(/[«»"]/g, '')][0] || '?')}</span><img src="${u || s}" data-s="${s}" ${u ? 'data-cut=1' : ''} alt="${E(nm)}" onload="imgOk(this)" onerror="this.remove()"></span>`;
};
window.imgOk = img => { const p = img.previousElementSibling; if(p) p.style.display = 'none'; if(UI.cutout && !img.dataset.cut) cutout(img); };
function cutout(img){
  const s = img.dataset.s; if(!s || CUT.has(s) || PEND.has(s)) return; PEND.add(s);
  try{
    const sc = Math.min(1, 720/Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth*sc)), h = Math.max(1, Math.round(img.naturalHeight*sc));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', {willReadFrequently:true}); x.drawImage(img, 0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data, N = w*h;
    const mn = i => Math.min(d[i], d[i+1], d[i+2]), white = p => { const i = p*4; return d[i+3] > 200 && mn(i) >= 238 && Math.max(d[i], d[i+1], d[i+2]) - mn(i) <= 22; };
    if(d[3] < 250 || d[(w-1)*4+3] < 250){ CUT.set(s, s); return; }          // файл уже с прозрачным фоном
    const gone = new Uint8Array(N), q = new Int32Array(N); let qh = 0, qt = 0, edge = 0, edgeW = 0;
    const seed = p => { edge++; if(!gone[p] && white(p)){ gone[p] = 1; q[qt++] = p; edgeW++; } };
    for(let i = 0; i < w; i++){ seed(i); seed((h-1)*w + i); } for(let j = 1; j < h-1; j++){ seed(j*w); seed(j*w + w-1); }
    if(edgeW < edge*.6){ CUT.set(s, s); return; }                            // фон не белый: ничего не трогаем
    while(qh < qt){ const p = q[qh++], px = p % w;                           // заливка от краёв: белое внутри героя остаётся
      for(const n of [px > 0 ? p-1 : -1, px < w-1 ? p+1 : -1, p >= w ? p-w : -1, p < N-w ? p+w : -1]) if(n >= 0 && !gone[n] && white(n)){ gone[n] = 1; q[qt++] = n; } }
    for(let p = 0; p < N; p++){ const i = p*4; if(gone[p]){ d[i+3] = 0; continue; }   // мягкий край: убираем белую кайму
      const px = p % w; if((px > 0 && gone[p-1]) || (px < w-1 && gone[p+1]) || (p >= w && gone[p-w]) || (p < N-w && gone[p+w])){ const m = mn(i); if(m >= 190) d[i+3] = Math.max(0, Math.min(255, Math.round(255*(255-m)/65))); } }
    x.putImageData(im, 0, 0);
    cv.toBlob(b => { if(!b){ CUT.set(s, s); return; } const u = URL.createObjectURL(b); CUT.set(s, u); img.dataset.cut = 1; img.src = u; }, 'image/png');
  }catch{ CUT.set(s, s); }                                                   // например, файл открыт без сервера: просто показываем как есть
}

// ---------- вспомогательное ----------
const beastOf = id => ITEMS.find(x => x.k === 'beast' && x.o === id), gearOf = id => ITEMS.find(x => x.k === 'gear' && x.o === id), relicOf = id => ITEMS.find(x => x.k === 'relic' && x.o === id);
const setOk = (id, O = S.owned, I = S.items) => !!(O[id] && I[beastOf(id)?.id] > 0 && I[gearOf(id)?.id] > 0);
const has = k => { if(!k) return false; const [t, id] = k.split(':'); return t === 'b' ? (S.items[id] || 0) > 0 : t === 'set' ? setOk(id) : false; };
const chCost = i => Math.max(0, CH[i].cost - (i === 0 && (has('b:grosh') || setOk('noel')) ? 1000 : 0) - (S.items.perstn > 0 ? 200 : 0));
const colOf = (s, k) => k === 'hero' ? COL[s] : s >= 5 ? COL[5] : s === 4 ? COL[4] : COL[3];
const bEnd = () => SET.bannerStart ? SET.bannerStart + (SET.ext ? 15 : 10)*864e5 : 0;
function toast(t){ const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 4000); }
function ask(msg, danger){ return new Promise(r => { const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box${danger?' danger':''}"><p>${msg}</p><button class=b data-v=1>Да</button><button class=b2 data-v=0>Отмена</button></div>`;
  m.onclick = e => { const v = e.target.dataset.v; if(v !== undefined){ m.remove(); r(v === '1'); } }; document.body.append(m); }); }
async function save(p){ try{ await F.updateDoc(ref, p); return true; }catch(e){ console.error(e); toast('Не удалось сохранить. Проверьте интернет и попробуйте ещё раз.'); return false; } }

// звук: все включённые тона запоминаются, чтобы их можно было мгновенно оборвать
const SND = new Set();
function beep(f, d){ if(!sound) return; try{ const c = beep.c || (beep.c = new AudioContext()), o = c.createOscillator(), g = c.createGain();
  o.frequency.value = f; g.gain.value = .05; g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d); o.connect(g); g.connect(c.destination);
  SND.add(o); o.onended = () => SND.delete(o); o.start(); o.stop(c.currentTime + d); }catch{} }
function silence(){ for(const o of SND){ try{ o.stop(); }catch{} } SND.clear(); }

// ---------- вход и роли ----------
document.addEventListener('click', e => {
  if(e.target.id === 'sheet'){ e.target.remove(); return; }
  const a = e.target.closest('[data-a]'); if(a && ACT[a.dataset.a]) ACT[a.dataset.a](a.dataset); });
document.addEventListener('keydown', e => {
  if(e.key === 'Enter' && (e.target.id === 'lg' || e.target.id === 'pw')){ ACT.in(); return; }
  if(e.code === 'Space' && tab === 'story' && !/INPUT|TEXTAREA/.test(e.target.tagName)){ const n = document.querySelector('[data-a=next]'); if(n){ e.preventDefault(); n.click(); } } });
const loginScreen = () => $('#app').innerHTML = `<div class=welcome><p class=eyebrow>Добро пожаловать в</p><h1>Люмьер</h1><p class=tag>Хроники Люмьера</p>
  <div class=lbox><input id=lg placeholder="Логин" autocomplete=username><input id=pw type=password placeholder="Пароль" autocomplete=current-password><button class=b data-a=in>Войти</button><p id=err class=red></p></div>
  <p class=hint>Если у вас нет доступа, обратитесь к muakll</p></div>`;
ACT.in = async () => { try{ await A.signInWithEmailAndPassword(auth, $('#lg').value.trim().toLowerCase() + '@lumiere.game', $('#pw').value); }catch{ $('#err').textContent = 'Неверный логин или пароль'; } };
ACT.out = () => { started = 0; A.signOut(auth); };
ACT.snd = () => { sound = !sound; localStorage.snd = sound ? '1' : '0'; if(!sound) silence(); render(); };
A.onAuthStateChanged(auth, async u => {
  if(!u){ S = null; return loginScreen(); }
  uid = u.uid; let r;
  try{ r = (await F.getDoc(F.doc(db, 'roles', uid))).data(); }catch{}
  if(r?.role === 'curator' && r.panel){ const m = await import(r.panel); return m.mount($('#app'), {db, auth, A, F, out: ACT.out}); }
  if(r?.role === 'player') return start();
  $('#app').innerHTML = '<div class=welcome><h1>Люмьер</h1><p>Нет доступа. Обратитесь к muakll.</p><button class=b data-a=out>Выйти</button></div>';
});
const NEW = () => ({crystals:0, ov:0, pity:{lim:{p6:0,p5:0,l6:false,l5:false}, std:{p6:0,p5:0}, shop:{p4:0,p5:0}},
  owned:{}, items:{}, shards:0, story:{done:0, cur:null, flags:{}}, dead:{}, surv:{}, seen:{}, setGift:{}, debts:[], log:[], plog:[], lastPull:null, lastDelay:0});
async function start(){
  if(started) return; started = 1; ref = F.doc(db, 'players', uid);
  if(!(await F.getDoc(ref)).exists()) await F.setDoc(ref, NEW());
  F.onSnapshot(F.doc(db, 'settings', 'main'), d => { SET = d.data() || {}; render(); });
  F.onSnapshot(ref, d => { S = d.data(); render(); });
}

// ---------- логика круток ----------
function pickF(P, b, s, std){
  if(std || !b['f'+s]) return rnd(STD[s]);          // постоянный баннер или нет героя баннера: берём стандартного
  const k = 'l' + s;
  if(P[k] || Math.random() < .5){ P[k] = false; return rnd(b['f'+s]); }
  P[k] = true; return rnd(STD[s]);                   // проиграл 50/50: флаг сохраняется
}
function pullHero(P, b, std){
  P.p6++; P.p5++;
  const p6 = P.p6 < 65 ? .006 : Math.min(1, .006 + (P.p6 - 64)*.066);
  if(Math.random() < p6){ P.p6 = 0; P.p5 = 0; return pickF(P, b, 6, std); }
  if(P.p5 >= 40 || Math.random() < .06){ P.p5 = 0; return pickF(P, b, 5, std); }
  const all = HEROES.filter(h => h.s === 4).map(h => h.id);
  if(std) return rnd(all);
  return Math.random() < .5 ? rnd(b.f4) : rnd(all.filter(x => !b.f4.includes(x)));
}
function pullShop(P){
  P.p4++; P.p5++; let s;
  if(P.p5 >= 50) s = 5; else { let r = Math.random()*100, a = 0; s = 1;
    for(const [i, w] of [[1,25],[2,35],[3,28],[4,10],[5,2]]){ a += w; if(r < a){ s = i; break; } }
    if(P.p4 >= 8 && s < 4) s = 4; }
  if(s >= 5){ P.p5 = 0; P.p4 = 0; } else if(s === 4) P.p4 = 0;
  return rnd(ITEMS.filter(i => i.k !== 'relic' && i.s === s));   // внутри одной редкости все предметы равновероятны
}
async function commit(patch, res, fail){
  patch.lastPull = {res, shown:false}; fxOn = 1;     // результат сохраняется ДО анимации
  try{ await F.updateDoc(ref, patch); }catch{ fxOn = 0; return toast('Не удалось сохранить. Попробуйте ещё раз.'); }
  animate(res);
}
ACT.pull = async d => {
  if(fxOn) return;
  const n = +d.n, lim = d.t === 'lim', b = BANNERS[SET.bannerIdx || 0], price = SET.price || 1000, cost = n*price;
  if(lim && ((b.need && S.story.done < b.need) || (bEnd() && Date.now() > bEnd()))) return toast('Этот баннер сейчас недоступен');
  if(S.crystals < cost) return toast(`Не хватает ${nf(cost - S.crystals)} Кристаллов`);
  const P = structuredClone(S.pity), Q = lim ? P.lim : P.std, O = structuredClone(S.owned), I = structuredClone(S.items), res = []; let sh = 0;
  for(let i = 0; i < n; i++){
    const id = pullHero(Q, b, !lim), h = H(id), isNew = !O[id]; let note;
    if(isNew){ O[id] = {m:0, tr:0}; note = 'NEW'; }
    else if(O[id].m < 3){ O[id].m++; O[id].tr = Math.min(5, (O[id].tr||0) + 1); note = `Воспоминание ${O[id].m}: новая история героя`; }
    else { sh += 10; note = 'Осколки +10'; }
    res.push({id, n:h.n, s:h.s, c:COL[h.s], isNew, note});
  }
  const patch = {crystals:F.increment(-cost), pity:P, owned:O, shards:F.increment(sh),
    plog:[...(S.plog||[]), {t:Date.now(), b:lim ? b.n : 'Вечерний салон', n, best:Math.max(...res.map(r => r.s))}].slice(-100)};
  for(const g of GIFTSET) if(setOk(g, O, I) && !S.setGift?.[g]){ I.delay = (I.delay||0) + 1; patch['setGift.'+g] = true; toast('Комплект собран: +1 Руна отсрочки'); }
  patch.items = I; commit(patch, res);
};
ACT.spull = async d => {
  if(fxOn) return;
  const n = +d.n, cost = n*(SET.shopPrice || 500);
  if(S.crystals < cost) return toast(`Не хватает ${nf(cost - S.crystals)} Кристаллов`);
  const P = structuredClone(S.pity), I = structuredClone(S.items), res = []; let sh = 0;
  for(let i = 0; i < n; i++){
    const it = pullShop(P.shop); let note = 'NEW', isNew = 1;
    if(it.k === 'rune'){ I[it.id] = (I[it.id]||0) + 1; isNew = 0; note = '+1 расходник'; }
    else if(I[it.id] > 0){ sh += SHARD[it.s]; isNew = 0; note = 'Осколки +' + SHARD[it.s]; } else I[it.id] = 1;
    res.push({id:it.id, n:it.n, s:it.s, c:colOf(it.s, 'i'), isNew, note});
  }
  commit({crystals:F.increment(-cost), pity:P, items:I, shards:F.increment(sh),
    plog:[...(S.plog||[]), {t:Date.now(), b:'Серебряная Пыль', n, best:Math.max(...res.map(r => r.s))}].slice(-100)}, res);
};
ACT.buy = async d => {
  const cost = +d.c; if(S.shards < cost) return toast('Не хватает Осколков Памяти');
  if(await save({shards:F.increment(-cost), ['items.'+d.id]:F.increment(1)})) toast('Куплено');
};
ACT.redeem = async () => {
  const code = $('#pc').value.trim().toUpperCase(); if(!code) return;
  try{
    const pr = F.doc(db, 'promos', code), d = (await F.getDoc(pr)).data();
    if(!d || d.used || (d.exp && Date.now() > d.exp)) return toast('Код недействителен или уже использован');
    const b = F.writeBatch(db); b.update(pr, {used:true, by:uid});
    b.update(ref, {crystals:F.increment(d.c), ov:F.increment(d.o), claim:code, log:F.arrayUnion({t:Date.now(), d:day(), c:d.c, o:d.o, note:'Промокод: ' + d.title, k:d.k||0})});
    await b.commit(); toast(`+${nf(d.c)} Кристаллов, +${nf(d.o)} ОВ`);
  }catch{ toast('Не удалось активировать код'); }
};

// ---------- анимация ----------
const cardH = (r, big) => { const it = IT(r.id); return `<div class="rc${big?' big':''}" style="--c:${r.c}">${pic(r.id)}<i>${'★'.repeat(r.s)}</i><b>${E(r.n)}</b><small>${E(r.note||'')}</small>${it?.d ? `<small class=dsc>${E(it.d)}</small>` : ''}</div>`; };
async function animate(res){
  fxOn = 1; const o = $('#fx'); o.className = 'on'; let skip = 0, rel; const sp = new Promise(r => rel = r);
  const w = ms => skip ? 0 : Promise.race([wait(ms), sp]), bp = (f, d) => { if(!skip) beep(f, d); };
  o.innerHTML = '<button class="b skip">Пропустить</button><div class=stage></div>';
  o.querySelector('.skip').onclick = () => { skip = 1; rel(); silence(); showSummary(res); };   // пропуск полный: звук обрывается, сразу итог
  const st = o.querySelector('.stage'), best = Math.max(...res.map(r => r.s)), bc = res.find(r => r.s === best).c, six = res.some(r => r.s >= 6);
  if(!RM){                                            // при prefers-reduced-motion вспышки и тряска отключены
    st.innerHTML = '<div class=lamp></div>'; bp(120, 1.2); await w(1200); if(skip) return;
    st.innerHTML = `<div class=flash style="--c:${bc}"></div>`; if(six) o.classList.add('shake'); bp(six ? 660 : 450, .8); await w(1000); if(skip) return;
    o.classList.remove('shake'); st.innerHTML = `<div class=env style="--c:${bc}"></div>`; bp(200, .3); await w(1000); if(skip) return;
  }
  st.innerHTML = '<div class=grid></div>'; const g = st.firstChild;
  for(const r of res){ g.insertAdjacentHTML('beforeend', cardH(r, r.s >= 6 && res.length > 1 || res.length === 1)); bp(300 + r.s*60, .3);
    await w(RM ? 150 : r.s >= 6 ? 3000 : r.s === 5 ? 1200 : 400); if(skip) return; }
  await w(600); if(skip) return; showSummary(res);
}
function showSummary(res){
  fxOn = 1; const o = $('#fx'); o.className = 'on'; o.classList.remove('shake');
  o.innerHTML = `<h3>Итог</h3><div class=grid>${res.map(r => cardH(r)).join('')}</div><p>Новых: ${res.filter(r => r.isNew).length}. Гарантии: см. на экране баннера.</p><button class=b data-a=close>Закрыть</button>`;
}
ACT.close = async () => { silence(); $('#fx').className = ''; fxOn = 0; try{ await F.updateDoc(ref, {'lastPull.shown':true}); }catch{} };

// ---------- сюжет ----------
async function die(ids, p){
  const dead = [];
  for(const id of ids){
    if(S.dead[id]) continue;
    if((S.items.delay||0) > 0 && Date.now() - (S.lastDelay||0) > 3*864e5 && await ask('Использовать Руну отсрочки, чтобы отменить гибель? (раз в 3 дня)')){ p['items.delay'] = F.increment(-1); p.lastDelay = Date.now(); continue; }
    if((S.items.bint||0) > 0 && await ask('Старый пёс «Бинт» может спасти героя, но сам погибнет. Позволить?')){ p['items.bint'] = F.increment(-1); continue; }
    p['dead.' + id] = true; dead.push(id);
  }
  if(dead.length) toast('Погиб: ' + dead.map(i => H(i).n).join(', ') + '. Карточка перенесена в Мемориал.');
}
ACT.chopen = async d => {
  const i = +d.i; if(S.story.done !== i || S.story.cur) return;
  let cost = chCost(i), rune = 0;
  if(S.items.return > 0 && cost > 0 && await ask(`Использовать Руну возврата? Глава подешевеет на 1 000 ОВ (сейчас ${nf(cost)}).`)){ rune = 1; cost = Math.max(0, cost - 1000); }
  if(S.ov < cost) return toast(`Не хватает ${nf(cost - S.ov)} ОВ`);
  if(await ask(`Открыть главу за ${nf(cost)} ОВ?`)){ const p = {ov:F.increment(-cost), 'story.cur':{ch:i, i:0}}; if(rune) p['items.return'] = F.increment(-1); save(p); }
};
ACT.next = async () => {
  if(busy || !S.story.cur) return; busy = 1;
  try{
    const {ch, i} = S.story.cur, sc = CH[ch].s[i], p = {};
    if(sc.give === 'emile') p['owned.emile'] = {m:0, tr:1};
    if(sc.end){ p['story.cur'] = null; p['story.done'] = ch + 1; } else p['story.cur'] = {ch, i:i + 1};   // награды ОВ здесь нет: правила базы запрещают игроку увеличивать ОВ
    await save(p);
  } finally { busy = 0; }
};
ACT.pick = async d => {
  if(busy) return;
  const {ch, i} = S.story.cur, c = CH[ch].s[i].c[+d.i]; if(c.need && !has(c.need)) return;
  let cost = c.free && has(c.free) ? 0 : (c.ov || 0); const kill = [...(c.kill || [])];
  if(c.short && S.ov < cost){ cost = S.ov; kill.push(...c.short); }
  if(c.kuo && !has(c.kuo[0])) kill.push(c.kuo[1]);
  if(cost > S.ov) return toast('Не хватает Очков Влияния');
  if((c.warn || c.short || c.kuo || kill.length) && !await ask('⚠ Этот выбор может стоить жизни. Продолжить?', 1)) return;
  busy = 1;
  try{
    const p = {ov:F.increment(-cost)};
    for(const k in c.f || {}) p['story.flags.' + k] = c.f[k];
    if(c.eternal){ p['dead.emile'] = 'eternal'; p['items.lantern'] = 1; }   // гибель Эмиля: без защиты и воскрешения
    await die(kill, p); p['story.cur'] = {ch, i:i + 1}; await save(p);
  } finally { busy = 0; }
};
ACT.peek = async () => { const {ch, i} = S.story.cur; if(!(S.items.sight > 0)) return; PEEK = `${ch}:${i}`; if(!await save({'items.sight':F.increment(-1)})){ PEEK = null; } };
function gloss(t){
  const hit = GLOSS.filter(([k, m]) => t.includes(m) && !S.seen?.[k] && !GS.has(k));
  if(!hit.length) return; const u = {}; hit.forEach(([k]) => { GS.add(k); u['seen.' + k] = true; });
  toast(hit[0][2]); F.updateDoc(ref, u).catch(() => {});
}
ACT.rev = async d => {
  const id = d.id, b = beastOf(id), hb = b && S.items[b.id] > 0, helper = (S.owned.selest && !S.dead.selest) || (S.owned.bastien && !S.dead.bastien);
  const cost = hb ? (helper ? 5000 : 10000) : 12000;
  if(!hb && S.story.done < 4) return toast('Нужен зверь героя. Запасной путь «Долгий поиск» откроется после Главы 4.');
  if(S.ov < cost) return toast(`Не хватает ${nf(cost - S.ov)} ОВ`);
  if(await ask(`Воскресить героя (Хроника Тени) за ${nf(cost)} ОВ?`)) save({ov:F.increment(-cost), ['dead.' + id]:F.deleteField(), ['surv.' + id]:true});
};

// ---------- карточки героев: оборот, подробности, воспоминания ----------
function sheet(html){ $('#sheet')?.remove(); const m = document.createElement('div'); m.className = 'modal'; m.id = 'sheet';
  m.innerHTML = `<div class=sheet><button class="b2 x" data-a=sclose aria-label="Закрыть">✕</button>${html}</div>`; document.body.append(m); }
ACT.sclose = () => $('#sheet')?.remove();
ACT.flip = d => { FL.has(d.id) ? FL.delete(d.id) : FL.add(d.id); document.querySelector(`.flip[data-id="${d.id}"]`)?.classList.toggle('on'); };
ACT.more = d => heroSheet(d.id);
ACT.mem = d => {
  const id = d.id, i = +d.i, t = BIO[id]?.m[i];
  sheet(`<h3>${E(H(id).n)}</h3><p class=mute>Воспоминание ${i + 1} из 3</p><p class=nar>${E(t || 'Эта история ещё не написана.')}</p><button class=b2 data-a=more data-id=${id}>← Назад к герою</button>`);
};
function heroSheet(id){
  const h = H(id), o = S.owned[id] || {m:0, tr:0}, b = beastOf(id), g = gearOf(id) || relicOf(id), bio = BIO[id] || {f:[], m:[]}, done = S.story.done;
  const slot = (it, lab, ok) => `<div class="slot${ok ? '' : ' no'}">${pic(it.id)}<small>${lab}<br>${ok ? E(it.n) : 'не получено'}</small></div>`;
  const trio = `<div class=trio><div class=slot>${pic(id)}<small>Герой<br>${E(h.n)}</small></div>${b ? slot(b, 'Зверь', S.items[b.id] > 0) : ''}${g ? slot(g, g.k === 'relic' ? 'Реликвия' : 'Снаряжение', S.items[g.id] > 0) : ''}</div>`;
  const facts = [0, 1, 2, 3].map(i => bio.f[i] ? (done > i ? `<li>${E(bio.f[i])}</li>` : `<li class=lock>??? Откроется после Главы ${i + 1}</li>`) : '').join('');
  const mems = [0, 1, 2].map(i => o.m > i ? `<li><button class=b2 data-a=mem data-id=${id} data-i=${i}>Воспоминание ${i + 1}: читать</button></li>` : `<li class=lock>Воспоминание ${i + 1}: закрыто. Нужен повторный выпад героя (${o.m}/3)</li>`).join('');
  sheet(`<h3>${E(h.n)}</h3><p><span style="color:${COL[h.s]}">${'★'.repeat(h.s)}</span> · ${E(h.f)}</p>${trio}<p>${E(h.t)}</p><p class=mute>Доверие ${o.tr || 0}/5${setOk(id) ? ' · Комплект ✦' : ''}${S.surv?.[id] ? ' · Выживший' : ''}</p>
    <h4>Что о нём известно</h4><ul class=facts>${facts || '<li class=lock>Пока ничего.</li>'}</ul><h4>Воспоминания</h4><ul class=facts>${mems}</ul>`);
}

// ---------- экраны ----------
ACT.tab = d => { tab = d.k; render(); }; ACT.bsel = d => { bsel = d.k; render(); };
ACT.fk = d => { flt.k = d.v; render(); }; ACT.fs = d => { flt.s = +d.v; render(); };
const V = {
  home(){
    const lim = bsel === 'lim', b = BANNERS[SET.bannerIdx || 0], P = lim ? S.pity.lim : S.pity.std, price = SET.price || 1000, end = bEnd();
    const locked = lim && b.need && S.story.done < b.need, over = lim && end && Date.now() > end;
    const nm = a => a.map(id => H(id).n).join(' / ');
    const left = end ? Math.max(0, Math.ceil((end - Date.now())/864e5)) : null;
    const btn = n => `<button class="b${S.crystals < n*price || locked || over ? ' dis' : ''}" data-a=pull data-n=${n} data-t=${lim ? 'lim' : 'std'}>×${n} (${nf(n*price)})</button>`;
    return `<div><button class="b2${lim ? ' on' : ''}" data-a=bsel data-k=lim>Салон знакомств</button><button class="b2${lim ? '' : ' on'}" data-a=bsel data-k=std>Вечерний салон</button></div>
    <div class=poster><h3>${lim ? E(b.n) : 'Вечерний салон'}</h3>
    ${lim ? `<p>${b.f6 ? '6★: ' + nm(b.f6) + '<br>' : '6★: стандартный (Адриенна)<br>'}5★: ${nm(b.f5)}<br>Усиленные 4★: ${nm(b.f4)}</p><p>${locked ? 'Откроется после Главы 4' : over ? 'Баннер ушёл' : left == null ? 'Дата старта ещё не задана' : `Осталось дней: ${left}${SET.ext ? ' (продлён)' : ''}`}</p>${SET.extTask && !SET.ext ? `<p class=red>Задание продления: ${E(SET.extTask)}</p>` : ''}`
      : '<p>Пул: Адриенна, Дамьен, Мирей и все 4★ герои. Без 50/50.</p>'}
    <p>Шансы: 6★ 0,6% · 5★ 6% · 4★ 93,4%${lim ? ' (50% всех 4★ — усиленные)' : ''}<br>Мягкая гарантия 6★ с 65-й крутки, жёсткая на 80-й. Гарантия 5★ в пределах 40.</p>
    <p>Счётчик 6★: ${P.p6}/80 · 5★: ${P.p5}/40${lim ? `<br>Проигран 50/50: 6★ — ${P.l6 ? 'да' : 'нет'}, 5★ — ${P.l5 ? 'да' : 'нет'}` : ''}</p>${btn(1)}${btn(10)}</div>
    <section><input id=pc placeholder="Промокод"><button class=b data-a=redeem>Активировать</button></section>
    ${S.debts?.length ? `<section><b>Активные долги (${S.debts.length}/5):</b> ${S.debts.map(E).join('; ')}</section>` : ''}`;
  },
  story(){
    const st = S.story, cur = st.cur;
    if(!cur){ const en = st.flags?.ending;
      return CH.map((c, i) => `<section><h3>Глава ${i + 1}. ${E(c.t)}</h3><p>${st.done > i ? 'Пройдена ✔' : st.done === i ? `Стоимость: ${nf(chCost(i))} ОВ` : 'Закрыта'}</p>${st.done === i ? `<button class=b data-a=chopen data-i=${i}>Открыть главу</button>` : ''}</section>`).join('')
        + (en ? `<section><h3>Концовка: ${ENDINGS[en][0]}</h3><p>${ENDINGS[en][1]}</p></section>` : ''); }
    const sc = CH[cur.ch].s[cur.i], key = `${cur.ch}:${cur.i}`; let h = `<section><h3>Глава ${cur.ch + 1}. ${E(CH[cur.ch].t)}</h3>`;
    if(sc.q){
      const danger = sc.c.some(c => c.warn || c.short || c.kuo || c.kill), hints = S.items.chasy > 0 || PEEK === key;
      h += `<p><b>${E(sc.q)}</b></p>${danger ? '<p class=red>⚠ Этот выбор может стоить жизни</p>' : ''}` + sc.c.map((c, i) => {
        const ok = !c.need || has(c.need), cost = c.free && has(c.free) ? 0 : (c.ov || 0);
        return `<button class="b ch${ok ? '' : ' dis'}${c.warn || c.short || c.kuo ? ' warn' : ''}" data-a=pick data-i=${i}>${E(c.x)}${cost ? ` (−${nf(cost)} ОВ)` : ''}${ok ? '' : ` · нужен: ${E(c.nt)}`}${hints && c.h ? `<small>${E(c.h)}</small>` : ''}</button>`;
      }).join('') + (!hints && S.items.sight > 0 ? `<button class=b2 data-a=peek>Руна взгляда: показать подсказки (осталось ${S.items.sight})</button>` : '');
    } else {
      const sp = sc.w && SPK[sc.w];
      h += `${sc.img ? `<img class=scene src="images/scenes/${sc.img}" alt="" onerror="this.remove()">` : ''}`
        + (sc.w ? `<div class=say>${sp ? `<figure class=sp>${pic(sp)}<figcaption>${E(sc.w)}</figcaption></figure>` : ''}<div class=bub><b>${E(sc.w)}</b><p>${E(sc.x)}</p></div></div>` : `<p class=nar>${E(sc.x)}</p>`)
        + `${sc.end && cur.ch === 3 && st.flags.ending ? `<p><b>Концовка: ${ENDINGS[st.flags.ending][0]}</b></p>` : ''}<button class=b data-a=next>${sc.end ? 'Закрыть главу' : 'Далее (пробел)'}</button>`;
    }
    return h + '</section>';
  },
  col(){
    const hs = HEROES.filter(h => S.owned[h.id] && !S.dead[h.id]);
    const its = ITEMS.filter(i => S.items[i.id] > 0);
    const all = [...hs, ...its].filter(x => (!flt.s || x.s === flt.s) && (flt.k === 'all' || x.k === flt.k || (flt.k === 'item' && x.k !== 'hero')));
    const fb = (a, v, t, cur) => `<button class="b2${cur === v ? ' on' : ''}" data-a=${a} data-v=${v}>${t}</button>`;
    const card = x => {
      const isH = x.k === 'hero', o = S.owned[x.id];
      const mini = isH ? [beastOf(x.id), gearOf(x.id) || relicOf(x.id)].filter(i => i && S.items[i.id] > 0).map(i => pic(i.id)).join('') : '';
      const back = isH ? `<b class=nm>${E(x.n)}</b><i>${'★'.repeat(x.s)}</i><small>${E(x.f)}</small><p>${E(x.t)}</p><small>Доверие ${o.tr || 0}/5 · Воспоминаний ${o.m || 0}/3${setOk(x.id) ? ' · Комплект ✦' : ''}${S.surv?.[x.id] ? ' · Выживший' : ''}</small><button class="b" data-a=more data-id=${x.id}>Больше</button>`
        : `<b class=nm>${E(x.n)}</b><i>${'★'.repeat(x.s)}</i><small>${x.o ? 'Герой: ' + E(H(x.o).n) : 'Артефакт'}${S.items[x.id] > 1 ? ' ×' + S.items[x.id] : ''}</small><p>${E(x.d || '')}</p>`;
      return `<div class="flip${FL.has(x.id) ? ' on' : ''}" data-a=flip data-id=${x.id} style="--c:${colOf(x.s, x.k)}"><div class=fi>
        <div class="face front">${pic(x.id)}${mini ? `<div class=mini>${mini}</div>` : ''}<div class=cap><i>${'★'.repeat(x.s)}</i><b>${E(x.n)}</b></div></div>
        <div class="face back">${back}</div></div></div>`;
    };
    return `<div>${[['all','Все'],['hero','Герои'],['beast','Звери'],['item','Предметы']].map(([v, t]) => fb('fk', v, t, flt.k)).join('')}<br>${[0,1,2,3,4,5,6].map(v => fb('fs', v, v ? v + '★' : 'Любые', flt.s)).join('')}</div>
    <p class=mute>Нажмите на карточку, чтобы перевернуть её.</p>
    <div class="grid cards">${all.map(card).join('') || '<p>Здесь пока пусто. Загляните на главный экран и сделайте первую крутку.</p>'}</div>`;
  },
  shop(){
    const P = S.pity.shop, price = SET.shopPrice || 500, runes = [['return', 20], ['sight', 30], ['delay', 60]];
    const btn = n => `<button class="b${S.crystals < n*price ? ' dis' : ''}" data-a=spull data-n=${n}>×${n} (${nf(n*price)})</button>`;
    return `<div class=poster><h3>Лавка «Серебряная Пыль»</h3><p>Здесь выпадают случайные предметы. Цель выбрать нельзя.<br>Шансы: 1★ 25% · 2★ 35% · 3★ 28% · 4★ 10% · 5★ 2%<br>Гарантия: 4★ за 8 круток, 5★ на 50-й. Счётчик: ${P.p4}/8 · ${P.p5}/50</p>${btn(1)}${btn(10)}</div>
    <section><h3>Что здесь выпадает</h3>
     <p><b>Звери (3–5★)</b> и <b>снаряжение (3–5★)</b>: у каждого есть свой герой. Зверь и снаряжение одного героя вместе дают «Комплект» (один раз Руна отсрочки). Некоторые звери помогают в сюжете.</p>
     <p><b>Артефакты (2–3★)</b>: Лупа Архивариуса, Часы с гравировкой, Позолоченный перстень. Работают постоянно, пока лежат в коллекции.</p>
     <p><b>Руны (1–3★)</b>: расходуются при использовании. Повторы зверей и снаряжения превращаются в Осколки Памяти.</p>
     <p class=mute>Подробное описание каждого предмета: Коллекция, нажмите на карточку.</p></section>
    <section><h3>Лавка Памяти</h3><p>Осколков: ${nf(S.shards)}. Осколки приходят за повторные выпады героев и предметов. Героев и предметы 3★+ за осколки получить нельзя.</p>
    ${runes.map(([id, c]) => `<div class=row><div><b>${E(IT(id).n)}</b><br><small>${E(IT(id).d)}</small></div><button class="b${S.shards < c ? ' dis' : ''}" data-a=buy data-id=${id} data-c=${c}>${c}</button></div>`).join('')}</section>`;
  },
  mem(){
    const L = Object.entries(S.dead || {}).filter(([id]) => S.owned[id]);
    return L.length ? `<div class="grid cards">${L.map(([id, v]) => `<div class="cd dead" style="--c:${COL.dead}">${pic(id)}<b>${E(H(id).n)}</b><small>${v === 'eternal' ? 'Вечная память' : 'ПОГИБ'}</small>${v === 'eternal' ? '' : `<button class=b data-a=rev data-id=${id}>Воскресить</button>`}</div>`).join('')}</div>` : '<p>Мемориал пуст.</p>';
  },
  gar(){ return `<div class=poster><h3>Ночной Гараж: Сессия</h3><p>${SET.garage ? 'Сезон 2 скоро. Вы закрыли сессию, и афиша уже на двери лавки.' : 'Закрыто. Откроется, когда будет закрыта учебная сессия.'}</p><p><b>Шансы: ${GARAGE.rates.map(([s, p]) => `${s}★ ${p}%`).join(' · ')}</b></p></div>`; }
};
function render(){
  if(!S) return;
  $('#app').innerHTML = `<header><span class=logo>Хроники Люмьера</span><span class=cur>💎 ${nf(S.crystals)} · ✦ ${nf(S.ov)} ОВ</span><span><button class=ic data-a=snd title="Звук">${sound ? '🔊' : '🔇'}</button><button class=ic data-a=out title="Выйти">Выйти</button></span></header>
  <nav>${[['home','Главная'],['story','Сюжет'],['col','Коллекция'],['shop','Лавка'],['mem','Мемориал'],['gar','Ночной Гараж']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-a=tab data-k=${k}>${n}</button>`).join('')}</nav><main>${V[tab]()}</main>`;
  if(tab === 'story' && S.story.cur){ const sc = CH[S.story.cur.ch].s[S.story.cur.i]; gloss(sc.x || sc.q || ''); }
  if(S.lastPull && !S.lastPull.shown && !fxOn) showSummary(S.lastPull.res);   // вкладку закрыли во время анимации: показываем итог
}
