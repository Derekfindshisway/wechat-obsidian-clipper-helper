#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ref="${1:-HEAD}"
output_dir="${2:-$project_root/dist}"

cd "$project_root"

if ! git rev-parse --verify "${ref}^{commit}" >/dev/null 2>&1; then
  echo "Unknown Git ref: $ref" >&2
  exit 1
fi

version="$(
  git show "${ref}:manifest.json" |
    node -e 'let input=""; process.stdin.on("data", chunk => input += chunk); process.stdin.on("end", () => process.stdout.write(JSON.parse(input).version));'
)"

if [[ -z "$version" ]]; then
  echo "Could not read the version from manifest.json at $ref" >&2
  exit 1
fi

archive_name="wechat-obsidian-clipper-helper-v${version}"
archive_path="$output_dir/${archive_name}.zip"

release_files=(
  manifest.json
  background.js
  content-script.js
  icons/icon-16.png
  icons/icon-32.png
  icons/icon-48.png
  icons/icon-128.png
  obsidian-web-clipper-template.json
  README.md
  CHANGELOG.md
  docs/technical-details.md
  LICENSE
)

mkdir -p "$output_dir"

git archive \
  --format=zip \
  --prefix="${archive_name}/" \
  --output="$archive_path" \
  "$ref" \
  "${release_files[@]}"

archive_entries="$(unzip -Z1 "$archive_path")"

if printf '%s\n' "$archive_entries" | grep -Ev "^${archive_name}/" >/dev/null; then
  echo "Archive contains an entry outside the expected top-level folder" >&2
  exit 1
fi

actual_files="$(
  printf '%s\n' "$archive_entries" |
    sed '/\/$/d' |
    sed "s#^${archive_name}/##" |
    LC_ALL=C sort
)"
expected_files="$(printf '%s\n' "${release_files[@]}" | LC_ALL=C sort)"

if [[ "$actual_files" != "$expected_files" ]]; then
  echo "Archive file list does not match the release allowlist" >&2
  diff -u <(printf '%s\n' "$expected_files") <(printf '%s\n' "$actual_files") || true
  exit 1
fi

echo "Created $archive_path"
