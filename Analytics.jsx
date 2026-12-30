import React, { useMemo, useState } from "react";
import {
  Download,
  ArrowLeftRight,
  ShoppingBag,
  Wallet,
  ChartColumn,
  ClipboardCheck,
  BrainCircuit,
  Database,
  Search,
  Filter,
  ChartSpline,
} from "lucide-react";
import {
  inr,
  format,
  pc,
  sign,
  when,
  Legend,
  Plot,
  Field,
  Grid,
  Metrics,
  Banner,
} from "./parts.jsx";
import { toCsv } from "./io.mjs";
import { regression, forecast, budget } from "./learning.mjs";
import { profile, num, mean, clamp } from "./data.mjs";
export function Head({ title, line, action, button = "Export CSV" }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        <p>{line}</p>
      </div>
      {action && (
        <button className="outline" onClick={action}>
          <Download />
          {button}
        </button>
      )}
    </div>
  );
}
function Evaluation({ m, unit = "units" }) {
  return (
    <>
      <div className="panel padded">
        <div className="between">
          <h2>Final test</h2>
          <Legend labels={["Predicted", "Actual"]} />
        </div>
        <Plot
          series={m.win.points.map((z) => ({ ...z, value: z.pred }))}
          second={m.win.points.map((z) => ({ ...z, value: z.actual }))}
          labels={["Predicted", "Actual"]}
          money={false}
          height={235}
        />
        <small>
          The model was chosen using validation error. Final test values were
          held back until after selection. Repeated manual tuning can bias
          results.
        </small>
      </div>
      <div className="panel">
        <div className="padded">
          <h2>Model comparison</h2>
          <p>
            Mean absolute error in {unit}. Smaller is better. Ordered split of{" "}
            {m.start} training, {m.last - m.start} validation and{" "}
            {m.size - m.last} test rows.
          </p>
        </div>
        <Grid
          heads={["Model", "Validation error", "Final test error"]}
          rows={m.models.map((z) => [
            <span className={m.win.id === z.id ? "green" : ""}>
              {z.name}
              {m.win.id === z.id ? " · selected" : ""}
            </span>,
            format(z.mae, 3),
            format(z.check, 3),
          ])}
        />
      </div>
    </>
  );
}
function predictions(m) {
  return [
    ["Date or row", "Actual", "Prediction", "Absolute error", "Model"],
    ...m.win.points.map((p) => [p.date, p.actual, p.pred, p.error, m.win.name]),
  ];
}
export function Demand({ data, source }) {
  const items = useMemo(() => [...new Set(data.map((v) => v.item))], [data]);
  const [item, pick] = useState(items[0]),
    [stock, onHand] = useState(18),
    [uplift, up] = useState(0),
    [pack, size] = useState(1);
  const m = useMemo(() => {
    try {
      return forecast(data, item);
    } catch (e) {
      return { error: e.message };
    }
  }, [data, item]);
  const current =
    typeof stock === "number" &&
    stock >= 0 &&
    Number.isInteger(stock) &&
    Number.isInteger(pack) &&
    pack >= 1 &&
    typeof uplift === "number" &&
    uplift >= -100 &&
    uplift <= 500;
  const next =
      m.pred == null || !current
        ? null
        : Math.ceil(m.pred * (1 + uplift / 100)),
    order =
      next == null
        ? null
        : Math.max(0, Math.ceil((next - stock) / pack) * pack);
  return (
    <>
      <Head
        title="Demand forecast"
        line={source + " · One day ahead, trained on daily units sold."}
        action={m.win ? () => toCsv("Demand-test", predictions(m)) : null}
      />
      <div className="panel padded filters">
        <Field
          label="Product"
          type="text"
          options={items.map((i) => [i, i])}
          value={item}
          set={pick}
          icon={ShoppingBag}
        />
        <Field label="On hand" value={stock} set={onHand} suffix="units" />
        <Field label="Demand change" value={uplift} set={up} suffix="%" />
        <Field label="Order multiple" value={pack} set={size} suffix="units" />
      </div>
      {m.error ? (
        <Banner error>
          {m.error} Use at least 45 consecutive dates per product. Include zero
          sales on open days with no transactions.
        </Banner>
      ) : (
        <>
          <Metrics
            list={[
              [
                "Next day",
                m.pred == null ? "—" : format(m.pred),
                when(m.date),
                "green",
              ],
              ["Scenario", format(next), "Adjusted units"],
              ["Suggested order", format(order), "Units after stock", "violet"],
              ["Typical miss", format(m.win.mae, 1), "Units on final test"],
            ]}
          />
          {!current && (
            <Banner error>
              Use whole units, a positive pack size and a change from −100% to
              500%.
            </Banner>
          )}
          {m.pred == null && (
            <Banner error>
              A recent lag is missing or sold out. A reliable next-day estimate
              is unavailable.
            </Banner>
          )}
          <Banner>
            {m.win.name} was selected.{" "}
            {m.win.mae > m.models.find((x) => x.id === "baseline").check
              ? "It lost to last week’s sales on the final test. "
              : ""}
            {m.drift ? "Recent errors have increased. " : ""}
            {m.missed} missing days and {m.stockouts} flagged sellouts. Sold-out
            records and incomplete lag windows are excluded. The order estimate
            assumes immediate delivery and no safety buffer.
          </Banner>
          <Evaluation m={m} />
          <p>
            One-step tests use actual past sales from 1, 7 and 14 days earlier
            plus weekday features. The simple baseline repeats last week. The
            tomorrow model refits on up to 1,000 eligible examples. Sales may
            understate demand.
          </p>
        </>
      )}
    </>
  );
}
export function Money({ data, source }) {
  const [limit, set] = useState(27000),
    [extra, add] = useState(0),
    [category, filter] = useState(""),
    [page, move] = useState(0);
  const a = useMemo(() => budget(data), [data]),
    m = a.latest,
    net = m.income - m.expense,
    total = a.categories.reduce((s, row) => s + row[1], 0),
    ratio = total || 1;
  let selected = data
    .filter((z) => !category || z.category === category)
    .reverse();
  const ok =
    Number.isFinite(limit) &&
    limit >= 0 &&
    Number.isFinite(extra) &&
    extra >= 0;
  return (
    <>
      <Head
        title="Personal finance"
        line={source + " · Income and expenses in INR."}
        action={() =>
          toCsv("Monthly-balance", [
            ["Month", "Income", "Expenses", "Savings"],
            ...a.months.map((z) => [
              z.date,
              z.income,
              z.expense,
              z.income - z.expense,
            ]),
          ])
        }
      />
      <Metrics
        list={[
          ["Income", inr(m.income), m.date],
          ["Spent", inr(m.expense), m.date],
          [
            "Saved",
            inr(net),
            m.income
              ? pc((100 * net) / m.income) + " of income"
              : "Income missing",
            sign(net),
          ],
          [
            "Next month",
            a.pred === null ? "—" : inr(a.pred),
            "Projected spend",
            "violet",
          ],
        ]}
      />
      <div className="lab-grid">
        <div className="panel padded">
          <div className="between">
            <h2>Cash flow</h2>
            <Legend labels={["Income", "Expenses"]} />
          </div>
          <Plot
            series={a.months.map((o) => ({ ...o, value: o.income }))}
            second={a.months.map((o) => ({ ...o, value: o.expense }))}
            labels={["Income", "Expenses"]}
            height={234}
          />
          <small>
            Months without transactions are omitted. Partial months can lower
            this estimate.
          </small>
        </div>
        <div className="panel padded form">
          <h2>
            <Wallet /> Budget check
          </h2>
          <Field
            label="Monthly spending limit"
            value={limit}
            set={set}
            suffix="INR"
          />
          <Field
            label="Extra expense next month"
            value={extra}
            set={add}
            suffix="INR"
          />
          {!ok ? (
            <Banner error>Use nonnegative numbers.</Banner>
          ) : a.pred === null ? (
            <Banner>
              Provide three consecutive months to estimate spending.
            </Banner>
          ) : (
            <Banner error={limit < a.pred + extra}>
              {a.next} · {inr(Math.abs(limit - a.pred - extra))}{" "}
              {limit < a.pred + extra ? "over the limit" : "remaining"} using
              the last three months’ average plus the extra expense.
            </Banner>
          )}
        </div>
      </div>
      <div className="panel padded">
        <h2>Expenses by category</h2>
        <small>
          Across all imported months. Choose a category to see its transactions.
        </small>
        {a.categories.slice(0, 20).map(([k, v]) => (
          <button
            key={k}
            className={"barRow " + (category === k ? "chosen" : "")}
            onClick={() => {
              filter(category === k ? "" : k);
              move(0);
            }}
          >
            <span>{k}</span>
            <i>
              <b style={{ width: (100 * v) / ratio + "%" }} />
            </i>
            <b>{inr(v)}</b>
          </button>
        ))}
      </div>
      <div className="panel">
        <div className="padded between">
          <div>
            <h2>Transactions</h2>
            <small>
              {a.flags.length} expenses above 3× the average expense. Check the
              larger entries, including regular payments.
            </small>
          </div>
          {category && (
            <button
              className="outline"
              onClick={() => {
                filter("");
                move(0);
              }}
            >
              Show all
            </button>
          )}
        </div>
        <Grid
          heads={["Date", "Category", "Type", "Value"]}
          rows={selected
            .slice(page * 10, page * 10 + 10)
            .map((v) => [
              v.date,
              v.category + (a.flags.includes(v) ? " · large" : ""),
              v.type,
              inr(v.amount, 2),
            ])}
        />
        <Pages {...{ page, move, n: selected.length }} />
      </div>
    </>
  );
}
function Pages({ page, move, n }) {
  return n > 10 ? (
    <div className="padded between">
      <button
        className="outline"
        disabled={!page}
        onClick={() => move(page - 1)}
      >
        Previous
      </button>
      <small>
        Page {page + 1} of {Math.ceil(n / 10)}
      </small>
      <button
        className="outline"
        disabled={(page + 1) * 10 >= n}
        onClick={() => move(page + 1)}
      >
        Next
      </button>
    </div>
  ) : null;
}
export function Explorer({ rows, source }) {
  const [query, search] = useState(""),
    [page, move] = useState(0),
    [dedupe, clean] = useState(false),
    [empty, remove] = useState(false);
  const dataset = useMemo(() => {
    let seen = new Set();
    return [
      rows[0],
      ...rows.slice(1).filter((r) => {
        if (empty && r.includes("")) return false;
        let key = JSON.stringify(r);
        if (dedupe && seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    ];
  }, [rows, empty, dedupe]);
  const info = useMemo(() => profile(dataset), [dataset]),
    columns = info.columns.filter((c) => c.numeric);
  const [target, choose] = useState(() => columns.at(-1)?.i),
    [features, pick] = useState(() =>
      columns
        .slice(0, -1)
        .slice(0, 3)
        .map((z) => z.i),
    );
  const [m, out] = useState(null),
    [err, warn] = useState(""),
    [values, edit] = useState({}),
    [running, start] = useState(false);
  const body = dataset
    .slice(1)
    .filter(
      (r) =>
        !query || r.some((v) => v.toLowerCase().includes(query.toLowerCase())),
    );
  const train = () => {
    start(true);
    setTimeout(() => {
      try {
        if (
          !columns.some((c) => c.i === target) ||
          !features.every((f) => columns.some((c) => c.i === f))
        )
          throw Error("Select numeric columns for both inputs and target.");
        let result = regression(dataset, features, target);
        out(result);
        warn("");
        edit(Object.fromEntries(features.map((i) => [i, info.columns[i].avg])));
      } catch (e) {
        warn(e.message);
        out(null);
      } finally {
        start(false);
      }
    }, 40);
  };
  return (
    <>
      <Head
        title="Data explorer"
        line={source + " · Inspect, clean and model a table on this device."}
        action={() => toCsv("Cleaned-table", [dataset[0], ...body])}
        button="Export view"
      />
      <Metrics
        list={[
          ["Rows", format(dataset.length - 1), "After cleaning"],
          ["Columns", format(columns.length), "Numeric", "violet"],
          ["Missing cells", format(info.missing), "Blank values"],
          ["Duplicates", format(info.duplicates), "Exact row matches"],
        ]}
      />
      <div className="panel padded">
        <h2>Prepare data</h2>
        <div className="actions">
          {[
            ["Drop duplicates", dedupe, clean],
            ["Skip incomplete rows", empty, remove],
          ].map(([name, on, set]) => (
            <label key={name} className="check">
              <input
                type="checkbox"
                checked={on}
                disabled={running}
                onChange={() => {
                  set(!on);
                  move(0);
                  out(null);
                  warn("");
                }}
              />
              {name}
            </label>
          ))}
        </div>
        <Grid
          heads={[
            "Column",
            "Type",
            "Unique",
            "Blank",
            "Minimum",
            "Mean",
            "Maximum",
          ]}
          rows={info.columns.map((z) => [
            z.name,
            z.numeric ? "Number" : "Text",
            z.distinct,
            z.missing,
            format(z.min, 2),
            format(z.avg, 2),
            format(z.max, 2),
          ])}
        />
      </div>
      <div className="panel padded form">
        <h2>
          <BrainCircuit /> Train a regression model
        </h2>
        {columns.length < 2 ? (
          <Banner>Choose a dataset with at least two numeric columns.</Banner>
        ) : (
          <>
            <small>
              Predict one column from others. Keep only inputs known when making
              predictions. The last 18% of rows are reserved for a final test.
              Sort time-dependent rows oldest first.
            </small>
            <Field
              label="Target"
              value={target}
              set={(v) => {
                choose(v);
                pick(features.filter((x) => x !== v));
                out(null);
              }}
              disabled={running}
              options={columns.map((z) => [z.i, z.name])}
            />
            <div className="checks">
              {columns
                .filter((z) => z.i !== target)
                .map((z) => (
                  <label className="check" key={z.i}>
                    <input
                      type="checkbox"
                      checked={features.includes(z.i)}
                      disabled={running}
                      onChange={() => {
                        pick(
                          features.includes(z.i)
                            ? features.filter((x) => x !== z.i)
                            : [...features, z.i],
                        );
                        out(null);
                      }}
                    />
                    {z.name}
                  </label>
                ))}
            </div>
            <div>
              <button className="primary" disabled={running} onClick={train}>
                <BrainCircuit />
                {running ? "Training…" : "Train & compare"}
              </button>
            </div>
          </>
        )}
        {err && <Banner error>{err}</Banner>}
        {m && (
          <>
            <h3>Try the selected model</h3>
            <div className="filters">
              {features.map((i) => (
                <Field
                  key={i}
                  value={values[i]}
                  label={dataset[0][i]}
                  set={(v) => edit({ ...values, [i]: v })}
                />
              ))}
            </div>
            <h2 className="green">
              {dataset[0][target]} ≈{" "}
              {features.every((i) => Number.isFinite(values[i]))
                ? format(m.predict(features.map((i) => values[i])), 3)
                : "—"}
            </h2>
            <small>
              The baseline uses the training mean. Only complete numeric rows
              are used. The selected model refits on all usable rows for this
              interactive estimate.
            </small>
            <button
              className="outline"
              onClick={() => toCsv("Regression-test", predictions(m))}
            >
              Export test results
            </button>
          </>
        )}
      </div>
      {m && <Evaluation m={m} unit={dataset[0][target]} />}
      <div className="panel">
        <div className="padded between">
          <h2>Table preview</h2>
          <input
            className="search"
            value={query}
            aria-label="Search table"
            placeholder="Search rows"
            onChange={(e) => {
              search(e.target.value);
              move(0);
            }}
          />
        </div>
        <Grid heads={dataset[0]} rows={body.slice(page * 10, page * 10 + 10)} />
        <Pages {...{ page, move, n: body.length }} />
      </div>
    </>
  );
}
