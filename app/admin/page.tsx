"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "../../lib/supabase";
import styles from "./admin.module.css";
import ExcelImport from "./excel-import";

const ADMIN_UID = "f1f1b6d0-868f-400c-9620-3dd13da2b266";

type EventRow = {
  id: number;
  date: string | null;
  artist: string | null;
  event_type: string | null;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  image: string | null;
  location: string | null;
  source: string | null;
  status: "draft" | "published";
};

const emptyForm = {
  date: "",
  artist: "MilkLove",
  event_type: "Official Event",
  title_zh: "",
  title_en: "",
  description_zh: "",
  description_en: "",
  location: "",
  source: "",
  status: "published" as "draft" | "published",
};

export default function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const supabase = getSupabaseBrowserClient();

  async function loadEvents() {
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .order("date", { ascending: false });
    if (error) throw error;
    setEvents((data ?? []) as EventRow[]);
  }

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      const user = data.session?.user;
      setIsAdmin(user?.id === ADMIN_UID);
      if (user?.id === ADMIN_UID) {
        try {
          await loadEvents();
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "读取记录失败");
        }
      }
      setSessionReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        if (!alive) return;
        const allowed = session?.user.id === ADMIN_UID;
        setIsAdmin(allowed);
        if (allowed) {
          try {
            await loadEvents();
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "读取记录失败");
          }
        } else {
          setEvents([]);
        }
      }
    );

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage(error.message);
        return;
      }
      if (data.user?.id !== ADMIN_UID) {
        setMessage("账号验证成功，但该账号没有后台管理员权限。请确认使用指定管理员账号。");
        return;
      }
      setIsAdmin(true);
      setPassword("");
      try {
        await loadEvents();
      } catch (loadError) {
        setMessage(loadError instanceof Error ? `登录成功，但读取记录失败：${loadError.message}` : "登录成功，但读取记录失败");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登录失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setEvents([]);
    setIsAdmin(false);
    setMessage("已退出登录");
  }

  function startEdit(item: EventRow) {
    setEditingId(item.id);
    setForm({
      date: item.date ?? "",
      artist: item.artist ?? "MilkLove",
      event_type: item.event_type ?? "",
      title_zh: item.title?.zh ?? "",
      title_en: item.title?.en ?? "",
      description_zh: item.description?.zh ?? "",
      description_en: item.description?.en ?? "",
      location: item.location ?? "",
      source: item.source ?? "",
      status: item.status,
    });
    setImageFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setImageFile(null);
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      let imageUrl: string | null = null;
      if (imageFile) {
        const safeName = imageFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
        const path = `${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from("event-images")
          .upload(path, imageFile, { upsert: false });
        if (uploadError) throw uploadError;
        imageUrl = supabase.storage.from("event-images").getPublicUrl(path).data.publicUrl;
      }

      const record = {
        date: form.date,
        artist: form.artist,
        event_type: form.event_type,
        title: { zh: form.title_zh, en: form.title_en },
        description: { zh: form.description_zh, en: form.description_en },
        location: form.location || null,
        source: form.source || null,
        status: form.status,
        ...(imageUrl ? { image: imageUrl } : {}),
      };

      const result = editingId
        ? await supabase.from("events").update(record).eq("id", editingId)
        : await supabase.from("events").insert(record);

      if (result.error) throw result.error;
      await loadEvents();
      resetForm();
      setMessage("保存成功");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function deleteEvent(id: number) {
    if (!window.confirm("确定删除这条记录吗？此操作无法撤销。")) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) setMessage(error.message);
    else {
      setEvents((current) => current.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
      setMessage("记录已删除");
    }
    setBusy(false);
  }

  if (!sessionReady) {
    return <main className={styles.shell}>正在检查登录状态…</main>;
  }

  if (!isAdmin) {
    return (
      <main className={styles.loginShell}>
        <form className={styles.loginCard} onSubmit={signIn}>
          <p className={styles.eyebrow}>MILKLOVE · ON THIS DAY</p>
          <h1>后台管理</h1>
          <p className={styles.muted}>请使用管理员账号登录。</p>
          <label>邮箱<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>密码<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <button type="submit" disabled={busy}>{busy ? "登录中…" : "登录"}</button>
          {message && <p className={styles.message}>{message}</p>}
          <a href="/">返回网站首页</a>
        </form>
      </main>
    );
  }

  return (
    <main className={styles.shell}>
      <header className={styles.topbar}>
        <div><p className={styles.eyebrow}>MILKLOVE · ON THIS DAY</p><h1>事件管理后台</h1></div>
        <div className={styles.topActions}><a href="/">查看网站 ↗</a><button type="button" className={styles.secondary} onClick={signOut}>退出登录</button></div>
      </header>

      <ExcelImport onImported={loadEvents} />

      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <h2>{editingId ? `编辑记录 #${editingId}` : "新增历史事件"}</h2>
          {editingId && <button type="button" className={styles.secondary} onClick={resetForm}>取消编辑</button>}
        </div>
        <form onSubmit={saveEvent} className={styles.form}>
          <div className={styles.twoCols}>
            <label>活动日期<input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></label>
            <label>艺人<select value={form.artist} onChange={(e) => setForm({ ...form, artist: e.target.value })}><option>MilkLove</option><option>Milk</option><option>Love</option></select></label>
            <label>活动类型<input value={form.event_type} onChange={(e) => setForm({ ...form, event_type: e.target.value })} required placeholder="Official Event" /></label>
            <label>发布状态<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "draft" | "published" })}><option value="draft">草稿</option><option value="published">已发布</option></select></label>
          </div>
          <label>中文标题<input value={form.title_zh} onChange={(e) => setForm({ ...form, title_zh: e.target.value })} required /></label>
          <label>英文标题<input value={form.title_en} onChange={(e) => setForm({ ...form, title_en: e.target.value })} required /></label>
          <label>中文描述<textarea rows={3} value={form.description_zh} onChange={(e) => setForm({ ...form, description_zh: e.target.value })} /></label>
          <label>英文描述<textarea rows={3} value={form.description_en} onChange={(e) => setForm({ ...form, description_en: e.target.value })} /></label>
          <div className={styles.twoCols}>
            <label>活动地点<input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
            <label>来源链接<input type="url" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="https://" /></label>
          </div>
          <label>活动图片<input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files?.[0] ?? null)} /><small>上传图片后会自动保存到 Supabase 的 event-images 图片桶。</small></label>
          <div className={styles.formActions}><button disabled={busy}>{busy ? "保存中…" : editingId ? "保存修改" : "新增记录"}</button><button type="button" className={styles.secondary} onClick={resetForm}>清空表单</button></div>
        </form>
        {message && <p className={styles.message}>{message}</p>}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeading}><h2>已有记录（{events.length}）</h2></div>
        {events.length === 0 ? <p className={styles.muted}>目前还没有记录。新增第一条事件即可。</p> : (
          <div className={styles.tableWrap}>
            <table>
              <thead><tr><th>日期</th><th>艺人</th><th>标题</th><th>状态</th><th>操作</th></tr></thead>
              <tbody>{events.map((item) => (
                <tr key={item.id}>
                  <td>{item.date || "—"}</td><td>{item.artist || "—"}</td><td>{item.title?.zh || item.title?.en}</td>
                  <td><span className={item.status === "published" ? styles.published : styles.draft}>{item.status === "published" ? "已发布" : "草稿"}</span></td>
                  <td><div className={styles.rowActions}><button type="button" className={styles.secondary} onClick={() => startEdit(item)}>编辑</button><button type="button" className={styles.danger} onClick={() => deleteEvent(item.id)} disabled={busy}>删除</button></div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      <p className={styles.footerNote}>只有指定管理员账号可以管理内容。访客只能查看已发布的事件。</p>
    </main>
  );
}
