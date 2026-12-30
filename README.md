# ForecastIQ

**Replay a market day, check tomorrow’s stock needs or train a model on your own spreadsheet.** Everything on the dashboard runs in your browser. Demo prices, sales and personal transactions are generated locally and are fictional.

[Strategy lab](#strategy-lab) · [Paper trading](#paper-trading) · [Analytics](#analytics) · [Local API](#local-api) · [Android](#android) · [Checks](#checks)

## Quick start

Use Node.js 24. With the dependencies installed, no API key or market account is needed.

```sh
npm ci
npm run build
```

Open **dist/index.html** in a modern browser. Copy that one file for offline use. It includes the React interface, chart code, fonts and computing engine. A local server is optional. The interface never needs to send the spreadsheet to a backend.

Try **Describe a strategy** and enter `Test a 10/35 moving average for one year with ₹1 lakh`. Check the parameters, apply them and choose **Run backtest**. Open **Compare strategies** for the side-by-side results. A local parser recognizes a small vocabulary. It cannot fetch a ticker, execute free-form code or evaluate arbitrary text.

## Strategy lab

| Strategy | Experiment |
| --- | --- |
| Moving average | Hold while the fast average is above the slow one. |
| RSI reversal | Use crossings back through 30 and 70 with a rolling sum RSI. |
| Price breakout | Enter above a prior high and exit below a prior low. |
| Momentum | Test whether a positive trailing return persists. |
| Pairs rotation | Switch between two assets by their log price ratio. There is no short leg. |
| Neural forecast | Fit an 8 × 4 hidden-layer network using lagged price features and completed next-open returns. Refit every 63 bars. |
| Buy and hold | Measure the passive alternative over the same dates. |

A decision at a close can first trade at the following open. The simulator buys whole units, applies fees and slippage on both sides, and liquidates on the final close. The model uses at most 252 examples per fit. The latest eligible training label must already be observable at the signal close. Chart range buttons only zoom the display. Change the **test window** to rerun a shorter simulation.

A drawdown halt compares closing equity with its peak and exits at the next open. The actual loss can be larger. Sharpe and volatility use 252 sessions and zero interest. A fixed number of sessions approximates each month or year. Warm-up can shorten the available history. The chart benchmark uses full allocation without a halt. The comparison table aligns all usable strategies after warm-up and applies the chosen risk settings to every row.

**Research desk** combines eight deterministic reviews of the loaded data, technical indicators, user-supplied notes, price drift, strategy outcome, risk, limitations and next steps. The word counter cannot understand negation. The drift calculation is a scenario. These reviews do not represent eight independent language models. No online news service is connected.

## Paper trading

Replay up to 252 sessions, pause, step forward and enter a paper order. A buy or sell advances one session. Orders use the next opening price. One position can be open at a time. A rejected order advances the date without a fill. The last open position is marked to market. Export the journal before changing assets, capital or risk settings. The lab and the replay can show the same historical dates, so repeated runs are practice, not a blind test.

## Analytics

Use **Import data** for a sample CSV. Each workspace accepts CSV, TSV or a standard XLSX first worksheet, up to 4 MB. Use values only, unique headers, ISO dates and INR amounts. Excel serial dates assume the 1900 system. Formula cells are rejected. CSV is preferred.

| Workspace | Columns | Output |
| --- | --- | --- |
| Market prices | date, open, high, low, close. Optional volume, peerOpen and peerClose | Trades, benchmark, risk, candlesticks and CSV report. Use 65–6,000 distinct daily bars for one instrument. |
| Product sales | date, item, units, optional stockout | Next-day units, typical error and an order scenario with existing stock and pack sizes. Supply at least 45 consecutive days per item. |
| Personal finance | date, category, amount, type | Income and expenses by month, category totals, large transactions and a budget scenario. Use nonnegative amounts with income or expense. |
| Data explorer | Any table with unique headers | Column profiles, row search, optional exact deduplication and regression on 30–2,500 complete numeric records. |

Demand uses observations from 1, 7 and 14 days earlier and weekday signals. Windows containing a missing or sold-out lag are excluded. The baseline repeats sales from a week earlier. The final estimate refits on up to 1,000 eligible examples. If recent lags are incomplete, the order estimate is withheld. Partial finance months can distort the three-month spending average.

For regression, put records in chronological order. Select only inputs available at prediction time. Linear regression with L2 regularization, a seeded forest and the baseline compete on validation mean absolute error. The explorer also evaluates a neural net. The ordered split is about 65% training, 17% validation and 18% final testing. The final partition is excluded from model selection. Repeatedly revising features after seeing the test score can undermine that separation.

## Local API

The optional Python 3.12 service invokes the same Node engine as the web interface. After the web build, install the Python dependencies in a virtual environment.

```sh
python -m pip install -r requirements.txt
python server.py
```

Visit http://127.0.0.1:8765 or submit JSON to `POST /api/analyze`. The modes are backtest, compare, research, demand and budget. Omit csv for demo data. See `GET /openapi.json` for the schema.

```json
{"mode":"backtest","options":{"kind":"sma","fast":10,"slow":35,"capital":100000,"span":252,"fee":5,"slip":5}}
```

Keep this single-user development service on loopback. It has no account system or multi-user isolation. No credentials are included.

## Android

The preview wraps the same offline HTML in a WebView with a system file picker for importing and saving files. It declares no Internet permission. Use Android 9+ with a current Android System WebView. Build with JDK 17+, Android SDK platform 35, Build Tools 35.0.0, Bash, zip, unzip and Python 3.

```sh
npm run build
export ANDROID_HOME=/path/to/your/sdk
bash android.sh
```

The script checks signing, alignment and embedded HTML. It produces a one-time test signature unless FI_KEYSTORE and FI_PASSWORD are set in the environment. Back up local notes before uninstalling or changing builds. Never commit signing material.

## Checks

```sh
npm test
python -m unittest discover -p 'test_*.py' -v
```

The tests include future-bar changes, transaction costs, gaps and risk halts, cross-strategy alignment, offline navigation, spreadsheet imports, out-of-sample evaluation and API validation. The browser harness uses a simulated DOM. It does not verify a specific phone.

## Privacy and limits

Imported sheets remain in memory until reload. Saved research summaries, paper orders, notes and display preferences use unencrypted local browser storage. A saved summary can include the source filename and matched words from pasted notes. Device storage can be cleared. Export important results.

This is an educational simulator. No brokerage connection, live order submission, live prices or assured results. Inputs are taken as supplied. Corporate actions, taxes, liquidity, spread, market impact and dividends need separate handling. Historical returns and simulated data cannot establish future profitability. Verify every analysis independently.
