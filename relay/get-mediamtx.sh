#!/bin/bash
# Downloads the video relay (MediaMTX, https://mediamtx.org, MIT licence) into relay/bin and checks it against the published
# checksum. For Linux and macOS (PC, NAS, Raspberry Pi).
#
#   bash relay/get-mediamtx.sh            # or with another version: bash relay/get-mediamtx.sh v1.23.0
#
# An existing relay/bin/mediamtx.yml (your cameras) is never overwritten.
set -e
VERSION=${1:-v1.23.0}
[[ $VERSION =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "!! the version looks like v1.23.0"; exit 1; }
cd "$(dirname "$0")"
case "$(uname -s)" in
Linux) OS=linux ;;
Darwin) OS=darwin ;;
*) echo "!! on Windows use relay\\get-mediamtx.ps1"; exit 1 ;;
esac
case "$(uname -m)" in
x86_64 | amd64) ARCH=amd64 ;;
aarch64 | arm64) ARCH=arm64 ;;
armv7*) ARCH=armv7 ;;
armv6*) ARCH=armv6 ;;
*) echo "!! no ready-made relay for $(uname -m)"; exit 1 ;;
esac
FILE=mediamtx_${VERSION}_${OS}_${ARCH}.tar.gz
BASE=https://github.com/bluenviron/mediamtx/releases/download/$VERSION
mkdir -p bin
echo "== downloading $FILE"
curl -fL --progress-bar -o "bin/$FILE" "$BASE/$FILE"
WANT=$(curl -fsSL "$BASE/checksums.sha256" | awk -v f="$FILE" '{n = $2; sub(/^\*/, "", n)} n == f {print $1}')
if command -v sha256sum >/dev/null 2>&1; then HAVE=$(sha256sum "bin/$FILE" | cut -d' ' -f1)
else HAVE=$(shasum -a 256 "bin/$FILE" | cut -d' ' -f1); fi
[ -n "$WANT" ] && [ "$HAVE" = "$WANT" ] || { rm -f "bin/$FILE"; echo "!! the download does not match the published checksum. Run again"; exit 1; }
echo "   checksum ok"
tar -xzf "bin/$FILE" -C bin mediamtx LICENSE
rm -f "bin/$FILE"
if [ -f bin/mediamtx.yml ]; then echo "   kept your settings: relay/bin/mediamtx.yml"
else cp mediamtx.yml bin/mediamtx.yml && chmod 600 bin/mediamtx.yml; fi
cat <<MSG

Ready. 1. Add your cameras at the end of relay/bin/mediamtx.yml
       2. Start it:  (cd relay/bin && ./mediamtx)
       3. Watch:     http://localhost:8889/<name>   (WebRTC)   https://localhost:8892/<name>   (QUIC)
MSG
