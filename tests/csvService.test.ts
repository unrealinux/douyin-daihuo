import { describe, it, expect } from "vitest";
import { Trend } from "@prisma/client";
import { parseProductsCsv, parseTrend } from "@/services/csvService";

describe("csvService", () => {
  it("parses standard columns", () => {
    const csv = "名称,链接,价格,佣金率,销量,类目\n测试商品,http://x.com,99,30,1000,家居\n";
    const rows = parseProductsCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "测试商品",
      url: "http://x.com",
      price: 99,
      commissionRate: 30,
      dailySales: 1000,
      category: "家居",
    });
  });

  it("handles commissionRate with % sign", () => {
    const rows = parseProductsCsv("名称,佣金率\n商品A,25%\n");
    expect(rows[0].commissionRate).toBe(25);
  });

  it("supports english column names", () => {
    const csv = "name,price\ngoods,50\n";
    const rows = parseProductsCsv(csv);
    expect(rows[0].name).toBe("goods");
    expect(rows[0].price).toBe(50);
  });

  it("skips empty rows and rows without name", () => {
    const csv = "名称,价格\n\n,10\n有名字,5\n";
    const rows = parseProductsCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("有名字");
  });

  it("reads track and trend so the selection score is not handicapped", () => {
    const csv = "名称,价格,佣金率,赛道,趋势\n大清十二帝,128,35,图书,向上\n";
    const [row] = parseProductsCsv(csv);
    expect(row.track).toBe("图书");
    expect(row.trend).toBe(Trend.UP);
  });

  it("accepts english headers and enum values for track and trend", () => {
    const csv = "name,price,track,trend\nbook,99,history,down\n";
    const [row] = parseProductsCsv(csv);
    expect(row.track).toBe("history");
    expect(row.trend).toBe(Trend.DOWN);
  });

  it("leaves trend undefined when the value is not recognised", () => {
    const csv = "名称,趋势\n商品A,说不准\n";
    expect(parseProductsCsv(csv)[0].trend).toBeUndefined();
  });
});

describe("parseTrend", () => {
  it("maps chinese and english spellings", () => {
    expect(parseTrend("向上")).toBe(Trend.UP);
    expect(parseTrend("起量")).toBe(Trend.UP);
    expect(parseTrend("up")).toBe(Trend.UP);
    expect(parseTrend("UP")).toBe(Trend.UP);
    expect(parseTrend("平稳")).toBe(Trend.STEADY);
    expect(parseTrend("下降")).toBe(Trend.DOWN);
  });

  it("returns undefined for blank or unknown input", () => {
    expect(parseTrend(undefined)).toBeUndefined();
    expect(parseTrend("")).toBeUndefined();
    expect(parseTrend("不知道")).toBeUndefined();
  });
});
