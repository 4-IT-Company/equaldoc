# Equadoc — Website Paths, Feature Map & User Flows

> Acuan cepat tim implementasi (`4 IT OTW Big Tech`) turunan dari [Equadoc.md](./Equadoc.md) dan [FINAL_READINESS.md](./FINAL_READINESS.md).  
> Prinsip: **ramping di MVP, terstruktur hingga kesiapan produksi Final (`18 Des` submisi, `19 Des 2026` Final Day Pitching-only), tanpa fitur di luar kebutuhan inti.**

---

## Ringkasan Fase Pengembangan (Anti Over-Engineering)

| Label | Fase & Target | Fokus Fitur | Tujuan terhadap Juri |
|---|---|---|---|
| **`MVP`** | **Semifinal** (s.d. 28 Nov) | Upload `.pptx`/`.pdf` $\to$ Inspect & Draft $\to$ Validasi Temml $\to$ Side-by-Side Review $\to$ Reader HTML5 + MathML (`P0-01`..`P0-04`) | Membuktikan 1 alur inti jalan utuh untuk Video 2 Menit dan benchmark $N \ge 50$ rumus. |
| **`PRE-FINAL`** | **Pra-Final** (7–15 Des) | Tombol `Flag Element` mahasiswa (`P0-05`), RBAC & Supabase RLS + Server Publish Gate (`P0-06`), Docker offline fallback | Melengkapi kolaborasi kelas Case 1 dan keamanan akses sebelum submisi Final. |
| **`FINAL`** | **Penguatan Final** (s.d. 18 Des) | `P1-01` Chart-to-HTML Table Extractor, `P1-02` Formula Risk Highlighter & Ringkasan Struktur ID, Ekspor HTML5 mandiri, Audit `axe-core` | Menyelesaikan fitur lanjutan, uji aksesibilitas otomatis, dan kesiapan demo online/offline sebelum 19 Des. |

---

## 1. Isi Path Full Website (Next.js App Router)

Total hanya **7 halaman (route)** agar cepat dibangun dan mudah diuji aksesibilitasnya (WCAG 2.2 AA).

| No | Path URL | Akses Role | Fitur / Elemen yang Ditampilkan | Fase |
|---|---|---|---|---|
| 1 | `/` | Publik | - Deskripsi singkat Equadoc + tombol `Sign In` / `Try Demo` (langsung ke kelas contoh sintetis).<br>- Tidak ada konten kompleks; fokus akses cepat. | `MVP` |
| 2 | `/login` | Publik | - Form login & register email/password (Supabase Auth).<br>- Tanpa form status disabilitas/medis (patuh UU PDP). | `MVP` |
| 3 | `/courses` | Semua user login | - Daftar ruang kelas (`classroom_official`) dan ruang privat (`private_accommodation`) yang diikuti.<br>- Tombol `+ Create Workspace` (pilih mode resmi/privat).<br>- Tombol `Join via Invite Code`. | `MVP` (list & create)<br>`PRE-FINAL` (join code) |
| 4 | `/courses/[courseId]` | Member kelas | - Header info mata kuliah + badge mode ruang.<br>- Daftar dokumen (nama file, tipe `.pptx`/`.pdf`, jumlah slide, *readiness score* 0–100%, status: `analyzing` / `reviewing` / `published`).<br>- Tombol aksi per dokumen: `Review` (untuk `lecturer`/`assistant`/`volunteer`) atau `Read` (untuk semua saat `published`).<br>- Modal **Upload Document** (`.pptx`/`.pdf` + wajib pilih *source rights attestation*). | `MVP` |
| 5 | `/courses/[courseId]/docs/[docId]/review` | `lecturer`, `assistant`, `volunteer` | **Workspace Verifikasi Utama:**<br>- Sidebar kiri: daftar slide yang punya isu saja (slide teks bersih dilewati otomatis) + filter `All Issues` / `Formulas` / `Missing Alt` / `Flagged by Student`.<br>- Panel tengah-kiri: potongan gambar/rumus asli (*original crop*) & konteks slide.<br>- Panel tengah-kanan:<br>&nbsp;&nbsp;• Untuk `missing_alt` / `missing_title`: input teks draf alt-text / judul `<h2>`.<br>&nbsp;&nbsp;• Untuk `formula_omml` / `formula_bitmap`: editor LaTeX + *live preview* MathML (Temml) + badge status (`Temml Valid` / `Needs Manual Edit`).<br>&nbsp;&nbsp;• **Aturan wajib:** tombol `Approve` per item rumus (**tidak ada tombol Bulk Approve untuk rumus**).<br>&nbsp;&nbsp;• Shortcut keyboard: `Alt+Shift+A` (Approve), `Alt+Shift+E` (Edit), `Alt+Shift+N` (Next).<br>- Top bar: progres verifikasi (misal `12/15 Verified`) + tombol **`Publish HTML5`** (terkunci jika masih ada rumus belum `Verified`).<br>- **[Tambahan Hackathon `P1-01`]:** Kartu editor tabel mini untuk elemen `chart_image` (verifikasi baris/kolom hasil ekstraksi).<br>- **[Tambahan Hackathon `P1-02`]:** Penyorotan warna token LaTeX rawan salah (`-`, `^`, `_`, `\le`, `\frac`) + teks ringkasan struktur rumus Bahasa Indonesia. | `MVP` (core review)<br>`PRE-FINAL` (tab Flagged)<br>`HACKATHON` (`P1-01`, `P1-02`) |
| 6 | `/courses/[courseId]/docs/[docId]/read` | Semua member kelas | **Penampil Dokumen Aksesibel (HTML5 + MathML):**<br>- Toolbar baca: pengatur ukuran font, mode kontras tinggi, tombol *Jump to Slide* (daftar isi `<h2>`).<br>- Konten per slide berstruktur semantik (`<h1>`, `<h2>`, `<figure>`, `<img>` dengan `alt` terverifikasi).<br>- Blok rumus `<math>` MathML native (siap NVDA + MathCAT) + tombol aksesibel **`Copy LaTeX`**.<br>- **[Tambahan Pre-Final `P0-05`]:** Tombol **`Flag Element`** di tiap blok gambar/rumus (pilih kategori: `unclear_alt`, `math_readout_issue`, `broken_order` + catatan singkat).<br>- **[Tambahan Hackathon `P1-01`]:** Elemen `<table class="equadoc-data-table">` semantik (`<caption>`, `<th scope="col">`) di bawah grafik yang sudah diekstrak. | `MVP` (reader + Copy LaTeX)<br>`PRE-FINAL` (`Flag Element`)<br>`HACKATHON` (`P1-01` table) |
| 7 | `/courses/[courseId]/members` | `lecturer` / pembuat ruang | - Daftar anggota kelas + kolom peran (`lecturer`, `assistant`, `volunteer`, `student`).<br>- Ubah peran anggota / hapus anggota.<br>- Generate & reset `invite_code` kelas. | `PRE-FINAL` |

### Ringkasan Endpoint Backend Utama

| Layer | Endpoint | Fungsi | Fase |
|---|---|---|---|
| Next.js API | `POST /api/documents/inspect` | Validasi RBAC & file `.pptx`/`.pdf`, kirim ke FastAPI `/worker/inspect`, validasi rumus via Temml (+ 1x retry), unggah ke Supabase Storage / fallback JSON lokal. | `MVP` |
| FastAPI (Python) | `POST /worker/inspect` | Parse `.pptx` (OpenXML `<m:oMath>`, alt-text, title) atau `.pdf` (`PyMuPDF`), panggil Vision LLM hanya untuk gap (gambar tanpa alt & rumus bitmap). | `MVP` |
| Next.js API (Node) | `POST /api/math/validate` | Jalankan `Temml.renderToString()` pada LaTeX; jika error lakukan 1x retry ke worker, jika tetap gagal tandai `Needs Manual Edit`. | `MVP` |
| Next.js API | `POST /api/workspace` | Mutasi ruang kerja tervalidasi RBAC + RLS (buat/gabung course, edit/verifikasi isu, kelola anggota, kirim & selesaikan *student flags*). | `MVP` / `PRE-FINAL` |
| Next.js API | `POST /api/documents/publish` | Re-verifikasi otoritatif ke database atas seluruh rumus + Temml MathML sebelum menghasilkan versi `accessible-v{N}.html` di `accessible_outputs`. | `MVP` / `FINAL` |
| Next.js API | `POST /api/documents/extract-chart` | Proxy berizin (`401`/`403`/SSRF guard) menuju `POST /worker/extract-chart` (dengan `manual_template` fallback bila worker mengembalikan stub). | `FINAL` |
| Next.js API | `GET /api/documents/export` | Unduh dokumen standalone WCAG 2.2 AA (`HTML5 + MathML + equadoc-data-table`) siap buka luring di NVDA + MathCAT. | `FINAL` |
| Next.js API | `GET /api/health` | Status operasional non-rahasia (koneksi worker & DB) untuk healthcheck Docker Compose / Vercel. | `FINAL` |
| FastAPI (Python) | `POST /worker/extract-chart` | Ekstrak grafik batang/garis (`chart_image`) menjadi JSON header + baris untuk tabel HTML semantik. | `FINAL` |

---

## 2. User Flow

### 2.1 Flow A — Remediasi Materi oleh Asisten / Relawan (`MVP`)

```mermaid
flowchart LR
    A["/login"] --> B["/courses"]
    B --> C["/courses/[courseId]<br/>Upload .pptx / .pdf"]
    C --> D["FastAPI Inspect<br/>Deteksi Isu & Buat Draf"]
    D --> E["Node.js Temml Validator<br/>Cek Sintaks (Maks 1x Retry)"]
    E --> F["/review<br/>Side-by-Side Per Item"]
    F -- "Edit LaTeX / Alt-Text" --> F
    F -- "Approve Semua Rumus" --> G["Klik Publish HTML5"]
    G --> H["Status: published<br/>Tersedia di /read"]
```

Langkah ringkas:
1. Asisten/Relawan login (`/login`), masuk ke kelas (`/courses/[courseId]`).
2. Unggah `.pptx` atau `.pdf` + pilih pernyataan hak sumber (`author_authorized` / `synthetic_open`).
3. Sistem memproses dokumen (`analyzing`):
   - `.pptx`: ekstrak judul, gambar tanpa alt, dan konversi `<m:oMath>` deterministik.
   - `.pdf` / gambar bitmap: crop area isu $\to$ Vision LLM buat draf alt-text & LaTeX.
   - Semua draf LaTeX divalidasi mesin **Temml** (Node.js). Jika gagal $\to$ 1x retry $\to$ jika masih gagal berstatus `Needs Manual Edit`.
4. Status berubah ke `reviewing`. Asisten membuka `/review`:
   - Membandingkan crop asli (kiri) vs hasil render MathML / alt-text (kanan).
   - Memperbaiki jika salah, lalu klik `Approve` (`Alt+Shift+A`) satu per satu.
5. Setelah **100% item rumus** berstatus `verified`, tombol `Publish HTML5` aktif. Asisten klik `Publish`.
6. Dokumen berubah ke `published` dan langsung bisa dibaca mahasiswa di `/read`.

### 2.2 Flow B — Membaca Materi & Melapor Isu oleh Mahasiswa (`MVP` + `PRE-FINAL`)

```mermaid
flowchart LR
    A["/login"] --> B["/courses"]
    B --> C["/courses/[courseId]<br/>Pilih Dokumen Published"]
    C --> D["/read<br/>HTML5 + MathML"]
    D --> E["Navigasi Heading (H2)<br/>Baca Alt-Text & MathCAT"]
    D --> F["Klik Copy LaTeX"]
    D --> G["Klik Flag Element<br/>(PRE-FINAL)"]
    G --> H["Masuk Antrean /review<br/>Asisten & Relawan"]
```

Langkah ringkas:
1. Mahasiswa login (`/login`) dan memilih dokumen berstatus `published` pada `/courses/[courseId]`.
2. Di halaman `/read`:
   - Pengguna screen reader (NVDA + MathCAT) navigasi per slide lewat heading `<h2>`, mendengar alt-text terverifikasi, dan menelusuri suku rumus (pembilang, penyebut, batas integral) dengan tombol panah.
   - Pengguna *low vision* / umum bisa mengatur ukuran teks, kontras tinggi, dan klik **`Copy LaTeX`** pada rumus mana pun.
3. *(Pre-Final)* Jika ada deskripsi gambar atau pembacaan rumus yang masih membingungkan, mahasiswa klik **`Flag Element`** $\to$ pilih kategori (`unclear_alt` / `math_readout_issue` / `broken_order`) + catatan singkat $\to$ submit.

### 2.3 Flow C — Akomodasi Privat Mandiri (`PRE-FINAL` — Journey D)

Digunakan jika dosen belum membuka ruang kelas resmi:
1. Mahasiswa atau relawan masuk ke `/courses` $\to$ klik `+ Create Workspace` $\to$ pilih mode **`private_accommodation`**.
2. Ruang ini hanya bisa diakses pembuat dan relawan pendamping yang diundang (RLS membatasi akses agar tidak disebar ke publik/kelas penuh, patuh UU Hak Cipta Pasal 44).
3. Relawan/mahasiswa mengunggah materi kuliah dengan `source_rights_attestation = private_accommodation` $\to$ lanjut ke alur `/review` dan `/read` yang sama seperti Flow A & B.

---

## 3. Flow Lain (Course Owner / Pengganti Admin, Siklus Flag, & Fallback)

### 3.1 Tidak Ada Global Super-Admin (Keputusan Anti Over-Engineering)
Equadoc **tidak membuat halaman `/admin` global tingkat universitas** (itu masuk Roadmap `P2-02` pasca-lomba). Seluruh kontrol tata kelola berada di level mata kuliah oleh peran **`lecturer` / Course Owner**.

### 3.2 Flow Pengelola Kelas (`lecturer` / Course Owner) — `PRE-FINAL`

```mermaid
flowchart LR
    A["/courses<br/>Buat Ruang Kelas"] --> B["/courses/[courseId]/members<br/>Generate Invite Code"]
    B --> C["Mahasiswa & Asisten Join"]
    C --> D["Set Role:<br/>assistant / volunteer / student"]
    D --> E["Pantau Readiness Score<br/>di /courses/[courseId]"]
```

Hak akses per peran (ditegakkan oleh Supabase RLS):

| Aksi | `lecturer` (Owner) | `assistant` | `volunteer` | `student` |
|---|:---:|:---:|:---:|:---:|
| Kelola anggota & `invite_code` (`/members`) | Ya | Tidak | Tidak | Tidak |
| Upload dokumen baru | Ya | Ya | Hanya mode privat | Hanya mode privat |
| Review, edit draf, & approve (`/review`) | Ya | Ya | Ya | Tidak |
| Publish / Re-publish dokumen | Ya | Ya | Hanya mode privat | Tidak |
| Baca dokumen & `Copy LaTeX` (`/read`) | Ya | Ya | Ya | Ya |
| Kirim laporan `Flag Element` | Ya | Ya | Ya | Ya |

### 3.3 Flow Penindaklanjutan Laporan Mahasiswa (*Flag Resolution Loop*) — `PRE-FINAL`
1. Mahasiswa kirim `Flag Element` di `/read` $\to$ record masuk tabel `reader_reports` (`status = open`) dan `issues.status` berubah menjadi `flagged_by_student`.
2. Di halaman `/courses/[courseId]`, muncul badge jumlah flag terbuka (misal `2 Flags`) pada dokumen terkait.
3. Asisten/relawan buka `/review` $\to$ klik filter **`Flagged by Student`** $\to$ melihat catatan mahasiswa di samping crop asli $\to$ perbaiki alt-text/LaTeX $\to$ klik `Approve & Resolve Flag`.
4. Asisten klik `Re-Publish` $\to$ `accessible_outputs.version_number` bertambah (`v1` $\to$ `v2`), laporan menjadi `resolved`, dan halaman `/read` otomatis menampilkan versi perbaikan.

### 3.4 Flow Error Handling & Demo Fallback (Wajib untuk Reliabilitas Final Day)
- **LaTeX gagal kompilasi Temml:** Worker otomatis mencoba 1x perbaikan dengan mengirim pesan error parser ke LLM. Jika masih gagal, item tetap tampil di `/review` dengan label merah `Needs Manual Edit` agar asisten bisa mengetik perbaikan manual secara langsung tanpa membuat halaman *crash*.
- **Internet venue Final Day bermasalah:** Menjalankan stack penuh via localhost (Next.js + FastAPI + PostgreSQL lokal) dengan *response cache* berbasis hash file untuk deck sintetis demo.

---

## 4. Yang Sengaja TIDAK Dibuat (Batas Tegas Tim)

Agar tim fokus menuntaskan `MVP` tepat waktu (28 Nov) dan penguatan produksi menuju Final (`18–19 Des`), fitur berikut **tidak dikerjakan**:
- Global Super-Admin / Dashboard ULD tingkat universitas (`P2-02`).
- Live captioning / transkripsi rekaman audio kuliah (`P2-01`, `P2-02`).
- Konversi ulang menjadi file Tagged PDF / PDF/UA (keluaran murni HTML5 + MathML).
- Ekspor Braille BRF/PEF & integrasi LTI Moodle/Canvas (`P2-03`).
- Notifikasi email/WhatsApp, sistem komentar panjang ala forum, dan kolom data disabilitas/medis user.
