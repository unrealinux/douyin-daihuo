import { prisma } from "@/lib/db";
import { PERFORMANCE_KEYS, normalizePerformanceInput, type PerformanceInput } from "@/lib/performanceUtils";
import { parsePerformanceCsv, matchPerformanceRows } from "@/lib/performanceImport";

const KEYS = PERFORMANCE_KEYS;

/** 为指定排期新增或更新效果数据（1:1）。只更新显式传入的指标，未传字段保持不变。 */
export async function upsertPerformance(scheduleId: number, input: PerformanceInput) {
  const values = normalizePerformanceInput(input);
  const patch = Object.fromEntries(
    KEYS.filter((k) => input[k] !== undefined && input[k] !== null).map((k) => [k, values[k]])
  );
  return prisma.performance.upsert({
    where: { scheduleId },
    create: { scheduleId, ...values },
    update: patch,
  });
}

export interface ImportReport {
  /** 解析出的数据行数 */
  total: number;
  updated: number;
  /** 未能应用的每一行及原因，不静默丢弃 */
  skipped: Array<{ row: number; reason: string }>;
  /** 表里存在但无法识别的列名 */
  ignoredColumns: string[];
}

/** 批量导入复盘数据：按作品链接 / 发布标题匹配排期，逐行回写。 */
export async function importPerformanceCsv(text: string): Promise<ImportReport> {
  const rows = parsePerformanceCsv(text);
  const schedules = await prisma.schedule.findMany({
    select: { id: true, publishUrl: true, publishTitle: true },
  });
  const matches = matchPerformanceRows(rows, schedules);

  const skipped: ImportReport["skipped"] = [];
  const ignored = new Set<string>();
  for (const r of rows) for (const c of r.ignoredColumns) ignored.add(c);

  let updated = 0;
  for (const m of matches) {
    if (m.scheduleId === null) {
      skipped.push({ row: m.row, reason: m.reason ?? "未匹配到排期" });
      continue;
    }
    await upsertPerformance(m.scheduleId, m.values);
    updated++;
  }

  return { total: rows.length, updated, skipped, ignoredColumns: [...ignored] };
}

/** 列出全部效果记录，含排期/素材/商品信息。 */
export async function listPerformance() {
  return prisma.performance.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      schedule: {
        include: {
          asset: { include: { product: { select: { id: true, name: true } } } },
        },
      },
    },
  });
}

export interface PerformanceSummary {
  count: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
  orderCount: number;
  gmv: number;
  commission: number;
  /** 平均值，仅统计已录入的记录；无数据为 null。 */
  avgCompletionRate: number | null;
  avgThreeSecRate: number | null;
  avgWatchSec: number | null;
}

/** 全量聚合效果指标，供仪表盘展示。 */
export async function getPerformanceSummary(): Promise<PerformanceSummary> {
  const agg = await prisma.performance.aggregate({
    _count: { _all: true },
    _sum: {
      views: true,
      likes: true,
      comments: true,
      shares: true,
      favorites: true,
      orderCount: true,
      gmv: true,
      commission: true,
    },
    _avg: {
      completionRate: true,
      threeSecRate: true,
      avgWatchSec: true,
    },
  });
  return {
    count: agg._count._all,
    views: agg._sum.views ?? 0,
    likes: agg._sum.likes ?? 0,
    comments: agg._sum.comments ?? 0,
    shares: agg._sum.shares ?? 0,
    favorites: agg._sum.favorites ?? 0,
    orderCount: agg._sum.orderCount ?? 0,
    gmv: agg._sum.gmv ?? 0,
    commission: agg._sum.commission ?? 0,
    avgCompletionRate: agg._avg.completionRate ?? null,
    avgThreeSecRate: agg._avg.threeSecRate ?? null,
    avgWatchSec: agg._avg.avgWatchSec ?? null,
  };
}
