/* Пульт для анимаций в кейсе портфолио. Работает только с ?demo в адресе.
   Убирает оболочку прототипа и слушает команды от страницы-сцены (postMessage):
   {tap: селектор, i: номер} — кружок пальца на настоящей кнопке и клик по ней;
   {js: код} — вызвать функцию прототипа (листание карусели, подготовка данных). */
(function(){
  if(!/[?&]demo/.test(location.search)) return;
  const css = document.createElement('style');
  css.textContent = `html,body{background:transparent!important;overflow:hidden}
    body{padding:0!important;display:block!important;min-height:0!important}
    .controls,.shell-note{display:none!important}
    .phone{zoom:1!important;box-shadow:none!important;border-radius:0!important}
    .demo-tap{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;
      background:rgba(40,40,40,.28);pointer-events:none;z-index:9999;opacity:0;transform:scale(.6)}`;
  document.head.appendChild(css);
  const ph = document.querySelector('.phone');
  function dot(x, y, ms){
    const d = document.createElement('div'); d.className = 'demo-tap';
    d.style.left = x + 'px'; d.style.top = y + 'px'; ph.appendChild(d);
    d.animate([{opacity:0, transform:'scale(.6)'}, {opacity:1, transform:'scale(1)', offset:.35}, {opacity:0, transform:'scale(1.15)'}],
              {duration: ms, easing:'ease-out'}).onfinish = () => d.remove();
  }
  function tap(sel, i){
    const el = document.querySelectorAll(sel)[i || 0];
    if(!el) return console.warn('demo: нет', sel);
    const r = el.getBoundingClientRect(), p = ph.getBoundingClientRect();
    dot(r.left - p.left + r.width / 2, r.top - p.top + r.height / 2, 520);
    setTimeout(() => el.click(), 170);
  }
  /* «палец» тянет по горизонтали — для карусели */
  function swipe(y, x0, x1, ms){
    const d = document.createElement('div'); d.className = 'demo-tap'; ph.appendChild(d);
    d.style.top = y + 'px';
    d.animate([{left:x0+'px', opacity:0, transform:'scale(.8)'}, {left:x0+'px', opacity:1, transform:'scale(1)', offset:.15},
               {left:x1+'px', opacity:1, transform:'scale(1)', offset:.85}, {left:x1+'px', opacity:0, transform:'scale(.9)'}],
              {duration: ms, easing:'cubic-bezier(.32,.72,0,1)'}).onfinish = () => d.remove();
  }
  /* «палец» тянет ленту карусели: палец и лента идут вместе (dx > 0 — палец вправо, лента листается назад);
     потом лента доводится к ближайшему, с поправкой на скорость (fling: на сколько аватарок докатить ещё) */
  function drag(trackSel, y, x0, dx, ms, ease, fling, mult, done){
    mult = mult || 1;   /* лента может уехать дальше пальца — «раскрутили» */
    const tr = document.querySelector(trackSel), car = tr && tr.parentElement;
    if(!tr) return;
    const start = tr.scrollLeft, d = document.createElement('div'); d.className = 'demo-tap'; ph.appendChild(d);
    d.style.top = y + 'px'; d.style.left = x0 + 'px';
    tr.style.scrollSnapType = 'none';
    const E = ease === 'fast' ? t => 1 - Math.pow(1 - t, 3) : t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    d.animate([{opacity:0, transform:'scale(.8)'}, {opacity:1, transform:'scale(1)'}], {duration:140, fill:'forwards'});
    const t0 = performance.now() + 140;
    (function step(now){
      const t = Math.max(0, Math.min(1, (now - t0) / ms)), k = E(t);
      d.style.left = (x0 + dx * k) + 'px';
      tr.scrollLeft = start - dx * k * mult;
      if(t < 1) return requestAnimationFrame(step);
      d.animate([{opacity:1}, {opacity:0, transform:'scale(1.1)'}], {duration:220, fill:'forwards'}).onfinish = () => d.remove();
      const items = tr.children, s = items.length > 1 ? items[1].offsetLeft - items[0].offsetLeft : 1;
      const target = Math.max(0, Math.min(items.length - 1, Math.round(tr.scrollLeft / s) + (fling || 0)));
      tr.scrollTo({left: target * s, behavior: 'smooth'});
      setTimeout(() => { tr.style.scrollSnapType = ''; done && done(); }, 600);
    })(performance.now());
  }
  /* быстрый взмах: палец коротко смахивает, лента одним движением (замедляясь) докатывается до аватарки to */
  function spin(trackSel, y, x0, dx, to, ms){
    const tr = document.querySelector(trackSel);
    if(!tr) return;
    const items = tr.children, s = items.length > 1 ? items[1].offsetLeft - items[0].offsetLeft : 1;
    const from = tr.scrollLeft, end = to * s;
    const d = document.createElement('div'); d.className = 'demo-tap'; ph.appendChild(d);
    d.style.top = y + 'px';
    d.animate([{left:x0+'px', opacity:0, transform:'scale(.8)'}, {left:x0+'px', opacity:1, transform:'scale(1)', offset:.3},
               {left:(x0+dx)+'px', opacity:0, transform:'scale(1)'}], {duration:420, easing:'ease-out'}).onfinish = () => d.remove();
    tr.style.scrollSnapType = 'none';
    const t0 = performance.now() + 120, E = t => 1 - Math.pow(1 - t, 4);   /* старт резкий, докат мягкий */
    (function step(now){
      const t = Math.max(0, Math.min(1, (now - t0) / ms));
      tr.scrollLeft = from + (end - from) * E(t);
      if(t < 1) return requestAnimationFrame(step);
      tr.style.scrollSnapType = '';
    })(performance.now());
  }
  window.__demo = {tap, dot, swipe, drag, spin};
  addEventListener('message', e => {
    const m = e.data || {};
    if(m.tap) tap(m.tap, m.i);
    if(m.js) (0, eval)(m.js);
  });
  /* сплэш не показываем: сцена сама говорит, с какого экрана начать */
  addEventListener('load', () => parent.postMessage({demoReady: true, id: new URLSearchParams(location.search).get('demo')}, '*'));
})();
