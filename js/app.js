// AsaaseCheck — application entry point (middle tier glue)
import { loadData } from "./data.js";
import { assess, isOnLand } from "./assess.js";
import { createMap } from "./map.js";
import { initThenNow } from "./imagery.js";
import { renderReport, summaryText, printHtml, esc } from "./report.js";
import { parseCode, hashFor, makeCode } from "./code.js";
import { label } from "./assess.js";
import {
  buildLocalIndex, searchLocal, searchRemote, mergeUnique,
  instantSpecialMatch, getRecent, addRecent, clearRecent
} from "./search.js";

const $ = s => document.querySelector(s);
const state = { data: null, localIndex: [], current: null, tab: "history", opened: null, ui: null, compare: null };

/* ---------------- start ---------------- */
async function start() {
  try {
    state.data = await loadData();
  } catch (err) {
    document.body.insertAdjacentHTML("beforeend", `<div class="fatal"><b>Could not load the data files.</b><br>Open AsaaseCheck through a local web server (VS Code: right-click index.html → <i>Open with Live Server</i>), not by double-clicking the file.<br><small>${esc(err.message)}</small></div>`);
    return;
  }
  state.localIndex = buildLocalIndex(state.data);
  state.ui = createMap(state.data, p => check(p));
  if (state.data.meta.sample) $("#sampleChip").hidden = false;
  welcome();
  bindUi();
  route();
}

/* ---------------- checking a location ---------------- */
function check(p, opts = {}) {
  const { data, ui } = state;
  if (!isOnLand(p, data)) { toast("That point is in the sea or outside the study area. Pick a spot on land in Greater Accra."); return; }
  state.current = assess(p, data, opts.label || null);
  state.tab = "history";
  state.opened = opts.opened || null;
  ui.showResult(state.current);
  $("#q").value = state.current.place;
  render();
  openSide();
  if (opts.fly) {
    ui.map.once("moveend", () => reveal(p));
    ui.map.flyTo(p, opts.zoom || Math.max(ui.map.getZoom(), 16), { duration: 0.8 });
  }
  else reveal(p);
  const v = state.current.factors.landuse.verdict;
  $("#status").textContent = `Report ready for ${state.current.place}: ${v.title}. Overall: ${label(state.current.overall)}.`;
  try { history.replaceState(null, "", hashFor(p, state.current.generated)); } catch (e) { /* ignore */ }
}

function render() {
  const body = $("#sideBody");
  if (!state.current) { welcome(); return; }
  body.innerHTML = renderReport(state.current, state.tab, state.data.meta, state.opened);
  body.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { state.tab = b.dataset.tab; render(); });
  body.querySelector('[data-act="share"]').onclick = openShare;
  body.querySelector('[data-act="pdf"]').onclick = printReport;
  body.querySelector('[data-act="centre"]').onclick = () => state.ui.map.flyTo(state.current.p, 17, { duration: 0.6 });
  if (state.tab === "history") setTimeout(() => initThenNow(state.current.p, (then, now) => { state.compare = { then, now }; }), 50);
}

function welcome() {
  const demos = ["Agbogbloshie", "Oblogo", "Mallam", "Kwame Nkrumah Circle", "East Legon"];
  $("#sideBody").innerHTML = `<div class="welcome"><h2>Check a plot's history in Accra</h2>
    <p>Search an area or click the map. AsaaseCheck shows whether the land was ever a dumpsite, a lagoon or a wetland, how likely it is to flood, and the evidence behind each finding.</p>
    ${demos.map(n => `<button class="qbtn" data-demo="${n}"><span class="ic">📍</span><span>${n}<br><small>Try a sample check</small></span></button>`).join("")}
    <p class="hint" style="margin-top:16px">You can also type coordinates from a site plan (e.g. 5.6037, -0.1870) or a report code (e.g. AC-555100-m22800-20261202).</p></div>`;
  document.querySelectorAll("[data-demo]").forEach(b => b.onclick = () => check(state.data.places[b.dataset.demo], { fly: true }));
}

/* ---------------- evidence PDF ---------------- */
function printReport() {
  $("#print").innerHTML = printHtml(state.current, state.data.meta, state.compare);
  window.print(); // the browser's print dialog offers "Save as PDF"
}

/* ---------------- search ---------------- */
let items = [], hl = -1, debounceTimer = null, searchAbort = null, searchSeq = 0;

function highlightMatch(text, query) {
  const q = String(query || "").trim();
  if (!q) return esc(text);
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return esc(text);
  return esc(text.slice(0, idx)) + "<mark>" + esc(text.slice(idx, idx + q.length)) + "</mark>" + esc(text.slice(idx + q.length));
}

function closeSuggest() {
  $("#suggest").style.display = "none";
  $("#searchbox").classList.remove("suggest-open");
}

function renderSuggest({ header = "", showClear = false, list = [], query = "", loading = false, hasRemote = false, emptyMsg = "" }) {
  const sg = $("#suggest");
  items = list;
  hl = -1;
  const headHtml = header
    ? `<div class="suggest-head"><span>${esc(header)}</span>${showClear ? '<button type="button" class="suggest-clear" id="clearRecent">Clear</button>' : ""}</div>`
    : "";
  const rowsHtml = list.length
    ? list.map((it, i) => `<button type="button" data-i="${i}"><span class="ic">${it.ic || "📍"}</span><span class="tx"><b>${highlightMatch(it.t, query)}</b><small>${esc(it.d)}</small></span></button>`).join("")
    : (loading ? "" : `<div class="suggest-empty"><span class="ic">📍</span><span><b>${esc(emptyMsg || "No match")}</b><small>Try a street, landmark, area name, coordinates, or report code</small></span></div>`);
  const footHtml = loading
    ? `<div class="suggest-foot">Searching Greater Accra…</div>`
    : (hasRemote ? `<div class="suggest-foot">Map search © OpenStreetMap</div>` : "");
  sg.innerHTML = headHtml + rowsHtml + footHtml;
  sg.style.display = "block";
  $("#searchbox").classList.add("suggest-open");
  sg.querySelectorAll("button[data-i]").forEach(b => {
    b.onmousedown = e => { e.preventDefault(); pick(Number(b.dataset.i)); };
  });
  const clr = $("#clearRecent");
  if (clr) clr.onmousedown = e => { e.preventDefault(); clearRecent(); showEmptySuggest(); };
}

function showEmptySuggest() {
  const recent = getRecent();
  if (recent.length) {
    renderSuggest({
      header: "Recent searches",
      showClear: true,
      list: recent.map(r => ({ ...r, ic: "🕒" }))
    });
    return;
  }
  const popular = ["Agbogbloshie", "Kwame Nkrumah Circle", "East Legon", "Osu", "Weija"]
    .filter(n => state.data.places[n])
    .map(n => ({ t: n, d: "Accra, Ghana · Popular area", p: state.data.places[n], label: n, ic: "📍", zoom: 15 }));
  renderSuggest({ header: "Popular in Greater Accra", list: popular });
}

function suggest() {
  clearTimeout(debounceTimer);
  if (searchAbort) { searchAbort.abort(); searchAbort = null; }
  const q = $("#q").value.trim();
  const seq = ++searchSeq;

  if (!q) { showEmptySuggest(); return; }

  const special = instantSpecialMatch(q);
  if (special) {
    renderSuggest({ list: [special], query: q });
    return;
  }

  const local = searchLocal(q, state.localIndex);
  const canRemote = q.length >= 2;
  renderSuggest({ list: local, query: q, loading: canRemote, emptyMsg: "No matching place found" });

  if (!canRemote) return;
  debounceTimer = setTimeout(async () => {
    searchAbort = new AbortController();
    try {
      const remote = await searchRemote(q, state.data, searchAbort.signal);
      if (seq !== searchSeq || $("#q").value.trim() !== q) return;
      const merged = mergeUnique(local, remote).slice(0, 10);
      renderSuggest({
        list: merged,
        query: q,
        hasRemote: remote.length > 0,
        emptyMsg: navigator.onLine ? "No matching place in Greater Accra" : "No match in saved places (offline)"
      });
    } catch (err) {
      if (err.name === "AbortError" || seq !== searchSeq) return;
      renderSuggest({
        list: local,
        query: q,
        emptyMsg: navigator.onLine ? "Map search unavailable right now" : "No match in saved places (offline)"
      });
    }
  }, 300);
}

async function submitSearch() {
  clearTimeout(debounceTimer);
  if (hl >= 0 && items[hl]) { pick(hl); return; }
  const q = $("#q").value.trim();
  if (!q) { showEmptySuggest(); return; }

  const special = instantSpecialMatch(q);
  if (special) { items = [special]; pick(0); return; }

  if (items.length) { pick(0); return; }
  if (q.length < 2) { suggest(); return; }

  if (searchAbort) searchAbort.abort();
  searchAbort = new AbortController();
  const seq = ++searchSeq;
  renderSuggest({ list: [], query: q, loading: true });
  try {
    const local = searchLocal(q, state.localIndex);
    const remote = await searchRemote(q, state.data, searchAbort.signal);
    if (seq !== searchSeq) return;
    const merged = mergeUnique(local, remote).slice(0, 10);
    if (merged.length) { items = merged; pick(0); }
    else renderSuggest({ list: [], query: q, emptyMsg: "No matching place in Greater Accra" });
  } catch (err) {
    if (err.name !== "AbortError") toast("Could not search the map right now.");
  }
}

function pick(i) {
  const it = items[i]; if (!it) return;
  clearTimeout(debounceTimer);
  if (searchAbort) { searchAbort.abort(); searchAbort = null; }
  closeSuggest(); $("#q").blur();
  addRecent(it);
  check(it.p, { fly: true, zoom: it.zoom, opened: it.opened, label: it.label });
}

/* ---------------- UI wiring ---------------- */
function bindUi() {
  const q = $("#q");
  q.addEventListener("focus", () => { if (!q.value.trim()) showEmptySuggest(); else suggest(); });
  q.addEventListener("input", suggest);
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!items.length) return;
      hl = (hl + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      document.querySelectorAll("#suggest button[data-i]").forEach((b, i) => {
        b.classList.toggle("hl", i === hl);
        if (i === hl) b.scrollIntoView({ block: "nearest" });
      });
    } else if (e.key === "Enter") { e.preventDefault(); submitSearch(); }
    else if (e.key === "Escape") closeSuggest();
  });
  q.addEventListener("blur", () => setTimeout(closeSuggest, 150));
  $("#searchGo").onclick = () => submitSearch();
  $("#clearBtn").onclick = () => {
    q.value = ""; state.current = null; state.ui.clearResult();
    closeSide(); closeSuggest(); welcome();
    try { history.replaceState(null, "", "#"); } catch (e) { }
  };

  document.querySelectorAll(".chip[data-layer]").forEach(c => c.onclick = () => {
    const layer = state.ui.layers[c.dataset.layer], on = !c.classList.contains("on");
    c.classList.toggle("on", on);
    on ? layer.addTo(state.ui.map) : state.ui.map.removeLayer(layer);
  });
  $("#layerBtn").onclick = () => { const m = state.ui.toggleBase(); $("#layerLab").textContent = m === "map" ? "Satellite" : "Map"; $("#layerBtn").classList.toggle("is-sat", m === "satellite"); };
  $("#zin").onclick = () => state.ui.map.zoomIn();
  $("#zout").onclick = () => state.ui.map.zoomOut();
  $("#collapse").onclick = () => $("#side").classList.contains("open") ? closeSide() : openSide();
  $("#menuBtn").onclick = () => { $("#drawer").classList.add("open"); $("#drawerBg").classList.add("open"); };
  $("#drawerBg").onclick = closeDrawer;
  document.querySelectorAll("[data-go]").forEach(b => b.onclick = e => { e.preventDefault(); showPage(b.dataset.go); });
  $("#modalClose").onclick = () => $("#modal").classList.remove("open");
  $("#modal").onclick = e => { if (e.target.id === "modal") $("#modal").classList.remove("open"); };
  $("#modalCopy").onclick = () => copy($("#modal").dataset.text);
  document.addEventListener("click", e => { const a = e.target.closest('a[href="#about"]'); if (a) { e.preventDefault(); showPage("about"); } });
  window.addEventListener("hashchange", route);

  // Mobile bottom sheet: tap the handle to expand/shrink, swipe up/down
  const handle = $("#sheetHandle"); let y0 = null;
  handle.onclick = () => $("#side").classList.toggle("full");
  handle.addEventListener("pointerdown", e => { y0 = e.clientY; });
  handle.addEventListener("pointerup", e => {
    if (y0 == null) return; const dy = e.clientY - y0; y0 = null;
    if (dy < -30) $("#side").classList.add("full");
    else if (dy > 30) { if ($("#side").classList.contains("full")) $("#side").classList.remove("full"); else closeSide(); }
  });

  // Keyboard: Escape closes the top-most layer
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if ($("#modal").classList.contains("open")) $("#modal").classList.remove("open");
    else if ($("#drawer").classList.contains("open")) closeDrawer();
    else if ($("#side").classList.contains("full")) $("#side").classList.remove("full");
  });
}

const isMobile = () => window.matchMedia("(max-width: 760px)").matches;
function openSide() { $("#side").classList.add("open"); $("#side").classList.remove("full"); $("#searchbox").classList.add("panel-open"); }

// Keep the pin visible beside the panel (desktop) or above the bottom sheet (mobile)
function reveal(p) {
  const map = state.ui.map, pt = map.latLngToContainerPoint(p);
  if (isMobile()) {
    const sheet = $("#side").getBoundingClientRect().height || window.innerHeight * 0.46;
    const targetY = Math.max(110, (window.innerHeight - sheet) / 2 + 30);
    map.panBy([0, pt.y - targetY], { animate: true });
  } else if ($("#side").classList.contains("open")) {
    const panel = $("#side").getBoundingClientRect().width;
    const targetX = panel + (window.innerWidth - panel) / 2;
    if (pt.x < panel + 40) map.panBy([pt.x - targetX, 0], { animate: true });
  }
}

/* ---------------- sharing (Chapter 3 §3.2.2: copy, email, share) ---------------- */
function reportLink() {
  return location.href.split("#")[0] + hashFor(state.current.p, state.current.generated);
}
function openShare() {
  const a = state.current, text = summaryText(a, state.data.meta), link = reportLink();
  const subject = `AsaaseCheck land report — ${a.place} (${makeCode(a.p, a.generated)})`;
  const full = `${text}\n\nOpen the report: ${link}`;
  const enc = encodeURIComponent;
  openModal("Share this report", `
    <p>Anyone with the link or the report code sees the same findings.</p>
    <div class="linkbox"><input id="shareLink" readonly value="${esc(link)}" aria-label="Report link"><button class="btn primary" id="copyLink">Copy link</button></div>
    <div class="share-grid">
      <a href="mailto:?subject=${enc(subject)}&body=${enc(full)}">✉️ Email</a>
      <a href="https://wa.me/?text=${enc(full)}" target="_blank" rel="noopener">💬 WhatsApp</a>
      ${navigator.share ? '<button id="nativeShare">📤 More…</button>' : ""}
    </div>
    <pre>${esc(text)}</pre>`, full);
  $("#copyLink").onclick = () => copy(link);
  const ns = $("#nativeShare");
  if (ns) ns.onclick = () => navigator.share({ title: subject, text, url: link }).catch(() => {});
}
function closeSide() { $("#side").classList.remove("open"); $("#searchbox").classList.remove("panel-open"); }
function closeDrawer() { $("#drawer").classList.remove("open"); $("#drawerBg").classList.remove("open"); }
function showPage(v) {
  closeDrawer();
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("open", p.id === "page-" + v));
  if (v === "map") setTimeout(() => state.ui.map.invalidateSize(), 50);
}
function route() {
  const h = location.hash.slice(1);
  if (h === "about") { showPage("about"); return; }
  const code = parseCode(h);
  if (code) { showPage("map"); setTimeout(() => check(code.p, { fly: true, opened: code }), 60); }
}
function openModal(title, html, text) {
  $("#modalTitle").textContent = title; $("#modalBody").innerHTML = html;
  $("#modal").dataset.text = text; $("#modal").classList.add("open");
  setTimeout(() => $("#modalClose").focus(), 50);
}
function copy(text) {
  navigator.clipboard.writeText(text).then(() => toast("Copied to clipboard"), () => toast("Select the text and copy it manually"));
}
function toast(m) {
  const t = $("#toast"); t.textContent = m; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2800);
}

start();

// Installable app + basic offline support (only over HTTPS or on localhost)
if ("serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
