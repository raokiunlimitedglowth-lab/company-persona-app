export type PersonaListItem = {
  id: string;
  companyName: string;
  websiteUrl: string;
  contactMemo: string;
  postingNote: string;
  summary: string;
  roles: string[];
  locations: string[];
  personaSummary: string;
  createdAt: string;
};

const STORAGE_KEY = "company_persona_list_v1";

export function loadPersonaList(): PersonaListItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersonaList(items: PersonaListItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ストレージ上限などの場合は無視
  }
}

function escapeCsv(value: string | undefined): string {
  const safe = (value ?? "").replace(/"/g, '""');
  return `"${safe}"`;
}

export function downloadPersonasCsv(items: PersonaListItem[]): void {
  if (items.length === 0) return;

  const header = [
    "企業名",
    "公式サイトURL",
    "窓口・社内メモ",
    "媒体整形メモ",
    "主な募集職種",
    "主な勤務地・働き方",
    "企業概要",
    "ペルソナ要約",
    "分析日時",
  ];

  const rows = items.map((item) => [
    escapeCsv(item.companyName),
    escapeCsv(item.websiteUrl),
    escapeCsv(item.contactMemo),
    escapeCsv(item.postingNote),
    escapeCsv(item.roles.join(" / ")),
    escapeCsv(item.locations.join(" / ")),
    escapeCsv(item.summary),
    escapeCsv(item.personaSummary),
    escapeCsv(item.createdAt),
  ]);

  const csv =
    "\uFEFF" +
    [header.map(escapeCsv).join(","), ...rows.map((r) => r.join(","))].join(
      "\r\n"
    );

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const today = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `company-persona-list_${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
