/* ═══════════════ darou — логика прототипа ═══════════════
   Разметка экранов лежит в index.html в финальном виде; здесь только поведение.
   Демо-функции панели состояний — в shell.js. */

const $ = id => document.getElementById(id);
const icon = (name, cls = 'i') => `<svg class="${cls}"><use href="#i-${name}"/></svg>`;
const nowTime = () => { const t = new Date(); return `${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`; };
const mmss = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/* ═══ аватарки: готовый набор — маскот darou в 19 вариантах (+ своё фото — первой ячейкой); фото не загружаем ═══
   Файлы — assets/avatars/<id>.webp (240 px, круг с прозрачными краями), исходники — лого/аватарки. */
const AVATAR_IDS = ['smile', 'cap', 'heart-glasses', 'heart', 'headphones', 'party', 'flower', 'surprised', 'crown',
  'sleeping', 'books', 'wink', 'flower-hat', 'butterfly', 'stars', 'skateboard', 'angry', 'reading', 'happy'];
const countLabel = n => n > 99 ? '99+' : String(n);   /* счётчик новых: от 100 — «99+» */
const avaSrc = id => id.startsWith('data:') ? id : `assets/avatars/${id}.webp`;   /* своё фото хранится как data: URL */
const randomAvatar = (except = []) => {
  const free = AVATAR_IDS.filter(id => !except.includes(id));
  return free[Math.floor(Math.random() * free.length)] || AVATAR_IDS[0];
};
/* кладёт аватарку в готовый кружок .ava */
function setAva(el, id){ el.innerHTML = `<img src="${avaSrc(id)}" alt="" draggable="false">`; el.dataset.ava = id; }
const avaHTML = (id, size = '') => `<span class="ava ${size}" aria-hidden="true"><img src="${avaSrc(id)}" alt="" draggable="false"></span>`;

/* ═══ навигация: стек экранов ═══
   Верхний въезжает справа, нижний (предыдущий в стеке или базовый список чатов) уезжает на 30 % влево. */
const stack = [];
const UNDER_SHIFT = .3;

/* корневой экран — то, что лежит в самом низу: обычно список чатов; у входа, «Кто заходит?», «Имени» — они сами.
   Под корневым ничего нет — нижний экран при переходе показываем, только если экран открыт поверх другого */
let rootScreen = 's-chats';
function underId(){
  const top = stack[stack.length - 1];
  if(!top) return null;
  const u = stack.length >= 2 ? stack[stack.length - 2] : (top === rootScreen ? null : rootScreen);
  return u === top ? null : u;   /* экран не может лежать под самим собой */
}
/* без анимации */
function instant(el, fn){ el.style.transition = 'none'; fn(); void el.offsetWidth; el.style.transition = ''; }
/* сделать экран корневым: появляется сразу, всё остальное тихо закрывается, под ним ничего не торчит */
function setRoot(id){
  stack.slice().forEach(s => { afterHide(s); instant($(s), () => $(s).classList.remove('show')); });
  stack.length = 0;
  document.querySelectorAll('.screen.under').forEach(s => instant(s, () => s.classList.remove('under')));
  rootScreen = id;
  beforeShow(id);
  if(id !== 's-chats'){ instant($(id), () => $(id).classList.add('show')); stack.push(id); }
  syncUnder();
  afterShow(id);
}
function syncUnder(){
  const u = underId();
  document.querySelectorAll('.screen.under').forEach(s => { if(s.id !== u) s.classList.remove('under'); });
  if(u) $(u).classList.add('under');
}
/* подготовка экрана перед показом — одна для перехода (go) и для корневого (setRoot) */
function beforeShow(id){
  if(id === 's-forgot' && !$('resetMail').value.trim()) $('resetMail').value = $('mail').value.trim();   /* почта со входа */
  if(id === 's-confirm' || id === 's-done') paintRequest();
  if(id === 's-waiting') startWait();
}
function afterShow(id){
  if(id === 's-chat'){ unseen = 0; scrollThreadToEnd(false); paintToEnd(); }   /* чат открывается на последних сообщениях */
}
function go(id){
  beforeShow(id);
  $(id).classList.add('show'); stack.push(id); syncUnder();
  afterShow(id);
}
/* после ухода с экрана: несохранённое не остаётся до следующего раза */
function afterHide(id){
  if(id === 's-code') clearCells();                                                      /* введённые цифры */
  if(id === 's-profile'){ $('nameInput').value = (PROFILES[current] || {}).name || ''; $('nameErr').hidden = true; }
  if(id === 's-friend' && CHATS[openChatIdx]){ $('friendName').value = CHATS[openChatIdx].name; $('friendErr').hidden = true; }
  if(id === 's-sent') $('resetMail').value = '';                                         /* как кнопка «Ко входу» — и для свайпа */
}
function back(id){
  afterHide(id);
  $(id).classList.remove('show');
  const i = stack.lastIndexOf(id); if(i > -1) stack.splice(i, 1);
  syncUnder();
}
function popAll(){
  stack.slice().reverse().forEach(id => { afterHide(id); $(id).classList.remove('show'); });
  stack.length = 0; rootScreen = 's-chats'; syncUnder();
}
/* тихая перестройка стека — без анимации, под закрытым экраном */
function silentDrop(id){
  if(!stack.includes(id)) return;
  const all = document.querySelectorAll('.screen');
  all.forEach(el => el.style.transition = 'none');
  stack.splice(stack.indexOf(id), 1); $(id).classList.remove('show'); syncUnder();
  void document.body.offsetWidth;
  all.forEach(el => el.style.transition = '');
}

/* ═══ свайп назад от левого края: 1:1, проекция скорости, пружина; можно подхватить на лету ═══ */
const phone = document.querySelector('.phone');
const phoneZoom = () => parseFloat(phone.style.zoom) || 1;
/* после жеста (свайп назад, перетаскивание) клик под пальцем не нужен — глушим его 400 мс */
let noClickUntil = 0;
const swallowClick = () => { noClickUntil = performance.now() + 400; };
phone.addEventListener('click', e => { if(performance.now() < noClickUntil){ e.stopPropagation(); e.preventDefault(); } }, true);
(function swipeBack(){
  const EDGE = 28, SLOP = 10;
  let drag = null, anim = null;

  function paint(d, x){
    d.el.style.transform = `translateX(${x}px)`;
    if(d.under) d.under.style.transform = `translateX(${-UNDER_SHIFT * d.w * (1 - Math.max(0, x) / d.w)}px)`;
  }
  /* пружина: damping ratio + response, как у Apple */
  function spring(d, from, to, v0, done, {damping = 1, response = .34} = {}){
    const k = Math.pow(2 * Math.PI / response, 2), c = 4 * Math.PI * damping / response;
    let x = from, v = v0, last = performance.now(), id;
    const step = now => {
      const dt = Math.min(.032, (now - last) / 1000); last = now;
      const a = -k * (x - to) - c * v; v += a * dt; x += v * dt;
      paint(d, x);
      if(Math.abs(x - to) < .5 && Math.abs(v) < 8){ anim = null; done(); return; }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return { cancel(){ cancelAnimationFrame(id); anim = null; }, get x(){ return x; }, el: d.el };
  }
  const project = (v, d = .99) => (v / 1000) * d / (1 - d);           /* куда долетит жест */
  const rubber = (o, dim, c = .55) => (o * dim * c) / (dim + c * Math.abs(o));

  phone.addEventListener('pointerdown', e => {
    const top = stack[stack.length - 1]; if(!top) return;
    const el = $(top);
    if(!el.querySelector('.back')) return;                              /* только там, где есть «Назад» */
    let start = 0;
    if(anim && anim.el === el){ start = anim.x; anim.cancel(); }
    else if((e.clientX - phone.getBoundingClientRect().left) / phoneZoom() > EDGE) return;
    const uid = underId();
    drag = { el, id: top, x0: e.clientX, start, w: phone.offsetWidth, on: start > 0, pid: e.pointerId,
             under: uid ? $(uid) : null, hist: [{x: e.clientX, t: e.timeStamp}] };
    drag.freeze = () => { el.style.transition = 'none'; if(drag.under) drag.under.style.transition = 'none'; };
    if(drag.on){ drag.freeze(); phone.setPointerCapture(e.pointerId); }
  });
  phone.addEventListener('pointermove', e => {
    if(!drag) return;
    let dx = (e.clientX - drag.x0) / phoneZoom();
    if(!drag.on){
      if(dx < SLOP) return;
      drag.on = true; drag.x0 += SLOP * phoneZoom(); dx -= SLOP;
      drag.freeze(); phone.setPointerCapture(drag.pid);
    }
    let x = drag.start + dx;
    if(x < 0) x = rubber(x, drag.w);
    paint(drag, x); drag.x = x;
    drag.hist.push({x: e.clientX, t: e.timeStamp});
    if(drag.hist.length > 6) drag.hist.shift();
  });
  function release(){
    if(!drag) return;
    const d = drag; drag = null;
    if(!d.on) return;
    const h = d.hist, a = h[0], b = h[h.length - 1];
    const v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) * 1000 / phoneZoom() : 0;   /* px/s */
    const x = d.x || 0;
    const commit = x + project(v) > d.w / 2;
    swallowClick();
    anim = spring(d, x, commit ? d.w : 0, v, () => {
      const els = [d.el, d.under].filter(Boolean);
      els.forEach(s => { s.style.transition = 'none'; s.style.transform = ''; });
      if(commit) back(d.id);
      requestAnimationFrame(() => requestAnimationFrame(() => els.forEach(s => { s.style.transition = ''; })));
    }, commit && Math.abs(v) > 300 ? {damping: 1, response: .3} : {});
  }
  phone.addEventListener('pointerup', release);
  phone.addEventListener('pointercancel', release);
})();

/* ═══ тост: текст + крестик, живёт 5 с; повторный вызов перезапускает время ═══ */
const TOAST_MS = 5000;
let toastTimer = null;
function toast(msg){
  $('toastMsg').textContent = msg;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_MS);
}
function hideToast(){ clearTimeout(toastTimer); $('toast').classList.remove('show'); }

/* ═══ модалка-подтверждение: закрывается «Отменой», тапом по затемнению и Esc; фокус — на «Отмене» ═══ */
let dlgOk = null;
function confirmDialog({title, text, ok, danger, onOk}){
  $('dlgTitle').textContent = title;
  $('dlgText').textContent = text;
  const b = $('dlgOk'); b.textContent = ok; b.classList.toggle('danger', !!danger);
  dlgOk = onOk;
  const d = $('dlg'); d.hidden = false; void d.offsetWidth; d.classList.add('show');
  $('dlgCancel').focus({focusVisible: false});
}
function closeDialog(){
  const d = $('dlg'); d.classList.remove('show');
  setTimeout(() => { if(!d.classList.contains('show')) d.hidden = true; }, 260);
}
$('dlgOk').onclick = () => { closeDialog(); if(dlgOk) dlgOk(); };
addEventListener('keydown', e => { if(e.key === 'Escape' && !$('dlg').hidden) closeDialog(); });

/* элементы с role=button (карточка карусели, область «Кто заходит?») срабатывают и с клавиатуры */
addEventListener('keydown', e => {
  const el = e.target.closest && e.target.closest('[role=button]');
  if(el && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); el.click(); }
});

/* ═══ проверка полей ═══
   Кнопки никогда не выключены. Проверка — по нажатию (все поля экрана, первая ошибка строкой под полем)
   и при уходе из поля (только это поле и только если в нём уже вводили). Ошибка гаснет при вводе. */
const MAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MSG = {
  mailEmpty: 'Введите почту.', mailBad: 'Проверьте почту — в ней должна быть @ и точка.',
  passEmpty: 'Введите пароль.', passShort: 'Пароль короче 8 знаков.', passMismatch: 'Пароли не совпадают.',
  loginEmpty: 'Введите почту и пароль.', nameEmpty: 'Введите имя.', codeShort: 'Введите все 6 цифр.',
};
/* показывает msg в строке ошибки; true — если ошибки нет */
function showErr(errId, msg){ const e = $(errId); e.textContent = msg || ''; e.hidden = !msg; return !msg; }
const mailMsg = v => !v ? MSG.mailEmpty : (MAIL_RE.test(v) ? '' : MSG.mailBad);
const nameMsg = v => v ? '' : MSG.nameEmpty;
/* поле: ошибка гаснет при вводе; при уходе — onBlur(значение, вводили ли) */
function field(id, errId, onBlur){
  const input = $(id);
  input.addEventListener('input', () => { input.dataset.dirty = '1'; $(errId).hidden = true; });
  if(onBlur) input.addEventListener('blur', () => {
    const v = input.value.trim(), dirty = !!input.dataset.dirty;
    const m = onBlur(v, dirty); if(m) showErr(errId, m);
  });
}
const blurMail = (v, dirty) => (!v && !dirty) ? '' : mailMsg(v);   /* пустое нетронутое поле не ругаем */
const blurName = (v, dirty) => (!v && dirty) ? MSG.nameEmpty : '';

/* пароль: закрытый глаз = скрыт, открытый = виден */
function togglePass(e, id){
  e.preventDefault();
  const f = $(id), shown = f.type === 'text';
  f.type = shown ? 'password' : 'text';
  e.currentTarget.setAttribute('aria-label', shown ? 'Показать пароль' : 'Скрыть пароль');
  e.currentTarget.innerHTML = icon(shown ? 'eye-closed' : 'eye');
}

/* ═══ профили: одна почта → несколько профилей, у каждого свои чаты ═══ */
const DEMO_PROFILES = [{name: 'Соня', avatar: 'flower'}, {name: 'Гриша', avatar: 'skateboard'}];
let PROFILES = DEMO_PROFILES.map(p => ({...p}));
let current = 0;

let accCar = null;
function renderProfiles(){
  const items = [...PROFILES.map(p => ({...p, label: p.name})), {add: true, label: 'Ещё один профиль'}];
  accCar = makeCarousel($('accCar'), {
    items,
    render: p => p.add ? `<span class="ava car add">${icon('plus')}</span>` : avaHTML(p.avatar, 'car'),
    onChange: i => {   /* под аватаркой — только имя */
      const p = items[i];
      morph($('accName'), p.add ? 'Ещё один профиль' : esc(p.name));
    },
    onActivate: i => accGo(i),
  });
}
const accGo = i => i >= PROFILES.length ? go('s-newprofile') : enterProfile(i);
function enterProfile(i){
  current = i;
  $('nameInput').value = PROFILES[i].name;
  paintMe();
  popAll();
  startOnNew = true; renderList();   /* вошли — карусель сразу на первом непрочитанном */
}
/* своя аватарка — в шапке «Чатов» и в «Профиле» */
function paintMe(){
  const me = PROFILES[current] || {avatar: 'flower'};
  setAva($('myAva'), me.avatar); setAva($('profileAva'), me.avatar);
  document.querySelectorAll('#viewSwitch button').forEach(b => b.setAttribute('aria-checked', b.dataset.v === chatView() ? 'true' : 'false'));
}

/* вход: один профиль — сразу внутрь, несколько — «Кто заходит?», ноль — имя первого профиля */
function finishLogin(){
  const mail = $('mail').value.trim(), pass = $('pass').value;
  const msg = (!mail && !pass) ? MSG.loginEmpty
            : mailMsg(mail) || (!pass ? MSG.passEmpty : '');   /* длину пароля при входе не проверяем — это решает сервер */
  if(!showErr('loginErr', msg)) return;
  popAll();
  if(PROFILES.length === 0) setRoot('s-name');
  else if(PROFILES.length === 1) enterProfile(0);
  else { renderProfiles(); setRoot('s-accounts'); }
}
field('mail', 'loginErr', blurMail);
field('pass', 'loginErr');

/* регистрация: почта + пароль + повтор; дальше — имя первого профиля */
function signupMsg(){
  const m = $('suMail').value.trim(), p1 = $('suPass').value, p2 = $('suPass2').value;
  return mailMsg(m) || (!p1 ? MSG.passEmpty : p1.length < 8 ? MSG.passShort : p1 !== p2 ? MSG.passMismatch : '');
}
function finishSignup(){
  if(!showErr('suErr', signupMsg())) return;
  PROFILES = [];
  setRoot('s-name');
}
field('suMail', 'suErr', blurMail);
field('suPass', 'suErr', v => v && v.length < 8 ? MSG.passShort : '');
field('suPass2', 'suErr', v => v && v !== $('suPass').value ? MSG.passMismatch : '');

/* имя первого профиля */
function finishOb(){
  const v = $('obName').value.trim();
  if(!showErr('obErr', nameMsg(v))) return;
  openAvatarPicker('new', v);
}
field('obName', 'obErr', blurName);

/* ещё один профиль */
function addProfile(){
  const v = $('npName').value.trim();
  if(!showErr('npErr', nameMsg(v))) return;
  openAvatarPicker('new', v);   /* поле очищается, только когда профиль создан */
}

/* ═══ выбор аватарки ═══
   'new'  — шаг после имени: случайная уже выбрана, «Готово» создаёт профиль;
   'edit' — смена своей из «Профиля»: «Сохранить», назад — без изменений. */
let picker = {mode: 'new', name: '', sel: null};
function openAvatarPicker(mode, name = ''){
  const taken = PROFILES.map(p => p.avatar);
  const mine = mode === 'edit' ? PROFILES[current].avatar : null;
  picker = {mode, name, sel: mine || randomAvatar(taken), photo: mine && mine.startsWith('data:') ? mine : null};
  $('avaDone').textContent = mode === 'edit' ? 'Сохранить' : 'Готово';
  paintPicker();
  go('s-avatar');
}
function pickAvatar(id){ picker.sel = id; paintPicker(); }
/* первая ячейка — своё фото: пусто — камера (загрузить), есть фото — выбрать его; тап по выбранному — заменить */
function tapPhoto(){
  if(!picker.photo || picker.sel === picker.photo) return pickPhoto();
  picker.sel = picker.photo; paintPicker();
}
function paintPicker(){
  const photoCell = picker.photo
    ? `<button class="ava-opt" role="radio" aria-label="Своё фото" data-id="photo" onclick="tapPhoto()">${avaHTML(picker.photo, 'pick')}<span class="ava-badge">${icon('camera')}</span></button>`
    : `<button class="ava-opt add-photo" aria-label="Загрузить фото" onclick="pickPhoto()"><span class="ava pick">${icon('camera')}</span></button>`;
  $('avaGrid').innerHTML = photoCell + AVATAR_IDS.map((id, n) =>
    `<button class="ava-opt" role="radio" aria-label="Аватарка ${n + 1}" data-id="${id}" onclick="pickAvatar('${id}')">${avaHTML(id, 'pick')}</button>`).join('');
  document.querySelectorAll('#avaGrid .ava-opt[role=radio]').forEach(b => {
    const on = b.dataset.id === 'photo' ? picker.sel === picker.photo : b.dataset.id === picker.sel;
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
}

/* ═══ своё фото: выбор с устройства → кадрирование в круге → квадрат 480 px ═══
   Фото двигается пальцем, масштаб — ползунком или колёсиком; пустых краёв в круге не бывает. */
const CROP_V = 280, CROP_OUT = 480, CROP_MAX = 4;
let crop = null;
function pickPhoto(){ $('photoInput').value = ''; $('photoInput').click(); }
function onPhotoFile(input){
  const f = input.files && input.files[0]; if(!f) return;
  const r = new FileReader(); r.onload = () => openCrop(r.result); r.readAsDataURL(f);
}
function openCrop(src){
  const img = $('cropImg');
  img.onload = () => {
    const w = img.naturalWidth, h = img.naturalHeight, s0 = Math.max(CROP_V / w, CROP_V / h);
    crop = {w, h, s0, zoom: 1, x: (CROP_V - w * s0) / 2, y: (CROP_V - h * s0) / 2};
    $('cropZoom').value = 1;
    paintCrop();
    if(stack[stack.length - 1] !== 's-crop') go('s-crop');
  };
  img.src = src;
}
function paintCrop(){
  const c = crop, s = c.s0 * c.zoom;
  c.x = Math.min(0, Math.max(CROP_V - c.w * s, c.x));
  c.y = Math.min(0, Math.max(CROP_V - c.h * s, c.y));
  const img = $('cropImg');
  img.style.width = c.w * s + 'px'; img.style.height = c.h * s + 'px';
  img.style.transform = `translate(${c.x}px, ${c.y}px)`;
}
/* масштаб вокруг центра круга */
function zoomCrop(z){
  const c = crop, s1 = c.s0 * c.zoom;
  c.zoom = Math.min(CROP_MAX, Math.max(1, z));
  const k = c.s0 * c.zoom / s1, m = CROP_V / 2;
  c.x = m - (m - c.x) * k; c.y = m - (m - c.y) * k;
  $('cropZoom').value = c.zoom;
  paintCrop();
}
(function cropGestures(){
  const box = $('cropBox'); let p = null;
  box.addEventListener('pointerdown', e => { if(!crop) return; p = {x: e.clientX, y: e.clientY}; box.setPointerCapture(e.pointerId); e.stopPropagation(); });
  box.addEventListener('pointermove', e => {
    if(!p) return;
    const z = phoneZoom();
    crop.x += (e.clientX - p.x) / z; crop.y += (e.clientY - p.y) / z; p = {x: e.clientX, y: e.clientY};
    paintCrop();
  });
  box.addEventListener('pointerup', () => p = null);
  box.addEventListener('pointercancel', () => p = null);
  box.addEventListener('wheel', e => { if(!crop) return; e.preventDefault(); zoomCrop(crop.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, {passive: false});
  $('cropZoom').addEventListener('input', e => zoomCrop(+e.target.value));
})();
function applyCrop(){
  const c = crop, s = c.s0 * c.zoom, k = CROP_OUT / CROP_V;
  const cv = document.createElement('canvas'); cv.width = cv.height = CROP_OUT;
  cv.getContext('2d').drawImage($('cropImg'), c.x * k, c.y * k, c.w * s * k, c.h * s * k);
  picker.photo = picker.sel = cv.toDataURL('image/jpeg', .85);
  paintPicker();
  back('s-crop');
}
function saveAvatar(){
  if(picker.mode === 'edit'){
    PROFILES[current].avatar = picker.sel;
    paintMe(); renderProfiles();
    back('s-avatar');
    return;
  }
  PROFILES.push({name: picker.name, avatar: picker.sel});
  $('npName').value = '';
  renderProfiles();
  enterProfile(PROFILES.length - 1);
  setEmpty(true);
}
field('npName', 'npErr', blurName);

/* профиль: своё имя и аватарка */
function saveName(){
  const v = $('nameInput').value.trim();
  if(!showErr('nameErr', nameMsg(v))) return;
  if(PROFILES[current]) PROFILES[current].name = v;
  renderProfiles();
  back('s-profile');
}
field('nameInput', 'nameErr', blurName);
/* выход из всей почты (семейного аккаунта) — одна модалка для «Профиля» и «Кто заходит?» */
function askLogout(){
  confirmDialog({
    title: 'Выйти из аккаунта?',
    text: 'Чтобы снова войти, понадобятся почта и пароль взрослого.',
    ok: 'Выйти', danger: true, onOk: logout,
  });
}
function logout(){
  popAll();
  ['mail', 'pass', 'resetMail', 'suMail', 'suPass', 'suPass2', 'nameInput', 'obName', 'npName']
    .forEach(k => { $(k).value = ''; delete $(k).dataset.dirty; });
  clearErrs();
  PROFILES = DEMO_PROFILES.map(p => ({...p})); current = 0; renderProfiles();
  paintMe();
  setEmpty(true);
  setRoot('s-login');
}

/* ═══ восстановление пароля ═══
   «Новый пароль»: почта со входа, «Отправить ссылку» с загрузкой — двойной тап не шлёт два письма.
   «Письмо отправлено»: повтор строкой с отсчётом 60 с, потом ссылкой; всего 4 отправки (первая + 3 повтора).
   Тот же лимит обязан держать сервер. */
const RESEND_WAIT = 60, SEND_MAX = 4;
const LIMIT_MSG = 'Слишком много попыток. Попробуйте через час.';
let rsSends = 0, rsLeft = 0, rsTimer = null;
const canSend = () => rsSends >= SEND_MAX ? 'limit' : rsLeft > 0 ? 'wait' : '';

function doSend(){
  rsSends++; rsLeft = RESEND_WAIT; clearInterval(rsTimer);
  rsTimer = setInterval(() => { if(--rsLeft <= 0){ rsLeft = 0; clearInterval(rsTimer); } paintResend(); }, 1000);
  paintResend();
}
function paintResend(){
  $('resend').innerHTML =
    rsSends >= SEND_MAX ? `<p class="t-secondary">${LIMIT_MSG}</p>`
    : rsLeft > 0        ? `<p class="t-secondary">Отправить ещё раз через&nbsp;${mmss(rsLeft)}</p>`
    :                     `<button class="textbtn" onclick="resendMail()">Отправить ещё раз</button>`;
}
function paintSent(mail){
  $('sentText').innerHTML = 'Проверьте почту'
    + (mail ? ` <span style="white-space:nowrap">${esc(mail)}</span>` : '')
    + '. Если письма нет, проверьте папку «Спам».';
}
function sendReset(){
  const btn = $('resetBtn');
  if(btn.classList.contains('busy')) return;
  const v = $('resetMail').value.trim();
  if(!showErr('resetErr', mailMsg(v))) return;
  const c = canSend();
  if(c === 'limit') return showErr('resetErr', LIMIT_MSG);
  if(c === 'wait')  return showErr('resetErr', 'Ссылка отправлена. Новую можно запросить через ' + mmss(rsLeft) + '.');
  btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true');
  setTimeout(() => {
    btn.classList.remove('busy'); btn.removeAttribute('aria-busy');
    doSend(); paintSent(v);
    if(!stack.includes('s-sent')) go('s-sent');
    setTimeout(() => silentDrop('s-forgot'), 500);   /* под «Письмо отправлено» теперь вход */
  }, 900);
}
field('resetMail', 'resetErr', blurMail);
function resendMail(){ if(canSend()) return paintResend(); doSend(); toast('Письмо отправлено ещё раз'); }
function openMail(){ toast('Здесь откроется почтовое приложение'); }
function backToLogin(){
  back('s-sent'); back('s-forgot');
  $('resetMail').value = '';
  if(stack[stack.length - 1] !== 's-login') setRoot('s-login');
}

/* ═══ список чатов ═══ */
/* at — время последнего сообщения (больше = новее); pinned + pin — закреп и его место; gone — чат удалили с другой стороны */
const CHATS = [
  {avatar: 'heart-glasses', name: 'Катя',       last: 'Спасибо! Теперь понятно',        time: '15:19', at: 17, unread: 2},
  {avatar: 'flower',        name: 'Соня',       last: 'Ты завтра гуляешь?',              time: '14:02', at: 16, unread: 3},
  {avatar: 'flower-hat',    name: 'Александра', last: 'Я взяла твою ручку, прости',      time: 'вчера', at: 15, unread: 0},
  {avatar: 'headphones',    name: 'Маша',       last: 'Исходящий звонок, 12 минут',      time: 'вчера', at: 14, unread: 0, out: true},
  {avatar: 'butterfly',     name: 'Алиса',      last: '😻😻😻',                           time: 'пн',    at: 13, unread: 100},
  {avatar: 'heart',         name: 'Бабушка',    last: 'Позвони, как придёшь из школы',   time: 'пн',    at: 12, unread: 1, pinned: true, pin: 2},
  {avatar: 'skateboard',    name: 'Папа',       last: 'Заберу тебя в пять',              time: 'пн',    at: 11, unread: 2, pinned: true, pin: 1},
  {avatar: 'reading',       name: 'Мама',       last: 'Не забудь сменку!',               time: 'вс',    at: 10, unread: 0, pinned: true, pin: 0},
  {avatar: 'books',         name: 'Вика',       last: 'Исходящий звонок, 3 минуты',      time: 'вс',    at: 9,  unread: 0, out: true},
  {avatar: 'sleeping',      name: 'Дедушка',    last: 'Фото',                            time: 'сб',    at: 8,  unread: 1},
  {avatar: 'wink',          name: 'Лиза',       last: 'Завтра контрольная 😱',           time: 'сб',    at: 7,  unread: 4},
  {avatar: 'cap',           name: 'Тимур',      last: 'Го в футбол после уроков?',       time: 'пт',    at: 6,  unread: 3},
  {avatar: 'crown',         name: 'Кира',       last: 'Спасибо за подарок!!!',           time: 'пт',    at: 5,  unread: 1},
  {avatar: 'happy',         name: 'Ева',        last: 'Пропущенный звонок',              time: 'чт',    at: 4,  unread: 2},
  {avatar: 'party',         name: 'Тётя Оля',   last: 'Приезжайте в субботу',            time: 'ср',    at: 3,  unread: 1},
  {avatar: 'surprised',     name: 'Ника',       last: 'Ок',                              time: '12.09', at: 2,  unread: 2},
  {avatar: 'angry',         name: 'Марк',       last: 'Я нашёл твою шапку',              time: '10.09', at: 1,  unread: 0, gone: true},
];
const PIN_MAX = 3;
const flatList = () => CHATS.length <= PIN_MAX;   /* чатов не больше 3 — групп нет */
const GONE_LINE = 'Чат удалили';   /* превью в списке, если чат удалили с другой стороны */

/* список: главные → по времени; карусель: главные → непрочитанные → остальные (по времени) */
function sortChats(view = chatView()){
  const pinned = CHATS.filter(c => c.pinned).sort((a, b) => a.pin - b.pin);
  const byTime = (a, b) => b.at - a.at;
  const fresh = view === 'list' ? [] : CHATS.filter(c => !c.pinned && c.unread).sort(byTime);
  const rest = CHATS.filter(c => !c.pinned && !fresh.includes(c)).sort(byTime);
  pinned.forEach((c, i) => c.pin = i);
  CHATS.splice(0, CHATS.length, ...pinned, ...fresh, ...rest);
}
/* ═══ чаты: вид «Карусель» — карусель аватарок + карточка выбранного ═══
   Порядок тот же: главные, потом по времени. В карточке — имя, входящее/исходящее, время, последнее сообщение. */
const chatCardHTML = c => `
  <div class="fc-meta"><span class="t-caption">${c.gone ? 'Чат удалили' : (c.out ? 'Исходящее' : 'Входящее') + ' · ' + c.time}</span>
    <span class="badge ${c.unread ? '' : 'hidden'}">${c.unread ? countLabel(c.unread) : ''}</span></div>
  <h2 class="t-title fc-name">${esc(c.name)}</h2>
  <p class="t-lead fc-text">${esc(c.gone ? GONE_LINE : c.last)}</p>`;
let chatCar = null, chatSel = 0;
/* при открытии списка (запуск, вход в профиль) встаём на первый непрочитанный; вернулись из чата — остаёмся где были */
let startOnNew = true;
/* вид списка чатов — настройка профиля: карусель или список */
const chatView = () => (PROFILES[current] || {}).view || 'carousel';
function renderList(){
  const list = chatView() === 'list';
  $('newStrip').hidden = true;
  $('chatStage').hidden = list || !CHATS.length; $('chatScroll').hidden = !list || !CHATS.length;
  list ? renderRows() : renderCarousel();
}
function setChatView(v){
  if(PROFILES[current]) PROFILES[current].view = v;
  document.querySelectorAll('#viewSwitch button').forEach(b => b.setAttribute('aria-checked', b.dataset.v === v ? 'true' : 'false'));
  startOnNew = v === 'carousel'; renderList();
}
function renderCarousel(){
  const keep = CHATS[chatSel];
  sortChats('carousel');
  chatCar = makeCarousel($('chatCar'), {
    items: CHATS.map(c => ({...c, label: c.name})),
    render: c => avaHTML(c.avatar, 'car') + (c.unread ? '<span class="new-dot"></span>' : ''),   /* в карусели — просто точка, число — в карточке */
    onChange: i => { chatSel = i; morph($('chatCardBody'), chatCardHTML(CHATS[i])); },
    onActivate: i => openChat(i),
  });
  const firstNew = CHATS.findIndex(c => c.unread);
  const k = startOnNew && firstNew >= 0 ? firstNew : CHATS.indexOf(keep);
  startOnNew = false;
  if(k > 0) requestAnimationFrame(() => chatCar.goTo(k, false));
  renderNewStrip();
}
/* лента «Новые»: маленькие аватарки с бейджем-счётчиком только у чатов с новым; тап — карусель едет к чату */
function renderNewStrip(){
  const fresh = CHATS.map((c, i) => ({c, i})).filter(x => x.c.unread);
  const strip = $('newStrip');
  strip.hidden = !fresh.length;
  strip.innerHTML = '<p class="t-caption new-label">Новые</p><div class="new-scroll" id="newScroll">' + fresh.map(({c, i}) =>
    `<button class="new-ava" onclick="chatCar.goTo(${i})" aria-label="${esc(c.name)}, новых: ${c.unread}">${avaHTML(c.avatar, 'xs')}<span class="badge sm">${countLabel(c.unread)}</span></button>`).join('') + '</div>';
  const sc = $('newScroll');
  sc.addEventListener('scroll', () => paintNewEdges(sc), {passive: true});
  sc.addEventListener('wheel', e => { if(Math.abs(e.deltaY) > Math.abs(e.deltaX)){ e.preventDefault(); sc.scrollLeft += e.deltaY; } }, {passive: false});
  requestAnimationFrame(() => paintNewEdges(sc));
}
/* края ленты: справа растворяется, пока за краем есть ещё; слева — когда прокрутили */
function paintNewEdges(sc){
  sc.classList.toggle('at-start', sc.scrollLeft <= 1);
  sc.classList.toggle('has-more', sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 1);
}
function setEmpty(isEmpty){
  $('emptyState').hidden = !isEmpty;
  if(isEmpty){ $('chatStage').hidden = $('chatScroll').hidden = $('newStrip').hidden = true; } else renderList();
}

const rowHTML = (c, i) => `
    <button class="tile chat-row" data-i="${i}" onclick="openChat(${i})">
      ${avaHTML(c.avatar)}
      <span class="col">
        <span class="name t-name">${esc(c.name)}</span>
        <span class="last t-secondary">${esc(c.gone ? GONE_LINE : c.last)}</span>
      </span>
      <span class="meta">
        <span class="t-caption">${c.time}</span>
        <span class="badge ${c.unread ? '' : 'hidden'}">${c.unread ? countLabel(c.unread) : ''}</span>
      </span>
    </button>`;
const labelHTML = (sec, text) => `<p class="list-label t-caption" data-sec="${sec}">${text}</p>`;
function renderRows(){
  sortChats('list');
  const nPinned = CHATS.filter(c => c.pinned).length;
  /* чатов не больше 3 — делить не на что: без подписей, порядок ручной */
  $('chatList').innerHTML = nPinned && !flatList()
    ? labelHTML('pinned', 'Главные')
      + CHATS.slice(0, nPinned).map(rowHTML).join('')
      + labelHTML('all', 'Все чаты')
      + CHATS.slice(nPinned).map((c, k) => rowHTML(c, k + nPinned)).join('')
    : CHATS.map(rowHTML).join('');
  requestAnimationFrame(paintEdges);
}
/* края прокрутки: растворение сверху — когда прокручено, снизу — пока есть ещё */
function paintEdges(){
  const el = $('chatScroll');
  el.classList.toggle('at-mid-top', el.scrollTop > 0);
  el.classList.toggle('has-more', el.scrollTop + el.clientHeight < el.scrollHeight - 1);
}
$('chatScroll').addEventListener('scroll', paintEdges, {passive: true});

/* ═══ закрепы и порядок: долгое нажатие поднимает плашку, дальше — перетаскивание ═══
   Вверх, в «Главные» — закрепить (до 3; если места нет, последняя главная съезжает вниз) и поставить на место; вниз, в «Все чаты» — открепить,
   там плашка встаёт по времени последнего сообщения. Тап открывает чат, движение до подъёма — прокрутка.
   Пока плашка поднята, остальные расступаются (FLIP), у края список прокручивается сам. */
(function dragChats(){
  const HOLD = 350, SLOP = 8, EDGE = 64, MAX_SPEED = 9;
  const list = $('chatList'), scroller = $('chatScroll');
  let hold = null, drag = null;

  const others = () => [...list.children].filter(el => el !== drag.row);
  const top = el => el.offsetTop;
  /* сдвиг остальных без рывка: запомнили положение → переставили → доехали */
  function flip(mutate){
    const z = phoneZoom(), els = others();
    const before = new Map(els.map(el => [el, el.getBoundingClientRect().top]));
    mutate();
    others().forEach(el => {
      if(!before.has(el)) return;
      const dy = (before.get(el) - el.getBoundingClientRect().top) / z;
      if(!dy) return;
      el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => { el.style.transition = ''; el.style.transform = ''; });
    });
  }
  function lift(row, e){
    const c = CHATS[+row.dataset.i];
    const ph = document.createElement('div'); ph.className = 'chat-ph'; ph.style.height = row.offsetHeight + 'px';
    const rowTop = top(row);
    drag = { row, c, ph, pid: e.pointerId, lastY: e.clientY, raf: null, key: null, bumped: null,
             grab: (e.clientY - list.getBoundingClientRect().top) / phoneZoom() - rowTop };
    list.classList.add('sorting');
    row.before(ph);
    row.classList.add('lifted'); row.style.top = rowTop + 'px';
    /* главных нет — показываем, куда тянуть (в коротком списке групп нет вовсе) */
    if(!flatList() && !list.querySelector('[data-sec="pinned"]')) flip(() => {
      list.insertAdjacentHTML('afterbegin', labelHTML('pinned', 'Главные')
        + '<div class="pin-zone t-secondary">Перетащите сюда, чтобы сделать главным</div>' + labelHTML('all', 'Все чаты'));
    });
    phone.setPointerCapture(e.pointerId);
    autoScroll();
  }
  const isRow = el => el.classList.contains('chat-row');
  const pinnedOf = (label, skip) => others().filter(el => isRow(el) && el !== skip && top(el) < top(label));
  /* место в «Все чатах» — по времени последнего сообщения */
  function putInRest(el, c, label){
    const rest = others().filter(r => isRow(r) && r !== el && top(r) > top(label));
    const after = rest.find(r => CHATS[+r.dataset.i].at < c.at);
    if(after) after.before(el); else list.append(el);
  }
  /* куда встанет плашка: верх — среди главных по месту пальца, низ — по времени.
     Главных уже 3 — новая занимает место, последняя главная съезжает во «Все чаты»; ушли из главных — возвращается */
  function move(){
    const d = drag, z = phoneZoom();
    const y = (d.lastY - list.getBoundingClientRect().top) / z - d.grab;
    d.row.style.top = y + 'px';
    const mid = y + d.row.offsetHeight / 2;
    if(flatList()){   /* короткий список: просто порядок */
      const a = others().filter(isRow).find(el => top(el) + el.offsetHeight / 2 > mid) || null;
      if(a === d.key) return;
      d.key = a;
      return flip(() => { if(a) a.before(d.ph); else list.append(d.ph); });
    }
    const allLabel = list.querySelector('[data-sec="all"]');
    const inPinned = mid < top(allLabel) + allLabel.offsetHeight / 2;
    const anchor = inPinned ? (pinnedOf(allLabel, d.bumped).find(el => top(el) + el.offsetHeight / 2 > mid) || allLabel) : null;
    const key = inPinned ? anchor : 'rest';
    if(key === d.key) return;
    d.key = key;
    flip(() => {
      if(d.bumped){ allLabel.before(d.bumped); d.bumped = null; }             /* вернуть вытесненную */
      if(inPinned) anchor.before(d.ph); else putInRest(d.ph, d.c, allLabel);
      const pinned = pinnedOf(allLabel);
      if(top(d.ph) < top(allLabel) && pinned.length >= PIN_MAX && !d.c.pinned){
        d.bumped = pinned[pinned.length - 1];
        putInRest(d.bumped, CHATS[+d.bumped.dataset.i], allLabel);
      }
      const zone = list.querySelector('.pin-zone');
      if(zone) zone.hidden = top(d.ph) < top(allLabel);   /* плашка уже в главных — подсказка не нужна */
    });
  }
  /* у края списка — прокрутка, быстрее ближе к краю */
  function autoScroll(){
    if(!drag) return;
    const b = scroller.getBoundingClientRect(), z = phoneZoom(), y = drag.lastY;
    const t = (y - b.top) / z, bt = (b.bottom - y) / z;
    const v = t < EDGE ? -MAX_SPEED * (1 - t / EDGE) : bt < EDGE ? MAX_SPEED * (1 - bt / EDGE) : 0;
    if(v){ scroller.scrollTop += v; move(); }
    drag.raf = requestAnimationFrame(autoScroll);
  }
  function drop(){
    const d = drag; drag = null;
    cancelAnimationFrame(d.raf);
    swallowClick();   /* клик после перетаскивания не открывает чат */
    if(flatList()){   /* короткий список: ручной порядок = все главные; появится 4-й чат — встанет во «Все чаты» */
      d.row.classList.add('settling'); d.row.style.top = top(d.ph) + 'px';
      const order = [...list.children].filter(el => el === d.ph || (isRow(el) && el !== d.row));
      return setTimeout(() => {
        order.forEach((el, k) => { const c = el === d.ph ? d.c : CHATS[+el.dataset.i]; c.pinned = true; c.pin = k; });
        list.classList.remove('sorting'); renderList();
      }, 220);
    }
    const allLabel = list.querySelector('[data-sec="all"]');
    const pinnedNow = top(d.ph) < top(allLabel);
    const order = [...list.children].filter(el => (el.classList.contains('chat-row') && el !== d.row && top(el) < top(allLabel)) || el === d.ph);
    d.row.classList.add('settling'); d.row.style.top = top(d.ph) + 'px';   /* доезжает до своего места */
    setTimeout(() => {
      CHATS.forEach(c => {
        if(c === d.c || !c.pinned) return;
        c.pin = order.findIndex(el => el.dataset.i && CHATS[+el.dataset.i] === c);
        if(c.pin < 0) c.pinned = false;   /* вытесненная — теперь во «Все чатах» */
      });
      d.c.pinned = pinnedNow;
      if(pinnedNow) d.c.pin = order.indexOf(d.ph);
      list.classList.remove('sorting');
      renderList();
    }, 220);
  }

  list.addEventListener('pointerdown', e => {
    const row = e.target.closest('.chat-row'); if(!row || drag) return;
    hold = { x0: e.clientX, y0: e.clientY, t: setTimeout(() => { hold = null; lift(row, e); }, HOLD) };
  });
  phone.addEventListener('pointermove', e => {
    if(hold && Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) > SLOP){ clearTimeout(hold.t); hold = null; }   /* это прокрутка */
    if(drag && e.pointerId === drag.pid){ drag.lastY = e.clientY; move(); e.preventDefault(); }
  });
  const end = () => { if(hold){ clearTimeout(hold.t); hold = null; } if(drag) drop(); };
  phone.addEventListener('pointerup', end);
  phone.addEventListener('pointercancel', end);
  list.addEventListener('contextmenu', e => e.preventDefault());   /* долгое нажатие мышью — без меню */
  scroller.addEventListener('touchmove', e => { if(drag) e.preventDefault(); }, {passive: false});   /* пока плашка поднята, палец не прокручивает список */
})();


/* ═══ чат ═══ */
let openChatIdx = 0;
/* имя и аватарка собеседника — в шапке чата, профиле, звонке, «Не отвечает» */
function paintChat(c){
  $('chatName').textContent = c.name;
  $('friendName').value = c.name;
  $('callName').textContent = c.name;
  $('nocallTitle').textContent = c.name + ' не отвечает';
  ['chatAva', 'friendAva', 'callAva', 'nocallAva'].forEach(k => setAva($(k), c.avatar));
  $('s-chat').classList.toggle('gone', !!c.gone);   /* удалили с другой стороны: вместо поля ввода — плашка, звонков нет */
}
function openChat(i){
  const c = CHATS[i];
  paintChat(c);
  c.unread = 0; renderList();
  openChatIdx = CHATS.indexOf(c);
  go('s-chat');
}
/* поле растёт до 120; кнопка отправки есть только при тексте — её либо нет, либо она активна */
function growField(el){
  el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  const has = !!el.value.trim();
  $('composer').classList.toggle('has-text', has);
  const b = $('sendBtn'); b.tabIndex = has ? 0 : -1; b.setAttribute('aria-hidden', has ? 'false' : 'true');
}
function sendMsg(){
  const f = $('msgField'), txt = f.value.trim(); if(!txt) return;
  const time = nowTime(), th = $('thread');
  addBubble('me', txt, time); th.scrollTop = th.scrollHeight;
  f.value = ''; growField(f);
  /* чат с новым сообщением — наверх своей группы (главные стоят, где их поставили) */
  const c = CHATS[openChatIdx];
  c.last = txt; c.time = time; c.at = Math.max(...CHATS.map(x => x.at)) + 1;
  renderList(); openChatIdx = CHATS.indexOf(c);
}
/* кнопка «вниз»: переписку отмотали вверх — появляется над полем ввода, по тапу плавно к последнему сообщению */
const TO_END_AFTER = 240;   /* px от низа — примерно два-три сообщения */
function scrollThreadToEnd(smooth){ const th = $('thread'); th.scrollTo({top: th.scrollHeight, behavior: smooth ? 'smooth' : 'auto'}); }
/* счётчик: сколько пришло, пока переписка отмотана; у низа обнуляется */
let unseen = 0;
function paintToEnd(){
  const th = $('thread'), away = th.scrollHeight - th.scrollTop - th.clientHeight > TO_END_AFTER;
  if(th.scrollHeight - th.scrollTop - th.clientHeight < 8) unseen = 0;
  const b = $('toEnd'); b.classList.toggle('show', away || unseen > 0); b.tabIndex = away ? 0 : -1;
  const n = $('toEndCount'); n.textContent = unseen ? countLabel(unseen) : ''; n.classList.toggle('hidden', !unseen);
  b.setAttribute('aria-label', unseen ? 'К новым сообщениям: ' + unseen : 'К последним сообщениям');
}
/* входящее: внизу — показываем и доезжаем, отмотано — только счётчик на кнопке */
function receiveMsg(txt){
  const th = $('thread'), atEnd = th.scrollHeight - th.scrollTop - th.clientHeight < 40;
  const time = nowTime();
  addBubble('them', txt, time);
  if(atEnd) scrollThreadToEnd(true); else unseen++;
  paintToEnd();
  syncChatPreview(txt, time, false, true);   /* превью, время и место в «Чатах» */
}
/* превью открытого чата в «Чатах»: последнее сообщение, кто писал, время; новое — поднимает чат */
function syncChatPreview(txt, time, out, bump){
  const c = CHATS[openChatIdx]; if(!c) return;
  c.last = txt; c.out = out; if(time) c.time = time;
  if(bump) c.at = Math.max(...CHATS.map(x => x.at)) + 1;
  renderList(); openChatIdx = CHATS.indexOf(c);
}
$('thread').addEventListener('scroll', paintToEnd, {passive: true});

/* пузырь: свой — с галочками доставки */
function addBubble(side, txt, time){
  const div = document.createElement('div');
  div.className = 'b ' + side;
  div.innerHTML = esc(txt) + `<span class="m"><span class="t">${time}</span>${side === 'me' ? icon('tick', 'tick') : ''}</span>`;
  $('thread').appendChild(div); groupBubbles();
}
/* ═══ меню сообщения: долгое нажатие (0.4 с) или правый клик; у не ушедшего — и обычный тап ═══
   Переписка приглушается, сообщение приподнимается, рядом меню: «Отправить ещё раз» (если не ушло), «Скопировать», «Удалить».
   «Удалить у себя» — чаты пока хранятся только на устройстве; удаление у обоих к тому же могло бы прятать от взрослых переписку с чужим человеком */
const MSG_HOLD = 400, MSG_SLOP = 8;
let msgHold = null, msgOpen = null;
function openMsgMenu(b){
  closeMsgMenu(true);
  const ph = phone.getBoundingClientRect(), r = b.getBoundingClientRect(), z = phoneZoom();
  const top = (r.top - ph.top) / z, left = (r.left - ph.left) / z, w = r.width / z, h = r.height / z;
  const me = b.classList.contains('me'), failed = b.classList.contains('failed');
  const layer = document.createElement('div');
  layer.className = 'msg-layer';
  layer.innerHTML = '<div class="msg-scrim"></div>';
  const ghost = b.cloneNode(true);                       /* сообщение поверх размытия */
  ghost.classList.add('msg-lifted');
  Object.assign(ghost.style, {top: top + 'px', left: left + 'px', width: w + 'px'});
  const menu = document.createElement('div');
  menu.className = 'msg-menu'; menu.setAttribute('role', 'menu');
  menu.innerHTML = (failed ? `<button role="menuitem" data-a="retry">${icon('refresh')}<span>Отправить ещё раз</span></button>` : '')
    + `<button role="menuitem" data-a="copy">${icon('copy')}<span>Скопировать</span></button>`
    + `<button role="menuitem" data-a="delete" class="danger">${icon('trash')}<span>Удалить у себя</span></button>`;
  layer.append(ghost, menu);
  phone.append(layer);
  /* меню под сообщением, если влезает, иначе над ним; по краю своей стороны */
  const mh = menu.offsetHeight, below = top + h + 8 + mh < phone.offsetHeight - 40;
  const want = below ? top + h + 8 : top - 8 - mh;
  menu.style.top = Math.min(phone.offsetHeight - 40 - mh, Math.max(60, want)) + 'px';   /* всегда в видимой части телефона */
  menu.style[me ? 'right' : 'left'] = (me ? phone.offsetWidth - left - w : left) + 'px';
  menu.style.transformOrigin = (below ? 'top ' : 'bottom ') + (me ? 'right' : 'left');
  msgOpen = {b, layer};
  layer.querySelector('.msg-scrim').onclick = () => closeMsgMenu();
  menu.onclick = e => { const a = e.target.closest('button'); if(a) msgAction(a.dataset.a); };
  requestAnimationFrame(() => layer.classList.add('show'));
  menu.querySelector('button').focus({focusVisible: false});
}
function closeMsgMenu(now){
  if(!msgOpen) return;
  const {layer} = msgOpen; msgOpen = null;
  if(now) return layer.remove();
  layer.classList.remove('show');
  setTimeout(() => layer.remove(), 220);
}
function msgAction(a){
  const b = msgOpen && msgOpen.b; if(!b) return;
  closeMsgMenu();
  if(a === 'copy'){
    const t = b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild.textContent : b.textContent;
    navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {});
    toast('Скопировано');
  }
  if(a === 'delete') deleteMsg(b);
  if(a === 'retry') retryMsg(b);
}
/* удалить у себя: сообщение схлопывается */
function deleteMsg(b){
  const note = b.nextElementSibling && b.nextElementSibling.classList.contains('b-note') ? b.nextElementSibling : null;
  [b, note].filter(Boolean).forEach(el => {
    el.style.height = el.offsetHeight + 'px'; void el.offsetWidth;
    el.classList.add('removing');
  });
  setTimeout(() => {
    b.remove(); if(note) note.remove(); groupBubbles(); paintToEnd();
    const lastB = [...$('thread').querySelectorAll('.b')].at(-1);   /* превью — по последнему оставшемуся */
    if(lastB) syncChatPreview(lastB.firstChild.textContent, lastB.querySelector('.t')?.textContent, lastB.classList.contains('me'), false);
    else syncChatPreview('', null, false, false);
  }, 260);
}
/* не ушло: вместо галочек — красный значок, под пузырём «Не отправлено» */
function markFailed(b){
  b.classList.add('failed');
  const tick = b.querySelector('.tick'); if(tick) tick.outerHTML = icon('alert', 'fail-ico');
  b.insertAdjacentHTML('afterend', '<p class="b-note">Не отправлено</p>');
  groupBubbles();
}
function retryMsg(b){
  b.classList.remove('failed');
  const n = b.nextElementSibling; if(n && n.classList.contains('b-note')) n.remove();
  const ico = b.querySelector('.fail-ico'); if(ico) ico.outerHTML = icon('tick', 'tick');
  groupBubbles();
}
(function msgGestures(){
  const th = $('thread');
  th.addEventListener('pointerdown', e => {
    const b = e.target.closest('.b'); if(!b) return;
    msgHold = {x: e.clientX, y: e.clientY, t: setTimeout(() => { msgHold = null; swallowClick(); openMsgMenu(b); }, MSG_HOLD)};
  });
  th.addEventListener('pointermove', e => {
    if(msgHold && Math.hypot(e.clientX - msgHold.x, e.clientY - msgHold.y) > MSG_SLOP){ clearTimeout(msgHold.t); msgHold = null; }   /* это прокрутка */
  });
  const cancel = () => { if(msgHold){ clearTimeout(msgHold.t); msgHold = null; } };
  th.addEventListener('pointerup', cancel); th.addEventListener('pointercancel', cancel);
  th.addEventListener('contextmenu', e => { const b = e.target.closest('.b'); if(!b) return; e.preventDefault(); cancel(); openMsgMenu(b); });
  th.addEventListener('click', e => { const b = e.target.closest('.b.failed'); if(b) openMsgMenu(b); });   /* не ушло — меню по тапу */
  addEventListener('keydown', e => { if(e.key === 'Escape') closeMsgMenu(); });
})();

/* пузыри подряд с одной стороны — группа: хвостик только у последнего */
function groupBubbles(){
  const items = [...$('thread').children];
  items.forEach((el, i) => {
    if(!el.classList.contains('b')) return;
    const next = items[i + 1], side = el.classList.contains('me') ? 'me' : 'them';
    el.classList.toggle('no-tail', !!(next && next.classList.contains('b') && next.classList.contains(side)));
  });
}

/* профиль собеседника: имя «видно только вам»; аватарку выбирает сам собеседник — поменять её нельзя */
function saveFriend(){
  const n = $('friendName').value.trim();
  if(!showErr('friendErr', nameMsg(n))) return;
  const c = CHATS[openChatIdx];
  c.name = n;
  paintChat(c);
  renderList(); openChatIdx = CHATS.indexOf(c);
  back('s-friend');
  toast('Имя изменено');
}
field('friendName', 'friendErr', blurName);

/* удаление контакта — необратимо: чат и переписка пропадают; снова общаться — только новым обменом кодами */
function askDeleteContact(){
  const c = CHATS[openChatIdx];
  confirmDialog(c.gone ? {
    title: 'Удалить чат?',
    text: 'Переписка удалится. Восстановить её не получится.',
    ok: 'Удалить', danger: true, onOk: deleteContact,
  } : {
    title: 'Удалить контакт?',
    text: c.name + ' пропадёт из ваших чатов, а переписка удалится. Восстановить её не получится. У второй стороны чат останется, но писать в него будет нельзя.',
    ok: 'Удалить', danger: true, onOk: deleteContact,
  });
}
function deleteContact(){
  const [c] = CHATS.splice(openChatIdx, 1);
  renderList(); setEmpty(CHATS.length === 0);
  popAll();
  toast(c.gone ? 'Чат удалён' : 'Контакт удалён');
}

/* ═══ звонок ═══ */
let callTimer, callStart;
let lastCallKind = 'audio';
function startCall(kind){
  lastCallKind = kind;
  $('callStatus').textContent = kind === 'video' ? 'Видеозвонок…' : 'Звоним…';
  go('s-call');
  let n = 0; clearInterval(callTimer); clearTimeout(callStart);
  callStart = setTimeout(() => {
    callTimer = setInterval(() => { $('callStatus').textContent = mmss(++n); }, 1000);
  }, 2600);
}
function endCall(){
  clearInterval(callTimer); clearTimeout(callStart);
  back('s-call');
  setToggle('micBtn', false); setToggle('camBtn', false);   /* новый звонок — всё снова включено */
}
/* микрофон и камера — переключатели: выключено = белая кнопка, перечёркнутая иконка */
const TOGGLES = {
  micBtn: {on: 'microphone', off: 'microphone-off', onLabel: 'Выключить микрофон', offLabel: 'Включить микрофон'},
  camBtn: {on: 'videocamera', off: 'videocamera-off', onLabel: 'Выключить камеру', offLabel: 'Включить камеру'},
};
function setToggle(id, off){
  const b = $(id), t = TOGGLES[id];
  b.setAttribute('aria-pressed', off ? 'true' : 'false');
  b.classList.toggle('off', off);
  b.innerHTML = icon(off ? t.off : t.on);
  b.setAttribute('aria-label', off ? t.offLabel : t.onLabel);
}
const toggleMic = () => setToggle('micBtn', $('micBtn').getAttribute('aria-pressed') !== 'true');
const toggleCam = () => setToggle('camBtn', $('camBtn').getAttribute('aria-pressed') !== 'true');

/* ═══ новый чат: мой код живёт 3 минуты — пусто → активен → истёк ═══ */
const CODE_TTL = 180;
let codeTimer = null, codeLeft = 0;
const DOTS = '<span class="dots" role="img" aria-label="Код не показан"><i></i><i></i><i></i><i class="gap"></i><i></i><i></i><i></i></span>';

function issueCode(){
  const c = String(Math.floor(100000 + Math.random() * 900000));
  $('myCode').textContent = c.slice(0, 3) + ' ' + c.slice(3);
  $('codeBtn').hidden = true;   /* пока код жив, кнопки нет — нельзя случайно сменить продиктованный код */
  codeLeft = CODE_TTL;
  clearInterval(codeTimer); tickCode();
  codeTimer = setInterval(tickCode, 1000);
}
function tickCode(){
  if(codeLeft <= 0){ expireCode(); return; }
  const st = $('codeState');
  st.hidden = false;
  st.textContent = 'Действует ещё ' + mmss(codeLeft);
  st.classList.toggle('low', codeLeft <= 30);
  codeLeft--;
}
function clearCode(label){
  clearInterval(codeTimer); codeTimer = null;
  $('myCode').innerHTML = DOTS;
  const st = $('codeState'); st.hidden = true; st.textContent = ''; st.classList.remove('low');
  $('codeBtn').hidden = false;
  $('codeBtnLabel').textContent = label;
}
function expireCode(){
  const wasLive = codeTimer !== null;
  clearCode('Показать код ещё раз');
  if(wasLive && stack[stack.length - 1] === 's-add') toast('Код больше не действует');   /* ушли с экрана — без тоста */
}
const resetCode = () => clearCode('Показать код');

/* ═══ код собеседника ═══ */
let entered = '';
function paintCells(){
  document.querySelectorAll('#cells .cell').forEach((c, i) => {
    c.textContent = entered[i] || '';
    c.classList.toggle('filled', !!entered[i]);
  });
}
function clearCodeErr(){
  $('codeErr').hidden = true;
  document.querySelectorAll('#cells .cell').forEach(c => c.classList.remove('error'));
}
function tapKey(k){
  clearCodeErr();
  if(k === 'del') entered = entered.slice(0, -1);
  else if(entered.length < 6) entered += k;
  paintCells();
}
function clearCells(){ entered = ''; clearCodeErr(); paintCells(); }
/* не хватает цифр — подсвечиваем пустые ячейки */
function submitCode(){
  if(entered.length < 6){
    document.querySelectorAll('#cells .cell').forEach((c, i) => c.classList.toggle('error', i >= entered.length));
    showErr('codeErr', MSG.codeShort);
    return;
  }
  go('s-waiting'); simulateAnswer();
}

/* ждём подтверждения — столько же, сколько живёт код; по нулю — «Чат отклонён» */
let waitTimer = null, waitLeft = 0;
function startWait(){ waitLeft = CODE_TTL; clearInterval(waitTimer); tickWait(); waitTimer = setInterval(tickWait, 1000); }
function tickWait(){
  if(waitLeft <= 0){ stopWait(); popAll(); go('s-declined'); return; }
  const st = $('waitState');
  st.textContent = 'Осталось ' + mmss(waitLeft);
  st.classList.toggle('low', waitLeft <= 30);
  waitLeft--;
}
function stopWait(){ clearInterval(waitTimer); waitTimer = null; }
function simulateAnswer(){ setTimeout(() => { if(stack.includes('s-waiting')){ stopWait(); go('s-done'); } }, 2200); }

/* демо: кто прислал запрос / с кем создан чат */
const REQUEST = {name: 'Катя', avatar: 'heart-glasses'};
function paintRequest(){
  $('reqTitle').textContent = REQUEST.name + ' хочет общаться';
  setAva($('reqAva'), REQUEST.avatar); setAva($('doneAva'), REQUEST.avatar);
  setAva($('doneMeAva'), (PROFILES[current] || {avatar: 'flower'}).avatar);
}
function cancelAdd(){ clearCells(); stopWait(); popAll(); }
function acceptFriend(){ stopWait(); popAll(); go('s-done'); }
function retryCode(){ popAll(); clearCells(); go('s-add'); go('s-code'); }
function finishAdd(){
  clearCells();
  if(!CHATS.some(c => c.name === 'Катя')) CHATS.push({avatar: REQUEST.avatar, name: 'Катя', last: '', time: 'сейчас', unread: 0, at: Math.max(0, ...CHATS.map(x => x.at)) + 1});
  renderList(); setEmpty(false);
  popAll(); openChat(CHATS.findIndex(c => c.name === 'Катя'));
}

/* ═══ ошибки ═══ */
function clearErrs(){
  ['loginErr', 'suErr', 'resetErr', 'obErr', 'npErr', 'nameErr', 'friendErr'].forEach(k => $(k).hidden = true);
  clearCodeErr();
}
/* один экран на все глобальные ошибки */
const ERRORS = {
  offline: ['Нет интернета', 'Проверьте вайфай или мобильный интернет и попробуйте ещё раз.'],
  broken:  ['Что-то сломалось', 'Мы уже чиним. Попробуйте ещё раз через пару минут.'],
};
function showError(title, text){
  $('errTitle').textContent = title;
  $('errText').textContent = text;
  if(!stack.includes('s-error')) go('s-error');
}

/* ═══ старт ═══ */
renderList(); renderProfiles(); resetCode(); groupBubbles(); paintSent(''); paintResend(); paintMe(); paintChat(CHATS[0]); $('nameInput').value = PROFILES[current].name;
