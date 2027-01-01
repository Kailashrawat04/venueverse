#!/bin/sh
set -eu
umask 077
if [ "${VV_ENV:-development}" != development ]; then
  : "${VV_TLS_FILE:=/run/secrets/vv.p12}"
  test -r "$VV_TLS_FILE" || { echo "Mount a trusted TLS keystore for this host." >&2; exit 1; }
  export SERVER_SSL_ENABLED=true SERVER_SSL_KEY_STORE="file:$VV_TLS_FILE" SERVER_SSL_KEY_STORE_PASSWORD="$TLS_PASSWORD"
  exec java -jar /app/vv.jar
fi
keytool -genkeypair -alias localhost -keyalg RSA -keystore /tmp/demo.p12 -storepass:env TLS_PASSWORD -storetype PKCS12 -validity 30 -dname CN=localhost -ext SAN=dns:localhost,ip:127.0.0.1,dns:gateway
export SERVER_SSL_ENABLED=true SERVER_SSL_KEY_STORE=file:/tmp/demo.p12 SERVER_SSL_KEY_STORE_PASSWORD="$TLS_PASSWORD"
exec java -jar /app/vv.jar
