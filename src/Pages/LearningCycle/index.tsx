import { useEffect, useMemo, useState } from "react";
import { useGetChildrenListQuery } from "@/service/children";
import { apiUrl } from "@/config";
import UILayout from "@/UI/Elements/Layout";
import { BookOpenCheck, Bell, RefreshCw, ExternalLink, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ErrorToaster, SuccessToaster } from "@/UI/Elements/Toast";

type Child = { _id: string; name: string; grade: string };
type CycleRecord = { _id: string; child?: Child; subject: string; syllabus: string; chapter: string; status: string; generationError?: string; insights?: { totalQuestions: number; attempted: number; correct: number; wrong: number; accuracy: number; nextAction: string }; paper?: { _id: string; questions?: unknown[] }; createdAt: string };
const token = () => localStorage.getItem("token") || "";

const LearningCycle = () => {
  const navigate = useNavigate();
  const { data: childrenResponse, isLoading: childrenLoading } = useGetChildrenListQuery({ page: 1, pageSize: 1000, search: "", filter: {}, sorting: {} });
  const children: Child[] = Array.isArray(childrenResponse?.data) ? childrenResponse.data : [];
  const [records, setRecords] = useState<CycleRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState("");
  const [form, setForm] = useState({ childId: "", subject: "", syllabus: "CBSE", chapter: "", language: "English", questionCount: "10", confidence: "", remarks: "" });
  const [notice, setNotice] = useState("");

  const loadRecords = async () => {
    setLoadingRecords(true);
    try {
      const response = await fetch(`${apiUrl}/api/learning-cycle`, { headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Unable to load records");
      setRecords(Array.isArray(payload?.data) ? payload.data : []);
    } catch (error: any) { ErrorToaster(error.message || "Unable to load Learning Cycle"); }
    finally { setLoadingRecords(false); }
  };
  useEffect(() => { loadRecords(); }, []);

  const readyCount = useMemo(() => records.filter((r) => r.status === "Assessment Ready").length, [records]);
  const pendingCount = useMemo(() => records.filter((r) => r.status === "Generating" || r.status === "Generation Failed").length, [records]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.childId || !form.subject.trim() || !form.syllabus.trim() || !form.chapter.trim()) { ErrorToaster("Please complete all required fields."); return; }
    setSubmitting(true);
    try {
      const response = await fetch(`${apiUrl}/api/learning-cycle`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` }, body: JSON.stringify(form) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Unable to generate assessment");
      SuccessToaster(payload?.message || "Chapter completed and assessment generated.");
      if (payload?.data?.status === "Assessment Ready") setNotice(`${payload.data.subject} – ${payload.data.chapter}: assessment is ready.`);
      await loadRecords();
      setForm((old) => ({ ...old, chapter: "", confidence: "", remarks: "" }));
    } catch (error: any) { ErrorToaster(error.message || "Something went wrong"); await loadRecords(); }
    finally { setSubmitting(false); }
  };

  const retry = async (id: string) => {
    setRetrying(id);
    try {
      const response = await fetch(`${apiUrl}/api/learning-cycle/${id}/retry`, { method: "POST", headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.message || "Retry failed");
      SuccessToaster("Assessment generated successfully."); await loadRecords();
    } catch (error: any) { ErrorToaster(error.message || "Retry failed"); }
    finally { setRetrying(""); }
  };

  return <UILayout>
    <div className="mx-auto max-w-6xl p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl md:text-3xl font-bold text-slate-900">Smart Learning Cycle</h1><p className="mt-1 text-sm text-slate-600">Mark a chapter complete. Exowa will automatically prepare one initial assessment.</p></div>
        <button onClick={loadRecords} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"><RefreshCw size={16}/> Refresh</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">Chapter entries</p><p className="text-2xl font-bold">{records.length}</p></div>
        <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">Assessments ready</p><p className="text-2xl font-bold text-emerald-700">{readyCount}</p></div>
        <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">Generation pending / failed</p><p className="text-2xl font-bold text-amber-700">{pendingCount}</p></div>
      </div>

      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Bell className="mr-2 inline" size={16}/>{notice}</div>}

      <form onSubmit={submit} className="rounded-xl border bg-white p-4 md:p-6 space-y-4">
        <div className="flex items-center gap-2"><BookOpenCheck className="text-blue-700"/><h2 className="text-lg font-semibold">Mark Chapter as Completed</h2></div>
        <p className="text-sm text-slate-500">Completion means the chapter has been studied. It does not mean mastery has already been achieved.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">Student / Child *
            <select className="w-full rounded-lg border p-2.5 font-normal" value={form.childId} onChange={(e) => setForm({ ...form, childId: e.target.value })} disabled={childrenLoading}>
              <option value="">Select student</option>{children.map((child) => <option key={child._id} value={child._id}>{child.name} — Class {child.grade}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">Subject *<input className="w-full rounded-lg border p-2.5 font-normal" placeholder="e.g. Mathematics" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}/></label>
          <label className="space-y-1 text-sm font-medium">Syllabus / Board *<input className="w-full rounded-lg border p-2.5 font-normal" placeholder="e.g. CBSE" value={form.syllabus} onChange={(e) => setForm({ ...form, syllabus: e.target.value })}/></label>
          <label className="space-y-1 text-sm font-medium">Chapter name *<input className="w-full rounded-lg border p-2.5 font-normal" placeholder="Enter completed chapter" value={form.chapter} onChange={(e) => setForm({ ...form, chapter: e.target.value })}/></label>
          <label className="space-y-1 text-sm font-medium">Assessment language<select className="w-full rounded-lg border p-2.5 font-normal" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}><option>English</option><option>Hindi</option></select></label>
          <label className="space-y-1 text-sm font-medium">Questions<select className="w-full rounded-lg border p-2.5 font-normal" value={form.questionCount} onChange={(e) => setForm({ ...form, questionCount: e.target.value })}><option value="5">5</option><option value="10">10</option><option value="15">15</option><option value="20">20</option></select></label>
          <label className="space-y-1 text-sm font-medium">Chapter confidence (optional)<select className="w-full rounded-lg border p-2.5 font-normal" value={form.confidence} onChange={(e) => setForm({ ...form, confidence: e.target.value })}><option value="">Not specified</option><option>Easy</option><option>Average</option><option>Difficult</option></select></label>
          <label className="space-y-1 text-sm font-medium">Remarks (optional)<input className="w-full rounded-lg border p-2.5 font-normal" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Optional note"/></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="max-w-xl text-xs text-slate-500">One initial paper is generated per student, subject, syllabus and chapter. Student chooses when to start the assessment.</p><button disabled={submitting || childrenLoading || children.length === 0} className="rounded-lg bg-blue-700 px-5 py-2.5 font-semibold text-white disabled:opacity-50">{submitting ? <><Loader2 className="mr-2 inline animate-spin" size={16}/>Generating…</> : "Complete Chapter & Generate Paper"}</button></div>
        {children.length === 0 && !childrenLoading && <p className="text-sm text-amber-700">No student/child record found. Add a child first from the Children section.</p>}
      </form>

      <section className="rounded-xl border bg-white p-4 md:p-6">
        <h2 className="mb-4 text-lg font-semibold">Learning Cycle History & Notifications</h2>
        {loadingRecords ? <p className="text-sm text-slate-500">Loading records…</p> : records.length === 0 ? <p className="text-sm text-slate-500">No chapter completion entries yet.</p> : <div className="space-y-3">{records.map((record) => <div key={record._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div className="min-w-[220px] flex-1"><p className="font-semibold">{record.subject} · {record.chapter}</p><p className="text-sm text-slate-500">{record.child?.name || "Student"} · Class {record.child?.grade || "-"} · {record.syllabus}</p><p className="mt-1 text-xs text-slate-500">{new Date(record.createdAt).toLocaleString()}</p>{record.status === "Generation Failed" && <p className="mt-1 text-xs text-red-600">{record.generationError || "Generation failed"}</p>}{record.insights && <div className="mt-2 rounded-md bg-slate-50 p-2 text-xs text-slate-700"><b>Learning Insight:</b> {record.insights.accuracy}% accuracy · {record.insights.correct}/{record.insights.attempted} correct attempted<p className="mt-1">{record.insights.nextAction}</p></div>}</div><div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${record.status === "Assessment Ready" ? "bg-emerald-100 text-emerald-800" : record.status === "Generation Failed" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>{record.status}</span>{record.status === "Assessment Ready" && record.paper?._id && <button onClick={() => navigate(`/papers/${record.paper?._id}`)} className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white">Open Paper <ExternalLink size={13}/></button>}{record.status === "Generation Failed" && <button disabled={retrying === record._id} onClick={() => retry(record._id)} className="rounded-lg border px-3 py-2 text-xs">{retrying === record._id ? "Retrying…" : "Retry generation"}</button>}</div></div>)}</div>}
      </section>
    </div>
  </UILayout>;
};
export default LearningCycle;
