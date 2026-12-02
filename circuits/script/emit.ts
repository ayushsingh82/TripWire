// usage: node script/emit.ts <LTE32|LT32|BIT>  -> prints "<nIn> <nOut> <gateCount> 0x<netlist hex>"
import { ALL } from "../src/circuits.ts";
const f = (ALL as Record<string, () => any>)[process.argv[2]];
if (!f) throw new Error("unknown circuit");
const c = f();
console.log(c.nIn, c.nOut, c.gateCount, "0x" + Buffer.from(c.netlist).toString("hex"));
