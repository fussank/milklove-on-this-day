"use client";

import { useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase";
import styles from "./admin.module.css";

type ImportRow = {
  external_id: string;
  date: string | null;
  artist: string | null;
  event_type: string | null;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  location: string | null;
  source: string | null;
  _row: number;
  _error: string;
};

const headerMap: Record<string, string> = {
  "ID": "external_id",
  "时间": "date",
  "艺人": "artist",
  "事件类型": "event_type",
  "事件标题（中文）": "title_zh",
  "描述（中文）": "description_zh",
  "地点": "location",
  "视频链接": "source",
  "事件标题（建议英文）": "title_en",
  "描述（英文）": "description_en",
  "备注": "remarks",
};

function loadXlsx(): Promise<any> {
  if ((window as any).XLSX) return Promise.resolve((window as any).XLSX);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-xlsx-library="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve((window as any).XLSX), { once: true });
      existing.addEventListener("error", () => reject(new Error("Excel 解析组件加载失败，请刷新页面后重试。")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
    script.async = true;
    script.dataset.xlsxLibrary = "true";
    script.onload = () => resolve((window as any).XLSX);
    script.onerror = () => reject(new Error("Excel 解析组件加载失败，请检查网络后重试。"));
    document.head.appendChild(script);
  });
}

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function parseDate(value: unknown, XLSX: any): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) throw new Error("日期无法识别");
    return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const text = clean(value);
  const match = text.match(/^(\d{4})[./年-](\d{1,2})[./月-](\d{1,2})日?$/);
  if (!match) throw new Error("日期格式应为 YYYY-MM-DD，或留空");
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error("日期不是有效日历日期");
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default function ExcelImport({ onImported }: { onImported: () => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const validCount = useMemo(() => rows.filter((row) => !row._error).length, [rows]);
  const errorCount = rows.length - validCount;

  async function readFile(selected: File | null) {
    setFile(selected);
    setRows([]);
    setMessage("");
    if (!selected) return;
    setBusy(true);
    try {
      const XLSX = await loadXlsx();
      const workbook = XLSX.read(await selected.arrayBuffer(), { type: "array", cellDates: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("Excel 文件中没有可读取的工作表。");
      const data: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
      if (data.length < 2) throw new Error("没有找到数据行。请确认第一行是表头。");

      const headers = (data[0] as unknown[]).map((value) => clean(value));
      const mapped = headers.map((header) => headerMap[header] ?? "");
      if (!mapped.includes("external_id")) {
        throw new Error("没有找到 ID 列。请保留模板第一行的原始列名。");
      }

      const parsed: ImportRow[] = [];
      data.slice(1).forEach((line, index) => {
        const values: Record<string, unknown> = {};
        mapped.forEach((key, column) => {
          if (key) values[key] = (line as unknown[])[column];
        });
        const externalId = clean(values.external_id);
        const hasContent = Object.entries(values).some(([key, value]) => key !== "remarks" && clean(value) !== "");
        if (!hasContent) return;

        const errors: string[] = [];
        let date: string | null = null;
        try {
          date = parseDate(values.date, XLSX);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : "日期格式错误");
        }

        parsed.push({
          external_id: externalId,
          date,
          artist: clean(values.artist) || null,
          event_type: clean(values.event_type) || null,
          title: {
            zh: clean(values.title_zh),
            en: clean(values.title_en),
          },
          description: {
            zh: clean(values.description_zh),
            en: clean(values.description_en),
          },
          location: clean(values.location) || null,
          source: clean(values.source) || null,
          _row: index + 2,
          _error: errors.join("；"),
        });
      });

      if (!parsed.length) throw new Error("没有发现可导入的数据行。");
      const seen = new Set<string>();
      parsed.forEach((row) => {
        if (row.external_id && seen.has(row.external_id)) {
          row._error += `${row._error ? "；" : ""}Excel 内 ID 重复`;
        }
        if (row.external_id) seen.add(row.external_id);
      });
      setRows(parsed);
      setMessage(`已读取 ${parsed.length} 条记录。请检查预览后确认导入。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "读取 Excel 失败");
    } finally {
      setBusy(false);
    }
  }

  async function importRows() {
    if (!rows.length || errorCount) return;
    if (!window.confirm(
      `确认导入 ${rows.length} 条记录吗？\n相同 ID 会更新原记录，不同 ID 会新增记录。\n更新时会按 Excel 内容覆盖字段，空白单元格会清空对应字段；原图片和发布状态保留。Excel 未出现的记录不会删除。`
    )) return;

    setBusy(true);
    setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      let created = 0;
      let updated = 0;

      for (const row of rows) {
        const { _row, _error, external_id, ...fields } = row;
        const payload = {
          ...fields,
          external_id: external_id || null,
        };

        if (external_id) {
          const lookup = await supabase
            .from("events")
            .select("id")
            .eq("external_id", external_id)
            .maybeSingle();
          if (lookup.error) throw new Error(`第 ${_row} 行查询 ID ${external_id} 失败：${lookup.error.message}`);

          if (lookup.data) {
            const result = await supabase
              .from("events")
              .update(payload)
              .eq("id", lookup.data.id);
            if (result.error) throw new Error(`第 ${_row} 行更新失败：${result.error.message}`);
            updated++;
          } else {
            const result = await supabase
              .from("events")
              .insert({ ...payload, status: "published" });
            if (result.error) throw new Error(`第 ${_row} 行新增失败：${result.error.message}`);
            created++;
          }
        } else {
          const result = await supabase
            .from("events")
            .insert({ ...payload, status: "published" });
          if (result.error) throw new Error(`第 ${_row} 行新增失败：${result.error.message}`);
          created++;
        }
      }

      await onImported();
      setRows([]);
      setFile(null);
      setMessage(`导入完成：新增 ${created} 条，更新 ${updated} 条。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "导入失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeading}>
        <h2>Excel 批量导入</h2>
      </div>
      <p className={styles.muted}>
        上传你的原始 Excel 表格即可，不需要改列名。ID 相同会更新原记录，ID 不同会新增。空白字段会清空对应内容；图片和发布状态保留。没有日期的记录会保存在后台，但不会出现在按日期浏览的首页。Excel 中没有出现的记录不会删除；“备注”列暂不导入。
      </p>
      <label className={styles.uploadLabel}>
        选择 Excel 文件（.xlsx / .xls）
        <input
          type="file"
          accept=".xlsx,.xls"
          onChange={(event) => readFile(event.target.files?.[0] ?? null)}
          disabled={busy}
        />
      </label>
      {file && <p className={styles.muted}>当前文件：{file.name}</p>}
      {rows.length > 0 && (
        <>
          <div className={styles.importSummary}>
            共 {rows.length} 条 · 可导入 {validCount} 条 · 有错误 {errorCount} 条
          </div>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr><th>Excel 行</th><th>ID</th><th>日期</th><th>艺人</th><th>事件类型</th><th>标题</th><th>检查结果</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row._row}>
                    <td>{row._row}</td>
                    <td>{row.external_id || "新增"}</td>
                    <td>{row.date || "—"}</td>
                    <td>{row.artist || "—"}</td>
                    <td>{row.event_type || "—"}</td>
                    <td>{row.title.zh || row.title.en || "—"}</td>
                    <td className={row._error ? styles.importError : styles.importOk}>{row._error || "通过"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.formActions}>
            <button type="button" onClick={importRows} disabled={busy || errorCount > 0}>
              {busy ? "处理中…" : `确认导入 ${rows.length} 条`}
            </button>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => { setRows([]); setFile(null); setMessage(""); }}
              disabled={busy}
            >
              取消
            </button>
          </div>
        </>
      )}
      {message && <p className={styles.message}>{message}</p>}
    </section>
  );
}
