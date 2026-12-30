// Mouse animation: cursor er pichone ekta ring ar chhoto dag chole
// Phone/touch e, ar "reduce motion" on thakle bondho
if (matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const make = css => {
    const el = document.body.appendChild(document.createElement('div'));
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;left:0;top:0;border-radius:50%;pointer-events:none;z-index:100;opacity:0;' + css;
    return el;
  };
  const ring = make('width:36px;height:36px;margin:-18px;border:2px solid #C9A968;transition:width .2s,height .2s,margin .2s,background-color .2s,opacity .3s');
  const dots = [8, 6, 5, 4].map(size => ({ el: make(`width:${size}px;height:${size}px;margin:-${size / 2}px;background:#A47F3C;transition:opacity .3s`), x: 0, y: 0 }));
  let x = 0, y = 0, ringX = 0, ringY = 0, running = false, seen = false;

  const place = (el, px, py) => el.style.transform = `translate(${px}px,${py}px)`;
  function frame() {
    ringX += (x - ringX) * .18;
    ringY += (y - ringY) * .18;
    place(ring, ringX, ringY);
    let targetX = x, targetY = y;
    for (const dot of dots) {
      dot.x += (targetX - dot.x) * .4;
      dot.y += (targetY - dot.y) * .4;
      place(dot.el, dot.x, dot.y);
      targetX = dot.x;
      targetY = dot.y;
    }
    // mouse theme gele animation loop o theme jay
    running = Math.abs(x - ringX) + Math.abs(y - ringY) > .5;
    if (running) requestAnimationFrame(frame);
  }
  const show = visible => [ring, ...dots.map(d => d.el)].forEach(el => el.style.opacity = visible ? 1 : 0);

  addEventListener('pointermove', e => {
    x = e.clientX;
    y = e.clientY;
    if (!seen) {
      seen = true;
      ringX = x;
      ringY = y;
      dots.forEach(d => { d.x = x; d.y = y; });
    }
    show(true);
    // link ba button er upore ring boro hoy
    const hot = e.target.closest?.('a, button, input, select, textarea, label');
    const size = hot ? 56 : 36;
    ring.style.width = ring.style.height = size + 'px';
    ring.style.margin = -size / 2 + 'px';
    ring.style.backgroundColor = hot ? 'rgba(201,169,104,.2)' : 'transparent';
    if (!running) {
      running = true;
      requestAnimationFrame(frame);
    }
  });
  document.documentElement.addEventListener('pointerleave', () => show(false));

  // click korle ekta dhew
  addEventListener('pointerdown', e => {
    const wave = make(`width:20px;height:20px;margin:-10px;border:2px solid #A47F3C`);
    const at = `translate(${e.clientX}px,${e.clientY}px)`;
    wave.animate([{ transform: at + ' scale(1)', opacity: 1 }, { transform: at + ' scale(4)', opacity: 0 }], { duration: 500, easing: 'ease-out' })
      .onfinish = () => wave.remove();
  });
}
