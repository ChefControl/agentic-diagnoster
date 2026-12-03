#!/bin/sh
# Runs the whole showcase. Needs Bend 2 (https://bend-lang.com) and clang.
set -eu
cd "$(dirname "$0")"
export BEND_NO_TELEMETRY=1

echo "== 1. Proofs: sort.bend obeys LAWS.bend for every input"
bend PROOF.bend
bend sort.bend

echo
echo "== 2. A bug: insert now drops an element. The proof gate rejects it:"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp sort.bend LAWS.bend PROOF.bend "$tmp/"
sed -i.bak 's/x <> h <> t, h <> insert(x, t)/x <> t, h <> insert(x, t)/' "$tmp/sort.bend"
if bend "$tmp/PROOF.bend" 2>&1 | head -n 12; then :; fi

echo
echo "== 3. Parallelism: the same binary on 1 thread, then on every core"
bend primes.bend -o primes
cores=$(getconf _NPROCESSORS_ONLN)
for n in 1 "$cores"; do
  start=$(date +%s.%N)
  ./primes +RTS --threads "$n"
  end=$(date +%s.%N)
  echo "   $n thread(s): $(echo "$end $start" | awk '{printf "%.2f", $1 - $2}')s"
done
