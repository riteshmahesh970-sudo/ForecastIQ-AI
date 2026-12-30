export function assert(ok, message) {
  if (!ok) throw new Error(message);
}
export const mean = (a) =>
  a.length ? a.reduce((s, n) => s + n, 0) / a.length : 0;
export const sd = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((n) => (n - m) ** 2)));
};
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const round = (x) => Math.round(x * 100) / 100;
export const iso = (ts) => new Date(ts).toISOString().slice(0, 10);
export const day = (d, i = 1) => iso(Date.parse(d) + 86400000 * i);
export const weekday = (d) => new Date(d).getUTCDay();
export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function demoMarkets() {
  const r = rng(1523),
    normal = () =>
      Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(6.283185 * r());
  let a = 480,
    b = 335,
    rows = [],
    i = 0,
    drift = 0;
  for (let d = "2020-01-01"; d <= "2025-12-31"; d = day(d)) {
    if (!weekday(d) || weekday(d) === 6) continue;
    if (i % 32 === 0) drift = normal() * 0.00265 + 0.00062;
    let z = normal(),
      v = 0.009 + 0.004 * Math.sin(i / 43),
      o = a * Math.exp(normal() * 0.0035),
      bo = b * Math.exp(normal() * 0.003);
    a = o * Math.exp(drift + z * v);
    b =
      bo *
      Math.exp(
        0.00045 +
          v * (0.47 * z + 0.74 * normal()) +
          0.034 * Math.log((0.7 * a) / b),
      );
    rows.push({
      date: d,
      open: round(o),
      high: round(Math.max(o, a) * (1 + 0.008 * r())),
      low: round(Math.min(o, a) * (1 - 0.008 * r())),
      close: round(a),
      volume: Math.round(1e6 * r() + 100000),
      peerOpen: round(bo),
      peerClose: round(b),
    });
    i++;
  }
  return rows;
}
export function demoSales() {
  let rows = [["date", "item", "units", "stockout"]],
    r = rng(192);
  for (let d = "2025-05-01", i = 0; d <= "2025-12-31"; d = day(d), i++)
    for (let [name, base] of [
      ["Masala dosa", 70],
      ["Filter coffee", 132],
      ["Veg sandwich", 54],
    ]) {
      let v = Math.round(
        base * (weekday(d) % 6 === 0 ? 1.32 : 1) + i * 0.065 + r() * 18 - 9,
      );
      rows.push([d, name, "" + v, "0"]);
    }
  return rows;
}
export function demoMoney() {
  let rows = [["date", "category", "amount", "type"]],
    r = rng(99);
  for (let m = 1; m <= 12; m++) {
    const d = "2025-" + String(m).padStart(2, "0") + "-01";
    rows.push(
      [d, "Income", "42000", "income"],
      [day(d, 2), "Rent", "12000", "expense"],
    );
    for (let i = 0; i < 25; i++)
      rows.push([
        day(d, i + 2),
        ["Food", "Travel", "Shopping", "Utilities"][i % 4],
        "" + Math.round(r() * 860 + 105),
        "expense",
      ]);
  }
  return rows;
}
export function tableSize(rows) {
  assert(rows.length > 1, "Include a header row and at least one record.");
  const header = rows[0].map((c) => String(c).trim());
  assert(
    header.length <= 64 &&
      header.every((c) => c && c.length <= 120) &&
      new Set(header.map((c) => c.toLowerCase())).size === header.length,
    "Use 1–64 unique, nonempty column names.",
  );
  assert(
    rows.length <= 20001 && rows.length * header.length <= 320000,
    "Limit the sheet to 20,000 rows and 320,000 cells.",
  );
  rows[0] = header;
  for (let i = 1; i < rows.length; i++)
    assert(
      rows[i].length === header.length &&
        rows[i].every((c) => c.length <= 4096),
      "Check row " + (i + 1) + " for missing columns or a very long cell.",
    );
  return rows;
}
export function csvParse(txt) {
  txt = txt.replace(/^\uFEFF/, "");
  assert(txt.length <= 4e6, "Limit the file to 4 MB.");
  const sep = txt.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : ",";
  let val = "",
    row = [],
    rows = [],
    quote = false,
    closed = false;
  const end = () => {
    row.push(val.trim());
    assert(row.length <= 64, "At most 64 columns.");
    val = "";
    closed = false;
  };
  for (let i = 0; i <= txt.length; i++) {
    const c = txt[i] ?? "\n";
    if (quote) {
      if (c === '"') {
        if (txt[i + 1] === '"') {
          val += '"';
          i++;
        } else {
          quote = false;
          closed = true;
        }
      } else val += c;
    } else if (c === sep) end();
    else if (c === "\n" || c === "\r") {
      end();
      if (row.some(Boolean)) rows.push(row);
      row = [];
      assert(rows.length < 20002, "Limit of 20,000 records.");
    } else if (c === '"' && val === "" && !closed) quote = true;
    else {
      assert(
        !closed || c === " ",
        "Unexpected character after a quoted field.",
      );
      val += c;
    }
  }
  assert(!quote, "Unclosed quote in CSV.");
  return tableSize(rows);
}
export function csvString(rows) {
  return rows
    .map((r) =>
      r
        .map((val) => {
          let v = String(val ?? "");
          if (/^\s*[=+\-@\t\r]/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v))
            v = "'" + v;
          return '"' + v.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
export const isDate = (d) =>
  /^(19|20)\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  iso(Date.parse(d)) === d;
export function num(v) {
  const s = String(v ?? "")
    .trim()
    .replace(/^₹\s*/, "");
  if (!/^[-+]?(?:[0-9]+|[0-9]{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(s))
    return NaN;
  let n = Number(s.replaceAll(",", ""));
  return Math.abs(n) <= 1e12 ? n : NaN;
}
const aliases = {
  date: ["date", "timestamp", "tradedate"],
  close: ["close", "closeprice"],
  open: ["open", "openprice"],
  high: ["high", "highprice"],
  low: ["low", "lowprice"],
  units: ["units", "unitssold", "quantity", "sales"],
  item: ["item", "product", "sku"],
  peeropen: ["peeropen", "open2"],
  peerclose: ["peerclose", "close2"],
};
export const fields = {
  markets: ["date", "open", "high", "low", "close"],
  sales: ["date", "item", "units"],
  money: ["date", "category", "amount", "type"],
};
export function normalize(rows, type) {
  if (type === "explore") return rows;
  let head = rows[0].map((s) => s.toLowerCase().replace(/[ _-]/g, ""));
  const locate = (n) => head.findIndex((c) => (aliases[n] || [n]).includes(c));
  let needed = fields[type];
  let missing = needed.filter((k) => locate(k) < 0);
  assert(
    !missing.length,
    "Missing columns — " + missing.join(", ") + ". Try the sample template.",
  );
  let peer = locate("peerclose") >= 0 || locate("peeropen") >= 0;
  if (type === "markets" && peer)
    assert(
      locate("peerclose") >= 0 && locate("peeropen") >= 0,
      "Pairs need both peerOpen and peerClose.",
    );
  let seen = new Set(),
    data = rows.slice(1).map((row, i) => {
      let get = (k) => row[locate(k)] || "",
        date = get("date"),
        line = "Row " + (i + 2) + " — ";
      assert(isDate(date), line + "use YYYY-MM-DD dates.");
      if (type === "money") {
        const amount = num(get("amount")),
          category = get("category"),
          kind = get("type").toLowerCase();
        assert(
          amount >= 0 && category && ["income", "expense"].includes(kind),
          line + "use a category, a positive amount and income or expense.",
        );
        return { date, amount, category, type: kind };
      }
      let key = date + (type === "sales" ? get("item") : "");
      assert(
        !seen.has(key),
        line + "duplicate date for this series. Aggregate it first.",
      );
      seen.add(key);
      if (type === "sales") {
        const units = num(get("units")),
          item = get("item"),
          flag = get("stockout").toLowerCase();
        assert(
          Number.isInteger(units) &&
            units >= 0 &&
            item &&
            ["", "1", "0", "yes", "no", "true", "false"].includes(flag),
          line + "check item, whole units and optional stockout flag.",
        );
        return {
          date,
          item,
          units,
          stockout: ["1", "true", "yes"].includes(flag),
        };
      }
      let [open, high, low, close, volume, peerOpen, peerClose] = [
        "open",
        "high",
        "low",
        "close",
        "volume",
        "peeropen",
        "peerclose",
      ].map((k) => num(get(k)));
      assert(
        low >= 0.0001 &&
          high >= Math.max(open, close) &&
          low <= Math.min(open, close),
        line + "invalid open, high, low or close.",
      );
      if (peer)
        assert(
          peerOpen >= 0.0001 && peerClose >= 0.0001,
          line + "invalid peer prices.",
        );
      return {
        date,
        open,
        high,
        low,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
        ...(peer ? { peerOpen, peerClose } : {}),
      };
    });
  data.sort((a, b) => a.date.localeCompare(b.date));
  if (type === "markets")
    assert(
      data.length >= 65 && data.length <= 6000,
      "Use 65–6,000 daily bars of one instrument.",
    );
  return data;
}
export const marketRows = (m) => [
  ["date", "open", "high", "low", "close", "volume", "peerOpen", "peerClose"],
  ...m.map((b) =>
    [
      b.date,
      b.open,
      b.high,
      b.low,
      b.close,
      b.volume,
      b.peerOpen,
      b.peerClose,
    ].map((x) => String(x ?? "")),
  ),
];
export function profile(rows) {
  let body = rows.slice(1),
    keys = body.map((r) => JSON.stringify(r)),
    unique = new Set(keys);
  let columns = rows[0].map((name, i) => {
    const vals = body.map((row) => row[i]).filter((v) => v !== ""),
      nums = vals.map(num).filter(Number.isFinite),
      numeric = nums.length > 0 && nums.length === vals.length;
    return {
      name,
      i,
      missing: body.length - vals.length,
      distinct: new Set(vals).size,
      numeric,
      avg: numeric ? mean(nums) : null,
      min: numeric ? Math.min(...nums) : null,
      max: numeric ? Math.max(...nums) : null,
    };
  });
  return {
    columns,
    duplicates: body.length - unique.size,
    missing: columns.reduce((s, c) => s + c.missing, 0),
  };
}
