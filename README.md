# Deck HP

Ubah HP Android menjadi macro pad (stream deck) untuk editing video dan desain di Windows. Sekali ketuk di HP, shortcut keyboard langsung jalan di PC lewat WiFi.

<p>
  <img src="docs/tampilan-1-premiere.png" width="260" alt="Tombol Premiere">
  <img src="docs/tampilan-2-preset.png" width="260" alt="Daftar preset">
</p>
<img src="docs/tampilan-3-landscape.png" width="540" alt="Photoshop, posisi mendatar">

## Fitur

- Profil untuk Premiere, CapCut, After Effects, Photoshop, dan Affinity
- Pindah profil otomatis mengikuti aplikasi yang aktif di PC
- Preset shortcut per kategori
- Nama, shortcut, dan warna tombol bisa diubah, dan bisa menambah tombol baru
- Satu tombol untuk beberapa shortcut berurutan
- Bilah geser untuk maju-mundur frame atau mengubah ukuran brush
- Tiga pilihan ukuran tombol

| Aplikasi | Jumlah shortcut di preset |
|---|---|
| Premiere | 85 |
| Photoshop | 85 |
| After Effects | 74 |
| Affinity | 57 |
| CapCut | 42 |

## Yang dibutuhkan

- PC Windows dengan Python 3
- HP Android 5.0 atau lebih baru
- PC dan HP di jaringan WiFi yang sama

## Pemasangan

1. Unduh repo ini (**Code** > **Download ZIP**), lalu ekstrak di PC.
2. Pasang [Python 3](https://www.python.org/downloads/) dan centang **Add python.exe to PATH**.
3. Klik dua kali `JALANKAN.bat`. Jika Windows Firewall bertanya, izinkan untuk jaringan **Private**.
4. Salin `DeckHP.apk` ke HP, lalu pasang. Izinkan pemasangan dari sumber tidak dikenal jika diminta.
5. Buka Deck HP, isi **Alamat PC** dan **Kode** yang tampil di PC, lalu tekan **Sambungkan**.

## Cara pakai

- Klik jendela aplikasi editing di PC, lalu tekan tombol di HP.
- **Preset**: ganti isi tab atau tambah tombol satu per satu.
- **Ubah**: edit atau hapus tombol. Tombol **Baru** muncul di mode ini.
- Beberapa shortcut sekaligus dipisah spasi, contoh `ctrl+k right`.
- Tombol **Back** di HP membuka lagi layar sambungan.

Ubahan Anda tersimpan di `profil-saya.json`. Hapus file itu untuk kembali ke bawaan.

## Jika bermasalah

| Masalah | Solusi |
|---|---|
| Kode selalu salah | Tutup semua jendela Deck HP lama, jalankan lagi, lalu isi kode baru |
| HP tidak terhubung | Cek Alamat PC, WiFi, dan izin Firewall |
| Tombol tidak bereaksi | Klik jendela aplikasi editing. Jika aplikasi itu berjalan sebagai Administrator, jalankan `JALANKAN.bat` sebagai Administrator juga |
| Shortcut salah fungsi | Shortcut bisa berbeda antar versi. Sesuaikan lewat **Ubah** |

## Keamanan

Koneksi memakai HTTP biasa di jaringan lokal dengan kode 6 angka. Pakai hanya di WiFi yang Anda percaya, dan jangan buka port 8765 ke internet.

## Struktur

| File | Isi |
|---|---|
| `deck.py` | Program PC (server dan penekan tombol) |
| `index.html` | Tampilan tombol |
| `profiles.json`, `presets.json` | Tombol bawaan dan preset |
| `android/` | Kode sumber aplikasi Android |
| `DeckHP.apk` | Aplikasi Android siap pasang |

## Catatan

Preset belum mencakup semua shortcut tiap aplikasi dan sebagian belum dicocokkan ke dokumentasi resmi. Proyek ini tidak berafiliasi dengan Adobe, CapCut, maupun Affinity/Canva.
