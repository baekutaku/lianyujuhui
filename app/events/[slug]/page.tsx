import ContentShareButton from "@/components/share/ContentShareButton";
import { getContentShareMetadata } from "@/lib/share-metadata";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getArchiveReadClient } from "@/lib/story-event-read-cache";
import { isAdmin } from "@/lib/utils/admin-auth";
import { unlockProtectedEvent } from "@/app/events/[slug]/actions";
import { hasEventAccess } from "@/lib/utils/event-access";
import { deleteEventBundle } from "@/app/admin/actions";
import { getPhoneItemHref } from "@/lib/utils/getPhoneItemHref";
import StoryMediaSwitcher from "@/components/story/StoryMediaSwitcher";
import StorySectionReader from "@/components/story/StorySectionReader";
import StoryRelatedContent from "@/components/story/StoryRelatedContent";
import StoryRelatedQuickAccess from "@/components/story/StoryRelatedQuickAccess";

type EventPageProps = {
  params: Promise<{
    slug: string;
  }>;
  searchParams?: Promise<{
    passwordError?: string;
    sub?: string;
  }>;
};
function looksLikeHtml(value: string) {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function safeDecodeSlug(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const EVENT_SUBTYPE_LABEL_MAP: Record<string, string> = {
  birthday_baiqi: "캐릭터 생일",
  birthday_mc: "유저 생일",
  anniversary_event: "N주년",
  seasonal_event: "시즌 이벤트",
  return_event: "복귀 이벤트",
  game_event: "게임 이벤트",
  collaboration_event: "콜라보",
};

function getEventSubtypeLabel(
  subtype: string | null | undefined
) {
  if (!subtype) return "이벤트";
  return EVENT_SUBTYPE_LABEL_MAP[subtype] ?? subtype;
}

function ProtectedEventGate({
  slug,
  title,
  hint,
  showError,
}: {
  slug: string;
  title: string;
  hint?: string | null;
  showError?: boolean;
}) {
  return (
    <main>
      <section className="page-header">
        <div className="page-eyebrow">Protected Event</div>
        <h1 className="page-title">{title}</h1>
        <p className="page-desc">이 이벤트는 비밀번호가 있어야 열람할 수 있습니다.</p>
</section>

      <section className="detail-panel" style={{ maxWidth: 560, margin: "0 auto" }}>
        <div style={{ display: "grid", gap: 16 }}>
          {showError ? (
            <div className="error-box">비밀번호가 올바르지 않습니다.</div>
          ) : null}

          {hint ? (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 16,
                background: "rgba(248, 245, 251, 0.96)",
                border: "1px solid rgba(222, 213, 228, 0.72)",
                color: "var(--text-sub)",
              }}
            >
              힌트: {hint}
            </div>
          ) : null}

          <form action={unlockProtectedEvent} style={{ display: "grid", gap: 12 }}>
            <input type="hidden" name="slug" value={slug} />

            <input
              type="password"
              name="password"
              placeholder="비밀번호 입력"
              autoComplete="off"
              className="story-toolbar-search"
            />

            <button type="submit" className="primary-button">
              열람하기
            </button>
          </form>

          <Link href="/stories?tab=event" className="nav-link">
            목록으로
          </Link>
        </div>
      </section>
    </main>
  );
}

export default async function EventDetailPage({
  params,
  searchParams,
}: EventPageProps) {
  const { slug: rawSlug } = await params;
  const slug = safeDecodeSlug(rawSlug).trim();
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const admin = await isAdmin();
  let supabase = getArchiveReadClient(true);

   const sub = resolvedSearchParams.sub ?? "";

  // sub → DB subtype 매핑
  const SUB_TO_SUBTYPE: Record<string, string> = {
    birthday_character: "birthday_baiqi",
    birthday_mc: "birthday_mc",
    anniversary: "anniversary_event",
    festival: "game_event",
    seasonal: "seasonal_event",
    collab: "collaboration_event",
    return: "return_event",
  };

  const subtypeFilter = SUB_TO_SUBTYPE[sub] ?? "";

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select(
      "id, title, slug, subtype, release_year, start_date, end_date, summary, is_published, visibility, access_password_hash, access_hint"
    )
    .eq("slug", slug)
    .maybeSingle();

  if (eventError) {
    console.error("[events/[slug]] event fetch error:", eventError);
  }

  if (!event) {
    notFound();
  }

  if (!event.is_published && !admin) {
    notFound();
  }

  if (event.visibility === "private" && !admin) {
    notFound();
  }

  if (event.visibility === "protected" && !admin) {
    const allowed = await hasEventAccess(event.id, event.access_password_hash);

    if (!allowed) {
      return (
        <ProtectedEventGate
          slug={event.slug}
          title={event.title}
          hint={event.access_hint}
          showError={resolvedSearchParams.passwordError === "1"}
        />
      );
    }
  }

// 이전/다음 이벤트 목록 조회
  // subtype 파라미터가 있으면 해당 subtype만, 없으면 전체
  supabase = getArchiveReadClient(admin || event.visibility !== "public" || !event.is_published, true);

  let navEventQuery = supabase
    .from("events")
    .select("id, slug, title, start_date, release_year, created_at")
    .eq("is_published", true)
    .neq("visibility", "private")
    .order("start_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (subtypeFilter) {
    navEventQuery = navEventQuery.eq("subtype", subtypeFilter);
  }

  const { data: allSameTypeEvents } = await navEventQuery;
  const navEvents = allSameTypeEvents ?? [];
  const currentEventIndex = navEvents.findIndex((e) => e.id === event.id);
  const prevEvent = currentEventIndex > 0 ? navEvents[currentEventIndex - 1] : null;
  const nextEvent =
    currentEventIndex >= 0 && currentEventIndex < navEvents.length - 1
      ? navEvents[currentEventIndex + 1]
      : null;

  let translationQuery = supabase
    .from("translations")
    .select("id, title, body, translation_type, is_primary, is_published, created_at")
    .eq("parent_type", "event")
    .eq("parent_id", event.id)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });
  if (!admin) translationQuery = translationQuery.eq("is_published", true);
  const { data: translations, error: translationError } = await translationQuery;

  const visibleTranslations = admin
    ? (translations ?? [])
    : (translations ?? []).filter((translation) => translation.is_published);

  const { data: media } = await supabase
    .from("media_assets")
    .select("id, media_type, usage_type, url, youtube_video_id, title, is_primary, sort_order")
    .eq("parent_type", "event")
    .eq("parent_id", event.id)
    .order("is_primary", { ascending: false })
    .order("sort_order", { ascending: true });

   // StoryMediaSwitcher가 media 배열을 직접 처리

  const { data: relations, error: relationsError } = await supabase
    .from("item_relations")
    .select("id, parent_type, parent_id, child_type, child_id, relation_type")
    .eq("child_type", "event")
    .eq("child_id", event.id);

  if (relationsError) {
    console.error("[events/[slug]] relations fetch error:", relationsError);
  }

  let relatedCards: { id: string; title: string; slug: string }[] = [];
  let relatedStories: { id: string; title: string; slug: string; subtype?: string | null }[] = [];
  let relatedPhoneItems: {
    id: string;
    title: string;
    slug: string;
    subtype?: string | null;
    content_json?: any;
  }[] = [];
  let relatedEvents: { id: string; title: string; slug: string }[] = [];

  if (relations && relations.length > 0) {
    const cardIds = relations
      .filter((rel) => rel.parent_type === "card")
      .map((rel) => rel.parent_id);

    const storyIds = relations
      .filter((rel) => rel.parent_type === "story")
      .map((rel) => rel.parent_id);

    const phoneIds = relations
      .filter((rel) => rel.parent_type === "phone_item")
      .map((rel) => rel.parent_id);

    const eventIds = relations
      .filter((rel) => rel.parent_type === "event")
      .map((rel) => rel.parent_id);

    if (cardIds.length > 0) {
      const { data: cards } = await supabase
        .from("cards")
        .select("id, title, slug")
        .in("id", cardIds);

      relatedCards = cards ?? [];
    }

    if (storyIds.length > 0) {
      const { data: stories } = await supabase
        .from("stories")
        .select("id, title, slug, subtype")
        .in("id", storyIds);

      relatedStories = stories ?? [];
    }

    if (phoneIds.length > 0) {
      const { data: phoneItems } = await supabase
        .from("phone_items")
        .select("id, title, slug, subtype, character_key:content_json->>characterKey, author_key:content_json->>authorKey")
        .in("id", phoneIds);

      relatedPhoneItems = (phoneItems ?? []).map(item => ({ ...item, content_json: { characterKey: item.character_key, authorKey: item.author_key } }));
    }

    if (eventIds.length > 0) {
      const { data: events } = await supabase
        .from("events")
        .select("id, title, slug")
        .in("id", eventIds);

      relatedEvents = events ?? [];
    }
  }

  const hasConnections =
    relatedCards.length > 0 ||
    relatedStories.length > 0 ||
    relatedPhoneItems.length > 0 ||
    relatedEvents.length > 0;

  return (
    <main>
      <section
        className={`story-topbar-layout ${
          event.summary ? "event-topbar-has-summary" : ""
        }`}
      >
        <section className="detail-panel story-topbar-main-panel">
          <div className="story-topbar-main">
            <p className="page-eyebrow">Archive / Events</p>
            <h1 className="story-page-title">{event.title}</h1>



            <div className="meta-row story-top-meta">
              <span className="meta-pill">
                {getEventSubtypeLabel(event.subtype)}
              </span>

              {event.release_year ? (
                <span className="meta-pill">
                  {event.release_year}
                </span>
              ) : null}

              {event.start_date ? (
                <span className="meta-pill">
                  {event.end_date
                    ? `${event.start_date} ~ ${event.end_date}`
                    : event.start_date}
                </span>
              ) : null}
              {event.visibility === "protected" ? (
                <span className="meta-pill">비밀번호 필요</span>
              ) : null}
              {event.visibility === "private" && admin ? (
                <span className="meta-pill">비공개</span>
              ) : null}
            
{event.is_published && event.visibility === "public" ? <ContentShareButton title={event.title} /> : null}
</div>

                 <div className="story-top-actions">
              <Link
                href="/stories?tab=event"
                className="story-action-button story-action-muted"
              >
                목록으로
              </Link>

               {prevEvent ? (
                <Link
                    href={`/events/${prevEvent.slug}${sub ? `?sub=${sub}` : ""}`}
                  className="story-action-button story-action-muted"
                >
                  ← 이전 이벤트
                </Link>
              ) : (
                <span
                  className="story-action-button story-action-muted"
                  style={{ opacity: 0.45 }}
                >
                  ← 이전 이벤트
                </span>
              )}

              {nextEvent ? (
                <Link
                   href={`/events/${nextEvent.slug}${sub ? `?sub=${sub}` : ""}`}
                  className="story-action-button story-action-muted"
                >
                  다음 이벤트 →
                </Link>
              ) : (
                <span
                  className="story-action-button story-action-muted"
                  style={{ opacity: 0.45 }}
                >
                  다음 이벤트 →
                </span>
              )}
              {admin ? (
                <>
                  <Link
                    href="/admin/events/new"
                    className="story-action-button story-action-muted"
                  >
                    새 이벤트 등록
                  </Link>

                  <Link
                    href={`/admin/events/${event.slug}/edit`}
                    className="story-action-button"
                  >
                    관리자 수정
                  </Link>

                  <form action={deleteEventBundle}>
                    <input type="hidden" name="eventId" value={event.id} />
                    <button
                      type="submit"
                      className="story-action-button story-action-danger"
                    >
                      삭제
                    </button>
                  </form>
                </>
              ) : null}
            </div>
          </div>

          {event.summary ? (
            <aside className="event-topbar-summary">
              <p className="event-topbar-summary-label">SUMMARY</p>
              <p className="event-topbar-summary-text">
                {event.summary}
              </p>
            </aside>
          ) : null}

        </section>

        {hasConnections ? (
          

        <aside className="story-topbar-side">
          <div className="story-side-block">
            <h3 className="story-side-title">연결 스토리</h3>
            <div className="story-side-links">
              {relatedStories.length > 0 ? relatedStories.map((story) => (
                <Link key={story.id} href={`/stories/${story.slug}`} className="meta-pill">{story.title}</Link>
              )) : <span className="detail-text">없음</span>}
            </div>
          </div>
          <div className="story-side-block">
            <h3 className="story-side-title">연결 카드</h3>
            <div className="story-side-links">
              {relatedCards.length > 0 ? relatedCards.map((card) => (
                <Link key={card.id} href={`/cards/${card.slug}`} className="meta-pill">{card.title}</Link>
              )) : <span className="detail-text">없음</span>}
            </div>
          </div>
          <div className="story-side-block">
            <h3 className="story-side-title">연결 휴대폰</h3>
            <div className="story-side-links">
              {relatedPhoneItems.length > 0 ? relatedPhoneItems.map((item) => (
                <Link key={item.id} href={getPhoneItemHref(item)} className="meta-pill">{item.title}</Link>
              )) : <span className="detail-text">없음</span>}
            </div>
          </div>
          <div className="story-side-block">
            <h3 className="story-side-title">연결 이벤트</h3>
            <div className="story-side-links">
              {relatedEvents.length > 0 ? relatedEvents.map((relatedEvent) => (
                <Link key={relatedEvent.id} href={`/events/${relatedEvent.slug}`} className="meta-pill">{relatedEvent.title}</Link>
              )) : <span className="detail-text">없음</span>}
            </div>
          </div>
        </aside>
        ) : null}
      </section>

      <section className="story-main-grid">
        <div className="detail-panel story-media-panel">
          <StoryMediaSwitcher storyTitle={event.title} media={media ?? []} />
        </div>

        <div className="detail-panel story-translation-panel">
          <h2 className="detail-section-title">번역</h2>

          {translationError ? (
            <pre className="error-box">
              {JSON.stringify(translationError, null, 2)}
            </pre>
          ) : null}

          {!visibleTranslations || visibleTranslations.length === 0 ? (
            <div className="empty-box">등록된 번역이 없습니다.</div>
          ) : (
            <StorySectionReader resetKey={event.id}>
              <div style={{ display: "grid", gap: "20px" }}>
                {visibleTranslations.map((translation) => (
                  <section key={translation.id}>
                    {translation.title ? (
                      <h3 className="story-translation-title">{translation.title}</h3>
                    ) : null}

                    {looksLikeHtml(translation.body || "") ? (
                      <div
                        className="translation-body rich-content"
                        dangerouslySetInnerHTML={{ __html: translation.body || "" }}
                      />
                    ) : (
                      <div
                        className="translation-body rich-content"
                        style={{ whiteSpace: "pre-wrap" }}
                      >
                        {translation.body || ""}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </StorySectionReader>
          )}
        </div>
      </section>
    

      <div
        id="story-related-content-anchor"
        className="story-related-bottom-anchor"
      >
        <StoryRelatedContent
        stories={relatedStories.map((item) => ({
          id: item.id,
          title: item.title,
          href: `/stories/${item.slug}`,
        }))}
        cards={relatedCards.map((item) => ({
          id: item.id,
          title: item.title,
          href: `/cards/${item.slug}`,
        }))}
        phoneItems={relatedPhoneItems.map((item) => ({
          id: item.id,
          title: item.title,
          href: getPhoneItemHref(item),
        }))}
        events={relatedEvents.map((item) => ({
          id: item.id,
          title: item.title,
          href: `/events/${item.slug}`,
        }))}
      />
      </div>
      <StoryRelatedQuickAccess
        stories={relatedStories.map((item) => ({
          id: item.id,
          title: item.title,
          href: `/stories/${item.slug}`,
        }))}
        cards={relatedCards.map((item) => ({
          id: item.id,
          title: item.title,
          href: `/cards/${item.slug}`,
        }))}
        phoneItems={relatedPhoneItems.map((item) => ({
          id: item.id,
          title: item.title,
          href: getPhoneItemHref(item),
        }))}
        events={relatedEvents.map((item) => ({
          id: item.id,
          title: item.title,
          href: `/events/${item.slug}`,
        }))}
      />
    </main>
  );
}


export async function generateMetadata({ params }: {
  params: Promise<{ slug: string }>;
}) {
  return getContentShareMetadata("event", await params);
}
