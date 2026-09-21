#!/bin/sh
set -e
export HOME="${HOME:-/tmp}"

if [ -z "$INFISICAL_TOKEN" ] \
  && [ -n "$INFISICAL_UNIVERSAL_AUTH_CLIENT_ID" ] \
  && [ -n "$INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET" ]; then
  INFISICAL_TOKEN=$(infisical login \
    --method=universal-auth \
    --client-id="$INFISICAL_UNIVERSAL_AUTH_CLIENT_ID" \
    --client-secret="$INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET" \
    --silent --plain)
  export INFISICAL_TOKEN
fi

if [ -z "$INFISICAL_TOKEN" ] || [ -z "$INFISICAL_PROJECT_ID" ]; then
  exec "$@"
fi

env="${INFISICAL_ENV:-production}"
path="${INFISICAL_PATH:-/}"

if [ "$path" = "/" ]; then
  exec infisical run --projectId="$INFISICAL_PROJECT_ID" --env="$env" -- "$@"
fi

exec infisical run --projectId="$INFISICAL_PROJECT_ID" --env="$env" --path="$path" -- "$@"
