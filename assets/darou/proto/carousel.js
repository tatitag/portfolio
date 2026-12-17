/* ═══════════════ карусель + перетекающая карточка ═══════════════
   Центральная аватарка крупная, соседи меньше и в размытии; под каруселью карточка выбранного —
   при свайпе текст в ней сменяется через размытие.
   Используется на «Кто заходит?» и «Чатах». */

/* карусель: el — контейнер; items — данные; render(item) — содержимое кружка;
   onChange(i) — выбранный сменился; onActivate(i) — тап по центральному */
function makeCarousel(el, {items, render, onChange, onActivate}){
  el.innerHTML = '<div class="car-track">' + items.map((it, i) =>
    `<button class="car-item" data-i="${i}" aria-label="${it.label || ''}">${render(it)}</button>`).join('') + '</div>';
  const track = el.firstElementChild, nodes = [...track.children];
  let index = -1, raf = 0;

  const step = () => (nodes.length > 1 && nodes[1].offsetLeft - nodes[0].offsetLeft) || 1;
  const nearest = () => Math.max(0, Math.min(nodes.length - 1, Math.round(track.scrollLeft / step())));
  /* колесо: аватарки идут по дуге окружности, центр которой над каруселью — центральная в самой нижней точке,
     соседи выше и чуть наклонены по касательной. Плюс масштаб, прозрачность и размытие по расстоянию от центра */
  const WHEEL_R = 520, TILT = .5;
  function paint(){
    raf = 0;
    if(!track.isConnected) return;   /* карусель уже перерисована — старый кадр не нужен */
    const s = step(), x = track.scrollLeft;
    nodes.forEach((n, i) => {
      const off = i * s - x, d = Math.min(2, Math.abs(off) / s);
      const k = Math.max(-1, Math.min(1, off / WHEEL_R));
      const lift = WHEEL_R - Math.sqrt(WHEEL_R * WHEEL_R - (k * WHEEL_R) ** 2);   /* подъём по дуге */
      const tilt = -Math.asin(k) * 180 / Math.PI * TILT;                           /* наклон по касательной */
      n.style.transform = `translateY(${-lift}px) rotate(${tilt}deg) scale(${1 - d * .32})`;
      n.style.opacity = 1 - d * .3;
      n.style.filter = d > .05 ? `blur(${d * 2.5}px)` : '';
    });
    const i = nearest();
    if(i !== index){ index = i; nodes.forEach((n, k) => n.classList.toggle('current', k === i)); onChange(i); }
  }
  const schedule = () => { if(!raf) raf = requestAnimationFrame(paint); };
  function goTo(i, smooth = true){ track.scrollTo({left: i * step(), behavior: smooth ? 'smooth' : 'auto'}); schedule(); }

  track.addEventListener('scroll', schedule, {passive: true});
  /* колёсико мыши: вертикальную прокрутку превращаем в горизонтальную */
  track.addEventListener('wheel', e => {
    if(Math.abs(e.deltaY) > Math.abs(e.deltaX)){ e.preventDefault(); track.scrollLeft += e.deltaY; }
  }, {passive: false});
  /* мышью — тянем как пальцем; отпустили — доводка к ближнему с учётом скорости */
  let drag = null;
  track.addEventListener('pointerdown', e => {
    if(e.pointerType !== 'mouse') return;
    drag = {x: e.clientX, left: track.scrollLeft, moved: false, v: 0, t: e.timeStamp};
    track.style.scrollSnapType = 'none';
  });
  addEventListener('pointermove', e => {
    if(!drag) return;
    const z = parseFloat(document.querySelector('.phone').style.zoom) || 1, dx = (e.clientX - drag.x) / z;
    if(Math.abs(dx) > 4) drag.moved = true;
    const left = drag.left - dx;
    drag.v = (left - track.scrollLeft) / Math.max(1, e.timeStamp - drag.t); drag.t = e.timeStamp;
    track.scrollLeft = left;
  });
  addEventListener('pointerup', () => {
    if(!drag) return;
    const moved = drag.moved, v = drag.v; drag = null;
    if(!moved){ track.style.scrollSnapType = ''; return; }
    const target = Math.max(0, Math.min(nodes.length - 1, Math.round((track.scrollLeft + v * 120) / step())));
    goTo(target);
    setTimeout(() => track.style.scrollSnapType = '', 450);
    swallowClick();
  });
  /* тап: по соседу — прокрутить к нему, по центральному — действие */
  nodes.forEach((n, i) => n.addEventListener('click', e => { e.stopPropagation(); i === index ? onActivate(i) : goTo(i); }));

  requestAnimationFrame(() => { goTo(0, false); paint(); });
  return { goTo, get index(){ return index; } };
}

/* смена текста по очереди, без наложения: старый уходит в размытие, потом проявляется новый.
   Листают быстро — показываем только последний, промежуточные пропускаем */
const MORPH_OUT = 140, MORPH_IN = 240;
function morph(el, html){
  el._next = html;
  if(el._busy) return;
  if(el.innerHTML === html) return;
  el._busy = true;
  const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;   /* «Уменьшить движение» — сразу */
  const blur = 'blur(6px)', ease = 'cubic-bezier(.32,.72,0,1)';
  el.animate([{opacity: 1, filter: 'blur(0)', transform: 'none'}, {opacity: 0, filter: blur, transform: 'translateY(-4px)'}],
             {duration: MORPH_OUT * k, easing: 'ease-in', fill: 'forwards'}).onfinish = () => {
    el.innerHTML = el._next;
    el.animate([{opacity: 0, filter: blur, transform: 'translateY(4px)'}, {opacity: 1, filter: 'blur(0)', transform: 'none'}],
               {duration: MORPH_IN * k, easing: ease, fill: 'forwards'}).onfinish = () => {
      el._busy = false;
      if(el._next !== el.innerHTML) morph(el, el._next);   /* пока анимировали — выбрали другой */
    };
  };
}
