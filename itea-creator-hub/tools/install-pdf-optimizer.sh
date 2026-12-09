#!/bin/sh
set -eu
if command -v gs >/dev/null 2>&1; then
  gs --version
  exit 0
fi
if [ "$(id -u)" != 0 ]; then
  echo 'Run this installer as the container root user.' >&2
  exit 1
fi
if command -v apt-get >/dev/null 2>&1; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ghostscript
elif command -v apk >/dev/null 2>&1; then
  apk add --no-cache ghostscript
else
  echo 'Unsupported container package manager. Install Ghostscript in the container image.' >&2
  exit 1
fi
gs --version
