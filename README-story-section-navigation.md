# 연모고 동창회 - 본문 구간 이동 기능

첨부된 `.vercel.zip`의 `app/`, `components/` 구조를 기준으로 수정한 파일입니다. 새 폴더.zip은 다른 코드 구조이므로 이 패치에 포함하지 않았습니다.

## 적용

1. 실제 Next.js 프로젝트 루트(내부에 `app/`, `components/`가 있는 폴더)를 확인합니다.
2. 기존 변경 사항을 Git으로 백업합니다.
3. 패치 ZIP을 프로젝트 루트에 압축 해제하여 같은 경로의 파일을 덮어씁니다.
4. `npm run build`로 로컬 빌드를 확인한 뒤 커밋/배포합니다.

```powershell
# 예시: 현재 위치가 프로젝트 루트일 때
Expand-Archive -LiteralPath "C:\다운로드\story-section-navigation-patch.zip" -DestinationPath . -Force
npm run build
git status
```

## 사용 방법

- 관리자 > 스토리/이벤트 새 글 또는 수정 > 번역 본문 SmartEditor에서 원하는 지점에 커서를 둡니다.
- `+ 구간 제목 삽입`을 눌러 `1장`, `2장` 같은 제목을 삽입합니다.
- 삽입된 제목은 본문에서 자유롭게 변경 가능합니다. 저장하면 읽기 화면 상단에 목차가 자동으로 생성됩니다.
- 기존 본문에 있는 HTML `h2`, `h3`, `h4` 제목 및 이벤트의 개별 번역 제목도 목차로 인식합니다.
- 인식된 구간이 2개 이상일 때만 목차를 표시합니다.
- 목차를 펼쳐 이동하거나 ↑ ↓ 버튼으로 앞/뒤 구간에 이동할 수 있습니다. 독립된 오른쪽 번역 영역만 스크롤합니다.
- 펼친 목록은 본문 위에 자리를 차지하여 글을 덮지 않으며, 화면 너비 767px 이하에서는 메뉴를 숨깁니다.
- DB 스키마 변경이 필요하지 않습니다.

## 포함된 파일

- `components/story/StorySectionReader.tsx` (신규)
- `app/styles/story-section-nav.css` (신규)
- `components/story/StoryTranslationSwitcher.tsx`
- `app/events/[slug]/page.tsx`
- `components/editor/SmartEditor.tsx`
- `components/admin/stories/StoryTranslationFields.tsx`
- `app/admin/events/new/page.tsx`
- `app/admin/events/[slug]/edit/page.tsx`
- `app/layout.tsx`

참고: TypeScript/TSX 구문 검사는 통과했으나, 전체 패키지/런타임/DB 연결이 포함된 프로젝트 환경에서의 Next.js 프로덕션 빌드는 이 패치 환경에서 수행할 수 없었습니다. 배포 전에 반드시 `npm run build`를 실행하세요.
