#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node gen.mjs
node tools.mjs
node build.mjs
CGO_ENABLED=1 go build -ldflags '-s -w -linkmode external -extldflags -static' -o gplan-local .
BIN=./gplan-local node test.mjs
mv gplan-local gplan
