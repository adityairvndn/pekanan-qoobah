// Simulasi minimal layanan Google Apps Script untuk menguji Code.gs di Node.
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');

function toDate(v) { return (typeof v === 'string' && v.startsWith('D:')) ? new Date(v.slice(2) + 'T00:00:00+07:00') : v; }
function fromVal(v) {
  if (v instanceof Date) { const x = new Date(v.getTime() + 7 * 3600e3); return 'D:' + x.toISOString().slice(0, 10); }
  return v;
}
function colIdx(s) { let n = 0; for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64); return n; }

class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sh.data[this.r - 1 + i] || [];
      const o = []; for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; o.push(v === undefined || v === null ? '' : v); }
      out.push(o);
    }
    return out;
  }
  getDisplayValues() { return this.getValues().map(r => r.map(v => String(v))); }
  getValue() { return this.getValues()[0][0]; }
  setValues(v) {
    if (v.length !== this.nr || v[0].length !== this.nc) throw new Error(`setValues dimensi salah ${v.length}x${v[0].length} vs ${this.nr}x${this.nc}`);
    for (let i = 0; i < this.nr; i++) {
      const R = this.r - 1 + i; while (this.sh.data.length <= R) this.sh.data.push([]);
      for (let j = 0; j < this.nc; j++) this.sh.data[R][this.c - 1 + j] = v[i][j];
    }
    return this;
  }
  setValue(x) { return this.setValues([[x]]); }
  clearContent() { for (let i = 0; i < this.nr; i++) { const row = this.sh.data[this.r - 1 + i]; if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = ''; } return this; }
  setFontWeight() { return this; } setBackground() { return this; } setFontColor() { return this; } setNumberFormat() { return this; }
}
class Sheet {
  constructor(name, data) { this.name = name; this.data = data || []; }
  getName() { return this.name; }
  lastRow() { for (let i = this.data.length - 1; i >= 0; i--) if ((this.data[i] || []).some(v => v !== '' && v !== null && v !== undefined)) return i + 1; return 0; }
  lastCol() { return Math.max(0, ...this.data.map(r => r.length)); }
  getLastRow() { return this.lastRow(); }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.lastRow()), Math.max(1, this.lastCol())); }
  getRange(r, c, nr, nc) {
    if (typeof r === 'string') { const m = r.match(/^([A-Z]+)/); return new Range(this, 1, colIdx(m[1]), 1, 1); }
    return new Range(this, r, c, nr || 1, nc || 1);
  }
  setFrozenRows() {}
}
/**
 * makeGas(dataJson, waktuTiruan, opsi)
 *  opsi.config : objek CONFIG pengganti (untuk tes). Bila tidak diisi: apps-script/Config.gs bila ada,
 *                selain itu config/Config.example.gs.
 */
function makeGas(dbJson, fixedNow, opsi = {}) {
  const sheets = {};
  Object.keys(dbJson).forEach(n => { sheets[n] = new Sheet(n, dbJson[n].map(r => r.map(toDate))); });
  const ss = {
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = new Sheet(n, [])),
    setSpreadsheetTimeZone() {}, setSpreadsheetLocale() {},
  };
  const cache = new Map();
  const props = new Map();
  const RealDate = Date;
  const NOW = fixedNow ? new RealDate(fixedNow).getTime() : RealDate.now();
  class FDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } static [Symbol.hasInstance](x) { return x instanceof RealDate; } }
  const ctx = {
    console, Date: FDate, JSON, Math, Number, String, Array, Object, isNaN, RegExp, Error,
    SpreadsheetApp: { getActive: () => ss, flush() {}, getUi: () => { throw new Error('no ui'); } },
    Utilities: {
      formatDate(d, tz, pat) {
        const x = new RealDate(d.getTime() + 7 * 3600e3).toISOString();
        if (pat === 'yyyy-MM-dd') return x.slice(0, 10);
        if (pat === 'HH:mm') return x.slice(11, 16);
        return x;
      },
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => b > 127 ? b - 256 : b),
      base64Encode: bytes => Buffer.from(bytes.map(b => b & 255)).toString('base64'),
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    },
    CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => { cache.set(k, v); }, remove: k => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.has(k) ? props.get(k) : null, setProperty: (k, v) => { props.set(k, String(v)); }, deleteProperty: k => props.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: {}, ScriptApp: {},
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx, { filename: 'Code.gs' });
  if (opsi.config) ctx.CONFIG = opsi.config;
  else {
    const pribadi = __dirname + '/../apps-script/Config.gs', contoh = __dirname + '/../config/Config.example.gs';
    const f = fs.existsSync(pribadi) ? pribadi : contoh;
    vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f.split('/').pop() });
  }
  ctx._sheets = sheets; ctx._cache = cache;
  ctx._dump = () => { const o = {}; Object.keys(sheets).forEach(n => { o[n] = sheets[n].data.slice(0, sheets[n].lastRow()).map(r => r.map(fromVal)); }); return o; };
  return ctx;
}
module.exports = { makeGas };
