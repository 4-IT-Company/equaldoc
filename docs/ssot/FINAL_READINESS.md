# FINAL READINESS — Equadoc (Final STACK 2026 GDGoC ITB)

> Daftar kerja lengkap dari **posisi kode saat ini (`origin/main @ c5f8519`) $\to$ Production-Ready (`18 Des 2026, 23.59 WIB`)** untuk tim **`4 IT OTW Big Tech`**.  
> Acuan aturan: `STACK 2026 Final Day Pocket Book.docx` (**Pitching-only** pada `19 Des`, tanpa sesi build) | Acuan teknis: [Equadoc.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/equadoc/docs/ssot/Equadoc.md) | Alur: [FLOW.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/equadoc/docs/ssot/FLOW.md)

---

## 1. Peta Status Kode Saat Ini vs Target *Production-Ready*

Posisi kode aplikasi di `origin/main` (`c5f8519`) masih berada pada baseline MVP + UI Pre-Final (`91e256f` / `b7c0f66`; commit `c5f8519` hanya berisi rekaman video demo Semifinal).

| Area / Modul | Status Sekarang | Gap Menuju *Production-Ready* (`18 Des`) | Bobot Nilai Pocket Book |
| :--- | :--- | :--- | :--- |
| **Core Flow (`P0-01`..`P0-04`)** | Berjalan (`Working`) | Poles edge-case, stabilitas upload file besar, nol crash saat demo | Functionality & Reliability (**30%**) |
| **Kolaborasi & UI (`P0-05` & `P0-06`)** | Berjalan di UI (`Working`) | Pastikan `Flag Element` $\to$ `Resolve` $\to$ `Re-Publish` (`v1` $\to$ `v2`) & `invite_code` sinkron 100% di DB | Functionality (**30%**) & Problem Fit (**20%**) |
| **Akurasi Konversi PDF & Diagnostik** | Dasar (`Basic`) | Perbaiki fragmentasi *crop* rumus multi-blok, pisahkan elemen **Rusak (*Corrupted*) vs Perlu Perbaikan (*Needs Fix*)**, aktifkan Vision untuk halaman scan, ukur kenaikan akurasi *Before vs After* | Problem Fit (**20%**) & Validation (**10%**) |
| **Keamanan DB & Publish Gate** | Parsial (`Partial`) | Terapkan penuh **Supabase RLS** (ganti bypass *service role*) & *server-side DB re-check* di `POST /api/documents/publish` | Technical Quality (**15%**) |
| **Fitur Lanjutan (`P1-01` & `P1-02`)** | Stub / Belum ada | Implementasi nyata `P1-01` (Chart $\to$ Semantic Table) & `P1-02` (Formula Risk Highlighter + Ringkasan ID) | Development Progress (**10%**) |
| **Deployment Gratis + Offline Fallback** | Belum ada | Deploy publik gratis (Frontend + Worker + Supabase) **dan** siapkan Docker offline fallback untuk venue Bandung | Functionality (**30%**) & Technical Quality (**15%**) |
| **Validasi & Uji Aksesibilitas** | Baru benchmark rumus (`55/55`, `243/243`) | Tambah benchmark akurasi PDF *Before vs After*, audit `axe-core`/Lighthouse, uji waktu remediasi, & uji NVDA + MathCAT | Validation (**10%**) & Usability (**10%**) |
| **Repo, `README.md` & Deck 15 Slide** | Versi Semifinal / Belum ada | Update `README.md` final, rapikan repo, buat Deck `16:9` maks. 15 slide + logo resmi | Pitch (**5%**) & Development Progress (**10%**) |

---

## 2. Checklist Teknis Menuju *Production-Ready* (Hingga `18 Des, 23.59 WIB`)

### A. Peningkatan Akurasi Konversi PDF & Klasifikasi Kerusakan *(Nilai Jual Utama)*
Target: membuat konversi `.pdf` jauh lebih akurat dibanding versi Semifinal dan memperlihatkan secara transparan **mana elemen yang rusak total vs mana yang perlu diperbaiki**.

- [x] **Gabungkan blok rumus berdekatan (*Adjacent Math-Block Merging*):** Perbaiki `apps/worker/parsers/pdf_parser.py` (saat ini memotong blok PyMuPDF satu per satu dengan padding `8 pt`) agar pecahan, integral + batas atas/bawah, dan persamaan multi-baris digabung ke satu *crop* utuh dengan padding adaptif (`14–16 pt`).
- [x] **Klasifikasi Diagnostik Tegas (*Corrupted* vs *Needs Fix* vs *Clean*):** Perbaiki deteksi struktur di `pdf_parser.py` (`_has_struct_alt_entries` tidak lagi global satu dokumen) menjadi label per elemen:
  - **`Corrupted` (Rusak):** simbol integral jadi Sinhala `න` (`U+0DB1`), `U+FFFD`, glyph PUA (`U+E000..F8FF`), `/Alt` linear > 100 karakter tak bisa dinavigasi, atau halaman scan penuh (`image_only_slide`).
  - **`Needs Fix` (Perlu Perbaikan):** gambar tanpa `/Alt`, halaman tanpa heading semantik, blok rumus bitmap/math-font belum jadi MathML, grafik tanpa tabel data.
  - **`Clean` (Lolos):** teks semantik bersih, gambar dekoratif terverifikasi, atau elemen dengan alt/MathML valid.
- [x] **Perluas deteksi rumus non-Cambria & kurangi *false positive*:** Tangkap pola matematika berbasis selisih posisi `origin_y` (subskrip/superskrip), garis pecahan vektor (`page.get_drawings()`), serta saring kalimat prosa panjang yang hanya kebetulan memuat simbol seperti `±`.
- [x] **Aktifkan Vision/OCR untuk halaman scan (`image_only_slide`):** Update `apps/worker/services/vision.py` (`enrich_issues`) agar `image_only_slide` juga menghasilkan draf teks + rumus awal, bukan dibiarkan kosong.
- [x] **Tampilkan Ringkasan Diagnostik PDF di UI:** Di halaman `Document Overview` (`/documents/[docId]`) dan `/review`, tampilkan badge hitungan **Corrupted vs Needs Fix vs Verified** serta alasan kerusakan (`quality_note`) agar asisten dan juri langsung melihat bagian mana yang rusak dan mana yang sudah diperbaiki.

### B. Keamanan Database & Integritas Server
- [x] **Supabase Row Level Security (RLS) Penuh:** Simpan migrasi SQL di repo (`supabase/migrations/`) dengan kebijakan RLS per peran (`lecturer`, `assistant`, `volunteer`, `student`) dan isolasi ketat mode `private_accommodation`; migrasikan query user di `apps/web/src/lib/supabase/workspace-repo.ts` dari *service role* (`admin.ts`) ke session client terautentikasi.
- [x] **Server-Side DB Re-Check pada Publish Gate:** Perbarui `POST /api/documents/publish` agar melakukan query ulang status seluruh `issues` dokumen langsung ke database server sebelum mengizinkan publikasi (tidak hanya percaya payload dari browser).
- [x] **Sinkronisasi Git Lokal:** Pastikan seluruh anggota sudah `git pull origin main` (`c5f8519`) sebelum mulai commit fitur Final agar riwayat Git bersih dan terlacak.

### C. Fitur Lanjutan Final (`P1-01` & `P1-02`)
- [x] **`P1-01` Chart-to-Semantic-Table Extractor:**
  - Ganti stub `POST /worker/extract-chart` di `apps/worker/main.py` dengan ekstraksi nyata grafik batang/garis menjadi JSON `{ caption, headers, rows }` tervalidasi.
  - Tambah kartu editor tabel mini di `/review` untuk verifikasi angka grafik oleh asisten.
  - Render `<table class="equadoc-data-table">` semantik (`<caption>`, `<th scope="col">`) di bawah grafik pada `/read`.
- [x] **`P1-02` Formula Risk Highlighter & Ringkasan Struktur Bahasa Indonesia:**
  - Tambah penganalisis deterministik di `/review` (`DocumentReviewClient.tsx`) yang menyorot token LaTeX rawan tertukar (`-`, `^`, `_`, `\le`, `\frac`).
  - Tampilkan ringkasan struktur rumus singkat berbahasa Indonesia (contoh: *"Pecahan dengan integral tentu pada pembilang"*) untuk mempercepat pengecekan visual asisten.

### D. Kualitas Produksi & Ketahanan Offline
- [x] **Docker Offline Fallback Stack:** Buat `Dockerfile` (`apps/web` & `apps/worker`) + `docker-compose.yml` untuk menjalankan seluruh aplikasi secara lokal tanpa internet (memanfaatkan cache SHA-256 + mode `mock` / local JSON fallback).
- [x] **Kebersihan Repo & Data Demo:** Hapus file sisa proyek lain (`apps/web/.skill/anti-slop.md`), bersihkan deck duplikat di data demo Supabase (`calc-2`), dan pastikan tidak ada secret/API key ter-commit.
- [x] **Quality Gate Hijau:** Lulus 100% pada `npm run typecheck`, `npm run lint`, `npm run build` (`apps/web`), serta `pytest apps/worker/tests -v` (`apps/worker`).

---

## 3. Opsi Deployment Platform Gratis (Untuk *Deployment Link*)

Equadoc terdiri dari 3 layanan terpisah. Gunakan kombinasi **100% gratis** berikut agar juri bisa mencoba langsung lewat browser, tetap didampingi Docker offline sebagai cadangan demo panggung:

| Lapisan | Opsi Rekomendasi Utama | Alternatif Gratis Lain | Catatan Penting Produksi |
| :--- | :--- | :--- | :--- |
| **Frontend + Node.js Temml (`apps/web`)** | **Vercel (Hobby — Gratis)** | Netlify Free / Cloudflare Pages (OpenNext) | Native Next.js App Router, HTTPS otomatis, auto-deploy dari GitHub. Set env `WORKER_BASE_URL` mengarah ke URL worker publik. |
| **Python FastAPI Worker (`apps/worker`)** | **Hugging Face Spaces — Docker SDK (Gratis, 2 vCPU, 16 GB RAM)** | **1) Render (Free Web Service)**<br>**2) Koyeb (Free Nano)**<br>**3) Google Cloud Run (Free Tier — 2 jt req/bln)** | **HF Spaces** unggul untuk PyMuPDF/crop PDF karena RAM **16 GB** & baru sleep setelah **48 jam** idle (tanpa kartu kredit). **Render** sangat mudah via GitHub tapi *spin-down* setelah **15 menit** idle (~40 detik *cold start* — wajib ping `/health` sebelum presentasi). **Cloud Run** cepat & hemat, namun butuh kartu/billing aktif (tetap Rp 0 di bawah kuota gratis). |
| **Database, Auth & Storage** | **Supabase (Free Tier — Sudah Aktif)** | — | 500 MB PostgreSQL + 1 GB Private Storage + Auth + RLS. Aktifkan *Signed URL* berumur pendek untuk crop/file. |

> **Pembaruan:** worker akhirnya di-deploy ke **Oracle Cloud VM** (Always Free, ARM64), bukan Hugging Face Spaces. Container Docker `equadoc-worker` berjalan di belakang Caddy, di `https://equadoc-api.rkaaaa.my.id`. Cara redeploy dan rollback ada di `apps/worker/README.md`, bagian "Production deploy (Oracle Cloud VM)".

**Checklist Deployment Gratis:**
- [x] Deploy `apps/worker` ke **Oracle Cloud VM (Docker + Caddy)**. Endpoint publik `GET /health` sudah dicek.
- [ ] Deploy `apps/web` ke **Vercel (Hobby)** dengan environment variables produksi (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `WORKER_BASE_URL`, dll.) tanpa membocorkan kunci di repo.
- [ ] Uji alur penuh *end-to-end* langsung di URL live (Login $\to$ Upload `.pptx` & `.pdf` $\to$ Review $\to$ Publish $\to$ Read $\to$ Flag).

---

## 4. Indikator Akurasi & Validasi Nyata (Bukti Slide & Q&A)

Seluruh angka di bawah wajib berasal dari pengujian nyata dan dilaporkan jujur (termasuk jika ada kegagalan) untuk mengisi slide **Validation & Impact (10%)**:

| Indikator | Baseline (Versi Semifinal / Sebelum Perbaikan) | Target Final (`18 Des`) | Cara Mengukur & Bukti |
| :--- | :--- | :--- | :--- |
| **PDF Detection Recall & Precision** | Belum diukur terpisah | **Naik terukur** (catatan *Before vs After* pada korpus PDF uji) | Skrip benchmark `evidence/pilot-pdf-accuracy/` pada PDF sintetis & PDF ekspor korup (berapa rumus/gambar/glyph rusak terdeteksi benar vs terlewat). |
| **Temml Compile Rate (1st Attempt vs Post-Retry)** | `55/55` sintetis & `243/243` OMML *(belum pisah 1st vs retry)* | **≥ 95%** total + tercatat angka **lulus percobaan ke-1** vs **pasca 1x retry** | Perbarui `evidence/pilot-formula/` agar mencatat `first_attempt_pass` & `post_retry_pass`. |
| **Formula Exact-Match / Symbol Accuracy (PDF)** | Belum diukur (*before review*) | Tercatat akurat **sebelum vs sesudah review** (0 error simbol kritis pasca-review) | Bandingkan output LaTeX PDF terhadap *ground truth* simbol kritis (`-`, `^`, `_`, `\le`, batas integral). |
| **PDF Diagnostic Resolution** | `87,1%` tanpa alt, `65,6%` tanpa judul, `67` integral rusak `න` | **100%** item `Corrupted` & `Needs Fix` pada deck demo berstatus `Verified` | Tangkapan layar metrik *Before $\to$ After* di UI `Document Overview` & `/read`. |
| **Waktu Remediasi Manusia** | Target desain (`≤ 5 menit`) | **≤ 5 menit** per deck sintetis 30 slide (≥ 5 asisten/relawan) | Log stopwatch uji coba nyata + catatan jumlah koreksi manual. |
| **Audit Aksesibilitas UI (`axe-core` & Lighthouse)** | Belum dijalankan otomatis | **0 critical/serious WCAG 2.2 AA violations** | Simpan laporan audit otomatis pada `/read` dan `/review` di `evidence/`. |
| **Uji Screen Reader (`NVDA 2025.1+` & `MathCAT` ID)** | Target desain (`< 60 detik`) | **< 60 detik** dari heading ke navigasi pembilang/penyebut | Uji bersama anggota **ULD ITS** (atau uji *blindfolded* yang dicatat jujur jika terkendala jadwal) + simpan rekaman audio/video cadangan. |

---

## 5. Checklist Berkas Submit (`18 Des, 23.59 WIB`) & Final Day (`19 Des`)

### A. Pengumpulan Wajib (`Deadline: 18 Desember 2026, 23.59 WIB`)
Dikirim melalui website resmi STACK 2026 memakai nama tim **`4 IT OTW Big Tech`**, seluruh tautan wajib terbuka (**Anyone with the link**):

- [ ] **Tautan 1 — Repositori GitHub *(Wajib)*:**
  - Perbarui `equadoc/README.md` (Full English) memuat: **instruksi setup & dependencies**, **akses akun demo**, **daftar *known limitations* jujur**, **AI disclosure**, dan **ringkasan *Development Progress* (Semifinal `c5f8519` $\to$ Final `18 Des`)**.
  - Sinkronkan dokumen di `equadoc/docs/ssot/` (ubah tanggal `16 Des` $\to$ `19 Des`, sesuaikan endpoint `/api/documents/inspect`).
- [ ] **Tautan 2 — Deployment Link *(Opsional — Direncanakan Aktif)*:**
  - URL live Vercel terhubung ke Worker & Supabase, diuji stabil di mode *incognito*.
- [ ] **Tautan 3 — Presentation Deck *(Wajib — Google Drive PDF / Canva / Google Slides)*:**
  - Full English, rasio **`16:9`**, maksimal **15 slide** *(Cover & Appendix tidak dihitung; slide penutup / Thank You **ikut dihitung**)*.
  - Logo **GDGoC ITB** (pojok kiri atas) dan **STACK 2026** (pojok kanan atas) dari **`s.id/AssetsSTACK2026`** tampil seragam di **semua slide termasuk Cover** tanpa di-stretch, dipotong, atau diubah warna.
  - Mencakup 8 bagian panduan Pocket Book: *Team & Selected Case*, *Problem & Evidence*, *Target Users*, *Proposed Solution*, *Demonstration Flow*, *Technical Approach*, *Validation & Impact*, *Development Progress & Next Steps*.

### B. Kesiapan Panggung Offline (`Sabtu, 19 Desember 2026 — 07.30 WIB`)
Lokasi: **Auditorium IPTEKS, Campus Center Timur (CC Timur), Kampus ITB Ganesha, Bandung**. Format: **10 menit presentasi + live demo** & **10 menit Q&A** (Full English, tanpa build session).

- [ ] Laptop demo + charger + adapter HDMI/USB-C + speaker/audio tes NVDA siap.
- [ ] Demo sudah diuji **100% berjalan offline via Docker/localhost** tanpa Wi-Fi venue, ditambah video/audio rekaman NVDA cadangan.
- [ ] Seluruh 4 anggota sudah gladi penuh 10 menit demo + siap menjawab pertanyaan teknis Q&A dalam Bahasa Inggris (acuan hafalan: [pencerdasan.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/berkas/pencerdasan.md)).
