# branch

Next.js App Router와 Prisma, PostgreSQL을 사용하는 개인 창작 공간입니다. 목록과 상세 페이지는 요청마다 DB를 조회합니다.

## 빠른 실행

이미 설정한 프로젝트 폴더에서 PostgreSQL이 실행 중이면 다음 명령만 입력하세요.

```sh
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 엽니다. 개발 서버는 터미널에서 `Ctrl+C`로 종료합니다.

이 프로젝트의 `.local/pgdata`에 PostgreSQL 16을 초기화한 Mac에서는 재부팅 후 **먼저** `npm run db:start`를 실행하세요. 전용 DB는 55432 포트를 사용하며 `npm run db:stop`으로 종료합니다. 새로 복제한 저장소에는 이 DB가 포함되지 않습니다.

## 처음 실행하는 경우

Node.js 22.13 이상(22.x) 또는 24.x, npm, PostgreSQL을 준비하세요.

### 1. 저장소 복제 및 설치

```sh
git clone https://github.com/oky5710/branch.git
cd branch
npm ci
cp .env.example .env
```

### 2. 데이터베이스 연결

실행 중인 PostgreSQL에 빈 데이터베이스를 만드세요. 로컬 기본 포트에서 현재 사용자에게 DB 생성 권한이 있다면 `createdb branch`를 사용하면 됩니다.

`.env`의 `DATABASE_URL`을 실제 사용자명, 비밀번호, 포트, DB 이름에 맞게 수정하세요. 아래는 기본 포트 5432를 쓰는 예시입니다.

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/branch"
```

### 3. 테이블 생성 및 서버 실행

```sh
npm run db:migrate
npm run db:seed  # 예시 글이 필요할 때만 실행
npm run dev
```

[홈](http://localhost:3000)에서 글 목록을 확인하세요. 예시 글을 추가하지 않았다면 빈 목록이 표시됩니다.

## 개발 명령어

| 명령어 | 용도 |
| --- | --- |
| `npm run db:studio` | Prisma Studio에서 글 조회 및 편집 |
| `npm run lint` | ESLint 검사 |
| `npm test` | 프로덕션 빌드 및 로컬 PostgreSQL 통합 테스트 |
| `npm run build && npm start` | 프로덕션 빌드 후 서버 실행 |

## 문서

- [Linux 서버 Docker Compose 배포](docs/docker.md)

- [프로젝트 구조와 데이터 모델](docs/architecture.md)
- [글 작성, 이미지와 공개 범위](docs/features.md)
- [통합 테스트 실행 방법](docs/testing.md)

## 글과 이미지

홈 하단 **관리자 로그인** 또는 [관리자 화면](http://localhost:3000/admin)에서 로그인하고 **새 글**을 선택하세요. 처음 설정할 때는 `openssl rand -hex 24`로 만든 값을 .env의 ADMIN_PASSWORD에 넣고 서버를 재시작하세요. 24자 미만이면 관리 기능이 비활성화됩니다. 배포 환경에서는 HTTPS를 사용하세요.

글 주소를 비우면 자동으로 생성됩니다. 저장 후 주소는 고정됩니다. 예약 발행 시각 지정 등은 `npm run db:studio`로 Prisma Studio를 열어 처리할 수 있습니다. slug는 영문 소문자, 숫자, 하이픈으로 고유하게 지정하세요. title, category, summary, content를 입력하고 publishedAt을 비워두면 초안으로 저장합니다. 발행 시각이 지나면 공개되며 날짜는 한국 시간으로 표시합니다.

관리자 편집기에서는 표와 사진을 본문에서 바로 편집합니다. 초기 데이터의 Markdown도 지원합니다. public/photo.jpg를 넣고 본문에 다음처럼 작성하세요.

```md
![사진 설명](/photo.jpg)
```

외부 이미지의 HTTPS 주소도 사용할 수 있습니다. public 파일은 배포에 포함해야 합니다. 편집기에서 **사진 첨부**를 누르거나 사진을 붙여넣으면 PostgreSQL에 저장됩니다.

content/posts의 Markdown은 초기 데이터입니다. npm run db:seed는 새 slug만 추가하며 기존 DB 글은 변경하지 않습니다.

DB 구조는 prisma/schema.prisma에, 조회 코드는 src/lib/posts.ts에 있습니다. 배포 전 npm run lint와 npm run build로 확인하세요.
