"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { useToast } from "@/components/Toast";
import { Button, Textarea } from "@/components/ui";

interface ImportReport {
  total: number;
  updated: number;
  skipped: Array<{ row: number; reason: string }>;
  ignoredColumns: string[];
}

/** 批量粘贴创作中心导出的作品数据，按作品链接 / 标题回写排期。 */
export default function PerformanceImport({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setReport(null);
    onClose();
  };

  const submit = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/performance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "导入失败", "danger");
        return;
      }
      setReport(data);
      setText("");
      toast(`已导入 ${data.updated} 条`, data.updated > 0 ? "success" : "info");
      onImported();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="批量导入复盘数据"
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={close}>关闭</Button>
          <Button onClick={submit} disabled={busy || !text.trim()}>
            {busy ? "导入中…" : "导入"}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-xs text-fg-2">
        从创作中心导出作品数据后直接粘贴。需要包含
        <strong className="font-medium text-fg">作品链接</strong>或
        <strong className="font-medium text-fg">标题</strong>
        列用于匹配排期，其余列按名称识别（播放、点赞、评论、分享、收藏、成交单、GMV、佣金、完播率、3 秒播放率、平均播放时长）。
      </p>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder={"作品链接,播放量,点赞,评论,完播率\nhttps://v.douyin.com/xxx,120000,3400,210,24.6%"}
        className="font-mono text-xs"
      />
      {report && (
        <div className="mt-3 space-y-2 text-xs">
          <p className={report.updated ? "text-success" : "text-warning"}>
            共 {report.total} 行，成功 {report.updated} 行
            {report.skipped.length ? `，跳过 ${report.skipped.length} 行` : ""}
          </p>
          {report.skipped.map((s) => (
            <p key={s.row} className="text-danger">第 {s.row} 行：{s.reason}</p>
          ))}
          {report.ignoredColumns.length > 0 && (
            <p className="text-fg-2">未识别的列（已忽略）：{report.ignoredColumns.join("、")}</p>
          )}
        </div>
      )}
    </Modal>
  );
}
