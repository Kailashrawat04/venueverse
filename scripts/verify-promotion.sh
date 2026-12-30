#!/bin/sh
# Offline gate only. No publishing command runs here.
set -eu
: "${TRUSTED_KEY:?supply the trusted release public key}"
: "${IMAGE:?supply the immutable image digest}"
: "${EVIDENCE:?supply the signed release evidence directory}"
case "$IMAGE" in *@sha256:*) ;; *) exit 1;; esac
cosign verify --key "$TRUSTED_KEY" "$IMAGE" >/dev/null
for artifact in sbom.cdx.json trivy.json malware.log tests.log; do
  test -s "$EVIDENCE/$artifact"
  cosign verify-blob --key "$TRUSTED_KEY" --signature "$EVIDENCE/$artifact.sig" "$EVIDENCE/$artifact"
done
grep -q 'Infected files: 0' "$EVIDENCE/malware.log"
grep -q 'PASS smoke' "$EVIDENCE/tests.log"
jq -e '[.Results[]?.Vulnerabilities[]? | select(.Severity=="CRITICAL" or .Severity=="HIGH")] | length==0' "$EVIDENCE/trivy.json" >/dev/null
trivy image --exit-code 1 --severity CRITICAL,HIGH "$IMAGE"

