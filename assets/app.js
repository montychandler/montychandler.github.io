// All content lives in projects.json. Add a project there and it appears on the site.

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c) node.append(c);
  return node;
}

async function loadProjects() {
  const res = await fetch("projects.json", { cache: "no-cache" });
  if (!res.ok) throw new Error("Could not load projects.json");
  return res.json();
}

function formatDate(ym) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

async function renderGrid() {
  document.getElementById("year").textContent = new Date().getFullYear();
  const grid = document.getElementById("grid");
  try {
    const projects = await loadProjects();
    for (const p of projects) {
      const card = el("a", { class: "card", href: `project.html?id=${encodeURIComponent(p.id)}` }, [
        el("div", { class: "logo-box" }, el("img", { src: p.logo, alt: `${p.company} logo`, loading: "lazy" })),
        el("h3", { text: p.company }),
        el("p", { class: "tagline", text: p.tagline }),
      ]);
      grid.append(card);
    }
  } catch (e) {
    grid.append(el("p", { class: "error", text: e.message }));
  }
}

const FILE_TYPES = { pdf: "PDF", pptx: "PowerPoint", ppt: "PowerPoint", xlsx: "Excel", xlsm: "Excel", xls: "Excel" };

function fileType(path) {
  const ext = path.split(".").pop().toLowerCase();
  return FILE_TYPES[ext] || ext.toUpperCase();
}

function downloadButton(label, href, primary) {
  if (!href) return null;
  const sub = fileType(href);
  return el("a", { class: primary ? "btn btn-primary" : "btn", href: encodeURI(href), download: "" }, [
    el("span", { class: "btn-label", text: label }),
    el("span", { class: "btn-sub", text: sub }),
  ]);
}

const ICONS = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

function iconButton(name, label, cls = "") {
  const b = el("button", { type: "button", class: `icon-btn ${cls}`, "aria-label": label, title: label });
  b.innerHTML = ICONS[name];
  return b;
}

// Full screen: a fixed overlay rather than the Fullscreen API, so it also works on iPhone Safari.
function makeExpandable(viewer, button) {
  const toggle = (on) => {
    viewer.classList.toggle("is-full", on);
    document.body.classList.toggle("no-scroll", on);
    button.innerHTML = on ? ICONS.close : ICONS.expand;
    button.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    button.title = button.getAttribute("aria-label");
    viewer.dispatchEvent(new Event("resized"));
  };
  button.addEventListener("click", () => toggle(!viewer.classList.contains("is-full")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && viewer.classList.contains("is-full")) toggle(false);
  });
}

function slideViewer(base, slides, ratio, title) {
  const track = el("div", { class: "slide-track", tabindex: "0", "aria-label": `${title} slides` });
  slides.forEach((src, i) => {
    track.append(
      el("figure", { class: "slide", style: `aspect-ratio: 1 / ${ratio}` },
        el("img", { src: base + src, alt: `Slide ${i + 1} of ${slides.length}`, loading: "eager", fetchpriority: i < 2 ? "high" : "low", decoding: "async" }))
    );
  });
  const prev = iconButton("prev", "Previous slide", "nav-prev");
  const next = iconButton("next", "Next slide", "nav-next");
  const expand = iconButton("expand", "Full screen");
  const counter = el("span", { class: "counter", "aria-live": "polite" });
  const dots = el("div", { class: "dots" }, slides.map((_, i) => el("button", { type: "button", class: "dot", "aria-label": `Go to slide ${i + 1}` })));
  const viewer = el("div", { class: "viewer slide-viewer" }, [
    el("div", { class: "stage" }, [track, prev, next]),
    el("div", { class: "toolbar" }, [counter, dots, expand]),
  ]);

  let index = 0;
  const go = (i) => {
    index = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: index * track.clientWidth, behavior: "smooth" });
  };
  const update = () => {
    counter.textContent = `${index + 1} / ${slides.length}`;
    prev.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    [...dots.children].forEach((d, i) => d.classList.toggle("active", i === index));
  };
  track.addEventListener("scroll", () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (i !== index) { index = i; update(); }
  }, { passive: true });
  prev.addEventListener("click", () => go(index - 1));
  next.addEventListener("click", () => go(index + 1));
  [...dots.children].forEach((d, i) => d.addEventListener("click", () => go(i)));
  const onKey = (e) => {
    if (e.key === "ArrowRight") { go(index + 1); e.preventDefault(); }
    if (e.key === "ArrowLeft") { go(index - 1); e.preventDefault(); }
  };
  track.addEventListener("keydown", onKey);
  document.addEventListener("keydown", (e) => { if (viewer.classList.contains("is-full")) onKey(e); });
  viewer.addEventListener("resized", () => requestAnimationFrame(() => track.scrollTo({ left: index * track.clientWidth })));
  window.addEventListener("resize", () => track.scrollTo({ left: index * track.clientWidth }));
  makeExpandable(viewer, expand);
  // Tapping a slide on a small screen opens full screen, where it's easier to read.
  track.addEventListener("click", () => {
    if (window.innerWidth < 900 && !viewer.classList.contains("is-full")) expand.click();
  });
  update();
  return viewer;
}

function modelViewer(model, base) {
  const sheets = model.sheets;
  const tabs = el("div", { class: "sheet-tabs", role: "tablist" });
  const prev = iconButton("prev", "Previous sheet");
  const next = iconButton("next", "Next sheet");
  const expand = iconButton("expand", "Full screen");
  const counter = el("span", { class: "counter" });
  const refBox = el("span", { class: "fx-ref", text: "" });
  const fxBox = el("span", { class: "fx-formula", text: "Tap a cell to see its formula" });
  const grid = el("div", { class: "sheet-grid", tabindex: "0" });
  const viewer = el("div", { class: "viewer model-viewer" }, [
    el("div", { class: "toolbar top" }, [prev, tabs, next]),
    el("div", { class: "fx-bar" }, [el("span", { class: "fx-label", text: "fx" }), refBox, fxBox]),
    grid,
    el("div", { class: "toolbar" }, [counter, el("span", { class: "hint", text: "Scroll the sheet sideways to see every column" }), expand]),
  ]);

  sheets.forEach((s, i) => {
    const t = el("button", { type: "button", role: "tab", class: "sheet-tab", text: s.name });
    t.addEventListener("click", () => show(i));
    tabs.append(t);
  });

  let index = 0;
  let selected = null;
  function show(i) {
    index = Math.max(0, Math.min(sheets.length - 1, i));
    const s = sheets[index];
    const table = el("table", { class: "sheet" });
    const cg = el("colgroup");
    // On phones, cap very wide label columns so the numbers are on screen sooner.
    const cap = window.innerWidth < 600 ? 160 : 1000;
    const widths = s.cols.map((w) => Math.min(cap, Math.max(18, Math.round(w * 0.95))));
    widths.forEach((w) => cg.append(el("col", { style: `width:${w}px` })));
    table.style.width = `${widths.reduce((a, b) => a + b, 0)}px`;
    table.append(cg);
    const tbody = el("tbody");
    for (const row of s.rows) {
      const tr = el("tr");
      row.forEach((c, k) => {
        const td = el("td");
        if (c.t) td.textContent = c.t;
        if (c.img) td.append(el("img", { src: base + c.img, alt: "Chart from the model", class: "sheet-img", loading: "lazy" }));
        // Like Excel, let left-aligned text run over into the empty cell next to it.
        const nextCell = row[k + 1];
        if (c.t && !c.a && (!nextCell || (!nextCell.t && !nextCell.bg))) td.classList.add("spill");
        const st = [];
        if (c.b) st.push("font-weight:700");
        if (c.i) st.push("font-style:italic");
        if (c.c) st.push(`color:${c.c}`);
        if (c.bg) st.push(`background:${c.bg}`);
        if (c.a === "r") st.push("text-align:right");
        if (c.a === "c") st.push("text-align:center");
        if (c.bt) st.push(`border-top:${c.bt === 2 ? "3px double" : "1px solid"} #1b1f24`);
        if (c.bb) st.push(`border-bottom:${c.bb === 2 ? "3px double" : "1px solid"} #1b1f24`);
        if (st.length) td.setAttribute("style", st.join(";"));
        if (c.cs) td.colSpan = c.cs;
        if (c.rs) td.rowSpan = c.rs;
        if (c.f) td.classList.add("has-f");
        td.addEventListener("click", () => {
          if (selected) selected.classList.remove("selected");
          selected = td;
          td.classList.add("selected");
          refBox.textContent = c.ref || "";
          fxBox.textContent = c.f || c.t || "";
          fxBox.classList.toggle("is-formula", !!c.f);
        });
        tr.append(td);
      });
      tbody.append(tr);
    }
    table.append(tbody);
    grid.replaceChildren(table);
    grid.scrollTo({ left: 0, top: 0 });
    refBox.textContent = "";
    fxBox.textContent = "Tap a cell to see its formula";
    fxBox.classList.remove("is-formula");
    [...tabs.children].forEach((t, j) => {
      t.classList.toggle("active", j === index);
      t.setAttribute("aria-selected", j === index);
    });
    tabs.children[index].scrollIntoView({ block: "nearest", inline: "nearest" });
    counter.textContent = `Sheet ${index + 1} / ${sheets.length}`;
    prev.disabled = index === 0;
    next.disabled = index === sheets.length - 1;
  }
  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  makeExpandable(viewer, expand);
  show(0);
  return viewer;
}

async function loadPreview(id) {
  try {
    const res = await fetch(`projects/${id}/preview.json`, { cache: "no-cache" });
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

async function renderDetail() {
  document.getElementById("year").textContent = new Date().getFullYear();
  const main = document.getElementById("detail");
  const id = new URLSearchParams(location.search).get("id");
  try {
    const projects = await loadProjects();
    const p = projects.find((x) => x.id === id);
    if (!p) {
      main.append(el("p", { class: "error", text: "Project not found." }), el("a", { href: "./", text: "Back to portfolio" }));
      return;
    }
    document.title = `${p.company} | MC Valuations`;
    const base = `projects/${p.id}/`;
    const preview = await loadPreview(p.id);

    const meta = el("dl", { class: "meta" });
    for (const [k, v] of [["Ticker", p.ticker], ["Sector", p.sector], ["Date", formatDate(p.date)], ["Status", p.status]]) {
      if (v) meta.append(el("div", {}, [el("dt", { text: k }), el("dd", { text: v })]));
    }
    const jump = el("div", { class: "jump" }, [
      preview.slides?.length ? el("a", { href: "#presentation", class: "chip", text: "Presentation" }) : null,
      preview.model ? el("a", { href: "#model", class: "chip", text: "Financial model" }) : null,
    ]);

    main.append(
      el("a", { class: "back", href: "./", text: "← All projects" }),
      el("div", { class: "detail-head" }, [
        el("div", { class: "logo-box large" }, el("img", { src: p.logo, alt: `${p.company} logo` })),
        el("div", {}, [el("h1", { text: p.company }), el("p", { class: "tagline", text: p.tagline })]),
      ]),
      meta,
      jump,
      el("h2", { text: "Overview" }),
      el("p", { text: p.summary || "" })
    );

    if (p.highlights?.length) {
      main.append(el("h2", { text: "Key findings" }), el("ul", { class: "highlights" }, p.highlights.map((h) => el("li", { text: h }))));
    }

    if (preview.slides?.length || p.presentation) {
      const sec = el("section", { class: "media-section", id: "presentation" }, el("h2", { text: "Presentation" }));
      if (preview.slides?.length) {
        sec.append(slideViewer(base, preview.slides, preview.ratio || 0.5625, p.company));
        sec.append(el("p", { class: "note mobile-only", text: "Swipe to move between slides. Tap a slide for full screen, and turn your phone sideways for the biggest view." }));
      }
      sec.append(el("div", { class: "downloads" }, downloadButton("Download presentation", p.presentation, true)));
      main.append(sec);
    }

    if (preview.model || p.model) {
      const sec = el("section", { class: "media-section", id: "model" }, el("h2", { text: "Financial model" }));
      if (preview.model) {
        const holder = el("div", { class: "model-holder" }, el("p", { class: "note", text: "Loading model…" }));
        sec.append(holder);
        fetch(base + preview.model).then((r) => r.json()).then((m) => holder.replaceChildren(modelViewer(m, base)))
          .catch(() => holder.replaceChildren(el("p", { class: "note", text: "The model preview couldn't load. You can still download it below." })));
      }
      sec.append(el("div", { class: "downloads" }, downloadButton("Download financial model", p.model, true)));
      main.append(sec);
    }

    if (p.valuation?.rows?.length) {
      const v = p.valuation;
      const cur = v.currency || "";
      const fmt = (n) => (n == null ? "" : `${cur}${Number(n).toFixed(2)}`);
      const table = el("table", { class: "val-table" }, [
        el("thead", {}, el("tr", {}, ["Method", "Low", "Mid", "High"].map((h) => el("th", { text: h })))),
        el("tbody", {}, v.rows.map((r) => el("tr", {}, [el("td", { text: r.method }), el("td", { text: fmt(r.low) }), el("td", { class: "mid", text: fmt(r.mid) }), el("td", { text: fmt(r.high) })]))),
      ]);
      if (v.price != null) {
        table.append(el("tfoot", {}, el("tr", {}, [el("td", { text: "Current share price" }), el("td"), el("td", { class: "mid", text: fmt(v.price) }), el("td")])));
      }
      main.append(el("h2", { text: "Valuation summary (per share)" }), el("div", { class: "table-wrap" }, table));
      if (v.note) main.append(el("p", { class: "note", text: v.note }));
    }
    if (p.methods?.length) {
      main.append(el("h2", { text: "Methods" }), el("div", { class: "tags" }, p.methods.map((m) => el("span", { class: "tag", text: m }))));
    }
    // The page is built after load, so jump to #presentation / #model ourselves.
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (e) {
    main.append(el("p", { class: "error", text: e.message }));
  }
}
