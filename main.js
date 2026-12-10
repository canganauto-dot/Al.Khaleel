"use strict";

const sections = [...document.querySelectorAll("main > section")];
const dots = [...document.querySelectorAll(".scene-nav a")];
const navigation = document.querySelector(".scene-nav");
const team = document.querySelector("#team");
const stage = team.querySelector(".team-stage");
const roster = team.querySelector(".roster");
const lawyers = [...roster.querySelectorAll(".lawyer")];
const veil = document.querySelector(".transition-veil");
const compact = matchMedia("(max-width: 760px)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const reduceHeight = matchMedia("(max-height: 330px)");
const starts = [.025, .25, .465, .68];
const clamp = value => Math.max(0, Math.min(1, value));

let offsets = [];
let runway = 0;
let frame = 0;
let current = -1;
let idleTimer = 0;
let scrolling = false;
let jumpEffect;
let jumpNumber = 0;

function easeBetween(value, from, to) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function updateRoster() {
  if (!document.documentElement.classList.contains("has-motion")) {
    for (const lawyer of lawyers) lawyer.inert = false;
    return;
  }
  const progress = clamp((window.scrollY - offsets[2]) / runway);
  const exit = easeBetween(progress, .9, 1);
  let slide = 0;
  if (compact.matches) {
    for (const start of starts.slice(1)) slide += easeBetween(progress, start - .045, start + .045);
    roster.style.setProperty("--rail-shift", (slide * 100).toFixed(2) + "%");
  }
  lawyers.forEach((lawyer, i) => {
    const entered = easeBetween(progress, starts[i], starts[i] + .075);
    const visible = entered * (1 - exit);
    lawyer.style.setProperty("--visibility", visible.toFixed(3));
    lawyer.style.setProperty("--offset-x", ((1 - entered) * 21 - exit * 21).toFixed(2) + "px");
    lawyer.style.setProperty("--offset-y", ((1 - visible) * 12).toFixed(2) + "px");
    lawyer.inert = visible < .35 || (compact.matches && Math.abs(slide - i) > .53);
  });
}

function render() {
  frame = 0;
  const line = window.scrollY + window.innerHeight * .48;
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
  updateRoster();
  if (jumpEffect || reduceMotion.matches) return;
  const transitionWidth = Math.max(1, window.innerHeight * .38);
  const distance = Math.min(...offsets.slice(1).map(top => Math.abs(top - line)));
  veil.style.opacity = scrolling ? (.93 * (1 - easeBetween(distance, 0, transitionWidth))).toFixed(3) : 0;
}

function scheduleRender() {
  if (!frame) frame = requestAnimationFrame(render);
}

function measure() {
  offsets = sections.map(section => section.getBoundingClientRect().top + window.scrollY);
  runway = Math.max(1, team.offsetHeight - stage.offsetHeight);
  scheduleRender();
}

function configureLayout() {
  document.documentElement.classList.toggle("has-motion", !reduceMotion.matches && !reduceHeight.matches);
  measure();
}

function onScroll() {
  scrolling = true;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { scrolling = false; scheduleRender(); }, 150);
  scheduleRender();
}

async function goToScene(id, push = false, focus = false) {
  const target = sections.find(section => section.id === id);
  if (!target) return;
  const number = ++jumpNumber;
  jumpEffect?.cancel();
  jumpEffect = undefined;
  if (push && location.hash !== "#" + id) history.pushState(null, "", "#" + id);
  const scrollToTarget = () => {
    window.scrollTo({top: target.getBoundingClientRect().top + window.scrollY, behavior: "instant"});
    if (focus) {
      target.tabIndex = -1;
      target.focus({preventScroll: true});
    }
    render();
  };
  if (reduceMotion.matches || !veil.animate || Math.abs(target.getBoundingClientRect().top) < 5) {
    scrollToTarget();
    return;
  }
  try {
    jumpEffect = veil.animate([{opacity: 0}, {opacity: 1}], {duration: 180, easing: "ease-in", fill: "both"});
    await jumpEffect.finished;
    if (number !== jumpNumber) return;
    scrollToTarget();
    jumpEffect.cancel();
    jumpEffect = veil.animate([{opacity: 1}, {opacity: 0}], {duration: 450, easing: "ease-out", fill: "both"});
    await jumpEffect.finished;
  } catch {
    // A second navigation takes over the current transition.
  } finally {
    if (number === jumpNumber) {
      jumpEffect?.cancel();
      jumpEffect = undefined;
      veil.style.opacity = 0;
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
window.addEventListener("hashchange", () => goToScene(location.hash.slice(1) || "home"));
window.addEventListener("scroll", onScroll, {passive: true});
window.addEventListener("resize", measure, {passive: true});
compact.addEventListener("change", configureLayout);
reduceMotion.addEventListener("change", configureLayout);
reduceHeight.addEventListener("change", configureLayout);
new ResizeObserver(measure).observe(document.querySelector("main"));
configureLayout();
document.fonts.ready.then(measure);

function focusLawyer(i, reverse) {
  window.scrollTo({top: offsets[2] + (starts[i] + .115) * runway, behavior: "instant"});
  render();
  const links = lawyers[i].querySelectorAll("a");
  links[reverse ? links.length - 1 : 0].focus({preventScroll: true});
}

// Tab also advances the scroll-driven sequence when a profile is still off screen.
document.addEventListener("keydown", event => {
  if (event.key !== "Tab" || !document.documentElement.classList.contains("has-motion") || document.querySelector("dialog[open]")) return;
  const focused = document.activeElement;
  if (focused === team && !event.shiftKey) {
    event.preventDefault();
    focusLawyer(0, false);
    return;
  }
  const item = focused?.closest(".lawyer");
  if (!item) return;
  const i = lawyers.indexOf(item);
  const links = item.querySelectorAll("a");
  const next = i + (event.shiftKey ? -1 : 1);
  const atEdge = focused === links[event.shiftKey ? 0 : links.length - 1];
  if (atEdge && lawyers[next]?.inert) {
    event.preventDefault();
    focusLawyer(next, event.shiftKey);
  }
});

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

// A missing optional portrait retains the letter already typeset in the page.
async function loadPortraits() {
  try {
    const response = await fetch("./assets/portraits/index.json");
    if (!response.ok) return;
    const manifest = await response.json();
    for (const lawyer of lawyers) {
      const filename = manifest[lawyer.dataset.lawyer];
      const portrait = lawyer.querySelector(".portrait");
      const existing = portrait.querySelector("img");
      if (!filename || !/^[\p{L}\p{N}_ .-]+\.(?:webp|png|jpe?g|avif)$/iu.test(filename)) {
        existing?.remove();
        portrait.classList.remove("has-photo");
        continue;
      }
      const src = "./assets/portraits/" + encodeURIComponent(filename);
      if (existing?.getAttribute("src") === src && existing.complete && existing.naturalWidth) continue;
      const img = new Image();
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
    const name = lawyer.querySelector("h3").textContent;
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
