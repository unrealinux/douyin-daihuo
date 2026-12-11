import { describe, it, expect } from "vitest";
import {
  parsePerformanceCsv,
  matchPerformanceRows,
  toMetricNumber,
  type ScheduleKey,
} from "@/lib/performanceImport";

describe("toMetricNumber", () => {
  it("strips separators, percent and currency signs", () => {
    expect(toMetricNumber("1,234")).toBe(1234);
    expect(toMetricNumber("24.6%")).toBe(24.6);
    expect(toMetricNumber(" ¥ 88.5 ")).toBe(88.5);
  });

  it("returns undefined for blanks and negatives", () => {
    expect(toMetricNumber("")).toBeUndefined();
    expect(toMetricNumber(undefined)).toBeUndefined();
    expect(toMetricNumber("-5")).toBeUndefined();
    expect(toMetricNumber("—")).toBeUndefined();
  });
});

describe("parsePerformanceCsv", () => {
  it("maps chinese headers and a works link", () => {
    const csv = [
      "作品链接,播放量,点赞,评论,完播率,预估佣金",
      "https://v.douyin.com/abc,120000,3400,210,24.6%,3174.4",
    ].join("\n");
    const [row] = parsePerformanceCsv(csv);
    expect(row.row).toBe(2);
    expect(row.publishUrl).toBe("https://v.douyin.com/abc");
    expect(row.values).toEqual({
      views: 120000,
      likes: 3400,
      comments: 210,
      completionRate: 24.6,
      commission: 3174.4,
    });
    expect(row.ignoredColumns).toEqual([]);
  });

  it("accepts tab separated text pasted from a spreadsheet", () => {
    const tsv = "标题\t播放\t点赞\n第一条\t1000\t50";
    const [row] = parsePerformanceCsv(tsv);
    expect(row.publishTitle).toBe("第一条");
    expect(row.values).toEqual({ views: 1000, likes: 50 });
  });

  it("reports columns it does not understand instead of dropping them silently", () => {
    const csv = ["标题,播放,主页访问,涨粉", "x,100,20,5"].join("\n");
    const [row] = parsePerformanceCsv(csv);
    expect(row.ignoredColumns).toEqual(["主页访问", "涨粉"]);
  });

  it("accepts every header name the import dialog mentions", () => {
    const csv = [
      "标题,播放,点赞,评论,分享,收藏,成交单,GMV,佣金,完播率,3 秒播放率,平均播放时长",
      "x,10,1,1,1,1,58,7424,2598.4,26.5%,41.2%,22.8",
    ].join("\n");
    const [row] = parsePerformanceCsv(csv);
    expect(row.ignoredColumns).toEqual([]);
    expect(row.values.orderCount).toBe(58);
    expect(row.values.threeSecRate).toBe(41.2);
  });

  it("keeps rows with no recognizable metric so the caller can report them", () => {
    const csv = ["标题,主页访问", "x,20"].join("\n");
    const [row] = parsePerformanceCsv(csv);
    expect(row.values).toEqual({});
    expect(row.publishTitle).toBe("x");
  });
});

describe("matchPerformanceRows", () => {
  const schedules: ScheduleKey[] = [
    { id: 1, publishUrl: "https://v.douyin.com/abc", publishTitle: "第一条" },
    { id: 2, publishUrl: null, publishTitle: "第二条" },
    { id: 3, publishUrl: "https://v.douyin.com/dup", publishTitle: "重复" },
    { id: 4, publishUrl: "https://v.douyin.com/dup", publishTitle: "重复2" },
  ];

  it("matches by url first and tolerates a trailing slash", () => {
    const rows = parsePerformanceCsv(["作品链接,播放", "https://v.douyin.com/abc/,10"].join("\n"));
    const [m] = matchPerformanceRows(rows, schedules);
    expect(m.scheduleId).toBe(1);
  });

  it("falls back to the publish title", () => {
    const rows = parsePerformanceCsv(["标题,播放", "第二条,10"].join("\n"));
    const [m] = matchPerformanceRows(rows, schedules);
    expect(m.scheduleId).toBe(2);
  });

  it("refuses an ambiguous url match", () => {
    const rows = parsePerformanceCsv(["作品链接,播放", "https://v.douyin.com/dup,10"].join("\n"));
    const [m] = matchPerformanceRows(rows, schedules);
    expect(m.scheduleId).toBeNull();
    expect(m.reason).toContain("2 条排期");
  });

  it("explains every row it cannot apply", () => {
    const rows = parsePerformanceCsv(
      ["作品链接,标题,播放", "https://nope,不存在的标题,10", ",,10", "https://v.douyin.com/abc,"].join("\n")
    );
    const [unknown, noKey, noMetrics] = matchPerformanceRows(rows, schedules);
    expect(unknown.reason).toBe("找不到对应排期");
    expect(noKey.reason).toBe("缺少作品链接和标题");
    expect(noMetrics.reason).toBe("没有可导入的指标列");
  });
});
