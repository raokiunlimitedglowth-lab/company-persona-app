"use client";

import { useState, FormEvent } from "react";

type AnalysisResponse = {
  company: string;
  data: {
    summary: string;
    roles: string[];
    locations: string[];
    persona: {
      background: string[];
      traits: string[];
      interviewTips: string[];
    };
    disclaimer: string;
  };
  sources: { uri: string; title?: string }[];
};

export default function HomePage() {
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResponse | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!company.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: company.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "取得に失敗しました。");
        setResult(null);
      } else {
        setResult(json);
      }
    } catch {
      setError("通信エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-2xl font-bold">企業リサーチ & 選考ペルソナ分析</h1>
      <p className="mt-1 text-sm text-slate-600">
        企業名を入力すると、募集職種・勤務地・選考通過者の傾向をまとめます。
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
        <input
          type="text"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="例：メルカリ、トヨタ自動車、楽天グループ"
          className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-600"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "分析中..." : "分析する"}
        </button>
      </form>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <section className="mt-8 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-xl font-bold">{result.company}</h2>
            <p className="mt-1 text-sm text-slate-600">{result.data.summary}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold">主な募集職種</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.data.roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-semibold">主な勤務地・働き方</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.data.locations.map((loc) => (
                  <span
                    key={loc}
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800"
                  >
                    {loc}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold">選考通過者のペルソナ・傾向</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-4">
                <h4 className="text-sm font-semibold text-blue-700">
                  バックグラウンド / 経験
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                  {result.data.persona.background.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg bg-slate-50 p-4">
                <h4 className="text-sm font-semibold text-blue-700">
                  重視されるマインド・カルチャー
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                  {result.data.persona.traits.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg bg-slate-50 p-4">
                <h4 className="text-sm font-semibold text-blue-700">
                  面接で見られるポイント
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                  {result.data.persona.interviewTips.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {result.sources.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold">参照元リンク</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-blue-700">
                {result.sources.map((s) => (
                  <li key={s.uri}>
                    <a href={s.uri} target="_blank" rel="noreferrer" className="underline">
                      {s.title || s.uri}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-500">{result.data.disclaimer}</p>
        </section>
      )}
    </main>
  );
}
