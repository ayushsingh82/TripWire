// Minimal TAP-02 netlist builder + simulator (NAND only; Tripwire circuits are stateless).
// Signals: 0 = const0, 1 = const1, 2..(1+nIn) = inputs, then one signal per gate in order.
// Outputs are the LAST nOut signals.

export class Builder {
  readonly nIn: number;
  private gates: Array<[number, number]> = [];
  constructor(nIn: number) {
    this.nIn = nIn;
  }
  input(i: number): number {
    if (i < 0 || i >= this.nIn) throw new Error(`input ${i} out of range`);
    return 2 + i;
  }
  nand(a: number, b: number): number {
    const next = 2 + this.nIn + this.gates.length;
    if (a >= next || b >= next) throw new Error("NAND must reference earlier signals");
    this.gates.push([a, b]);
    return next;
  }
  not(a: number): number {
    return this.nand(a, a);
  }
  get gateCount(): number {
    return this.gates.length;
  }
  /** Encoded netlist: per gate 0x00 + u24 BE a + u24 BE b (7 bytes). */
  encode(): Uint8Array {
    const out = new Uint8Array(this.gates.length * 7);
    this.gates.forEach(([a, b], i) => {
      const o = i * 7;
      out[o] = 0x00;
      out[o + 1] = (a >> 16) & 0xff;
      out[o + 2] = (a >> 8) & 0xff;
      out[o + 3] = a & 0xff;
      out[o + 4] = (b >> 16) & 0xff;
      out[o + 5] = (b >> 8) & 0xff;
      out[o + 6] = b & 0xff;
    });
    return out;
  }
}

/** Unpack TAP-02 §5 bits: bit i = bit (i%8) of byte floor(i/8). */
export function unpackBits(bytes: Uint8Array, n: number): number[] {
  if (bytes.length !== Math.ceil(n / 8)) throw new Error("bad input length");
  return Array.from({ length: n }, (_, i) => (bytes[i >> 3] >> (i & 7)) & 1);
}

export function packBits(bits: number[]): Uint8Array {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => {
    if (b) out[i >> 3] |= 1 << (i & 7);
  });
  return out;
}

/** Evaluate an encoded NAND-only netlist. */
export function evalNetlist(nl: Uint8Array, nIn: number, nOut: number, inputs: Uint8Array): Uint8Array {
  const sig: number[] = [0, 1, ...unpackBits(inputs, nIn)];
  for (let o = 0; o < nl.length; ) {
    if (nl[o] !== 0x00) throw new Error("only NAND supported");
    const a = (nl[o + 1] << 16) | (nl[o + 2] << 8) | nl[o + 3];
    const b = (nl[o + 4] << 16) | (nl[o + 5] << 8) | nl[o + 6];
    sig.push(sig[a] & sig[b] ? 0 : 1);
    o += 7;
  }
  return packBits(sig.slice(sig.length - nOut));
}
