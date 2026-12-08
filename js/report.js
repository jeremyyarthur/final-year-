// AsaaseCheck — report panel and printable evidence report (Chapter 3, Section 3.2.4)
import { LANDCOVER_LABELS, WEIGHTS } from "./config.js";
import { label, headline, nextSteps } from "./assess.js";
import { makeCode, formatDate, googleMapsUrl } from "./code.js";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICON = {
  flood: '<path d="M5.35 13c1.19 0 1.42 1 3.33 1 1.95 0 2.09-1 3.33-1 1.19 0 1.42 1 3.33 1 1.95 0 2.09-1 3.33-1 1.19 0 1.4.98 3.31 1v-2c-1.19 0-1.42-1-3.33-1-1.95 0-2.09 1-3.33 1-1.19 0-1.42-1-3.33-1-1.95 0-2.09 1-3.33 1-1.19 0-1.42-1-3.33-1-1.95 0-2.09 1-3.33 1v2c1.9 0 2.17-1 3.35-1zm13.32 2c-1.95 0-2.09 1-3.33 1-1.19 0-1.42-1-3.33-1-1.95 0-2.1 1-3.34 1-1.24 0-1.38-1-3.33-1-1.95 0-2.1 1-3.34 1v2c1.95 0 2.11-1 3.34-1 1.24 0 1.38 1 3.33 1 1.95 0 2.1-1 3.34-1 1.19 0 1.42 1 3.33 1 1.94 0 2.09-1 3.33-1 1.19 0 1.42 1 3.33 1v-2c-1.24 0-1.38-1-3.33-1zM5.35 9c1.19 0 1.42 1 3.33 1 1.95 0 2.09-1 3.33-1 1.19 0 1.42 1 3.33 1 1.95 0 2.09-1 3.33-1 1.19 0 1.4.98 3.31 1V8c-1.19 0-1.42-1-3.33-1-1.95 0-2.09 1-3.33 1-1.19 0-1.42-1-3.33-1-1.95 0-2.09 1-3.33 1-1.19 0-1.42-1-3.33-1C3.38 7 3.24 8 2 8v2c1.9 0 2.17-1 3.35-1z"/>',
  water: '<path d="M12 2c-5.33 4.55-8 8.48-8 11.8 0 4.98 3.8 8.2 8 8.2s8-3.22 8-8.2c0-3.32-2.67-7.25-8-11.8zm0 18c-3.35 0-6-2.57-6-6.2 0-2.34 1.95-5.44 6-9.14 4.05 3.7 6 6.79 6 9.14 0 3.63-2.65 6.2-6 6.2z"/>',
  terrain: '<path d="M14 6l-3.75 5 2.85 3.8-1.6 1.2C9.81 13.75 7 10 7 10l-6 8h22L14 6z"/>',
  landuse: '<path d="M13 3a9 9 0 00-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0013 21a9 9 0 000-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>',
  coast: '<path d="M21 17c-1.1 0-1.92.68-2.48 1.08-.4.28-.96.28-1.36 0C16.6 17.68 15.78 17 14.68 17s-1.92.68-2.48 1.08c-.4.28-.96.28-1.36 0-.56-.4-1.38-1.08-2.48-1.08s-1.92.68-2.48 1.08c-.4.28-.96.28-1.36 0C3.96 17.68 3.14 17 2.04 17H2v2h.04c.41 0 .82.13 1.16.36.83.57 1.84.89 2.8.89s1.97-.32 2.8-.89c.68-.47 1.64-.47 2.32 0 .83.57 1.84.89 2.8.89s1.97-.32 2.8-.89c.68-.47 1.64-.47 2.32 0 .83.57 1.84.89 2.8.89H22v-2h-1zM13 4.5L6 13h14z"/>'
};
const svg = (path, color = "#5f6368") => `<svg width="22" height="22" viewBox="0 0 24 24"><g fill="${color}">${path}</g></svg>`;
const COLORS = { low: "#34a853", medium: "#fbbc04", high: "#ea4335" };
const LC_COLORS = { water: "#4285f4", vegetation: "#34a853", bare: "#c58b4c", built: "#9aa0a6" };

export function verdictBox(a) {
  const v = a.factors.landuse.verdict;
  const icon = v.cls === "low" ? '<path fill="currentColor" d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>' : '<path fill="currentColor" d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>';
  return `<div class="hist ${v.cls}"><svg width="26" height="26" viewBox="0 0 24 24" style="flex:none">${icon}</svg><div><b>${esc(v.title)}</b><span>${esc(v.text)}</span></div></div>`;
}

function waterHistoryHtml(wh) {
  if (!wh) return `<p class="w">No water recorded here in the satellite archive since 1984.</p>`;
  const keys = Object.keys(wh.decades).sort();
  return `<div class="bars">${keys.map(k => {
    const v = wh.decades[k];
    return `<div class="bar"><span class="bl">${k}</span><span class="bt"><i style="width:${Math.round(v * 100)}%"></i></span><span class="bv">${Math.round(v * 100)}%</span></div>`;
  }).join("")}</div>
  <p class="s">Share of satellite observations with water at this location, per decade${wh.former ? ". Water in the past but not today: likely filled-in or drained land." : wh.current ? ". This location is water today." : "."}</p>`;
}

function landcoverHtml(lc) {
  if (!lc) return `<p class="w">Not classified for this location yet. The full land-cover export from Google Earth Engine covers every location.</p>`;
  const years = Object.keys(lc).sort();
  return `<div class="lc">${years.map((y, i) => `<div class="lcs"><span class="lcd" style="background:${LC_COLORS[lc[y]]}"></span><b>${y}</b><span>${esc(LANDCOVER_LABELS[lc[y]])}</span></div>${i < years.length - 1 ? '<span class="lca">→</span>' : ""}`).join("")}</div>`;
}

function imagesHtml(site) {
  const imgs = site && site.images;
  const exported = imgs && imgs.then && imgs.now
    ? `<div class="thennow">${["then", "now"].map(k => `<figure><img src="${esc(imgs[k].file)}" alt="${k === "then" ? "Earlier" : "Recent"} satellite image of the site"><figcaption><b>${esc(imgs[k].year)}</b> · ${esc(imgs[k].credit)}</figcaption></figure>`).join("")}</div>
       <p class="s">Landsat / Sentinel-2 images exported from Google Earth Engine.</p>`
    : "";
  return `${exported}
    <div class="thennow">
      <figure><div class="mm" id="mmThen"></div><figcaption>Then: <select id="thenYear" aria-label="Earlier imagery date"></select></figcaption></figure>
      <figure><div class="mm" id="mmNow"></div><figcaption>Now: <b id="nowCap">loading…</b></figcaption></figure>
    </div>
    <p class="s" id="tnNote">Loading the satellite imagery archive…</p>`;
}

export function renderReport(a, tab, meta, opened) {
  const f = a.factors, code = makeCode(a.p, a.generated), lu = f.landuse;
  const order = { high: 0, medium: 1, low: 2 };
  let body = "";

  if (tab === "history") {
    body = `
      ${lu.site ? `<div class="item"><div class="ico">${svg(ICON.landuse)}</div><div style="flex:1"><div class="t">${esc(lu.site.name)}</div>
        <div class="v">${lu.siteDistance === 0 ? "This location is inside the recorded site" : "Recorded site nearby"} · ${esc(lu.site.confidence)}</div></div></div>
        <div class="timeline">${lu.site.timeline.map(t => `<div><b>${esc(t[0])}</b>${esc(t[1])}</div>`).join("")}</div>
        <div class="srcline">Source: ${lu.site.sources.map(s => s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)).join("; ")}</div>
        <div class="divider"></div>` : ""}
      <div class="item"><div class="ico">${svg(ICON.water)}</div><div style="flex:1"><div class="t">Water history, 1984–today</div>${waterHistoryHtml(lu.waterHistory)}<div class="srcline">JRC Global Surface Water (Pekel et al., 2016)</div></div></div>
      <div class="divider"></div>
      <div class="item"><div class="ico">${svg(ICON.terrain)}</div><div style="flex:1"><div class="t">Land-cover timeline</div>${landcoverHtml(lu.landcover)}<div class="srcline">Random Forest classification of Landsat and Sentinel-2 images</div></div></div>
      <div class="divider"></div>
      <div class="item"><div class="ico">${svg('<path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>')}</div><div style="flex:1"><div class="t">Satellite evidence</div>${imagesHtml(lu.site)}
        <a class="btn small" href="${googleMapsUrl(a.p)}" target="_blank" rel="noopener">View on Google Maps</a></div></div>`;
  } else if (tab === "risks") {
    body = Object.values(f).sort((x, y) => order[x.level] - order[y.level]).map(x => `
      <div class="item"><div class="ico">${svg(ICON[x.key])}</div><div style="flex:1">
        <div class="t">${esc(x.name)}<span class="lvl ${x.level}">${x.level}</span><span class="wt">weight ${Math.round(WEIGHTS[x.key] * 1000) / 10}%</span></div>
        <div class="v">${esc(x.value)}</div><p class="w">${esc(x.why)}</p>
        <ul class="ev">${x.evidence.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div></div>`).join("");
  } else if (tab === "steps") {
    body = `<ol class="steps">${nextSteps(a).map(s => `<li>${esc(s)}</li>`).join("")}</ol>`;
  } else {
    body = Object.values(f).map(x => `<div class="item"><div class="ico">${svg(ICON[x.key])}</div><div><div class="t">${esc(x.name)}</div><div class="s" style="font-size:13px">${esc(x.source || "")}</div></div></div>`).join("")
      + `<div class="foot">Data version: <b>${esc(meta.dataVersion)}</b>${meta.sample ? " (sample layers)" : ""}. Base maps © OpenStreetMap contributors © OpenFreeMap; satellite imagery © Esri.</div>`;
  }

  const openedNote = opened && opened.date && opened.date.toDateString() !== a.generated.toDateString()
    ? `<div class="notebox small">This report code was first generated on ${formatDate(opened.date)}. The findings below use the current data version (${esc(meta.dataVersion)}).</div>` : "";

  return `
    ${meta.sample ? `<div class="samplebar">Sample data: results are for demonstration only</div>` : ""}
    <div class="hero">
      <h1>${esc(a.place)}</h1>
      <div class="sub">${a.p[0].toFixed(5)}, ${a.p[1].toFixed(5)}${f.terrain.elevation != null ? ` · ≈${f.terrain.elevation} m elevation` : ""}</div>
      ${verdictBox(a)}
      <div class="rating"><span class="hint">Overall site risk</span><span class="badge ${a.overall}">${label(a.overall)}</span>
        <div class="scorebar"><i style="width:${a.score}%;background:${COLORS[a.overall]}"></i></div><b>${a.score}</b><span class="hint">/100</span></div>
      <p class="verdict">${esc(headline(a))}</p>
      ${openedNote}
    </div>
    <div class="actions">
      <button class="act" data-act="share"><span class="c"><svg width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg></span>Share</button>
      <button class="act" data-act="pdf"><span class="c"><svg width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg></span>Evidence PDF</button>
      <a class="act" href="${googleMapsUrl(a.p)}" target="_blank" rel="noopener"><span class="c"><svg width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 010-5 2.5 2.5 0 010 5z"/></svg></span>Google Maps</a>
      <button class="act" data-act="centre"><span class="c"><svg width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0013 3.06V1h-2v2.06A8.994 8.994 0 003.06 11H1v2h2.06A8.994 8.994 0 0011 20.94V23h2v-2.06A8.994 8.994 0 0020.94 13H23v-2h-2.06z"/></svg></span>Centre</button>
    </div>
    <div class="tabs">${[["history", "Land history"], ["risks", "All risks"], ["steps", "Next steps"], ["sources", "Sources"]].map(t => `<button data-tab="${t[0]}" class="${tab === t[0] ? "on" : ""}">${t[1]}</button>`).join("")}</div>
    <div class="tabbody">${body}</div>
    <div class="divider"></div>
    <div class="code"><span>Report</span><code>${code}</code><span>· ${formatDate(a.generated)}</span></div>
    <div class="foot">AsaaseCheck assesses physical suitability only. It does not certify land as safe and does not confirm legal ownership. <a href="#about">Data &amp; method</a></div>`;
}

export function summaryText(a, meta) {
  const f = a.factors;
  return [
    `AsaaseCheck land report — ${a.place}`,
    `Report code: ${makeCode(a.p, a.generated)} (${formatDate(a.generated)})`,
    `Location: ${a.p[0].toFixed(5)}, ${a.p[1].toFixed(5)}`,
    `Land history: ${f.landuse.verdict.title}`,
    `Overall site risk: ${label(a.overall)} (${a.score}/100)`,
    "",
    ...Object.values(f).map(x => `• ${x.name}: ${x.level.toUpperCase()} — ${x.value}`),
    "",
    `View the location: ${googleMapsUrl(a.p)}`,
    "Enter the report code in AsaaseCheck's search box to reopen this report.",
    meta.sample ? "NOTE: generated with SAMPLE data layers (demonstration only)." : `Data version: ${meta.dataVersion}`,
    "AsaaseCheck assesses physical suitability only; it does not confirm legal ownership."
  ].join("\n");
}

// Full report for printing / "Save as PDF"
export function printHtml(a, meta, compare) {
  const f = a.factors, lu = f.landuse;
  const order = { high: 0, medium: 1, low: 2 };
  return `
  <div class="pr">
    <header><div><b>AsaaseCheck</b> · Land Suitability Evidence Report</div><div>${makeCode(a.p, a.generated)} · ${formatDate(a.generated)}</div></header>
    ${meta.sample ? `<p class="pr-sample">SAMPLE DATA: this report was generated from demonstration layers and is not a real assessment.</p>` : ""}
    <h1>${esc(a.place)}</h1>
    <p class="pr-sub">${a.p[0].toFixed(5)}, ${a.p[1].toFixed(5)} · Data version ${esc(meta.dataVersion)}</p>
    ${verdictBox(a)}
    <p><b>Overall site risk: ${label(a.overall)} (${a.score}/100).</b> ${esc(headline(a))}</p>
    <h2>Land history</h2>
    ${lu.site ? `<p><b>${esc(lu.site.name)}</b> (${esc(lu.site.confidence)})</p><ul>${lu.site.timeline.map(t => `<li><b>${esc(t[0])}:</b> ${esc(t[1])}</li>`).join("")}</ul><p class="pr-src">Source: ${lu.site.sources.map(s => esc(s.title)).join("; ")}</p>` : "<p>No recorded dumpsite, reclaimed land or wetland at or near this location.</p>"}
    <p><b>Water history (JRC Global Surface Water):</b> ${lu.waterHistory ? Object.keys(lu.waterHistory.decades).sort().map(k => `${k} ${Math.round(lu.waterHistory.decades[k] * 100)}%`).join(", ") : "no water recorded since 1984"}</p>
    ${compare && compare.then ? `<p><b>Satellite imagery compared:</b> Esri World Imagery Wayback, ${esc(compare.then)} vs ${esc(compare.now)} (view in AsaaseCheck or at livingatlas.arcgis.com/wayback).</p>` : ""}
    <p><b>Land-cover timeline:</b> ${lu.landcover ? Object.keys(lu.landcover).sort().map(y => `${y} ${LANDCOVER_LABELS[lu.landcover[y]]}`).join(" → ") : "not classified for this location yet"}</p>
    <h2>All criteria</h2>
    <table><tr><th>Criterion</th><th>Rating</th><th>Finding</th><th>Evidence</th><th>Weight</th></tr>
    ${Object.values(f).sort((x, y) => order[x.level] - order[y.level]).map(x => `<tr><td>${esc(x.name)}</td><td>${x.level}</td><td>${esc(x.value)}</td><td>${x.evidence.map(esc).join("<br>")}</td><td>${Math.round(WEIGHTS[x.key] * 1000) / 10}%</td></tr>`).join("")}
    </table>
    <h2>Recommended next steps</h2><ol>${nextSteps(a).map(s => `<li>${esc(s)}</li>`).join("")}</ol>
    <h2>Check it yourself</h2>
    <p>Google Maps (satellite view): ${esc(googleMapsUrl(a.p))}<br>Reopen this report: enter <b>${makeCode(a.p, a.generated)}</b> in AsaaseCheck.</p>
    <h2>Sources</h2><ul>${Object.values(f).map(x => `<li><b>${esc(x.name)}:</b> ${esc(x.source || "")}</li>`).join("")}</ul>
    <p class="pr-foot">AsaaseCheck assesses the physical suitability of land for building using historical and spatial data. It does not certify land as safe and does not confirm legal ownership; conduct a site survey and a Lands Commission search before buying.</p>
  </div>`;
}
