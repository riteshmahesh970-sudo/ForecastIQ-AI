import { csvParse, tableSize, assert, csvString, iso } from "./data.mjs";
import { Unzip, UnzipInflate, strFromU8 } from "fflate";
export const load = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem("fi.1." + k)) ?? d;
  } catch {
    return d;
  }
};
export const save = (k, d) => {
  try {
    localStorage.setItem("fi.1." + k, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
};
export function download(name, txt) {
  if (window.ForecastFiles) {
    window.ForecastFiles.save(name, txt);
    return;
  }
  const u = URL.createObjectURL(
    new Blob(["\uFEFF", txt], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
export function toCsv(name, rows) {
  download(name + ".csv", csvString(rows));
}
export async function importFile(f) {
  assert(
    f && f.size && f.size <= 4000000,
    "Choose a CSV or XLSX file up to 4 MB.",
  );
  if (!/\.xlsx$/i.test(f.name)) return csvParse(await f.text());
  const archive = new Uint8Array(await f.arrayBuffer());
  const files = new Map();
  let bytes = 0;
  const zip = new Unzip((entry) => {
    if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/i.test(entry.name))
      return;
    const parts = [];
    entry.ondata = (error, chunk, last) => {
      if (error) throw error;
      bytes += chunk.length;
      assert(bytes <= 10000000, "Worksheet exceeds 10 MB expanded.");
      parts.push(chunk);
      if (last) {
        const buf = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
        let offset = 0;
        for (let p of parts) {
          buf.set(p, offset);
          offset += p.length;
        }
        const s = strFromU8(buf);
        assert(!/<!DOCTYPE|<!ENTITY/i.test(s), "Unsupported XML.");
        const doc = new DOMParser().parseFromString(s, "application/xml");
        assert(!doc.querySelector("parsererror"), "Invalid spreadsheet XML.");
        files.set(entry.name, doc);
      }
    };
    entry.start();
  });
  zip.register(UnzipInflate);
  for (let i = 0; i < archive.length; i += 1024)
    zip.push(archive.subarray(i, i + 1024), i + 1024 >= archive.length);
  const doc = files.get("xl/worksheets/sheet1.xml");
  assert(doc, "Save the first worksheet as CSV or standard XLSX.");
  const shared = Array.from(
    files.get("xl/sharedStrings.xml")?.getElementsByTagName("si") || [],
    (n) => n.textContent,
  );
  let rows = [];
  for (let tr of doc.getElementsByTagName("row")) {
    let row = [];
    for (let c of tr.getElementsByTagName("c")) {
      let col = (c.getAttribute("r") || "").match(/^[A-Z]+/)?.[0] || "";
      let k = [...col].reduce((s, n) => s * 26 + n.charCodeAt(0) - 64, 0) - 1;
      assert(k >= 0 && k < 64, "Use at most 64 columns.");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "",
        t = c.getAttribute("t");
      assert(
        !c.getElementsByTagName("f").length,
        "Export values only. Formulas are not supported.",
      );
      let cell =
        (t === "s" ? shared[+v] : t === "inlineStr" ? c.textContent : v) ?? "";
      if (rows.length && /^date$/i.test(rows[0][k]) && /^\d{5}$/.test(cell))
        cell = iso((+cell - 25569) * 86400000);
      row[k] = cell.trim();
    }
    if (row.some(Boolean)) rows.push(row);
  }
  assert(rows.length, "Empty sheet.");
  return tableSize(
    rows.map((r) =>
      Array.from(
        { length: Math.max(rows[0].length, r.length) },
        (_, i) => r[i] || "",
      ),
    ),
  );
}
