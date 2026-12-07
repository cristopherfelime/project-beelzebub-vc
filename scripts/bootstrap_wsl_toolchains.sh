#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'

# Idempotent WSL2 Ubuntu installer for optional polyglot toolchains:
#   make, go, rustup/cargo, temurin-17 + sbt, opentofu (tofu)
# Pass --check to inspect toolchain availability without modifying the system.

CHECK_ONLY=0
if [[ "${1:-}" == "--check" ]]; then
  CHECK_ONLY=1
elif [[ $# -gt 0 ]]; then
  echo "Usage: $0 [--check]" >&2
  exit 2
fi

log() {
  printf '[toolchain-bootstrap] %s\n' "$1"
}

check_cmd() {
  local name="$1"
  if command -v "$name" >/dev/null 2>&1; then
    printf '[FOUND]   %-8s -> %s\n' "$name" "$(command -v "$name")"
    return 0
  fi
  printf '[MISSING] %-8s\n' "$name"
  return 1
}

if [[ "$CHECK_ONLY" -eq 1 ]]; then
  log "Checking WSL2 polyglot toolchains (--check mode)"
  missing=0
  for bin in make go cargo javac sbt tofu; do
    if ! check_cmd "$bin"; then
      missing=$((missing + 1))
    fi
  done
  if [[ "$missing" -eq 0 ]]; then
    log "All optional polyglot toolchains are available."
  else
    log "$missing optional toolchain(s) missing. Run '$0' inside WSL2 Ubuntu to install."
  fi
  exit 0
fi

if ! command -v apt-get >/dev/null 2>&1; then
  log "ERROR: apt-get not found; this bootstrap script targets WSL2 Ubuntu/Debian." >&2
  exit 1
fi

SUDO=""
if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    log "ERROR: root or sudo privileges required to install system packages." >&2
    exit 1
  fi
fi

log "Updating apt index and installing base prerequisites (make, curl, gnupg, ca-certificates)..."
$SUDO apt-get update -y
$SUDO apt-get install -y make curl gnupg ca-certificates apt-transport-https

# 1. Go 1.23+ toolchain (matches exercises/go/go.mod)
GO_MIN_MINOR=23
GO_VERSION="${GO_VERSION:-1.23.6}"
go_needs_install=1
if command -v go >/dev/null 2>&1; then
  go_ver="$(go version | awk '{print $3}' | sed 's/^go//')"
  go_major="${go_ver%%.*}"
  go_rest="${go_ver#*.}"
  go_minor="${go_rest%%.*}"
  if [[ "$go_major" =~ ^[0-9]+$ && "$go_minor" =~ ^[0-9]+$ ]] && \
     { (( go_major > 1 )) || (( go_major == 1 && go_minor >= GO_MIN_MINOR )); }; then
    log "Go already installed: $(go version)"
    go_needs_install=0
  else
    log "Found Go ${go_ver} (< 1.${GO_MIN_MINOR}); installing Go ${GO_VERSION}..."
  fi
fi
if [[ "$go_needs_install" -eq 1 ]]; then
  arch="$(dpkg --print-architecture)"
  case "$arch" in
    amd64|arm64) ;;
    *)
      log "ERROR: unsupported architecture for Go tarball: ${arch}" >&2
      exit 1
      ;;
  esac
  log "Installing Go ${GO_VERSION} (${arch}) to /usr/local/go..."
  go_tarball="$(mktemp "${TMPDIR:-/tmp}/go-toolchain.XXXXXX.tar.gz")"
  curl --proto '=https' --tlsv1.2 -fsSL "https://go.dev/dl/go${GO_VERSION}.linux-${arch}.tar.gz" -o "$go_tarball"
  $SUDO rm -rf /usr/local/go
  $SUDO tar -C /usr/local -xzf "$go_tarball"
  rm -f "$go_tarball"
  $SUDO ln -sf /usr/local/go/bin/go /usr/local/bin/go
  $SUDO ln -sf /usr/local/go/bin/gofmt /usr/local/bin/gofmt
  export PATH="/usr/local/go/bin:${PATH}"
fi

# 2. Rust toolchain via rustup
if [[ -f "${HOME}/.cargo/env" ]]; then
  # shellcheck disable=SC1091
  source "${HOME}/.cargo/env"
fi
if command -v cargo >/dev/null 2>&1; then
  log "Cargo already installed: $(cargo --version)"
else
  log "Installing Rust (rustup + cargo)..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --no-modify-path
  # shellcheck disable=SC1091
  source "${HOME}/.cargo/env"
fi

# 3. Temurin 17 JDK + sbt
if command -v java >/dev/null 2>&1 && java -version 2>&1 | grep -q '17\.'; then
  log "Java 17 already installed."
else
  log "Configuring Adoptium Temurin 17 APT repository and installing temurin-17-jdk..."
  $SUDO mkdir -p /etc/apt/keyrings
  curl -fsSL https://packages.adoptium.net/artifactory/api/gpg/key/public | \
    $SUDO gpg --dearmor --yes -o /etc/apt/keyrings/adoptium.gpg
  codename="$(. /etc/os-release && printf '%s' "${VERSION_CODENAME:-noble}")"
  printf 'deb [signed-by=/etc/apt/keyrings/adoptium.gpg] https://packages.adoptium.net/artifactory/deb %s main\n' "$codename" | \
    $SUDO tee /etc/apt/sources.list.d/adoptium.list >/dev/null
  $SUDO apt-get update -y
  $SUDO apt-get install -y temurin-17-jdk
fi

if command -v sbt >/dev/null 2>&1; then
  log "sbt already installed."
else
  log "Configuring Scala sbt APT repository and installing sbt..."
  $SUDO mkdir -p /etc/apt/keyrings
  curl -fsSL "https://keyserver.ubuntu.com/pks/lookup?op=get&search=0x2EE0EA64E40A89B84B2DF73499E82A75642AC823" | \
    $SUDO gpg --dearmor --yes -o /etc/apt/keyrings/sbt-archive-keyring.gpg
  printf 'deb [signed-by=/etc/apt/keyrings/sbt-archive-keyring.gpg] https://repo.scala-sbt.org/scalasbt/debian all main\n' | \
    $SUDO tee /etc/apt/sources.list.d/sbt.list >/dev/null
  $SUDO apt-get update -y
  $SUDO apt-get install -y sbt
fi

# 4. OpenTofu
if command -v tofu >/dev/null 2>&1; then
  log "OpenTofu already installed: $(tofu version | head -n 1)"
else
  log "Installing OpenTofu..."
  tofu_installer="$(mktemp "${TMPDIR:-/tmp}/install-opentofu.XXXXXX.sh")"
  curl --proto '=https' --tlsv1.2 -fsSL https://get.opentofu.org/install-opentofu.sh -o "$tofu_installer"
  chmod +x "$tofu_installer"
  $SUDO "$tofu_installer" --install-method deb
  rm -f "$tofu_installer"
fi

log "Bootstrap complete. Verify all toolchains via: exercises/python/.venv/bin/python exercises/kata.py doctor"
