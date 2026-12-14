// County hospitals: a single-page app with no build step.
// Reads data/latest.csv and data/previous.csv (two monthly snapshots of the
// Nebraska DHHS hospital roster) and summarizes them by county.

// All 93 Nebraska counties, so counties with no licensed hospital show as zero.
const NE_COUNTIES = ["Adams", "Antelope", "Arthur", "Banner", "Blaine", "Boone", "Box Butte", "Boyd", "Brown", "Buffalo", "Burt", "Butler", "Cass", "Cedar", "Chase", "Cherry", "Cheyenne", "Clay", "Colfax", "Cuming", "Custer", "Dakota", "Dawes", "Dawson", "Deuel", "Dixon", "Dodge", "Douglas", "Dundy", "Fillmore", "Franklin", "Frontier", "Furnas", "Gage", "Garden", "Garfield", "Gosper", "Grant", "Greeley", "Hall", "Hamilton", "Harlan", "Hayes", "Hitchcock", "Holt", "Hooker", "Howard", "Jefferson", "Johnson", "Kearney", "Keith", "Keya Paha", "Kimball", "Knox", "Lancaster", "Lincoln", "Logan", "Loup", "Madison", "McPherson", "Merrick", "Morrill", "Nance", "Nemaha", "Nuckolls", "Otoe", "Pawnee", "Perkins", "Phelps", "Pierce", "Platte", "Polk", "Red Willow", "Richardson", "Rock", "Saline", "Sarpy", "Saunders", "Scotts Bluff", "Seward", "Sheridan", "Sherman", "Sioux", "Stanton", "Thayer", "Thomas", "Thurston", "Valley", "Washington", "Wayne", "Webster", "Wheeler", "York"];

const state = { latest: [], previous: [], county: "", search: "", sort: { key: "beds", dir: -1 }, current: null };
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

const countyName = (() => {
  const byUpper = new Map(NE_COUNTIES.map((c) => [c.toUpperCase(), c]));
  return (s) => byUpper.get(s.trim().toUpperCase()) || titleCase(s);
})();

function titleCase(s) {
  return s.trim().toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Llc|Lp|Llp|Ii|Iii)\b/g, (m) => m.toUpperCase());
}

// The roster's license types. HOSP-REH is a rural emergency hospital and REH
// HOSP a rehabilitation hospital. Older snapshots filed both as REH HOSP, so a
// REH license number or a blank name there still means rural emergency.
function kind(r) {
  const t = r.facility_type.trim();
  if (t === "HOSP-REH") return "Rural emergency hospital";
  if (t === "REH HOSP") {
    return r.license_no.startsWith("REH") || !r.facility_name.trim() ? "Rural emergency hospital" : "Rehabilitation hospital";
  }
  return {
    "HOSP-ACU": "General acute hospital",
    "HOSP-CAH": "Critical access hospital",
    "HOSP-CHD": "Children's hospital",
    "HOSP-LT": "Long-term care hospital",
    "PSYCH": "Psychiatric hospital",
    "PSY": "Psychiatric hospital",
  }[t] || t || "Unknown";
}

const num = (s) => parseInt(s, 10) || 0;

function clean(rows) {
  return rows.map((r) => {
    const city = titleCase(r.city);
    // A few rows have a blank total in the parsed roster. They count as zero in
    // totals and are marked, rather than guessed from the certified bed counts.
    const total = r.total_licensed_beds.trim();
    return {
      key: r.license_no.trim() || r.medicare_no.trim() || `${r.facility_name}|${city}`,
      license: r.license_no.trim(),
      name: r.facility_name.trim() || `Name missing from the parsed roster (${city})`,
      named: !!r.facility_name.trim(),
      county: countyName(r.county),
      city,
      type: kind(r),
      beds: num(total),
      bedsMissing: total === "",
      swing: /SWING/i.test(r.services),
      // Clinics, outpatient centers and other sites on the hospital's license.
      locations: (r.branch_extension || "").split(" | ").map((x) => x.trim()).filter(Boolean),
      accreditation: r.accreditation.trim() || "",
      licensee: titleCase(r.licensee || ""),
      date: r.date_parsed,
    };
  });
}

function summarize(rows, keyFn) {
  const out = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    if (!out.has(k)) out.set(k, { hospitals: 0, beds: 0, cah: 0, swing: 0 });
    const s = out.get(k);
    s.hospitals++; s.beds += r.beds;
    if (r.type === "Critical access hospital") s.cah++;
    if (r.swing) s.swing++;
  }
  return out;
}

const EMPTY = { hospitals: 0, beds: 0, cah: 0, swing: 0 };

function table(rowsIn, keyFn, keyLabel, allKeys = []) {
  const now = summarize(rowsIn.latest, keyFn);
  const before = summarize(rowsIn.previous, keyFn);
  const keys = new Set([...allKeys, ...now.keys(), ...before.keys()]);
  return [...keys].map((k) => {
    const n = now.get(k) || EMPTY;
    const b = before.get(k) || EMPTY;
    return { [keyLabel]: k, hospitals: n.hospitals, beds: n.beds, bedChange: n.beds - b.beds, criticalAccess: n.cah, swingBeds: n.swing };
  });
}

function signed(n) {
  if (n === 0) return `<span>0</span>`;
  return `<span class="${n > 0 ? "up" : "down"}">${n > 0 ? "+" : "−"}${fmt(Math.abs(n))}</span>`;
}

function statCards(cards) {
  return cards.map(([numText, label]) => `<div class="stat"><div class="num">${numText}</div><div class="label">${label}</div></div>`).join("");
}

function changes() {
  const before = new Map(state.previous.map((r) => [r.key, r]));
  const now = new Map(state.latest.map((r) => [r.key, r]));
  return {
    opened: state.latest.filter((r) => !before.has(r.key)),
    closed: state.previous.filter((r) => !now.has(r.key)),
  };
}

function renderStatewide() {
  const beds = state.latest.reduce((a, r) => a + r.beds, 0);
  const prevBeds = state.previous.reduce((a, r) => a + r.beds, 0);
  const withAny = new Set(state.latest.map((r) => r.county));
  const cah = state.latest.filter((r) => r.type === "Critical access hospital").length;
  $("statewide").innerHTML = statCards([
    [fmt(state.latest.length), `licensed hospitals, ${fmt(cah)} of them critical access`],
    [fmt(beds), `licensed beds statewide, not counting ${fmt(state.latest.filter((r) => r.bedsMissing).length)} hospitals whose count is blank`],
    [signed(beds - prevBeds), "change in beds since the last roster"],
    [`${fmt(NE_COUNTIES.length - withAny.size)} of ${NE_COUNTIES.length}`, "counties have no licensed hospital"],
  ]);
}

function sortRows(rows) {
  const { key, dir } = state.sort;
  return rows.sort((a, b) => (typeof a[key] === "string" ? a[key].localeCompare(b[key]) : a[key] - b[key]) * dir);
}

const COLS = [
  ["hospitals", "Hospitals", true],
  ["beds", "Licensed beds", true],
  ["bedChange", "Change in beds", true],
  ["criticalAccess", "Critical access", true],
  ["swingBeds", "With swing beds", true],
];

function header(cols) {
  return cols.map(([k, label, isNum]) => {
    const active = state.sort.key === k;
    const aria = active ? ` aria-sort="${state.sort.dir > 0 ? "ascending" : "descending"}"` : "";
    return `<th scope="col" class="${isNum ? "n" : ""}"${aria}><button type="button" data-sort="${k}">${label}${active ? (state.sort.dir > 0 ? " ▲" : " ▼") : ""}</button></th>`;
  }).join("");
}

function renderTable(rows, keyLabel, caption, linkCounties) {
  const max = Math.max(...rows.map((r) => r.beds), 1);
  const head = header([[keyLabel, keyLabel === "county" ? "County" : "City", false], ...COLS]);
  const body = sortRows(rows).map((r) => {
    const place = linkCounties ? `<button type="button" class="link" data-county="${r[keyLabel]}">${r[keyLabel]}</button>` : r[keyLabel];
    return `<tr><th scope="row">${place}</th><td class="n">${fmt(r.hospitals)}</td>
      <td class="n">${fmt(r.beds)}<span class="bar" style="width:${Math.round((r.beds / max) * 60)}px" aria-hidden="true"></span></td>
      <td class="n">${signed(r.bedChange)}</td><td class="n">${fmt(r.criticalAccess)}</td><td class="n">${fmt(r.swingBeds)}</td></tr>`;
  }).join("");
  return `<div class="table-wrap"><table><caption>${caption}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function hospitalRows(rows) {
  return rows.map((r) => ({
    hospital: r.name, city: r.city, county: r.county, type: r.type, beds: r.beds,
    swingBeds: r.swing ? "Yes" : "No", accreditation: r.accreditation, licensee: r.licensee,
    license: r.license, bedCountMissing: r.bedsMissing ? "Yes" : "No",
    otherLocations: r.locations.length, otherLocationList: r.locations.join(" | "),
  }));
}

function renderView() {
  const q = state.search.trim().toLowerCase();
  let html = "";
  if (!state.county) {
    let counties = table(state, (r) => r.county, "county", NE_COUNTIES);
    if (q) counties = counties.filter((r) => r.county.toLowerCase().includes(q));
    html += `<h3>Counties</h3>`;
    html += counties.length
      ? renderTable(counties, "county", `${counties.length} counties, including those with no licensed hospital. Pick a county name for its hospitals.`, true)
      : `<p class="note">No county matches “${escapeHtml(state.search)}”.</p>`;
    let cities = [];
    if (q) {
      cities = table(state, (r) => `${r.city}, ${r.county} County`, "city").filter((r) => r.city.toLowerCase().includes(q));
      if (cities.length) html += `<h3>Cities</h3>` + renderTable(cities, "city", `Cities matching “${escapeHtml(state.search)}”.`, false);
    }
    if (!q) {
      const kinds = [...summarize(state.latest, (r) => r.type)].sort((a, b) => b[1].hospitals - a[1].hospitals);
      html += `<h3>Kinds of hospitals</h3><div class="table-wrap"><table><caption>Licensed hospitals statewide by license type.</caption>
        <thead><tr><th scope="col">Type</th><th scope="col" class="n">Hospitals</th><th scope="col" class="n">Licensed beds</th></tr></thead><tbody>
        ${kinds.map(([k, v]) => `<tr><th scope="row">${k}</th><td class="n">${fmt(v.hospitals)}</td><td class="n">${fmt(v.beds)}</td></tr>`).join("")}
        </tbody></table></div>`;
    }
    state.current = counties.concat(cities);
  } else {
    const c = state.county;
    const sub = { latest: state.latest.filter((r) => r.county === c), previous: state.previous.filter((r) => r.county === c) };
    const t = table(sub, () => c, "county", [c])[0];
    html += `<p><button type="button" class="link" data-county="">← All counties</button></p>`;
    html += `<h3>${c} County</h3><div class="stats">${statCards([
      [fmt(t.hospitals), "licensed hospitals"],
      [fmt(t.beds), "licensed beds"],
      [signed(t.bedChange), "change in beds since the last roster"],
      [fmt(t.criticalAccess), "critical access hospitals"],
    ])}</div>`;
    if (!sub.latest.length) {
      html += `<p class="note">${c} County has no licensed hospital on the newest roster.</p>`;
      state.current = [t];
    } else {
      let hs = [...sub.latest].sort((a, b) => b.beds - a.beds);
      if (q) hs = hs.filter((r) => (r.name + " " + r.city + " " + r.licensee).toLowerCase().includes(q));
      html += `<div class="table-wrap"><table><caption>Licensed hospitals in ${c} County, largest first.</caption>
        <thead><tr><th scope="col">Hospital</th><th scope="col">City</th><th scope="col">Type</th><th scope="col" class="n">Beds</th><th scope="col">Licensee</th></tr></thead><tbody>
        ${hs.map((r) => `<tr><th scope="row">${r.named ? escapeHtml(r.name) : `<span class="muted">${escapeHtml(r.name)}</span>`}${r.locations.length
            ? `<details><summary>${fmt(r.locations.length)} other location${r.locations.length === 1 ? "" : "s"}</summary><ul>${r.locations.map((l) => `<li>${escapeHtml(titleCase(l))}</li>`).join("")}</ul></details>` : ""}</th>
          <td>${r.city}</td><td>${r.type}${r.swing ? ` <span class="tag">Swing beds</span>` : ""}</td>
          <td class="n">${r.bedsMissing ? `<span class="muted">Not listed*</span>` : fmt(r.beds)}</td><td>${r.licensee ? escapeHtml(r.licensee) : `<span class="muted">Not listed</span>`}</td></tr>`).join("")}
        </tbody></table></div>`;
      if (hs.some((r) => r.bedsMissing)) html += `<p class="note">* The total licensed beds are blank for this hospital in the parsed roster, so it counts as zero in the totals above. Check the state's roster for its number.</p>`;
      state.current = hospitalRows(hs);
    }
    const { opened, closed } = changes();
    const list = (rows) => rows.length ? `<ul>${rows.map((r) => `<li>${escapeHtml(r.name)}, ${r.city} (${fmt(r.beds)} beds)</li>`).join("")}</ul>` : `<p class="note">None.</p>`;
    html += `<h3>Since the last roster</h3><div class="changes">
      <div><h4>Opened</h4>${list(opened.filter((r) => r.county === c))}</div>
      <div><h4>Closed or no longer listed</h4>${list(closed.filter((r) => r.county === c))}</div></div>`;
  }
  $("view").innerHTML = html;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function toCSV(rows) {
  if (!rows || !rows.length) return "";
  const keys = Object.keys(rows[0]);
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
}

function download() {
  const blob = new Blob([toCSV(state.current)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = state.county ? `hospitals-${state.county.toLowerCase().replace(/\s+/g, "-")}-county.csv` : "hospitals-by-county.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

function setCounty(c) {
  state.county = c;
  $("county").value = c;
  history.replaceState(null, "", c ? `#county=${encodeURIComponent(c)}` : location.pathname);
  renderView();
}

async function init() {
  const [a, b] = await Promise.all(["data/latest.csv", "data/previous.csv"].map((u) => fetch(u).then((r) => r.text())));
  state.latest = clean(parseCSV(a));
  state.previous = clean(parseCSV(b));

  $("county").insertAdjacentHTML("beforeend", NE_COUNTIES.map((c) => `<option>${c}</option>`).join(""));
  $("asof").textContent = `Newest roster downloaded ${state.latest[0]?.date}; changes compare it with the roster downloaded ${state.previous[0]?.date}.`;

  $("county").addEventListener("change", (e) => setCounty(e.target.value));
  $("search").addEventListener("input", (e) => { state.search = e.target.value; renderView(); });
  $("dl-view").addEventListener("click", download);
  $("view").addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]");
    if (s) {
      const k = s.dataset.sort;
      state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : (k === "county" || k === "city" ? 1 : -1) };
      renderView();
      return;
    }
    const c = e.target.closest("[data-county]");
    if (c) { state.search = ""; $("search").value = ""; setCounty(c.dataset.county); }
  });

  renderStatewide();
  const m = location.hash.match(/county=([^&]+)/);
  const fromHash = m ? decodeURIComponent(m[1]) : "";
  setCounty(NE_COUNTIES.includes(fromHash) ? fromHash : "");
}

init().catch((err) => {
  $("view").innerHTML = `<p class="note">The data didn't load. ${escapeHtml(String(err))}</p>`;
});
