"use client";

import { useState, useEffect, FormEvent } from "react";
import {
  PersonaListItem,
  loadPersonaList,
  savePersonaList,
  downloadPersonasCsv,
} from "@/lib/personaList";

type SourceItem = { uri: string; title?: string };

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
  sources: SourceItem[];
};

const PORTAL_DOMAINS = [
  "mynavi.jp",
  "rikunabi.com",
  "doda.jp",
  "en-japan.com",
  "indeed.com",
  "wantedly.com",
  "openwork.jp",
  "転職会議",
  "linkedin.com",
];

function pickOfficialUrl(sources: SourceItem[] | undefined): string {
  if (!sources || sources.length === 0) return "";
  const valid = sources.filter((s) => /^https?:\/\//i.test(s.uri));
  if (valid.length === 0) return "";

  const nonPortal = valid.find((s) => {
    const target = `${s.uri} ${s.title ?? ""}`.toLowerCase();
    return !PORTAL_DOMAINS.some((domain) => target.includes(domain));
  });

  return (nonPortal ?? valid[0]).uri;
}

function buildPersonaSummary(data: AnalysisResponse["data"]): string {
  const bg = data.persona.background.slice(0, 2).join("、");
  const traits = data.persona.traits.slice(0, 2).join("、");
  const tips = data.persona.interviewTips.slice(0, 2).join("、");
  return [
    bg ? `経験:${bg}` : "",
    traits ? `重視:${traits}` : "",
    tips ? `面接:${tips}` : "",
  ]
    .filter(Boolean)
    .join(" / ");
}

export default function HomePage() {
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResponse | null>(null);

  const [postingText, setPostingText] = useState("");
  const [formatting, setFormatting] = useState(false);

  const [list, setList] = useState<PersonaListItem[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setList(loadPersonaList());
  }, []);

  function upsertToList(params: {
    companyName: string;
    websiteUrl?: string;
    contactMemo?: string;
    postingNote?: string;
    summary?: string;
    roles?: string[];
    locations?: string[];
    personaSummary?: string;
  }) {
    const nowLabel = new Date().toLocaleString("ja-JP");

    setList((prev) => {
      const normalized = params.companyName.trim().toLowerCase();
      const existingIndex = prev.findIndex(
        (item) => item.companyName.trim().toLowerCase() === normalized
      );

      let next: PersonaListItem[];
      if (existingIndex >= 0) {
        const existing = prev[existingIndex];
        const updated: PersonaListItem = {
          ...existing,
          companyName: params.companyName.trim() || existing.companyName,
          websiteUrl: params.websiteUrl || existing.websiteUrl,
          contactMemo: params.contactMemo || existing.contactMemo,
          postingNote: params.postingNote || existing.postingNote,
          summary: params.summary || existing.summary,
          roles:
            params.roles && params.roles.length > 0
              ? params.roles
              : existing.roles,
          locations:
            params.locations && params.locations.length > 0
              ? params.locations
              : existing.locations,
          personaSummary: params.personaSummary || existing.personaSummary,
          createdAt: nowLabel,
        };
        next = [updated, ...prev.filter((_, idx) => idx !== existingIndex)];
        setStatusMessage(`「${updated.companyName}」をリストで更新しました。`);
      } else {
        const newItem: PersonaListItem = {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          companyName: params.companyName.trim(),
          websiteUrl: params.websiteUrl ?? "",
          contactMemo: params.contactMemo ?? "",
          postingNote: params.postingNote ?? "",
          summary: params.summary ?? "",
          roles: params.roles ?? [],
          locations: params.locations ?? [],
          personaSummary: params.personaSummary ?? "",
          createdAt: nowLabel,
        };
        next = [newItem, ...prev];
        setStatusMessage(`「${newItem.companyName}」をリストに追加しました。`);
      }

      savePersonaList(next);
      return next;
    });
  }

  function handleItemChange(
    id: string,
    field: "websiteUrl" | "contactMemo" | "postingNote",
    value: string
  ) {
    setList((prev) => {
      const next = prev.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      );
      savePersonaList(next);
      return next;
    });
  }

  function handleDeleteItem(id: string) {
    setList((prev) => {
      const next = prev.filter((item) => item.id !== id);
      savePersonaList(next);
      return next;
    });
  }

  function handleClearAll() {
    if (!window.confirm("保存されているリストをすべて削除しますか？")) return;
    setList([]);
    savePersonaList([]);
    setStatusMessage("リストをすべて削除しました。");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!company.trim()) return;

    setLoading(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: company.trim() }),
      });
      const json: AnalysisResponse & { error?: string } = await res.json();
      if (!res.ok) {
        setError(json.error ?? "取得に失敗しました。");
        setResult(null);
      } else {
        setResult(json);
        const pickedUrl = pickOfficialUrl(json.sources);
        upsertToList({
          companyName: json.company,
          websiteUrl: pickedUrl,
          summary: json.data.summary,
          roles: json.data.roles,
          locations: json.data.locations,
          personaSummary: buildPersonaSummary(json.data),
        });
      }
    } catch {
      setError("通信エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  }

  async function handleFormatPosting(e: FormEvent) {
    e.preventDefault();
    if (!postingText.trim()) return;

    setFormatting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/format-posting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: company.trim() || result?.company || "",
          text: postingText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "整形に失敗しました。");
        return;
      }

      const targetName = (json.companyName || company || "名称未設定").trim();
      const noteParts = [
        json.summary ? `概要:${json.summary}` : "",
        Array.isArray(json.roles) && json.roles.length > 0
          ? `職種:${json.roles.join(" / ")}`
          : "",
        Array.isArray(json.locations) && json.locations.length > 0
          ? `勤務地:${json.locations.join(" / ")}`
          : "",
      ].filter(Boolean);

      upsertToList({
        companyName: targetName,
        websiteUrl: json.websiteUrl || "",
        contactMemo: json.contactMemo || "",
        postingNote: noteParts.join(" | "),
        summary: json.summary || "",
        roles: json.roles || [],
        locations: json.locations || [],
      });
      setPostingText("");
    } catch {
      setError("整形中に通信エラーが発生しました。");
    } finally {
      setFormatting(false);
    }
  }

  const officialCandidate = result ? pickOfficialUrl(result.sources) : "";

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-bold">企業リサーチ & 選考ペルソナ分析</h1>
      <p className="mt-1 text-sm text-slate-600">
        企業名での分析・公式HP候補の抽出・媒体メモの整形・CSV出力に対応しています。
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

      <form
        onSubmit={handleFormatPosting}
        className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="posting-textarea"
            className="text-xs font-semibold text-slate-700"
          >
            求人票・媒体メモの貼り付け整形（コピペ用・公開情報のみ）
          </label>
          <span className="text-[11px] text-slate-500">
            ※ 個人名や直通連絡先は貼らないでください
          </span>
        </div>
        <textarea
          id="posting-textarea"
          rows={3}
          value={postingText}
          onChange={(e) => setPostingText(e.target.value)}
          placeholder="求人媒体や社内メモからコピーした文章を貼り付けると、職種・勤務地・窓口メモを整理してリストに反映します。"
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-xs outline-none focus:border-blue-600"
        />
        <div className="mt-2 flex justify-end">
          <button
            type="submit"
            disabled={formatting || !postingText.trim()}
            className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-40"
          >
            {formatting ? "整形中..." : "整形してリストへ反映"}
          </button>
        </div>
      </form>

      {statusMessage && (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {statusMessage}
        </p>
      )}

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
            {officialCandidate && (
              <p className="mt-2 text-xs text-slate-700">
                公式HP候補（要確認）：{" "}
                <a
                  href={officialCandidate}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 underline"
                >
                  {officialCandidate}
                </a>
              </p>
            )}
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
                    <a
                      href={s.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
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

      <section className="mt-12 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">保存リスト（{list.length}社）</h2>
            <p className="text-xs text-slate-500">
              お使いのブラウザに自動保存されます。HP URL・窓口メモ・媒体整形メモはその場で編集できます。
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => downloadPersonasCsv(list)}
              disabled={list.length === 0}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              CSVダウンロード
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={list.length === 0}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              全消去
            </button>
          </div>
        </div>

        {list.length === 0 ? (
          <p className="mt-6 text-center text-sm text-slate-500">
            まだリストがありません。上のフォームから企業を分析するか、媒体メモを整形すると追加されます。
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="p-2.5 font-semibold">企業名</th>
                  <th className="p-2.5 font-semibold">公式HP URL</th>
                  <th className="p-2.5 font-semibold">窓口・社内メモ</th>
                  <th className="p-2.5 font-semibold">媒体整形メモ</th>
                  <th className="p-2.5 font-semibold">ペルソナ要約</th>
                  <th className="p-2.5 font-semibold">日時</th>
                  <th className="p-2.5 font-semibold">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="p-2.5 font-semibold text-slate-900">
                      {item.companyName}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="url"
                        value={item.websiteUrl}
                        onChange={(e) =>
                          handleItemChange(item.id, "websiteUrl", e.target.value)
                        }
                        placeholder="https://..."
                        className="w-44 rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                      {item.websiteUrl && (
                        <div className="mt-1">
                          <a
                            href={item.websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-blue-600 underline"
                          >
                            開く
                          </a>
                        </div>
                      )}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        value={item.contactMemo}
                        onChange={(e) =>
                          handleItemChange(item.id, "contactMemo", e.target.value)
                        }
                        placeholder="例：採用窓口 / 広報部"
                        className="w-40 rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        value={item.postingNote}
                        onChange={(e) =>
                          handleItemChange(item.id, "postingNote", e.target.value)
                        }
                        placeholder="職種・勤務地メモ"
                        className="w-48 rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="p-2.5 text-slate-600">
                      {item.personaSummary || item.summary}
                    </td>
                    <td className="whitespace-nowrap p-2.5 text-slate-500">
                      {item.createdAt}
                    </td>
                    <td className="p-2.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="rounded border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50"
                      >
                        削除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
