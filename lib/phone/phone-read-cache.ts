import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

function makeClient(live: boolean) {
  const phoneFetch: typeof fetch = (input, init) => {
    const request = input instanceof Request ? input : null;

    const method = (
      init?.method ?? request?.method ?? "GET"
    ).toUpperCase();

    const target = new URL(
      request ? request.url : String(input)
    );

    const p = target.searchParams;

    const subtype = (
      p.get("subtype") ?? ""
    ).replace(/"/g, "");

    const selection = p.get("select") ?? "";

    const allowed = [
      "eq.message",
      "eq.moment",
      "eq.article",
      "eq.call",
      "eq.video_call",
      "in.(call,video_call)",
      "in.(video_call,call)",
    ].includes(subtype);

    if (
      !live &&
      method === "GET" &&
      target.origin === new URL(url).origin &&
      target.pathname.endsWith("/rest/v1/phone_items") &&
      p.get("is_published") === "eq.true" &&
      selection &&
      !selection.includes("*") &&
      allowed
    ) {
      return fetch(input, {
        ...init,
        cache: "force-cache",
        next: {
          revalidate: 300,
          tags: ["phone-public-v1"],
        },
      });
    }

    return fetch(input, {
      ...init,
      cache: "no-store",
    });
  };

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: phoneFetch,
    },
  });
}

const livePhone = makeClient(true);
const publicPhone = makeClient(false);

export function getPhoneReadClient(admin: boolean) {
  return admin ? livePhone : publicPhone;
}

const fields = {
  message: [
    "characterKey",
    "characterName",
    "avatarUrl",
    "level",
    "preview",
    "historySummary"
  ],
  call: [
    "characterKey",
    "characterName",
    "avatarUrl",
    "level"
  ],
  article: [
    "sourceName",
    "sourceSlug",
    "iconUrl",
    "imageUrl"
  ],
} as const;

type SummaryKind = keyof typeof fields;

export async function readPhoneSummary(
  client: ReturnType<typeof getPhoneReadClient>,
  kind: SummaryKind
) {
  const columns =
    "id,title,slug,created_at,release_year,release_date,subtype,is_published,preview_text";

  const names = fields[kind];

  const select = [
    columns,
    ...names.map(
      name => "j_" + name + ":content_json->" + name
    )
  ].join(",");

  const query = (selection: string) => {
    const q = client
      .from("phone_items")
      .select(selection)
      .eq("is_published", true);

    return (
      kind === "call"
        ? q.in("subtype", ["call", "video_call"])
        : q.eq("subtype", kind)
    ).order("created_at", { ascending: false });
  };

  const result = await query(select);

  if (result.error) {
    return await query(columns + ",content_json");
  }

  const data = (result.data as any[] | null)?.map(row => ({
    ...row,
    content_json: Object.fromEntries(
      names.map(name => [name, row["j_" + name]])
    ),
  })) ?? null;

  return { data, error: null };
}
