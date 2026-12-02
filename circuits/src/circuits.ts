import { Builder } from "./tap02.ts";

export interface Circuit {
  name: string;
  nIn: number;
  nOut: number;
  netlist: Uint8Array;
  gateCount: number;
}

const W = 32;

/** gt(x, y) over W-bit LSB-first words. Per bit: g' = MAJ(x, !y, g). Last gate created is the output. */
function gt(b: Builder, xs: number[], ys: number[]): number {
  let g = -1;
  for (let i = 0; i < W; i++) {
    const x = xs[i];
    const y = ys[i];
    const ny = b.not(y);
    const n1 = b.nand(x, ny); // !(x & !y)
    if (i === 0) {
      g = b.not(n1); // x & !y
      continue;
    }
    const nx = b.not(x);
    const or = b.nand(nx, y); // x | !y
    const n2 = b.nand(g, or);
    g = b.nand(n1, n2); // (x&!y) | (g&(x|!y))
  }
  return g;
}

function words(b: Builder) {
  const a = Array.from({ length: W }, (_, i) => b.input(i));
  const c = Array.from({ length: W }, (_, i) => b.input(W + i));
  return { a, b: c };
}

function finish(name: string, b: Builder, nOut = 1): Circuit {
  return { name, nIn: b.nIn, nOut, netlist: b.encode(), gateCount: b.gateCount };
}

/** out = (a <= b), a = inputs[0..31], b = inputs[32..63] */
export function lte32(): Circuit {
  const bd = new Builder(2 * W);
  const { a, b } = words(bd);
  bd.not(gt(bd, a, b));
  return finish("LTE32", bd);
}

/** out = (a < b) = gt(b, a) */
export function lt32(): Circuit {
  const bd = new Builder(2 * W);
  const { a, b } = words(bd);
  gt(bd, b, a);
  return finish("LT32", bd);
}

/** out = input bit 0; 8 inputs (bits 1..7 ignored) */
export function bit(): Circuit {
  const bd = new Builder(8);
  const n = bd.not(bd.input(0));
  bd.not(n);
  return finish("BIT", bd);
}

export const ALL = { LTE32: lte32, LT32: lt32, BIT: bit };
