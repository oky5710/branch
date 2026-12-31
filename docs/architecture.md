# 프로젝트 구조

Branch는 Next.js 16 App Router, React 19, TypeScript로 만든 개인 창작 공간이다. Next.js 서버 컴포넌트에서 Prisma 6으로 PostgreSQL을 조회한다. 브라우저에 DB 연결 정보를 전달하지 않는다.

## 요청 흐름

1. 독자가 홈 또는 글 주소를 요청한다. 두 페이지 모두 `force-dynamic`으로 요청마다 렌더링한다.
2. [조회 모듈](../src/lib/posts.ts)이 발행 시각을 확인하고 공개 가능한 글을 조회한다.
3. 홈은 본문을 제외한 목록을 반환한다. 상세 페이지는 기존 Markdown과 편집기 HTML을 지원하며 허용된 태그로 렌더링하고 제목과 요약으로 메타데이터를 만든다. React의 `cache`로 같은 요청에서 메타데이터와 본문 조회 결과를 공유한다.

## 파일 안내

| 경로 | 역할 |
| --- | --- |
| [src/app/layout.tsx](../src/app/layout.tsx) | 공통 헤더, 푸터, 기본 메타데이터 |
| [src/app/globals.css](../src/app/globals.css) | 목록과 본문 스타일, 모바일 레이아웃 |
| [src/app/page.tsx](../src/app/page.tsx) | 홈과 글 목록 |
| [src/app/posts/[slug]/page.tsx](../src/app/posts/%5Bslug%5D/page.tsx) | 상세 페이지와 404 처리 |
| [prisma/schema.prisma](../prisma/schema.prisma) | DB 모델 |
| [prisma/migrations](../prisma/migrations) | 스키마 변경 이력 |
| [prisma/seed.mjs](../prisma/seed.mjs) | content/posts의 Markdown을 DB에 추가 |
| [public](../public) | 공개 정적 파일 |
| [tests/posts.test.mjs](../tests/posts.test.mjs) | HTTP와 DB 통합 테스트 |

## Post 모델

| 필드 | 용도 |
| --- | --- |
| id | Prisma가 생성하는 CUID 기본 키 |
| slug | 주소에 사용하는 고유 문자열 |
| title, category, summary | 제목, 분류, 요약 |
| content | Markdown 본문 |
| publishedAt | 시간대가 포함된 발행 시각. 빈 값 허용. 조회용 인덱스 적용 |
| createdAt, updatedAt | 생성 시각과 Prisma에서 관리하는 수정 시각 |

Post.category에는 글의 분류명을, Category에는 편집기에서 재사용하는 이름을 저장한다. Post.authorId와 Image.ownerId는 Member를 참조한다. MemberSession은 회원 세션의 해시와 만료 시각을 저장한다. 로컬 DB 데이터는 `.local/pgdata`, 연결 정보는 `.env`에 저장하며 둘 다 Git에서 제외한다. 새 환경에서는 [설치 안내](../README.md)를 따른다.
