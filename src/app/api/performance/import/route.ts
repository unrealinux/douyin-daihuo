import { NextResponse } from "next/server";
import { importPerformanceCsv } from "@/services/performanceService";

const MAX_CSV_LENGTH = 1_000_000;
const MAX_ROWS = 1000;

export async function POST(req: Request) {
  let body: { csv?: unknown };
  try {
    body = (await req.json()) as { csv?: unknown };
  } catch {
    return NextResponse.json({ error: "请求体不是有效 JSON" }, { status: 400 });
  }

  const csv = typeof body.csv === "string" ? body.csv : "";
  if (!csv.trim()) {
    return NextResponse.json({ error: "没有可导入的内容" }, { status: 400 });
  }
  if (csv.length > MAX_CSV_LENGTH) {
    return NextResponse.json({ error: "内容过长" }, { status: 400 });
  }
  if (csv.split(/\r?\n/).length > MAX_ROWS + 1) {
    return NextResponse.json({ error: `单次最多导入 ${MAX_ROWS} 行` }, { status: 400 });
  }

  try {
    return NextResponse.json(await importPerformanceCsv(csv));
  } catch (e) {
    return NextResponse.json(
      { error: `表格解析失败：${e instanceof Error ? e.message : String(e)}` },
      { status: 400 }
    );
  }
}
