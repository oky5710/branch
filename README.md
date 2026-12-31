# branch

Next.js App Router와 Prisma, PostgreSQL을 사용하는 개인 창작 공간입니다. 목록과 상세 페이지는 요청마다 DB를 조회합니다.

## 문서

- [프로젝트 구조와 데이터 모델](docs/architecture.md)
- [글 작성, 이미지와 공개 범위](docs/features.md)
- [통합 테스트 실행 방법](docs/testing.md)

## 실행

Node.js 22.13 이상(22.x) 또는 24.x와 PostgreSQL을 사용합니다. 새 환경에서는 빈 PostgreSQL DB를 준비하고 .env.example을 .env로 복사한 뒤 DATABASE_URL을 실제 접속 정보로 변경하세요.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

[홈](http://localhost:3000)을 엽니다. 이 Mac에는 .local/pgdata에 전용 PostgreSQL 16이 초기화되어 있습니다. 재부팅 후에는 npm run db:start로 시작하고 npm run db:stop으로 종료합니다. DB 데이터와 .env는 Git에서 제외됩니다. 운영 환경에서는 별도 DB를 연결하고 마이그레이션을 적용하세요.

## 글과 이미지

npm run db:studio로 Prisma Studio를 열고 Post에서 글을 추가하거나 편집합니다. slug는 영문 소문자, 숫자, 하이픈으로 고유하게 지정하세요. title, category, summary, content를 입력하고 publishedAt을 비워두면 초안으로 저장합니다. 발행 시각이 지나면 공개되며 날짜는 한국 시간으로 표시합니다.

content는 Markdown입니다. public/photo.jpg를 넣고 본문에 다음처럼 작성하세요.

```md
![사진 설명](/photo.jpg)
```

외부 이미지의 HTTPS 주소도 사용할 수 있습니다. public 파일은 배포에 포함해야 합니다. 사이트 내 파일 업로드 기능은 아직 없습니다.

content/posts의 Markdown은 초기 데이터입니다. npm run db:seed는 새 slug만 추가하며 기존 DB 글은 변경하지 않습니다.

DB 구조는 prisma/schema.prisma에, 조회 코드는 src/lib/posts.ts에 있습니다. 배포 전 npm run lint와 npm run build로 확인하세요.
