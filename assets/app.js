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

    const meta = el("dl", { class: "meta" });
    for (const [k, v] of [["Ticker", p.ticker], ["Sector", p.sector], ["Date", formatDate(p.date)], ["Status", p.status]]) {
      if (v) meta.append(el("div", {}, [el("dt", { text: k }), el("dd", { text: v })]));
    }

    main.append(
      el("a", { class: "back", href: "./", text: "← All projects" }),
      el("div", { class: "detail-head" }, [
        el("div", { class: "logo-box large" }, el("img", { src: p.logo, alt: `${p.company} logo` })),
        el("div", {}, [el("h1", { text: p.company }), el("p", { class: "tagline", text: p.tagline })]),
      ]),
      meta,
      el("div", { class: "downloads" }, [
        downloadButton("Download presentation", p.presentation, true),
        downloadButton("Download financial model", p.model, false),
      ]),
      el("h2", { text: "Overview" }),
      el("p", { text: p.summary || "" })
    );

    if (p.highlights?.length) {
      main.append(el("h2", { text: "Key findings" }), el("ul", { class: "highlights" }, p.highlights.map((h) => el("li", { text: h }))));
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
  } catch (e) {
    main.append(el("p", { class: "error", text: e.message }));
  }
}
