#!/bin/sh
set -eu

dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
icons="$dir/../../../frontend/ui-kit/src/common/RemoteIcon/src/iconPaths.json"
test -r "$icons"

# A temporary user-defined network supplies the same embedded DNS as Compose.
network=$(docker network create "stream-edge-test-$$")
trap 'docker network rm "$network" >/dev/null' EXIT
docker run --rm -i --pull=never --network "$network" \
    --network-alias gateway --network-alias chat --network-alias media \
    --network-alias web --network-alias admin-web \
    --add-host stream.test:127.0.0.1 --add-host admin.stream.test:127.0.0.1 \
    -v "$dir:/edge:ro" -v "$icons:/iconPaths.json:ro" \
    node:24-alpine sh -eu <<'CONTAINER'
apk add --no-cache nginx openssl gettext-envsubst
mkdir -p /etc/nginx/tls /srv/microfrontends/auth /srv/microfrontends/settings
for remote in auth settings; do
    echo "$remote" > "/srv/microfrontends/$remote/remoteEntry.js"
done
node /edge/build-icons.cjs /iconPaths.json /srv/files/bdui/icons
export STREAM_DOMAIN=stream.test STREAM_ADMIN_DOMAIN=admin.stream.test
export NODE_EXTRA_CA_CERTS=/etc/nginx/tls/fullchain.pem
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 1 \
    -subj "/CN=$STREAM_DOMAIN" -addext "subjectAltName=DNS:$STREAM_DOMAIN,DNS:$STREAM_ADMIN_DOMAIN" \
    -keyout /etc/nginx/tls/privkey.pem -out "$NODE_EXTRA_CA_CERTS"
envsubst '$STREAM_DOMAIN $STREAM_ADMIN_DOMAIN' </edge/nginx.conf.template >/etc/nginx/http.d/default.conf
nginx -v
nginx -t
nginx
node --test /edge/edge.test.cjs
CONTAINER
