import { test } from "node:test";
import assert from "node:assert/strict";
import { evalNetlist } from "../src/tap02.ts";
import { lte32, lt32, bit } from "../src/circuits.ts";

function pack(a: number, b: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setUint32(0, a, true);
  new DataView(out.buffer).setUint32(4, b, true);
  return out;
}
const run = (c: ReturnType<typeof lte32>, i: Uint8Array) => evalNetlist(c.netlist, c.nIn, c.nOut, i)[0] & 1;
const U32 = 0xffffffff;
const rnd = () => Math.floor(Math.random() * 2 ** 32);

const edges = [0, 1, 2, 255, 256, 0x7fffffff, 0x80000000, U32 - 1, U32, 0x0000ffff, 0x00010000];

test("LTE32 matches a<=b (edges + random)", () => {
  const c = lte32();
  for (const a of edges) for (const b of edges) assert.equal(run(c, pack(a, b)), a <= b ? 1 : 0, `${a},${b}`);
  for (let i = 0; i < 5000; i++) {
    const a = rnd(), b = i % 3 === 0 ? a : rnd();
    assert.equal(run(c, pack(a, b)), a <= b ? 1 : 0, `${a},${b}`);
  }
});

test("LT32 matches a<b (edges + random)", () => {
  const c = lt32();
  for (const a of edges) for (const b of edges) assert.equal(run(c, pack(a, b)), a < b ? 1 : 0, `${a},${b}`);
  for (let i = 0; i < 5000; i++) {
    const a = rnd(), b = i % 3 === 0 ? a : rnd();
    assert.equal(run(c, pack(a, b)), a < b ? 1 : 0, `${a},${b}`);
  }
});

test("single-bit-difference sweep", () => {
  const l = lte32(), t = lt32();
  for (let i = 0; i < 32; i++) {
    const a = (1 << i) >>> 0;
    assert.equal(run(l, pack(a, 0)), 0); assert.equal(run(l, pack(0, a)), 1);
    assert.equal(run(t, pack(a, 0)), 0); assert.equal(run(t, pack(0, a)), 1);
    assert.equal(run(t, pack(a, a)), 0); assert.equal(run(l, pack(a, a)), 1);
  }
});

test("BIT passes bit0 only", () => {
  const c = bit();
  for (let v = 0; v < 256; v++) assert.equal(run(c, Uint8Array.of(v)), v & 1);
});

test("gate counts within limit (max 512)", () => {
  for (const c of [lte32(), lt32(), bit()]) assert.ok(c.gateCount <= 512, `${c.name} ${c.gateCount}`);
});
