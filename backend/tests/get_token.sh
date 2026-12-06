#!/bin/bash
# Usage: get_token.sh [email] — prints a Supabase access token for a TEST account (see memory/test_credentials.md)
E=${1:-teste.emergent@AI Office Prospect-teste.dev}
CFG=$(curl -s localhost:8001/api/config)
U=$(echo "$CFG" | python -c 'import json,sys;print(json.load(sys.stdin)["supabase_url"])'); K=$(echo "$CFG" | python -c 'import json,sys;print(json.load(sys.stdin)["supabase_anon_key"])')
curl -s -X POST "$U/auth/v1/token?grant_type=password" -H "apikey: $K" -H 'Content-Type: application/json' -d "{\"email\":\"$E\",\"password\":\"TesteDU#2026\"}" | python -c 'import json,sys;print(json.load(sys.stdin)["access_token"])'
