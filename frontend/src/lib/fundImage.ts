import { plainCategory } from "@/lib/plainCategory";
import { COMPANY } from "@/lib/company";
import { formatDate, formatRupees } from "@/lib/format";
import { biggestInvestments, plainHoldingName, sharePct } from "@/lib/plainHoldings";
import type { FundDetail } from "@/types/fund";
import type { PortfolioResponse } from "@/types/portfolio";

/** What the picture of a fund says. Facts only, no past returns: AMFI asks
 * distributors to get the fund house's approval before circulating a named
 * fund's performance. */
export interface FundImageFacts {
  id: number;
  name: string;
  kind: { label: string; description: string } | null;
  fee: { pct: string; rupees: string; date: string } | null;
  owns: { date: string; items: { name: string; pct: number; shown: string }[] } | null;
}

const EXAMPLE_AMOUNT = 10000;

export function fundImageFacts(fund: FundDetail, portfolio: PortfolioResponse | null): FundImageFacts {
  const category = plainCategory(fund.category);
  const biggest = portfolio?.available ? biggestInvestments(portfolio, 5) : [];
  const fee = fund.fees?.direct.total;
  return {
    id: fund.id,
    name: fund.scheme_name,
    kind: category,
    fee:
      fund.fees && fee !== undefined
        ? { pct: `${fee.toFixed(2)}%`, rupees: formatRupees((EXAMPLE_AMOUNT * fee) / 100), date: formatDate(fund.fees.as_of_date) }
        : null,
    owns:
      portfolio && biggest.length > 0
        ? {
            date: formatDate(portfolio.as_of_date),
            items: biggest.map((h) => ({ name: plainHoldingName(h.security_name), pct: h.weight_pct, shown: sharePct(h.weight_pct) })),
          }
        : null,
  };
}

const WIDTH = 1080;
const EDGE = 72;
const PANEL_PAD = 44;
const INNER = WIDTH - 2 * EDGE;

const INK = "#10204b";
const SOFT = "#47557c";
const BLUE = "#1a56f0";

function loadPicture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const picture = new Image();
    picture.onload = () => resolve(picture);
    picture.onerror = reject;
    picture.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && ctx.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

function shorten(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Draws everything from the top and returns how tall it came out. */
function draw(ctx: CanvasRenderingContext2D, facts: FundImageFacts, logo: HTMLImageElement, font: string, page: string): number {
  let y = 64;
  const pen = (weight: number, size: number, color: string) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
  };
  const box = (x: number, top: number, width: number, height: number, radius: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, top, width, height, radius);
    ctx.fill();
  };
  const lines = (text: string, lineHeight: number) => {
    for (const line of wrap(ctx, text, INNER)) {
      ctx.fillText(line, EDGE, y);
      y += lineHeight;
    }
  };
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  ctx.drawImage(logo, EDGE, y, 72, 72);
  pen(700, 42, INK);
  ctx.fillText("ThinkFin", EDGE + 92, y + 14);
  y += 72 + 56;

  if (facts.kind) {
    pen(700, 28, "#1141c4");
    const width = ctx.measureText(facts.kind.label).width + 48;
    box(EDGE, y, width, 54, 27, "#ffffff");
    ctx.fillStyle = "#1141c4";
    ctx.fillText(facts.kind.label, EDGE + 24, y + 12);
    y += 54 + 26;
  }
  pen(800, 62, INK);
  lines(facts.name, 76);
  if (facts.kind) {
    y += 10;
    pen(500, 32, SOFT);
    lines(facts.kind.description, 44);
  }
  y += 40;

  if (facts.owns) {
    const { date, items } = facts.owns;
    const height = PANEL_PAD * 2 + 84 + items.length * 78 - 22;
    box(EDGE, y, INNER, height, 36, "#ffffff");
    const left = EDGE + PANEL_PAD;
    const right = WIDTH - EDGE - PANEL_PAD;
    let row = y + PANEL_PAD;
    pen(700, 34, INK);
    ctx.fillText("Its biggest investments", left, row);
    pen(500, 26, SOFT);
    ctx.textAlign = "right";
    ctx.fillText(`On ${date}`, right, row + 7);
    ctx.textAlign = "left";
    row += 84;
    const widest = Math.max(...items.map((item) => item.pct));
    for (const item of items) {
      pen(700, 30, INK);
      ctx.textAlign = "right";
      ctx.fillText(item.shown, right, row);
      ctx.textAlign = "left";
      pen(500, 30, INK);
      ctx.fillText(shorten(ctx, item.name, right - left - 120), left, row);
      box(left, row + 44, right - left, 12, 6, "#dae4f6");
      box(left, row + 44, Math.max(12, ((right - left) * item.pct) / widest), 12, 6, BLUE);
      row += 78;
    }
    y += height + 28;
  }

  if (facts.fee) {
    const { pct, rupees, date } = facts.fee;
    box(EDGE, y, INNER, 160, 36, "#ffffff");
    const left = EDGE + PANEL_PAD;
    pen(700, 34, INK);
    ctx.fillText("Yearly fee", left, y + 40);
    pen(500, 26, SOFT);
    ctx.fillText(`${rupees} a year for every ${formatRupees(EXAMPLE_AMOUNT)}. Direct plan, ${date}`, left, y + 98);
    pen(800, 52, INK);
    ctx.textAlign = "right";
    ctx.fillText(pct, WIDTH - EDGE - PANEL_PAD, y + 34);
    ctx.textAlign = "left";
    y += 160 + 28;
  }

  y += 16;
  pen(700, 30, INK);
  ctx.fillText("See more about this fund", EDGE, y);
  y += 44;
  pen(600, 30, BLUE);
  ctx.fillText(page, EDGE, y);
  y += 44 + 30;

  pen(700, 28, INK);
  ctx.fillText(COMPANY.name, EDGE, y);
  y += 40;
  pen(500, 28, INK);
  ctx.fillText(`${COMPANY.tagline} · ${COMPANY.arn}`, EDGE, y);
  y += 52;
  pen(500, 23, SOFT);
  lines(
    "Mutual fund investments are subject to market risks. Read all scheme related documents carefully. This is information, not investment advice.",
    33,
  );
  return y + 48;
}

/** Makes the picture in the visitor's own browser, so it costs the site
 * nothing until someone presses Share. */
export async function makeFundImage(facts: FundImageFacts): Promise<File> {
  const font = getComputedStyle(document.body).fontFamily;
  const [logo] = await Promise.all([
    loadPicture("/icon/icon.png"),
    ...[500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 30px ${font}`).catch(() => [])),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw pictures");
  const page = `${window.location.host}/research/${facts.id}`;

  // Drawn twice: once to learn the height, then on a canvas of that size.
  canvas.height = Math.ceil(draw(ctx, facts, logo, font, page));
  const wash = ctx.createLinearGradient(0, 0, WIDTH, canvas.height);
  wash.addColorStop(0, "#c9daff");
  wash.addColorStop(0.35, "#f3f7ff");
  wash.addColorStop(1, "#e8effd");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, WIDTH, canvas.height);
  draw(ctx, facts, logo, font, page);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("The picture could not be made");
  const name = facts.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
}
