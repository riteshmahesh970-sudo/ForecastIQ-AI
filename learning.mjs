import { mean, sd, clamp, rng, num, day, weekday, assert } from "./data.mjs";
const dot = (w, x) => w.reduce((v, t, i) => v + t * x[i], 0);
export function fit(rows, kind = "ridge", epochs = 36) {
  const d = rows[0].x.length,
    r = rng(44);
  const mu = Array.from({ length: d }, (_, j) => mean(rows.map((z) => z.x[j])));
  const sigma = mu.map((_, j) => sd(rows.map((z) => z.x[j])) || 1);
  const standard = (x) => x.map((v, j) => clamp((v - mu[j]) / sigma[j], -6, 6));
  const ym = mean(rows.map((z) => z.y)),
    ys = sd(rows.map((z) => z.y)) || 1;
  const data = rows.map((z) => ({ x: standard(z.x), y: (z.y - ym) / ys }));
  if (kind === "forest") {
    const build = (a, h) => {
      let avg = mean(a.map((z) => z.y));
      if (!h || a.length < 9) return () => avg;
      let best = 0,
        k,
        cut;
      for (let t = 0; t < 10; t++) {
        let j = Math.floor(r() * d),
          v = a[Math.floor(r() * a.length)].x[j],
          left = 0,
          n = 0;
        for (let p of a)
          if (p.x[j] <= v) {
            left += p.y - avg;
            n++;
          }
        if (n < 3 || a.length - n < 3) continue;
        let score = left * left * (1 / n + 1 / (a.length - n));
        if (score > best) {
          best = score;
          cut = v;
          k = j;
        }
      }
      if (!best) return () => avg;
      const l = build(
          a.filter((z) => z.x[k] <= cut),
          h - 1,
        ),
        g = build(
          a.filter((z) => z.x[k] > cut),
          h - 1,
        );
      return (x) => (x[k] <= cut ? l(x) : g(x));
    };
    const trees = Array.from({ length: 12 }, () =>
      build(
        data.map(() => data[Math.floor(r() * data.length)]),
        5,
      ),
    );
    return (x) => {
      const z = standard(x);
      return ym + ys * mean(trees.map((t) => t(z)));
    };
  }
  // Deterministic two-layer neural regressor or L2-regularized linear model.
  let sizes = kind === "neural" ? [d, 8, 4, 1] : [d, 1];
  let layers = sizes
    .slice(1)
    .map((n, k) =>
      Array.from({ length: n }, () =>
        Array.from({ length: sizes[k] + 1 }, () =>
          kind === "neural" ? (r() - 0.5) * 0.8 : 0,
        ),
      ),
    );
  function forward(x) {
    const a = [x];
    for (let [k, w] of layers.entries()) {
      let p = [...a[k], 1];
      a.push(
        w.map((v) =>
          k === layers.length - 1 ? dot(v, p) : Math.tanh(dot(v, p)),
        ),
      );
    }
    return a;
  }
  for (let epoch = 0; epoch < epochs; epoch++) {
    let rate = (kind === "neural" ? 0.025 : 0.018) / (1 + epoch * 0.12);
    for (let it = 0; it < data.length; it++) {
      let j = it + Math.floor(r() * (data.length - it));
      [data[it], data[j]] = [data[j], data[it]];
      let { x, y } = data[it],
        a = forward(x),
        delta = [clamp(a.at(-1)[0] - y, -3, 3)];
      for (let k = layers.length - 1; k >= 0; k--) {
        let w = layers[k],
          z = [...a[k], 1];
        let back = k
          ? a[k].map(
              (v, i) =>
                (1 - v * v) * w.reduce((s, q, l) => s + q[i] * delta[l], 0),
            )
          : [];
        for (let l = 0; l < w.length; l++)
          for (let i = 0; i < z.length; i++)
            w[l][i] -=
              rate *
              (delta[l] * z[i] + (i === z.length - 1 ? 0 : 0.004 * w[l][i]));
        delta = back;
      }
    }
  }
  return (x) => ym + ys * forward(standard(x)).at(-1)[0];
}
export const algos = {
  baseline: "Simple baseline",
  ridge: "Ridge regression",
  forest: "Random forest",
  neural: "Neural net",
};
function compare(rows, { baseline, positive = false, nn = false }) {
  assert(
    rows.length >= 30,
    "At least 30 usable records are needed for a model comparison.",
  );
  const start = Math.floor(rows.length * 0.65),
    last = Math.floor(rows.length * 0.82);
  let models = ["baseline", "ridge", "forest", ...(nn ? ["neural"] : [])];
  function evaluate(train, check) {
    return models.map((id) => {
      let f = id === "baseline" ? baseline : fit(train, id);
      const points = check.map((z) => {
        let pred = f(z.x);
        if (positive) pred = Math.max(0, pred);
        return { date: z.date, actual: z.y, pred, error: Math.abs(z.y - pred) };
      });
      return {
        id,
        name: algos[id],
        mae: mean(points.map((p) => p.error)),
        points,
      };
    });
  }
  const val = evaluate(rows.slice(0, start), rows.slice(start, last)).sort(
    (a, b) => a.mae - b.mae,
  );
  const test = evaluate(rows.slice(0, last), rows.slice(last));
  // Final tests are reported, never used to pick a winner.
  let chosen = val[0].id,
    win = test.find((o) => o.id === chosen);
  return {
    win,
    models: val.map((a) => ({
      ...a,
      check: test.find((o) => o.id === a.id).mae,
    })),
    size: rows.length,
    predict: chosen === "baseline" ? baseline : fit(rows, chosen),
    start,
    last,
  };
}
export function forecast(data, item) {
  let raw = data.filter((z) => z.item === item),
    map = new Map(raw.map((v) => [v.date, v])),
    last = raw.at(-1);
  assert(last, "Pick an item.");
  const feature = (d) => {
    let recent = [1, 7, 14].map((i) => map.get(day(d, -i)));
    if (recent.some((r) => !r || r.stockout)) return;
    return [
      ...recent.map((r) => r.units),
      Math.sin((weekday(d) * Math.PI * 2) / 7),
      Math.cos((weekday(d) * Math.PI * 2) / 7),
    ];
  };
  let all = raw
    .filter((z) => !z.stockout)
    .map((z) => ({ x: feature(z.date), date: z.date, y: z.units }))
    .filter((z) => z.x);
  let examples = all.slice(-1000),
    m = compare(examples, { baseline: (x) => x[1], positive: true });
  let next = day(last.date),
    x = feature(next);
  let missed =
    Math.round((Date.parse(last.date) - Date.parse(raw[0].date)) / 86400000) +
    1 -
    raw.length;
  const n = m.win.points.length;
  return {
    ...m,
    date: next,
    pred: x ? Math.max(0, Math.round(m.predict(x))) : null,
    missed,
    raw,
    stockouts: raw.filter((z) => z.stockout).length,
    drift:
      n >= 12 &&
      mean(m.win.points.slice(-6).map((p) => p.error)) >
        1.5 *
          Math.max(0.01, mean(m.win.points.slice(0, -6).map((p) => p.error))),
  };
}
export function regression(rows, features, target) {
  const points = rows
    .slice(1)
    .map((r, i) => ({
      date: String(i + 1),
      x: features.map((f) => num(r[f])),
      y: num(r[target]),
    }))
    .filter((z) => [z.y, ...z.x].every(Number.isFinite));
  assert(
    features.length && features.length <= 8 && !features.includes(target),
    "Pick 1–8 input columns excluding the target.",
  );
  assert(
    points.length <= 2500,
    "Use at most 2,500 rows for interactive model training.",
  );
  // Use the fit-period mean, before both validation and test.
  const center = mean(
    points.slice(0, Math.floor(points.length * 0.65)).map((p) => p.y),
  );
  return compare(points, { baseline: () => center, nn: true });
}
export function budget(data) {
  const totals = new Map(),
    categories = new Map();
  for (let { date, amount, type, category } of data) {
    let key = date.slice(0, 7),
      rec = totals.get(key) || { date: key, income: 0, expense: 0 };
    rec[type] += amount;
    totals.set(key, rec);
    if (type === "expense")
      categories.set(category, (categories.get(category) || 0) + amount);
  }
  const months = [...totals.values()],
    latest = months.at(-1),
    past = months.slice(-3);
  const typical = mean(
    data.filter((z) => z.type === "expense").map((z) => z.amount),
  );
  let contiguous =
    past.length === 3 &&
    past.every(({ date }, i) => i === 0 || isoMonth(past[i - 1].date) === date);
  return {
    months,
    latest,
    categories: [...categories].sort((a, b) => b[1] - a[1]),
    next: isoMonth(latest.date),
    pred: contiguous ? mean(past.map((m) => m.expense)) : null,
    flags: data.filter((z) => z.type === "expense" && z.amount > 3 * typical),
  };
}
function isoMonth(d) {
  let [y, m] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
}
