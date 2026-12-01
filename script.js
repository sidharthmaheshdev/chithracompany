const lightbox = document.querySelector("#lightbox");
const lightboxImage = lightbox.querySelector("img");
const lightboxCaption = lightbox.querySelector("p");

document.querySelectorAll(".artwork").forEach((card) => {
  card.addEventListener("click", () => {
    lightboxImage.src = card.dataset.full;
    lightboxImage.alt = card.querySelector("img").alt;
    lightboxCaption.textContent = card.dataset.title; // kept up to date by the language switcher
    lightbox.showModal();
  });
});

lightbox.querySelector(".lightbox-close").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) lightbox.close();
});

document.querySelector("#year").textContent = new Date().getFullYear();

/* ------------------------------------------------------------------
   Typed-ink reveal.
   The hero heading and subtitle are inked-type images (.ink-line). Each one carries
   data-edges: where every letter (or letter cluster, for Indic scripts) ends, as a fraction of the image width,
   and optionally data-spaces: which of those steps are spaces. We reveal the ink left-to-right in exact steps
   and walk a blinking caret along the edge. Without JS, or with reduced motion, the lines are simply shown.
   Returns a controller so a language switch can stop it and show everything at once.
   ------------------------------------------------------------------ */
function inkType(lineEls, { start = 0, speed = 48, jitter = 52, gap = 420, rest = 6000 } = {}) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  lineEls = lineEls.filter(Boolean);
  if (!lineEls.length) return null;

  const steps = []; // {el, edge, pause}
  lineEls.forEach((el, li) => {
    const edges = (el.dataset.edges || "").split(",").filter(Boolean).map(Number);
    const alt = el.querySelector("img").alt;
    const spaces = el.dataset.spaces
      ? new Set(el.dataset.spaces.split(",").filter(Boolean).map(Number))
      : new Set([...alt].map((c, i) => (c === " " ? i : -1)).filter((i) => i >= 0));
    edges.forEach((edge, i) => {
      let pause = spaces.has(i) ? 40 : 0;
      if (i === edges.length - 1 && li < lineEls.length - 1) pause += gap; // carriage return
      steps.push({ el, edge, pause });
    });
  });

  const caret = document.createElement("span");
  caret.className = "caret";
  caret.setAttribute("aria-hidden", "true");
  lineEls[0].appendChild(caret);

  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const revealAll = () => lineEls.forEach((el) => el.style.setProperty("--reveal", 1));
  later(revealAll, start + steps.length * 160 + 4000); // safety net: never leave text hidden if something stalls

  let i = 0;
  const step = () => {
    if (i >= steps.length) {
      later(() => caret.classList.add("done"), rest); // blink a while, then rest
      return;
    }
    const { el, edge, pause } = steps[i++];
    if (caret.parentNode !== el) el.appendChild(caret);
    el.style.setProperty("--reveal", edge);
    later(step, speed + Math.random() * jitter + pause);
  };
  later(step, start);

  return { cancel() { timers.forEach(clearTimeout); revealAll(); caret.remove(); } };
}

/* ------------------------------------------------------------------
   Language switcher: English, Malayalam, Kannada, Hindi.
   English is snapshotted from the page itself; the other languages come from i18n.js.
   Text uses data-i18n (innerHTML), data-i18n-attr ("attr:key;attr:key") and data-i18n-alt.
   Ink-printed headings (data-ink) are swapped for pre-rendered images in the chosen script.
   ------------------------------------------------------------------ */
let typing = null;
const LANG_KEY = "cc-lang";
const I = window.I18N || { langs: [], text: {}, ink: {}, meta: { title: {}, desc: {} } };
const snap = new WeakMap();
let currentLang = "en";
const metaDesc = document.querySelector('meta[name="description"]');
const EN_TITLE = document.title, EN_DESC = metaDesc ? metaDesc.content : "";

function fillNum(str, el) {
  const holder = el.closest("[data-n]");
  return holder ? str.replace(/\{n\}/g, holder.dataset.n) : str;
}

let enLogo = ""; // the English second-line glyphs of the hero logo, snapshotted from the page

function takeSnapshot() {
  const heroLogo = document.querySelector(".hero-logo");
  if (heroLogo) enLogo = [...heroLogo.querySelectorAll(".glyph")].slice(8).map((g) => g.outerHTML).join("");
  document.querySelectorAll("[data-i18n], [data-i18n-attr], [data-i18n-alt], [data-ink], [data-logo-img]").forEach((el) => {
    const s = {};
    if (el.hasAttribute("data-logo-img")) s.logoSrc = el.getAttribute("src");
    if (el.hasAttribute("data-i18n")) s.html = el.innerHTML;
    if (el.hasAttribute("data-i18n-attr")) {
      s.attrs = {};
      el.dataset.i18nAttr.split(";").forEach((pair) => { const [attr] = pair.split(":"); s.attrs[attr] = el.getAttribute(attr); });
    }
    if (el.hasAttribute("data-i18n-alt")) s.alt = el.getAttribute("alt");
    if (el.hasAttribute("data-ink")) {
      const line = el.classList.contains("ink-line");
      const img = line ? el.querySelector("img") : el;
      s.ink = {
        src: img.getAttribute("src"), w: img.getAttribute("width"), h: img.getAttribute("height"), alt: img.getAttribute("alt"),
        wem: line ? el.style.width : img.style.width,
        ct: el.style.getPropertyValue("--ct"), chh: el.style.getPropertyValue("--chh"), edges: el.dataset.edges || "", spaces: "",
      };
    }
    snap.set(el, s);
  });
}

function applyLang(lang) {
  const dict = I.text;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const v = lang === "en" ? snap.get(el).html : dict[el.dataset.i18n]?.[lang];
    if (v != null) el.innerHTML = fillNum(v, el);
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    el.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":");
      const v = lang === "en" ? snap.get(el).attrs[attr] : dict[key]?.[lang];
      if (v != null) el.setAttribute(attr, fillNum(v, el));
    });
  });
  document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
    const v = lang === "en" ? snap.get(el).alt : dict[el.dataset.i18nAlt]?.[lang];
    if (v != null) el.setAttribute("alt", fillNum(v, el));
  });
  document.querySelectorAll("[data-ink]").forEach((el) => {
    const d = lang === "en" ? snap.get(el).ink : I.ink[lang]?.[el.dataset.ink];
    if (!d) return;
    const line = el.classList.contains("ink-line");
    const img = line ? el.querySelector("img") : el;
    img.setAttribute("src", d.src); img.setAttribute("width", d.w); img.setAttribute("height", d.h); img.setAttribute("alt", d.alt);
    const wem = typeof d.wem === "number" ? d.wem + "em" : d.wem;
    if (line) {
      el.style.width = wem; el.style.setProperty("--ct", typeof d.ct === "number" ? d.ct + "em" : d.ct); el.style.setProperty("--chh", typeof d.chh === "number" ? d.chh + "em" : d.chh);
      el.dataset.edges = Array.isArray(d.edges) ? d.edges.join(",") : d.edges;
      el.dataset.spaces = Array.isArray(d.spaces) ? d.spaces.join(",") : "";
      if (!el.dataset.spaces) delete el.dataset.spaces;
    } else img.style.width = wem;
  });

  applyLogo(lang);

  document.documentElement.lang = lang;
  document.title = lang === "en" ? EN_TITLE : I.meta.title[lang] || EN_TITLE;
  if (metaDesc) metaDesc.content = lang === "en" ? EN_DESC : I.meta.desc[lang] || EN_DESC;
}

/* Logo: "chithra" (the first 8 glyphs) always stays in English; the company line is re-struck in the script of the chosen language.
   Header and footer logos swap to the matching composite. */
const GLYPH_ROT = [-0.3, 0.5, -0.4, 0.3, -0.5, 0.4, -0.3], GLYPH_OPA = [0.95, 0.89, 0.96, 0.92, 0.94, 0.9, 0.97];
const LINE1_TOP_PX = [67, 14, 77, 0, 28, 14, 75, 72]; // where the 8 "chithra" glyphs sit, in px on the 1400-wide logo canvas
function applyLogo(lang) {
  const cfg = lang === "en" ? null : I.logo && I.logo[lang];
  const hero = document.querySelector(".hero-logo");
  const fh = cfg ? cfg.fh : hero ? Number(hero.dataset.fh) : 492;   // each language's company line needs its own canvas height
  if (hero) {
    hero.style.aspectRatio = `1400 / ${fh}`;
    hero.querySelectorAll(".glyph").forEach((g, i) => { if (i < 8) g.style.top = ((LINE1_TOP_PX[i] / fh) * 100).toFixed(3) + "%"; else g.remove(); });
    hero.insertAdjacentHTML("beforeend", cfg
      ? cfg.glyphs.map((g, k) => `<img class="glyph" src="${g.src}" alt="" style="--n:${8 + k};--r:${GLYPH_ROT[k % 7]}deg;--o:${GLYPH_OPA[k % 7]};left:${g.left}%;top:${g.top}%;width:${g.width}%">`).join("")
      : enLogo);
  }
  document.querySelectorAll("[data-logo-img]").forEach((img) => {
    const v = cfg ? cfg.img : snap.get(img).logoSrc;
    if (v) img.setAttribute("src", v);
    img.setAttribute("height", Math.round((520 * fh) / 1400));
  });
}

function preloadInk(lang) {
  if (lang === "en" || !I.ink[lang]) return Promise.resolve();
  const srcs = Object.values(I.ink[lang]).map((d) => d.src);
  const lg = I.logo && I.logo[lang];
  if (lg) srcs.push(lg.img, ...lg.glyphs.map((g) => g.src));
  return Promise.all(srcs.map((src) => new Promise((res) => { const im = new Image(); im.onload = im.onerror = res; im.src = src; })));
}

(function languageSwitcher() {
  takeSnapshot();
  const wrap = document.querySelector("#lang"), btn = document.querySelector("#langBtn"), menu = document.querySelector("#langMenu");
  if (!wrap || !btn || !menu) return;
  const cur = btn.querySelector(".lang-cur");
  const options = [...menu.querySelectorAll("[data-lang]")];
  const valid = new Set(options.map((o) => o.dataset.lang));

  const open = () => { menu.hidden = false; btn.setAttribute("aria-expanded", "true"); I.langs.forEach((l) => preloadInk(l.code)); };
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };

  async function setLang(lang, { persist = true, wait = true } = {}) {
    if (!valid.has(lang)) lang = "en";
    if (wait) await Promise.race([preloadInk(lang), new Promise((r) => setTimeout(r, 1500))]);
    if (typing) { typing.cancel(); typing = null; }   // a language switch shows the finished headings at once
    applyLang(lang);
    currentLang = lang;
    const info = I.langs.find((l) => l.code === lang);
    cur.textContent = info ? info.short : lang.toUpperCase();
    options.forEach((o) => o.setAttribute("aria-selected", String(o.dataset.lang === lang)));
    if (persist) { try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* private mode */ } }
    close();
  }

  btn.addEventListener("click", () => (menu.hidden ? open() : close()));
  options.forEach((o) => o.addEventListener("click", () => { setLang(o.dataset.lang); btn.focus(); }));
  options.forEach((o) => o.addEventListener("mouseenter", () => preloadInk(o.dataset.lang)));
  document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) close(); });
  wrap.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { close(); btn.focus(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (menu.hidden) open();
    const i = options.indexOf(document.activeElement);
    const next = e.key === "ArrowDown" ? (i + 1) % options.length : (i <= 0 ? options.length - 1 : i - 1);
    options[next].focus();
  });

  let stored = null;
  try { stored = localStorage.getItem(LANG_KEY); } catch (e) { /* ignore */ }
  const wanted = new URLSearchParams(location.search).get("lang") || stored || "en";
  if (valid.has(wanted) && wanted !== "en") setLang(wanted, { persist: false, wait: false });
  window.__setLang = setLang; // handy for testing
})();

// Hero heading + subtitle: typed once the big logo has finished being struck (its length depends on the language), in whichever language is showing.
const logoGlyphs = document.querySelectorAll(".hero-logo .glyph").length;
typing = inkType([...document.querySelectorAll(".hero .ink-line")], { start: 650 + (logoGlyphs - 1) * 190 + 380 });

/* Header: transparent over the paper at the top; becomes a paper bar once the page scrolls */
(function headerOnScroll() {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const update = () => header.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", update, { passive: true });
  update();
})();
