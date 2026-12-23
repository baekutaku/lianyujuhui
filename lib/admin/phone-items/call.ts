import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import {
  parseMessageBulk,
  parseMomentBulk,
} from "@/lib/admin/phoneBulkParsers";

function toEmbedUrl(raw: string) {
  const value = raw.trim();
  if (!value) return "";

  if (value.includes("/embed/")) return value;

  const watchMatch = value.match(/[?&]v=([^&]+)/);
  if (watchMatch?.[1]) {
    return `https://www.youtube.com/embed/${watchMatch[1]}`;
  }

  const shortMatch = value.match(/youtu\.be\/([^?&/]+)/);
  if (shortMatch?.[1]) {
    return `https://www.youtube.com/embed/${shortMatch[1]}`;
  }

  const shortsMatch = value.match(/youtube\.com\/shorts\/([^?&/]+)/);
  if (shortsMatch?.[1]) {
    return `https://www.youtube.com/embed/${shortsMatch[1]}`;
  }

  return value;
}

function parseJsonField<T>(value: string, fieldName: string, fallback: T): T {
  const trimmed = value.trim();
  if (!trimmed) return fallback;

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`${fieldName} JSON이 올바르지 않습니다.`);
  }
}

function revalidatePhoneItemPaths(rawSlug: string) {
  const safeSlug = encodeURIComponent(rawSlug || "item");

  revalidatePath("/admin/phone-items");
  updateTag("home-public-v1");
  updateTag("phone-public-v1");
  revalidatePath("/phone-items");
  revalidatePath(`/admin/phone-items/${safeSlug}/edit`);
}

async function updateCallPhoneItem(params: {
  phoneItemId: string;
  rawSlug: string;
  title: string;
  subtype: string;
  summary: string;
  isPublished: boolean;
  formData: FormData;
}) {
  const characterKey = String(params.formData.get("character_key") || "").trim();
  const characterName = String(params.formData.get("character_name") || "").trim();
  const avatarUrl = String(params.formData.get("avatar_url") || "").trim();
  const coverImage = String(params.formData.get("cover_image") || "").trim();
   const youtubeUrlCn = String(params.formData.get("youtube_url_cn") || "").trim();
  const youtubeUrlKr = String(params.formData.get("youtube_url_kr") || "").trim();
  const body = String(params.formData.get("body") || "").trim();
  const levelRaw = String(params.formData.get("level") || "").trim();
  const level = levelRaw ? Number(levelRaw) : null;

  const { error } = await supabase
    .from("phone_items")
    .update({
      title: params.title,
      slug: params.rawSlug || null,
      subtype: params.subtype,
      summary: params.summary || body.slice(0, 60),
      is_published: params.isPublished,
      embed_url: toEmbedUrl(youtubeUrlCn) || toEmbedUrl(youtubeUrlKr) || null,
      content_json: {
        characterKey,
        characterName,
        avatarUrl,
        level,
        coverImage,
        body,
        youtubeUrlCn: toEmbedUrl(youtubeUrlCn) || null,
        youtubeUrlKr: toEmbedUrl(youtubeUrlKr) || null,
      },
    })
    .eq("id", params.phoneItemId);

  if (error) throw new Error(error.message);
}

async function updateArticlePhoneItem(params: {
  phoneItemId: string;
  rawSlug: string;
  title: string;
  subtype: string;
  summary: string;
  isPublished: boolean;
  formData: FormData;
}) {
  const preview = String(params.formData.get("preview") || "").trim();
  const iconUrl = String(params.formData.get("icon_url") || "").trim();
  const imageUrl = String(params.formData.get("image_url") || "").trim();
  const sourceName = String(params.formData.get("source_name") || "").trim();
  const author = String(params.formData.get("author") || "").trim();
  const body = String(params.formData.get("body") || "").trim();

  const { error } = await supabase
    .from("phone_items")
    .update({
      title: params.title,
      slug: params.rawSlug || null,
      subtype: params.subtype,
      preview_text: preview,
      summary: params.summary || preview,
      is_published: params.isPublished,
      content_json: {
        preview,
        iconUrl,
        imageUrl,
        sourceName,
        author,
        body,
      },
    })
    .eq("id", params.phoneItemId);

  if (error) throw new Error(error.message);
}

async function updateMessagePhoneItem(params: {
  phoneItemId: string;
  rawSlug: string;
  title: string;
  isPublished: boolean;
  formData: FormData;
}) {
  const preview = String(params.formData.get("preview") || "").trim();
  const threadKey = String(params.formData.get("thread_key") || "").trim();
  const characterKey = String(params.formData.get("character_key") || "").trim();
  const characterName = String(params.formData.get("character_name") || "").trim();
  const avatarUrl = String(params.formData.get("avatar_url") || "").trim();
  const levelRaw = String(params.formData.get("level") || "").trim();
  const level = levelRaw ? Number(levelRaw) : null;

  const historyCategory =
    String(params.formData.get("history_category") || "").trim() || "daily";
  const historySummary =
    String(params.formData.get("history_summary") || "").trim();
  const historySource =
    String(params.formData.get("history_source") || "").trim();

  const raw = String(params.formData.get("message_bulk_raw") || "").trim();
  const entriesJson = String(params.formData.get("entries_json") || "").trim();
  const editorEntriesJson = String(
    params.formData.get("editor_entries_json") || ""
  ).trim();

  const categoryLabelMap: Record<string, string> = {
    daily: "일상",
    companion: "동반",
    card_story: "카드",
    main_story: "메인스토리",
  };

  const entries = entriesJson
    ? parseJsonField<unknown[]>(entriesJson, "entries_json", [])
    : raw
      ? parseMessageBulk(raw)
      : [];

  const editorEntries = editorEntriesJson
    ? parseJsonField<unknown[]>(
        editorEntriesJson,
        "editor_entries_json",
        entries
      )
    : entries;

  const finalThreadKey = threadKey || params.rawSlug || "message-thread";
  const finalSlug = params.rawSlug || finalThreadKey;

  const { error } = await supabase
    .from("phone_items")
    .update({
      title: params.title || preview,
      slug: finalSlug,
      subtype: "message",
      preview_text: preview,
      summary: historySummary || preview,
      is_published: params.isPublished,
      content_json: {
        threadKey: finalThreadKey,
        characterKey,
        characterName,
        avatarUrl,
        level,
        historyCategory,
        historyCategoryLabel: categoryLabelMap[historyCategory] || "일상",
        historySummary,
        historySource,
        preview,
        entries,
        editorEntries,
      },
    })
    .eq("id", params.phoneItemId);

  if (error) throw new Error(error.message);
}

async function updateMomentPhoneItem(params: {
  phoneItemId: string;
  rawSlug: string;
  isPublished: boolean;
  formData: FormData;
}) {
  const raw = String(params.formData.get("moment_bulk_raw") || "").trim();
  const posts = parseMomentBulk(raw);

  if (posts.length === 0) {
    throw new Error("모멘트 내용이 없습니다.");
  }

  const first = posts[0];

  const { error } = await supabase
    .from("phone_items")
    .update({
      title: `${first.authorName} 모멘트`,
      slug: params.rawSlug || null,
      subtype: "moment",
      preview_text: first.body.slice(0, 60),
      summary: first.body.slice(0, 60),
      is_published: params.isPublished,
      content_json: {
        characterKey: first.characterKey,
        authorName: first.authorName,
        authorAvatar: first.authorAvatar,
        authorLevel: first.authorLevel,
        posts,
      },
    })
    .eq("id", params.phoneItemId);

  if (error) throw new Error(error.message);
}

export async function updatePhoneItemAction(formData: FormData) {
  const rawSlug = String(formData.get("slug") || "").trim();
  const safeSlug = encodeURIComponent(rawSlug || "item");

  try {
    const phoneItemId = String(formData.get("phoneItemId") || "").trim();
    const title = String(formData.get("title") || "").trim();
    const subtype = String(formData.get("subtype") || "").trim();
    const isPublished = formData.get("is_published") === "on";
    const summary = String(formData.get("summary") || "").trim();

    if (!phoneItemId) {
      throw new Error("phoneItemId가 없습니다.");
    }

    if (subtype === "call" || subtype === "video_call") {
      await updateCallPhoneItem({
        phoneItemId,
        rawSlug,
        title,
        subtype,
        summary,
        isPublished,
        formData,
      });
    } else if (subtype === "article") {
      await updateArticlePhoneItem({
        phoneItemId,
        rawSlug,
        title,
        subtype,
        summary,
        isPublished,
        formData,
      });
    } else if (subtype === "message") {
      await updateMessagePhoneItem({
        phoneItemId,
        rawSlug,
        title,
        isPublished,
        formData,
      });
    } else if (subtype === "moment") {
      await updateMomentPhoneItem({
        phoneItemId,
        rawSlug,
        isPublished,
        formData,
      });
    } else {
      throw new Error("지원하지 않는 subtype입니다.");
    }

    revalidatePhoneItemPaths(rawSlug);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";

    redirect(
      `/admin/phone-items/${safeSlug}/edit?error=${encodeURIComponent(message)}`
    );
  }

  redirect("/admin/phone-items");
}

export async function deletePhoneItemAction(formData: FormData) {
  const phoneItemId = String(formData.get("phoneItemId") ?? "").trim();

  if (!phoneItemId) {
    throw new Error("phoneItemId가 없습니다.");
  }

  const { error: relationError } = await supabase
    .from("item_relations")
    .delete()
    .or(`parent_id.eq.${phoneItemId},child_id.eq.${phoneItemId}`);

  if (relationError) {
    throw new Error(`item_relations 삭제 실패: ${relationError.message}`);
  }

  const { error: translationError } = await supabase
    .from("translations")
    .delete()
    .eq("parent_type", "phone_item")
    .eq("parent_id", phoneItemId);

  if (translationError) {
    throw new Error(`translations 삭제 실패: ${translationError.message}`);
  }

  const { error: mediaError } = await supabase
    .from("media_assets")
    .delete()
    .eq("parent_type", "phone_item")
    .eq("parent_id", phoneItemId);

  if (mediaError) {
    throw new Error(`media_assets 삭제 실패: ${mediaError.message}`);
  }

  const { error: phoneItemError } = await supabase
    .from("phone_items")
    .delete()
    .eq("id", phoneItemId);

  if (phoneItemError) {
    throw new Error(`phone_items 삭제 실패: ${phoneItemError.message}`);
  }

  revalidatePath("/admin/phone-items");
  updateTag("home-public-v1");
  updateTag("phone-public-v1");
  revalidatePath("/phone-items");
  redirect("/admin/phone-items");
}