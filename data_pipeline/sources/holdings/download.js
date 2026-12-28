// Downloads one month's portfolio files from the fund houses' own disclosure
// pages, the way a visitor would: open the page, click the month's file.
//
//   node data_pipeline/sources/holdings/download.js 2026-11 OUTPUT_DIR [sbi hdfc ...]
//
// Files land in OUTPUT_DIR/<fund house>/. A fund house that fails is reported
// and does not stop the others; the exit code is then 1. Needs Playwright with
// Chromium. Nippon is deliberately absent: its robots.txt excludes the files.
const fs = require("fs");
const path = require("path");
const { chromium, request } = require("playwright");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function monthInfo(value) {
  const match = /^(20\d\d)-(0[1-9]|1[0-2])$/.exec(value || "");
  if (!match) throw new Error("month must look like 2026-11");
  const [year, number] = [match[1], match[2]];
  const name = MONTHS[Number(number) - 1];
  const day = String(new Date(Date.UTC(Number(year), Number(number), 0)).getUTCDate());
  return {
    year,
    name,
    lastDay: day,
    // "30 November 2026", "30th November 2026"
    longDate: new RegExp(`\\b${day}(st|nd|rd|th)?[ -]${name}[ -]${year}`, "i"),
    // The styles seen in file names: 30112026, 30_11_2026, november-30-2026, july--2026
    inFileName: new RegExp(`${day}[_-]?${number}[_-]?${year}|${name}[-_ ]*(${day})?[-_ ]*${year}`, "i"),
  };
}

async function open(browser, url) {
  const page = await browser.newPage({ acceptDownloads: true });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  // These pages show their controls before clicks on them do anything, and
  // give no sign of when they are ready.
  await page.waitForTimeout(8000);
  return page;
}

async function saveDownload(page, click, dir, timeout = 30000) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout }), click()]);
  await download.saveAs(path.join(dir, download.suggestedFilename().replace(/[^\w.() -]/g, "_")));
}

async function saveUrl(client, url, dir) {
  const response = await client.get(url, { timeout: 120000 });
  if (!response.ok()) throw new Error(`HTTP ${response.status()} for ${url}`);
  fs.writeFileSync(path.join(dir, decodeURIComponent(path.basename(new URL(url).pathname))), await response.body());
}

const FUND_HOUSES = {
  async sbi(browser, month, dir) {
    const page = await open(browser, "https://www.sbimf.com/portfolios");
    const links = page.locator('a[href*="all-schemes-monthly-portfolio"]');
    await links.first().waitFor({ state: "attached", timeout: 40000 });
    const url = (await links.evaluateAll((all) => all.map((a) => a.href))).find((href) => month.inFileName.test(href));
    if (!url) throw new Error("this month's file is not listed yet");
    // robots.txt excludes "*.xlsx?*"; the address without its query is allowed.
    await saveUrl(page.request, url.split("?")[0], dir);
  },

  async "aditya-birla"(browser, month, dir) {
    const page = await open(browser, "https://mutualfund.adityabirlacapital.com/forms-and-downloads/portfolio");
    const links = page.locator('a[href*="/monthly-portfolio/"]');
    await links.first().waitFor({ state: "attached", timeout: 40000 });
    const url = (await links.evaluateAll((all) => all.map((a) => a.href))).find((href) => month.inFileName.test(path.basename(href)));
    if (!url) throw new Error("this month's file is not listed yet");
    await saveUrl(page.request, url, dir);
  },

  async axis(browser, month, dir) {
    const page = await open(browser, "https://www.axismf.com/statutory-disclosures");
    const listed = page.waitForResponse((r) => r.url().includes("get-scheme-documents"), { timeout: 60000 });
    await page.getByText(/^8\. Portfolios/).first().click({ timeout: 40000 });
    const text = await (await listed).text();
    const urls = [...new Set(text.match(/https?:[^"]+?\.xlsx?/gi) || [])];
    const url = urls.find((u) => /monthly[_ -]?portfolio/i.test(path.basename(u)) && month.inFileName.test(path.basename(u)));
    if (!url) throw new Error("this month's file is not listed yet");
    await saveUrl(page.request, url, dir);
  },

  async uti(browser, month, dir) {
    const page = await open(browser, "https://www.utimf.com/downloads/consolidate-all-portfolio-disclosure");
    const boxes = page.locator("input[role=combobox]");
    for (const [index, choice] of [[1, month.year], [2, month.name]]) {
      await boxes.nth(index).click({ timeout: 40000 });
      await page.locator("[role=option]", { hasText: choice }).first().click({ timeout: 10000 });
    }
    await page.getByText("Get Portfolio", { exact: true }).click();
    const file = page.getByText(new RegExp(`Consolidated Portfolio ${month.name} ${month.year}`, "i")).first();
    await file.waitFor({ timeout: 20000 }).catch(() => {
      throw new Error("this month's file is not listed yet");
    });
    await saveDownload(page, () => file.click(), dir);
  },

  // Tata's site answers plain requests (its robots.txt allows everything)
  // but not a headless browser, so this one asks without a browser.
  async tata(browser, month, dir) {
    const client = await request.newContext();
    try {
      const listing = await client.get("https://www.tatamutualfund.com/schemes-related/portfolio", { timeout: 60000 });
      if (!listing.ok()) throw new Error(`HTTP ${listing.status()} for the list of files`);
      const urls = (await listing.text()).match(/https:[^"\\]*\/system\/files\/[^"\\]+\.xlsx?/gi) || [];
      const url = urls.find((candidate) => {
        const name = path.basename(decodeURIComponent(candidate));
        return /^monthly portfolio/i.test(name) && month.longDate.test(name);
      });
      if (!url) throw new Error("this month's file is not listed yet");
      await saveUrl(client, url, dir);
    } finally {
      await client.dispose();
    }
  },

  // ICICI's page of downloads does not load here, but its robots.txt allows
  // everything and its file address follows the month.
  async icici(browser, month, dir) {
    const client = await request.newContext();
    try {
      const url =
        "https://www.icicipruamc.com/blob/downloads/Files/Monthly%20Portfolio%20Disclosures/" +
        `${month.year}/${month.name.slice(0, 3)}/Monthly-Portfolio-Disclosure-${month.name}-${month.year}.zip`;
      await saveUrl(client, url, dir).catch((error) => {
        throw new Error(`this month's file is not at its usual address (${error.message})`);
      });
    } finally {
      await client.dispose();
    }
  },

  // Kotak's pages refuse automated visits, but its file address is open to
  // anyone and has followed this pattern since at least October 2026.
  async kotak(browser, month, dir) {
    const url =
      "https://vatseelabs-s3.kotakmf.com/FAD/Portfolios/" +
      `Consolidated-SEBI-Portfolio-as-on-${month.name}-${month.lastDay}%2C-${month.year}/` +
      `ConsolidatedSEBIPortfolio${month.name}${month.year}.xlsx`;
    const page = await browser.newPage();
    await saveUrl(page.request, url, dir).catch((error) => {
      // The file store also answers 403, not 404, for a file that is not there.
      throw new Error(`this month's file is not at its usual address (${error.message})`);
    });
  },

  // One file per fund.
  async hdfc(browser, month, dir) {
    const url = "https://www.hdfcfund.com/statutory-disclosure/portfolio/monthly-portfolio";
    const list = async () => {
      const page = await open(browser, url);
      const links = page.locator('a[href*=".xlsx"]').filter({ hasText: month.longDate });
      await links.first().waitFor({ timeout: 40000 }).catch(() => {
        throw new Error("this month's files are not listed yet");
      });
      return [page, links];
    };
    const count = await (await list())[1].count();
    await inTurns(3, count, async (indexes) => {
      const [page, links] = await list();
      for (const i of indexes) await retry(() => saveDownload(page, () => links.nth(i).click(), dir));
    });
    expectFiles(dir, count);
  },

  // One file per fund, behind a drop-down of funds.
  async bandhan(browser, month, dir) {
    const chosenFund = () =>
      document.body.innerText
        .split("\n")
        .map((line) => line.trim())
        .find((line) => /^Bandhan (?!Mutual Fund).*\b(Fund|FOF|ETF|Plan)\b/.test(line));
    const start = async () => {
      // About one request in several never gets an answer, and then the page
      // stays without its list of funds. Opening it again helps.
      for (let attempt = 1; ; attempt += 1) {
        const page = await browser.newPage({ acceptDownloads: true });
        try {
          await page.goto("https://bandhanmutual.com/statutory-disclosures/scheme-portfolios/monthly-half-yearly", {
            waitUntil: "domcontentloaded",
            timeout: 20000,
          });
          await page.waitForFunction(chosenFund, null, { timeout: 15000 });
          await page.waitForTimeout(3000);
          return page;
        } catch (error) {
          await page.close().catch(() => {});
          if (attempt === 5) throw error;
        }
      }
    };
    const openList = async (page, current) => {
      await page.getByText(current, { exact: true }).first().click({ timeout: 10000 });
      await page.locator("li", { hasText: /^Bandhan / }).first().waitFor({ timeout: 10000 });
    };
    let page = await start();
    const initial = await page.evaluate(chosenFund);
    await openList(page, initial);
    const names = [...new Set((await page.locator("li", { hasText: /^Bandhan / }).allInnerTexts()).map((n) => n.trim()))];
    const without = [];
    // One page at a time, and three tries for each fund, for the same reason.
    const waiting = names.map((name) => ({ name, tries: 0 }));
    const failed = [];
    await page.getByText(initial, { exact: true }).last().click({ timeout: 10000 }); // closes the list
    let current = initial;
    while (waiting.length) {
      const fund = waiting.shift();
      try {
        if (!page) {
          page = await start();
          current = initial;
        }
        if (fund.name !== current) {
          await openList(page, current);
          // The previous fund's file stays on screen until the new answer arrives.
          const answer = page.waitForResponse(/cms-call/, { timeout: 8000 });
          await Promise.all([answer, page.getByText(fund.name, { exact: true }).last().click({ timeout: 10000 })]);
          current = fund.name;
          await page.waitForTimeout(500);
        }
        const file = page.getByText(month.longDate).first();
        // Matured funds stay in the list with nothing to download.
        if (await file.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
          await saveDownload(page, () => file.click({ timeout: 5000 }), dir, 10000);
        } else {
          without.push(fund.name);
        }
      } catch {
        if (page) await page.close().catch(() => {});
        page = null;
        fund.tries += 1;
        if (fund.tries < 3) waiting.push(fund);
        else failed.push(fund.name);
      }
    }
    // The site never answers for some matured funds, so a few are only
    // reported; the reading step lists any fund lost since last month.
    if (failed.length > 3) throw new Error(`could not download ${failed.join("; ")}`);
    if (failed.length) console.log(`bandhan: no answer for ${failed.join("; ")}`);
    if (without.length === names.length) throw new Error("this month's files are not listed yet");
    if (without.length) console.log(`bandhan: no file for ${without.join("; ")}`);
    expectFiles(dir, names.length - without.length - failed.length);
  },
};

async function inTurns(workers, count, run) {
  const indexes = [...Array(count).keys()];
  await Promise.all([...Array(workers).keys()].map((w) => run(indexes.filter((i) => i % workers === w))));
}

async function retry(action) {
  try {
    await action();
  } catch {
    await action();
  }
}

function expectFiles(dir, expected) {
  const found = fs.readdirSync(dir).length;
  if (found !== expected) throw new Error(`expected ${expected} files, got ${found}`);
}

async function main() {
  const [monthText, output, ...chosen] = process.argv.slice(2);
  const month = monthInfo(monthText);
  if (!output) throw new Error("usage: download.js YYYY-MM OUTPUT_DIR [fund house ...]");
  const names = chosen.length ? chosen : Object.keys(FUND_HOUSES);
  const unknown = names.filter((name) => !FUND_HOUSES[name]);
  if (unknown.length) throw new Error(`unknown fund house: ${unknown.join(", ")}`);

  const browser = await chromium.launch();
  await Promise.all(
    names.map(async (name) => {
      const dir = path.join(output, name);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      try {
        await FUND_HOUSES[name](browser, month, dir);
        console.log(`${name}: ${fs.readdirSync(dir).length} file(s)`);
      } catch (error) {
        console.error(`${name}: FAILED: ${error.message.split("\n")[0]}`);
        process.exitCode = 1;
      }
    }),
  );
  await browser.close();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
