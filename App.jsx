import React, { useMemo, useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesCombined,
  ChartCandlestick,
  BookOpen,
  FlaskConical,
  BrainCircuit,
  ShoppingBag,
  Wallet,
  Table2,
  PanelLeft,
  Menu,
  ShieldCheck,
  CloudUpload,
  Database,
  Layers,
  Download,
  Sun,
  Moon,
  HelpCircle,
  ChevronRight,
  Trash2,
  CheckCircle2,
  LockKeyhole,
  ArrowLeftRight,
  FileChartColumn,
  BookOpenText,
  ChartSpline,
  Activity,
  Boxes,
} from "lucide-react";
import { Lab, Review, Paper } from "./Trading.jsx";
import { Demand, Money, Explorer } from "./Analytics.jsx";
import { Field, Modal, Banner, Mark, Grid } from "./parts.jsx";
import { run, defaults } from "./engine.mjs";
import { load, save, importFile, toCsv } from "./io.mjs";
import {
  demoMarkets,
  demoSales,
  demoMoney,
  normalize,
  marketRows,
  fields,
  rng,
} from "./data.mjs";
const r = rng(125);
const demo = {
  markets: marketRows(demoMarkets()),
  sales: demoSales(),
  money: demoMoney(),
  explore: [
    ["day", "visitors", "discount", "units"],
    ...Array.from({ length: 140 }, (_, i) => {
      let traffic = Math.floor(120 + r() * 95),
        off = Math.floor(r() * 25);
      return [
        i + 1,
        traffic,
        off,
        Math.round(traffic * 0.22 + off * 0.5 + r() * 8),
      ].map(String);
    }),
  ],
};
const types = {
  markets: "Market prices",
  sales: "Product sales",
  money: "Transactions",
  explore: "Any table",
};
const nav = [
  ["lab", "Strategy lab", ChartCandlestick],
  ["paper", "Paper trading", ArrowLeftRight],
  ["review", "Research desk", BrainCircuit],
  ["sales", "Demand forecast", Boxes],
  ["money", "Personal finance", Wallet],
  ["explore", "Data explorer", Table2],
];
const category = (key) => (Object.hasOwn(types, key) ? key : "markets");
const tabFromURL = () =>
  nav.find(([k]) => k === location.hash.slice(1))?.[0] || "lab";
function Upload({ current, complete, cancel, uploads }) {
  let [type, select] = useState(current),
    [rows, set] = useState(null),
    [file, name] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function read(f) {
    if (!f) return;
    wait(true);
    warn("");
    set(null);
    try {
      const grid = await importFile(f);
      normalize(grid, type);
      set(grid);
      name(f.name.slice(0, 80));
    } catch (e) {
      warn(e.message || "Could not parse file. Export values as CSV.");
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Import data" close={cancel}>
      <Field
        label="Use data for"
        type="text"
        options={Object.entries(types)}
        disabled={busy}
        value={type}
        set={(v) => {
          select(v);
          set(null);
          warn("");
        }}
      />
      <small>
        {type === "explore"
          ? "Include unique column names. For training, supply at least two numeric columns and 30 rows."
          : "Columns · " +
            fields[type].join(", ") +
            ". Dates use YYYY-MM-DD."}{" "}
        {type === "markets"
          ? "One asset, 65–6,000 sorted or unsorted daily rows. Optional peerOpen and peerClose."
          : type === "money"
            ? "Use income or expense with positive amounts."
            : type === "sales"
              ? "One total per product per day. Optional stockout column."
              : ""}
      </small>
      <label className="upload">
        <CloudUpload />
        <b>{busy ? "Reading…" : rows ? file : "Choose a spreadsheet"}</b>
        <small>CSV, TSV or XLSX · 4 MB · First sheet, values only</small>
        <input
          aria-label="Select file"
          type="file"
          accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={busy}
          onChange={(e) => {
            read(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      <div className="between">
        <button
          className="plain"
          onClick={() => toCsv("Example-" + type, demo[type])}
        >
          <Download /> Sample CSV
        </button>
        {uploads[type] && (
          <button className="plain" onClick={() => complete(type, null)}>
            Use demo instead
          </button>
        )}
      </div>
      {rows && (
        <>
          <b>
            {rows.length - 1} rows · {rows[0].length} columns
          </b>
          <Grid heads={rows[0]} rows={rows.slice(1, 4)} />
        </>
      )}
      {error && <Banner error>{error}</Banner>}
      <small>
        Imported files stay in this tab until you reload. Your saved briefs,
        paper orders and journal stay on this device. Export a replay before
        switching markets.
      </small>
      <button
        className="primary wide"
        disabled={!rows || busy}
        onClick={() => complete(type, { rows, file })}
      >
        Open dataset
      </button>
    </Modal>
  );
}
function Guide({ cancel }) {
  return (
    <Modal title="Using ForecastIQ" close={cancel}>
      <p>
        Explore the built-in examples or import your own data. Atlas Equity and
        its peer are generated market paths. All demo records are fictional.
      </p>
      <h3>Test a strategy</h3>
      <p>
        Choose a rule and run the backtest. Compare the net return with buy and
        hold. Chart ranges zoom the view only. Set the test window in Parameters
        to change the simulation. View the Rules tab for fill assumptions.
      </p>
      <h3>Practice with virtual cash</h3>
      <p>
        Paper trading replays up to 252 sessions one day at a time. Each order
        advances to the next open. Record what you expected, then export the
        journal.
      </p>
      <h3>Forecast with your own numbers</h3>
      <p>
        Choose Import data for a sample file. For sales, include at least 45
        consecutive days. For model training, exclude inputs derived from your
        answer. The data explorer predicts numeric values.
      </p>
      <h3>Limits & privacy</h3>
      <p>
        This educational simulator cannot place live orders. Historical results
        cannot predict returns. No market feed or external AI service is
        connected. Currency is INR. Saved notes and results are unencrypted,
        local to this installation and can be lost when storage is cleared.
      </p>
      <button className="primary" onClick={cancel}>
        Got it
      </button>
    </Modal>
  );
}
function App() {
  const [view, choose] = useState(tabFromURL),
    [uploads, store] = useState({}),
    [c, configure] = useState(defaults),
    [modal, pop] = useState(""),
    [theme, tint] = useState(() => load("theme", "dark")),
    [msg, toast] = useState(""),
    [menu, open] = useState(false),
    [version, tick] = useState(0);
  const timer = useRef(null);
  function notify(m) {
    toast(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => toast(""), 3600);
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save("theme", theme);
  }, [theme]);
  useEffect(() => {
    const back = () => {
      choose(tabFromURL());
      open(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", back);
    return () => window.removeEventListener("hashchange", back);
  }, []);
  function go(v) {
    location.hash = v;
    open(false);
    choose(v);
    window.scrollTo(0, 0);
  }
  let type = category(view),
    current = uploads[type],
    source =
      current?.file ||
      (type === "markets"
        ? "Demo market"
        : type === "sales"
          ? "Demo café"
          : type === "money"
            ? "Demo household"
            : "Demo sales"),
    rows = current?.rows || demo[type];
  let b = useMemo(
    () => normalize(uploads.markets?.rows || demo.markets, "markets"),
    [uploads.markets],
  );
  let data = useMemo(
    () => (type === "markets" ? b : normalize(rows, type)),
    [rows, type, b],
  );
  let result = useMemo(() => run(b, c), [b, c]);
  const props = {
    b,
    c,
    source,
    go,
    result,
    data,
    rows,
    notify,
    setConfig: configure,
  };
  function finish(t, obj) {
    store((o) => ({ ...o, [t]: obj }));
    pop("");
    if (t === "markets") configure(defaults);
    tick((v) => v + 1);
    go(t === "markets" ? "lab" : t);
    notify(
      obj
        ? "Loaded " + (obj.rows.length - 1) + " rows on device."
        : "Sample data restored.",
    );
  }
  let title = nav.find((n) => n[0] === view)[1];
  const Component = {
    lab: Lab,
    paper: Paper,
    review: Review,
    money: Money,
    sales: Demand,
    explore: Explorer,
  }[view];
  return (
    <div className="shell">
      <a
        className="skip"
        href="#workspace"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("workspace").focus();
        }}
      >
        Skip navigation
      </a>
      {menu && (
        <button
          onClick={() => open(false)}
          aria-label="Close navigation"
          className="scrim"
        />
      )}
      <aside className={menu ? "shown" : ""}>
        <div className="brand">
          <Mark />
          <span>
            Forecast<span>IQ</span>
          </span>
        </div>
        <nav>
          {nav.map(([k, t, Icon], i) => (
            <React.Fragment key={k}>
              {[0, 3].includes(i) && (
                <div className="group">{i ? "Analytics" : "Markets"}</div>
              )}
              <button
                aria-current={view === k ? "page" : undefined}
                className={view === k ? "selected" : ""}
                onClick={() => go(k)}
              >
                <Icon />
                {t}
              </button>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebottom">
          <button onClick={() => pop("help")}>
            <BookOpenText /> Quick guide
          </button>
          <button onClick={() => tint(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun /> : <Moon />}
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <div className="local">
            <LockKeyhole />
            <div>
              <b>Local workspace</b>
              <small>On-device analysis</small>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <div className="where">
            <button
              className="icon hamburger"
              aria-label="Open navigation"
              onClick={() => open(true)}
            >
              <Menu />
            </button>
            <div className="brand mobile">
              <Mark />
              <span>
                Forecast<span>IQ</span>
              </span>
            </div>
            <div className="crumb">
              <Layers /> Workspace <ChevronRight /> <b>{title}</b>
            </div>
          </div>
          <div className="topactions">
            <span className="data">
              <Database />
              {current ? "Your file" : "Demo data"}
            </span>
            <button className="outline import" onClick={() => pop("import")}>
              <CloudUpload />
              Import<span> data</span>
            </button>
            <button
              className="icon question"
              aria-label="Help"
              onClick={() => pop("help")}
            >
              <HelpCircle />
            </button>
          </div>
        </header>
        <div className="content" id="workspace" tabIndex={-1}>
          <Component {...props} key={view + version} />
          <footer>
            Research and simulation only. No live orders. Historical results do
            not guarantee future returns.
          </footer>
        </div>
      </main>
      {modal === "import" && (
        <Upload
          current={type}
          complete={finish}
          cancel={() => pop("")}
          uploads={uploads}
        />
      )}
      {modal === "help" && <Guide cancel={() => pop("")} />}
      {msg && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {msg}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
