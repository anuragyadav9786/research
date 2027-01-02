# ThinkFin Analytics Methodology

Every metric below is implemented as a pure, deterministic Python function in
`analytics/` (repo root) — never calculated by an LLM (Rule 4). Each function
carries the same Definition/Formula/Input/Methodology/Interpretation/
Limitations documentation inline as a docstring; this file consolidates it
in one place and adds the cross-cutting assumptions that apply across
functions.

All functions are unit-tested in `backend/tests/analytics/` against
independently hand-computed reference values (see "Testing approach" below).

## Cross-cutting assumptions

| Assumption | Value | Where configured |
|---|---|---|
| Trading periods per year | 252 | `analytics/risk.PERIODS_PER_YEAR` |
| Risk-free rate (annual, decimal) | `Settings.risk_free_rate` (currently a placeholder `0.07`) | `backend/app/core/config.py` |
| Year length for CAGR | 365.25 days | `analytics/returns.py`, `analytics/rolling_returns.py` |

The risk-free rate is a **documented placeholder**, not an ingested value —
see `docs/BUILD_PLAN.md` open decision #4 (RBI 91-day T-bill rate is the
intended real source; not yet wired up). Every Sharpe/Sortino figure the
platform reports should be read as "assuming a 7% annual risk-free rate"
until that's replaced with a real feed and this document is updated.

## Returns (`analytics/returns.py`)

**CAGR** — Compound Annual Growth Rate
- Formula: `(nav_end / nav_start) ** (1/years) - 1`
- Input: start/end NAV, elapsed years (fractional allowed)
- Interpretation: the constant annual rate that reproduces the observed
  total return; use for any period > 1 year.
- Limitations: undefined for `years <= 0` or `nav_start <= 0`; unstable for
  sub-annual periods (use `simple_return` instead).

**Simple return** — point-to-point, non-annualized: `nav_end/nav_start - 1`.

**Unit splits** (`analytics/unit_splits.py`) — when a fund house changes a
unit's face value, the price jumps to a tenth or ten times (or a hundredth or
hundred times) overnight while nobody gains or loses. A one-day change within
5% of a power of ten is treated as a split, and earlier prices are put in
today's units. Stored prices stay as published. The daily returns job shows no
figure when a return is impossible and no split explains it.

## Rolling returns (`analytics/rolling_returns.py`)

- Definition: the distribution of CAGR outcomes across every historically
  possible entry date for a given holding period (e.g. "every 3-year hold").
- Methodology: window length in calendar days (`round(years * 365.25)`),
  end date matched to the last available NAV on/before the target date.
- Distribution stats reported: min, p10, p25, median, p75, p90, max
  (numpy linear-interpolation percentiles).
- Benchmark consistency: aligns fund and benchmark rolling series on shared
  start dates, then reports beat-rate %, average/median excess return, and
  the single worst relative-performance window.
- Limitation: an empty result means "not enough history for this window,"
  not zero performance — must be surfaced as such in the UI, never as a
  blank chart with no explanation.

## Risk & survival (`analytics/risk.py`, `analytics/drawdown.py`, `analytics/capture_ratio.py`, `analytics/alpha_beta.py`)

**Annualized volatility**: `std(daily_returns, ddof=1) * sqrt(252)`.

**Downside deviation**: `sqrt(mean(min(r - target, 0)^2)) * sqrt(252)` —
only sub-target returns contribute.

**Sharpe ratio**: `mean(daily_returns - daily_rf) / std(daily_returns) *
sqrt(252)`, where the annual risk-free rate is converted to a
compounding-consistent daily rate (`(1+rf)^(1/252) - 1`), not simply
divided by 252.

**Sortino ratio**: `(mean(daily_returns) - daily_rf) * 252 /
downside_deviation(daily_returns, target=daily_rf)`. The risk-free rate is
used both as the return being exceeded and as the downside-deviation
target — a documented, common but not universal, convention.

**Maximum drawdown**: worst peak-to-trough decline, with the specific peak
date, trough date, recovery date (or explicit "not yet recovered"), and
recovery duration in days. Identifies exactly the single worst episode, not
every drawdown in the series.

**Upside/Downside capture ratio**: the fund's geometric average monthly
return divided by the benchmark's, over the calendar months when the
benchmark rose (upside) or fell (downside), expressed as a percentage.
- Averages, not totals: compounding every falling period into one figure
  drives both sides towards -100% over a long history, so every older fund
  would read about 100%. (That was the method before `v0.2.0`.)
- Uses the whole history the fund and its benchmark share. Months still in
  progress, and months next to a gap in prices, are left out.
- Returns `None` — never a fabricated 0 or 100 — with fewer than 12
  complete months, or none of the relevant sign.
- Limitation: funds of different ages are measured over different markets.

**Months ahead**: over the same complete months, how many of the months the
benchmark rose, and how many of the months it fell, the fund did better than
it. Losing less in a falling month counts as better. It says how often, not by
how much. `None` with fewer than 12 complete months. Added in `v0.3.0`.

**Beta**: `Cov(fund, benchmark) / Var(benchmark)` over dates present in
both series. Single-factor market beta only — no sector/size/style
decomposition (see the later Fund Manager Skill Engine phase for that).

**Jensen's alpha**: `fund_return - [rf + beta*(benchmark_return - rf)]`,
computed from already-annualized returns and a computed beta. Positive
means the fund outperformed what its market exposure (beta) alone would
predict via CAPM — not a claim that a manager's stock-picking specifically
caused the excess.

## Concentration (`analytics/concentration.py`)

**Herfindahl-Hirschman Index (HHI)**: `sum((weight_pct_i / 100)^2) * 10000`.
The standard 0-10000 HHI scale, the same one used in US DOJ/FTC merger
antitrust analysis, applied here to portfolio weights instead of market
shares. A portfolio of N equal-weight holdings has `HHI = 10000/N`.
Labelled `diversified` (<1500), `moderate_concentration` (1500-2500), or
`high_concentration` (>=2500) — the DOJ/FTC thresholds, reused by
convention, not derived from portfolio-specific research. Understates true
concentration if the input weights don't sum close to 100% (e.g. only
top-holdings are disclosed) — always shown alongside total disclosed
weight so this is visible, never hidden.

**Top-N weight**: sum of the N largest holding weights (e.g. "top 5
holdings = X% of the portfolio"). Sums all holdings if there are fewer
than N — not an error, just a small/concentrated portfolio.

**Group weights**: a generic groupby-sum used for both sector allocation
and market-cap allocation — there's nothing holdings-specific about
"total weight per category."

Market-cap category (`securities.market_cap_category`) comes from AMFI's
half-yearly list: the 100 biggest listed companies are large cap, the next
150 mid cap, all others small cap. `label-company-sizes.yml` applies the
newest list after each month's holdings are saved, and weekly. Shares match
by ISIN, or by the company part of the ISIN when a split changed it. The
label is the company's size today, not on the holdings' date.

Everything else is grouped by what it is, never guessed: `other_shares`
(foreign, or listed since AMFI's list), `foreign_investments`, and
`not_in_shares` (lending, cash, fund units, contracts).

The stress test gives no sector or mid-cap figure for arbitrage and equity
savings funds. They hedge their shares with futures, whose weights many
fund houses' files leave out, so the exposure alone would overstate the fall.

## Overlap & correlation (`analytics/overlap.py`, `analytics/correlation.py`)

**Weighted overlap**: `sum(min(weight_a[label], weight_b[label]) for label
in union(weights_a, weights_b))`. The standard fund-research "portfolio
overlap" methodology — only the smaller of the two weights counts per
holding, since that's the exposure genuinely shared by both. Generic over
any label set: the same function computes security-level overlap or
sector-level overlap (`sector_overlap_pct` in the API is literally
`weighted_overlap_pct` applied to sector-aggregated weights instead of
per-security weights).

Security-level overlap leaves out spare cash and hedging contracts (futures,
options, swaps), and matches by security rather than by name, so two funds do
not look alike only because both keep some cash
(`overlap_service.investment_weights`).

**Overlap label**: `<20%` low, `20-50%` moderate, `>=50%` high. Unlike
HHI's DOJ/FTC thresholds, **there is no official regulatory standard for
portfolio overlap** — these are a commonly cited practitioner rule of
thumb, documented here as exactly that (an explicit "uncertain
methodology, documented rather than guessed" case per the project's
financial-methodology rule), not a precise cutoff backed by regulation.

**Return correlation**: standard Pearson correlation coefficient (`numpy.
corrcoef`) between two funds' daily NAV returns, aligned on common dates
only. Complements weighted overlap rather than replacing it — two funds
can hold entirely different stocks yet have highly correlated returns
(both quietly tracking the same market), or the reverse. Uses each
scheme's direct/growth NAV series by default (falls back to whichever
variant exists) since holdings-based overlap doesn't depend on plan/
option and a single representative return series is sufficient for this
purpose — see `fund_repository.get_default_variant`.

## Multi-fund portfolio combination (`analytics/portfolio.py`)

**Combine effective weights**: `effective_weight[label] = sum_over_funds(
fund_weight_pct/100 * per_fund_weight[fund].get(label, 0))`. The
"look-through" formula: how much of the *overall portfolio* each security
(or sector, or market-cap bucket — it's generic over the label) actually
represents once each fund's own weight in the portfolio is accounted for.
This is precisely how hidden cross-fund concentration becomes visible: two
funds that each look diversified individually can combine into a
portfolio that isn't, and this arithmetic is what surfaces that.

**Combine weighted returns**: `portfolio_return[t] = sum(fund_weight_pct/
100 * fund_return[t])`, restricted to dates present in every constituent
fund's history (inner join — documented limitation: a fund with a shorter
history shrinks the analyzable window for the whole portfolio) and
assuming static weights throughout (no rebalancing modeled — a real
portfolio drifts from target weights as constituent funds move; this
does not simulate that drift).

**Synthetic NAV from returns**: `nav[t] = base * prod(1 + returns[<=t])`
— reconstructs a NAV-like level series purely so the existing
`analytics.drawdown.max_drawdown` can run on a combined portfolio without
a second drawdown implementation. It's a hypothetical ₹`base` investment
growing at exactly the combined return series, not a real instrument.

Portfolio-level volatility/Sharpe/Sortino reuse `analytics/risk.py`
directly on the combined return series — no separate portfolio-risk
formulas exist, by design (Rule 5: don't duplicate).

## Building a portfolio (`analytics/fund_mix.py`, `frontend/src/lib/fundMix.ts`)

The server gives one price a month per fund; the visitor's browser does the sums.

- **Prices**: the first of each month, from January 2013. A single wrong price
  (over 17% off and back the next day) is dropped. A lasting one-day jump over
  17% is treated as a data fault, and the series starts after it.
- **Result**: every payment is split by share and left alone. Shares are not
  reset later. Monthly investing shows the yearly rate at which the payments
  grow to the final value (XIRR).
- **Shares that do not add up to 100%**: the result uses the same proportions,
  stretched to 100%, and the page says so.
- **How it grew**: the value at the start of each month, before that month's
  payment. The last point is the headline figure.
- **Month by month**: each fund's change from one month-end price to the next,
  counted by its share in every month. The months match the fund pages
  (`month_end_prices` and `fundGraph.ts` follow the same rules).
- **Best, usual and worst time**: the same number of years from every possible
  start month. "Usual" is the median. A length needs at least 12 start months.
- **The four checks**: limits are in `LIMITS` in `fundMix.ts`. Overlap uses the
  Compare page's line for "low" (20%). In December 2026 about three in four
  active share funds were below the spread and cost limits. The fall limit is a
  choice.

## Market-cycle behaviour (`analytics/market_regime.py`)

**Regime metrics**: return, volatility and max drawdown for a NAV series
restricted to a regime's `[start_date, end_date]` window — the same
questions `analytics.returns`, `analytics.risk` and `analytics.drawdown`
already answer for any date range, just applied to a market-regime window
specifically. Uses **simple, non-annualized return** rather than CAGR:
regimes are often shorter than a year (e.g. a 6-month correction), where
annualizing would misleadingly inflate or deflate the figure — the same
limitation `analytics.returns.cagr` documents for itself. Volatility is
still annualized (it's a rate, not a total).

Reports `available: false` (never a fabricated 0%) when the NAV series has
fewer than 2 observations inside the window — e.g. a fund whose history
starts after a regime already began.

**Regime summaries** are deterministic string templates built directly
from the computed fund/benchmark return numbers (outperform/underperform/
match, by how many percentage points) — never an LLM call, per Rule 4.

**Where the periods come from** (`analytics/market_cycles.py`): the Nifty 500
Total Returns Index stored in `benchmark_history`. A fall is a drop of at
least 15% from the last high, running from that high to its lowest point. It
is over once the index has gained 25% from the low or passed the old high;
the rise then runs to the next high that is followed by such a fall. Falls of
20% or more are typed `bear`, smaller ones `correction`, rises `bull`. The
move under way when the history begins is left out, since its start is
unknown. The last period is open and measured to the latest date.

A fund or benchmark that misses more than 14 days at either end of a period is
reported as unavailable for it, so a fund launched halfway through a fall is
not credited with a smaller one.

## Stress testing (`analytics/stress_testing.py`)

**Index shock**: `impact_pct = beta * shock_pct` — the standard first-order
CAPM approximation (a fund with beta B moves ~B times its benchmark).
Documented limitation: assumes the linear beta relationship, estimated
from ordinary historical daily returns, continues to hold during an
extreme, discontinuous move — real crises typically see both correlation
and volatility rise beyond what calm-period beta predicts.

**Exposure shock** (sector or market-cap): `impact_pct = (exposure_pct /
100) * shock_pct` — the fund's estimated impact from a shock isolated to
one segment it holds, assuming every other holding is unaffected.
Documented limitation: no contagion/spillover modeled (e.g. a severe IT
selloff dragging down broader sentiment isn't captured — only the fund's
direct, disclosed exposure to IT itself is).

**Configurable scenario table**: the 7 scenarios named in the product
spec are defined as data (`SCENARIOS`), each tagged `shock_type`. Three
map onto data this platform actually has and are computed
(`broad_market_down_25`, `midcap_down_40`, `it_sector_down_30`); four
(interest rates rising, recession, INR depreciation, inflation) are
tagged `shock_type="unmodeled"` with an explicit reason, because
estimating them honestly would need data this platform doesn't have yet —
bond duration/rate-sensitivity, currency exposure, a macro factor model.
**Inventing plausible-sounding sensitivity coefficients for those would
violate Rule 2/4** (no fabricated financial figures); marking them
unavailable is the documented-uncertainty alternative the project's own
rules call for. Every stress-test API response carries this list of
what's modeled and what isn't, never silently omitting the unmodeled
scenarios.

## Testing approach

Each module has a corresponding `backend/tests/analytics/test_*.py` file.
Reference values are computed one of three ways, in order of preference:
1. **Independent library** — e.g. `annualized_volatility` is checked against
   Python's stdlib `statistics.stdev`, not the analytics module's own
   internals.
2. **Deterministic construction** — e.g. rolling returns are tested against
   a NAV series built from a known constant daily growth rate, so the
   correct answer is derivable by hand from the construction, not just
   plausible-looking.
3. **Hand-computed arithmetic** — for formulas with no independent library
   equivalent (Sharpe, Sortino, capture ratios, Jensen's alpha), the test
   computes the expected value via the same documented formula using plain
   Python arithmetic, checking the implementation is a faithful, bug-free
   transcription of the documented method — plus edge cases (zero variance,
   no matching periods, insufficient observations) that must raise or
   return `None` rather than a misleading number.

Run with: `cd backend && source .venv/bin/activate && pytest tests/analytics -q`
