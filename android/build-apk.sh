#!/usr/bin/env bash
set -euo pipefail

# 使用官方 Android SDK 工具链 (aapt2 + javac + d8 + zipalign + apksigner) 零依赖极速打包签名 APK
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="${ROOT_DIR}/android"
APP_DIR="${ANDROID_DIR}/app"
DIST_DIR="${ROOT_DIR}/dist"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
if [[ ! -d "${ANDROID_SDK}" ]]; then
  echo "ERROR: Android SDK 未找到 (${ANDROID_SDK})" >&2
  exit 1
fi

# 自动选择最高可用 build-tools 与 platform
BUILD_TOOLS_DIR="$(ls -d "${ANDROID_SDK}/build-tools/"* | sort -V | tail -n 1)"
PLATFORM_DIR="$(ls -d "${ANDROID_SDK}/platforms/android-"* | sort -V | tail -n 1)"
ANDROID_JAR="${PLATFORM_DIR}/android.jar"

VERSION_NAME="$(node -p "require('${ROOT_DIR}/package.json').version")"
IFS='.' read -r V_MAJ V_MIN V_PAT <<< "${VERSION_NAME%%-*}"
VERSION_CODE="$(( ${V_MAJ:-1} * 10000 + ${V_MIN:-0} * 100 + ${V_PAT:-0} ))"

OUT_APK="${1:-${ROOT_DIR}/KiraHomo-v${VERSION_NAME}.apk}"
WORK_DIR="${APP_DIR}/build/sdk-build"
rm -rf "${WORK_DIR}"
mkdir -p "${WORK_DIR}/res-compiled" "${WORK_DIR}/gen" "${WORK_DIR}/classes" "${WORK_DIR}/dex" "${WORK_DIR}/assets/www"

if [[ ! -f "${DIST_DIR}/index.html" ]]; then
  echo "dist/ 不存在，先执行 npm run build..."
  (cd "${ROOT_DIR}" && npm run build)
fi

echo "==> 同步前端静态资源至 APK assets/www/ (v${VERSION_NAME}, code=${VERSION_CODE})"
cp -a "${DIST_DIR}/." "${WORK_DIR}/assets/www/"

echo "==> 1/5 aapt2 编译 Android 资源..."
"${BUILD_TOOLS_DIR}/aapt2" compile \
  --dir "${APP_DIR}/src/main/res" \
  -o "${WORK_DIR}/res-compiled/resources.zip"

echo "==> 2/5 aapt2 链接 Manifest、资源与前端资产..."
"${BUILD_TOOLS_DIR}/aapt2" link \
  -I "${ANDROID_JAR}" \
  --manifest "${APP_DIR}/src/main/AndroidManifest.xml" \
  -A "${WORK_DIR}/assets" \
  --java "${WORK_DIR}/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code "${VERSION_CODE}" \
  --version-name "${VERSION_NAME}" \
  -0 mp3 -0 ogg -0 wav -0 m4a -0 woff2 \
  -o "${WORK_DIR}/base.apk" \
  "${WORK_DIR}/res-compiled/resources.zip"

echo "==> 3/5 javac 编译 Java 源码..."
javac \
  --release 11 \
  -encoding UTF-8 \
  -classpath "${ANDROID_JAR}" \
  -d "${WORK_DIR}/classes" \
  "${WORK_DIR}/gen/com/kirahomo/panel/R.java" \
  "${APP_DIR}/src/main/java/com/kirahomo/panel/ApkFileProvider.java" \
  "${APP_DIR}/src/main/java/com/kirahomo/panel/LocalAssetServer.java" \
  "${APP_DIR}/src/main/java/com/kirahomo/panel/MainActivity.java"

echo "==> 4/5 d8 编译 DEX 字节码并打包..."
CLASS_FILES=()
while IFS= read -r -d '' f; do
  CLASS_FILES+=("$f")
done < <(find "${WORK_DIR}/classes" -name '*.class' -print0)

"${BUILD_TOOLS_DIR}/d8" \
  --release \
  --min-api 24 \
  --lib "${ANDROID_JAR}" \
  --output "${WORK_DIR}/dex" \
  "${CLASS_FILES[@]}"

cp "${WORK_DIR}/base.apk" "${WORK_DIR}/unaligned.apk"
(cd "${WORK_DIR}/dex" && zip -q -u "${WORK_DIR}/unaligned.apk" classes*.dex)

"${BUILD_TOOLS_DIR}/zipalign" -p -f 4 "${WORK_DIR}/unaligned.apk" "${WORK_DIR}/aligned.apk"

echo "==> 5/5 V1+V2+V3 签名与校验 APK..."
KEYSTORE_PATH="${KIRAHOMO_KEYSTORE_PATH:-${APP_DIR}/build/signing/kirahomo-release.jks}"
KEYSTORE_PASS="${KIRAHOMO_KEYSTORE_PASS:-kirahomo_starlight_2026}"
KEY_ALIAS="${KIRAHOMO_KEY_ALIAS:-kirahomo}"
KEY_PASS="${KIRAHOMO_KEY_PASS:-${KEYSTORE_PASS}}"

if [[ ! -f "${KEYSTORE_PATH}" ]]; then
  mkdir -p "$(dirname "${KEYSTORE_PATH}")"
  keytool -genkeypair -noprompt \
    -keystore "${KEYSTORE_PATH}" \
    -alias "${KEY_ALIAS}" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "${KEYSTORE_PASS}" \
    -keypass "${KEY_PASS}" \
    -dname "CN=KiraHomo, OU=Starlight, O=KiraHomo, L=Tokyo, ST=Tokyo, C=JP"
fi

"${BUILD_TOOLS_DIR}/apksigner" sign \
  --ks "${KEYSTORE_PATH}" \
  --ks-pass "pass:${KEYSTORE_PASS}" \
  --ks-key-alias "${KEY_ALIAS}" \
  --key-pass "pass:${KEY_PASS}" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "${OUT_APK}" \
  "${WORK_DIR}/aligned.apk"

"${BUILD_TOOLS_DIR}/apksigner" verify --verbose "${OUT_APK}"
ls -lh "${OUT_APK}"
echo "✅ Android APK 打包完成: ${OUT_APK}"
