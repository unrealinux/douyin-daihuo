import { parse } from "csv-parse/sync";
import { Trend } from "@prisma/client";

export interface CsvProductRow {
  name: string;
  url?: string;
  category?: string;
  track?: string;
  trend?: Trend;
  price?: number;
  commissionRate?: number;
  dailySales?: number;
}

const toNum = (v: string | undefined): number | undefined => {
  if (!v || String(v).trim() === "") return undefined;
  const n = Number(String(v).replace("%", "").trim());
  return Number.isFinite(n) ? n : undefined;
};

const toInt = (v: string | undefined): number | undefined => {
  const n = toNum(v);
  return n === undefined ? undefined : Math.round(n);
};

const TREND_ALIASES: Record<string, Trend> = {
  up: Trend.UP, "向上": Trend.UP, "上升": Trend.UP, "涨": Trend.UP, "起量": Trend.UP,
  steady: Trend.STEADY, "平稳": Trend.STEADY, "持平": Trend.STEADY, "稳定": Trend.STEADY,
  down: Trend.DOWN, "向下": Trend.DOWN, "下降": Trend.DOWN, "跌": Trend.DOWN,
};

/** 趋势列认中英文；认不出来返回 undefined，不猜。 */
export function parseTrend(v: string | undefined): Trend | undefined {
  if (!v) return undefined;
  return TREND_ALIASES[String(v).trim().toLowerCase()] ?? TREND_ALIASES[String(v).trim()];
}

export function parseProductsCsv(text: string): CsvProductRow[] {
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  }) as Record<string, string>[];

  return records
    .map((r) => {
      const name = (r["名称"] ?? r["name"] ?? "").trim();
      const track = (r["赛道"] ?? r["track"] ?? "").trim();
      return {
        name,
        url: (r["链接"] ?? r["url"] ?? "") || undefined,
        category: (r["类目"] ?? r["category"] ?? "") || undefined,
        track: track || undefined,
        trend: parseTrend(r["趋势"] ?? r["trend"]),
        price: toNum(r["价格"] ?? r["price"]),
        commissionRate: toNum(r["佣金率"] ?? r["commissionRate"]),
        dailySales: toInt(r["销量"] ?? r["dailySales"]),
      };
    })
    .filter((r) => r.name);
}
