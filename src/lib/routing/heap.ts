/* Montículo binario mínimo (clave numérica, valor entero). Igual que en js/routing.js. */
export class Heap {
  k: Float64Array;
  v: Int32Array;
  n = 0;
  topK = 0;

  constructor(n: number) {
    this.k = new Float64Array(n * 4 + 16);
    this.v = new Int32Array(n * 4 + 16);
  }

  push(key: number, val: number): void {
    if (this.n >= this.k.length) {
      const k = new Float64Array(this.k.length * 2); k.set(this.k); this.k = k;
      const v = new Int32Array(this.v.length * 2); v.set(this.v); this.v = v;
    }
    let i = this.n++;
    const K = this.k, V = this.v;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= key) break;
      K[i] = K[p]; V[i] = V[p]; i = p;
    }
    K[i] = key; V[i] = val;
  }

  pop(): number {
    const K = this.k, V = this.v, top = V[0], topK = K[0];
    const n = --this.n, key = K[n], val = V[n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && K[c + 1] < K[c]) c++;
      if (K[c] >= key) break;
      K[i] = K[c]; V[i] = V[c]; i = c;
    }
    K[i] = key; V[i] = val;
    this.topK = topK;
    return top;
  }
}
