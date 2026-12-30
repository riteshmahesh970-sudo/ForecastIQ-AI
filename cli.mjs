import { defaults, run, compareStrategies } from "./engine.mjs";
import { forecast, budget } from "./learning.mjs";
import {
  normalize,
  demoMarkets,
  demoMoney,
  demoSales,
  csvParse,
  assert,
} from "./data.mjs";
import { research } from "./research.mjs";
let input = "";
for await (let chunk of process.stdin) input += chunk;
try {
  const { mode = "backtest", csv, options = {}, item } = JSON.parse(input);
  const type =
    mode === "demand" ? "sales" : mode === "budget" ? "money" : "markets";
  let data =
    csv !== undefined && csv !== null
      ? normalize(csvParse(csv), type)
      : type === "markets"
        ? demoMarkets()
        : normalize(type === "sales" ? demoSales() : demoMoney(), type);
  const c = { ...defaults, ...options };
  let result;
  if (mode === "demand") {
    const m = forecast(data, item || data[0].item);
    result = {
      item: item || data[0].item,
      model: m.win.name,
      forecast: m.pred,
      date: m.date,
      mae: m.win.mae,
      gaps: m.missed,
      stockouts: m.stockouts,
    };
  } else if (mode === "budget") result = budget(data);
  else {
    assert(["backtest", "compare", "research"].includes(mode), "Unknown mode.");
    const r = run(data, c);
    result =
      mode === "compare"
        ? compareStrategies(data, c)
        : mode === "research"
          ? research(data, c, r, csv ? "Imported market" : "Demo market")
          : r;
  }
  process.stdout.write(JSON.stringify({ demo: csv == null, mode, result }));
} catch (e) {
  process.stdout.write(JSON.stringify({ error: e.message }));
  process.exitCode = 1;
}
