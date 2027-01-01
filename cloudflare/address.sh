#!/usr/bin/env bash
# Finds the site's project on Cloudflare Pages, or makes it the first time, and prints its address.
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Neither is ever printed.
set -euo pipefail
name=$1
projects="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects"
ask() { curl --silent --show-error --retry 3 --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" --header 'Content-Type: application/json' "$@"; }

answer=$(ask "$projects/$name")
if [ "$(jq -r '.success' <<<"$answer")" != true ] && jq -e '.errors[]? | select(.code == 8000007)' <<<"$answer" >/dev/null; then
  echo "Making the project $name" >&2
  answer=$(ask --data "$(jq -n --arg name "$name" '{$name, production_branch: "main"}')" "$projects")
fi
if [ "$(jq -r '.success' <<<"$answer")" != true ]; then
  echo "Cloudflare said no: $(jq -r '[.errors[]? | "\(.code) \(.message)"] | join(", ")' <<<"$answer")" >&2
  echo "Check the secrets CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. The token needs Account > Cloudflare Pages > Edit." >&2
  exit 1
fi
echo "https://$(jq -r '.result.subdomain' <<<"$answer")"
