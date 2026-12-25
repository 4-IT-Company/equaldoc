# Panduan Menguji EqualDoc dengan NVDA

Panduan ini untuk anggota tim yang belum pernah memakai screen reader. Isinya: cara menyiapkan NVDA, menjalankan EqualDoc, lalu membaca Reader di aplikasi dan file HTML5 hasil export seperti yang dilakukan pengguna tunanetra.

## 1. Persiapan (sekali saja)

1. **Install NVDA.** Unduh gratis dari situs resmi NV Access (nvaccess.org), jalankan installer, lalu pilih *Install NVDA on this computer*. Setelah terpasang, NVDA langsung berbicara.
2. **Install MathCAT** supaya rumus MathML dibacakan dengan benar:
   NVDA menu (`NVDA+N`) → *Tools* → *Add-on Store* → tab *Available add-ons* → cari **MathCAT** → *Install* → restart NVDA.
   Kalau MathCAT sudah muncul di tab *Installed add-ons*, lewati langkah ini.
3. **Pakai browser desktop:** Chrome, Edge, atau Firefox. Pengguna tunanetra di Indonesia umumnya memakai Chrome atau Firefox.
4. **Untuk penguji yang bisa melihat:** buka NVDA menu → *Tools* → **Speech Viewer**. Semua yang diucapkan NVDA tampil sebagai teks, jadi mudah dicatat dan di-screenshot untuk laporan bug.
5. **Atur kecepatan bicara** supaya nyaman: NVDA menu → *Preferences* → *Settings* → *Speech* → *Rate*. Pengguna berpengalaman biasanya memakai kecepatan jauh lebih tinggi daripada default.

## 2. Menjalankan EqualDoc

Pilih salah satu cara:

- **Paling cepat, tanpa instalasi:** buka situs yang sudah ter-deploy. Showcase tanpa login ada di `/courses/calc-2/read/bab-4-integral`.
- **Offline dengan Docker** (dari root repo):
  ```bash
  docker compose up --build -d
  ```
  Web di `http://localhost:3000`, worker di `http://localhost:8000`.
- **Development lokal:** lihat `README.md` bagian *Option B*. Singkatnya, jalankan worker (`apps/worker`, `uvicorn main:app --port 8000`), lalu web (`apps/web`, `npm ci` lalu `npm run dev`), dan buka `http://localhost:3000`.

Untuk masuk, pakai tombol akun demo di halaman `/login`. Pilih peran **Student** untuk menguji pengalaman mahasiswa tunanetra.

## 3. Konsep dasar NVDA

- **Tombol NVDA** = `Insert` (atau `Caps Lock` jika diaktifkan di pengaturan). Di panduan ini ditulis `NVDA`.
- **Browse mode vs Focus mode.** Di halaman web NVDA biasanya ada di *browse mode*: huruf di keyboard menjadi tombol lompat (misalnya `H` ke heading berikutnya). Saat masuk ke kotak isian, NVDA pindah ke *focus mode* dan bunyi "beep", supaya ketikan masuk ke kotak. `NVDA+Space` menukar kedua mode secara manual.
- **Membaca tidak sama dengan melihat.** NVDA membaca halaman dari atas ke bawah sesuai urutan HTML, termasuk teks kecil, badge, dan label yang secara visual terasa "sekunder". Kalau sesuatu ada di HTML dan tidak disembunyikan dari screen reader, pengguna tunanetra akan mendengarnya.

## 4. Shortcut NVDA yang paling sering dipakai

### Kontrol umum

| Shortcut | Fungsi |
|---|---|
| `Ctrl` | Hentikan bicara saat itu juga |
| `Shift` | Jeda / lanjutkan bicara |
| `NVDA+N` | Buka menu NVDA |
| `NVDA+Q` | Keluar dari NVDA |
| `NVDA+1` | Mode bantuan input (tekan tombol apa pun untuk mendengar fungsinya, tekan `NVDA+1` lagi untuk keluar) |
| `NVDA+S` | Ganti mode bicara (bicara, beep, mati) |
| `NVDA+Ctrl+↑ / ↓` | Naik/turunkan pengaturan suara yang dipilih (misalnya kecepatan) |
| `NVDA+Ctrl+← / →` | Pilih pengaturan suara (rate, volume, pitch) |
| `NVDA+T` | Baca judul jendela / tab |
| `NVDA+Tab` | Baca elemen yang sedang fokus |

### Membaca isi halaman (browse mode)

| Shortcut | Fungsi |
|---|---|
| `NVDA+↓` | Baca semua dari posisi sekarang (*Say all*). Di layout laptop: `NVDA+A` |
| `↑ / ↓` | Baca baris sebelumnya / berikutnya |
| `Ctrl+← / →` | Kata sebelumnya / berikutnya |
| `← / →` | Huruf sebelumnya / berikutnya (berguna untuk mengeja istilah) |
| `Ctrl+Home / End` | Ke awal / akhir halaman |
| `NVDA+F7` | **Daftar elemen**: semua heading, link, landmark dalam satu daftar |

### Lompat cepat (browse mode, tambah `Shift` untuk mundur)

| Tombol | Lompat ke |
|---|---|
| `H` | Heading berikutnya |
| `1`–`6` | Heading level 1–6 (di EqualDoc: `2` = per slide) |
| `D` | Landmark berikutnya (header, nav, main) |
| `K` | Link berikutnya |
| `B` | Tombol berikutnya |
| `T` | Tabel berikutnya |
| `L` / `I` | List / item list berikutnya |
| `G` | Gambar/grafik berikutnya |
| `F` / `E` | Form field / kotak isian berikutnya |
| `Tab` | Elemen interaktif berikutnya (link, tombol, input) |

### Tabel

| Shortcut | Fungsi |
|---|---|
| `T` | Masuk ke tabel berikutnya |
| `Ctrl+Alt+← → ↑ ↓` | Pindah antar sel. NVDA menyebut header kolom/baris saat pindah |

### Rumus matematika (MathCAT)

| Shortcut | Fungsi |
|---|---|
| Panah `↓` sampai ke rumus | NVDA membacakan seluruh rumus |
| `NVDA+Alt+M` | Masuk mode navigasi rumus |
| `← / →` | Pindah ke bagian rumus sebelumnya / berikutnya |
| `↓` / `↑` | Masuk ke dalam bagian (misalnya pembilang) / keluar ke tingkat atas |
| `Esc` | Keluar dari navigasi rumus |

### Elemen yang bisa dibuka-tutup

`Enter` atau `Space` pada "Speaker Notes", "LaTeX Source", atau "Detailed Visual Breakdown" untuk membuka atau menutup isinya.

## 5. Shortcut bawaan EqualDoc

| Shortcut | Halaman | Fungsi |
|---|---|---|
| `Alt+Shift+G` | Semua halaman workspace | Buka / tutup Role Guidebook |
| `Alt+Shift+A` | Review | Verify & lanjut ke item berikutnya |
| `Alt+Shift+E` | Review | Fokus ke editor |
| `Alt+Shift+N` / `Alt+Shift+P` | Review | Item berikutnya / sebelumnya |

Jika shortcut tidak bereaksi, tekan `NVDA+Space` dulu untuk pindah ke focus mode, lalu coba lagi.

## 6. Skenario uji

### A. Reader di aplikasi

1. Login sebagai **Student**, buka sebuah course, lalu buka dokumen di mode **Read**.
2. Tekan `Ctrl+Home`, lalu `NVDA+F7` → pilih *Headings*. Pastikan ada satu heading per slide dan judulnya masuk akal.
3. Tekan `2` berulang kali untuk berpindah antar slide. Dengarkan apa yang dibacakan **sebelum** judul slide.
4. Di setiap slide, tekan `↓` pelan-pelan. Cek rumus (lihat bagian MathCAT), deskripsi gambar, dan tabel (`T`, lalu `Ctrl+Alt+panah`).

### B. File HTML5 hasil export

1. Di Reader, aktifkan **Export HTML5** dan simpan filenya.
2. Buka file `.html` itu di browser. File ini bisa dibuka tanpa internet.
3. Ulangi langkah 2–4 dari skenario A. Gunakan juga `D` untuk landmark dan link *Skip to lecture content* di paling atas (`Tab` pertama).

### Yang perlu didengarkan dan dicatat

- **Kata yang tidak berguna bagi pembaca**, seperti kode standar ("WCAG 1.1.1"), label status, atau label teknis yang diulang di setiap slide.
- **Teks yang dibaca dua kali**, misalnya deskripsi gambar yang terdengar dua kali berturut-turut.
- **Pengucapan yang aneh.** Teks Bahasa Indonesia yang dibaca dengan logat Inggris biasanya berarti atribut bahasa (`lang`) halaman salah.
- **Rumus** yang dibaca sebagai kode LaTeX mentah, bukan kalimat matematika.
- **Tabel** yang tidak menyebut header saat pindah sel.
- **Tempat pengguna "tersesat"**: tidak tahu sedang di slide berapa, atau tidak bisa kembali ke daftar isi.

Untuk setiap temuan, catat halaman, slide, shortcut yang ditekan, dan kalimat persis yang diucapkan NVDA (salin dari Speech Viewer).

## 7. Tips saat menguji bersama pengguna tunanetra

- Biarkan pengguna memakai pengaturan dan kecepatan NVDA miliknya sendiri.
- Minta pengguna *think aloud*: menyebut apa yang dicari dan apa yang membingungkan.
- Jangan langsung membantu mengarahkan. Catat di mana pengguna berhenti atau mengulang.
- Catat versi NVDA (NVDA menu → *Help* → *About*), versi MathCAT, dan browser yang dipakai.
