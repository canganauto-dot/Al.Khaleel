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
let lastExit = -1;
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

function updateRoster(progress, departure = 0) {
  let members = 1;
  const slide = starts.slice(1).reduce((sum,start) => sum + easeBetween(progress, start - .045, start + .053), 0);
  lawyers.forEach((lawyer, i) => {
    const start = starts[i];
    const reveal = easeBetween(progress, start, start + (i === 0 ? .07 : .095));
    const exitStart = .05 + .052 * (lawyers.length - 1 - i);
    const exit = easeBetween(departure, exitStart, exitStart + .67);
    const visible = reveal * (1 - exit);
    const arriving = 1 - reveal;
    if (i > 0) members += visible;
    const drift = compact.matches ? Math.min(64, portraitStep * .16) : portraitStep * .46;
    const defocus = Math.max(arriving * 12, exit * 9);
    lawyer.style.setProperty("--visible", visible.toFixed(3));
    lawyer.style.setProperty("--portrait-x", ((exit - arriving) * drift).toFixed(2) + "px");
    lawyer.style.setProperty("--portrait-y", (arriving * 39 - exit * 20).toFixed(2) + "px");
    lawyer.style.setProperty("--portrait-filter", defocus > .08 && visible > .002 ? "blur(" + defocus.toFixed(1) + "px)" : "none");
    lawyer.style.setProperty("--paper-rise", ((arriving + exit) * 19).toFixed(2) + "%");
    lawyer.inert = visible < .5 || (compact.matches && Math.abs(slide - i) > .52);
  });
  // Center the lawyers already on stage. Each newcomer makes space from the left.
  const groupX = -(lawyers.length - members) * portraitStep / 2;
  roster.style.setProperty("--group-x", groupX.toFixed(2) + "px");
  roster.style.setProperty("--rail-x", (slide * 100).toFixed(2) + "%");
  stage.style.setProperty("--gallery-progress", easeBetween(progress, 0, .77).toFixed(3));
  stage.style.setProperty("--light-x", (17 * Math.sin((progress + .08) * Math.PI * 2)).toFixed(2) + "%");
}

// Both sheets share the viewport during a handoff. The page itself keeps its native scroll.
const sheets = sections.map(section => section.querySelector(".chapter-surface"));
const aperture = document.querySelector("#aperture-path");
const supportedAperture = CSS.supports("clip-path", "url(#chapter-aperture)");
const landingPose = .096;
let transitionTo = -1;
let sheetHeights = [];
let pageWidth = 0;

function resetPassage() {
  if (transitionTo < 1) return;
  for (const sheet of [sheets[transitionTo - 1], sheets[transitionTo]]) {
    sheet.classList.remove("is-entering", "is-leaving");
    sheet.style.removeProperty("--sheet-y");
    sheet.style.removeProperty("--sheet-shade");
  }
  transitionTo = -1;
}

function drawAperture(progress, height, sheetHeight, horizontal) {
  const paths = [];
  const lag = compact.matches ? .062 : .102;
  for (let band = 0; band < 3; band++) {
    const delay = lag * (horizontal ? band : 2 - band);
    const open = easeBetween(progress, .035 + delay, .735 + delay);
    const wave = Math.sin(Math.PI * open);
    if (horizontal) {
      // Three horizontal ribbons expose the team from the reading edge on the right.
      const y = band * height / 3 - 1;
      const end = band === 2 ? sheetHeight + 1 : (band + 1) * height / 3 + 1;
      const x = pageWidth * (1.055 - 1.11 * open);
      const curve = pageWidth * .064 * wave;
      paths.push(`M ${x + curve} ${y} Q ${x - curve} ${(y + end) / 2} ${x} ${end} H ${pageWidth + 1} V ${y} Z`);
    } else {
      const x = band * pageWidth / 3 - 1;
      const end = (band + 1) * pageWidth / 3 + 1;
      const y = height * (1.06 - 1.12 * open);
      const curve = height * .067 * wave;
      paths.push(`M ${x} ${y + curve} Q ${(x + end) / 2} ${y + curve} ${end} ${y - curve} V ${sheetHeight + 1} H ${x} Z`);
    }
  }
  aperture.setAttribute("d", paths.join(" "));
}

function updatePassage(y, height, index) {
  const next = offsets.findIndex((top, i) => i > 0 && y > top - height && y < top);
  if (next !== transitionTo) {
    resetPassage();
    if (next > 0 && supportedAperture) {
      transitionTo = next;
      sheets[next - 1].classList.add("is-leaving");
      sheets[next].classList.add("is-entering");
    }
  }
  let route = index;
  let strength = 0;
  if (transitionTo > 0) {
    const incomingTop = offsets[next] - y;
    const progress = clamp(1 - incomingTop / height);
    sheets[next - 1].style.setProperty("--sheet-y", (height - incomingTop).toFixed(2) + "px");
    sheets[next - 1].style.setProperty("--sheet-shade", (.15 * easeBetween(progress, 0, .88)).toFixed(3));
    sheets[next].style.setProperty("--sheet-y", -incomingTop.toFixed(2) + "px");
    drawAperture(progress, height, sheetHeights[next], next === 2);
    route = next - 1 + easeBetween(progress, .06, .93);
    strength = Math.sin(progress * Math.PI);
  }
  navigation.style.setProperty("--route", (route * 25).toFixed(2) + "%");
  const heroExit = easeBetween(y / height, 0, 1);
  sections[0].style.setProperty("--home-scale", (1 - heroExit * .095).toFixed(3));
  const aboutReveal = clamp((y + height - offsets[1]) / height);
  sections[1].style.setProperty("--image-scale", (1.135 - .135 * aboutReveal).toFixed(3));
  const contactReveal = easeBetween((y + height - offsets[3]) / height, .04, .97);
  sections[3].style.setProperty("--map-scale", (1.23 - .23 * contactReveal).toFixed(3));
  sections[3].style.setProperty("--contact-y", ((1 - contactReveal) * height * .065).toFixed(2) + "px");
  return strength;
}

function galleryPosition(y, height) {
  if (y < offsets[2]) return landingPose * easeBetween((y + height - offsets[2]) / height, .40, .98);
  return landingPose + (1 - landingPose) * clamp((y - offsets[2]) / runway);
}

function render(now = performance.now()) {
  frame = 0;
  const y = window.scrollY;
  const height = Math.max(1, Math.min(window.innerHeight, stage.offsetHeight));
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
  const target = galleryPosition(y, height);
  const departure = clamp((y + height - offsets[3]) / height);
  const difference = target - camera;
  // A short time-based catch-up keeps trackpads and coarse mouse wheels consistent.
  if (Math.abs(difference) < .00025 || jumping || y < offsets[2] - height || y > offsets[3]) camera = target;
  else camera += difference * (1 - Math.exp(-dt / 66));
  if (camera !== lastPose || departure !== lastExit) {
    updateRoster(camera, departure);
    lastPose = camera;
    lastExit = departure;
  }
  const boundary = updatePassage(y, height, index);
  if (jumping) return;
  let rackFocus = 0;
  if (index === 2) {
    for (const start of starts) {
      const t = clamp((camera - start) / .102);
      rackFocus = Math.max(rackFocus, Math.sin(t * Math.PI) * .34);
    }
  }
  const idle = Math.max(0, now - lastScrollTime - 80);
  const wanted = Math.max(boundary * .235, rackFocus * .55) * Math.exp(-idle / 95);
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
  sheetHeights = sheets.map(sheet => sheet.offsetHeight);
  pageWidth = document.documentElement.clientWidth;
  const gap = parseFloat(getComputedStyle(roster).columnGap) || 0;
  portraitStep = compact.matches ? roster.clientWidth : (roster.clientWidth + gap) / lawyers.length;
  lastPose = -1;
  scheduleRender();
}

function configureLayout() {
  const motion = !reduceMotion.matches && !reduceHeight.matches;
  document.documentElement.classList.toggle("has-motion", motion);
  if (!motion) {
    resetPassage();
    veil.style.opacity = 0;
    for (const lawyer of lawyers) lawyer.inert = false;
  }
  measure();
}

function placeAt(target, focus) {
  window.scrollTo({top: offsets[sections.indexOf(target)], behavior: "instant"});
  if (focus) {
    if (target !== team) target.tabIndex = -1;
    target.focus({preventScroll: true});
  }
  camera = galleryPosition(window.scrollY, Math.min(window.innerHeight, stage.offsetHeight));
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
navigation.addEventListener("keydown", event => {
  const i = dots.indexOf(event.target);
  if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const destinations = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: dots.length - 1};
  if (!(event.key in destinations)) return;
  event.preventDefault();
  const dot = dots[Math.min(dots.length - 1, Math.max(0, destinations[event.key]))];
  dot.focus({preventScroll: true});
  goToScene(dot.hash.slice(1), true);
});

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
  const distance = clamp((progress - landingPose) / (1 - landingPose)) * runway;
  window.scrollTo({top: offsets[2] + distance, behavior: focus || immediate ? "instant" : "smooth"});
  if (focus || immediate) {
    camera = progress;
    updateRoster(progress);
  }
  if (focus) {
    lawyers[i].querySelector(".business-card").focus({preventScroll: true});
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
  if (focused === team.querySelector(".watermark-switch") && !event.shiftKey) {
    event.preventDefault();
    goToLawyer(0, "first");
    return;
  }
  if (!item) return;
  const i = lawyers.indexOf(item);
  const next = i + (event.shiftKey ? -1 : 1);
  if (focused === item.querySelector(".business-card") && lawyers[next]?.inert) {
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

// Portraits sit between the permanent brand mark and the original printed card.
async function loadPortraits() {
  try {
    const response = await fetch("./assets/portraits/index.json");
    if (!response.ok) return;
    const manifest = await response.json();
    for (const lawyer of lawyers) {
      const filename = manifest[lawyer.dataset.lawyer];
      const portrait = lawyer.querySelector(".portrait");
      const crop = portrait.querySelector(".portrait-frame");
      const existing = crop.querySelector(".portrait-photo");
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
        crop.append(img);
        portrait.classList.add("has-photo");
      };
      img.onerror = () => {
        existing?.remove();
        portrait.classList.remove("has-photo");
      };
      img.src = src;
    }
  } catch {
    // The inline portrait and the original card links still work if the manifest is unavailable.
  }
}
loadPortraits();

const markToggle = team.querySelector(".watermark-switch");
const markPreference = "dar-khalil.team-watermark";
function setTeamMarks(visible) {
  team.classList.toggle("marks-hidden", !visible);
  markToggle.setAttribute("aria-pressed", String(visible));
  markToggle.title = visible ? "إخفاء خلفية الأقواس" : "إظهار خلفية الأقواس";
}
let marksVisible = true;
try { marksVisible = localStorage.getItem(markPreference) !== "off"; } catch { /* Storage is optional. */ }
setTeamMarks(marksVisible);
markToggle.hidden = false;
markToggle.addEventListener("click", () => {
  const visible = markToggle.getAttribute("aria-pressed") !== "true";
  setTeamMarks(visible);
  try { localStorage.setItem(markPreference, visible ? "on" : "off"); } catch { /* The switch still works for this visit. */ }
});

const dialog = document.querySelector("#card-dialog");
const front = document.querySelector("#card-front");
const variant = dialog.querySelector(".card-variant");
const faceSwitch = dialog.querySelector(".face-switch");
const addressLines = document.querySelector("#contact address").innerText.trim().split(/\n+/);
const companyName = [...document.querySelectorAll("#company-title > span")].map(span => span.textContent.trim()).join(" ");
const noticeTimers = new WeakMap();
let cardSource;
let flight;
let closingCard = false;

// Boxes in the original 856 × 539.8 print artwork, padded into the gaps between lines.
const printBoxes = {
  profession: [703, 24, 808, 86], staffProfession: [703, 44, 808, 107],
  directorName: [422, 86, 808, 186], deputyName: [360, 86, 808, 186], staffName: [345, 107, 808, 206],
  directorRole: [630, 186, 808, 248], deputyRole: [577, 186, 808, 248],
  phone: [436, 282, 808, 353], locality: [340, 362, 808, 416], street: [510, 416, 808, 482],
  company: [164, 406, 691, 499]
};
function printTarget(box, field, label, value, inEnvelope = false) {
  const [left, top, right, bottom] = printBoxes[box];
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ink-target";
  button.dataset.field = field;
  button.dataset.value = value;
  button.dataset.label = label;
  button.setAttribute("aria-label", "نسخ " + label + "، " + value);
  if (inEnvelope) button.tabIndex = -1; // Keyboard users open the full-size card, where every line is in the tab order.
  Object.assign(button.style, {
    left: left / 856 * 100 + "%", top: top / 539.8 * 100 + "%",
    width: (right - left) / 856 * 100 + "%", height: (bottom - top) / 539.8 * 100 + "%"
  });
  return button;
}
function frontTargets(container, member, phoneIndex = 0, inEnvelope = false) {
  const name = member.querySelector(".name").textContent;
  const role = member.querySelector(".role").textContent;
  const staff = role === "المحامي";
  const director = member.id === "ali";
  const phone = member.querySelectorAll(".lawyer-phones a")[phoneIndex].getAttribute("href").slice(4);
  const nameBox = staff ? "staffName" : director ? "directorName" : "deputyName";
  const area = (box, key, label, value) => printTarget(box, key, label, value, inEnvelope);
  const fields = [
    area(staff ? "staffProfession" : "profession", "profession", "اللقب", "المحامي"),
    area(nameBox, "name", "الاسم", name)
  ];
  if (!staff) fields.push(area(director ? "directorRole" : "deputyRole", "role", "المنصب", role));
  fields.push(
    area("phone", "phone", "رقم الهاتف", phone),
    area("locality", "locality", "الموقع", addressLines.slice(0, -1).join("، ")),
    area("street", "street", "تفاصيل العنوان", addressLines[addressLines.length - 1])
  );
  container.replaceChildren(...fields);
}
dialog.querySelector(".back-face .card-zones").append(printTarget("company", "company", "اسم الشركة", companyName));

function clearNotice(notice) {
  clearTimeout(noticeTimers.get(notice));
  notice.replaceChildren();
}
async function copyPrinted(event) {
  const target = event.target.closest(".ink-target");
  if (!target) return;
  const surface = event.currentTarget;
  const notice = surface === dialog ? dialog.querySelector(".copy-notice") : document.querySelector(".site-copy-notice");
  const value = target.dataset.value;
  let copied = false;
  try {
    await navigator.clipboard.writeText(value);
    copied = true;
  } catch {
    const text = document.createElement("textarea");
    text.className = "clipboard-fallback";
    text.value = value;
    text.readOnly = true;
    notice.append(text);
    text.select();
    try { copied = document.execCommand("copy"); } catch { /* Keep the selection available to the user below. */ }
    text.remove();
    target.focus({preventScroll:true});
  }
  if (!target.isConnected || (surface === dialog && !dialog.open)) return;
  clearNotice(notice);
  if (copied) {
    notice.textContent = "تم نسخ " + target.dataset.label;
    noticeTimers.set(notice,setTimeout(() => notice.replaceChildren(),1700));
  } else {
    const selection = document.createElement("input");
    selection.readOnly = true;
    selection.value = value;
    selection.setAttribute("aria-label", "النص المحدد للنسخ اليدوي");
    notice.append("اضغط مطولاً لنسخ النص المحدد ", selection);
    selection.focus({preventScroll:true});
    selection.select();
  }
}
roster.addEventListener("click",copyPrinted);
dialog.addEventListener("click",copyPrinted);

function setCardFace(back) {
  dialog.classList.toggle("show-back",back);
  faceSwitch.setAttribute("aria-pressed",String(back));
  faceSwitch.textContent = back ? "عرض الوجه" : "عرض الظهر";
}
faceSwitch.addEventListener("click", () => {
  cancelFlight();
  setCardFace(faceSwitch.getAttribute("aria-pressed") !== "true");
});
function chooseFront(secondary) {
  const link = cardSource.querySelector(".business-card");
  front.src = secondary ? "./assets/cards/ali-second.svg" : link.href;
  frontTargets(dialog.querySelector(".front-face .card-zones"),cardSource,secondary ? 1 : 0);
  variant.setAttribute("aria-pressed",String(secondary));
  variant.textContent = secondary ? "بطاقة الرقم الأول" : "بطاقة الرقم الثاني";
  clearNotice(dialog.querySelector(".copy-notice"));
  setCardFace(false);
}
variant.addEventListener("click", () => {
  cancelFlight();
  chooseFront(variant.getAttribute("aria-pressed") !== "true");
});

function cancelFlight() {
  if (!flight) return;
  flight.animation.cancel();
  flight.image.remove();
  flight = undefined;
  front.style.visibility = "";
}

function flyCard(back = false) {
  cancelFlight();
  if (!cardSource || reduceMotion.matches || !front.animate) return Promise.resolve();
  const origin = cardSource.querySelector(".folio-paper").getBoundingClientRect();
  const target = front.getBoundingClientRect();
  if (origin.width < 1 || target.width < 1 || origin.bottom < 0 || origin.top > innerHeight) return Promise.resolve();
  const image = new Image();
  image.alt = "";
  image.className = "card-flight";
  image.src = front.src;
  Object.assign(image.style,{left:target.left + "px",top:target.top + "px",width:target.width + "px",height:target.height + "px"});
  dialog.append(image);
  front.style.visibility = "hidden";
  const angle = getComputedStyle(cardSource.querySelector(".folio")).getPropertyValue("--folio-angle").trim() || "0deg";
  const from = {transform:`translate(${origin.left - target.left}px,${origin.top - target.top}px) scale(${origin.width / target.width},${origin.height / target.height}) rotate(${angle})`,opacity:.92};
  const to = {transform:"none",opacity:1};
  const animation = image.animate(back ? [to,from] : [from,to], {duration:back ? 290 : 560,easing:"cubic-bezier(.22,.75,.22,1)",fill:"both"});
  flight = {image,animation};
  return animation.finished.catch(() => {}).then(() => {
    if (flight?.image === image) cancelFlight();
  });
}

async function closeCard() {
  if (!dialog.open || closingCard) return;
  closingCard = true;
  await flyCard(true);
  dialog.close();
}

for (const member of lawyers) {
  frontTargets(member.querySelector(".card-zones"),member,0,true);
  const link = member.querySelector(".business-card");
  link.addEventListener("click",event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal) return;
    event.preventDefault();
    cardSource = member;
    const name = member.querySelector(".name").textContent;
    document.getElementById("card-name").textContent = "بطاقة المحامي " + name;
    front.alt = "وجه بطاقة المحامي " + name;
    variant.hidden = member.id !== "ali";
    chooseFront(false);
    closingCard = false;
    dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector(".close-card").focus({preventScroll:true});
    flyCard();
  });
}
dialog.querySelector(".close-card").addEventListener("click",closeCard);
dialog.addEventListener("cancel",event => { event.preventDefault(); closeCard(); });
dialog.addEventListener("click",event => { if (event.target === dialog) closeCard(); });
dialog.addEventListener("close",() => {
  cancelFlight();
  clearNotice(dialog.querySelector(".copy-notice"));
  closingCard = false;
  cardSource?.querySelector(".business-card").focus({preventScroll:true});
  cardSource = undefined;
});
