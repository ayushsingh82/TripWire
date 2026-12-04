#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
(cd ../contracts && forge build >/dev/null && forge inspect Tripwire abi --json) > "${TMPDIR:-/tmp}/tw-abi.json"
node -e "const fs=require('fs');const a=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));fs.writeFileSync('src/abi.ts','export const tripwireAbi = '+JSON.stringify(a,null,2)+' as const;\n')" "${TMPDIR:-/tmp}/tw-abi.json"
cp "$(dirname "$0")/../src/abi.ts" "$(dirname "$0")/../../lib/abi.ts"
