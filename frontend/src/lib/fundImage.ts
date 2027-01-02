import { COMPANY } from "@/lib/company";
import { feeParts } from "@/lib/fees";
import { formatDate } from "@/lib/format";
import { plainCategory } from "@/lib/plainCategory";
import type { FundDetail } from "@/types/fund";

/** The fund's part of the shared picture. Facts only, no past returns. */
export interface FundImageFacts {
  id: number;
  name: string;
  about: string | null;
  boxes: { label: string; value: string; note: string }[];
}

export function fundImageFacts(fund: FundDetail, benchmark: string | null): FundImageFacts {
  const boxes = [];
  if (fund.fees) {
    const { total, base } = fund.fees.direct;
    const parts = feeParts(total, base);
    boxes.push({
      label: `Yearly cost, ${formatDate(fund.fees.as_of_date)}`,
      value: `${total.toFixed(2)}%`,
      note: `Fee ${parts.own.toFixed(2)}% + trading ${parts.trading.toFixed(2)}%`,
    });
  }
  if (benchmark) {
    boxes.push({ label: "Benchmark", value: benchmark, note: /\bTRI\b/.test(benchmark) ? "Dividends counted" : "" });
  }
  return { id: fund.id, name: fund.scheme_name, about: plainCategory(fund.category)?.description ?? null, boxes };
}

const WIDTH = 1080;
/** Square, unless a long name needs more room. */
const MIN_HEIGHT = 1080;
const EDGE = 64;
const GAP = 20;
const INNER = WIDTH - 2 * EDGE;

const INK = "#10204b";
const SOFT = "#47557c";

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

/** Draws everything from the top and returns how tall it came out. The
 * company's lines sit at the bottom of `height`. */
function draw(
  ctx: CanvasRenderingContext2D,
  facts: FundImageFacts,
  words: { title: string; detail: string },
  logo: HTMLImageElement,
  font: string,
  height: number,
): number {
  let y = 60;
  const pen = (weight: number, size: number, color: string) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
  };
  const box = (x: number, top: number, width: number, tall: number, radius: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, top, width, tall, radius);
    ctx.fill();
  };
  const write = (lines: string[], x: number, top: number, lineHeight: number) => {
    lines.forEach((line, i) => ctx.fillText(line, x, top + i * lineHeight));
    return top + lines.length * lineHeight;
  };
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  ctx.drawImage(logo, EDGE, y, 64, 64);
  pen(700, 38, INK);
  ctx.fillText("ThinkFin", EDGE + 82, y + 12);
  pen(500, 26, SOFT);
  ctx.textAlign = "right";
  ctx.fillText(window.location.host, WIDTH - EDGE, y + 19);
  ctx.textAlign = "left";
  y += 64 + 48;

  pen(800, 64, INK);
  y = write(wrap(ctx, facts.name, INNER), EDGE, y, 76);
  if (facts.about) {
    pen(500, 31, SOFT);
    y = write(wrap(ctx, facts.about, INNER), EDGE, y + 10, 43);
  }
  y += 34;

  const inside = INNER - 84;
  pen(800, 45, INK);
  const title = wrap(ctx, words.title, inside);
  pen(500, 29, INK);
  const detail = wrap(ctx, words.detail, inside);
  const panel = 40 + title.length * 54 + 12 + detail.length * 38 + 36;
  const blue = ctx.createLinearGradient(EDGE, y, EDGE + INNER, y);
  blue.addColorStop(0, "#1141c4");
  blue.addColorStop(1, "#1a56f0");
  box(EDGE, y, INNER, panel, 36, blue);
  pen(800, 45, "#ffffff");
  const under = write(title, EDGE + 42, y + 40, 54);
  pen(500, 29, "#dce7ff");
  write(detail, EDGE + 42, under + 12, 38);
  y += panel + GAP;

  // The fee needs less room than a benchmark's name.
  const widths = facts.boxes.length === 2 ? [396, INNER - GAP - 396] : [INNER];
  const values = facts.boxes.map(({ value }, i) => {
    pen(800, 40, INK);
    return wrap(ctx, value, widths[i] - 68);
  });
  const tall = 26 + 36 + Math.max(0, ...values.map((lines) => lines.length)) * 50 + 36 + 22;
  facts.boxes.forEach(({ label, note }, i) => {
    const x = EDGE + (i === 0 ? 0 : widths[0] + GAP);
    box(x, y, widths[i], tall, 30, "#ffffff");
    pen(500, 27, SOFT);
    ctx.fillText(label, x + 34, y + 26);
    pen(800, 40, INK);
    const end = write(values[i], x + 34, y + 66, 50);
    pen(500, 24, SOFT);
    ctx.fillText(note, x + 34, end + 2);
  });
  if (facts.boxes.length > 0) y += tall;

  pen(500, 22, SOFT);
  const risk = wrap(
    ctx,
    "Mutual fund investments are subject to market risks. Read all scheme related documents carefully. This is information, not investment advice.",
    INNER,
  );
  const foot = 38 * 2 + 10 + risk.length * 31 + 48;
  const total = Math.max(height, y + 44 + foot);
  y = total - foot;
  pen(700, 25, INK);
  ctx.fillText(`${COMPANY.name} · ${COMPANY.arn}`, EDGE, y);
  pen(500, 25, INK);
  ctx.fillText(COMPANY.tagline, EDGE, y + 38);
  pen(500, 22, SOFT);
  write(risk, EDGE, y + 86, 31);
  return total;
}

/** Makes the picture in the visitor's own browser, so it costs the site
 * nothing until someone presses Share. */
export async function makeFundImage(facts: FundImageFacts, words: { title: string; detail: string }): Promise<File> {
  const font = getComputedStyle(document.body).fontFamily;
  const [logo] = await Promise.all([
    loadPicture("/icon/icon.png"),
    ...[500, 700, 800].map((weight) => document.fonts.load(`${weight} 30px ${font}`).catch(() => [])),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw pictures");

  // Drawn twice: once to learn the height, then on a canvas of that size.
  canvas.height = Math.ceil(draw(ctx, facts, words, logo, font, MIN_HEIGHT));
  const wash = ctx.createLinearGradient(0, 0, WIDTH, canvas.height);
  wash.addColorStop(0, "#c9daff");
  wash.addColorStop(0.35, "#f3f7ff");
  wash.addColorStop(1, "#e8effd");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, WIDTH, canvas.height);
  draw(ctx, facts, words, logo, font, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("The picture could not be made");
  const name = facts.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
}
