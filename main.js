"use strict";

const sections = [...document.querySelectorAll("main > section")];
const navigation = document.querySelector(".scene-nav");
const dots = [...navigation.querySelectorAll("a")];
const team = document.getElementById("team");
const roster = team.querySelector(".roster");
const lawyers = [...roster.querySelectorAll(".lawyer")];
roster.style.setProperty("--member-count",lawyers.length);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 1000px)");
const root = document.documentElement;
const scenes = ["home", "about", ...lawyers.map(member => member.id), "contact"];
const teamStart = scenes.indexOf(lawyers[0].id);
const sectionFor = step => step >= teamStart && step < teamStart + lawyers.length ? team : document.getElementById(scenes[step]);
const stepFor = hash => hash === "team" ? teamStart : Math.max(0, scenes.indexOf(hash));
// Start every fresh visit on the logo. Keep history navigation within the visit.
history.scrollRestoration = "manual";
if (location.hash) history.replaceState(null, "", location.href.split("#")[0]);
let step = 0;
let movement;
let generation = 0;
let moving = false;
let pendingStep = null;
let motionStart = 0;
let swallowTapUntil = 0;
const now = () => performance.now();

function displayTeam(index) {
  const count = lawyers.length;
  roster.style.setProperty("--offset", (index + 1 - count) / (2 * count));
  team.style.setProperty("--gallery-progress", String((index + 1) / count));
  team.style.setProperty("--light-x", (index / Math.max(1, count - 1) - .5) * 10 + "%");
  lawyers.forEach((member, i) => {
    const shown = compact.matches ? i === index : i <= index;
    member.classList.toggle("is-shown", shown);
    member.inert = !shown;
  });
}
function paintStep(target, focus = false) {
  step = target;
  const active = sectionFor(step);
  for (const section of sections) {
    section.classList.toggle("is-current", section === active);
    section.inert = section !== active;
  }
  const chapter = sections.indexOf(active);
  dots.forEach((dot, i) => {
    if (i === chapter) dot.setAttribute("aria-current", "location");
    else dot.removeAttribute("aria-current");
  });
  navigation.classList.toggle("on-dark", chapter === 1 || chapter === 3);
  document.querySelector('meta[name="theme-color"]').content = chapter === 1 || chapter === 3 ? "#10283e" : "#fbf8f0";
  if (active === team) displayTeam(step - teamStart);
  if (focus) {
    const target = active === team ? lawyers[step - teamStart].querySelector(".business-card") : active;
    target.focus({preventScroll: true});
  }
}
// Keep the backdrops still. The foreground travels through one continuous
// vertical space, with the artwork settling just behind the type.
function flowBetween(outgoing, incoming, direction, startY) {
  outgoing.classList.add("is-leaving");
  incoming.classList.add("is-entering");
  const effects = [];
  const duration = 510;
  const drift = (distance) => `translate3d(0,${direction * distance}vh,0)`;
  const play = (element, frames, options) => {
    effects.push(element.animate(frames, {duration, fill:"both", ...options}));
  };
  play(incoming, [{opacity:0}, {opacity:1}], {
    duration: 380, easing: "cubic-bezier(.4,0,.24,1)"
  });
  play(outgoing.querySelector(".page-width"), [
    {transform:"translate3d(0," + startY + "px,0)", opacity:1},
    {transform:drift(-23), opacity:0}
  ], {duration:315, easing:"cubic-bezier(.35,0,.44,1)"});
  play(incoming.querySelector(".page-width"), [
    {transform:drift(27), opacity:0},
    {transform:drift(0), opacity:1}
  ], {delay:55, duration:duration-55, easing:"cubic-bezier(.19,.67,.18,1)"});
  for (const chapter of [outgoing, incoming]) {
    const artwork = chapter.querySelector(".emblem, .about-image, .roster-window, .atlas");
    if (!artwork) continue;
    const entering = chapter === incoming;
    play(artwork, entering ? [
      {transform:drift(8)}, {transform:"none"}
    ] : [
      {transform:"none"}, {transform:drift(7)}
    ], entering ? {easing:"cubic-bezier(.33,.04,.18,1)"} : {duration:315,easing:"ease-in-out"});
  }
  return {
    finished: Promise.allSettled(effects.map(effect => effect.finished)),
    stop() {
      effects.forEach(effect => effect.cancel());
      outgoing.classList.remove("is-leaving");
      incoming.classList.remove("is-entering");
    }
  };
}
async function go(target, {historyMode = "replace", hash = scenes[target], focus = false, explicit = false, startY = 0} = {}) {
  if (target < 0 || target >= scenes.length || document.querySelector("dialog[open]")) return;
  // Buffer just one distinct gesture near the end of a transition.
  if (moving && !explicit) {
    if (now() - motionStart > 180) pendingStep = target;
    return;
  }
  pendingStep = null;
  const old = step;
  if (historyMode !== "none" && location.hash !== "#" + hash) {
    history[historyMode === "push" ? "pushState" : "replaceState"](null, "", "#" + hash);
  }
  if (old === target && !moving) { if (focus) paintStep(target, true); return; }
  const ticket = ++generation;
  movement?.stop();
  movement = undefined;
  const from = sectionFor(old), to = sectionFor(target);
  const passFocus = focus || (from !== to && from.contains(document.activeElement)) ||
    (from === team && to === team && compact.matches && roster.contains(document.activeElement));
  const change = () => { if (ticket === generation) paintStep(target, passFocus); };
  moving = true;
  motionStart = now();
  try {
    if (reduceMotion.matches || old === target) change();
    else if (from === to) {
      change();
      await new Promise(resolve => setTimeout(resolve, 340));
    } else if (to.animate) {
      change();
      movement = flowBetween(from, to, Math.sign(target - old), startY);
      await movement.finished;
    } else change();
  } catch {
    if (ticket === generation) change();
  } finally {
    if (ticket === generation) {
      movement?.stop();
      movement = undefined;
      moving = false;
      if (pendingStep !== null) go(pendingStep);
    }
  }
}
dots.forEach(dot => dot.addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  const hash = dot.hash.slice(1);
  go(stepFor(hash), {hash,historyMode:"push",explicit:true,focus:event.detail === 0});
}));
navigation.addEventListener("keydown", event => {
  const i = dots.indexOf(event.target);
  const next = {ArrowDown:i + 1, ArrowUp:i - 1, Home:0, End:dots.length - 1}[event.key];
  if (i === -1 || next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const dot = dots[Math.min(dots.length - 1,Math.max(0,next))];
  dot.focus({preventScroll:true});
  const hash = dot.hash.slice(1);
  go(stepFor(hash),{hash,historyMode:"push",explicit:true});
});
function restoreLocation() {
  const target = stepFor(location.hash.slice(1));
  if (target === step) return;
  const opened = document.querySelector("dialog[open]");
  if (opened) opened.close();
  go(target, {historyMode:"none",explicit:true});
}
window.addEventListener("hashchange",restoreLocation);
window.addEventListener("popstate",restoreLocation);
window.addEventListener("resize",() => {
  if (sectionFor(step) === team) displayTeam(step - teamStart);
});
function canReadInside(target, delta) {
  const area = target.closest(".reading-pane");
  return area && area.scrollHeight > area.clientHeight + 2 &&
    (delta > 0 ? area.scrollTop + area.clientHeight < area.scrollHeight - 2 : area.scrollTop > 2);
}
let lastWheel = -1000, wheelDistance = 0, wheelUsed = false;
window.addEventListener("wheel",event => {
  if (event.ctrlKey || event.metaKey) { event.preventDefault(); return; }
  if (document.querySelector("dialog[open]")) return;
  const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
  const raw = horizontal ? -event.deltaX : event.deltaY;
  if (!raw) return;
  if (!horizontal && canReadInside(event.target, raw)) return;
  event.preventDefault();
  const time = now();
  if (time - lastWheel > 175 || (Math.sign(raw) !== Math.sign(wheelDistance) && time - motionStart > 280)) {
    wheelDistance = 0; wheelUsed = false;
  }
  lastWheel = time;
  if (wheelUsed) return;
  wheelDistance += raw * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
  if (Math.abs(wheelDistance) < 9) return;
  wheelUsed = true;
  go(step + Math.sign(wheelDistance));
},{passive:false});

let touch;
// Let a short vertical drag move the live content before the handoff.
// A cancelled or boundary gesture eases back without changing the route.
function releaseFinger() {
  const preview = touch?.preview;
  if (preview) {
    preview.style.removeProperty("translate");
    preview.animate([{translate:touch.offset}, {translate:"0 0"}],
      {duration:220, easing:"cubic-bezier(.2,.65,.25,1)"});
  }
  touch = undefined;
}
window.addEventListener("touchstart",event => {
  releaseFinger();
  if (event.touches.length > 1) { event.preventDefault(); return; }
  if (document.querySelector("dialog[open]")) return;
  const finger = event.touches[0];
  touch = {id:finger.identifier, x:finger.clientX, y:finger.clientY, origin:event.target};
},{passive:false});
function trackFinger(finger, event) {
  if (!touch || !finger || finger.identifier !== touch.id) return;
  const up = touch.y - finger.clientY, right = finger.clientX - touch.x;
  const vertical = Math.abs(up) >= Math.abs(right);
  if (Math.max(Math.abs(right), Math.abs(up)) < 7) return;
  if (vertical && canReadInside(touch.origin, up)) { releaseFinger(); return; }
  if (event.cancelable) event.preventDefault();
  const travel = vertical ? up : right;
  if (vertical && !moving && sectionFor(step) !== team && !reduceMotion.matches && root.animate) {
    touch.preview = sectionFor(step).querySelector(".page-width");
    touch.startY = Math.max(-15,Math.min(15,-up * .68));
    touch.offset = "0 " + touch.startY + "px";
    touch.preview.style.translate = touch.offset;
  }
  if (Math.abs(travel) < 21) return;
  const target = step + Math.sign(travel);
  const startY = touch.startY || 0;
  if (touch.preview && sectionFor(target)) {
    touch.preview.style.removeProperty("translate");
    touch = undefined;
  } else releaseFinger();
  swallowTapUntil = now() + 300;
  go(target, {startY});
}
window.addEventListener("touchmove",event => {
  if (event.touches.length > 1) { releaseFinger(); event.preventDefault(); return; }
  trackFinger(event.touches[0], event);
},{passive:false});
window.addEventListener("touchend",event => {
  trackFinger(event.changedTouches[0], event);
  releaseFinger();
},{passive:false});
window.addEventListener("touchcancel",releaseFinger,{passive:true});
for (const type of ["gesturestart","gesturechange"]) window.addEventListener(type,e => e.preventDefault(),{passive:false});
document.addEventListener("click",event => {
  if (event.detail && now() < swallowTapUntil) { event.preventDefault(); event.stopImmediatePropagation(); }
},true);
document.addEventListener("keydown",event => {
  if ((event.ctrlKey || event.metaKey) && ["+","=","-","0","Add","Subtract"].includes(event.key)) { event.preventDefault(); return; }
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector("dialog[open]")) return;
  if (event.target.matches("input,textarea,select,[contenteditable=true]")) return;
  const member = event.target.closest(".lawyer");
  if (event.key === "Tab" && member) {
    const index = lawyers.indexOf(member);
    const next = index + (event.shiftKey ? -1 : 1);
    if (lawyers[next]?.inert) { event.preventDefault(); go(teamStart + next, {focus:true}); }
    return;
  }
  if (event.key === " " && event.target.closest("button,a,[role=tab]")) return;
  if (event.key === "Home" || event.key === "End") {
    event.preventDefault(); go(event.key === "Home" ? 0 : scenes.length-1,{explicit:true,focus:true});return;
  }
  const direction = {ArrowDown:1,ArrowUp:-1,PageDown:1,PageUp:-1," ":event.shiftKey ? -1 : 1,ArrowLeft:1,ArrowRight:-1}[event.key];
  if (!direction || event.repeat || canReadInside(event.target,direction)) return;
  event.preventDefault();
  go(step + direction,{focus:true});
});
sections.forEach(section => { section.tabIndex = -1; });
root.classList.add("scene-deck");
paintStep(step);
window.scrollTo(0,0);

const about = document.getElementById("about");
const readingTabs = [...about.querySelectorAll(".reading-tabs button")];
const readingPanels = readingTabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));
function selectReading(selected) {
  readingTabs.forEach((tab,i) => {
    tab.setAttribute("aria-selected",String(i === selected));
    tab.tabIndex = i === selected ? 0 : -1;
    readingPanels[i].classList.toggle("current-reading",i === selected);
    if (i === selected) readingPanels[i].scrollTop = 0;
  });
}
readingTabs.forEach((tab,i) => {
  tab.addEventListener("click",() => selectReading(i));
  tab.addEventListener("keydown",event => {
    if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - i;
    selectReading(next); readingTabs[next].focus();
  });
});
selectReading(0);
about.querySelector(".reading-tabs").hidden = false;

const markSwitch = document.querySelector(".mark-switch");
const emblem = document.querySelector(".emblem");
const logoLabel = document.getElementById("hero-mark-title");
markSwitch.hidden = false;
markSwitch.addEventListener("click",() => {
  const arcs = emblem.dataset.mark !== "arcs";
  emblem.dataset.mark = arcs ? "arcs" : "complete";
  logoLabel.textContent = arcs ? "شعار الأقواس الذهبية الثلاثة" : "شعار شركة دار الخليل، السيف والميزان والأقواس الذهبية";
  markSwitch.querySelector("img").src = "./assets/emblem/" + (arcs ? "complete" : "arcs") + ".svg";
  const label = arcs ? "عرض شعار الشركة الكامل" : "عرض شعار الأقواس الثلاثة";
  markSwitch.title = label; markSwitch.setAttribute("aria-label",label);
  markSwitch.setAttribute("aria-pressed",String(arcs));
});

// Portraits sit between the permanent brand mark and the original printed card.
async function loadPortraits() {
  try {
    const response = await fetch("./assets/portraits/index.json?v=team-16");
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
      const src = "./assets/portraits/" + encodeURIComponent(filename) + (filename === "ali.webp" ? "?v=16" : /^(karar|farouq)\.webp$/.test(filename) ? "?v=14" : "");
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
const addressLines = [...document.querySelector("#contact address").childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent.trim()).filter(Boolean);
const companyName = [...document.querySelectorAll("#company-title > span")].map(span => span.textContent.trim()).join(" ");
const noticeTimers = new WeakMap();
let cardSource;
let flight;
let closingCard = false;

// Boxes in the original 856 × 539.8 print artwork, padded into the gaps between lines.
const printBoxes = {
  profession: [703, 24, 808, 86], staffProfession: [703, 44, 808, 107],
  plainName: [358, 78, 808, 223],
  departmentTitle: [690,20,808,78], departmentName: [370,78,808,182],
  departmentOnlyName: [370,47,808,182], department: [460,182,808,248],
  directorName: [422, 86, 808, 186], deputyName: [360, 86, 808, 186], staffName: [345, 107, 808, 206],
  directorRole: [630, 186, 808, 248], deputyRole: [577, 186, 808, 248],
  phone: [436, 282, 808, 353], locality: [340, 362, 808, 416], street: [510, 416, 808, 482],
  company: [164, 406, 691, 499]
};
function printTarget(box, field, label, value, inEnvelope = false, shiftY = 0) {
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
    left: left / 856 * 100 + "%", top: (top + shiftY) / 539.8 * 100 + "%",
    width: (right - left) / 856 * 100 + "%", height: (bottom - top) / 539.8 * 100 + "%"
  });
  return button;
}
function frontTargets(container, member, phoneIndex = 0, inEnvelope = false) {
  const name = member.querySelector(".name").textContent;
  const role = member.querySelector(".role")?.textContent;
  const department = member.querySelector(".department")?.textContent;
  const staff = role === "المحامي" || role === "المحامية";
  const director = member.id === "ali";
  const phone = member.querySelectorAll(".lawyer-phones a")[phoneIndex]?.getAttribute("href")?.slice(4);
  const nameBox = department ? (role ? "departmentName" : "departmentOnlyName") : !role ? "plainName" : staff ? "staffName" : director ? "directorName" : "deputyName";
  const area = (box, key, label, value, shiftY) => printTarget(box, key, label, value, inEnvelope, shiftY);
  const fields = [];
  if (role) fields.push(area(department ? "departmentTitle" : staff ? "staffProfession" : "profession", "profession", "اللقب", staff ? role : "المحامي"));
  fields.push(area(nameBox, "name", "الاسم", name));
  if (department) fields.push(area("department", "department", "القسم", department));
  if (role && !staff) fields.push(area(director ? "directorRole" : "deputyRole", "role", "المنصب", role));
  if (phone) fields.push(area("phone", "phone", "رقم الهاتف", phone));
  const addressShift = phone ? 0 : -47; // Matches the address group on the numberless card.
  fields.push(
    area("locality", "locality", "الموقع", addressLines.slice(0, -1).join("، "), addressShift),
    area("street", "street", "تفاصيل العنوان", addressLines[addressLines.length - 1], addressShift)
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
    const label = link.getAttribute("aria-label").replace(/^فتح /, "");
    document.getElementById("card-name").textContent = label;
    front.alt = "وجه " + label;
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
