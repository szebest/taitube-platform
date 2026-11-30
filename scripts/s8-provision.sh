#!/bin/sh
set -eu
tokens="${TOKENS_FILE:-tmp/s8-tokens.json}"
jq -r 'to_entries[] | "\(.key % 2) \(.value)"' "$tokens" |
  xargs -P "${PARALLEL:-16}" -L1 sh -c '
    port=3000
    [ "$0" = 1 ] && port=3002
    curl -fsS -o /dev/null -H "Authorization: Bearer $1" "http://localhost:$port/v1/me/liked-videos?limit=1"
  '
