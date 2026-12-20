/* 七入 QIRU：全部交互，不依赖任何库 */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- ① 开场动画 ----------
     动画由 CSS 播放，这里只负责“提前结束”：点跳过、滚动、触摸、按键都可以 */
  const intro = $('#intro');
  const introEvents = ['wheel', 'touchmove', 'keydown'];
  const skip = () => { root.classList.add('skip'); stopListening(); };
  const stopListening = () => introEvents.forEach(e => removeEventListener(e, skip));
  introEvents.forEach(e => addEventListener(e, skip, { passive: true }));
  $('#skip').addEventListener('click', skip);
  intro.addEventListener('animationend', e => {
    if (e.target === intro) { intro.remove(); stopListening(); }
  });
  if (calm.matches || location.hash || scrollY > 80) skip();

  /* ---------- ③ 悬停菜单 ---------- */
  const bar = $('#bar'), scrim = $('#scrim');
  const items = $$('.nav li').filter(li => $('.panel', li));
  let timer = 0;

  function openMenu(li) {            // 传 null 表示全部收起
    clearTimeout(timer);
    items.forEach(it => {
      const on = it === li;
      $('.panel', it).classList.toggle('open', on);
      $('.trigger', it).setAttribute('aria-expanded', on);
    });
    bar.classList.toggle('menu', !!li);
    scrim.classList.toggle('on', !!li);
  }
  const later = (li, ms) => { clearTimeout(timer); timer = setTimeout(() => openMenu(li), ms); };

  items.forEach(li => {
    const trigger = $('.trigger', li), panel = $('.panel', li), pic = $('figure img', li);
    const isOpen = () => panel.classList.contains('open');

    // 鼠标：稍等一下再开、再关，避免一划而过就闪
    li.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') later(li, 90); });
    li.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') later(null, 220); });

    // 键盘：聚焦即展开，焦点离开即收起
    li.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) openMenu(li); });
    li.addEventListener('focusout', e => { if (isOpen() && e.relatedTarget && !li.contains(e.relatedTarget)) openMenu(null); });

    // 触屏：第一下展开，第二下才跳转
    let touch = false;
    trigger.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; });
    trigger.addEventListener('click', e => {
      if (touch && !isOpen()) { e.preventDefault(); openMenu(li); } else openMenu(null);
      touch = false;
    });

    // 指到不同条目，右侧图片跟着换
    $$('[data-img]', panel).forEach(a => {
      const swap = () => {
        if (pic.getAttribute('src') === a.dataset.img) return;
        pic.src = a.dataset.img;
        pic.classList.remove('in'); void pic.offsetWidth; pic.classList.add('in');
      };
      a.addEventListener('pointerenter', swap);
      a.addEventListener('focus', swap);
      a.addEventListener('click', () => openMenu(null));
    });
  });
  scrim.addEventListener('click', () => openMenu(null));

  /* 手机抽屉 */
  const burger = $('#burger'), drawer = $('#drawer');
  function setDrawer(on) {
    drawer.classList.toggle('open', on);
    document.body.classList.toggle('locked', on);
    bar.classList.toggle('menu', on);
    burger.setAttribute('aria-expanded', on);
    burger.textContent = on ? '关闭' : '菜单';
    $('#main').inert = on; $('.foot').inert = on;
  }
  burger.addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
  drawer.addEventListener('click', e => { if (e.target.closest('a')) setDrawer(false); });
  matchMedia('(min-width: 861px)').addEventListener('change', e => { if (e.matches) setDrawer(false); });

  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    openMenu(null);
    if (drawer.classList.contains('open')) { setDrawer(false); burger.focus(); }
  });

  /* ---------- ⑤ 滚动渐显 ----------
     同一批进入视口的元素依次错开 0.09 秒 */
  const show = new IntersectionObserver(entries => {
    entries.filter(e => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--d', i * 0.09 + 's');
      e.target.classList.add('in');
      show.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
  $$('[data-show],[data-wipe]').forEach(el => show.observe(el));

  /* 引文拆成单字，随滚动逐字变黑 */
  const classic = $('[data-light]');
  const chars = [...classic.textContent].map(c => {
    const s = document.createElement('span'); s.textContent = c; return s;
  });
  classic.replaceChildren(...chars);

  /* 染色刻度：七格，染了几次亮几格 */
  $$('.ticks').forEach(t => {
    for (let i = 0; i < 7; i++) {
      const tick = document.createElement('i');
      if (i < +t.dataset.n) tick.className = 'on';
      t.append(tick);
    }
  });

  /* ---------- 与滚动位置绑定的效果 ②④⑥ ----------
     cur 缓慢追上真实滚动位置，动画因此有一点惯性 */
  const open = $('#unveil'), mask = $('#mask');
  const story = $('#story'), stages = $$('.stage', story).slice(1);
  let cur = scrollY, ticking = false, geo;

  function measure() {
    const y = scrollY, at = el => { const r = el.getBoundingClientRect(); return { top: r.top + y, h: r.height }; };
    geo = { vh: innerHeight, small: innerWidth <= 860, classic: at(classic), open: at(open), story: at(story) };
  }
  // 区块从“贴住屏幕顶”到“离开”走过的比例，0 到 1
  const through = g => clamp((cur - g.top) / Math.max(1, g.h - geo.vh));

  // 染液的液面：波浪在中途最大，开始和结束时是平的
  function liquid(t) {
    if (t <= 0) return 'inset(100% 0 0 0)';
    if (t >= 1) return 'none';
    const base = (1 - t) * 100, amp = Math.sin(Math.PI * t) * 4.5, pts = [];
    for (let i = 0; i <= 28; i++) {
      const x = i / 28;
      const y = base + amp * (Math.sin(x * 7 + t * 9) * 0.65 + Math.sin(x * 15 - t * 6) * 0.35);
      pts.push((x * 100).toFixed(2) + '% ' + y.toFixed(2) + '%');
    }
    return 'polygon(' + pts.join(',') + ',100% 100%,0 100%)';
  }

  function paint() {
    bar.classList.toggle('solid', scrollY > 40);               // ②

    const lit = clamp((cur + geo.vh * 0.86 - geo.classic.top) / (geo.vh * 0.62)) * (chars.length + 3);
    chars.forEach((c, i) => { c.style.opacity = 0.13 + 0.87 * clamp((lit - i) / 3); });

    if (!calm.matches) {                                        // ④
      const p = clamp(through(geo.open) / 0.78), k = 1 - (p * p * (3 - 2 * p));
      const x = (geo.small ? 40 : 44) * k, y = (geo.small ? 20 : 16) * k;
      mask.style.clipPath = `inset(${y}% ${x}%)`;
    }

    const s = through(geo.story) * 3.75 - 0.4;                        // ⑥ 每一段先停留，再换色
    stages.forEach((el, i) => {
      const t = clamp((s - i - 0.38) / 0.62);
      el.style.clipPath = calm.matches ? (t >= 0.5 ? 'none' : 'inset(100% 0 0 0)') : liquid(t);
    });
  }

  /* 跟随动作：吊牌是一个弹簧摆。页面滚动推它一下，停下后它自己晃几下才静止 */
  const tags = $$('.tag').map((el, i) => ({ el, a: 0, v: 0, k: 0.028 + i * 0.003 }));
  let lastY = scrollY;
  function swing() {
    const push = clamp((scrollY - lastY) * 0.05, -2.2, 2.2);
    lastY = scrollY;
    if (calm.matches) return false;
    let moving = false;
    tags.forEach(t => {
      t.v = (t.v + push - t.a * t.k) * 0.95;
      t.a = clamp(t.a + t.v, -38, 38);
      if (Math.abs(t.a) + Math.abs(t.v) > 0.06) moving = true; else t.a = t.v = 0;
      t.el.style.setProperty('--a', t.a.toFixed(2) + 'deg');
    });
    return moving;
  }
  $$('.frame').forEach((f, i) => f.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse') { tags[i].v += 2.4; wake(); }
  }));

  function frame() {
    const gap = scrollY - cur;
    cur = calm.matches || Math.abs(gap) < 0.5 ? scrollY : cur + gap * 0.16;
    paint();
    const moving = swing();
    if (cur !== scrollY || moving) requestAnimationFrame(frame); else ticking = false;
  }
  const wake = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  const reset = () => { measure(); wake(); };

  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', reset);
  addEventListener('load', reset);
  new ResizeObserver(reset).observe(document.body);
  measure(); paint();

  /* ---------- 试衣单 ---------- */
  const bag = new Map();                       // 名称 → 图片
  const nums = [$('#num'), $('#num2')], picked = $('#picked');
  const shown = el => el.getClientRects().length > 0;

  function syncBag() {
    nums.forEach(n => { n.textContent = bag.size; n.classList.toggle('has', bag.size > 0); });
    $('#bag').setAttribute('aria-label', `试衣单，${bag.size} 件`);
    $$('.look').forEach(l => {
      const on = bag.has(l.dataset.name), b = $('.add', l);
      b.classList.toggle('in-bag', on);
      b.setAttribute('aria-pressed', on);
      b.textContent = on ? '已放进，点此拿出' : '放进试衣单';
    });
    picked.replaceChildren(...[...bag].map(([name, src]) => {
      const b = document.createElement('button'), img = new Image(), off = document.createElement('u');
      b.type = 'button'; img.src = src; img.alt = ''; off.textContent = '拿出';
      b.append(img, name, off);
      b.addEventListener('click', () => { bag.delete(name); syncBag(); });
      return b;
    }));
  }

  /* 一件衣服飞进试衣单：
     预备（先往反方向缩一下）→ 弧线（二次贝塞尔）→ 落点挤压 → 溅开 */
  function fly(look) {
    const target = nums.find(shown);
    if (calm.matches || !target) return;
    const from = $('.pic', look).getBoundingClientRect(), to = target.getBoundingClientRect();
    const W = 120, H = 150;
    const x0 = clamp(from.left + from.width / 2, 80, innerWidth - 80) - W / 2;
    const y0 = clamp(from.top + from.height / 2, 160, innerHeight - 120) - H / 2;
    const x1 = to.left + to.width / 2 - W / 2, y1 = to.top + to.height / 2 - H / 2;
    const cx = x0 + (x1 - x0) * 0.2, cy = y1 < y0 ? y1 - 10 : y0 - 200;   // 控制点：先上升，再横着划过去，全程留在屏幕里
    const img = new Image();
    img.src = look.dataset.src; img.className = 'fly'; img.alt = '';
    document.body.append(img);
    const at = (x, y, sx, sy, rot) => `translate(${x}px,${y}px) rotate(${rot}deg) scale(${sx},${sy})`;
    const back = x1 > x0 ? -1 : 1;
    const keys = [
      { offset: 0, transform: at(x0, y0, 1, 1, 0) },
      { offset: 0.2, transform: at(x0 + back * 26, y0 + 30, 1.16, 0.8, back * 9), easing: 'ease-in' }
    ];
    for (let i = 1; i <= 24; i++) {
      const t = i / 24, e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);              // 缓入缓出
      const sx0 = x0 + back * 26, sy0 = y0 + 30, u = 1 - e;
      const x = u * u * sx0 + 2 * u * e * cx + e * e * x1, y = u * u * sy0 + 2 * u * e * cy + e * e * y1;
      const size = 1 - 0.86 * e, pull = 1 + Math.sin(Math.PI * t) * 0.3;                  // 飞得越快拉得越长
      keys.push({ offset: 0.2 + 0.8 * t, transform: at(x, y, size / pull, size * pull, -back * 24 * Math.sin(Math.PI * e)) });
    }
    img.animate(keys, { duration: 900 }).finished.then(() => { img.remove(); land(target); });
  }

  /* 附属动作：数字徽标被撞扁、弹起，同时溅出几点染液 */
  function land(el) {
    el.animate([
      { transform: 'none' }, { transform: 'scale(2.1,.5)', offset: 0.18 }, { transform: 'scale(.8,1.7)', offset: 0.42 },
      { transform: 'scale(1.2,.88)', offset: 0.68 }, { transform: 'none' }
    ], { duration: 620, easing: 'ease-out' });
    burst(el, 9, 62);
  }
  function burst(el, n, r) {
    const b = el.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const d = document.createElement('b'), a = Math.PI * 2 * i / n + 0.3, far = r * (0.6 + (i % 3) * 0.3);
      d.className = 'splash';
      d.style.left = b.left + b.width / 2 + 'px'; d.style.top = b.top + b.height / 2 + 'px';
      document.body.append(d);
      const x = Math.cos(a) * far, y = Math.sin(a) * far;
      d.animate([
        { transform: 'scale(.5)' },
        { transform: `translate(${x}px,${y}px) scale(1)`, offset: 0.5, easing: 'ease-in' },
        { transform: `translate(${x * 1.1}px,${y + 46}px) scale(0)` }
      ], { duration: 700, easing: 'ease-out' }).finished.then(() => d.remove());
    }
  }

  $$('.look').forEach(look => {
    const toggle = () => {
      const name = look.dataset.name;
      if (bag.delete(name)) { syncBag(); return; }
      bag.set(name, look.dataset.src);
      syncBag(); fly(look);
    };
    $('.add', look).addEventListener('click', toggle);
    $('.frame', look).addEventListener('click', toggle);      // 点击热区：整张图都能点
  });

  /* ---------- 预约表单 ---------- */
  const form = $('#form'), steps = $$('.step', form);
  const day = $('#day'), tel = $('#tel'), who = $('#who'), dayTip = $('#day-tip'), telTip = $('#tel-tip');
  const WEEK = '日一二三四五六';
  const label = d => `${d.getMonth() + 1}月${d.getDate()}日 周${WEEK[d.getDay()]}`;
  const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const today = () => plus(new Date(), 0);
  const shop = () => $('[name=shop]:checked', form);
  const isShut = d => (shop()?.dataset.closed || '').split(',').includes(String(d.getDay()));
  const nextOpen = d => { while (isShut(d)) d = plus(d, 1); return d; };
  let chosen = null;

  /* 波斯特尔定律：收的时候宽，给的时候严。
     全角、中文数字、各种分隔符、口语说法都认，最后统一成一种写法 */
  const plain = s => s.normalize('NFKC').replace(/\s+/g, '');
  const cnNum = s => s.replace(/[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九]/g, m => {
    const n = c => '一二三四五六七八九'.indexOf(c) + 1;
    if (!m.includes('十')) return n(m);
    const [a, b] = m.split('十');
    return (a ? n(a) : 1) * 10 + (b ? n(b) : 0);
  });
  function readDate(text) {
    const s = plain(text), t = today();
    let m;
    const near = { 大后天: 3, 今天: 0, 明天: 1, 后天: 2 };
    for (const k in near) if (s.includes(k)) return plus(t, near[k]);
    const n = cnNum(s);
    const make = (y, mo, d) => {
      let x = new Date(y ?? t.getFullYear(), mo - 1, d);
      if (x.getMonth() !== mo - 1 || x.getDate() !== +d) return null;   // 例如 2 月 30 日
      if (y == null && x < t) x = new Date(t.getFullYear() + 1, mo - 1, d);
      return x;
    };
    if ((m = n.match(/(\d{4})[年\-\/.](\d{1,2})[月\-\/.](\d{1,2})/)) || (m = n.match(/^(\d{4})(\d\d)(\d\d)$/))) return make(+m[1], +m[2], +m[3]);
    if ((m = n.match(/(\d{1,2})[月\-\/.](\d{1,2})/)) || (m = n.match(/^(\d\d)(\d\d)$/))) return make(null, +m[1], +m[2]);
    if ((m = n.match(/^(\d{1,2})[日号]?$/))) {
      let x = new Date(t.getFullYear(), t.getMonth(), +m[1]);
      if (x < t) x = new Date(t.getFullYear(), t.getMonth() + 1, +m[1]);
      return x.getDate() === +m[1] ? x : null;
    }
    if ((m = s.match(/(下+)?(?:个)?(?:周|星期|礼拜)([一二三四五六日天1-7])/))) {
      const i = '日一二三四五六'.indexOf(m[2] === '天' ? '日' : m[2]), w = i >= 0 ? i : m[2] % 7;
      const monday = plus(t, -((t.getDay() + 6) % 7));
      const d = plus(monday, (w + 6) % 7 + (m[1] ? m[1].length * 7 : 0));
      return d < t ? plus(d, 7) : d;
    }
    return null;
  }
  function readPhone(text) {
    let n = plain(text).replace(/[^\d]/g, '').replace(/^(?:00)?86(?=1\d{10}$)/, '');
    if (/^1\d{10}$/.test(n)) return { ok: n.replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3') };   // 米勒定律：分成 3-4-4
    if (!n) return { why: '留个手机号，我们才好跟你确认时间。' };
    if (n[0] !== '1') return { why: '手机号一般以 1 开头，再看一眼？' };
    return { why: n.length < 11 ? `还差 ${11 - n.length} 位。` : `多了 ${n.length - 11} 位，再看一眼？` };
  }

  const tip = (el, text, bad) => { el.textContent = text; el.classList.toggle('bad', !!bad); };
  function shake(el) { el.classList.remove('bad-shake'); void el.offsetWidth; el.classList.add('bad-shake'); }

  /* 焦点引导：当前要填的一步最亮，填完的保持清楚，没到的变淡 */
  function guide() {
    const ok = [!!shop(), !!chosen, !!readPhone(tel.value).ok];
    const now = ok.indexOf(false);
    steps.forEach((s, i) => { s.classList.toggle('ok', ok[i]); s.classList.toggle('now', i === (now < 0 ? 2 : now)); });
    return now;
  }

  /* 希克定律：只给最近的三个可约日期 */
  function drawChips() {
    let d = nextOpen(plus(today(), 2));
    const list = [];
    while (list.length < 3) { list.push(d); d = nextOpen(plus(d, 1)); }
    $('#chips').replaceChildren(...list.map(x => {
      const b = document.createElement('button'), small = document.createElement('small');
      b.type = 'button'; b.className = 'chip';
      b.setAttribute('aria-pressed', !!chosen && +chosen === +x);
      b.append(`${x.getMonth() + 1}月${x.getDate()}日`); small.textContent = '周' + WEEK[x.getDay()]; b.append(small);
      b.addEventListener('click', () => { const i = [...b.parentNode.children].indexOf(b); setDay(x, ''); $('#chips').children[i].focus({ preventScroll: true }); });
      return b;
    }));
  }
  function setDay(d, note) {
    chosen = d; day.value = d ? label(d) : day.value;
    tip(dayTip, note); drawChips(); guide();
  }
  function checkDay() {
    if (!day.value.trim()) { chosen = null; tip(dayTip, ''); drawChips(); guide(); return; }
    const d = readDate(day.value);
    if (!d) { chosen = null; tip(dayTip, '没看懂这个日期，试试“周六”或“12月26日”。', true); drawChips(); guide(); return; }
    const early = plus(today(), 2), fit = nextOpen(d < early ? early : d);
    setDay(fit, +fit === +d ? '' : d < early ? `需要提前两天，帮你改到 ${label(fit)}。` : `${shop().value}店那天休息，帮你顺延到 ${label(fit)}。`);
  }
  day.addEventListener('change', checkDay);
  tel.addEventListener('input', () => { if (telTip.textContent) tip(telTip, ''); guide(); });
  tel.addEventListener('change', () => {
    const p = readPhone(tel.value);
    if (p.ok) tel.value = p.ok;
    tip(telTip, p.ok || !tel.value ? '' : p.why, !p.ok); guide();
  });
  $$('[name=shop]', form).forEach(i => i.addEventListener('change', () => {
    if (chosen && isShut(chosen)) { const f = nextOpen(chosen); setDay(f, `${i.value}店那天休息，帮你顺延到 ${label(f)}。`); }
    drawChips(); guide();
  }));

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (day.value && !chosen) checkDay();
    const now = guide();
    if (now >= 0) {                                        // 缺哪步就带你去哪步
      const s = steps[now];
      if (now === 1 && !day.value) tip(dayTip, '选一天，或者写一个日期。', true);
      if (now === 2) tip(telTip, readPhone(tel.value).why, true);
      shake(s);
      const f = [$('[name=shop]', form), day, tel][now];
      f.focus({ preventScroll: true });
      s.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
      return;
    }
    tel.value = readPhone(tel.value).ok;
    const name = who.value.trim();
    $('#sum').textContent = `${name ? name + '，' : ''}${label(chosen)}，${shop().value}店见。` + (bag.size ? `${bag.size} 件衣服会先熨好。` : '');
    const finish = () => {
      form.classList.add('sent');
      steps.forEach(s => { s.inert = true; });
      $('#done h3').focus({ preventScroll: true });
    };
    $('#done').scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    if (calm.matches) return finish();
    // 预备 → 拉长下落 → 压扁 → 整片染开
    $('#drop2').animate([
      { transform: 'translateY(-260px) scale(.2)', opacity: 1, easing: 'ease-out' },
      { transform: 'translateY(-280px) scale(1.5,1.1)', opacity: 1, offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.4)' },
      { transform: 'translateY(0) scale(.6,2.1)', opacity: 1, offset: 0.78 },
      { transform: 'translateY(20px) scale(5,.3)', opacity: 1 }
    ], { duration: 900 }).finished.then(finish);
  });
  $('#again').addEventListener('click', () => {
    form.classList.remove('sent');
    steps.forEach(s => { s.inert = false; });
    $('[name=shop]:checked', form).focus({ preventScroll: true });
  });

  syncBag(); drawChips(); guide();

  /* 手机底部操作条：离开首屏出现，到了表单就让位 */
  const dock = $('#dock'); let inForm = false;
  new IntersectionObserver(([e]) => { inForm = e.isIntersecting; dockState(); }, { rootMargin: '0px 0px -30% 0px' }).observe($('#shops'));
  function dockState() {
    const r = $('#shops').getBoundingClientRect();
    const on = !inForm && scrollY > innerHeight * 0.6 && r.top > 0;
    dock.classList.toggle('on', on); dock.inert = !on;
  }
  addEventListener('scroll', dockState, { passive: true });
  dockState();
})();
