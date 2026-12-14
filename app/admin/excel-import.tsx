"use client";

import { useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase";
import styles from "./admin.module.css";

type ImportRow = {
  id?: number;
  date: string;
  artist: string;
  event_type: string;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  image: string | null;
  location: string | null;
  source: string | null;
  status: "draft" | "published";
  _row: number;
  _error: string;
};

const columns = ["ID（留空=新增）", "活动日期（YYYY-MM-DD）", "艺人（MilkLove/Milk/Love）", "活动类型", "中文标题", "英文标题", "中文描述", "英文描述", "图片链接（可空）", "活动地点（可空）", "来源链接（可空）", "状态（草稿/已发布）"];
const keyMap: Record<string, keyof ImportRow | string> = {
  "ID（留空=新增）": "id", "ID": "id", "活动日期（YYYY-MM-DD）": "date", "活动日期": "date", "date": "date",
  "艺人（MilkLove/Milk/Love）": "artist", "艺人": "artist", "artist": "artist", "活动类型": "event_type", "event_type": "event_type",
  "中文标题": "title_zh", "title_zh": "title_zh", "英文标题": "title_en", "title_en": "title_en",
  "中文描述": "description_zh", "description_zh": "description_zh", "英文描述": "description_en", "description_en": "description_en",
  "图片链接（可空）": "image", "图片链接": "image", "image": "image", "活动地点（可空）": "location", "活动地点": "location", "location": "location",
  "来源链接（可空）": "source", "来源链接": "source", "source": "source", "状态（草稿/已发布）": "status", "状态": "status", "status": "status"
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

function normalizeDate(value: unknown, XLSX: any): string {
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return "";
    return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const text = String(value ?? "").trim();
  if (/^\d{4}[/.]\d{1,2}[/.]\d{1,2}$/.test(text)) return text.replace(/[/.]/g, "-").replace(/-(\d)(?=-|$)/g, "-0$1");
  return text;
}

export default function ExcelImport({ onImported }: { onImported: () => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const validCount = useMemo(() => rows.filter((r) => !r._error).length, [rows]);
  const errorCount = rows.length - validCount;

  async function downloadTemplate() {
    setBusy(true); setMessage("");
    try {
      const XLSX = await loadXlsx();
      const sample = [columns, ["", "2025-12-03", "MilkLove", "Official Event", "中文标题示例", "English title example", "中文描述（可选）", "English description (optional)", "https://example.com/image.jpg", "Bangkok", "https://example.com/source", "已发布"]];
      const sheet = XLSX.utils.aoa_to_sheet(sample);
      sheet["!cols"] = columns.map(() => ({ wch: 22 }));
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Events");
      XLSX.writeFile(book, "MilkLove-On-This-Day-导入模板.xlsx");
    } catch (e) { setMessage(e instanceof Error ? e.message : "模板生成失败"); }
    finally { setBusy(false); }
  }

  async function readFile(selected: File | null) {
    setFile(selected); setRows([]); setMessage("");
    if (!selected) return;
    setBusy(true);
    try {
      const XLSX = await loadXlsx();
      const workbook = XLSX.read(await selected.arrayBuffer(), { type: "array", cellDates: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("Excel 文件中没有可读取的工作表。");
      const data: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
      if (data.length < 2) throw new Error("没有找到数据行，请检查第一行是否为模板表头。");
      const headers = (data[0] as unknown[]).map((v) => String(v ?? "").trim());
      const mapped = headers.map((h) => keyMap[h]);
      if (!mapped.includes("date") || !mapped.includes("artist") || !mapped.includes("title_zh") || !mapped.includes("title_en")) {
        throw new Error("表头不符合模板。请使用后台下载的标准 Excel 模板，不要修改第一行列名。");
      }
      const parsed: ImportRow[] = data.slice(1).map((line, index) => {
        const values: Record<string, unknown> = {};
        mapped.forEach((key, i) => { if (key) values[String(key)] = (line as unknown[])[i]; });
        const idText = String(values.id ?? "").trim();
        const id = idText ? Number(idText) : undefined;
        const date = normalizeDate(values.date, XLSX);
        const artist = String(values.artist ?? "").trim();
        const statusText = String(values.status ?? "已发布").trim().toLowerCase();
        const status: "draft" | "published" = ["草稿", "draft"].includes(statusText) ? "draft" : "published";
        const errors: string[] = [];
        if (idText && (!Number.isSafeInteger(id) || Number(id) <= 0)) errors.push("ID 必须是正整数");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00`))) errors.push("日期格式应为 YYYY-MM-DD");
        if (!artist) errors.push("缺少艺人");
        if (!String(values.event_type ?? "").trim()) errors.push("缺少活动类型");
        if (!String(values.title_zh ?? "").trim()) errors.push("缺少中文标题");
        if (!String(values.title_en ?? "").trim()) errors.push("缺少英文标题");
        if (values.status !== undefined && !["草稿", "已发布", "draft", "published", ""].includes(statusText)) errors.push("状态只能填写草稿或已发布");
        return {
          ...(id ? { id } : {}), date, artist, event_type: String(values.event_type ?? "").trim(),
          title: { zh: String(values.title_zh ?? "").trim(), en: String(values.title_en ?? "").trim() },
          description: { zh: String(values.description_zh ?? "").trim(), en: String(values.description_en ?? "").trim() },
          image: String(values.image ?? "").trim() || null, location: String(values.location ?? "").trim() || null,
          source: String(values.source ?? "").trim() || null, status, _row: index + 2, _error: errors.join("；")
        };
      }).filter((r) => r.date || r.artist || r.title.zh || r.title.en || r.id);
      const seen = new Set<number>();
      parsed.forEach((r) => { if (r.id && seen.has(r.id)) r._error += `${r._error ? "；" : ""}Excel 内 ID 重复`; if (r.id) seen.add(r.id); });
      if (!parsed.length) throw new Error("没有发现有效数据行。");
      setRows(parsed);
      setMessage(`已读取 ${parsed.length} 条记录，请检查预览。`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "读取 Excel 失败"); }
    finally { setBusy(false); }
  }

  async function importRows() {
    if (!rows.length || errorCount || !window.confirm(`确认导入 ${rows.length} 条记录吗？有 ID 的行将更新对应记录，空 ID 的行将新增；Excel 未包含的记录不会删除。`)) return;
    setBusy(true); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      let created = 0, updated = 0;
      for (const row of rows) {
        const { _row, _error, ...record } = row;
        const payload = { ...record };
        const result = row.id
          ? await supabase.from("events").update(payload).eq("id", row.id).select("id")
          : await supabase.from("events").insert(payload).select("id");
        if (result.error) throw new Error(`第 ${_row} 行导入失败：${result.error.message}`);
        if (row.id && (!result.data || result.data.length === 0)) throw new Error(`第 ${_row} 行的 ID ${row.id} 未找到或无权更新，已停止后续导入。`);
        if (row.id) updated++; else created++;
      }
      await onImported(); setRows([]); setFile(null);
      setMessage(`导入完成：新增 ${created} 条，更新 ${updated} 条。`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "导入失败"); }
    finally { setBusy(false); }
  }

  return <section className={styles.panel}>
    <div className={styles.panelHeading}><h2>Excel 批量导入</h2><button type="button" className={styles.secondary} onClick={downloadTemplate} disabled={busy}>下载 Excel 模板</button></div>
    <p className={styles.muted}>先下载模板，在 Excel 中整理事件后上传。填写已有 ID 会更新对应记录；ID 留空会新增记录。不会删除 Excel 中未出现的事件。图片请填写可公开访问的图片链接。</p>
    <label className={styles.uploadLabel}>选择 Excel 文件（.xlsx / .xls）<input type="file" accept=".xlsx,.xls" onChange={(e) => readFile(e.target.files?.[0] ?? null)} disabled={busy} /></label>
    {file && <p className={styles.muted}>当前文件：{file.name}</p>}
    {rows.length > 0 && <><div className={styles.importSummary}>共 {rows.length} 条 · 可导入 {validCount} 条 · 有错误 {errorCount} 条</div><div className={styles.tableWrap}><table><thead><tr><th>Excel 行</th><th>ID</th><th>日期</th><th>艺人</th><th>标题</th><th>检查结果</th></tr></thead><tbody>{rows.map((r) => <tr key={r._row}><td>{r._row}</td><td>{r.id ?? "新增"}</td><td>{r.date}</td><td>{r.artist}</td><td>{r.title.zh || r.title.en}</td><td className={r._error ? styles.importError : styles.importOk}>{r._error || "通过"}</td></tr>)}</tbody></table></div><div className={styles.formActions}><button type="button" onClick={importRows} disabled={busy || errorCount > 0}>{busy ? "处理中…" : `确认导入 ${rows.length} 条`}</button><button type="button" className={styles.secondary} onClick={() => { setRows([]); setFile(null); setMessage(""); }} disabled={busy}>取消</button></div></>}
    {message && <p className={styles.message}>{message}</p>}
  </section>;
}
