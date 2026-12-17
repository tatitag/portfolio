/* ═══════════════ оболочка прототипа — не часть приложения ═══════════════
   Масштаб телефона под окно, кнопки панели состояний, прямые ссылки на экраны. */

/* телефон целиком влезает в окно — пропорциональный zoom по высоте */
function fitPhone(){ phone.style.zoom = Math.min(1, (innerHeight - 32) / 844).toFixed(3); }
fitPhone(); addEventListener('resize', fitPhone);

/* открыть один экран поверх списка чатов */
function only(id){
  clearErrs(); closeDialog(); setRoot(id);
  if(id === 's-sent' && rsSends === 0) doSend();   /* «Письмо ушло» — сразу с идущим отсчётом */
}
/* первый запуск: сплэш → вход */
/* сплэш — не шаг навигации: появляется сразу, без въезда; «Вход» встаёт под него без анимации,
   сплэш растворяется. Никаких сдвигов и третьего экрана под ними */
const SPLASH_MS = 1800, SPLASH_FADE = 350;
function showSplash(){
  setRoot('s-splash');
  const sp = $('s-splash'), lg = $('s-login');
  setTimeout(() => {
    instant(lg, () => lg.classList.add('show'));
    stack.splice(stack.indexOf('s-splash'), 1, 's-login'); rootScreen = 's-login'; syncUnder();
    sp.style.transition = `opacity ${SPLASH_FADE}ms`; sp.style.opacity = '0';
    setTimeout(() => instant(sp, () => { sp.classList.remove('show'); sp.style.opacity = ''; }), SPLASH_FADE);
  }, SPLASH_MS);
}
function codeErr(msg){
  only('s-code');
  entered = '123456'; paintCells();
  document.querySelectorAll('#cells .cell').forEach(c => c.classList.add('error'));
  showErr('codeErr', msg);
}
function loginErr(msg){
  only('s-login');
  $('mail').value = 'mama@mail.ru'; $('pass').value = 'parol123';
  showErr('loginErr', msg);
}
function signupErr(){
  only('s-signup');
  $('suMail').value = 'mama@mail.ru'; $('suPass').value = 'parol12345'; $('suPass2').value = 'parol123';
  showErr('suErr', MSG.passMismatch);
}
/* чат, который удалили с другой стороны; если демо-контакт уже удалён — возвращаем его */
function showGoneChat(){
  closeDialog(); popAll();
  if(!CHATS.some(c => c.gone)) CHATS.push({avatar: 'angry', name: 'Марк', last: 'Я нашёл твою шапку', time: '10.09', at: 0, unread: 0, gone: true});
  setEmpty(false); renderList();
  openChat(CHATS.findIndex(c => c.gone));
}
/* входящее в открытом чате — чтобы увидеть счётчик на кнопке «вниз», сначала отмотайте переписку вверх */
const DEMO_IN = ['Ты тут?', 'Смотри, что я нарисовала 🎨', 'Завтра в 9 у ворот', 'Не забудь фломастеры!', 'Ура!!!'];
let demoInN = 0;
function demoIncoming(){
  if(stack[stack.length - 1] !== 's-chat'){ popAll(); openChat(0); }
  receiveMsg(DEMO_IN[demoInN++ % DEMO_IN.length]);
}
/* своё сообщение, которое не ушло (нет сети) — тап по нему или долгое нажатие открывает меню с «Отправить ещё раз» */
function demoFailed(){
  if(stack[stack.length - 1] !== 's-chat'){ popAll(); openChat(0); }
  addBubble('me', 'Ты где? Я уже у ворот', nowTime());
  markFailed($('thread').lastElementChild);
  scrollThreadToEnd(true);
}
function reset(){
  popAll(); clearCells(); clearErrs(); resetCode(); stopWait(); closeDialog(); hideToast();
  $('nameInput').value = PROFILES[current] ? PROFILES[current].name : ''; paintMe();
  setEmpty(false); renderList();
}

/* прямая ссылка: index.html#s-chat, #s-profile…; #empty — пустой список; без хеша — со сплэша */
if(location.hash === '#empty') setEmpty(true);
else if(location.hash.length > 1 && $(location.hash.slice(1))) setRoot(location.hash.slice(1));
else showSplash();
addEventListener('load', () => setTimeout(() => scrollTo(0, 0), 0));   /* браузер прокручивает к якорю #s-… — возвращаем телефон наверх */
