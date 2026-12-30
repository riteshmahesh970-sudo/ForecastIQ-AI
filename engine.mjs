import { mean, sd, clamp, assert } from "./data.mjs";
import { fit } from "./learning.mjs";
export const methods = {
  sma: [
    "Moving average",
    "Hold when the fast average is above the slow average. Otherwise hold cash.",
  ],
  rsi: [
    "RSI reversal",
    "Enter when the rolling RSI recovers above 30. Exit when it falls back below 70.",
  ],
  breakout: [
    "Price breakout",
    "Enter above the previous slow-window high. Exit below the previous fast-window low.",
  ],
  momentum: [
    "Momentum",
    "Hold if the return over the slow window is positive. Otherwise hold cash.",
  ],
  pair: [
    "Pairs rotation",
    "When the primary-to-peer price ratio falls one standard deviation below its mean, hold the primary. Switch to the peer above one deviation. Long only.",
  ],
  neural: [
    "Neural forecast",
    "Refit a small neural network every 63 bars on up to 252 completed examples. Hold when predicted open-to-open return exceeds round-trip costs.",
  ],
  hold: [
    "Buy and hold",
    "Buy on the first test open. Close at the last test close.",
  ],
};
export const defaults = {
  kind: "sma",
  fast: 10,
  slow: 35,
  capital: 1000000,
  fee: 5,
  slip: 5,
  span: 252,
  allocation: 100,
  stop: 0,
};
export function validate(c, bars) {
  assert(Object.hasOwn(methods, c.kind), "Unknown strategy.");
  const check = (k, min, max, whole = true) =>
    assert(
      Number.isFinite(c[k]) &&
        c[k] >= min &&
        c[k] <= max &&
        (!whole || Number.isInteger(c[k])),
      k + " must be " + min + "–" + max + (whole ? " (whole number)." : "."),
    );
  check("capital", 100, 1e9, false);
  check("fast", 2, 100);
  check("slow", 3, 250);
  check("fee", 0, 500, false);
  check("slip", 0, 500, false);
  check("span", 0, 6000);
  check("allocation", 1, 100);
  check("stop", 0, 90, false);
  if (["sma", "breakout"].includes(c.kind))
    assert(
      c.fast < c.slow,
      "The fast window must be shorter than the slow window.",
    );
  if (c.kind === "pair")
    assert(
      bars.every((b) => b.peerOpen && b.peerClose),
      "Add peerOpen and peerClose for the second asset.",
    );
  let warm =
    c.kind === "neural"
      ? 90
      : c.kind === "hold"
        ? 1
        : c.kind === "rsi"
          ? c.fast + 1
          : c.slow + 1;
  let start = Math.max(warm, bars.length - (c.span || bars.length));
  assert(
    bars.length - start >= 10,
    "Too few rows after warm-up. Reduce the window or load more history.",
  );
  return start;
}
export function sma(bars, i, n) {
  let x = 0;
  for (let j = i + 1 - n; j <= i; j++) x += bars[j].close;
  return x / n;
}
export function rsi(bars, i, n) {
  let up = 0,
    down = 0;
  for (let j = i + 1 - n; j <= i; j++) {
    const diff = bars[j].close - bars[j - 1].close;
    up += Math.max(diff, 0);
    down += Math.max(-diff, 0);
  }
  return up + down ? (100 * up) / (up + down) : 50;
}
function features(b, i) {
  let ret = (n) => b[i].close / b[i - n].close - 1;
  return [
    ret(1),
    ret(5),
    ret(20),
    rsi(b, i, 14) / 100,
    b[i].close / sma(b, i, 10) - 1,
    (b[i].high - b[i].low) / b[i].open,
  ];
}
function decide(b, i, c, held, state) {
  const price = b[i].close,
    f = c.fast,
    n = c.slow;
  switch (c.kind) {
    case "sma":
      return +(sma(b, i, f) > sma(b, i, n));
    case "rsi": {
      let a = rsi(b, i - 1, f),
        v = rsi(b, i, f);
      return held ? +(a < 70 || v >= 70) : +(a <= 30 && v > 30);
    }
    case "breakout":
      return held
        ? +(price >= Math.min(...b.slice(i - f, i).map((z) => z.low)))
        : +(price > Math.max(...b.slice(i - n, i).map((z) => z.high)));
    case "momentum":
      return +(price > b[i - n].close);
    case "pair": {
      const ratios = b
          .slice(i + 1 - n, i + 1)
          .map((q) => Math.log(q.close / q.peerClose)),
        z = (ratios.at(-1) - mean(ratios)) / (sd(ratios) || 1);
      return z < -1 ? 1 : z > 1 ? 2 : held;
    }
    case "neural": {
      if (!state.f || i - state.asof >= 63) {
        // Example j can be labelled only when open j+2 has been observed.
        let train = [];
        for (let j = Math.max(20, i - 253); j <= i - 2; j++)
          train.push({
            x: features(b, j),
            y: (b[j + 2].open / b[j + 1].open - 1) * 100,
          });
        state.f = fit(train, "neural", 9);
        state.asof = i;
        state.fits++;
      }
      return +(state.f(features(b, i)) > (2 * (c.fee + c.slip)) / 100);
    }
    default:
      return 1;
  }
}
export const px = (b, k, at) =>
  k === 2 ? b[at === "open" ? "peerOpen" : "peerClose"] : b[at];
export function account(capital) {
  return {
    cash: capital,
    qty: 0,
    asset: 0,
    cost: 0,
    trades: [],
    entry: null,
    fees: 0,
  };
}
export const nav = (acct, b) =>
  acct.cash + acct.qty * px(b, acct.asset, "close");
export function enter(book, price, date, qty, c, asset = 1, signal = null) {
  const fees = (qty * price * (c.slip + c.fee)) / 10000,
    spent = qty * price + fees;
  assert(
    Number.isSafeInteger(qty) &&
      qty > 0 &&
      !book.qty &&
      spent <= book.cash + 1e-7,
    "Choose a whole quantity within available cash.",
  );
  book.cash -= spent;
  book.qty = qty;
  book.fees += fees;
  book.cost = spent;
  book.asset = asset;
  book.entry = { date, price, qty, asset, signal };
}
export function exit(book, price, date, c, reason = "Signal") {
  assert(book.qty > 0, "No open position.");
  let amount = book.qty * price,
    fees = (amount * (c.slip + c.fee)) / 10000,
    proceeds = amount - fees;
  book.trades.push({
    ...book.entry,
    out: date,
    exit: price,
    pnl: proceeds - book.cost,
    pct: (proceeds / book.cost - 1) * 100,
    reason,
  });
  book.cash += proceeds;
  book.fees += fees;
  book.qty = 0;
  book.asset = 0;
  book.entry = null;
  book.cost = 0;
}
export function maxQty(book, price, c) {
  return Math.floor(
    (book.cash * c.allocation) / 100 / (price * (1 + (c.fee + c.slip) / 1e4)),
  );
}
export function simulate(bars, c, commonStart) {
  let start = Math.max(validate(c, bars), commonStart || 0);
  assert(start < bars.length - 1, "Not enough shared trading dates.");
  const a = account(c.capital),
    curve = [],
    state = { fits: 0 };
  let peak = c.capital,
    draw = 0,
    exposure = 0,
    returns = [],
    last = c.capital,
    stopped = false,
    worst = 0,
    peakDate = bars[start].date,
    fallFrom = peakDate;
  for (let t = start; t < bars.length; t++) {
    let i = t - 1,
      b = bars[t],
      decision = stopped ? 0 : decide(bars, i, c, a.asset, state);
    if (decision !== a.asset) {
      if (a.qty)
        exit(
          a,
          px(b, a.asset, "open"),
          b.date,
          c,
          stopped ? "Risk limit" : "Signal",
        );
      if (decision) {
        let price = px(b, decision, "open"),
          qty = maxQty(a, price, c);
        if (qty > 0) enter(a, price, b.date, qty, c, decision, bars[i].date);
      }
    }
    const held = a.asset;
    if (held) exposure++;
    if (t === bars.length - 1 && a.qty)
      exit(a, px(b, a.asset, "close"), b.date, c, "End of test");
    let value = nav(a, b);
    if (value > peak) {
      peak = value;
      peakDate = b.date;
    }
    let dd = 100 * (value / peak - 1);
    if (dd < draw) {
      draw = dd;
      worst = curve.length;
      fallFrom = peakDate;
    }
    if (c.stop > 0 && dd <= -c.stop) stopped = true;
    returns.push(value / last - 1);
    last = value;
    curve.push({ date: b.date, value, dd, held, index: t });
  }
  let count = a.trades.length,
    win = a.trades.filter((t) => t.pnl > 0).length,
    vol = sd(returns);
  return {
    kind: c.kind,
    curve,
    trades: a.trades,
    capital: c.capital,
    value: last,
    gain: last - c.capital,
    pct: 100 * (last / c.capital - 1),
    draw,
    count,
    rate: count ? (100 * win) / count : null,
    costs: a.fees,
    sharpe: vol > 1e-10 ? (Math.sqrt(252) * mean(returns)) / vol : null,
    exposure: (100 * exposure) / curve.length,
    volatility: vol * Math.sqrt(252) * 100,
    worst: curve[worst].date,
    fallFrom,
    stopped,
    fits: state.fits,
    start,
  };
}
export function run(b, c) {
  const result = simulate(b, c),
    hold = simulate(
      b,
      { ...c, allocation: 100, stop: 0, kind: "hold" },
      result.start,
    );
  return { ...result, hold, edge: result.pct - hold.pct };
}
export function compareStrategies(b, c) {
  const configs = Object.keys(methods).flatMap((kind) => {
    try {
      let conf = { ...c, kind };
      return [{ conf, start: validate(conf, b) }];
    } catch {
      return [];
    }
  });
  const first = Math.max(...configs.map((o) => o.start));
  return configs
    .map(({ conf }) => {
      let { curve, trades, ...rest } = simulate(b, conf, first);
      return { ...rest, date: curve[0].date };
    })
    .sort((a, b) => b.pct - a.pct);
}
export function parseIdea(text, existing = defaults) {
  let v = text.toLowerCase().replaceAll(",", ""),
    kind = [
      ["rsi", "rsi"],
      ["breakout", "breakout"],
      ["momentum", "momentum"],
      ["pairs?", "pair"],
      ["neural|machine learning", "neural"],
      ["buy and hold|buy & hold", "hold"],
      ["sma|moving average|crossover", "sma"],
    ].find(([re]) => new RegExp("\\b(" + re + ")\\b").test(v))?.[1];
  assert(
    kind,
    "Choose moving average, RSI, breakout, momentum, pairs, neural or buy and hold.",
  );
  let c = { ...existing, kind },
    money =
      v.match(
        /(?:₹|rs\.?|inr|capital\s*(?:of)?|using|with)\s*₹?\s*([0-9.]+)\s*(lakh|lakhs|lac|k\b|crore)?/,
      ) || v.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|crore)/);
  if (money)
    c.capital =
      Number(money[1]) *
      ({ k: 1000, lac: 100000, lakh: 100000, lakhs: 100000, crore: 1e7 }[
        money[2]
      ] || 1);
  let windows = v.match(/(\d+)\s*(?:\/|and|vs|,|-)\s*(\d+)(?!\d)/),
    len = v.match(/(\d+)\s*(?:day|period)/);
  if (windows) {
    c.fast = +windows[1];
    c.slow = +windows[2];
  } else if (len && kind === "rsi") c.fast = +len[1];
  else if (len && kind === "momentum") c.slow = +len[1];
  let words = ["one", "two", "three", "four", "five", "six"],
    span = v.match(
      /(\d+|one|two|three|four|five|six)\s*(years?|months?|sessions?)/,
    );
  if (span)
    c.span =
      (+span[1] || words.indexOf(span[1]) + 1) *
      (span[2].startsWith("year") ? 252 : span[2].startsWith("month") ? 21 : 1);
  return c;
}
