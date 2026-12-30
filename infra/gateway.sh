#!/bin/sh
set -eu
umask 077
keytool -genkeypair -alias localhost -keyalg RSA -keystore /tmp/demo.p12 -storepass:env TLS_PASSWORD -storetype PKCS12 -validity 30 -dname CN=localhost -ext SAN=dns:localhost,ip:127.0.0.1,dns:gateway
export SERVER_SSL_ENABLED=true SERVER_SSL_KEY_STORE=file:/tmp/demo.p12 SERVER_SSL_KEY_STORE_PASSWORD="$TLS_PASSWORD"
exec java -jar /app/vv.jar
