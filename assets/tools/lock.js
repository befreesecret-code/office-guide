/* PDF 에 여는 암호 걸기 (OGT.lockPdf)

   - PDF 2.0 의 AES-256 방식(표준 보안 처리기 V5·R6). 아크로뱃·크롬·엣지·사파리·한컴·알PDF 등에서 암호를 물어요.
   - pdf-lib 는 암호 걸기를 못 해서, 저장 직전에 문서 안의 글자(string)와 내용(stream)을 모두 직접 암호화해요.
     열쇠 만들기는 ISO 32000-2 7.6.4.3.4 (알고리즘 2.B·8·9·10) 그대로. 브라우저 Web Crypto(SHA-2, AES)만 써요.
   - 여는 암호(user)만 사람에게 알려 주고, 고치기 암호(owner)는 아무도 모르는 무작위 값이에요. 인쇄·복사는 허용(P = -4).
   - 시험: pypdf·PDFium·poppler·pdf.js 에서 맞는 암호로만 열리는지 확인했어요. */
(function (w) {
  'use strict';
  var T = w.OGT;
  var cr = w.crypto, subtle = cr && cr.subtle;

  function rand(n) { var a = new Uint8Array(n); cr.getRandomValues(a); return a; }
  function cat() {
    var n = 0, i, out, p = 0;
    for (i = 0; i < arguments.length; i++) n += arguments[i].length;
    out = new Uint8Array(n);
    for (i = 0; i < arguments.length; i++) { out.set(arguments[i], p); p += arguments[i].length; }
    return out;
  }
  function hex(u) { var s = ''; for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16); return s; }
  function utf8(s) { return new TextEncoder().encode(String(s).normalize ? String(s).normalize('NFKC') : String(s)).slice(0, 127); }

  async function sha(bits, data) { return new Uint8Array(await subtle.digest('SHA-' + bits, data)); }
  /* AES-CBC. Web Crypto 는 늘 끝에 채움(padding) 한 덩어리를 붙여서, 채움 없이 쓸 때는 그만큼 잘라요. */
  async function aes(key, iv, data, keepPad) {
    var k = await subtle.importKey('raw', key, { name: 'AES-CBC' }, false, ['encrypt']);
    var out = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: iv }, k, data));
    return keepPad ? out : out.subarray(0, data.length);
  }

  /* 알고리즘 2.B: 암호 + 소금(salt) (+ U 값) → 32바이트 */
  async function hash2B(pw, salt, udata) {
    udata = udata || new Uint8Array(0);
    var k = await sha(256, cat(pw, salt, udata));
    var e = new Uint8Array([0]), i = 0;
    while (i < 64 || e[e.length - 1] > i - 32) {
      var one = cat(pw, k, udata), k1 = new Uint8Array(one.length * 64);
      for (var j = 0; j < 64; j++) k1.set(one, j * one.length);
      e = await aes(k.subarray(0, 16), k.subarray(16, 32), k1, false);
      var sum = 0;
      for (var z = 0; z < 16; z++) sum += e[z];
      var m = sum % 3;
      k = await sha(m === 0 ? 256 : m === 1 ? 384 : 512, e);
      i++;
    }
    return k.subarray(0, 32);
  }

  /* pdf-lib 문서에 암호를 걸고 PDF 바이트를 돌려줘요 */
  T.lockPdf = async function (PDFLib, pdf, password) {
    if (!subtle) throw new Error('이 브라우저에서는 PDF 암호를 걸 수 없어요. 최신 크롬·엣지·사파리에서 해 주세요.');
    var upw = utf8(password), opw = utf8(hex(rand(24)));
    var fileKey = rand(32);
    var zero = new Uint8Array(16);

    /* U, UE (알고리즘 8) */
    var uVal = rand(8), uKey = rand(8);
    var U = cat(await hash2B(upw, uVal), uVal, uKey);
    var UE = await aes(await hash2B(upw, uKey), zero, fileKey, false);
    /* O, OE (알고리즘 9) */
    var oVal = rand(8), oKey = rand(8);
    var O = cat(await hash2B(opw, oVal, U), oVal, oKey);
    var OE = await aes(await hash2B(opw, oKey, U), zero, fileKey, false);
    /* Perms (알고리즘 10) */
    var P = -4;
    var perm = new Uint8Array(16);
    perm[0] = P & 255; perm[1] = (P >> 8) & 255; perm[2] = (P >> 16) & 255; perm[3] = (P >>> 24) & 255;
    perm[4] = perm[5] = perm[6] = perm[7] = 255;
    perm[8] = 84; perm[9] = 97; perm[10] = 100; perm[11] = 98;           /* 'T' 'a' 'd' 'b' */
    perm.set(rand(4), 12);
    var Perms = await aes(fileKey, zero, perm, false);

    await pdf.flush();
    var ctx = pdf.context;
    var key = await subtle.importKey('raw', fileKey, { name: 'AES-CBC' }, false, ['encrypt']);
    async function enc(bytes) {
      var iv = rand(16);
      return cat(iv, new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: iv }, key, bytes)));
    }
    var L = PDFLib;
    async function walk(o) {
      if (o instanceof L.PDFString || o instanceof L.PDFHexString) return L.PDFHexString.of(hex(await enc(o.asBytes())));
      if (o instanceof L.PDFDict) {
        var ents = o.entries();
        for (var i = 0; i < ents.length; i++) { var r = await walk(ents[i][1]); if (r) o.set(ents[i][0], r); }
      } else if (o instanceof L.PDFArray) {
        for (var j = 0; j < o.size(); j++) { var r2 = await walk(o.get(j)); if (r2) o.set(j, r2); }
      }
      return null;
    }
    var all = ctx.enumerateIndirectObjects();
    for (var n = 0; n < all.length; n++) {
      var ref = all[n][0], obj = all[n][1];
      if (obj instanceof L.PDFStream) {
        await walk(obj.dict);
        var data = obj.getContents();
        ctx.assign(ref, L.PDFRawStream.of(obj.dict, await enc(data)));
      } else {
        await walk(obj);
      }
    }

    var H = function (u) { return L.PDFHexString.of(hex(u)); };
    var encDict = ctx.obj({
      Filter: 'Standard', V: 5, R: 6, Length: 256,
      CF: { StdCF: { Type: 'CryptFilter', CFM: 'AESV3', AuthEvent: 'DocOpen', Length: 32 } },
      StmF: 'StdCF', StrF: 'StdCF', P: P, EncryptMetadata: true
    });
    encDict.set(L.PDFName.of('O'), H(O));
    encDict.set(L.PDFName.of('U'), H(U));
    encDict.set(L.PDFName.of('OE'), H(OE));
    encDict.set(L.PDFName.of('UE'), H(UE));
    encDict.set(L.PDFName.of('Perms'), H(Perms));
    ctx.trailerInfo.Encrypt = ctx.register(encDict);
    var id = hex(rand(16));
    ctx.trailerInfo.ID = ctx.obj([L.PDFHexString.of(id), L.PDFHexString.of(id)]);
    return L.PDFWriter.forContext(ctx, 50).serializeToBuffer();
  };
})(window);
