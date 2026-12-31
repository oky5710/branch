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

## Docker에서 실행하는 Caddy

운영 서버의 기존 외부 네트워크는 `web`이다. 앱은 기본 네트워크와 프록시 네트워크를 함께 사용하며 DB는 기본 네트워크만 사용한다. 다른 프로젝트의 db 서비스와 이름이 겹치지 않도록 Compose v2의 프로젝트별 DB 컨테이너 이름을 사용한다.

신규 설치 시 docker-init.sh는 독립 네트워크를 설정한다. 기존 Caddy와 연결하려면 .env.docker에 다음 두 값을 설정하고 앱을 다시 생성한다.

```dotenv
BRANCH_PROXY_NETWORK=web
BRANCH_PROXY_EXTERNAL=true
```

두 값이 없는 기존 환경에서는 위 운영 설정이 기본이다. Caddy 없이 설치한 기존 환경에서는 BRANCH_PROXY_NETWORK를 branch_proxy로, BRANCH_PROXY_EXTERNAL을 false로 지정한다. 운영 Caddy의 대상은 `branch-app-1:3000`이다.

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

## main 푸시 자동 배포

이 구성은 /srv/sites/branch에 Git으로 설치된 Ubuntu 서버에서 사용한다. GitHub Actions가 main 푸시 또는 수동 실행 시 SSH로 배포를 요청한다. 서버가 GitHub의 최신 main을 한 번 가져오며 대기 중에는 조회하지 않는다. 여러 번 연속 푸시하면 중간 버전을 건너뛸 수 있다.

### 최초 설정

1. GitHub Actions 저장소 시크릿 BRANCH_DEPLOY_KEY에는 ops/branch-deploy.pub와 짝인 OpenSSH 개인키를 등록한다. BRANCH_KNOWN_HOST에는 서버의 신뢰할 수 있는 known_hosts 한 줄을 등록한다. 형식은 IPv4 주소, ssh-ed25519, 호스트 공개키 순이다. 개인키는 저장소에 넣지 않는다.
2. 운영 DB를 백업한다. root 터미널에서 아래 명령을 실행한다.

```sh
cd /srv/sites/branch
git pull --ff-only origin main
bash ops/install.sh
journalctl -u branch-deploy.service -f
```

설치 시 최초 배포를 시작한다. 로그 확인은 Ctrl+C로 마친다. 기존 .env.docker와 branch_pgdata를 그대로 유지한다. 이후 main에 푸시하면 별도의 서버 명령이 필요 없다. ops의 시스템 서비스나 스크립트를 변경했다면 검토 후 설치 명령을 다시 실행한다.

### 운영 점검

- 서버는 22번 포트에서 Actions 러너의 SSH 연결과 강제 명령을 지정한 root 공개키 로그인을 허용해야 한다. 설치한 키는 임의의 셸 명령이나 포트 포워딩에 사용할 수 없다. main 변경은 운영 서버에서 실행되므로 저장소 쓰기 권한과 브랜치 보호 설정을 관리한다.
- 빌드 전에 실행 중인 앱의 이미지에 복구용 태그를 붙인다. 이전 배포 중 이미지가 이미 사라졌다면 해당 배포에서는 자동 복구를 건너뛴다. 빌드 중 기존 앱을 유지한다. 교체 후 상태 확인에 실패하면 직전 이미지로 복구를 시도한다. DB 마이그레이션은 되돌리지 않는다. 실패 원인을 해결한 뒤 Actions에서 Deploy Branch를 다시 실행한다.
- 상태는 `systemctl status branch-deploy.service`, 로그는 `journalctl -u branch-deploy.service -n 100`으로 확인한다. 자동 배포를 중지하려면 GitHub에서 워크플로를 비활성화하고 /root/.ssh/authorized_keys에서 branch-production 항목만 제거한다.
