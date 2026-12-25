#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node gen.mjs
node tools.mjs
node build.mjs
CGO_ENABLED=1 go build -ldflags '-s -w -linkmode external -extldflags -static' -o zplan-local .
BIN=./zplan-local node test.mjs
mv zplan-local zplan
