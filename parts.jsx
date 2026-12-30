import React, {
  useState,
  useEffect,
  useRef,
  useId,
  useLayoutEffect,
} from "react";
import {
  X,
  ChevronDown,
  ArrowDownRight,
  ArrowUpRight,
  TriangleAlert,
  CheckCircle2,
  Info,
  Database,
  Download,
  CloudUpload,
} from "lucide-react";
import { mean, clamp, assert } from "./data.mjs";
export const format = (n, dp = 0) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-IN", {
        maximumFractionDigits: dp,
        minimumFractionDigits: dp,
      })
    : "—";
export const inr = (n, d = 0) =>
  (n < 0 ? "−" : "") + "₹" + format(Math.abs(n), d);
export const pc = (n, plus = false) =>
  Number.isFinite(n) ? (n > 0 && plus ? "+" : "") + format(n, 2) + "%" : "—";
export const sign = (v) => (v < 0 ? "red" : v > 0 ? "green" : "");
export const when = (d, year = true) =>
  typeof d !== "string" || d.length !== 10
    ? d
    : new Date(d).toLocaleString("en-GB", {
        timeZone: "UTC",
        day: "numeric",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
      });
export function Mark() {
  return (
    <svg
      className="mark"
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <path d="M2 31L16 7H24L10 31ZM14 31L28 7H36L22 31Z" fill="currentColor" />
      <path d="M26 31L32 21L38 31Z" fill="currentColor" />
    </svg>
  );
}
export function Field({
  label,
  value,
  set,
  type = "number",
  children,
  suffix,
  icon: Icon,
  options,
  help,
  ...p
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={"input " + (options ? "select" : "")}>
        {Icon && <Icon size={17} />}
        {options ? (
          <select
            aria-label={label}
            value={value}
            onChange={(e) =>
              set(type === "number" ? +e.target.value : e.target.value)
            }
            {...p}
          >
            {options.map(([k, z]) => (
              <option value={k} key={k}>
                {z}
              </option>
            ))}
          </select>
        ) : (
          <input
            aria-label={label}
            value={value ?? ""}
            type={type}
            onChange={(e) =>
              set(
                type === "number"
                  ? e.target.value === ""
                    ? ""
                    : Number(e.target.value)
                  : e.target.value,
              )
            }
            {...p}
          />
        )}
        {suffix && <span className="suffix">{suffix}</span>}
        {options && <ChevronDown size={15} />}
      </div>
      {help && <small>{help}</small>}
      {children}
    </label>
  );
}
export function Tabs({ value, options, set, kind = "" }) {
  return (
    <div className={"tabs " + kind}>
      {options.map(([key, v]) => (
        <button
          key={key}
          className={value === key ? "active" : ""}
          aria-pressed={value === key}
          onClick={() => set(key)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export function Banner({ children, error = false }) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={"banner " + (error ? "warning" : "")}
    >
      {error ? <TriangleAlert /> : <Info />}
      <div>{children}</div>
    </div>
  );
}
export function Metrics({ list }) {
  return (
    <div className="metrics">
      {list.map(([label, value, sub, color = "", spark], k) => (
        <div className="metric" key={label}>
          <div className="metric-head">
            {label}
            {spark && (
              <Tiny points={spark} negative={color === "red"} index={k} />
            )}
          </div>
          <b className={color}>{value}</b>
          <small>{sub}</small>
        </div>
      ))}
    </div>
  );
}
function Tiny({ points, negative, index }) {
  const p = points.filter(
      (z, i) => i % Math.max(1, Math.floor(points.length / 32)) === 0,
    ),
    lo = Math.min(...p),
    hi = Math.max(...p);
  const path = p
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        ((i * 75) / (p.length - 1 || 1)).toFixed(1) +
        " " +
        (25 - (22 * (v - lo)) / (hi - lo || 1)).toFixed(1),
    )
    .join("");
  const id = useId().replaceAll(":", "");
  return (
    <svg
      viewBox="0 0 76 28"
      aria-hidden="true"
      className={
        "spark " + (negative ? "red" : index === 1 ? "violet" : "green")
      }
    >
      <defs>
        <linearGradient id={id} x2="0%" y2="100%">
          <stop stopColor="currentColor" stopOpacity=".22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L75 28H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Grid({ heads, rows, empty = "No matching records." }) {
  return (
    <div className="scroller">
      <table>
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="empty">{empty}</div>}
    </div>
  );
}
export function Modal({ title, close, children }) {
  const r = useRef();
  useEffect(() => {
    let d = r.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={r}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === r.current) close();
      }}
    >
      <div className="modal-content">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function axis(n) {
  let m = Math.abs(n);
  if (m >= 1e7) return "₹" + +(n / 1e7).toFixed(3) + "Cr";
  if (m >= 1e5) return "₹" + +(n / 1e5).toFixed(3) + "L";
  if (m >= 1000) return "₹" + +(n / 1e3).toFixed(2) + "k";
  return "₹" + +n.toFixed(2);
}
export function Plot({
  series,
  second,
  bars,
  labels = ["Strategy", "Buy & hold"],
  money = true,
  negative = false,
  height = 288,
  percent = false,
}) {
  const ref = useRef(),
    [w, size] = useState(690),
    [at, point] = useState(null),
    id = useId().replaceAll(":", "");
  useLayoutEffect(() => {
    let el = ref.current;
    const set = () => size(Math.max(220, el.clientWidth || 690));
    set();
    if (typeof ResizeObserver !== "undefined") {
      let ro = new ResizeObserver(set);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);
  const count = series.length;
  if (!count) return <div ref={ref}>No observations</div>;
  const hover = at === null ? null : clamp(at, 0, count - 1),
    compact = w < 500;
  const fmt = (n) => (money ? inr(n, 2) : percent ? pc(n) : format(n, 1));
  let all = bars
    ? bars.flatMap((z) => [z.low, z.high])
    : series.map((z) => z.value).concat(second?.map((z) => z.value) || []);
  let min = Math.min(...all),
    max = Math.max(...all);
  const span = max - min || Math.abs(min) * 0.05 || 1,
    lo = min - span * 0.08,
    hi = max + span * 0.09;
  const edge = bars ? 6 : 4,
    right = w - (compact ? 57 : 74),
    h = compact ? Math.min(232, height) : height,
    bottom = h - 30,
    top = 12;
  const x = (j) => edge + ((right - edge) * j) / (count - 1 || 1),
    y = (p) => top + ((bottom - top) * (hi - p)) / (hi - lo);
  const step = Math.ceil(count / Math.max(300, w * 1.45));
  const path = (arr) =>
    arr
      .map(({ value }, j) =>
        j % step && j < count - 1
          ? ""
          : (j ? "L" : "M") + x(j).toFixed(2) + " " + y(value).toFixed(2),
      )
      .join(" ");
  const line = path(series),
    last = series.at(-1),
    color = negative ? "var(--red)" : "var(--mint)",
    n = compact ? 3 : 6;
  const row = hover === null ? null : series[hover],
    bar = bars?.[hover];
  const endY = y(last.value),
    ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * (4 - i)) / 4);
  return (
    <div
      ref={ref}
      className="plot"
      style={{ height: h }}
      tabIndex={0}
      role="group"
      aria-label={
        labels[0] +
        " over " +
        count +
        " observations. Left and right arrows inspect values."
      }
      onPointerMove={(e) =>
        point(
          clamp(
            Math.round(
              ((e.clientX - ref.current.getBoundingClientRect().left - edge) /
                (right - edge)) *
                (count - 1),
            ),
            0,
            count - 1,
          ),
        )
      }
      onPointerLeave={() => point(null)}
      onBlur={() => point(null)}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          point(
            clamp(
              (hover ?? count - 1) + (e.key === "ArrowLeft" ? -1 : 1),
              0,
              count - 1,
            ),
          );
        }
        if (e.key === "Escape") point(null);
      }}
    >
      <svg
        width="100%"
        height={h}
        viewBox={"0 0 " + w + " " + h}
        role="img"
        aria-label={
          labels[0] + " from " + fmt(series[0].value) + " to " + fmt(last.value)
        }
      >
        <defs>
          <linearGradient id={id} x1="0%" x2="0%" y1="0%" y2="100%">
            <stop stopColor={color} stopOpacity=".25" />
            <stop stopColor={color} offset="100%" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <path
              d={"M" + edge + " " + y(t) + "H" + right}
              className="gridline"
            />
            <text x={w - 1} y={y(t) + 4} textAnchor="end">
              {money ? axis(t) : percent ? format(t, 1) + "%" : +t.toFixed(1)}
            </text>
          </g>
        ))}
        {Array.from({ length: Math.min(n + 1, count) }, (_, i) => {
          let j = Math.round((i * (count - 1)) / Math.min(n, count - 1 || 1)),
            d = series[j].date;
          return (
            <g key={i}>
              <path
                d={"M" + x(j) + " " + top + "V" + bottom}
                className="gridline soft"
              />
              <text
                x={x(j)}
                y={h - 5}
                textAnchor={!i ? "start" : j === count - 1 ? "end" : "middle"}
              >
                {d?.length === 10 && count > 340
                  ? d.slice(0, 7)
                  : when(d, false)}
              </text>
            </g>
          );
        })}
        {!bars && (
          <path
            d={
              line +
              " L" +
              x(count - 1) +
              " " +
              bottom +
              " L" +
              edge +
              " " +
              bottom +
              "Z"
            }
            fill={"url(#" + id + ")"}
          />
        )}
        {second && (
          <path
            d={path(second)}
            stroke="var(--purple)"
            strokeWidth="1.75"
            strokeDasharray="5 4"
            fill="none"
            opacity=".9"
          />
        )}
        {bars ? (
          bars.map((b, i) => {
            let col = b.close >= b.open ? "var(--mint)" : "var(--red)",
              bw = Math.max(1, ((right - edge) / count) * 0.62);
            return (
              <g key={i}>
                <line
                  x1={x(i)}
                  x2={x(i)}
                  y1={y(b.high)}
                  y2={y(b.low)}
                  stroke={col}
                />
                <rect
                  x={x(i) - bw / 2}
                  y={y(Math.max(b.open, b.close))}
                  width={bw}
                  height={Math.max(1, Math.abs(y(b.open) - y(b.close)))}
                  rx=".8"
                  fill={col}
                />
              </g>
            );
          })
        ) : (
          <>
            <path
              d={line}
              stroke={color}
              strokeWidth="2.35"
              strokeLinejoin="round"
              fill="none"
            />
            <circle
              cx={x(count - 1)}
              cy={endY}
              r="6"
              fill={color}
              opacity=".19"
            />
            <circle cx={x(count - 1)} cy={endY} r="3.2" fill={color} />
          </>
        )}
        {row && (
          <>
            <path
              d={"M" + x(hover) + " " + top + "V" + bottom}
              stroke="var(--sub)"
              strokeDasharray="4 4"
            />
            <circle
              cx={x(hover)}
              cy={y(row.value)}
              r="4"
              fill={color}
              stroke="var(--panel)"
            />
          </>
        )}
      </svg>
      {row && (
        <div
          className="tooltip"
          role="status"
          style={{
            left: clamp(x(hover) + (x(hover) > w / 2 ? -195 : 12), 0, w - 182),
          }}
        >
          <small>{when(row.date)}</small>
          {bar ? (
            <div>
              O {inr(bar.open, 2)} · H {inr(bar.high, 2)}
              <br />L {inr(bar.low, 2)} · C {inr(bar.close, 2)}
            </div>
          ) : (
            <>
              <div>
                {labels[0]}{" "}
                <b className={negative ? "red" : "green"}>{fmt(row.value)}</b>
              </div>
              {second && (
                <div>
                  {labels[1]}{" "}
                  <b className="violet">{fmt(second[hover].value)}</b>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function Legend({ labels, negative }) {
  return (
    <div className="legend">
      {labels.map((l, i) => (
        <span key={i}>
          <i className={i ? "compare" : negative ? "loss" : ""} />
          {l}
        </span>
      ))}
    </div>
  );
}
