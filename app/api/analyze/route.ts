import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({});

const PORTAL_DOMAINS = [
  "mynavi.jp",
  "rikunabi.com",
  "doda.jp",
  "en-japan.com",
  "indeed.com",
  "wantedly.com",
  "openwork.jp",
  "linkedin.com",
];

function pickOfficialUrl(sources: { uri: string; title?: string }[]): string {
  const valid = sources.filter((s) => /^https?:\/\//i.test(s.uri));
  if (valid.length === 0) return "";

  const nonPortal = valid.find((s) => {
    const target = `${s.uri} ${s.title ?? ""}`.toLowerCase();
    return !PORTAL_DOMAINS.some((domain) => target.includes(domain));
  });

  return (nonPortal ?? valid[0]).uri;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const company = typeof body?.company === "string" ? body.company.trim() : "";

    if (!company) {
      return NextResponse.json(
        { error: "企業名を入力してください。" },
        { status: 400 }
      );
    }

    const prompt = `
対象企業: 「${company}」
Web検索結果と公開情報をもとに、以下を日本語で整理してください。
断定できない選考通過者像は「傾向・推定」とし、架空の人物や非公開の連絡先は捏造しないでください。
JSONのみを返し、コードブロック（\`\`\`）は付けないでください。

出力形式:
{
  "summary": "事業概要（1〜2文）",
  "contactMemo": "公開されている問い合わせ窓口・採用ページの目安（なければ空文字）",
  "roles": ["主な募集職種（最大8件）"],
  "locations": ["主な勤務地・働き方（最大6件）"],
  "persona": {
    "background": ["選考通過者に多い経験（3〜5件）"],
    "traits": ["重視されやすいカルチャー・マインド（3〜5件）"],
    "interviewTips": ["面接で見られやすいポイント（3〜5件）"]
  },
  "disclaimer": "データ鮮度や推定が含まれる旨の短い注記"
}
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawText = (response.text ?? "").trim();
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    if (!cleaned) {
      return NextResponse.json(
        { error: "分析結果を取得できませんでした。" },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(cleaned);

    const chunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => c.web)
      .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri));

    const websiteUrl = pickOfficialUrl(sources);

    const data = {
      summary: typeof parsed.summary === "string" ? parsed.summary : "",
      contactMemo:
        typeof parsed.contactMemo === "string" ? parsed.contactMemo : "",
      roles: Array.isArray(parsed.roles) ? parsed.roles.map(String) : [],
      locations: Array.isArray(parsed.locations)
        ? parsed.locations.map(String)
        : [],
      persona: {
        background: Array.isArray(parsed.persona?.background)
          ? parsed.persona.background.map(String)
          : [],
        traits: Array.isArray(parsed.persona?.traits)
          ? parsed.persona.traits.map(String)
          : [],
        interviewTips: Array.isArray(parsed.persona?.interviewTips)
          ? parsed.persona.interviewTips.map(String)
          : [],
      },
      disclaimer:
        typeof parsed.disclaimer === "string"
          ? parsed.disclaimer
          : "検索結果と推定に基づく情報のため、最新情報は公式HPをご確認ください。",
    };

    return NextResponse.json({ company, websiteUrl, data, sources });
  } catch (err) {
    console.error("Analyze error:", err);
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `サーバー側でエラーが発生しました: ${message}` },
      { status: 500 }
    );
  }
}
