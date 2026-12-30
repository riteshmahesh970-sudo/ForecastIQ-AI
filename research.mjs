import { mean, sd, round, assert } from "./data.mjs";
import { account, enter, exit, nav, rsi, sma, methods } from "./engine.mjs";
const pct = (n) => n.toFixed(2) + "%";
const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
export function replay(b, c, start, index, orders) {
  assert(
    start >= 0 && index >= start && index < b.length,
    "Invalid replay date.",
  );
  let a = account(c.capital),
    curve = [],
    peak = c.capital,
    draw = 0,
    j = 0,
    locked = false;
  for (let i = start; i <= index; i++) {
    const z = b[i],
      o = orders[j];
    if (o && o.at === i) {
      if (o.side === "Buy") {
        assert(
          !locked,
          "The drawdown limit was triggered. Reset to trade again.",
        );
        assert(
          o.qty * z.open * (1 + (c.fee + c.slip) / 10000) <=
            (a.cash * c.allocation) / 100 + 1e-6,
          "Above the allocation limit at the next open. Try fewer units.",
        );
        enter(a, z.open, z.date, o.qty, c, 1, b[i - 1]?.date);
      } else if (o.side === "Sell") exit(a, z.open, z.date, c, "Manual");
      else throw Error("Unknown order.");
      j++;
    }
    if (locked && a.qty) exit(a, z.open, z.date, c, "Risk limit");
    let value = nav(a, z);
    peak = Math.max(value, peak);
    draw = Math.min(draw, (value / peak - 1) * 100);
    if (c.stop && draw <= -c.stop) locked = true;
    curve.push({ date: z.date, value });
  }
  assert(j === orders.length, "Invalid replay order sequence.");
  return { ...a, draw, locked, curve, value: curve.at(-1).value };
}
export function tone(text) {
  let words = text.toLowerCase().match(/[a-z]+/g) || [];
  let positive = [
      "growth",
      "gain",
      "gains",
      "expansion",
      "beat",
      "profit",
      "rises",
      "rally",
      "record",
      "strong",
      "upgrade",
      "surge",
      "up",
    ],
    negative = [
      "drop",
      "weak",
      "decline",
      "falls",
      "downgrade",
      "miss",
      "fraud",
      "loss",
      "losses",
      "cuts",
      "warning",
      "down",
      "slump",
    ];
  let hits = words.filter((v) => positive.includes(v) || negative.includes(v)),
    score = hits.reduce((a, v) => a + (positive.includes(v) ? 1 : -1), 0);
  return { hits, score };
}
export function research(b, c, r, source, notes = "") {
  // Each reviewer reads earlier outputs. Run facts remain immutable.
  const last = b.at(-1),
    i = b.length - 1,
    window = b.slice(-21),
    gaps = b
      .slice(1)
      .filter(
        (z, j) => Date.parse(z.date) - Date.parse(b[j].date) > 86400000 * 5,
      ).length;
  const info = {
    start: b[0].date,
    end: last.date,
    gaps,
    source,
    count: b.length,
  };
  const tech = {
    rsi: rsi(b, i, 14),
    ma: sma(b, i, 20),
    move: (last.close / window[0].close - 1) * 100,
  };
  const mood = tone(notes);
  const ret = b
    .slice(-61)
    .map((z, j, s) => (j ? z.close / s[j - 1].close - 1 : 0))
    .slice(1);
  const sig = sd(ret),
    drift = mean(ret);
  const model = {
    level: last.close * (1 + drift),
    lo: last.close * (1 + drift - sig),
    hi: last.close * (1 + drift + sig),
  };
  let risk = {
    draw: r.draw,
    worst: r.worst,
    fees: r.costs,
    edge: r.edge,
    weak: r.count < 10,
  };
  const flags = [
    ...(source === "Demo market" ? ["Simulated prices."] : []),
    ...(info.gaps ? [gaps + " gaps longer than five calendar days."] : []),
    ...(risk.weak ? ["Only " + r.count + " closed trades."] : []),
    ...(risk.edge <= 0 ? ["The passive benchmark did at least as well."] : []),
    ...(r.stopped ? ["The drawdown rule halted trading."] : []),
    ...(mood.hits.length ? ["Text scores can miss negation."] : []),
  ];
  return [
    [
      "Research",
      source + " • " + info.count + " bars",
      info.start +
        " to " +
        info.end +
        ". " +
        (info.gaps ? info.gaps + " long gaps." : "No gaps over five days.") +
        " Corporate actions are not verified.",
    ],
    [
      "Technical",
      "14-day RSI " + tech.rsi.toFixed(1),
      "The last close was " +
        (last.close > tech.ma ? "above" : "at or below") +
        " the 20-day average. Change across 20 bars was " +
        pct(tech.move) +
        ".",
    ],
    [
      "Sentiment",
      mood.hits.length
        ? (mood.score > 0
            ? "Positive"
            : mood.score < 0
              ? "Negative"
              : "Mixed") + " word balance"
        : "No scored text",
      mood.hits.length
        ? "Words matched • " +
          mood.hits.slice(0, 16).join(", ") +
          ". Context is not scored."
        : "Paste English headlines or notes to count positive and negative words.",
    ],
    [
      "Prediction",
      money(model.level) + " drift scenario",
      "Applying the last 60 daily returns’ mean and one standard deviation gives " +
        money(model.lo) +
        " to " +
        money(model.hi) +
        ". This is a scenario, not a confidence interval.",
    ],
    [
      "Strategy",
      methods[c.kind][0],
      r.edge.toFixed(2) +
        " percentage points versus buy and hold over " +
        r.curve.length +
        " sessions. " +
        (r.fits ? r.fits + " rolling network fits." : "Fixed rules."),
    ],
    [
      "Risk",
      pct(risk.draw) + " worst drawdown",
      "From " +
        r.fallFrom +
        " to " +
        risk.worst +
        ". Estimated trading costs " +
        money(risk.fees) +
        ". A 10% fall on a fully allocated position would cost about " +
        money((c.capital * c.allocation) / 1000) +
        ".",
    ],
    [
      "Critic",
      flags.length ? flags.length + " cautions" : "Check an unseen period",
      flags.join(" ") || "Performance may depend on this date range.",
    ],
    [
      "Supervisor",
      risk.weak
        ? "Evidence is limited"
        : risk.edge > 0
          ? "Test the result on new dates"
          : "The benchmark held up better",
      "Keep the rules fixed on a different sample. " +
        (risk.fees
          ? "Double the cost assumption and compare both runs. "
          : "Try nonzero fees and slippage. ") +
        (flags.length
          ? "Review the cautions before interpreting results."
          : "Check performance in falling and sideways periods too."),
    ],
  ];
}
export function digest(bars) {
  let h = 2166136261;
  for (let b of bars)
    for (let c of [
      b.date,
      b.open,
      b.close,
      b.high,
      b.low,
      b.peerOpen,
      b.peerClose,
    ].join("|"))
      h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}
