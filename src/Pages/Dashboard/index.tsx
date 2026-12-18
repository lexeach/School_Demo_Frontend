import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import UILayout from "@/UI/Elements/Layout";
import { useGetPaperListQuery } from "@/service/paper";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Search,
  Target,
  TrendingUp,
  AlertCircle,
} from "lucide-react";

type AnyRecord = Record<string, any>;
type PaperRecord = AnyRecord;

const safeArray = (value: any): any[] => (Array.isArray(value) ? value : []);
const textValue = (value: any, fallback = "Not specified") =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;

const getPaperMetrics = (paper: PaperRecord) => {
  const questions = safeArray(paper?.questions);
  const answers = safeArray(paper?.answers);
  const questionMap = new Map(
    questions.map((question: AnyRecord) => [Number(question.questionNumber), question])
  );
  let correct = 0;
  let wrong = 0;
  let attempted = 0;

  answers.forEach((answer: AnyRecord) => {
    if (!answer || answer.option === "E") return;
    const question: any = questionMap.get(Number(answer.questionNumber));
    if (!question) return;
    attempted += 1;
    if (question.correctAnswer === answer.option) correct += 1;
    else wrong += 1;
  });

  return {
    total: questions.length,
    attempted,
    correct,
    wrong,
    accuracy: attempted ? Math.round((correct / attempted) * 100) : 0,
  };
};

const getR3CachedCount = (paper: PaperRecord, wrongQuestionNumbers: number[]) => {
  try {
    const raw = localStorage.getItem(`exowa:r3-progress:${paper?._id || "unknown"}`);
    const cached = raw ? JSON.parse(raw)?.verifiedQuestionNumbers : [];
    return Array.isArray(cached)
      ? cached.map(Number).filter((number: number) => wrongQuestionNumbers.includes(number)).length
      : 0;
  } catch {
    return 0;
  }
};

const getWrongQuestionNumbers = (paper: PaperRecord) => {
  const questions = safeArray(paper?.questions);
  const answers = safeArray(paper?.answers);
  return [...new Set(
    answers
      .filter((answer: AnyRecord) => {
        if (!answer || answer.option === "E") return false;
        const question = questions.find(
          (item: AnyRecord) => Number(item.questionNumber) === Number(answer.questionNumber)
        );
        return Boolean(question) && question.correctAnswer !== answer.option;
      })
      .map((answer: AnyRecord) => Number(answer.questionNumber))
  )];
};

const ProgressBar = ({ value, color = "bg-emerald-500" }: { value: number; color?: string }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
    <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);

const MetricCard = ({ label, value, hint, icon: Icon }: any) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
      <div className="rounded-lg bg-blue-50 p-3 text-blue-700"><Icon size={21} /></div>
    </div>
  </div>
);

const Dashboard = () => {
  const navigate = useNavigate();
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // The papers endpoint already returns the papers visible to the signed-in user.
  // A large page size lets the dashboard aggregate all available paper history.
  const { data, isLoading, isError, refetch } = useGetPaperListQuery({
    page: 1,
    pageSize: 1000,
    search: "",
    filter: {},
    sorting: { id: "createdAt", desc: true },
  });

  const papers: PaperRecord[] = useMemo(() => {
    const rows = data?.data;
    return Array.isArray(rows) ? rows : [];
  }, [data]);

  const subjects = useMemo(() => {
    const grouped = new Map<string, PaperRecord[]>();
    papers.forEach((paper) => {
      const subject = textValue(paper.subject, "Other");
      grouped.set(subject, [...(grouped.get(subject) || []), paper]);
    });

    return [...grouped.entries()].map(([name, subjectPapers]) => {
      const metrics = subjectPapers.map(getPaperMetrics);
      const attempted = metrics.reduce((sum, item) => sum + item.attempted, 0);
      const correct = metrics.reduce((sum, item) => sum + item.correct, 0);
      const wrong = metrics.reduce((sum, item) => sum + item.wrong, 0);
      const chapterMap = new Map<string, PaperRecord[]>();
      subjectPapers.forEach((paper) => {
        const chapter = textValue(paper.chapter_from, "Unassigned Chapter");
        chapterMap.set(chapter, [...(chapterMap.get(chapter) || []), paper]);
      });
      return {
        name,
        papers: subjectPapers,
        paperCount: subjectPapers.length,
        chapterCount: chapterMap.size,
        attempted,
        correct,
        wrong,
        accuracy: attempted ? Math.round((correct / attempted) * 100) : 0,
        chapters: [...chapterMap.entries()].map(([chapterName, chapterPapers]) => {
          const chapterMetrics = chapterPapers.map(getPaperMetrics);
          const chapterAttempted = chapterMetrics.reduce((sum, item) => sum + item.attempted, 0);
          const chapterCorrect = chapterMetrics.reduce((sum, item) => sum + item.correct, 0);
          const chapterWrong = chapterMetrics.reduce((sum, item) => sum + item.wrong, 0);
          const wrongQuestions = chapterPapers.reduce((sum, paper) => sum + getWrongQuestionNumbers(paper).length, 0);
          const verifiedQuestions = chapterPapers.reduce((sum, paper) => {
            const wrongNumbers = getWrongQuestionNumbers(paper);
            return sum + getR3CachedCount(paper, wrongNumbers);
          }, 0);
          return {
            name: chapterName,
            papers: chapterPapers,
            paperCount: chapterPapers.length,
            attempted: chapterAttempted,
            correct: chapterCorrect,
            wrong: chapterWrong,
            accuracy: chapterAttempted ? Math.round((chapterCorrect / chapterAttempted) * 100) : 0,
            wrongQuestions,
            verifiedQuestions: Math.min(verifiedQuestions, wrongQuestions),
          };
        }).sort((a, b) => a.name.localeCompare(b.name)),
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [papers]);

  const overall = useMemo(() => {
    const metrics = papers.map(getPaperMetrics);
    const attempted = metrics.reduce((sum, item) => sum + item.attempted, 0);
    const correct = metrics.reduce((sum, item) => sum + item.correct, 0);
    const wrong = metrics.reduce((sum, item) => sum + item.wrong, 0);
    const wrongQuestions = papers.reduce((sum, paper) => sum + getWrongQuestionNumbers(paper).length, 0);
    const verified = papers.reduce((sum, paper) => {
      const wrongNumbers = getWrongQuestionNumbers(paper);
      return sum + getR3CachedCount(paper, wrongNumbers);
    }, 0);
    return {
      papers: papers.length,
      subjects: subjects.length,
      attempted,
      correct,
      wrong,
      accuracy: attempted ? Math.round((correct / attempted) * 100) : 0,
      wrongQuestions,
      verified: Math.min(verified, wrongQuestions),
    };
  }, [papers, subjects.length]);

  const activeSubject = subjects.find((subject) => subject.name === selectedSubject);
  const activeChapter = activeSubject?.chapters.find((chapter) => chapter.name === selectedChapter);
  const filteredSubjects = subjects.filter((subject) =>
    subject.name.toLowerCase().includes(search.toLowerCase())
  );
  const filteredChapters = activeSubject?.chapters.filter((chapter) =>
    chapter.name.toLowerCase().includes(search.toLowerCase())
  ) || [];

  const goBack = () => {
    if (selectedChapter) setSelectedChapter(null);
    else if (selectedSubject) setSelectedSubject(null);
    setSearch("");
  };

  const openPaper = (paper: PaperRecord, learning = false) => {
    if (!paper?._id) return;
    navigate(learning ? `/papers/learning/${paper._id}` : `/papers/${paper._id}`);
  };

  return (
    <UILayout>
      <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-700">MY LEARNING</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">
              {selectedChapter ? selectedChapter : selectedSubject || "Learning Dashboard"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {selectedChapter
                ? `${selectedSubject} · Chapter insights and paper history`
                : selectedSubject
                  ? "Chapter-wise performance and learning progress"
                  : "Track your performance subject-wise and chapter-wise."}
            </p>
          </div>
          {(selectedSubject || selectedChapter) && (
            <button onClick={goBack} className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <ArrowLeft size={16} /> Back
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading your learning data...</div>
        ) : isError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="font-semibold text-red-800">Learning dashboard could not load.</p>
            <button onClick={() => refetch()} className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">Try again</button>
          </div>
        ) : papers.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <ClipboardList className="mx-auto text-slate-400" size={34} />
            <h2 className="mt-3 text-lg font-semibold text-slate-800">No papers yet</h2>
            <p className="mt-1 text-sm text-slate-500">Your papers and learning insights will appear here after a mock test is available.</p>
            <button onClick={() => navigate("/papers")} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Go to Papers</button>
          </div>
        ) : (
          <>
            {!selectedSubject && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricCard label="Total Papers" value={overall.papers} hint={`${overall.subjects} subjects`} icon={ClipboardList} />
                  <MetricCard label="Questions Attempted" value={overall.attempted} hint={`${overall.correct} correct · ${overall.wrong} incorrect`} icon={Target} />
                  <MetricCard label="Overall Accuracy" value={`${overall.accuracy}%`} hint="Correct / attempted questions" icon={TrendingUp} />
                  <MetricCard label="R3 Verified" value={`${overall.verified}/${overall.wrongQuestions}`} hint="Incorrect questions verified (cached progress)" icon={CheckCircle2} />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Your Subjects</h2>
                    <p className="text-sm text-slate-500">Select a subject to explore its chapters.</p>
                  </div>
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subject..." className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredSubjects.map((subject) => (
                    <button key={subject.name} onClick={() => { setSelectedSubject(subject.name); setSearch(""); }} className="group rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
                      <div className="flex items-start justify-between">
                        <div className="rounded-xl bg-blue-50 p-3 text-blue-700"><BookOpen size={22} /></div>
                        <ArrowRight className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-blue-600" size={20} />
                      </div>
                      <h3 className="mt-4 text-lg font-bold text-slate-900">{subject.name}</h3>
                      <p className="mt-1 text-sm text-slate-500">{subject.paperCount} papers · {subject.chapterCount} chapters</p>
                      <div className="mt-4 flex items-center justify-between text-sm">
                        <span className="text-slate-500">Accuracy</span>
                        <span className={`font-bold ${subject.accuracy >= 70 ? "text-emerald-600" : subject.accuracy >= 40 ? "text-amber-600" : "text-red-600"}`}>{subject.accuracy}%</span>
                      </div>
                      <div className="mt-2"><ProgressBar value={subject.accuracy} color={subject.accuracy >= 70 ? "bg-emerald-500" : subject.accuracy >= 40 ? "bg-amber-500" : "bg-red-500"} /></div>
                      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500"><span>{subject.attempted} attempted</span><span>{subject.wrong} incorrect</span></div>
                    </button>
                  ))}
                  {filteredSubjects.length === 0 && <p className="col-span-full rounded-lg bg-white p-6 text-center text-sm text-slate-500">No matching subject found.</p>}
                </div>
              </>
            )}

            {selectedSubject && !selectedChapter && activeSubject && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <MetricCard label="Papers" value={activeSubject.paperCount} hint={`${activeSubject.chapterCount} chapters`} icon={ClipboardList} />
                  <MetricCard label="Accuracy" value={`${activeSubject.accuracy}%`} hint={`${activeSubject.correct} correct / ${activeSubject.attempted} attempted`} icon={TrendingUp} />
                  <MetricCard label="Incorrect Answers" value={activeSubject.wrong} hint="Questions to revisit" icon={AlertCircle} />
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><h2 className="text-lg font-bold text-slate-900">Chapter Performance</h2><p className="text-sm text-slate-500">Choose a chapter to see insights and papers.</p></div>
                  <div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search chapter..." className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></div>
                </div>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredChapters.map((chapter) => (
                    <button key={chapter.name} onClick={() => { setSelectedChapter(chapter.name); setSearch(""); }} className="group rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md">
                      <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-slate-900">{chapter.name}</h3><p className="mt-1 text-xs text-slate-500">{chapter.paperCount} papers · {chapter.attempted} questions attempted</p></div><ArrowRight size={19} className="shrink-0 text-slate-300 group-hover:text-blue-600" /></div>
                      <div className="mt-4 flex items-center justify-between text-sm"><span className="text-slate-500">Accuracy</span><span className="font-bold text-slate-800">{chapter.accuracy}%</span></div>
                      <div className="mt-2"><ProgressBar value={chapter.accuracy} color={chapter.accuracy >= 70 ? "bg-emerald-500" : chapter.accuracy >= 40 ? "bg-amber-500" : "bg-red-500"} /></div>
                      <div className="mt-4 grid grid-cols-3 gap-2 text-xs"><div className="rounded-lg bg-slate-50 p-2"><p className="text-slate-500">Correct</p><p className="mt-1 font-bold text-emerald-700">{chapter.correct}</p></div><div className="rounded-lg bg-slate-50 p-2"><p className="text-slate-500">Incorrect</p><p className="mt-1 font-bold text-red-600">{chapter.wrong}</p></div><div className="rounded-lg bg-slate-50 p-2"><p className="text-slate-500">R3 Verified</p><p className="mt-1 font-bold text-blue-700">{chapter.verifiedQuestions}/{chapter.wrongQuestions}</p></div></div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {selectedSubject && selectedChapter && activeChapter && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricCard label="Papers" value={activeChapter.paperCount} hint="In this chapter" icon={ClipboardList} />
                  <MetricCard label="Accuracy" value={`${activeChapter.accuracy}%`} hint={`${activeChapter.correct} correct / ${activeChapter.attempted} attempted`} icon={TrendingUp} />
                  <MetricCard label="Weak Questions" value={activeChapter.wrong} hint="Incorrect answers across papers" icon={Target} />
                  <MetricCard label="R3 Progress" value={`${activeChapter.verifiedQuestions}/${activeChapter.wrongQuestions}`} hint="Verified incorrect questions (cached)" icon={CheckCircle2} />
                </div>
                <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
                  <div className="flex items-center gap-2"><GraduationCap className="text-blue-700" size={21} /><h2 className="font-bold text-slate-900">Chapter Insights</h2></div>
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-lg bg-emerald-50 p-4"><p className="text-sm font-semibold text-emerald-800">What is going well</p><p className="mt-1 text-sm text-emerald-900">You have answered {activeChapter.correct} questions correctly in this chapter.</p></div>
                    <div className="rounded-lg bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-800">Needs more practice</p><p className="mt-1 text-sm text-amber-900">{activeChapter.wrong} incorrect answers need revision. Open the Learning view of a paper to work through these questions with R3.</p></div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">R3 progress shown here uses the progress already saved in this browser. Open a paper's Learning view to refresh its latest verification status.</p>
                </section>
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 p-4"><h2 className="font-bold text-slate-900">Paper History</h2><p className="mt-1 text-sm text-slate-500">All papers for {activeChapter.name}</p></div>
                  <div className="divide-y divide-slate-100">
                    {[...activeChapter.papers].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).map((paper) => {
                      const metrics = getPaperMetrics(paper);
                      const wrongNumbers = getWrongQuestionNumbers(paper);
                      const verified = getR3CachedCount(paper, wrongNumbers);
                      const date = paper.createdAt ? new Date(paper.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "Date unavailable";
                      return (
                        <div key={paper._id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                          <div className="min-w-0"><h3 className="font-semibold text-slate-900">{textValue(paper.subject, selectedSubject)} · {date}</h3><p className="mt-1 text-xs text-slate-500">{metrics.total} questions · {metrics.attempted} attempted · {metrics.accuracy}% accuracy</p><div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-emerald-50 px-2 py-1 font-medium text-emerald-700">{metrics.correct} correct</span><span className="rounded-full bg-red-50 px-2 py-1 font-medium text-red-700">{metrics.wrong} incorrect</span><span className="rounded-full bg-blue-50 px-2 py-1 font-medium text-blue-700">R3 {verified}/{wrongNumbers.length} verified</span></div></div>
                          <div className="flex shrink-0 gap-2"><button onClick={() => openPaper(paper, false)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">View</button><button onClick={() => openPaper(paper, true)} disabled={Boolean(paper.otp)} title={paper.otp ? "Learning view is unavailable while OTP is active" : "Open Learning"} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">Learning</button></div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </UILayout>
  );
};

export default Dashboard;
