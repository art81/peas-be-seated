// Unpacks what build.py packed: one frame in the zstd format (RFC 8878), of which the unpacked size is known.
//
// Why not the browser's own way: every browser can unpack gzip, but only some can unpack zstd, and zstd makes the game
// a tenth smaller. That is the room a whole restaurant needs, because one page may only be so big.
//
// How zstd works, in short: the frame is a row of blocks. Each block has a heap of loose bytes ("literals", written in
// Huffman codes) and a list of steps: take so many loose bytes, then copy so many bytes from further back in what is
// already unpacked. The numbers in the steps are written in FSE codes, which are read from the end to the front.
window.unzstd = (packed, size) => {
  const src = new Uint8Array(packed.length + 8); src.set(packed);   // a few spare zeros, so that reading ahead never leaves the array
  const out = new Uint8Array(size), loose = new Uint8Array((1 << 17) + 32);
  let at = 0, done = 0;                                             // how far we are in src and in out
  const bad = why => { throw new Error('the download is damaged (' + why + ')'); };
  const top = n => 31 - Math.clz32(n);
  const bits = (bit, n) => {                                        // n bits of src, up to 31, from this bit on, lowest first
    const i = bit >> 3, low = bit & 7, four = src[i] | src[i + 1] << 8 | src[i + 2] << 16 | src[i + 3] << 24;
    return (low + n <= 32 ? four >>> low : four >>> low | src[i + 4] << 32 - low) & (n === 31 ? 0x7fffffff : (1 << n) - 1);
  };
  const last = end => (end << 3) - 8 + top(src[end - 1] || bad('no end mark'));   // where a stream that is read backwards begins

  // ---- FSE: a machine with 2^log states. Each state stands for a symbol, and says how many bits to read to find the next state
  const machine = (share, log) => {
    const n = 1 << log, sym = new Uint8Array(n), read = new Uint8Array(n), base = new Uint16Array(n), next = [];
    let high = n, p = 0;
    share.forEach((k, s) => { if (k < 0) { sym[--high] = s; next[s] = 1; } else next[s] = k; });
    share.forEach((k, s) => { for (let i = 0; i < k; i++) { sym[p] = s; do p = p + (n >> 1) + (n >> 3) + 3 & n - 1; while (p >= high); } });
    for (let i = 0; i < n; i++) { const x = next[sym[i]]++; read[i] = log - top(x); base[i] = (x << read[i]) - n; }
    return {log, sym, read, base};
  };
  const readMachine = most => {                                     // the shares of the symbols, written with as few bits as what is left to share out allows
    let bit = at << 3; const log = bits(bit, 4) + 5; if (log > most) bad('table'); bit += 4;
    const share = []; let left = 1 << log;
    while (left > 0) {
      const wide = top(left + 1) + 1, half = (1 << wide - 1) - 1, spare = (1 << wide) - 2 - left; let v = bits(bit, wide); bit += wide;
      if ((v & half) < spare) { bit--; v &= half; } else if (v > half) v -= spare;
      share.push(--v); left -= Math.abs(v);
      if (v === 0) { let more; do { more = bits(bit, 2); bit += 2; for (let i = 0; i < more; i++) share.push(0); } while (more === 3); }
    }
    at = bit + 7 >> 3; return machine(share, log);
  };

  // ---- Huffman: all codes as one table that is looked up with the next `log` bits
  let huff = null;
  const readHuffman = () => {
    const head = src[at++], weight = [];
    if (head > 127) { const n = head - 127; for (let i = 0; i < n; i++) weight.push(i & 1 ? src[at + (i >> 1)] & 15 : src[at + (i >> 1)] >> 4); at += n + 1 >> 1; } else {
      const end = at + head, m = readMachine(6); let bit = last(end); const from = at << 3, state = [bits(bit -= m.log, m.log), bits(bit -= m.log, m.log)];
      for (let k = 0; ; k ^= 1) {
        const s = state[k]; weight.push(m.sym[s]);
        if ((bit -= m.read[s]) < from) { weight.push(m.sym[state[k ^ 1]]); break; }
        state[k] = m.base[s] + bits(bit, m.read[s]);
      }
      at = end;
    }
    let sum = 0; for (const w of weight) if (w) sum += 1 << w - 1;
    const log = top(sum) + 1; weight.push(top((1 << log) - sum) + 1);   // the last weight isn't written: it fills up what is left
    const sym = new Uint8Array(1 << log), read = new Uint8Array(1 << log); let p = 0;
    for (let w = 1; w <= log; w++) weight.forEach((x, s) => { if (x === w) { const n = 1 << w - 1; sym.fill(s, p, p + n); read.fill(log + 1 - w, p, p + n); p += n; } });
    huff = {log, sym, read};
  };
  const huffman = (start, end, o, n) => {
    const {log, sym, read} = huff, mask = (1 << log) - 1; let bit = last(end);
    for (const stop = o + n; o < stop; o++) {
      const b = bit - log, i = b >> 3, s = (src[i] | src[i + 1] << 8 | src[i + 2] << 16) >>> (b & 7) & mask; loose[o] = sym[s]; bit -= read[s];
    }
    if (bit !== start << 3) bad('bytes');
  };
  const readLoose = () => {                                         // fills `loose` and says how many there are
    const a = src[at], kind = a & 3, form = a >> 2 & 3; let n;
    if (kind < 2) {
      if (form === 1) { n = bits(at << 3, 16) >> 4; at += 2; } else if (form === 3) { n = bits(at << 3, 24) >> 4; at += 3; } else { n = a >> 3; at++; }
      if (kind) loose.fill(src[at++], 0, n); else { loose.set(src.subarray(at, at + n)); at += n; } return n;
    }
    const wide = form < 2 ? 10 : form === 2 ? 14 : 18; n = bits((at << 3) + 4, wide); const size = bits((at << 3) + 4 + wide, wide); at += form < 2 ? 3 : form + 2;
    const end = at + size; if (kind === 2) readHuffman(); if (!huff) bad('no table');
    if (!form) huffman(at, end, 0, n); else {
      const q = n + 3 >> 2; let from = at + 6;
      for (let i = 0; i < 4; i++) { const to = i < 3 ? from + src[at + i * 2] + (src[at + i * 2 + 1] << 8) : end; huffman(from, to, i * q, i < 3 ? q : n - 3 * q); from = to; }
    }
    at = end; return n;
  };

  // ---- the steps: how many loose bytes, how far back, how many to copy
  const list = (first, more) => { const o = []; let v = first; more.forEach(n => { o.push(v); v += 1 << n; }); return o; };
  const looseMore = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,2,2,3,3,4,6,7,8,9,10,11,12,13,14,15,16], looseFrom = list(0, looseMore);
  const copyMore = [...Array(32).fill(0),1,1,1,1,2,2,3,3,4,4,5,7,8,9,10,11,12,13,14,15,16], copyFrom = list(3, copyMore);
  const usual = [
    machine([4,3,2,2,2,2,2,2,2,2,2,2,2,1,1,1,2,2,2,2,2,2,2,2,2,3,2,1,1,1,1,1,-1,-1,-1,-1], 6),
    machine([1,1,1,1,1,1,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,-1,-1,-1,-1,-1], 5),
    machine([1,4,3,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,-1,-1,-1,-1,-1,-1,-1], 6)];
  const tables = [null, null, null], back = [1, 4, 8];              // back: the last three distances, which have codes of their own
  const block = end => {
    const have = readLoose(); let used = 0, n = src[at++];
    if (n > 127) n = n < 255 ? (n - 128 << 8) + src[at++] : src[at++] + (src[at++] << 8) + 0x7f00;
    if (n) {
      const how = src[at++];
      for (let i = 0; i < 3; i++) {
        const kind = how >> 6 - i * 2 & 3;
        if (kind === 0) tables[i] = usual[i]; else if (kind === 1) tables[i] = {log: 0, sym: [src[at++]], read: [0], base: [0]}; else if (kind === 2) tables[i] = readMachine(i === 1 ? 8 : 9); else if (!tables[i]) bad('no table');
      }
      const [L, D, C] = tables, stop = at << 3; let bit = last(end), l = bits(bit -= L.log, L.log), d = bits(bit -= D.log, D.log), c = bits(bit -= C.log, C.log);
      while (n--) {
        const dn = D.sym[d], cs = C.sym[c], ls = L.sym[l], cn = copyMore[cs], ln = looseMore[ls]; let far = 2 ** dn + bits(bit -= dn, dn);
        const copy = copyFrom[cs] + bits(bit -= cn, cn), take = looseFrom[ls] + bits(bit -= ln, ln);
        if (n) { l = L.base[l] + bits(bit -= L.read[l], L.read[l]); c = C.base[c] + bits(bit -= C.read[c], C.read[c]); d = D.base[d] + bits(bit -= D.read[d], D.read[d]); }
        if (far > 3) { far -= 3; back[2] = back[1]; back[1] = back[0]; back[0] = far; } else {
          const k = far - (take ? 1 : 0); far = k < 3 ? back[k] : back[0] - 1; if (k > 1) back[2] = back[1]; if (k) { back[1] = back[0]; back[0] = far; }
        }
        if (far > done + take || done + take + copy > size) bad('steps');
        if (take > 24) out.set(loose.subarray(used, used + take), done); else for (let i = 0; i < take; i++) out[done + i] = loose[used + i];
        used += take; done += take;
        if (copy > 48 && far >= copy) out.copyWithin(done, done - far, done - far + copy); else for (let i = done - far, stop = i + copy, o = done; i < stop;) out[o++] = out[i++];
        done += copy;
      }
      if (bit !== stop) bad('steps');
    }
    out.set(loose.subarray(used, have), done); done += have - used; at = end;
  };

  if (bits(0, 31) !== 0x7d2fb528) bad('kind');                      // the format's mark, without its highest bit
  const head = src[4], alone = head >> 5 & 1; at = 5 + (alone ? 0 : 1) + [0, 1, 2, 4][head & 3] + [alone, 2, 4, 8][head >> 6];
  for (let final = 0; !final;) {
    const h = bits(at << 3, 24), kind = h >> 1 & 3, n = h >> 3; final = h & 1; at += 3;
    if (kind === 0) { out.set(src.subarray(at, at + n), done); at += n; done += n; } else if (kind === 1) { out.fill(src[at++], done, done + n); done += n; } else if (kind === 2) block(at + n); else bad('block');
  }
  if (done !== size) bad('size');
  return out;
};

// Undoes what comb in build.py did to the models, where they lie: every number was stored as how far it is from the one before it, with all the low bytes first and the high ones after them.
window.uncomb = all => {
  const head = new DataView(all.buffer, all.byteOffset), count = head.getUint32(0, true), out = all.subarray(4 + 16 * count);
  for (let k = 0; k < count; k++) {
    const [at, rows, wide, kind] = [4, 8, 12, 16].map(q => head.getUint32(16 * k + q, true)), was = out.slice(at, at + rows * wide);
    if (kind === 2) for (let c = 0; c < wide; c++) for (let i = 0, from = c * rows, to = at + c, n = 0; i < rows; i++, to += wide) out[to] = n = n + was[from + i] & 255;
    else if (kind === 0 && wide === 2) for (let i = 0, to = at, n = 0; i < rows; i++) { const s = was[i] | was[rows + i] << 8; n += s >> 1 ^ -(s & 1); out[to++] = n; out[to++] = n >> 8; }
    else {
      const lines = wide >> 2, whole = new Int32Array(rows * lines), places = kind ? new Float32Array(whole.length) : whole;
      for (let c = 0; c < lines; c++) for (let i = 0, a = c * 4 * rows, n = 0; i < rows; i++) { const s = was[a + i] | was[a + rows + i] << 8 | was[a + 2 * rows + i] << 16 | was[a + 3 * rows + i] << 24; n = n + (s >>> 1 ^ -(s & 1)) | 0; places[i * lines + c] = kind ? n / 4096 : n; }
      out.set(new Uint8Array(places.buffer), at);
    }
  }
  return out;
};
