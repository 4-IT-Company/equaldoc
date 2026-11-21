# JOBDESK TIM — Equadoc (STACK 2026 GDGoC ITB)

> Dokumen pembagian kerja, peta fitur **MVP vs Final**, dan timeline Semifinal untuk tim **`4 IT OTW Big Tech`**.  
> Acuan materi & data utama: [Equadoc.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/Equadoc.md) | Detail alur: [FLOW.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/FLOW.md)

---

## 1. Garis Besar Pembagian Role (Sprint Semifinal)

> **Anggota Tim:** Evan Christian Nainggolan (Leader), Rayhan Agnan Kusuma, Rayka Dharma Pranandita, Naufal Ardhana.

| Role | PIC | Fokus Utama | Garis Besar Tanggung Jawab |
|---|---|---|---|
| **Role 1 — Video** | **Evan Christian Nainggolan** | Produksi Video Semifinal | - Menyiapkan konsep, naskah, dan seluruh aset visual/grafis.<br>- Menyiapkan slide STEM sintetis untuk kebutuhan demo di video.<br>- Mengambil rekaman demo MVP + audio screen reader (NVDA) serta melakukan editing hingga final render. |
| **Role 2 — Proposal** | **Naufal Ardhana** *(Lead Writer)* & **Evan Christian Nainggolan** | Penulisan Proposal Semifinal (Full English) | - Menyusun konten proposal berbasis data & arsitektur dari [Equadoc.md](file:///docs/ssot/Equadoc.md).<br>- Melengkapi bagian progres nyata, hasil uji awal, screenshot UI MVP, dan rencana Final Day.<br>- Memastikan kelengkapan format & lampiran (*Declaration of Originality*). |
| **Role 3 — MVP Dev A** | **Rayhan Agnan Kusuma** | Frontend, Auth, & Validator Matematika | - Membangun tampilan website (Next.js App Router + Radix UI patuh WCAG 2.2 AA).<br>- Mengurus integrasi Supabase (Auth, Database, Storage) dan validator **Temml** (Node.js).<br>- Membangun halaman utama `/review` dan `/read`. |
| **Role 4 — MVP Dev B** | **Rayka Dharma Pranandita** | Backend Parser & AI Pipeline | - Membangun service **Python FastAPI** untuk inspeksi `.pptx` (OpenXML `<m:oMath>`, alt-text, title) & `.pdf` (`PyMuPDF`).<br>- Mengintegrasikan Vision LLM untuk draf alt-text & rumus bitmap.<br>- Menjalankan pengujian awal akurasi rumus bersama Dev A untuk data Proposal. |

*Catatan kerja lintas role: Setelah **MVP selesai tanggal 23 Nov**, Role 3 & 4 ikut membantu Role 1 (support rekaman demo/bug fixing) dan Role 2 (menyediakan screenshot, diagram teknis, & hasil uji benchmark).*

---

## 2. Daftar Lengkap Path Website & Fitur (MVP vs Final)

### A. Masuk `MVP` (Wajib Jalan — Deadline 23 Nov 2026)

Fokus: **1 alur inti jalan utuh dari upload sampai dibaca screen reader** (cukup untuk rekaman video & bukti kerja nyata di proposal, tanpa *over-engineering*).

| Path Website | Akses | Fitur Lengkap yang Dibangun di MVP |
|---|---|---|
| `/` | Publik | - Ringkasan singkat Equadoc + tombol `Sign In` dan tombol `Try Demo` (langsung masuk ke contoh kelas sintetis). |
| `/login` | Publik | - Form Login & Register email/password via Supabase Auth.<br>- Tanpa input data disabilitas/medis (patuh UU PDP). |
| `/courses` | User login | - Daftar ruang kelas (`classroom_official`) dan ruang privat (`private_accommodation`).<br>- Tombol `+ Create Workspace` untuk membuat ruang baru. |
| `/courses/[courseId]` | Member kelas | - Daftar dokumen dalam kelas (nama file, tipe `.pptx`/`.pdf`, jumlah slide, *readiness score* 0–100%, status: `analyzing` / `reviewing` / `published`).<br>- Modal **Upload Document** (`.pptx`/`.pdf` + pilihan *source rights attestation*).<br>- Tombol aksi `Review` atau `Read`. |
| `/courses/[courseId]/docs/[docId]/review` | Asisten / Relawan / Dosen | **Side-by-Side Review Workspace:**<br>- Sidebar daftar slide yang punya isu saja (slide bersih dilewati) + filter jenis isu (`All`, `Formulas`, `Missing Alt`).<br>- Panel kiri: potongan gambar/rumus asli (*original crop*).<br>- Panel kanan: editor teks alt-text/judul `<h2>`, atau editor LaTeX + *live preview* MathML (**Temml**) + status (`Temml Valid` / `Needs Manual Edit`).<br>- Tombol `Approve` per rumus (**tanpa Bulk Approve** untuk rumus).<br>- Shortcut keyboard: `Alt+Shift+A` (Approve), `Alt+Shift+E` (Edit), `Alt+Shift+N` (Next).<br>- Indikator progres + tombol **`Publish HTML5`** (terkunci sampai semua rumus berstatus `Verified`). |
| `/courses/[courseId]/docs/[docId]/read` | Semua member | **Accessible HTML5 + MathML Reader:**<br>- Konten berstruktur semantik (`<h1>`, `<h2>` per slide, `<img>` dengan `alt` terverifikasi) patuh WCAG 2.2 AA.<br>- Persamaan matematika dalam `<math>` MathML native (siap dibaca interaktif NVDA + MathCAT).<br>- Tombol aksesibel **`Copy LaTeX`** di setiap rumus.<br>- Toolbar kontrol baca: ukuran font, mode kontras tinggi, dan *Jump to Slide*. |

**Core Backend yang Masuk MVP (Deadline 23 Nov):**
- Upload file ke Supabase Storage & simpan metadata dokumen.
- Inspeksi otomatis `.pptx` (OpenXML `<m:oMath>` deterministik, deteksi gambar tanpa alt, deteksi slide tanpa judul) dan `.pdf` (`PyMuPDF`).
- Pemanggilan Vision LLM selektif hanya untuk gambar tanpa alt-text & rumus bitmap.
- Validasi sintaks LaTeX deterministik di Node.js pakai **Temml** (dengan maks. 1x *auto-retry* jika error sintaks).
- Generasi & publikasi halaman HTML5 + MathML.

---

### B. Disiapkan untuk `FINAL` (Dibagi 2 Tahap Sesuai Aturan STACK 2026)

#### Tahap 1 — `PRE-FINAL` (Dikerjakan 7 – 15 Des, Setelah Lolos Top 10)
Melengkapi fitur kolaborasi & reliabilitas demo sebelum *check-in* Final Day:

| Path Website | Fitur yang Ditambahkan di Pre-Final |
|---|---|
| `/courses` | - Fitur **`Join via Invite Code`** untuk masuk kelas/ruang privat. |
| `/courses/[courseId]/members` *(Path Baru)* | - Halaman manajemen anggota kelas oleh Course Owner (`lecturer`): lihat daftar anggota, ubah role (`lecturer`, `assistant`, `volunteer`, `student`), hapus anggota, dan generate/reset `invite_code`.<br>- Penegakan penuh **Supabase Row Level Security (RLS)** termasuk isolasi mode `private_accommodation`. |
| `/courses/[courseId]/docs/[docId]/read` | - Tombol **`Flag Element`** di setiap gambar/rumus untuk mahasiswa melapor jika ada deskripsi atau pembacaan yang kurang jelas (kategori: `unclear_alt`, `math_readout_issue`, `broken_order` + catatan). |
| `/courses/[courseId]/docs/[docId]/review` | - Tab/filter **`Flagged by Student`**, tombol `Approve & Resolve Flag`, dan **`Re-Publish`** (naik versi `v1` $\to$ `v2`). |
| *Non-UI / Infra* | - **Docker Localhost Offline Fallback** (server lokal + cache demo sintetis agar demo aman jika Wi-Fi venue Bandung bermasalah). |

#### Tahap 2 — `FINAL DAY BUILD SESSION` (Dikerjakan LIVE di Lokasi, 16 Des)
Tepat **2 fitur substantif & modular** yang menempel ke halaman yang sudah ada (mudah dilihat juri di *git diff* & tidak merusak MVP):

| ID & Nama Fitur | Lokasi Path | Penjelasan Fitur |
|---|---|---|
| **`P1-01` Chart-to-Semantic HTML Table Extractor** | `/review` & `/read` | - Backend FastAPI mengekstrak data dari grafik batang/garis (`chart_image`) menjadi JSON.<br>- Di `/review`: muncul kartu editor tabel mini agar asisten bisa memverifikasi angka grafik.<br>- Di `/read`: grafik dilengkapi tabel HTML semantik (`<table>`, `<caption>`, `<th scope="col">`) agar pengguna screen reader bisa membaca data per baris & kolom. |
| **`P1-02` Formula Risk Highlighter & Ringkasan Struktur ID** | `/review` | - Sorotan otomatis pada token LaTeX rawan salah (`-`, `^`, `_`, `\le`, `\frac`) di editor LaTeX.<br>- Ringkasan struktur rumus berbahasa Indonesia (misal: *"Pecahan dengan integral tentu di pembilang"*) untuk mempercepat pengecekan visual asisten. |

---

### C. Explicitly Out-of-Scope (TIDAK Dibuat Sampai Final)
Agar tidak *over-engineering*, fitur berikut **hanya ditulis sebagai Roadmap pasca-lomba**:
- Global Super-Admin / Dashboard ULD tingkat universitas.
- Live captioning & transkripsi audio kuliah.
- Ekspor ulang ke Tagged PDF (PDF/UA) atau Braille (BRF/PEF) & integrasi LTI LMS.
- Notifikasi email/WA dan penyimpanan data medis/status disabilitas user.

---

## 3. Rekomendasi Timeline Kerja

### A. Sprint Semifinal (20 Nov – 30 Nov 2026)

> **Prinsip untuk Proposal:** Jangan menunggu MVP selesai tanggal 23 baru mulai menulis. Sekitar **70% bahan Proposal sudah tersedia di [Equadoc.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/Equadoc.md)**, sehingga Proposal dikerjakan paralel sejak hari ini, lalu tinggal diisi screenshot & data uji setelah MVP selesai.

| Tanggal | Role 3 & 4 (MVP) | Role 2 (Proposal) | Role 1 (Video) | Milestone |
|---|---|---|---|---|
| **20 Nov** | Setup repo, DB Supabase, kontrak API Frontend $\leftrightarrow$ FastAPI, & struktur 6 path MVP. | Buat kerangka (*outline*) & mulai tulis bagian Problem, Evidence, Solution, & Architecture dari `Equadoc.md`. | Susun konsep, skrip dasar, daftar aset, & siapkan slide STEM sintetis. | Fondasi jalan paralel |
| **21–22 Nov** | Bangun parser `.pptx`/`.pdf` + Vision LLM + validator Temml + UI `/review` & `/read`. | Lanjutkan penulisan bagian Technical Design, Scope Triage, Risks, & Compliance. | Siapkan seluruh aset grafis, template visual, & rekaman elemen non-demo. | Core fitur tersambung |
| **23 Nov** | **Integrasi end-to-end, uji coba dengan slide sintetis, & MVP FREEZE.** | Finalisasi draft 70% bagian non-MVP; siapkan slot untuk screenshot & hasil uji. | **Mulai produksi:** koordinasi dengan Dev untuk alur demo yang akan direkam. | **DEADLINE MVP** |
| **24–25 Nov** | *Bug fixing* cepat + jalankan uji benchmark akurasi rumus (`evidence/pilot-formula`). | Masukkan screenshot nyata MVP, hasil benchmark rumus, progres jujur, & rencana Final Day. | Rekam *screen recording* MVP + audio NVDA MathCAT + rekaman anggota tim. | Bahan lengkap |
| **26–27 Nov** | Bantu review teknis isi Proposal & cek keakuratan demo di Video. | Penyelesaian draft 100% Proposal + layout rapi + cek kelengkapan referensi. | Editing utama Video (gabungkan demo, aset grafis, audio, & subtitle). | Draft lengkap 100% |
| **28–29 Nov** | **Review bersama seluruh tim:** cek konsistensi data (`Equadoc.md` = Proposal = Video), *proofread* Bahasa Inggris, tanda tangan *Declaration of Originality*, & revisi akhir video. | Review & finalisasi PDF Proposal. | Revisi akhir & final render Video. | **Siap Submit** |
| **30 Nov** | Stand by cek berkas akhir. | **Submit PDF Proposal** sebelum sore (target maks. 18.00 WIB, *buffer* dari deadline 23.59 WIB). | **Submit Video** & arsipkan bukti submit. | **DEADLINE SEMIFINAL** |

### B. Ringkasan Menuju Final (Setelah Semifinal)

| Tanggal | Fokus Tim |
|---|---|
| **7 Des 2026** | Pengumuman Top 10 & konfirmasi keberangkatan Final Day (Bandung). |
| **7 – 15 Des 2026** | Selesaikan fitur **`PRE-FINAL`** (`/members` + RLS, `Flag Element`, Docker offline fallback), siapkan deck presentasi, dan gladi demo + Q&A. |
| **16 Des 2026** | **Final Day:** Check-in commit awal $\to$ Build Session (`P1-01` & `P1-02`) $\to$ Commit akhir & update `README.md` $\to$ Pitching & Live Demo. |
