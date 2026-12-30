import test from "node:test";
import assert from "node:assert/strict";
import {
  demoMarkets,
  demoMoney,
  demoSales,
  marketRows,
  csvParse,
  csvString,
  normalize,
  profile,
  mean,
} from "./data.mjs";
import {
  defaults,
  simulate,
  run,
  compareStrategies,
  methods,
  parseIdea,
  rsi,
} from "./engine.mjs";
import { research, replay, tone } from "./research.mjs";
import { forecast, regression, budget } from "./learning.mjs";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { zipSync, strToU8 } from "fflate";
import { importFile } from "./io.mjs";
const b = demoMarkets().slice(-220),
  c = { ...defaults, span: 90 },
  sales = normalize(demoSales(), "sales");
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + " vs " + y);
test("CSV quotes, newlines and tab headers", () => {
  assert.deepEqual(csvParse('id,note\r\n1,"one, ""two""\nthree"'), [
    ["id", "note"],
    ["1", 'one, "two"\nthree'],
  ]);
  assert.equal(csvParse("X\tY\n3\t4")[1][1], "4");
});
test("export escapes spreadsheet formulas without changing negative numbers", () => {
  assert.equal(csvString([["=1+2", "-34"]]), '"\'=1+2","-34"');
});
test("reject malformed or unbounded rows", () => {
  for (let s of ["a,b\n2", "a,A\n1,2", 'a\n"abc', "a\n" + "1".repeat(4097)])
    assert.throws(() => csvParse(s));
});
test("round trip market file and sort", () => {
  let [h, ...rows] = marketRows(b);
  assert.deepEqual(
    normalize(csvParse(csvString([h, ...rows.reverse()])), "markets"),
    b,
  );
});
test("reject duplicate dates, impossible dates and bad candles", () => {
  for (let [k, v] of [
    [0, b[1].date],
    [0, "2024-02-30"],
    [1, "0"],
    [2, "10"],
    [4, "NaN"],
  ]) {
    let rows = marketRows(b);
    rows[1][k] = v;
    assert.throws(() => normalize(rows, "markets"));
  }
});
test("no peer means no pairs strategy", () =>
  assert.throws(() =>
    simulate(
      b.map(({ peerOpen, peerClose, ...v }) => v),
      { ...c, kind: "pair" },
    ),
  ));
test("invalid risk inputs blocked", () => {
  for (let o of [
    { fee: -1 },
    { slow: 2 },
    { capital: 0 },
    { kind: "unknown" },
    { allocation: 200 },
    { fast: 1.5 },
  ])
    assert.throws(() => run(b, { ...c, ...o }));
});
test("no movement flat RSI and no crossover", () => {
  const flat = b.map((x) => ({ ...x, open: 1, close: 1, low: 1, high: 1 }));
  assert.equal(rsi(flat, 20, 14), 50);
  let r = run(flat, c);
  assert.equal(r.rate, null);
  assert.equal(r.gain, 0);
  assert.equal(r.sharpe, null);
});
test("both sides charged and only whole units purchased", () => {
  let z = b.map((x) => ({ ...x, open: 100, close: 100 })),
    v = simulate(z, { ...c, capital: 1000, kind: "hold" });
  assert.equal(v.trades[0].qty, 9);
  near(v.costs, 1.8);
  near(v.value, 998.2);
});
test("a drawdown halt uses the next open, including a gap", () => {
  let z = b.map((x) => ({ ...x, open: 100, close: 100 }));
  z[131].close = 81;
  z[132].open = 60;
  let v = simulate(z, {
    ...c,
    capital: 1000,
    kind: "hold",
    stop: 10,
    fee: 0,
    slip: 0,
  });
  assert.equal(v.value, 600);
  assert.equal(v.trades.length, 1);
  assert.equal(v.trades[0].out, z[132].date);
  assert.equal(v.stopped, true);
});
for (let kind of Object.keys(methods)) {
  test(kind + " • no future prices affect an earlier decision or fill", () => {
    let conf = { ...c, kind },
      a = simulate(b, conf),
      changed = simulate(
        b.map((v, i) =>
          i < 200 ? v : { ...v, open: v.open * 1.3, close: v.close * 0.6 },
        ),
        conf,
      );
    assert.deepEqual(a.curve.slice(0, -20), changed.curve.slice(0, -20));
    near(
      a.gain,
      a.trades.reduce((s, v) => s + v.pnl, 0),
    );
    for (let t of a.trades) assert.ok(t.date > t.signal && t.out >= t.date);
    if (kind === "neural") assert.ok(a.fits > 0);
  });
}
test("comparison aligned across all seven strategies", () => {
  let z = compareStrategies(b, c);
  assert.equal(z.length, 7);
  assert.equal(new Set(z.map((x) => x.date)).size, 1);
});
test("local strategy parser understands rupees and durations", () => {
  let q = parseIdea("moving average 5/20 for five years using ₹1 lakh");
  assert.equal(q.capital, 100000);
  assert.equal(q.span, 1260);
  assert.equal(q.fast, 5);
  assert.equal(q.slow, 20);
  assert.equal(parseIdea("RSI 14 day for six months").span, 126);
  assert.throws(() => parseIdea("magical gains"));
});
test("journal round trip uses next open and rejects negative cash", () => {
  const orders = [
      { at: 16, side: "Buy", qty: 4 },
      { at: 17, side: "Sell", qty: 4 },
    ],
    a = replay(b, c, 15, 17, orders);
  near(a.cash, c.capital + 4 * (b[17].open * 0.999 - b[16].open * 1.001));
  assert.throws(() =>
    replay(b, c, 15, 16, [{ at: 16, side: "Buy", qty: 1e8 }]),
  );
});
test("research generates eight reviews using actual risk results", () => {
  let v = research(b, c, run(b, c), "Demo market", "growth loss");
  assert.equal(v.length, 8);
  assert.equal(tone("profit warning").score, 0);
  assert.match(v[6][2], /Simulated/);
});
test("stockouts and missing dates disable next day when a lag is missing", () => {
  let item = "Filter coffee",
    raw = sales.filter((r) => r.item === item),
    z = forecast(raw, item);
  assert.ok(z.pred > 0);
  let y = forecast(
    raw.map((v, i) => (i === raw.length - 1 ? { ...v, stockout: true } : v)),
    item,
  );
  assert.equal(y.pred, null);
  assert.equal(
    forecast(
      raw.filter((v, i) => i !== raw.length - 7),
      item,
    ).pred,
    null,
  );
});
test("final test does not choose the sales model", () => {
  const item = "Masala dosa",
    raw = sales.filter((r) => r.item === item),
    v = forecast(raw, item);
  let p = forecast(
    raw.map((z, i) => (i === raw.length - 1 ? { ...z, units: 5000 } : z)),
    item,
  );
  assert.equal(p.win.name, v.win.name);
  near(p.win.points.at(-1).pred, v.win.points.at(-1).pred);
});
test("budget skips estimates for missing months", () => {
  const a = normalize(demoMoney(), "money"),
    z = budget(a);
  assert.equal(z.pred, mean(z.months.slice(-3).map((m) => m.expense)));
  assert.equal(
    budget(a.filter((m) => !m.date.startsWith("2025-11"))).pred,
    null,
  );
});
test("duplicate reporting and held-out regression", () => {
  let rows = [
    ["a", "b"],
    ...Array.from({ length: 80 }, (_, i) => [String(i), String(3 * i + 7)]),
  ];
  assert.equal(profile([...rows, rows[1]]).duplicates, 1);
  let m = regression(rows, [0], 1);
  assert.ok(m.win.mae < 3);
  assert.equal(m.models.length, 4);
  assert.throws(() => regression(rows, [1], 1));
});
test("XLSX first sheet and formula refusal", async () => {
  const win = new JSDOM("").window;
  globalThis.DOMParser = win.DOMParser;
  const file = (s) => ({
    name: "f.xlsx",
    size: 500,
    arrayBuffer: async () =>
      zipSync({
        "xl/worksheets/sheet1.xml": strToU8(
          '<sheetData><row><c r="A1" t="inlineStr"><is><t>date</t></is></c></row><row><c r="A2">' +
            s +
            "</c></row></sheetData>",
        ),
      }).buffer,
  });
  try {
    let rows = await importFile(file("<v>45658</v>"));
    assert.equal(rows[1][0], "2025-01-01");
    await assert.rejects(() => importFile(file("<f>1+1</f>")));
  } finally {
    win.close();
    delete globalThis.DOMParser;
  }
});
test("offline packaged app covers navigation, simulated orders, theme and training", async () => {
  let errors = [],
    vc = new VirtualConsole()
      .on("jsdomError", (e) => errors.push(e.message))
      .on("error", (e) => errors.push(String(e)));
  let dom = new JSDOM(readFileSync("dist/index.html", "utf8"), {
    url: "https://forecastiq.invalid",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      Object.assign(w, {
        TextDecoder,
        TextEncoder,
        scrollTo() {},
        fetch() {
          throw Error("unexpected network");
        },
      });
    },
  });
  try {
    let d = dom.window.document,
      wait = async (f) => {
        for (let i = 0; i < 160; i++) {
          if (f()) return;
          await new Promise((r) => setTimeout(r, 25));
        }
        throw Error(errors.join(";") + d.body.textContent.slice(0, 130));
      };
    const btn = (t) =>
      [...d.querySelectorAll("button")].find(
        (el) => el.textContent.trim() === t,
      );
    await wait(() => btn("Paper trading"));
    let click = async (t) => {
      await wait(() => btn(t));
      btn(t).click();
      await new Promise((r) => setTimeout(r, 25));
    };
    for (const action of [
      "Candles",
      "Drawdown",
      "Equity",
      "Compare strategies",
    ])
      await click(action);
    await wait(() => d.querySelectorAll("tbody tr").length === 7);
    for (const action of [
      "Paper trading",
      "Buy at next open",
      "Sell all at next open",
      "Research desk",
      "Save brief",
      "Demand forecast",
      "Personal finance",
      "Data explorer",
      "Train & compare",
    ])
      await click(action);
    await wait(() => btn("Export test results"));
    await click("Light mode");
    assert.equal(d.documentElement.dataset.theme, "light");
    assert.deepEqual(errors, []);
  } finally {
    dom.window.close();
  }
});
