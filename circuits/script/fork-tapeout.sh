#!/usr/bin/env bash
# Tape out LTE32/LT32/BIT on a LOCAL anvil fork of X Layer and eval them. No real funds.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=8547; RPC=http://127.0.0.1:$PORT
P=0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355
T=0x8e71FC45ff47E5a7bA1ad2960793ebAdD2739D9e
anvil --fork-url https://rpc.xlayer.tech --port $PORT --chain-id 196 --silent &
APID=$!; trap 'kill $APID' EXIT; sleep 6
# fresh throwaway key (anvil default accounts have code on mainnet => ERC1155 InvalidReceiver)
KEY=$(cast wallet new --json | python3 -c "import sys,json;print(json.load(sys.stdin)[0]['private_key'])")
ADDR=$(cast wallet address --private-key $KEY)
cast rpc anvil_setBalance $ADDR 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null   # 100 OKB (fork only)
echo "tester=$ADDR code=$(cast code $ADDR --rpc-url $RPC)"
FEE=$(cast call $P "TAPEOUT_FEE()(uint256)" --rpc-url $RPC | awk '{print $1}')
MP=$(cast call $T "mintPrice()(uint256)" --rpc-url $RPC | awk '{print $1}')
PF=$(cast call $T "protocolFee()(uint256)" --rpc-url $RPC | awk '{print $1}')
echo "fee=$FEE mintPrice=$MP protocolFee=$PF"
for NAME in LTE32 LT32 BIT; do
  read NIN NOUT GATES NL < <(node script/emit.ts $NAME)
  VALUE=$(python3 -c "print($GATES*$MP+$PF)")
  echo "== $NAME nIn=$NIN gates=$GATES mintValue=$VALUE"
  cast send $T "mint(uint256,uint256)" 0 $GATES --value $VALUE --private-key $KEY --rpc-url $RPC >/dev/null
  ID=$(( $(cast call $P "nextId()(uint256)" --rpc-url $RPC | awk '{print $1}') + 1 ))   # nextId() returns the LAST used id; new circuit = +1
  GAS=$(cast send $P "tapeout(bytes,uint32,uint32)" $NL $NIN $NOUT --value $FEE --private-key $KEY --rpc-url $RPC --json | python3 -c "import sys,json;print(json.load(sys.stdin)['gasUsed'])")
  echo "taped out id=$ID gasUsed=$GAS"
  echo "owner: $(cast call $P 'ownerOf(uint256)(address)' $ID --rpc-url $RPC)  info: $(cast call $P 'circuitInfo(uint256)(uint32,uint32,uint32,uint32)' $ID --rpc-url $RPC | tr '\n' ' ')"
  if [ $NAME = BIT ]; then
    echo "eval 0x01 -> $(cast call $P 'eval(uint256,bytes)(bytes)' $ID 0x01 --rpc-url $RPC)  eval 0xfe -> $(cast call $P 'eval(uint256,bytes)(bytes)' $ID 0xfe --rpc-url $RPC)"
  else
    # a=5,b=7 -> LE bytes 05000000 07000000 ; a=7,b=7 ; a=8,b=7
    for pair in "05000000 07000000" "07000000 07000000" "08000000 07000000"; do set -- $pair
      echo "eval a=${1} b=${2} -> $(cast call $P 'eval(uint256,bytes)(bytes)' $ID 0x$1$2 --rpc-url $RPC)"
    done
    echo "eval-gas: $(cast estimate $P 'eval(uint256,bytes)(bytes)' $ID 0x0500000007000000 --rpc-url $RPC)"
  fi
done
