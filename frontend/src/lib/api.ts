import type { FundHouse, HoldingsCheck, HoldingsSaved, HoldingsUploadInput } from "@/types/adminHoldings";
import type { AmcDetailResponse, AmcListResponse } from "@/types/amc";
import type { SecurityHoldersResponse, SecuritySearchResponse } from "@/types/security";
import type {
  CategoryGroup,
  CategoryBenchmarkResponse,
  DiscoverFundsResponse,
  DiscoveryFiltersResponse,
  DrawdownResponse,
  FundDetail,
  FundListResponse,
  FundScreenerResponse,
  IntelligenceResponse,
  InvestmentValueResponse,
  NavHistoryResponse,
  ReturnsResponse,
  RiskResponse,
  RollingReturnsResponse,
  SipFrequency,
} from "@/types/fund";
import type { MixFund, MonthlyPrices } from "@/types/fundMix";
import type { MarketPulse, MarketRegimeBehaviorResponse } from "@/types/marketRegime";
import type { OverlapResponse } from "@/types/overlap";
import type { PortfolioResponse } from "@/types/portfolio";
import type { PortfolioAnalysisResponse, PortfolioHoldingInput } from "@/types/portfolioAnalysis";
import type { StressTestResponse } from "@/types/stressTest";
import type { AISummaryResponse } from "@/types/aiSummary";
import type { CASComparisonResponse, CASParseResponse } from "@/types/cas";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function extractErrorMessage(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI/Pydantic validation error shape: [{loc, msg, type}, ...]
    return detail.map((d) => (typeof d === "object" && d && "msg" in d ? String(d.msg) : String(d))).join("; ");
  }
  return fallback;
}

// Every value this API serves changes at most once a day, so answers are kept
// and reused. After REVALIDATE_SECONDS Next.js still hands out the kept answer
// once, however old it is, while it fetches a new one. A page nobody had opened
// for weeks therefore showed figures from weeks ago. Each kept answer now
// belongs to one part of the day and is not used after it.
const REVALIDATE_SECONDS = 60;

const HOUR_MS = 3_600_000;
const IST_OFFSET_MS = 5.5 * HOUR_MS;
/** 6 AM, noon and 6 PM in India. None falls at night, when the backend sleeps
 * and only kept answers can be shown. */
const PART_START_HOURS = [6, 12, 18];

/** Names the part of the day `time` is in, and when that part began. */
function dayPart(time: number): { name: string; start: number } {
  const ist = time + IST_OFFSET_MS;
  const midnight = Math.floor(ist / (24 * HOUR_MS)) * 24 * HOUR_MS;
  const hour = PART_START_HOURS.findLast((h) => ist >= midnight + h * HOUR_MS);
  // Before 6 AM it is still the evening part that began the day before.
  const start = hour === undefined ? midnight - 6 * HOUR_MS : midnight + hour * HOUR_MS;
  return { name: new Date(start).toISOString().slice(0, 13), start: start - IST_OFFSET_MS };
}

/** Next.js keeps answers apart by the options they were asked with, so this
 * header ties an answer to its part of the day. The backend ignores it. */
function keptFor(name: string): RequestInit {
  return { headers: { "x-figures-for": name }, next: { revalidate: REVALIDATE_SECONDS } };
}

/** Falls back to the previous part's kept answer if the backend is not
 * answering, so a page that worked an hour ago does not turn into an error. */
async function fetchKept(url: string): Promise<Response> {
  const now = dayPart(Date.now());
  const response = await fetch(url, keptFor(now.name)).catch(() => null);
  if (response && response.status !== 429 && response.status < 500) return response;

  const before = dayPart(now.start - 1);
  const kept = await fetch(url, keptFor(before.name)).catch(() => null);
  if (kept?.ok) return kept;
  if (response) return response;
  throw new TypeError("The backend could not be reached");
}

async function apiGet<T>(
  path: string,
  params?: Record<string, unknown>,
  caching?: RequestInit,
): Promise<T> {
  const url = new URL(`${API_BASE_URL}${path}`);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  // Only the server keeps answers; a browser would have to ask permission to
  // send the extra header.
  const keep = !caching && typeof window === "undefined";
  const response = await (keep ? fetchKept(url.toString()) : fetch(url.toString(), caching));
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new ApiError(response.status, extractErrorMessage(body, `Request to ${path} failed`));
  }
  return response.json();
}

async function apiPost<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new ApiError(response.status, extractErrorMessage(body, `Request to ${path} failed`));
  }
  return response.json();
}

export interface FundListFilters {
  search?: string;
  category?: string;
  group?: string;
  sub_category?: string;
  amc?: string;
  min_growth?: number;
  max_fee?: number;
  limit?: number;
  offset?: number;
  [key: string]: string | number | undefined;
}

export function listFunds(filters: FundListFilters = {}): Promise<FundListResponse> {
  return apiGet<FundListResponse>("/api/funds", filters);
}

export function countFunds(filters: Omit<FundListFilters, "limit" | "offset"> = {}): Promise<{ count: number }> {
  return apiGet<{ count: number }>("/api/funds/count", filters);
}

export function getFund(fundId: number): Promise<FundDetail> {
  return apiGet<FundDetail>(`/api/funds/${fundId}`);
}

/** Skips the short cache, to see whether past prices have just been loaded. */
export function getFundFresh(fundId: number): Promise<FundDetail> {
  // React answers a repeated address with the first answer, whatever the cache
  // setting, unless the request carries a signal.
  const { signal } = new AbortController();
  return apiGet<FundDetail>(`/api/funds/${fundId}`, undefined, { cache: "no-store", signal });
}

/** For "Test a mix of funds". Not kept here: /mix-data decides how long. */
export function getMixFund(fundId: number): Promise<MixFund> {
  return apiGet<MixFund>(`/api/funds/${fundId}/mix-data`, undefined, { cache: "no-store" });
}

export function getIndexMonths(): Promise<MonthlyPrices> {
  return apiGet<MonthlyPrices>("/api/market/index-months", undefined, { cache: "no-store" });
}

/** Makes the backend load and keep this fund's past prices. */
export async function loadFundHistory(fundId: number): Promise<void> {
  await apiGet(`/api/funds/${fundId}/nav-history`, undefined, { cache: "no-store" });
}

/** Funds whose page has something to read, for the sitemap. */
export function getIndexableFunds(): Promise<{ fund_ids: number[] }> {
  return apiGet<{ fund_ids: number[] }>("/api/funds/indexable");
}

export function getFundReturns(fundId: number): Promise<ReturnsResponse> {
  return apiGet<ReturnsResponse>(`/api/funds/${fundId}/returns`);
}

export function getFundRisk(fundId: number): Promise<RiskResponse> {
  return apiGet<RiskResponse>(`/api/funds/${fundId}/risk`);
}

export function getFundInvestmentValue(
  fundId: number,
  params: { lumpsum?: number; sip_amount?: number; sip_frequency?: SipFrequency } = {},
): Promise<InvestmentValueResponse> {
  return apiGet<InvestmentValueResponse>(`/api/funds/${fundId}/investment-value`, params);
}

export function getFundRollingReturns(
  fundId: number,
  params: { window_years?: number } = {},
): Promise<RollingReturnsResponse> {
  return apiGet<RollingReturnsResponse>(`/api/funds/${fundId}/rolling-returns`, params);
}

export function getFundDrawdown(fundId: number): Promise<DrawdownResponse> {
  return apiGet<DrawdownResponse>(`/api/funds/${fundId}/drawdown`);
}

export function getFundCategoryBenchmark(fundId: number): Promise<CategoryBenchmarkResponse> {
  return apiGet<CategoryBenchmarkResponse>(`/api/funds/${fundId}/category-benchmark`);
}

export function getCategories(): Promise<{ groups: CategoryGroup[] }> {
  return apiGet<{ groups: CategoryGroup[] }>("/api/funds/categories");
}

export function getDiscoveryFilters(): Promise<DiscoveryFiltersResponse> {
  return apiGet<DiscoveryFiltersResponse>("/api/funds/discover/filters");
}

export function getDiscoveredFunds(filterKey: string): Promise<DiscoverFundsResponse> {
  return apiGet<DiscoverFundsResponse>("/api/funds/discover", { filter: filterKey });
}

export function getFundScreener(
  sortBy: string,
  sortDir: "asc" | "desc",
  limit?: number,
): Promise<FundScreenerResponse> {
  return apiGet<FundScreenerResponse>("/api/funds/screener", { sort_by: sortBy, sort_dir: sortDir, limit });
}

export function getFundPortfolio(fundId: number): Promise<PortfolioResponse> {
  return apiGet<PortfolioResponse>(`/api/funds/${fundId}/portfolio`);
}

export function getFundOverlap(fundId: number, compareTo: number): Promise<OverlapResponse> {
  return apiGet<OverlapResponse>(`/api/funds/${fundId}/overlap`, { compare_to: compareTo });
}

export function getFundNavHistory(fundId: number): Promise<NavHistoryResponse> {
  return apiGet<NavHistoryResponse>(`/api/funds/${fundId}/nav-history`);
}

export function analysePortfolio(holdings: PortfolioHoldingInput[]): Promise<PortfolioAnalysisResponse> {
  return apiPost<PortfolioAnalysisResponse>("/api/portfolio/analyse", { holdings });
}

export function listAmcs(): Promise<AmcListResponse> {
  return apiGet<AmcListResponse>("/api/amcs");
}

export function getAmc(amcId: number): Promise<AmcDetailResponse> {
  return apiGet<AmcDetailResponse>(`/api/amcs/${amcId}`);
}

export function searchSecurities(q: string): Promise<SecuritySearchResponse> {
  return apiGet<SecuritySearchResponse>("/api/securities/search", { q });
}

export function getSecurityHolders(securityId: number): Promise<SecurityHoldersResponse> {
  return apiGet<SecurityHoldersResponse>(`/api/securities/${securityId}/holders`);
}

export async function parseCasStatement(file: File, password?: string): Promise<CASParseResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (password) formData.append("password", password);

  const response = await fetch(`${API_BASE_URL}/api/portfolio/cas/parse`, { method: "POST", body: formData });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new ApiError(response.status, extractErrorMessage(body, "Could not parse this statement."));
  }
  return response.json();
}

export async function compareCasStatements(
  previousFile: File,
  previousPassword: string | undefined,
  currentFile: File,
  currentPassword: string | undefined,
): Promise<CASComparisonResponse> {
  const formData = new FormData();
  formData.append("previous_file", previousFile);
  if (previousPassword) formData.append("previous_password", previousPassword);
  formData.append("current_file", currentFile);
  if (currentPassword) formData.append("current_password", currentPassword);

  const response = await fetch(`${API_BASE_URL}/api/portfolio/cas/compare`, { method: "POST", body: formData });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new ApiError(response.status, extractErrorMessage(body, "Could not compare these statements."));
  }
  return response.json();
}

export function getFundMarketRegimes(
  fundId: number,
): Promise<MarketRegimeBehaviorResponse> {
  return apiGet<MarketRegimeBehaviorResponse>(`/api/funds/${fundId}/market-regimes`);
}

export function getMarketPulse(): Promise<MarketPulse> {
  return apiGet<MarketPulse>("/api/market/pulse");
}

export function getFundStressTest(fundId: number): Promise<StressTestResponse> {
  return apiGet<StressTestResponse>(`/api/funds/${fundId}/stress-test`);
}

// Bundles returns + risk + rolling(3y) + drawdown into one backend call
// instead of four — the fund detail page uses this for everything except
// a non-default rolling window, which still needs its own request.
export function getFundIntelligence(fundId: number): Promise<IntelligenceResponse> {
  return apiGet<IntelligenceResponse>(`/api/funds/${fundId}/intelligence`);
}

export function getFundAiSummary(fundId: number): Promise<AISummaryResponse> {
  return apiGet<AISummaryResponse>(`/api/funds/${fundId}/ai-summary`);
}

// Percent-encoded because an HTTP header cannot carry every character.
const adminHeaders = (password: string) => ({ "X-Admin-Password": encodeURIComponent(password) });

async function adminHoldingsRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/admin/holdings/${path}`, { ...init, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new ApiError(response.status, extractErrorMessage(body, "Something went wrong. Please try again."));
  }
  return response.json();
}

function holdingsForm({ fundHouseId, month, files }: HoldingsUploadInput): FormData {
  const formData = new FormData();
  formData.append("amc_id", String(fundHouseId));
  formData.append("month", month);
  for (const file of files) formData.append("files", file);
  return formData;
}

export function listFundHouses(password: string): Promise<FundHouse[]> {
  return adminHoldingsRequest("fund-houses", { headers: adminHeaders(password) });
}

export function checkHoldings(password: string, input: HoldingsUploadInput): Promise<HoldingsCheck> {
  return adminHoldingsRequest("check", { method: "POST", headers: adminHeaders(password), body: holdingsForm(input) });
}

export function saveHoldings(
  password: string,
  input: HoldingsUploadInput,
  fingerprint: string,
): Promise<HoldingsSaved> {
  const body = holdingsForm(input);
  body.append("fingerprint", fingerprint);
  return adminHoldingsRequest("save", { method: "POST", headers: adminHeaders(password), body });
}
