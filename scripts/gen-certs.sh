#!/bin/sh
set -e
mkdir -p nginx-proxy/certs
MSYS_NO_PATHCONV=1 openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx-proxy/certs/lab.local.key \
  -out nginx-proxy/certs/lab.local.crt \
  -subj "/CN=lab.local" \
  -addext "subjectAltName=DNS:lab.local,IP:127.0.0.1"
echo ">> Сертификат жасалды:"
openssl x509 -in nginx-proxy/certs/lab.local.crt -noout -subject -issuer -dates -ext subjectAltName
