"use strict";

const sections = [...document.querySelectorAll("main > section")];
const dots = [...document.querySelectorAll(".scene-nav a")];
const navigation = document.querySelector(".scene-nav");
const team = document.querySelector("#team");
const stage = team.querySelector(".team-stage");
const roster = team.querySelector(".roster");
const lawyers = [...roster.querySelectorAll(".lawyer")];
const veil = document.querySelector(".transition-veil");
const compact = matchMedia("(max-width: 1000px)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const reduceHeight = matchMedia("(max-height: 330px)");
const starts = [.004, .225, .45, .675];
const clamp = value => Math.max(0, Math.min(1, value));

let offsets = [];
let runway = 1;
let portraitStep = 0;
let camera = 0;
let lastPose = -1;
let blurOpacity = 0;
let frame = 0;
let lastFrame = 0;
let lastScrollTime = -10000;
let current = -1;
let jumping = false;
let navigationNumber = 0;
let viewTransition;
let veilAnimation;

function easeBetween(value, from, to) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function updateRoster(progress) {
  let members = 1;
  const slide = starts.slice(1).reduce((sum,start) => sum + easeBetween(progress, start - .045, start + .053), 0);
  lawyers.forEach((lawyer, i) => {
    const start = starts[i];
    const reveal = easeBetween(progress, start, start + (i === 0 ? .07 : .095));
    const exitStart = compact.matches ? .915 : .845 + .028 * (lawyers.length - 1 - i);
    const exit = easeBetween(progress, exitStart, Math.min(1,exitStart + .072));
    const visible = reveal * (1 - exit);
    const arriving = 1 - reveal;
    if (i > 0) members += visible;
    const drift = compact.matches ? Math.min(64, portraitStep * .16) : portraitStep * .46;
    const defocus = Math.max(arriving * 12, exit * 9);
    lawyer.style.setProperty("--visible", visible.toFixed(3));
    lawyer.style.setProperty("--portrait-x", ((exit - arriving) * drift).toFixed(2) + "px");
    lawyer.style.setProperty("--portrait-y", (arriving * 39 - exit * 20).toFixed(2) + "px");
    lawyer.style.setProperty("--turn", ((arriving - exit) * 17).toFixed(2) + "deg");
    lawyer.style.setProperty("--portrait-scale", (1 - arriving * .105 - exit * .065).toFixed(4));
    lawyer.style.setProperty("--portrait-filter", defocus > .08 && visible > .002 ? "blur(" + defocus.toFixed(1) + "px)" : "none");
    lawyer.style.setProperty("--paper-rise", ((arriving + exit) * 19).toFixed(2) + "%");
    lawyer.style.setProperty("--caption", (easeBetween(reveal, .38, .91) * (1 - easeBetween(exit, 0, .75))).toFixed(3));
    lawyer.style.setProperty("--caption-y", ((arriving + exit) * 20).toFixed(2) + "px");
    lawyer.inert = visible < .5 || (compact.matches && Math.abs(slide - i) > .52);
  });
  // Center the lawyers already on stage. Each newcomer makes space from the left.
  const groupX = -(lawyers.length - members) * portraitStep / 2;
  roster.style.setProperty("--group-x", groupX.toFixed(2) + "px");
  roster.style.setProperty("--rail-x", (slide * 100).toFixed(2) + "%");
  stage.style.setProperty("--folio-scale", (1 + .55 * (1 - easeBetween(members, 1, 2))).toFixed(3));
  stage.style.setProperty("--gallery-progress", easeBetween(progress, 0, .77).toFixed(3));
  stage.style.setProperty("--light-x", (17 * Math.sin((progress + .08) * Math.PI * 2)).toFixed(2) + "%");
  stage.style.setProperty("--mark-x", ((.47 - progress) * Math.min(innerWidth * .19, 275)).toFixed(2) + "px");
  stage.style.setProperty("--mark-opacity", (.058 + .10 * (1 - easeBetween(progress, .02, .18))).toFixed(3));
}

function updatePageMotion(y, height) {
  const leaveHome = easeBetween(y / Math.max(1,offsets[1]), .04, .91);
  sections[0].style.setProperty("--home-y", (leaveHome * height * .15).toFixed(1) + "px");
  sections[0].style.setProperty("--home-scale", (1 - leaveHome * .074).toFixed(4));
  const enterAbout = easeBetween((offsets[1] - y) / height, 0, 1);
  sections[1].style.setProperty("--image-y", (enterAbout * 4).toFixed(2) + "%");
  sections[1].style.setProperty("--image-scale", (1 + enterAbout * .1).toFixed(3));
  const enterContact = easeBetween((offsets[3] - y) / height, 0, .93);
  sections[3].style.setProperty("--contact-y", (enterContact * Math.min(76, height * .09)).toFixed(1) + "px");
}

function render(now = performance.now()) {
  frame = 0;
  const y = window.scrollY;
  const height = Math.max(1,window.innerHeight);
  const line = y + height * .48;
  let index = 0;
  for (let i = 1; i < offsets.length; i++) {
    if (line >= offsets[i]) index = i;
  }
  if (index !== current) {
    current = index;
    dots.forEach((dot, i) => {
      if (i === index) dot.setAttribute("aria-current", "location");
      else dot.removeAttribute("aria-current");
    });
    const dark = index === 1 || index === 3;
    navigation.classList.toggle("on-dark", dark);
    document.querySelector('meta[name="theme-color"]').content = dark ? "#10283e" : "#fbf8f0";
    document.querySelector(".shine").style.animationPlayState = index === 0 ? "running" : "paused";
  }
  if (!document.documentElement.classList.contains("has-motion")) return;
  const dt = Math.min(64, Math.max(8,now - lastFrame));
  lastFrame = now;
  const target = clamp((y - offsets[2]) / runway);
  const difference = target - camera;
  // A short time-based catch-up keeps trackpads and coarse mouse wheels consistent.
  if (Math.abs(difference) < .00025 || jumping || y < offsets[2] - height || y > offsets[3]) camera = target;
  else camera += difference * (1 - Math.exp(-dt / 66));
  if (camera !== lastPose) {
    updateRoster(camera);
    lastPose = camera;
  }
  updatePageMotion(y, height);
  if (jumping) return;
  const distance = Math.min(...offsets.slice(1).map(top => Math.abs(top - line)));
  const boundary = 1 - easeBetween(distance, 0, height * .43);
  let rackFocus = 0;
  if (index === 2) {
    for (const start of starts) {
      const t = clamp((camera - start) / .102);
      rackFocus = Math.max(rackFocus, Math.sin(t * Math.PI) * .34);
    }
  }
  const idle = Math.max(0, now - lastScrollTime - 80);
  const wanted = Math.max(boundary * .97, rackFocus) * Math.exp(-idle / 95);
  blurOpacity += (wanted - blurOpacity) * (1 - Math.exp(-dt / (wanted > blurOpacity ? 35 : 85)));
  if (blurOpacity < .003) blurOpacity = 0;
  veil.style.opacity = blurOpacity.toFixed(3);
  veil.style.setProperty("--glint", ((line / height % 1 - .5) * 40).toFixed(1) + "%");
  if (camera !== target || blurOpacity > 0 || wanted > .003) scheduleRender();
}

function scheduleRender() {
  if (!frame) frame = requestAnimationFrame(render);
}

function measure() {
  offsets = sections.map(section => section.getBoundingClientRect().top + window.scrollY);
  runway = Math.max(1, team.offsetHeight - stage.offsetHeight);
  const gap = parseFloat(getComputedStyle(roster).columnGap) || 0;
  portraitStep = compact.matches ? roster.clientWidth : (roster.clientWidth + gap) / lawyers.length;
  lastPose = -1;
  scheduleRender();
}

function configureLayout() {
  const motion = !reduceMotion.matches && !reduceHeight.matches;
  document.documentElement.classList.toggle("has-motion", motion);
  if (!motion) {
    veil.style.opacity = 0;
    for (const lawyer of lawyers) lawyer.inert = false;
  }
  measure();
}

function placeAt(target, focus) {
  const inset = target === team && document.documentElement.classList.contains("has-motion") ? .09 * runway : 0;
  window.scrollTo({top: target.getBoundingClientRect().top + window.scrollY + inset, behavior: "instant"});
  if (focus) {
    if (target !== team) target.tabIndex = -1;
    target.focus({preventScroll: true});
  }
  camera = clamp((window.scrollY - offsets[2]) / runway);
  lastPose = -1;
  render();
}

async function goToScene(id, push = false, focus = false) {
  const target = sections.find(section => section.id === id);
  if (!target) return;
  const number = ++navigationNumber;
  viewTransition?.skipTransition();
  veilAnimation?.cancel();
  if (push && location.hash !== "#" + id) history.pushState(null, "", "#" + id);
  document.documentElement.dataset.travel = target.getBoundingClientRect().top < 0 ? "up" : "down";
  const change = () => { if (number === navigationNumber) placeAt(target, focus); };
  if (!document.documentElement.classList.contains("has-motion") || Math.abs(target.getBoundingClientRect().top) < 4) {
    jumping = false;
    change();
    return;
  }
  jumping = true;
  blurOpacity = 0;
  veil.style.opacity = 0;
  try {
    if (document.startViewTransition) {
      viewTransition = document.startViewTransition(change);
      await viewTransition.finished;
    } else if (veil.animate) {
      veilAnimation = veil.animate([{opacity: 0}, {opacity: 1}], {duration: 270, easing: "ease-in", fill: "both"});
      await veilAnimation.finished;
      change();
      if (number !== navigationNumber) return;
      veilAnimation.cancel();
      veilAnimation = veil.animate([{opacity: 1}, {opacity: 0}], {duration: 530, easing: "ease-out", fill: "both"});
      await veilAnimation.finished;
    } else change();
  } catch {
    if (number === navigationNumber) change();
  } finally {
    if (number === navigationNumber) {
      jumping = false;
      veilAnimation?.cancel();
      viewTransition = veilAnimation = undefined;
      lastScrollTime = -10000;
      scheduleRender();
    }
  }
}

for (const dot of dots) {
  dot.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goToScene(dot.hash.slice(1), true, event.detail === 0);
  });
}
function visitHash(initial = false) {
  const id = location.hash.slice(1);
  const i = lawyers.findIndex(lawyer => lawyer.id === id);
  if (i >= 0) {
    if (document.documentElement.classList.contains("has-motion")) goToLawyer(i, null, true);
    else lawyers[i].scrollIntoView({block: "center", behavior: "instant"});
  } else if (!initial) goToScene(id || "home");
  else if (id === "team") placeAt(team, false);
}
window.addEventListener("hashchange", () => visitHash());
window.addEventListener("scroll", () => { lastScrollTime = performance.now(); scheduleRender(); }, {passive: true});
window.addEventListener("resize", measure, {passive: true});
for (const query of [compact,reduceMotion,reduceHeight]) query.addEventListener("change", configureLayout);
new ResizeObserver(measure).observe(document.querySelector("main"));
configureLayout();
document.fonts.ready.then(() => { measure(); if (location.hash) visitHash(true); });

function goToLawyer(i, focus, immediate = false) {
  if (i < 0 || i >= lawyers.length) return;
  const progress = starts[i] + .122;
  window.scrollTo({top: offsets[2] + progress * runway, behavior: focus || immediate ? "instant" : "smooth"});
  if (focus || immediate) {
    camera = progress;
    updateRoster(progress);
  }
  if (focus) {
    const links = lawyers[i].querySelectorAll("a");
    links[focus === "last" ? links.length - 1 : 0].focus({preventScroll: true});
  }
}

function nearestLawyer() {
  let i = 0;
  for (let j = 1; j < starts.length; j++) if (camera >= starts[j] + .02) i = j;
  return i;
}

document.addEventListener("keydown", event => {
  if (!document.documentElement.classList.contains("has-motion") || document.querySelector("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey) return;
  const focused = document.activeElement;
  const item = focused?.closest(".lawyer");
  if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && (item || focused === team || (focused === document.body && current === 2))) {
    event.preventDefault();
    const i = item ? lawyers.indexOf(item) : nearestLawyer();
    goToLawyer(Math.max(0, Math.min(lawyers.length - 1, i + (event.key === "ArrowLeft" ? 1 : -1))), "first");
    return;
  }
  if (event.key !== "Tab") return;
  if (focused === team && !event.shiftKey) {
    event.preventDefault();
    goToLawyer(0, "first");
    return;
  }
  if (!item) return;
  const i = lawyers.indexOf(item);
  const links = item.querySelectorAll("a");
  const next = i + (event.shiftKey ? -1 : 1);
  if (focused === links[event.shiftKey ? 0 : links.length - 1] && lawyers[next]?.inert) {
    event.preventDefault();
    goToLawyer(next, event.shiftKey ? "last" : "first");
  }
});

let swipe;
let swallowClickUntil = 0;
roster.addEventListener("pointerdown", event => {
  if (!compact.matches || !document.documentElement.classList.contains("has-motion") || !event.isPrimary || event.pointerType === "mouse") return;
  swipe = {id: event.pointerId, x: event.clientX, y: event.clientY};
});
roster.addEventListener("pointercancel", () => { swipe = undefined; });
roster.addEventListener("pointerup", event => {
  if (!swipe || event.pointerId !== swipe.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = undefined;
  if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  swallowClickUntil = performance.now() + 320;
  goToLawyer(nearestLawyer() + Math.sign(dx));
});
roster.addEventListener("click", event => {
  if (performance.now() < swallowClickUntil) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

// Swap only the emblem; each file is the original vector drawing.
const markSwitch = document.querySelector(".mark-switch");
const emblem = document.querySelector(".emblem");
const logo = emblem.querySelector("img");
markSwitch.hidden = false;
markSwitch.addEventListener("click", () => {
  const showArcs = emblem.dataset.mark === "complete";
  const next = showArcs ? "arcs" : "complete";
  const other = showArcs ? "complete" : "arcs";
  emblem.dataset.mark = next;
  logo.src = "./assets/emblem/" + next + ".svg";
  logo.alt = showArcs ? "شعار الأقواس الذهبية الثلاثة" : "شعار شركة دار الخليل، السيف والميزان والأقواس الذهبية";
  markSwitch.querySelector("img").src = "./assets/emblem/" + other + ".svg";
  const label = showArcs ? "عرض شعار الشركة الكامل" : "عرض شعار الأقواس الثلاثة";
  markSwitch.title = label;
  markSwitch.setAttribute("aria-label", label);
  markSwitch.setAttribute("aria-pressed", String(showArcs));
});

// The approved stationery is the fallback until a portrait is supplied.
async function loadPortraits() {
  try {
    const response = await fetch("./assets/portraits/index.json");
    if (!response.ok) return;
    const manifest = await response.json();
    for (const lawyer of lawyers) {
      const filename = manifest[lawyer.dataset.lawyer];
      const portrait = lawyer.querySelector(".portrait");
      const existing = portrait.querySelector(".portrait-photo");
      if (!filename || !/^[\p{L}\p{N}_ .-]+\.(?:webp|png|jpe?g|avif)$/iu.test(filename)) {
        existing?.remove();
        portrait.classList.remove("has-photo");
        continue;
      }
      const src = "./assets/portraits/" + encodeURIComponent(filename);
      if (existing?.getAttribute("src") === src && existing.complete && existing.naturalWidth) continue;
      const img = new Image();
      img.className = "portrait-photo";
      img.alt = "";
      img.decoding = "async";
      img.onload = () => {
        existing?.remove();
        portrait.append(img);
        portrait.classList.add("has-photo");
      };
      img.onerror = () => {
        existing?.remove();
        portrait.classList.remove("has-photo");
      };
      img.src = src;
    }
  } catch {
    // The stationary portrait and all of the lawyer details work offline too.
  }
}
loadPortraits();

const dialog = document.querySelector("#card-dialog");
const front = document.querySelector("#card-front");
const dialogContact = dialog.querySelector(".dialog-contact");
for (const lawyer of lawyers) {
  const link = lawyer.querySelector(".business-card");
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal) return;
    event.preventDefault();
    const name = lawyer.querySelector(".name").textContent;
    document.querySelector("#card-name").textContent = name;
    front.src = link.href;
    front.alt = "الوجه المعتمد لبطاقة المحامي " + name;
    dialogContact.replaceChildren(...[...lawyer.querySelectorAll(".lawyer-phones a")].map(a => a.cloneNode(true)));
    if (lawyer.dataset.lawyer === "ali") {
      const changeNumber = document.createElement("button");
      changeNumber.type = "button";
      changeNumber.textContent = "بطاقة الرقم الثاني";
      changeNumber.setAttribute("aria-pressed", "false");
      changeNumber.addEventListener("click", () => {
        const second = changeNumber.getAttribute("aria-pressed") === "false";
        front.src = second ? "./assets/cards/ali-second.svg" : link.href;
        changeNumber.setAttribute("aria-pressed", String(second));
        changeNumber.textContent = second ? "بطاقة الرقم الأول" : "بطاقة الرقم الثاني";
      });
      dialogContact.append(changeNumber);
    }
    dialog.showModal();
    dialog.querySelector(".close-card").focus({preventScroll: true});
  });
}
dialog.querySelector(".close-card").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", e => {
  if (e.target === dialog) dialog.close();
});

const aerial = document.querySelector(".aerial");
aerial.addEventListener("toggle", () => {
  const frame = aerial.querySelector("iframe");
  if (aerial.open && !frame.hasAttribute("src")) frame.src = frame.dataset.src;
});
