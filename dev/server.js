const http = require('http'), fs = require('fs'), path = require('path'); const { makeGas } = require('./fakegas');
// Pratinjau lokal tanpa Google: Code.gs dijalankan di atas spreadsheet tiruan (dev/fakegas.js).
// Data: argumen pertama / env DB (default dev/db_contoh.json). NOW = waktu tiruan ISO (default: sekarang).
// Contoh: node dev/server.js _private/db_live.json   ·   NOW=2026-11-05T05:00:00Z node dev/server.js
const DB = process.argv[2] || process.env.DB || path.join(__dirname, 'db_contoh.json');
const g = makeGas(JSON.parse(fs.readFileSync(DB)), process.env.NOW || undefined);
// semua akun di data contoh memakai PIN demo 123456
{ const tp = g.tbl_('Pengguna'); tp.rows.forEach(u => { g.pinSimpan_(u.login, '123456'); u.pin_hash = '✓ tersimpan aman'; u.salt = ''; g.simpanBaris_(tp, u); }); }
const shim = `<script>
function __runner(s,f){return new Proxy({},{get(_,k){if(k==='withSuccessHandler')return h=>__runner(h,f);if(k==='withFailureHandler')return h=>__runner(s,h);
return (...args)=>fetch('/api',{method:'POST',body:JSON.stringify({fn:k,args})}).then(r=>r.json()).then(j=>setTimeout(()=>j.error?(f&&f(new Error(j.error))):(s&&s(j.result)),120));}});}
window.google={script:{run:__runner(null,null)}};</script>`;
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api') {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      const { fn, args } = JSON.parse(b);
      let out;
      try { if (!/^api/.test(fn)) throw new Error('forbidden'); out = { result: JSON.parse(JSON.stringify(g[fn](...args))) }; } catch (e) { out = { error: e.message }; }
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
    }); return;
  }
  const html = fs.readFileSync(path.join(__dirname, '../apps-script/Index.html'), 'utf8')
    .replace(/<script>\r?\n\/\* =+ dasar/, m => shim + '\n' + m) // \r?: di Windows git (autocrlf) menyimpan Index.html dengan CRLF
    .replace(/<\?!=\s*JSON\.stringify\(linkSheet \|\| ''\)\s*\?>/, JSON.stringify(g.cfg_('LINK_SPREADSHEET'))); // seperti doGet() di Apps Script
  res.setHeader('content-type', 'text/html'); res.end(html);
}).listen(process.env.PORT || 8099, () => console.log('Pratinjau: http://localhost:' + (process.env.PORT || 8099) + '  (PIN demo: 123456)'));
