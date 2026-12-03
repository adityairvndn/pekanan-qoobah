/**
 * Pengaturan pribadi pemasangan ini.
 * Salin file ini ke apps-script/Config.gs lalu isi. apps-script/Config.gs TIDAK ikut git
 * (lihat .gitignore), jadi link asli tidak pernah masuk repositori publik.
 *
 * Pakai `var` (bukan const): file .gs dimuat berurutan, dan Code.gs membacanya lewat cfg_() saat dipakai.
 */
var CONFIG = {
  // Link spreadsheet untuk tombol "lihat data" di halaman web (atur akses spreadsheet ke Pelihat). Kosongkan = tombol disembunyikan.
  LINK_SPREADSHEET: '',
  // Ditampilkan di akhir setiap pengumuman & ralat WhatsApp: "Informasi selengkapnya bisa cek di …". Kosongkan = tanpa footer.
  LINK_INFO: '',
};
