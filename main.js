'use strict';

(() => {
  const root = document.documentElement;
  const find = (selector, scope = document) => scope.querySelector(selector);
  const all = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const limited = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
  const smooth = x => { const n = limited(x); return n * n * (3 - 2 * n); };
  const numerals = new Intl.NumberFormat('ar-IQ');
  const header = find('.masthead');
  const nav = find('#navigation');
  const menu = find('.menu-switch');
  const motionButton = find('.motion-switch');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 720px)');
  const coarse = matchMedia('(pointer: coarse)');
  const hero = find('.hero-runway');
  const heroArt = find('.hero-art');
  const heroCopy = find('.hero-copy');
  const metal = find('.metal-mark');
  const about = find('#about');
  const contact = find('#contact');
  const heroFoot = find('.hero-foot');
  const team = find('#team');
  const rail = find('.team-rail');
  const cards = all('.lawyer');
  const jumps = all('[data-team-step]');
  const previous = find('.team-back');
  const next = find('.team-next');
  const count = find('.step-count b');
  const stops = [0, .205, .405, .615];
  const sections = all('main > section[id]');
  const navLinks = all('a', nav);
  const dialog = find('#lawyer-dialog');
  let returnedFocus = null;
  let motion = false;
  let current = 0;
  let scheduled = false;
  let heroProgress = -1;
  let teamProgress = -1;
  let lastSection = '';
  let positions = {};
  let choice = null;
  try { choice = localStorage.getItem('alkhaleel-motion'); } catch { /* storage optional */ }

  function closeMenu(returnFocus = false) {
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-label', 'فتح القائمة');
    find('use', menu).setAttribute('href', '#i-menu');
    if (returnFocus) menu.focus();
  }
  menu.addEventListener('click', () => {
    if (nav.classList.contains('open')) { closeMenu(true); return; }
    nav.classList.add('open');
    menu.setAttribute('aria-expanded', 'true');
    menu.setAttribute('aria-label', 'إغلاق القائمة');
    find('use', menu).setAttribute('href', '#i-x');
  });
  document.addEventListener('click', event => {
    if (nav.classList.contains('open') && !header.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) closeMenu(true);
  });

  function refreshMetrics() {
    const top = window.scrollY;
    positions = Object.fromEntries(sections.map(section => [section.id, section.getBoundingClientRect().top + top]));
    positions.teamDistance = Math.max(1, team.offsetHeight - find('.team-sticky').offsetHeight);
    positions.heroDistance = Math.max(1, Math.min(hero.offsetHeight * .42, innerHeight * .58));
    heroProgress = teamProgress = -1;
    schedule();
  }
  function scrollTeam(index) {
    if (!motion) return;
    const idx = limited(index, 0, cards.length - 1);
    window.scrollTo({ top: positions.team + positions.teamDistance * stops[idx], behavior:'instant' });
    schedule();
  }
  jumps.forEach((jump, i) => jump.addEventListener('click', () => scrollTeam(i)));
  previous.addEventListener('click', () => scrollTeam(current - 1));
  next.addEventListener('click', () => scrollTeam(current + 1));
  const teamControls = find('.team-control');
  teamControls.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const index = limited(current + (e.key === 'ArrowLeft' ? 1 : -1), 0, cards.length - 1);
    scrollTeam(index);
    jumps[index].focus({preventScroll:true});
  });

  let touchStart = null;
  const roster = find('.roster-window');
  roster.addEventListener('touchstart', e => {
    touchStart = e.touches.length === 1 ? [e.touches[0].clientX,e.touches[0].clientY] : null;
  }, {passive:true});
  roster.addEventListener('touchcancel', () => { touchStart = null; }, {passive:true});
  roster.addEventListener('touchend', e => {
    if (!touchStart || !motion || !narrow.matches) return;
    const dx = e.changedTouches[0].clientX - touchStart[0];
    const dy = e.changedTouches[0].clientY - touchStart[1];
    touchStart = null;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.5) scrollTeam(current + (dx > 0 ? 1 : -1));
  }, {passive:true});

  function updateNavigation(y) {
    const point = y + Math.min(innerHeight * .37, 260);
    let id = 'home';
    for (const section of sections) if (positions[section.id] <= point) id = section.id;
    if (Math.ceil(y + innerHeight) >= document.documentElement.scrollHeight - 3) id = 'contact';
    if (lastSection === id) return;
    lastSection = id;
    navLinks.forEach(a => {
      if (a.hash === '#' + id) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
  }
  function paintHero(p) {
    if (p === heroProgress) return;
    heroProgress = p;
    const fade = smooth((p - .09) / .86);
    const copyFade = smooth((p - .05) / .77);
    heroArt.dataset.departing = String(p > .2);
    metal.style.filter = fade ? 'blur('+(fade*17).toFixed(2)+'px)' : '';
    metal.style.opacity = String(1-fade);
    heroCopy.style.opacity = String(1-copyFade);
    heroCopy.style.filter = copyFade ? 'blur('+(copyFade*9).toFixed(2)+'px)' : '';
    heroFoot.style.opacity = String(1-smooth(p/.48));
    heroFoot.inert = motion && p > .54;
    heroCopy.inert = motion && p > .85;
  }
  function paintArrival(section, y) {
    const top = positions[section.id] - y;
    const blur = 1 - smooth((innerHeight * .99 - top)/(innerHeight * .45));
    const value = (blur*11).toFixed(2)+'px';
    if(section.style.getPropertyValue('--arrival-blur') !== value) section.style.setProperty('--arrival-blur',value);
  }
  function paintTeam(p) {
    if (p === teamProgress) return;
    teamProgress = p;
    const mobile = narrow.matches;
    let sequence = 0;
    for (let i=1;i<stops.length;i++) sequence += smooth((p-stops[i]+.10)/.10);
    const active = limited(Math.round(sequence), 0, cards.length - 1);
    current = active;
    rail.style.transform = mobile ? 'translateX('+(sequence*100).toFixed(3)+'%)' : '';
    cards.forEach((card, i) => {
      const enter = i===0 ? 1 : smooth((p-stops[i]+.10)/.10);
      const exit = smooth((p - .82 - i*.026)/.105);
      const opacity = mobile ? (1-exit) : enter*(1-exit);
      card.style.opacity = opacity.toFixed(3);
      const softness = Math.max(1-enter,exit)*12;
      card.style.filter = softness > .02 ? 'blur('+softness.toFixed(2)+'px)' : '';
      const x = (1-enter)*(mobile?0:57) - exit*(mobile?22:50);
      card.style.transform = 'translate3d('+x.toFixed(1)+'px,'+((1-enter)*9-exit*6).toFixed(1)+'px,0)';
      card.inert = (mobile ? i !== active : enter < .28) || exit > .87;
    });
    jumps.forEach((button,i) => button.setAttribute('aria-pressed',String(i===active)));
    previous.disabled = active === 0;
    next.disabled = active === cards.length-1;
    count.textContent = numerals.format(active+1);
  }
  function render() {
    scheduled = false;
    const y = window.scrollY;
    updateNavigation(y);
    if (!motion) return;
    paintHero(limited((y-positions.home)/positions.heroDistance));
    paintTeam(limited((y-positions.team)/positions.teamDistance));
    paintArrival(about,y);paintArrival(contact,y);
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(render);
  }
  function allowMotion() {
    const heightFits = innerHeight >= (narrow.matches ? 610 : 565);
    const enabled = choice ? choice === 'full' : !preference.matches;
    const wasTeam = lastSection==='team';
    motion = enabled && heightFits;
    root.classList.toggle('motion',motion);
    motionButton.setAttribute('aria-pressed',String(!enabled));
    find('span',motionButton).textContent = enabled ? 'تخفيف الحركة' : 'تفعيل الحركة';
    if (!motion) {
      paintHero(0);
      [metal,heroCopy,heroFoot,rail,...cards].forEach(el => {
        el.style.opacity='';el.style.transform='';el.style.filter='';el.inert=false;
      });
      [about,contact].forEach(el=>el.style.removeProperty('--arrival-blur'));
      heroArt.dispatchEvent(new Event('firm-pose'));
      heroArt.style.removeProperty('--yaw');heroArt.style.removeProperty('--pitch');
      heroProgress = teamProgress = -1;
    }
    refreshMetrics();
    if (wasTeam && !dialog.open) find('#team').scrollIntoView({block:'start',behavior:'instant'});
  }
  motionButton.addEventListener('click', () => {
    choice = motionButton.getAttribute('aria-pressed') === 'true' ? 'full' : 'reduced';
    try { localStorage.setItem('alkhaleel-motion',choice); } catch {}
    allowMotion();
  });
  preference.addEventListener('change', allowMotion);
  let sizeBand = '';
  function dimensions() {
    const band = narrow.matches + '/' + (innerHeight >= (narrow.matches ? 610 : 565));
    if (sizeBand !== band) {
      sizeBand = band; closeMenu(); allowMotion();
    } else refreshMetrics();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const target = document.getElementById(a.hash.slice(1));
    if (!target) return;
    e.preventDefault(); closeMenu();
    if (location.hash !== a.hash) history.pushState(null,'',a.hash);
    target.scrollIntoView({block:'start',behavior:motion?'smooth':'instant'});
    if(a.classList.contains('skip')) {
      const heading = find('h2',target); heading.tabIndex = -1; heading.focus({preventScroll:true});
    }
  });
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',dimensions,{passive:true});
  new ResizeObserver(refreshMetrics).observe(find('.about-layout'));
  if (document.fonts) document.fonts.ready.then(refreshMetrics);
  heroArt.addEventListener('pointermove', e => {
    if (!motion || coarse.matches || heroProgress>.25) return;
    const r=heroArt.getBoundingClientRect();
    const x=limited((e.clientX-r.left)/r.width)*2-1;
    const y=limited((e.clientY-r.top)/r.height)*2-1;
    heroArt.style.setProperty('--yaw',(x*3.2).toFixed(2)+'deg');
    heroArt.style.setProperty('--pitch',(-y*1.6).toFixed(2)+'deg');
  });
  heroArt.addEventListener('pointerleave', () => {
    heroArt.style.removeProperty('--yaw');heroArt.style.removeProperty('--pitch');
  });

  function openProfile(card, trigger) {
    find('#dialog-name').textContent = find('h3',card).textContent;
    find('#dialog-role').textContent = find('.role',card).textContent;
    const links = all('.card-phone',card).map(a => {
      const item=a.cloneNode(true);item.className='call-line';return item;
    });
    find('#dialog-phones').replaceChildren(...links);
    returnedFocus=trigger;
    dialog.showModal();find('.dialog-close').focus();
  }
  all('.profile-link').forEach(button => button.addEventListener('click', () => openProfile(button.closest('article'), button)));
  find('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click',e => { if(e.target===dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if(returnedFocus?.isConnected) returnedFocus.focus({preventScroll:true}); });
  const mapButtons = all('[data-map-mode]');
  mapButtons.forEach(button => button.addEventListener('click', () => {
    const showSatellite = button.dataset.mapMode === 'satellite';
    find('.map-drawing').hidden = showSatellite;
    find('.satellite').hidden = !showSatellite;
    const frame = find('.satellite iframe');
    if(showSatellite && !frame.hasAttribute('src')) frame.src=frame.dataset.src;
    mapButtons.forEach(b => b.setAttribute('aria-pressed',String(b===button)));
  }));

  async function loadPortraits() {
    try {
      const response = await fetch('./assets/portraits/index.json');
      if (!response.ok) return;
      const photos = await response.json();
      cards.forEach(card => {
        const file = photos[card.dataset.key];
        if (typeof file !== 'string' || !/^[a-z0-9_-]+\.(webp|png|avif|jpe?g)$/i.test(file)) return;
        const img = new Image();
        img.alt = 'المحامي ' + find('h3',card).textContent;
        img.decoding='async'; img.loading='lazy';
        img.addEventListener('load',() => find('.portrait',card).classList.add('has-photo'),{once:true});
        img.addEventListener('error',() => img.remove(),{once:true});
        img.src = './assets/portraits/'+file;
        find('.portrait',card).append(img);
      });
    } catch { /* the monograms remain usable offline */ }
  }
  root.classList.add('js');
  dimensions();
  if (location.hash && document.getElementById(location.hash.slice(1))) {
    requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'}));
  }
  loadPortraits();
})();
