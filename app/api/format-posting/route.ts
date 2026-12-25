import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const MAX_TEXT_LENGTH = 8000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    const company = typeof body?.company === "string" ? body.company.trim() : "";

    if (!rawText) {
      return NextResponse.json(
        { error: "整形したいテキストを入力してください。" },
        { status: 400 }
      );
    }

    if (rawText.length > MAX_TEXT_LENGTH) {
      return NextResponse.json(
        { error: `テキストが長すぎます（${MAX_TEXT_LENGTH}文字以内で入力してください）。` },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY が設定されていません。" },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = [
      "あなたは採用リサーチの補助AIです。以下の求人媒体・メモの貼り付けテキストから、公開情報だけを整理してJSONで返してください。",
      "個人の氏名・直通メール・非公開の連絡先は推測せず、公開窓口や部署名レベルに留めてください。",
      company ? `対象企業名の目安: ${company}` : "",
      "出力スキーマ:",
      '{ "companyName": string, "websiteUrl": string, "contactMemo": string, "roles": string[], "locations": string[], "summary": string }',
      "---",
      rawText,
    ]
      .filter(Boolean)
      .join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const text = response.text ?? "{}";
    const parsed = JSON.parse(text);

    const rawUrl = typeof parsed.websiteUrl === "string" ? parsed.websiteUrl.trim() : "";
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : "";

    return NextResponse.json({
      companyName: typeof parsed.companyName === "string" ? parsed.companyName : company,
      websiteUrl: safeUrl,
      contactMemo: typeof parsed.contactMemo === "string" ? parsed.contactMemo : "",
      roles: Array.isArray(parsed.roles) ? parsed.roles.map(String) : [],
      locations: Array.isArray(parsed.locations) ? parsed.locations.map(String) : [],
      summary: typeof parsed.summary === "string" ? parsed.summary : "",
    });
  } catch {
    return NextResponse.json(
      { error: "テキストの整形中にエラーが発生しました。" },
      { status: 500 }
    );
  }
}
