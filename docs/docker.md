# Linux에서 Branch 실행

Docker Engine과 Compose v2, OpenSSL이 설치된 서버에서 실행한다. 서버에서 직접 빌드하므로 Mac의 Node 모듈이나 PostgreSQL 데이터 디렉터리를 복사할 필요가 없다.

## 설치

배포 압축 파일을 서버에 올렸다면 다음처럼 푼다. 저장소를 그대로 사용하는 경우 프로젝트 루트에서 초기화부터 진행한다.

```sh
mkdir -p ~/branch
tar -xzf branch-linux.tar.gz -C ~/branch
cd ~/branch
```

초기화는 서버별로 한 번 실행한다. 이미 있는 비밀번호 파일은 유지한다.

```sh
sh docker-init.sh
docker compose --env-file .env.docker up -d --build --wait
docker compose --env-file .env.docker ps
```

앱 시작 시 Prisma가 누락된 마이그레이션을 적용한다. 새 볼륨에는 글이 없고 기본 카테고리는 일상이다. .env.docker의 BRANCH_ADMIN_PASSWORD로 /admin에 로그인한다. BRANCH_PORT로 호스트 포트를 바꿀 수 있다. 기존 DB 볼륨이 있다면 BRANCH_DB_PASSWORD를 임의로 변경하지 않는다.

## 접속

기본 주소는 서버 내부의 http://127.0.0.1:3000 이다. Mac에서 아래 명령의 USER와 SERVER를 바꿔 실행한 후 http://localhost:13000/admin 을 연다.

```sh
ssh -N -L 13000:127.0.0.1:3000 USER@SERVER
```

도메인을 쓰려면 서버의 HTTPS 리버스 프록시를 127.0.0.1:3000에 연결하고 원래 Host 헤더를 유지한다. 예를 들어 호스트에 설치한 Caddy의 Caddyfile에 실제 도메인으로 설정한다.

```caddyfile
journal.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

## 운영

같은 디렉터리에서 실행해야 기본 Compose 프로젝트와 pgdata 볼륨 이름이 유지된다. 업데이트 전 DB를 백업하고 .env.docker도 별도 보관한다.

```sh
umask 077
docker compose --env-file .env.docker exec -T db pg_dump -U branch -Fc branch > "branch-$(date +%Y%m%d-%H%M%S).dump"
```

새 소스를 덮어쓴 뒤 다시 빌드한다.

```sh
docker compose --env-file .env.docker up -d --build --wait
docker compose --env-file .env.docker logs --tail=60 app
```

중지할 때는 `docker compose --env-file .env.docker down`을 사용한다. -v 옵션은 DB 볼륨까지 삭제한다.
