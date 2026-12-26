// Step-by-step viewer + progress kept in localStorage. No dependencies.
(function () {
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    keys() { try { return Object.keys(localStorage); } catch (e) { return []; } },
  };
  // this visit has already begun: the contents page does not show the opening page again until the next one
  try { sessionStorage.setItem("origami.in", "1"); } catch (e) {}
  const DONE = (slug) => `origami.done.${slug}`;
  const LAST = (slug) => `origami.last.${slug}`;

  // ---------------------------------------------------------- offline app
  const here = document.currentScript && document.currentScript.src;
  const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  try {
    if (!framed && "serviceWorker" in navigator && here && location.protocol.startsWith("http")) {
      const root = new URL("../", here);
      navigator.serviceWorker.register(new URL("sw.js", root), { scope: root.pathname }).catch(() => {});
    }
  } catch (e) {}

  // Install offer on the contents page: a real button where the browser allows it,
  // short instructions on iPhone, nothing once it already runs as an app.
  const install = document.getElementById("install");
  if (install && !framed) {
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const btn = document.getElementById("install-btn");
    let deferred = null;
    if (!standalone) {
      if (ios) {
        install.hidden = false;
        document.getElementById("install-ios").hidden = false;
      }
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferred = e;
        install.hidden = false;
        btn.hidden = false;
      });
      btn.addEventListener("click", async () => {
        if (!deferred) return;
        deferred.prompt();
        await deferred.userChoice;
        deferred = null;
        install.hidden = true;
      });
      window.addEventListener("appinstalled", () => { install.hidden = true; });
      // browsers without an install event (e.g. Firefox, Samsung Internet): show menu instructions
      setTimeout(() => {
        if (!deferred && !ios && install.hidden) {
          install.hidden = false;
          document.getElementById("install-other").hidden = false;
        }
      }, 3000);
    }
  }

  // ---------------------------------------------------------- contents page
  document.querySelectorAll(".lvl a[data-slug]").forEach((a) => {
    if (store.get(DONE(a.dataset.slug))) a.classList.add("is-done");
  });

  // ---------------------------------------------------------- tips page: the pack of cards
  const deck = document.querySelector(".deck"), turns = document.querySelector(".turns");
  if (deck && turns) {
    const cards = Array.from(deck.children), buttons = Array.from(turns.querySelectorAll("button"));
    const right = (el) => el.getBoundingClientRect().right;
    const at = () => cards.reduce((best, c, i) => (Math.abs(right(c) - right(deck)) < Math.abs(right(cards[best]) - right(deck)) ? i : best), 0);
    const ends = () => {
      const more = deck.scrollWidth - deck.clientWidth, gone = Math.abs(deck.scrollLeft);
      buttons[0].disabled = gone < 8;
      buttons[1].disabled = gone > more - 8;
    };
    let going = null, rest = 0;                      // the card it is on its way to, so that quick taps add up
    turns.hidden = false;
    buttons.forEach((b) => b.addEventListener("click", () => {
      going = Math.max(0, Math.min(cards.length - 1, (going === null ? at() : going) + Number(b.dataset.turn)));
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      deck.scrollBy({ left: right(cards[going]) - right(deck) + 20, behavior: smooth ? "smooth" : "auto" });
    }));
    deck.addEventListener("scroll", () => { ends(); clearTimeout(rest); rest = setTimeout(() => { going = null; }, 250); }, { passive: true });
    ends();
  }

  // ---------------------------------------------------------- tips page: a fold as a moving picture
  document.querySelectorAll(".film").forEach((film) => {
    const { frames, said } = JSON.parse(film.dataset.film), last = frames.length - 1;
    const pic = film.querySelector(".dia"), text = film.querySelector("figcaption"), reel = film.querySelector(".reel");
    const button = reel.querySelector("button"), slider = reel.querySelector("input");
    const NS = "http://www.w3.org/2000/svg", TIME = 4600;
    const parts = frames[0].map(() => {
      const g = document.createElementNS(NS, "g");
      g.append(document.createElementNS(NS, "polygon"), document.createElementNS(NS, "polygon"));
      return g;
    });
    pic.querySelectorAll(":scope > :not(title)").forEach((el) => el.remove());
    pic.append(...parts);

    function draw(t) {                               // between two frames every corner is part of the way
      const i = Math.min(last - 1, Math.floor(t)), k = t - i, near = frames[k < .5 ? i : i + 1];
      const from = new Map(frames[i].map((f) => [f[0], f[3]])), to = new Map(frames[i + 1].map((f) => [f[0], f[3]]));
      near.forEach(([id, side, shade], z) => {
        const g = parts[id], a = from.get(id), b = to.get(id);
        const points = a.map((v, j) => (v + (b[j] - v) * k).toFixed(1)).join(" ");
        g.firstChild.setAttribute("class", side);
        g.lastChild.setAttribute("class", "shade");
        g.lastChild.setAttribute("fill-opacity", shade);
        g.childNodes.forEach((p) => p.setAttribute("points", points));
        if (pic.children[pic.children.length - near.length + z] !== g) pic.append(...near.map((f) => parts[f[0]]));
      });
      const now = said.filter(([at]) => t >= at).pop()[1];
      if (text.textContent !== now) text.textContent = now;
      slider.setAttribute("aria-valuetext", now);
    }

    let run = 0;
    function stop() {
      cancelAnimationFrame(run); run = 0;
      film.classList.remove("runs"); button.setAttribute("aria-label", "לראות את התנועה");
    }
    function play() {
      let t = Number(slider.value), then = null;
      if (t >= last - .01) t = 0;
      film.classList.add("runs"); button.setAttribute("aria-label", "לעצור");
      const step = (now) => {
        t = Math.min(last, t + (then === null ? 0 : Math.min(100, now - then)) / TIME * last); then = now;
        slider.value = t; draw(t);
        if (t < last) run = requestAnimationFrame(step); else stop();
      };
      run = requestAnimationFrame(step);
    }
    button.addEventListener("click", () => (run ? stop() : play()));
    slider.addEventListener("input", () => { stop(); draw(Number(slider.value)); });
    reel.hidden = false;
    draw(0);
    // it runs once by itself when she gets there
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const watch = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return;
      watch.disconnect(); setTimeout(() => { if (!run && Number(slider.value) === 0) play(); }, 900);
    }, { threshold: .9 });
    watch.observe(film);
  });

  const body = document.body;
  if (!body.classList.contains("model")) return;

  const slug = body.dataset.slug;
  const n = Number(body.dataset.steps);
  const steps = Array.from(document.querySelectorAll(".step"));
  const segs = Array.from(document.querySelectorAll(".progress .seg"));
  const prev = document.querySelector(".pager .prev");
  const next = document.querySelector(".pager button.next");
  const onward = document.querySelector(".pager .onward");
  const count = document.querySelector(".bar .count");
  let cur = 0;

  function show(i, push) {
    i = Math.max(0, Math.min(n, i));
    cur = i;
    steps.forEach((s, k) => { s.hidden = k !== i; });
    segs.forEach((s, k) => {
      s.classList.toggle("past", k < i);
      s.classList.toggle("now", k === i);
      if (k === i) s.setAttribute("aria-current", "step"); else s.removeAttribute("aria-current");
    });
    prev.disabled = i === 0;
    // on the last step a link to the next model (or back to the list) takes the button's place
    const last = i === n;
    next.hidden = last;
    if (onward) onward.hidden = !last;
    next.textContent = i === 0 ? "מתחילים" : "הבא";
    count.textContent = i === 0 ? "" : `, שלב ${i} מתוך ${n}`;
    store.set(LAST(slug), String(i));
    if (push) {
      const want = i === 0 ? "" : String(i);
      if (location.hash.slice(1) !== want) location.hash = want;
    }
    window.scrollTo({ top: 0 });
  }

  function fromHash() {
    const m = location.hash.match(/^#(\d+)$/);
    return m ? Number(m[1]) : null;
  }

  prev.addEventListener("click", () => show(cur - 1, true));
  next.addEventListener("click", () => show(cur + 1, true));
  segs.forEach((s) => s.addEventListener("click", () => show(Number(s.dataset.go), true)));
  window.addEventListener("hashchange", () => { const h = fromHash() ?? 0; if (h !== cur) show(h, false); });

  // In Hebrew, "forward" is to the left.
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, summary, dialog")) return;
    if (e.key === "ArrowLeft") { show(cur + 1, true); e.preventDefault(); }
    if (e.key === "ArrowRight") { show(cur - 1, true); e.preventDefault(); }
  });

  // Swipe: dragging the page to the right brings the next step (it comes from the left).
  let sx = null, sy = null;
  const main = document.getElementById("steps");
  main.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  main.addEventListener("touchend", (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    show(cur + (dx > 0 ? 1 : -1), true);
  });

  // "Done" button. The first model ever finished opens the greeting, if one was written.
  document.querySelectorAll("[data-done]").forEach((btn) => {
    const msg = btn.nextElementSibling;
    if (store.get(DONE(slug))) { btn.setAttribute("aria-pressed", "true"); btn.textContent = "קיפלת את הדגם הזה"; }
    btn.addEventListener("click", () => {
      const firstEver = !store.keys().some((k) => k.startsWith("origami.done."));
      store.set(DONE(slug), new Date().toISOString());
      btn.setAttribute("aria-pressed", "true");
      btn.textContent = "קיפלת את הדגם הזה";
      if (msg) msg.hidden = false;
      const g = document.getElementById("greeting");
      if (firstEver && g && g.dataset.empty !== "true" && g.showModal) g.showModal();
    });
  });

  const start = fromHash();
  show(start ?? 0, false);
})();
