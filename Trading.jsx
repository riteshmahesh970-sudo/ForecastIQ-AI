import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Activity,
  SlidersHorizontal,
  ChartNoAxesCombined,
  Play,
  Download,
  ArrowUpRight,
  FlaskConical,
  ChartCandlestick,
  ChartSpline,
  CalendarDays,
  ChevronDown,
  Check,
  RefreshCcw,
  WandSparkles,
  ShieldCheck,
  NotebookPen,
  Layers3,
  Search,
  ChartNoAxesColumn,
  BrainCircuit,
  MessageSquareText,
  Presentation,
  ScanSearch,
  ClipboardCheck,
  GalleryHorizontalEnd,
  RotateCcw,
  Pause,
  SkipForward,
  Wallet,
  BookOpen,
  Settings2,
} from "lucide-react";
import {
  run,
  compareStrategies,
  defaults,
  methods,
  validate,
  parseIdea,
  maxQty,
} from "./engine.mjs";
import { research, replay, digest } from "./research.mjs";
import { load, save, toCsv } from "./io.mjs";
import {
  Field,
  Grid,
  Legend,
  Tabs,
  Metrics,
  Plot,
  Modal,
  Banner,
  format,
  inr,
  pc,
  sign,
  when,
} from "./parts.jsx";
import { clamp, mean } from "./data.mjs";
const spans = [
  [63, "3 months"],
  [126, "6 months"],
  [252, "1 year"],
  [504, "2 years"],
  [756, "3 years"],
  [1260, "5 years"],
  [0, "All available"],
];
const params = {
  sma: ["Fast period", "Slow period"],
  rsi: ["RSI period"],
  momentum: [null, "Lookback"],
  breakout: ["Exit period", "Entry period"],
  pair: [null, "Ratio period"],
};
function Controls({ b, c, draft, setDraft, submit, onIdea, pending }) {
  const edit = (k) => (v) => setDraft((o) => ({ ...o, [k]: v }));
  let names = params[draft.kind] || [],
    windows = spans.some(([s]) => s === draft.span)
      ? spans
      : [[draft.span, draft.span + " bars"], ...spans];
  return (
    <div className="panel control">
      <div className="between panel-head">
        <h2>
          <SlidersHorizontal /> Parameters
        </h2>
        <button
          className="icon"
          aria-label="Reset parameters"
          title="Reset parameters"
          onClick={() => setDraft({ ...defaults })}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="form">
        <Field
          label="Strategy"
          icon={Activity}
          type="text"
          value={draft.kind}
          set={edit("kind")}
          options={Object.entries(methods).map(([k, [name]]) => [k, name])}
        />
        <div
          className={
            "pair " + (names.filter(Boolean).length === 1 ? "single" : "")
          }
        >
          {names.map((n, i) => {
            let k = i ? "slow" : "fast";
            return (
              n && (
                <Field
                  key={k}
                  label={n}
                  value={draft[k]}
                  set={edit(k)}
                  min={2}
                  suffix="bars"
                />
              )
            );
          })}
        </div>
        <Field
          label="Initial capital"
          value={draft.capital}
          set={edit("capital")}
          min={100}
          suffix="INR"
        />
        <Field
          label="Test window"
          icon={CalendarDays}
          value={draft.span}
          set={edit("span")}
          options={windows}
          help={
            draft.span > b.length - 1
              ? "Shorter history available. All usable dates will be tested."
              : null
          }
        />
        <details className="advanced">
          <summary>
            Costs & risk{" "}
            <span>
              {(+draft.fee + +draft.slip) / 100}% / side <ChevronDown />
            </span>
          </summary>
          <div className="pair">
            <Field label="Fees (bps)" value={draft.fee} set={edit("fee")} />
            <Field
              label="Slippage (bps)"
              value={draft.slip}
              set={edit("slip")}
            />
          </div>
          <div className="pair">
            <Field
              label="Allocation %"
              value={draft.allocation}
              set={edit("allocation")}
            />
            <Field
              label="Halt at loss %"
              value={draft.stop}
              set={edit("stop")}
            />
          </div>
          <small>
            100 bps = 1%. A drawdown limit exits at the next open and halts
            entries. Set 0 to disable. Gaps can exceed this limit.
          </small>
        </details>
        <button className="primary wide" onClick={submit} disabled={pending}>
          <Play fill="currentColor" />
          {pending ? "Running…" : "Run backtest"}
        </button>
        <button className="plain wide idea" onClick={onIdea}>
          <WandSparkles /> Describe a strategy
        </button>
      </div>
    </div>
  );
}
function Idea({ draft, set, close, b }) {
  const [text, edit] = useState(
    "Test a 10/35 moving average crossover for one year with ₹1 lakh",
  );
  let out, error;
  try {
    out = parseIdea(text, draft);
    validate(out, b);
  } catch (e) {
    error = e.message;
  }
  return (
    <Modal title="Describe a strategy" close={close}>
      <p>
        Type a rule, test duration and virtual capital. The local parser
        recognizes seven strategy names and common number formats. It always
        uses the loaded dataset.
      </p>
      <textarea
        aria-label="Strategy prompt"
        rows={4}
        value={text}
        onChange={(e) => edit(e.target.value)}
        maxLength={480}
      />
      <div className="chips">
        {[
          "RSI 14 day for six months using ₹100000",
          "Momentum 30 day for 2 years",
          "Neural forecast for one year",
        ].map((t) => (
          <button className="tag" onClick={() => edit(t)} key={t}>
            {t}
          </button>
        ))}
      </div>
      {error ? (
        <Banner error>{error}</Banner>
      ) : (
        <>
          <h3>Review the parsed rules</h3>
          <p>
            {methods[out.kind][0]} · {out.span || "All"} bars ·{" "}
            {inr(out.capital)} · {out.fast}/{out.slow} windows where applicable.
            Other parameters stay unchanged. Unsupported phrases are ignored.
          </p>
          <button
            className="primary wide"
            onClick={() => {
              set(out);
              close();
            }}
          >
            Apply to parameters
          </button>
        </>
      )}
    </Modal>
  );
}
export function Lab({ b, c, result: r, setConfig, source, notify, go }) {
  const [draft, set] = useState(c),
    [mode, show] = useState("equity"),
    [period, zoom] = useState(0),
    [tab, section] = useState("trades"),
    [idea, say] = useState(false),
    [error, warn] = useState(""),
    [peer, toggle] = useState(true),
    [pending, busy] = useState(false),
    [versions, report] = useState(null),
    [page, move] = useState(0);
  const dirty = JSON.stringify(c) !== JSON.stringify(draft),
    key = useMemo(() => digest(b), [b]);
  const test = () => {
    try {
      validate(draft, b);
      warn("");
      busy(true);
      setTimeout(() => {
        try {
          setConfig({ ...draft });
          report(null);
          section("trades");
          zoom(0);
          move(0);
          notify(
            "Backtest complete. Results include both entry and exit costs.",
          );
        } finally {
          busy(false);
        }
      }, 70);
    } catch (e) {
      warn(e.message);
    }
  };
  const candles = mode === "price",
    dd = mode === "draw",
    slice = candles ? Math.min(90, period || 90) : period;
  const curve = r.curve.slice(-slice),
    bars = candles ? b.slice(-slice) : null,
    series = curve.map((z) => ({
      ...z,
      value: candles ? b[z.index].close : dd ? z.dd : z.value,
    }));
  const accounts =
    mode === "equity" && peer ? r.hold.curve.slice(-slice) : null;
  const trades = [...r.trades].reverse(),
    title = methods[c.kind][0],
    results = [
      ["Strategy", title],
      ["Dataset", source],
      ["Start", r.curve[0].date],
      ["End", r.curve.at(-1).date],
      ["Virtual INR", c.capital],
      ["Costs INR", r.costs],
      ["Net return %", r.pct],
      ["Hold %", r.hold.pct],
      ["Worst decline %", r.draw],
      ["Settings", JSON.stringify(c)],
    ];
  const compare = () => {
    section("compare");
    if (!versions)
      setTimeout(() => report({ key, data: compareStrategies(b, c) }), 50);
  };
  const tradeHeads = [
    "Asset",
    "Entry date",
    "Entry price",
    "Exit date",
    "Exit price",
    "Units",
    "Net P&L",
    "Return",
    "Reason",
  ];
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Strategy lab</h1>
          <p>
            Test trading rules against historical prices with virtual money.
          </p>
        </div>
        <button
          className="outline"
          onClick={() =>
            toCsv("ForecastIQ-backtest", [
              ...results,
              [],
              tradeHeads,
              ...trades.map((z) => [
                z.asset === 2 ? "Peer" : "Primary",
                z.date,
                z.price,
                z.out,
                z.exit,
                z.qty,
                z.pnl.toFixed(2),
                pc(z.pct),
                z.reason,
              ]),
              [],
              ["Date", "Strategy INR", "Hold INR", "Drawdown %"],
              ...r.curve.map((v, i) => [
                v.date,
                v.value.toFixed(2),
                r.hold.curve[i].value.toFixed(2),
                v.dd.toFixed(3),
              ]),
            ])
          }
        >
          <Download /> Export report
        </button>
      </div>
      <div className="lab-grid">
        <div className="main-col">
          <div className="panel chart-panel">
            <div className="between chartHeading">
              <div className="instrument">
                <div className="instrument-logo">
                  <ChartNoAxesCombined />
                </div>
                <div>
                  <h2>{source === "Demo market" ? "Atlas Equity" : source}</h2>
                  <small>
                    {source === "Demo market"
                      ? "Simulated prices"
                      : "Imported prices"}{" "}
                    · Daily · INR
                  </small>
                </div>
              </div>
              <Tabs
                kind="segment"
                value={mode}
                options={[
                  ["equity", "Equity"],
                  ["price", "Candles"],
                  ["draw", "Drawdown"],
                ]}
                set={(m) => {
                  show(m);
                  zoom(0);
                }}
              />
            </div>
            <div className="valuation">
              <small>Final portfolio value</small>
              <div>
                <strong>{inr(r.value, 2)}</strong>
                <span className={"gain " + sign(r.pct)}>{pc(r.pct, true)}</span>
              </div>
            </div>
            <div className="between plot-tools">
              {mode === "equity" ? (
                <div className="compare-toggle">
                  <Legend labels={["Strategy"]} />
                  <button
                    aria-pressed={peer}
                    className={peer ? "" : "off"}
                    onClick={() => toggle(!peer)}
                  >
                    <i />
                    Buy & hold
                  </button>
                </div>
              ) : (
                <Legend
                  labels={[dd ? "Drawdown" : "Daily OHLC"]}
                  negative={dd}
                />
              )}
              <Tabs
                kind="zoom"
                value={period}
                options={(candles
                  ? [
                      [21, "1M"],
                      [63, "3M"],
                      [0, "90D"],
                    ]
                  : [
                      [21, "1M"],
                      [63, "3M"],
                      [126, "6M"],
                      [252, "1Y"],
                      [0, "All"],
                    ]
                ).filter(([k]) => !k || k < r.curve.length)}
                set={zoom}
              />
            </div>
            <Plot
              series={series}
              second={accounts}
              bars={bars}
              height={264}
              money={!dd}
              percent={dd}
              negative={dd}
              labels={dd ? ["Drawdown"] : ["Strategy", "Buy & hold"]}
            />
            <div className="chart-foot between">
              <span>
                <CalendarDays />
                {when(curve[0].date)} – {when(curve.at(-1).date)}
              </span>
              <span>{curve.length} sessions</span>
            </div>
          </div>
          <Metrics
            list={[
              [
                "Net P&L",
                (r.gain > 0 ? "+" : "") + inr(r.gain),
                "After " + inr(r.costs) + " costs",
                sign(r.gain),
                r.curve.map((z) => z.value),
              ],
              [
                "Buy & hold",
                pc(r.hold.pct, true),
                "Full investment",
                "violet",
                r.hold.curve.map((z) => z.value),
              ],
              [
                "Max drawdown",
                pc(r.draw),
                "Peak to trough",
                r.draw ? "red" : "",
                r.curve.map((z) => z.dd),
              ],
              ["Win rate", pc(r.rate), r.count + " closed trades", ""],
            ]}
          />
        </div>
        <div className="config-col">
          <Controls
            {...{
              b,
              c,
              draft,
              setDraft: set,
              submit: test,
              onIdea: () => say(true),
              pending,
            }}
          />
          {error ? (
            <Banner error>{error}</Banner>
          ) : dirty ? (
            <Banner>Changes pending. Results still show {title}.</Banner>
          ) : (
            <div className="panel hint">
              <ShieldCheck />
              <div>
                <b>Paper trading only</b>
                <small>
                  Simulated fills at the next open. No orders leave this device.
                </small>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="panel results">
        <div className="between tabRow">
          <Tabs
            value={tab}
            options={[
              ["trades", "Trades (" + r.count + ")"],
              ["compare", "Compare strategies"],
              ["risk", "Risk report"],
              ["rule", "Rules"],
            ]}
            set={(t) => (t === "compare" ? compare() : section(t))}
          />
          <button className="plain" onClick={() => go("review")}>
            <BrainCircuit />
            Research
          </button>
        </div>
        {tab === "trades" && (
          <>
            <Grid
              heads={tradeHeads}
              rows={trades
                .slice(page * 10, page * 10 + 10)
                .map((z) => [
                  <b>{z.asset === 2 ? "Peer" : "Primary"}</b>,
                  when(z.date),
                  inr(z.price, 2),
                  when(z.out),
                  inr(z.exit, 2),
                  z.qty,
                  <span className={sign(z.pnl)}>{inr(z.pnl)}</span>,
                  <span className={sign(z.pnl)}>{pc(z.pct, true)}</span>,
                  z.reason,
                ])}
              empty="No closed trades. Check the rule, available capital and date range."
            />
            {r.count > 10 && (
              <div className="padded between">
                <button
                  className="outline"
                  disabled={!page}
                  onClick={() => move(page - 1)}
                >
                  Previous
                </button>
                Page {page + 1}
                <button
                  className="outline"
                  disabled={(page + 1) * 10 >= r.count}
                  onClick={() => move(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
        {tab === "compare" &&
          (!versions || versions.key !== key ? (
            <p className="padded" role="status">
              Fitting models and aligning dates…
            </p>
          ) : (
            <>
              <div className="padded">
                <small>
                  Same test period from {when(versions.data[0].date)} · Same
                  costs, allocation and halt settings. Strategies without
                  sufficient history or a peer are omitted. Ranking is
                  retrospective.
                </small>
              </div>
              <Grid
                heads={[
                  "Strategy",
                  "Net return",
                  "Max drawdown",
                  "Trades",
                  "Costs",
                  "Sharpe",
                ]}
                rows={versions.data.map((z) => [
                  methods[z.kind][0],
                  <b className={sign(z.pct)}>{pc(z.pct, true)}</b>,
                  pc(z.draw),
                  z.count,
                  inr(z.costs),
                  format(z.sharpe, 2),
                ])}
              />
            </>
          ))}
        {tab === "risk" && (
          <div className="padded">
            <Grid
              heads={["Metric", "Value", "Interpretation"]}
              rows={[
                [
                  "Active return",
                  r.edge.toFixed(2) + " pp",
                  "Difference from buy and hold",
                ],
                ["Exposure", pc(r.exposure), "Sessions with a position"],
                [
                  "Volatility",
                  pc(r.volatility),
                  "Daily standard deviation × √252",
                ],
                [
                  "Sharpe",
                  format(r.sharpe, 2),
                  "Annualized with zero cash rate",
                ],
                [
                  "Drawdown halt",
                  r.stopped ? "Triggered" : c.stop ? "Not hit" : "Off",
                  "Next-open exits may exceed the set limit",
                ],
              ]}
            />
          </div>
        )}
        {tab === "rule" && (
          <div className="padded">
            <h3>{title}</h3>
            <p>
              {methods[c.kind][1]}{" "}
              {c.kind === "neural" ? r.fits + " model fits." : ""}
            </p>
            <p>
              Fast {c.fast}, slow {c.slow} where applicable. Decisions use
              completed bars. Whole units fill next open, with {c.fee} bps fees
              and {c.slip} bps slippage per side. The last close liquidates any
              position. Idle cash earns zero. Prices are used as supplied,
              without dividend credits, currency conversion or separate taxes.
            </p>
          </div>
        )}
      </div>
      {idea && <Idea b={b} draft={draft} set={set} close={() => say(false)} />}
    </>
  );
}
export function Review({ b, c, result, source }) {
  const [notes, edit] = useState(""),
    [memo, apply] = useState(""),
    [saved, keep] = useState(() => load("reviews", []));
  const agents = research(b, c, result, source, memo),
    icons = [
      Search,
      ChartNoAxesCombined,
      MessageSquareText,
      BrainCircuit,
      Layers3,
      ShieldCheck,
      ScanSearch,
      ClipboardCheck,
    ];
  const saveIt = () => {
    let next = [
      {
        date: new Date().toISOString(),
        title: source + " · " + methods[c.kind][0],
        report: agents,
        config: c,
      },
      ...saved,
    ].slice(0, 12);
    keep(next);
    save("reviews", next);
  };
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Research desk</h1>
          <p>
            Eight local checks on {source} and your current backtest. No live
            feeds.
          </p>
        </div>
        <button
          className="outline"
          onClick={() =>
            toCsv("ForecastIQ-research", [
              ["Role", "Finding", "Details"],
              ...agents,
            ])
          }
        >
          <Download /> Export brief
        </button>
      </div>
      <div className="panel padded">
        <h2>
          <NotebookPen /> Market notes
        </h2>
        <p>Optional keyword analysis. Notes never change a trade.</p>
        <textarea
          aria-label="Market notes"
          placeholder="Paste a headline or research note…"
          maxLength={4000}
          value={notes}
          onChange={(e) => edit(e.target.value)}
          rows={3}
        />
        <div className="actions">
          <button className="primary" onClick={() => apply(notes)}>
            Analyze notes
          </button>
          <button className="outline" onClick={saveIt}>
            Save brief
          </button>
        </div>
      </div>
      <div className="review-grid">
        {agents.map(([name, title, text], i) => {
          let Icon = icons[i];
          return (
            <div
              className={"panel padded " + (i === 7 ? "highlight" : "")}
              key={name}
            >
              <h3>
                <Icon />
                {name}
              </h3>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          );
        })}
      </div>
      <div className="panel padded">
        <div className="between">
          <h2>Saved briefs ({saved.length})</h2>
          {!!saved.length && (
            <button
              className="plain"
              onClick={() => {
                keep([]);
                save("reviews", []);
              }}
            >
              Clear saved briefs
            </button>
          )}
        </div>
        <p>
          These are rule-based reviewers. The critic combines findings and the
          supervisor summarizes them. Only the neural strategy trains a market
          model.
        </p>
        {saved.map((o, j) => (
          <details className="advanced" key={j}>
            <summary>
              {o.title} · {o.date.slice(0, 10)}
              <ChevronDown />
            </summary>
            {o.report.map(([k, v, t]) => (
              <p key={k}>
                <b>
                  {k} · {v}
                </b>{" "}
                {t}
              </p>
            ))}
          </details>
        ))}
      </div>
    </>
  );
}

export function Paper({ b, c, source, notify }) {
  const sig =
    digest(b) +
    ":" +
    [c.capital, c.fee, c.slip, c.stop, c.allocation].join(",");
  const start = Math.max(24, b.length - 252);
  const fresh = () => ({ sig, index: start, orders: [], notes: [] });
  const [s, put] = useState(() => {
    let prev = load("replay", null);
    try {
      if (prev?.sig === sig && Array.isArray(prev.notes)) {
        replay(b, c, start, prev.index, prev.orders);
        return prev;
      }
    } catch {}
    return fresh();
  });
  const [qty, quantity] = useState(1),
    [text, write] = useState(""),
    [playing, play] = useState(false),
    [err, warn] = useState(""),
    [reset, confirm] = useState(false);
  const i = s.index,
    book = useMemo(() => replay(b, c, start, i, s.orders), [i, s.orders]),
    row = b[i],
    end = i === b.length - 1;
  const update = (z) => {
    put(z);
    if (!save("replay", z))
      notify(
        "Storage unavailable. This replay will last for this session only.",
      );
  };
  function step(side) {
    if (end) return;
    let next = { ...s, index: i + 1 };
    if (side)
      next.orders = [...s.orders, { at: i + 1, side, qty: book.qty || qty }];
    try {
      replay(b, c, start, i + 1, next.orders);
      warn("");
    } catch (e) {
      warn(e.message + " The session advanced without a fill.");
      next.orders = s.orders;
    }
    update(next);
  }
  useEffect(() => {
    if (end) play(false);
    if (!playing || end) return;
    const timer = setTimeout(() => step(), 1050);
    return () => clearTimeout(timer);
  }, [playing, s, end]);
  const open = book.qty > 0;
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Paper trading</h1>
          <p>
            {source} · Starting cash {inr(c.capital)} · {c.fee + c.slip} bps per
            side
          </p>
        </div>
        <button
          className="outline"
          onClick={() => {
            play(false);
            confirm(true);
          }}
        >
          <RefreshCcw /> Reset replay
        </button>
      </div>
      <Metrics
        list={[
          ["Account value", inr(book.value), "Marked at close"],
          ["Cash", inr(book.cash), "Uninvested"],
          [
            "Net P&L",
            inr(book.value - c.capital),
            pc(100 * (book.value / c.capital - 1), true),
            sign(book.value - c.capital),
          ],
          ["Drawdown", pc(book.draw), "Worst so far", "red"],
        ]}
      />
      <div className="lab-grid">
        <div className="panel padded">
          <div className="between">
            <div>
              <small>
                {when(row.date)} · Day {i - start + 1} of {b.length - start}
              </small>
              <h2 className="price">{inr(row.close, 2)}</h2>
            </div>
            <span className="pill">Historical replay</span>
          </div>
          <Plot
            bars={b.slice(Math.max(0, i - 56), i + 1)}
            series={b
              .slice(Math.max(0, i - 56), i + 1)
              .map((z) => ({ date: z.date, value: z.close }))}
            labels={["Price"]}
          />
          <div className="actions">
            <button
              className={playing ? "outline" : "primary"}
              disabled={end}
              onClick={() => play(!playing)}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              className="outline"
              disabled={playing || end}
              onClick={() => step()}
            >
              <SkipForward /> Next session
            </button>
          </div>
        </div>
        <div className="panel padded form">
          <h2>
            <Wallet /> Paper order
          </h2>
          <small>
            {open
              ? book.qty + " units at " + inr(book.entry.price, 2)
              : "No open position"}{" "}
            · {c.allocation}% allocation limit
          </small>
          {!open && <Field label="Units" value={qty} set={quantity} min={1} />}
          <small>
            {end
              ? "End of history. Any open position is marked at the last close."
              : book.locked
                ? "Drawdown halt triggered. Reset to start over."
                : "A paper order advances one session and fills at the next open if affordable. One position at a time."}
          </small>
          <button
            className={"wide " + (open ? "sell" : "primary")}
            disabled={
              playing ||
              end ||
              book.locked ||
              (!open && (!Number.isInteger(qty) || qty < 1))
            }
            onClick={() => step(open ? "Sell" : "Buy")}
          >
            {open ? "Sell all at next open" : "Buy at next open"}
          </button>
          {err && <Banner error>{err}</Banner>}
          <small>
            Changing the market, capital, cost or risk settings starts a new
            replay. Export your journal before switching.
          </small>
        </div>
      </div>
      <div className="panel padded">
        <div className="between">
          <h2>
            <NotebookPen /> Trading journal
          </h2>
          <button
            className="outline"
            onClick={() =>
              toCsv("ForecastIQ-journal", [
                ["Date", "Entry", "Details"],
                ...s.orders.map((o) => [
                  b[o.at].date,
                  o.side,
                  o.qty + " units at " + b[o.at].open,
                ]),
                ...book.trades
                  .filter((o) => o.reason === "Risk limit")
                  .map((t) => [t.out, "Risk exit", t.exit]),
                ...s.notes.map((n) => [n.date, "Note", n.note]),
              ])
            }
          >
            <Download /> Export
          </button>
        </div>
        <div className="inline-entry">
          <input
            aria-label="Journal note"
            value={text}
            maxLength={500}
            placeholder="What did you notice today?"
            onChange={(e) => write(e.target.value)}
          />
          <button
            className="outline"
            disabled={!text.trim()}
            onClick={() => {
              update({
                ...s,
                notes: [
                  { date: row.date, note: text.trim() },
                  ...s.notes,
                ].slice(0, 200),
              });
              write("");
            }}
          >
            Add note
          </button>
        </div>
        {s.notes.map((n, j) => (
          <p key={j}>
            <b>{when(n.date)} </b>
            {n.note}
          </p>
        ))}
        <Grid
          heads={["Opened", "Closed", "Units", "Net P&L", "Reason"]}
          rows={[...book.trades]
            .reverse()
            .map((t) => [t.date, t.out, t.qty, inr(t.pnl, 2), t.reason])}
          empty="Closed trades will appear here."
        />
      </div>
      {reset && (
        <Modal title="Reset this replay?" close={() => confirm(false)}>
          <p>
            Your current virtual portfolio, paper orders and notes will be
            removed.
          </p>
          <button
            className="sell"
            onClick={() => {
              update(fresh());
              confirm(false);
              warn("");
            }}
          >
            Reset portfolio
          </button>
        </Modal>
      )}
    </>
  );
}
