import { parse } from "csv-parse/sync";
import type { PerformanceInput } from "./performanceUtils";

/**
 * 复盘数据批量导入：解析从创作者后台导出的表，按「作品链接 / 发布标题」匹配排期。
 * 纯函数，不做 IO；匹配与解析都单独可测。
 */

/** 表头别名 → 指标字段。中文表头优先，英文兜底。 */
const FIELD_ALIASES: Record<keyof PerformanceInput, string[]> = {
  views: ["播放", "播放量", "播放数", "views"],
  likes: ["点赞", "点赞数", "likes"],
  comments: ["评论", "评论数", "comments"],
  shares: ["分享", "转发", "分享数", "shares"],
  favorites: ["收藏", "收藏数", "favorites"],
  orderCount: ["订单", "订单数", "成交单", "成交单数", "成交单量", "成交", "销量", "orderCount"],
  gmv: ["gmv", "GMV", "成交金额", "销售额"],
  commission: ["佣金", "预估佣金", "佣金收入", "commission"],
  completionRate: ["完播率", "completionRate"],
  threeSecRate: ["3秒播放率", "3 秒播放率", "三秒播放率", "3s播放率", "threeSecRate"],
  avgWatchSec: ["平均播放时长", "平均观看时长", "avgWatchSec"],
};

const TITLE_ALIASES = ["标题", "作品标题", "视频标题", "title"];
const URL_ALIASES = ["链接", "作品链接", "视频链接", "url"];

const METRIC_FIELDS = Object.keys(FIELD_ALIASES) as Array<keyof PerformanceInput>;

export interface PerformanceCsvRow {
  /** 数据行号，从 2 开始（1 是表头） */
  row: number;
  publishUrl: string | null;
  publishTitle: string | null;
  values: PerformanceInput;
  /** 该行没识别出来的列名，用于提示用户 */
  ignoredColumns: string[];
}

/** 去掉千分位、百分号、货币符号后取数；无法解析返回 undefined。 */
export function toMetricNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const cleaned = String(raw).replace(/[,\s%¥￥$]/g, "");
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function pick(record: Record<string, string>, aliases: string[]): string | undefined {
  for (const key of Object.keys(record)) {
    const normalized = key.trim();
    if (aliases.some((a) => a.toLowerCase() === normalized.toLowerCase())) {
      const value = String(record[key] ?? "").trim();
      if (value) return value;
    }
  }
  return undefined;
}

/** 表头是否含制表符（从 Excel 直接粘贴时常见）。 */
function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  return firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
}

export function parsePerformanceCsv(text: string): PerformanceCsvRow[] {
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
    delimiter: detectDelimiter(text),
    // 导出的表格常有列数不齐的行，单行畸形不该让整批导入失败
    relax_column_count: true,
  }) as Record<string, string>[];

  const known = new Set(
    [...TITLE_ALIASES, ...URL_ALIASES, ...METRIC_FIELDS.flatMap((f) => FIELD_ALIASES[f])].map((a) =>
      a.toLowerCase()
    )
  );

  return records.map((record, i) => {
    const values: PerformanceInput = {};
    for (const field of METRIC_FIELDS) {
      const n = toMetricNumber(pick(record, FIELD_ALIASES[field]));
      if (n !== undefined) values[field] = n;
    }
    return {
      row: i + 2,
      publishUrl: pick(record, URL_ALIASES) ?? null,
      publishTitle: pick(record, TITLE_ALIASES) ?? null,
      values,
      ignoredColumns: Object.keys(record).filter(
        (k) => k.trim() && !known.has(k.trim().toLowerCase())
      ),
    };
  });
}

export interface ScheduleKey {
  id: number;
  publishUrl: string | null;
  publishTitle: string | null;
}

export interface MatchResult {
  row: number;
  scheduleId: number | null;
  /** 匹配不上或被跳过的原因 */
  reason?: string;
  values: PerformanceInput;
}

const normalizeUrl = (url: string) => url.trim().replace(/\/+$/, "");

/** 优先按作品链接匹配，其次按发布标题；匹配不到或有歧义都返回原因，绝不静默丢弃。 */
export function matchPerformanceRows(
  rows: PerformanceCsvRow[],
  schedules: ScheduleKey[]
): MatchResult[] {
  const byUrl = new Map<string, number[]>();
  const byTitle = new Map<string, number[]>();
  for (const s of schedules) {
    if (s.publishUrl) {
      const key = normalizeUrl(s.publishUrl);
      byUrl.set(key, [...(byUrl.get(key) ?? []), s.id]);
    }
    if (s.publishTitle) {
      const key = s.publishTitle.trim();
      byTitle.set(key, [...(byTitle.get(key) ?? []), s.id]);
    }
  }

  return rows.map((r) => {
    if (!Object.keys(r.values).length) {
      return { row: r.row, scheduleId: null, reason: "没有可导入的指标列", values: r.values };
    }
    const hit = r.publishUrl
      ? byUrl.get(normalizeUrl(r.publishUrl))
      : r.publishTitle
        ? byTitle.get(r.publishTitle.trim())
        : undefined;
    if (!hit || !hit.length) {
      return {
        row: r.row,
        scheduleId: null,
        reason: r.publishUrl || r.publishTitle ? "找不到对应排期" : "缺少作品链接和标题",
        values: r.values,
      };
    }
    if (hit.length > 1) {
      return {
        row: r.row,
        scheduleId: null,
        reason: `匹配到 ${hit.length} 条排期，无法确定`,
        values: r.values,
      };
    }
    return { row: r.row, scheduleId: hit[0], values: r.values };
  });
}
