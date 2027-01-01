#!/usr/bin/env bash
# Run from the repository root with a pinned public encryption certificate. Keep the private key offline.
set -euo pipefail
umask 077
: "${VV_BACKUP_CERT:?Provide the public backup recipient certificate}"
openssl x509 -in "$VV_BACKUP_CERT" -checkend 86400 -noout >/dev/null
dir=${VV_BACKUP_DIR:-.local/protected}
mkdir -p "$dir"
name="vv-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump.cms"
target="$dir/$name"
trap 'rm -f "$target.partial"' EXIT
snapshot(){
 if [[ -n "${VV_SNAPSHOT_FILE:-}" ]];then
   pg_restore --list "$VV_SNAPSHOT_FILE" >/dev/null
   cat "$VV_SNAPSHOT_FILE"
 else
   docker compose exec -T backup pg_dump -Fc --exclude-table=gateway.sessions venueverse
 fi
}
snapshot | openssl cms -encrypt -binary -aes-256-gcm -outform DER -out "$target.partial" -recip "$VV_BACKUP_CERT" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256
mv "$target.partial" "$target"
if [[ ${1:-} == --upload ]];then
 : "${VV_S3_BUCKET:?Supply a private versioned bucket}" "${VV_KMS_KEY:?Supply the backup KMS key ARN}"
 [[ "$VV_S3_BUCKET" =~ ^[a-z0-9][a-z0-9.-]+$ ]] || exit 2
 aws s3 cp "$target" "s3://$VV_S3_BUCKET/venueverse/$name" --only-show-errors --sse aws:kms --sse-kms-key-id "$VV_KMS_KEY"
 [[ $(aws s3api head-object --bucket "$VV_S3_BUCKET" --key "venueverse/$name" --query ContentLength --output text) == $(wc -c <"$target") ]]
 echo "Offsite copy verified by size."
fi
printf '%s\n' "$target"
