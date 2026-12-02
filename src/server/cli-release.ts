// CLI 단일 실행 파일 릴리스 조회와 설치 스크립트 본문. 바이너리는 R2 `cli/`에 있고 서버는 주소만 넘긴다.
import { CLI_LATEST_KEY, cliManifestKey, isCliVersion, type CliReleaseManifest } from '@/shared/cli-release';
import { loadEnv } from './env';
import { HttpError } from './http';
import { getStorage } from './storage';

/** version이 없으면 지금 배포 중인 버전. 릴리스가 없으면 404 */
export async function getCliRelease(version?: string | null): Promise<CliReleaseManifest> {
  if (version && !isCliVersion(version)) throw new HttpError(400, '버전 형식이 올바르지 않습니다');
  const manifest = await getStorage().getJson<CliReleaseManifest>(version ? cliManifestKey(version) : CLI_LATEST_KEY);
  if (!manifest) throw new HttpError(404, version ? `${version} 버전이 없습니다` : '아직 배포된 CLI가 없습니다');
  return manifest;
}

// 설치 스크립트는 파일로 두지 않고 여기 둔다(서버리스 번들에 항상 포함된다). `__ORIGIN__`만 서버 주소로 바꿔 내보낸다.
const INSTALL_SH = String.raw`#!/bin/sh
# PodRoom CLI 설치 (macOS · Linux)
#   curl -fsSL __ORIGIN__/install.sh | sh
# 설치 위치: ~/.local/bin/podroom (PODROOM_INSTALL_DIR 로 바꿀 수 있다). 업데이트: podroom update
set -e
ORIGIN="__ORIGIN__"
DIR="$PODROOM_INSTALL_DIR"
[ -n "$DIR" ] || DIR="$HOME/.local/bin"

fail() { echo "오류: $1" >&2; exit 1; }

if command -v curl >/dev/null 2>&1; then
  fetch() { curl -fsSL "$1"; }
  download() { curl -fL --progress-bar "$1" -o "$2"; }
elif command -v wget >/dev/null 2>&1; then
  fetch() { wget -qO- "$1"; }
  download() { wget -q "$1" -O "$2"; }
else
  fail "curl 또는 wget 이 필요합니다"
fi

case "$(uname -s)" in
  Darwin) OS=darwin ;;
  Linux) OS=linux ;;
  *) fail "지원하지 않는 OS 입니다: $(uname -s). Windows 는 PowerShell 에서: irm __ORIGIN__/install.ps1 | iex" ;;
esac
case "$(uname -m)" in
  arm64|aarch64) ARCH=arm64 ;;
  x86_64|amd64) ARCH=x64 ;;
  *) fail "지원하지 않는 CPU 입니다: $(uname -m)" ;;
esac
# Rosetta 로 도는 셸은 x86_64 로 보인다. Apple Silicon 이면 arm64 를 받는다
if [ "$OS" = darwin ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then ARCH=arm64; fi
PLATFORM="$OS-$ARCH"
if [ "$OS" = linux ] && ls /lib/ld-musl-* >/dev/null 2>&1; then PLATFORM="$PLATFORM-musl"; fi

INFO=$(fetch "$ORIGIN/api/cli/latest?platform=$PLATFORM&format=text") || fail "배포 정보를 받지 못했습니다 ($PLATFORM)"
VERSION=$(echo "$INFO" | cut -d' ' -f1)
SHA=$(echo "$INFO" | cut -d' ' -f2)
[ -n "$VERSION" ] && [ -n "$SHA" ] || fail "배포 정보가 올바르지 않습니다"

mkdir -p "$DIR"
TMP="$DIR/.podroom.download.$$"
trap 'rm -f "$TMP"' EXIT
echo "PodRoom CLI $VERSION ($PLATFORM) 받는 중…"
download "$ORIGIN/api/cli/download/$PLATFORM?v=$VERSION" "$TMP" || fail "다운로드에 실패했습니다"

if command -v sha256sum >/dev/null 2>&1; then GOT=$(sha256sum "$TMP" | cut -d' ' -f1)
elif command -v shasum >/dev/null 2>&1; then GOT=$(shasum -a 256 "$TMP" | cut -d' ' -f1)
else fail "sha256sum 또는 shasum 이 필요합니다"; fi
[ "$GOT" = "$SHA" ] || fail "받은 파일이 손상됐습니다(sha256 불일치). 다시 시도해 주세요"

chmod +x "$TMP"
mv -f "$TMP" "$DIR/podroom"
"$DIR/podroom" --version >/dev/null 2>&1 || fail "설치한 파일이 실행되지 않습니다. Alpine 이면 'apk add libstdc++ libgcc' 뒤 다시 시도해 주세요"
echo "설치했습니다: $DIR/podroom"

case ":$PATH:" in
  *":$DIR:"*) echo "시작: podroom login" ;;
  *)
    case "$(basename "$SHELL")" in
      zsh) RC="$HOME/.zshrc" ;;
      bash) if [ "$OS" = darwin ]; then RC="$HOME/.bash_profile"; else RC="$HOME/.bashrc"; fi ;;
      *) RC="$HOME/.profile" ;;
    esac
    LINE="export PATH=\"$DIR:\$PATH\""
    if grep -qsF "$LINE" "$RC" || printf '\n# PodRoom CLI\n%s\n' "$LINE" >> "$RC" 2>/dev/null; then
      echo "PATH 에 $DIR 를 추가했습니다 ($RC). 새 터미널을 열고: podroom login"
    else
      echo "PATH 에 $DIR 를 직접 추가해 주세요: $LINE"
    fi
    echo "지금 터미널에서 바로 쓰려면: $DIR/podroom login"
    ;;
esac
`;

// PowerShell 5.1은 내려받은 스크립트의 한글·BOM을 제대로 읽지 못한다 — 이 스크립트는 ASCII로만 쓴다.
const INSTALL_PS1 = String.raw`# PodRoom CLI installer (Windows PowerShell)
#   irm __ORIGIN__/install.ps1 | iex
# Installs to %LOCALAPPDATA%\podroom\bin\podroom.exe. Update with: podroom update
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$origin = '__ORIGIN__'
$platform = 'windows-x64'
$dir = Join-Path $env:LOCALAPPDATA 'podroom\bin'

$info = ([string](Invoke-RestMethod "$origin/api/cli/latest?platform=$platform&format=text")).Trim() -split ' '
$version = $info[0]
$sha = $info[1]
if (-not $version -or -not $sha) { throw 'Could not read release info.' }

New-Item -ItemType Directory -Force -Path $dir | Out-Null
$tmp = Join-Path $dir 'podroom.exe.download'
Write-Host "Downloading PodRoom CLI $version ($platform)..."
Invoke-WebRequest "$origin/api/cli/download/$($platform)?v=$version" -OutFile $tmp -UseBasicParsing
$got = (Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower()
if ($got -ne $sha) {
  Remove-Item -Force $tmp
  throw 'Downloaded file is corrupted (sha256 mismatch). Please try again.'
}
$exe = Join-Path $dir 'podroom.exe'
Move-Item -Force $tmp $exe
& $exe --version | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Installed file does not run.' }
Write-Host "Installed: $exe"

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if (-not $userPath) { $userPath = '' }
if (($userPath -split ';') -notcontains $dir) {
  [Environment]::SetEnvironmentVariable('Path', ($userPath.TrimEnd(';') + ';' + $dir).TrimStart(';'), 'User')
  $env:Path = "$env:Path;$dir"
  Write-Host "Added $dir to PATH. Open a new terminal to use 'podroom'."
}
Write-Host 'Next: podroom login'
`;

export function installScript(kind: 'sh' | 'ps1'): string {
  return (kind === 'sh' ? INSTALL_SH : INSTALL_PS1).replaceAll('__ORIGIN__', loadEnv().appOrigin);
}
