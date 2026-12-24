import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({});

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
公開されている採用情報・企業情報・一般的な転職/就活の選考傾向をもとに、以下を日本語で整理してください。
※断定できない選考通過者像は「傾向・推定」として表現し、架空の具体人物や確定数値は捏造しないでください。

- summary: 事業概要（1〜2文）
- roles: 主な募集職種（最大8件）
- locations: 主な勤務地・働き方（最大6件）
- persona:
  - background: 選考通過者に多いバックグラウンド・経験（3〜5件）
  - traits: 重視されやすいカルチャー・マインド（3〜5件）
  - interviewTips: 面接で見られやすいポイント・対策（3〜5件）
- disclaimer: データ鮮度や推定が含まれる旨の短い注記
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        // tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            roles: { type: Type.ARRAY, items: { type: Type.STRING } },
            locations: { type: Type.ARRAY, items: { type: Type.STRING } },
            persona: {
              type: Type.OBJECT,
              properties: {
                background: { type: Type.ARRAY, items: { type: Type.STRING } },
                traits: { type: Type.ARRAY, items: { type: Type.STRING } },
                interviewTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ["background", "traits", "interviewTips"],
            },
            disclaimer: { type: Type.STRING },
          },
          required: ["summary", "roles", "locations", "persona", "disclaimer"],
        },
      },
    });

    const text = response.text;
    if (!text) {
      return NextResponse.json(
        { error: "分析結果を取得できませんでした。" },
        { status: 502 }
      );
    }

    const data = JSON.parse(text);
    const chunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => c.web)
      .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri));

    return NextResponse.json({ company, data, sources });
  } catch (err) {
    console.error("Analyze error:", err);
    return NextResponse.json(
      { error: "サーバー側でエラーが発生しました。" },
      { status: 500 }
    );
  }
}
