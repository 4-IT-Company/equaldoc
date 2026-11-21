# Akses ♿

> **Make course content accessible at the source: readable slides for blind students, accurate captions for deaf students, from one course knowledge base.**

Akses membantu dosen dan asisten membuat materi kuliah yang bisa diakses mahasiswa disabilitas **sejak dari sumbernya**, bukan menunggu mahasiswa meminta satu per satu. Ada dua modul yang berbagi satu basis pengetahuan per mata kuliah:

1. **Akses Docs**: memeriksa slide/PDF kuliah, menandai masalah aksesibilitas (halaman hasil scan, gambar tanpa deskripsi, **persamaan matematika berupa gambar**), lalu menghasilkan versi HTML yang terbaca screen reader.
2. **Akses Captions**: caption kuliah yang **mengenal istilah mata kuliah**. Glosarium dibangun otomatis dari slide yang diunggah, sehingga istilah teknis dan campuran Indonesia–Inggris tidak salah ditranskrip.

| Parameter | Detail |
|---|---|
| Kompetisi | STACK 2026 (GDGoC ITB) |
| Case | **Case 1: Smarter Campus and Learning** |
| Area masalah case | *Learning materials that are difficult to access* |
| Pertanyaan case | *"How might we help students learn, collaborate, and access campus opportunities more effectively?"* |
| Platform | Web app (responsif, **wajib memenuhi WCAG 2.2 AA sendiri**) |
| Status | Ideasi. Belum ada kode. Semua kode dibuat baru untuk STACK 2026. |

> ⚠️ Semua deliverable lomba (abstrak, proposal, video, README repo, slide, pitch) wajib **full English**. Dokumen ini dokumen kerja internal.

> ⚠️ Nama "Akses" masih nama kerja. Cek ketersediaan dan kemiripan dengan produk lain (lihat §20).

---

## 📌 Daftar Isi
1. [Masalah](#-1-masalah)
2. [Insight Kunci](#-2-insight-kunci)
3. [Target Pengguna & Persona](#-3-target-pengguna--persona)
4. [Analisis Kompetitor](#-4-analisis-kompetitor)
5. [Value Proposition & Diferensiasi](#-5-value-proposition--diferensiasi)
6. [Core User Journey](#-6-core-user-journey)
7. [Cakupan Fitur (Scope Management)](#-7-cakupan-fitur-scope-management)
8. [Arsitektur Teknis](#-8-arsitektur-teknis)
9. [Model Data](#-9-model-data)
10. [Logika Inti](#-10-logika-inti)
11. [Privasi, Keamanan & Hak Cipta](#-11-privasi-keamanan--hak-cipta)
12. [Risiko & Mitigasi](#-12-risiko--mitigasi)
13. [Validasi & Metrik Dampak](#-13-validasi--metrik-dampak)
14. [Timeline & Milestone](#-14-timeline--milestone)
15. [Pembagian Peran Tim](#-15-pembagian-peran-tim)
16. [Rencana Final Day](#-16-rencana-final-day)
17. [Naskah Demo & Narasi Pitch](#-17-naskah-demo--narasi-pitch)
18. [Antisipasi Pertanyaan Juri](#-18-antisipasi-pertanyaan-juri)
19. [Rencana AI Disclosure](#-19-rencana-ai-disclosure)
20. [Hal yang Harus Diverifikasi](#-20-hal-yang-harus-diverifikasi)

---

## 🔥 1. Masalah

### Pernyataan masalah
Mahasiswa disabilitas sensorik menerima materi dan perkuliahan dalam format yang **tidak bisa mereka akses**, padahal regulasi sudah mewajibkan akomodasi yang layak.

**Mahasiswa tunanetra / low vision (pengguna screen reader)**
| Bentuk materi | Yang terjadi di screen reader |
|---|---|
| PDF hasil scan (fotokopi buku, catatan tulisan tangan) | Dibaca "graphic… graphic…", tidak ada teks sama sekali |
| Slide berisi gambar tanpa deskripsi (diagram, grafik, skema rangkaian) | Informasinya hilang total |
| **Persamaan matematika yang di-paste sebagai gambar** | Tidak terbaca. Di jurusan STEM, ini sebagian besar isi materi. |
| Slide tanpa struktur judul | Tidak bisa navigasi per bagian, harus mendengarkan dari awal |
| Kontras rendah, font kecil | Sulit bagi pengguna low vision |

**Mahasiswa Tuli / hard of hearing**
| Situasi | Yang terjadi |
|---|---|
| Kuliah tatap muka tanpa juru bahasa isyarat atau notulis | Bergantung pada catatan teman, yang tidak selalu ada |
| Caption otomatis (Live Transcribe, Meet, YouTube) | Salah pada **istilah teknis** ("gradient descent" → "gradien di sen"), **campuran Indonesia–Inggris**, nama variabel, dan simbol |
| Rekaman kuliah | Sering tanpa caption, atau caption otomatis yang tidak dikoreksi |

### Dampak yang dirasakan (hipotesis, divalidasi di §13)
- Mahasiswa disabilitas butuh waktu berkali lipat untuk mendapatkan isi materi yang sama, atau tidak mendapatkannya sama sekali.
- Ketergantungan pada teman atau relawan yang tidak selalu tersedia, terutama menjelang ujian.
- Risiko tertinggal, nilai turun, hingga putus kuliah. Program studi STEM paling sulit diakses karena muatan matematika dan diagram.
- Dosen sebenarnya mau membantu, tetapi **tidak tahu masalahnya ada di mana dan cara memperbaikinya**.

### Kerangka regulasi (alasan kampus butuh solusi)
- UU No. 8 Tahun 2016 tentang Penyandang Disabilitas.
- PP No. 13 Tahun 2020 tentang Akomodasi yang Layak untuk Peserta Didik Penyandang Disabilitas *(verifikasi isi)*.
- Permendikbudristek No. 48 Tahun 2023 tentang Akomodasi yang Layak bagi Peserta Didik Penyandang Disabilitas, termasuk kewajiban Unit Layanan Disabilitas (ULD) *(verifikasi isi)*.

Regulasinya ada, tetapi **alat kerja sehari-hari untuk dosen belum ada**.

### Kenapa masalah ini nyata
Bukti dikumpulkan sebelum abstrak lewat **audit file materi kuliah** dan **uji akurasi caption**, yang bisa dikerjakan tim sendiri (lihat §13.1). **Jangan menulis angka di abstrak sebelum datanya ada.**

---

## 💡 2. Insight Kunci

> **Perbaiki di sumbernya, sekali, untuk semua.**

Model yang berjalan sekarang bersifat **reaktif**: mahasiswa disabilitas meminta file yang aksesibel, relawan atau ULD mengonversinya, mahasiswa menunggu. Ini diulang untuk setiap file, setiap semester, setiap mahasiswa. Kalau satu slide diperbaiki oleh dosen sebelum diunggah, **semua mahasiswa di semester itu dan semester berikutnya** langsung mendapat manfaatnya.

Insight kedua:

> **Slide kuliah sudah memuat kosakata yang dibutuhkan caption.**

Caption otomatis gagal karena tidak tahu konteks mata kuliah. Padahal semua istilah teknis yang akan diucapkan dosen sudah tertulis di slide-nya. Begitu slide diunggah untuk diperiksa aksesibilitasnya, kita bisa sekaligus membangun **glosarium mata kuliah** yang membuat caption jauh lebih akurat. Kedua modul saling menguatkan, bukan dua produk yang ditempel.

Insight ketiga (*curb-cut effect*):

> **Yang dibangun untuk disabilitas dipakai semua orang.**

Caption membantu mahasiswa yang bukan penutur asli, yang duduk di belakang kelas yang bising, atau yang mengulang materi. HTML aksesibel lebih enak dibaca di HP dan bisa dicari. Persamaan dalam LaTeX bisa disalin. Penerima manfaat jauh lebih banyak dari jumlah mahasiswa disabilitas terdaftar.

---

## 👥 3. Target Pengguna & Persona

### Persona utama A: Mahasiswa tunanetra di jurusan STEM
- Memakai NVDA di laptop dan TalkBack di HP.
- **Kebutuhan:** membaca slide dan persamaan secara mandiri, bernavigasi per judul, tanpa menunggu relawan.
- **Frustrasi:** slide penuh rumus berupa gambar. Harus meminta teman membacakan, sering mendekati ujian.

### Persona utama B: Mahasiswa Tuli / hard of hearing
- Mengandalkan caption, catatan teman, dan membaca gerak bibir.
- **Kebutuhan:** caption yang akurat untuk istilah teknis, transkrip setelah kuliah untuk belajar ulang.
- **Frustrasi:** caption otomatis kacau tepat di bagian paling penting, yaitu istilah dan rumus.

### Persona sumber: Dosen / asisten
- Menyiapkan slide (sering ekspor PowerPoint/LaTeX ke PDF), mengunggah ke LMS.
- **Kebutuhan:** tahu apa yang salah dan bisa memperbaikinya dalam hitungan menit, bukan jam.
- **Peran di Akses:** memeriksa dan mempublikasikan materi aksesibel, menyetujui hasil perbaikan AI, membuka sesi caption.

### Persona pendukung: Relawan / pendamping sebaya
- Mahasiswa yang membantu meninjau deskripsi gambar, rumus, dan koreksi caption.
- **Kebutuhan:** tugas jelas dan singkat, jam kontribusinya diakui (sertifikat/SKKM).

### Persona fase lanjut: Staf ULD / program studi
- **Kebutuhan:** tahu mata kuliah mana yang materinya belum aksesibel, sebagai bukti pemenuhan akomodasi.
- **Tidak menjadi prasyarat.** Produk tetap berguna tanpa adopsi institusi.

### Penerima manfaat tidak langsung
Mahasiswa dengan cedera sementara (misalnya tangan patah), mahasiswa dengan disleksia, penutur bukan asli, mahasiswa yang absen, dan siapa saja yang membaca materi di HP.

---

## 🥊 4. Analisis Kompetitor

| Alternatif | Kelebihan | Celah yang diisi Akses |
|---|---|---|
| **Anthology Ally** (integrasi LMS, termasuk Moodle) | Skor aksesibilitas untuk dosen, format alternatif otomatis | Lisensi institusi berbayar. Fokus konten berbahasa Inggris. Dukungan rumus matematika terbatas *(verifikasi)*. Tidak ada caption. |
| **Microsoft Accessibility Checker** (di Office) | Gratis, ada di PowerPoint/Word | Hanya untuk file Office, bukan PDF hasil ekspor atau scan. Tidak memperbaiki rumus. Tidak menghasilkan versi alternatif. |
| **Adobe Acrobat Pro / PAC (PDF Accessibility Checker)** | Pemeriksaan PDF detail berbasis standar | Untuk ahli, bukan dosen. Acrobat berbayar. Memeriksa tanpa memperbaiki isi (rumus, deskripsi gambar). |
| **Mathpix / Equatio** | Konversi gambar rumus ke LaTeX sangat bagus | Alat terpisah dan berbayar, bukan alur kerja materi kuliah. Tidak ada keluaran aksesibel yang siap dibagikan. |
| **Google Live Transcribe / Meet / YouTube auto caption** | Gratis, real-time, mendukung bahasa Indonesia | Tidak tahu kosakata mata kuliah. Lemah pada campuran bahasa dan istilah teknis. Tidak ada koreksi bersama. |
| **Notulis relawan / juru bahasa isyarat** | Akurat, manusiawi | Jumlah terbatas, mahal, tidak selalu ada untuk setiap kelas. |
| **Konversi manual oleh ULD/relawan** | Hasil bisa sangat baik | Reaktif, lambat, diulang setiap semester. Tidak skalabel. |

**Posisi Akses:** bukan pengganti juru bahasa isyarat atau ULD, melainkan **alat kerja di sisi sumber** yang membuat sebagian besar materi aksesibel sebelum ada yang perlu meminta. Fokus pada konten **STEM berbahasa Indonesia**: rumus, diagram, dan istilah teknis campuran bahasa.

---

## 🎯 5. Value Proposition & Diferensiasi

**Satu kalimat (English, untuk pitch):**
> *"Akses lets lecturers make their slides readable by screen readers and their lectures accurately captioned, in minutes, using one knowledge base built from their own course materials."*

**Versi pendek:**
> *"Accessible at the source: fix it once, for every student."*

### Empat pembeda utama
1. **Perbaikan di sumber, bukan permintaan per mahasiswa.** Dosen memeriksa dan memperbaiki sekali, semua mahasiswa mendapat manfaat.
2. **STEM-first.** Rumus berupa gambar diubah menjadi LaTeX → MathML yang bisa dinavigasi screen reader, dengan tinjauan berdampingan sebelum dipublikasikan.
3. **Caption yang mengenal mata kuliah.** Glosarium dibangun otomatis dari slide, ditambah koreksi mahasiswa. Semakin sering dipakai, semakin akurat.
4. **Bahasa Indonesia dan campuran bahasa sebagai kasus utama**, bukan tambahan.

### Prinsip produk
- **Manusia selalu menyetujui.** AI hanya membuat draf deskripsi dan rumus. Tidak ada yang dipublikasikan tanpa ditinjau.
- **Tidak perlu mengungkapkan disabilitas.** Versi aksesibel tersedia untuk semua anggota kelas. Akses tidak menyimpan status disabilitas siapa pun.
- **Tetap berguna tanpa dosen.** Mahasiswa atau relawan bisa mengunggah file sendiri lewat jalur permintaan (Journey D).
- **Produk aksesibilitas wajib aksesibel.** Seluruh UI Akses diuji dengan NVDA dan keyboard saja.

---

## 🧭 6. Core User Journey

### Journey A: Dosen memeriksa dan memperbaiki slide (alur inti, harus sempurna saat demo)
```
[Dosen]  →  Unggah PDF slide  →  [Akses: Pemeriksaan]
                                        │
                           Analisis per halaman (≤ 60 detik)
                                        │
          Laporan: skor + daftar masalah per halaman (dipetakan ke WCAG)
                                        │
            AI menyiapkan perbaikan: OCR • deskripsi gambar • rumus → LaTeX
                                        │
        Tinjau berdampingan (asli vs hasil) → [Setujui] / [Edit] / [Lewati]
                                        │
      Terbitkan versi HTML aksesibel + glosarium mata kuliah diperbarui
                                        │
                     Link dibagikan ke kelas (bersama PDF asli)
```
1. Dosen atau asisten mengunggah PDF slide ke ruang mata kuliah.
2. Akses menampilkan **laporan**: skor aksesibilitas, jumlah masalah per jenis, dan thumbnail halaman yang ditandai.
3. Untuk setiap masalah, Akses menyiapkan draf perbaikan. Rumus ditampilkan berdampingan: gambar asli vs hasil render LaTeX.
4. Dosen menyetujui per item atau sekaligus untuk item dengan keyakinan tinggi. Item dengan keyakinan rendah ditandai kuning.
5. Dosen menekan **Terbitkan**, dan terbentuk halaman HTML aksesibel dengan judul terstruktur, teks alternatif, dan rumus MathML.

### Journey B: Mahasiswa tunanetra membaca materi
1. Mahasiswa membuka link versi aksesibel dengan NVDA/TalkBack.
2. Navigasi per judul (satu judul per slide), mendengar deskripsi gambar, dan **menjelajahi rumus per bagian** (pembilang, penyebut, pangkat) lewat MathML.
3. Kalau ada deskripsi yang membingungkan, mahasiswa menekan **Laporkan bagian ini**. Laporan masuk ke antrean dosen/relawan.

### Journey C: Caption kuliah dengan glosarium mata kuliah
1. Sebelum kuliah, glosarium sudah terisi dari slide yang diunggah (misal: *gradient descent*, *learning rate*, *eigenvalue*, *Big-O*).
2. Asisten atau dosen membuka **Ruang Caption** di laptop kelas dan menyalakan mikrofon (dengan indikator rekaman yang jelas).
3. Mahasiswa memindai QR dan melihat caption di HP atau laptop masing-masing. Istilah dari glosarium ditebalkan.
4. Setelah kuliah, transkrip diproses ulang untuk akurasi lebih tinggi. Mahasiswa bisa mengoreksi kata yang salah. Koreksi istilah masuk ke glosarium (termasuk "terdengar seperti" apa).
5. Transkrip tersedia untuk belajar ulang dan bisa diekspor (VTT/teks).

### Journey D: Jalur permintaan (tanpa dosen)
1. Mahasiswa atau relawan mengunggah file yang belum aksesibel ke ruang mata kuliah.
2. Pipeline yang sama berjalan. Relawan yang meninjau dan menyetujui, bukan dosen.
3. Hasilnya tersedia untuk semua anggota kelas. Ini jawaban atas *cold start* kalau dosen belum ikut.

---

## 🧱 7. Cakupan Fitur (Scope Management)

> Rubrik Final memberi bobot **30% untuk Functionality & Reliability**. Dua modul berarti risiko scope ganda. **Akses Docs adalah inti.** Akses Captions dibangun dengan versi pasca-kuliah dulu (lebih andal), live menyusul.

### P0: MVP (harus jadi sebelum Final Day, 16 Des)
| Fitur | Keterangan |
|---|---|
| Auth & ruang mata kuliah | Google OAuth, buat/gabung lewat link, peran dosen/asisten/mahasiswa/relawan |
| Pemeriksaan PDF | Deteksi halaman scan, gambar, rumus berupa gambar, PDF tanpa struktur/bahasa, kontras rendah, font kecil |
| Laporan aksesibilitas | Skor + daftar masalah per halaman, dipetakan ke kriteria WCAG |
| Perbaikan berbantuan AI | OCR halaman scan, draf deskripsi gambar, rumus → LaTeX → MathML |
| Tinjauan berdampingan | Asli vs hasil, setujui/edit/lewati, tanda keyakinan rendah |
| Keluaran HTML aksesibel | Judul terstruktur, alt text, MathML, bahasa halaman, lulus uji NVDA |
| Glosarium mata kuliah | Ekstraksi istilah dari slide, bisa diedit dosen |
| Caption pasca-kuliah | Unggah rekaman audio → transkrip dengan bias glosarium + koreksi LLM terbatas |
| Data demo | Slide sintetis buatan tim (3 mata kuliah STEM), rekaman kuliah sintetis yang diucapkan anggota tim |

### P1: dikerjakan saat periode perbaikan (7–16 Des)
| Fitur | Keterangan |
|---|---|
| Ruang Caption live | Mikrofon → potongan audio → caption mendekati real-time ke semua penonton via Realtime |
| Koreksi caption bersama | Mahasiswa mengoreksi kata, istilah baru masuk glosarium |
| Jalur permintaan (Journey D) | Unggah oleh mahasiswa/relawan, peninjauan oleh relawan |
| Laporan dari pembaca | Tombol "Laporkan bagian ini" di HTML aksesibel |
| Input PPTX | Membaca alt text dan judul slide langsung dari file PowerPoint |

### P2: disimpan untuk build session Final Day (fitur substantif, progresnya terlacak di commit)
| Fitur | Kenapa cocok untuk build session |
|---|---|
| **Dashboard ULD / prodi** | Agregat skor per mata kuliah, mandiri, visual saat demo |
| **Grafik → tabel data** | Ekstraksi data dari grafik batang/garis menjadi tabel yang bisa dibaca screen reader |
| **Ekspor caption + pemutar video** | VTT untuk rekaman kuliah, melengkapi alur end-to-end |

### Di luar cakupan (sengaja tidak dikerjakan)
- Memperbaiki PDF menjadi *tagged PDF* yang sempurna (masalah teknis yang dikenal sulit). Keluaran kita HTML aksesibel.
- Penerjemahan otomatis ke bahasa isyarat (BISINDO). Bukan pengganti juru bahasa isyarat.
- Output Braille, audio book, dan aplikasi native.
- Integrasi langsung ke LMS kampus (tidak ada akses resmi). Dosen cukup menempel link.

---

## 🏗️ 8. Arsitektur Teknis

```mermaid
graph TB
    subgraph Client ["Client (Web, WCAG 2.2 AA)"]
        UI["Next.js UI<br/>Upload • Report • Review • Accessible Viewer • Caption Room"]
        MIC["Caption Host<br/>MediaRecorder (audio chunks)"]
    end

    subgraph Server ["Next.js App Router (Vercel)"]
        API["Route Handlers / Server Actions<br/>Validasi Zod"]
        RENDER["HTML Builder<br/>Temml/KaTeX → MathML"]
        CAP["Caption Service<br/>STT + glossary bias + LLM correction"]
    end

    subgraph Worker ["Document Worker (Python, FastAPI)"]
        ANALYZE["Analyzer<br/>PyMuPDF • pikepdf"]
        CHECKS["Rule-based Checks<br/>(deterministik)"]
        FIX["Fix Drafts<br/>OCR • alt text • rumus → LaTeX"]
        GLOSS["Glossary Extractor"]
    end

    subgraph Data ["Supabase"]
        AUTH["Auth (Google OAuth)"]
        PG[("PostgreSQL + RLS")]
        RT["Realtime<br/>(broadcast caption live)"]
        ST["Storage (private)<br/>PDF sumber • HTML • audio sementara"]
    end

    LLM["Multimodal LLM<br/>(Gemini Flash, bisa diganti)"]
    STT["Speech-to-Text<br/>(Whisper / Google STT, bisa diganti)"]

    UI --> API
    MIC --> API --> CAP --> STT
    CAP --> LLM
    CAP --> RT --> UI
    API --> Worker
    ANALYZE --> CHECKS
    FIX --> LLM
    Worker --> PG
    Worker --> ST
    API --> RENDER --> ST
    API --> PG
    UI --> AUTH
```

### Tech stack
| Lapisan | Pilihan | Alasan |
|---|---|---|
| Frontend | Next.js (App Router) + React + Tailwind + komponen aksesibel (Radix/shadcn) | Cepat dibangun, komponen Radix sudah memperhatikan ARIA |
| Backend | Next.js Route Handlers / Server Actions | Satu repo untuk UI dan API |
| Document worker | Python + FastAPI + PyMuPDF + pikepdf | Analisis PDF (teks, gambar, font, warna, struktur tag) jauh lebih lengkap di Python |
| OCR | LLM multimodal, fallback Tesseract (`ind` + `eng`) | Tesseract tetap jalan tanpa internet/kuota |
| Rumus | LLM multimodal → LaTeX, validasi dengan parser Temml/KaTeX, keluaran MathML | MathML bisa dinavigasi screen reader |
| Caption | STT dengan bias kosakata (prompt Whisper / phrase set Google STT) + koreksi LLM yang dibatasi glosarium | Provider bisa diganti, logika glosarium milik kita |
| Database | Supabase PostgreSQL + Row Level Security | Materi dan transkrip hanya untuk anggota kelas |
| Realtime | Supabase Realtime (broadcast) | Caption live ke banyak penonton |
| Storage | Supabase Storage (bucket privat) | PDF sumber, HTML hasil, audio sementara |
| Validasi | Zod | Satu skema untuk form, API, dan output LLM |
| Testing | Vitest + pytest (aturan pemeriksaan, glosarium) + Playwright + **axe-core** (aksesibilitas UI) + uji manual NVDA | Reliabilitas demo dan bukti aksesibilitas |
| Deploy | Vercel (Next.js) + Cloud Run/Railway (worker) + Supabase (region Singapura) | Latensi rendah dari Indonesia |

> Catatan: Google Technologies bersifat opsional dan **tidak menambah poin otomatis**. Pilihan di atas berdasarkan kemampuan teknis dan keandalan.

> Catatan caption live: Vercel serverless tidak cocok untuk koneksi streaming panjang. Desain P1 memakai **potongan audio 6–8 detik** (mendekati real-time, latensi beberapa detik). Kalau butuh streaming sungguhan, pindahkan Caption Service ke worker yang berjalan terus.

---

## 🗄️ 9. Model Data

```mermaid
erDiagram
    users ||--o{ course_members : joins
    courses ||--o{ course_members : has
    courses ||--o{ documents : contains
    documents ||--o{ issues : has
    issues ||--o| fixes : "resolved by"
    documents ||--o{ accessible_outputs : publishes
    accessible_outputs ||--o{ reader_reports : receives
    courses ||--o{ glossary_terms : owns
    courses ||--o{ lectures : has
    lectures ||--o{ caption_segments : contains
    caption_segments ||--o{ caption_corrections : receives

    users {
        uuid id PK
        text full_name
        jsonb volunteer_hours "opsional, untuk relawan"
    }
    courses {
        uuid id PK
        text course_code
        text course_name
        text term "Ganjil 2026/2027"
        text language "id | en | mixed"
        text invite_token_hash
    }
    course_members {
        uuid course_id FK
        uuid user_id FK
        text role "lecturer | assistant | student | volunteer"
    }
    documents {
        uuid id PK
        uuid course_id FK
        uuid uploaded_by FK
        text storage_path
        int page_count
        real score "0-100"
        text status "analyzing | reviewing | published"
    }
    issues {
        uuid id PK
        uuid document_id FK
        int page
        text kind "scanned_page | image_no_alt | equation_image | untagged | no_lang | low_contrast | small_font"
        text wcag "1.1.1 | 1.3.1 | 1.4.3 | 3.1.1 ..."
        jsonb bbox "lokasi di halaman"
        text status "open | fixed | dismissed"
    }
    fixes {
        uuid id PK
        uuid issue_id FK
        text kind "ocr_text | alt_text | latex | heading"
        text ai_draft
        real confidence
        text final_value
        uuid reviewed_by FK
        timestamptz reviewed_at
    }
    accessible_outputs {
        uuid id PK
        uuid document_id FK
        int version
        text html_path
        timestamptz published_at
    }
    reader_reports {
        uuid id PK
        uuid output_id FK
        text anchor "id elemen di HTML"
        text message
        text status "open | resolved"
    }
    glossary_terms {
        uuid id PK
        uuid course_id FK
        text term
        text_array sounds_like "salah dengar yang pernah dikoreksi"
        text source "slide | correction | manual"
        int frequency
    }
    lectures {
        uuid id PK
        uuid course_id FK
        timestamptz started_at
        text mode "live | upload"
        bool consent_confirmed
    }
    caption_segments {
        uuid id PK
        uuid lecture_id FK
        int t_start_ms
        int t_end_ms
        text raw_text
        text corrected_text
    }
    caption_corrections {
        uuid id PK
        uuid segment_id FK
        uuid user_id FK
        text original_word
        text corrected_word
    }
```

Catatan: **tidak ada kolom status disabilitas** di tabel mana pun. Ini disengaja (lihat §11).

---

## ⚙️ 10. Logika Inti

### 10.1 Pemeriksaan dokumen (deterministik, bukan AI)
Semua pemeriksaan dasar berbasis aturan agar hasilnya konsisten dan bisa diuji. AI hanya dipakai untuk **membuat draf perbaikan** dan mengklasifikasi gambar.

| Pemeriksaan | Metode | WCAG |
|---|---|---|
| Halaman hasil scan | Gambar menutupi > 80% halaman **dan** teks yang bisa diekstrak < 20 karakter | 1.1.1, 1.4.5 |
| Gambar tanpa deskripsi | PDF tanpa tag struktur → semua gambar di atas ukuran minimum dianggap tanpa alt | 1.1.1 |
| Rumus berupa gambar | Gambar kecil sebaris dengan teks, atau diklasifikasi "math" oleh LLM vision | 1.1.1 |
| Tanpa struktur dokumen | Tidak ada `StructTreeRoot` / tag | 1.3.1 |
| Urutan baca | Blok teks berurutan tidak wajar (kolom bertumpuk) | 1.3.2 |
| Bahasa tidak diset | Tidak ada atribut `/Lang` | 3.1.1 |
| Kontras rendah | Warna span teks vs sampel piksel latar < 4.5:1 (teks besar < 3:1) | 1.4.3 |
| Font terlalu kecil | Ukuran span di bawah ambang relatif terhadap ukuran halaman | (praktik baik) |

**Skor dokumen** = 100 − Σ (bobot jenis masalah × jumlah halaman terdampak / total halaman), dibatasi 0–100. Bobot awal: halaman scan dan rumus berupa gambar paling berat, karena kontennya hilang total.

### 10.2 Pipeline rumus (fitur pembeda utama)
```
Gambar rumus (crop dari halaman)
   │
   ├─ 1. LLM multimodal → LaTeX (structured output: { latex, confidence })
   ├─ 2. Validasi sintaks: parse dengan Temml/KaTeX
   │        gagal → coba ulang sekali → masih gagal → tandai "perlu manual"
   ├─ 3. Render balik LaTeX → gambar, tampilkan BERDAMPINGAN dengan aslinya
   ├─ 4. Peninjau setujui / edit LaTeX (preview langsung) / lewati
   └─ 5. Keluaran: MathML di HTML + LaTeX tersimpan (bisa disalin mahasiswa)
```
**Kenapa render balik:** peninjau tidak perlu bisa membaca LaTeX. Cukup membandingkan dua gambar secara visual. Ini membuat tinjauan oleh dosen non-teknis atau relawan tetap cepat.

### 10.3 Draf deskripsi gambar
- LLM menerima gambar **plus konteks** (judul slide, teks di sekitarnya, nama mata kuliah) agar deskripsi relevan, bukan "gambar sebuah diagram".
- Jenis gambar diklasifikasi dulu: dekoratif (alt kosong), foto, diagram/alur, grafik, tabel berupa gambar.
- Grafik dan diagram kompleks **selalu** ditandai untuk ditinjau, tidak pernah disetujui massal.

### 10.4 Glosarium mata kuliah
1. Ekstraksi kandidat dari teks slide: frasa berbahasa Inggris di tengah teks Indonesia, akronim, istilah berhuruf kapital, nama variabel/fungsi, istilah yang sering muncul.
2. LLM membersihkan daftar (buang kata umum, gabungkan varian).
3. Dosen bisa menambah atau menghapus istilah.
4. Setiap koreksi caption yang mengganti kata menjadi istilah glosarium menyimpan **"terdengar seperti"** (misal: "gradien di sen" → *gradient descent*). Ini dipakai untuk koreksi berikutnya.

### 10.5 Pipeline caption
```
Audio (unggahan atau potongan live 6–8 detik, overlap 1 detik)
   │
   ├─ 1. STT dengan bias kosakata: N istilah glosarium teratas
   │        (prompt Whisper atau phrase set Google STT, sesuai provider)
   ├─ 2. Gabungkan potongan, buang duplikasi di area overlap
   ├─ 3. Koreksi LLM TERBATAS:
   │        hanya boleh mengganti kata dengan istilah glosarium yang mirip bunyinya
   │        atau ada di daftar "terdengar seperti". Dilarang menulis ulang kalimat.
   ├─ 4. Tampilkan, istilah glosarium ditebalkan, kata hasil koreksi bisa ditelusuri
   └─ 5. Pasca-kuliah: transkripsi ulang seluruh audio untuk akurasi lebih tinggi
```
**Kenapa koreksi dibatasi:** LLM yang bebas menulis ulang bisa mengubah makna ucapan dosen. Batasan ini membuat koreksi bisa diaudit dan diuji.

### 10.6 Fallback tanpa AI
| Kegagalan | Yang tetap berjalan |
|---|---|
| LLM down / kuota habis | Pemeriksaan dan laporan tetap jalan (deterministik). OCR via Tesseract. Draf perbaikan masuk antrean. |
| Rumus gagal dikonversi | Ditandai "perlu manual", peninjau mengetik LaTeX dengan preview langsung |
| STT down | Mode unggah rekaman diproses belakangan. Untuk demo: transkrip pra-proses dari rekaman yang sama. |
| Internet venue mati | Demo lokal: worker + Supabase lokal + Tesseract. Caption memakai rekaman pra-proses. |

---

## 🔐 11. Privasi, Keamanan & Hak Cipta

| Risiko | Penanganan |
|---|---|
| Status disabilitas adalah data pribadi sensitif (data kesehatan, UU PDP No. 27/2022) | **Tidak pernah dikumpulkan.** Versi aksesibel tersedia untuk semua anggota kelas. Tidak ada kolom disabilitas di database. |
| Perekaman kuliah tanpa izin | Ruang Caption wajib konfirmasi persetujuan dosen, indikator rekaman selalu terlihat, peserta diberi tahu. |
| Audio kuliah tersimpan | Audio dihapus setelah transkripsi selesai (default). Hanya transkrip yang disimpan. |
| Materi dan transkrip bocor ke luar kelas | RLS berbasis `course_members`. Bucket storage privat dengan signed URL berumur pendek. |
| Hak cipta materi (buku hasil scan, slide dosen) | Versi aksesibel hanya untuk anggota kelas, non-komersial. Rujukan: pengecualian untuk akses penyandang disabilitas di UU Hak Cipta No. 28/2014 dan Traktat Marrakesh yang sudah diratifikasi Indonesia *(verifikasi pasal)*. |
| Data dikirim ke penyedia LLM/STT | Disclosure di kebijakan privasi. Kirim potongan minimum (crop gambar, potongan audio). Opsi "tanpa AI" untuk dosen yang keberatan. |
| Data demo | **Seluruhnya sintetis**: slide dibuat tim, rekaman diucapkan anggota tim. Tidak memakai materi dosen asli tanpa izin. Tidak ada API key di repo (`.env.example` saja). |

---

## ⚠️ 12. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Akurasi konversi rumus rendah | Tinggi | Validasi sintaks, render balik berdampingan, tinjauan manusia wajib. Ukur akurasi di dataset uji (§13.2). |
| Caption live lambat atau salah saat demo (venue bising) | Tinggi | Mikrofon eksternal. Demo utama memakai mode pasca-kuliah. Live sebagai bonus dengan rekaman cadangan. |
| Tidak bisa menjangkau mahasiswa disabilitas untuk validasi | Tinggi | Audit file dan uji caption bisa dikerjakan tim sendiri. Hubungi ULD kampus, komunitas disabilitas kampus, atau organisasi seperti Pertuni dan Gerkatin sejak hari pertama. |
| Dosen tidak mau memakai | Sedang | Jalur permintaan oleh mahasiswa/relawan (Journey D). Laporan cukup satu unggahan, perbaikan dalam hitungan menit. |
| Scope ganda (dua modul) | Tinggi | Docs adalah inti P0. Captions pasca-kuliah di P0, live di P1. Patuhi §7. |
| UI Akses sendiri tidak aksesibel | Tinggi (fatal di depan juri) | axe-core di CI, uji keyboard dan NVDA tiap milestone. |
| Screen reader membaca MathML dalam bahasa Inggris, bukan Indonesia | Sedang | Verifikasi dukungan MathCAT untuk bahasa Indonesia. Kalau belum ada, sediakan teks bacaan Indonesia sebagai alternatif opsional. |
| Juri: "Kenapa tidak pakai Ally / Office checker?" | Sedang | Lihat §18. Fokus ke STEM, bahasa Indonesia, perbaikan (bukan hanya pemeriksaan), dan caption berbasis glosarium. |

---

## 📊 13. Validasi & Metrik Dampak

### 13.1 Sebelum abstrak (5–8 Nov), untuk Problem Clarity 30%
Tiga bukti ini **bisa dikumpulkan tim sendiri**, tanpa bergantung pada akses ke mahasiswa disabilitas.

**A. Audit file materi kuliah (30–50 file, lintas jurusan, utamakan STEM)**
Sumber: materi mata kuliah tim sendiri dan teman (hanya untuk audit internal, tidak disebarkan). Catat per file:
| Kolom | Cara cek |
|---|---|
| Jurusan / jenis mata kuliah | — |
| Jumlah halaman | — |
| Halaman hasil scan (tanpa teks) | Coba blok teks, atau PyMuPDF |
| Jumlah gambar / diagram | Hitung manual atau skrip |
| Jumlah rumus berupa gambar | Hitung manual |
| PDF ber-tag? Bahasa diset? | PAC (PDF Accessibility Checker, gratis, Windows) |
| Hasil PAC (lulus/gagal per kriteria) | PAC |

Uji cepat dengan NVDA pada 5 file: berapa lama untuk menemukan satu informasi tertentu (misal "rumus di slide 12")? Rekam layar dan audio-nya. **Rekaman NVDA yang membaca "graphic, graphic, graphic" adalah bahan hook pitch yang sangat kuat.**

**B. Uji akurasi caption otomatis**
- Ambil 2–3 potongan kuliah 10 menit (rekaman sendiri dengan izin, atau video kuliah publik berbahasa Indonesia).
- Buat transkrip acuan manual.
- Jalankan Google Live Transcribe / YouTube auto caption.
- Hitung **WER** (word error rate) keseluruhan dan **Term Error Rate** (persentase istilah teknis yang salah).
- Hipotesis: term error rate jauh lebih tinggi dari WER keseluruhan. Ini membuktikan masalahnya spesifik ada di istilah.

**C. Wawancara (target 3–5 orang)**
- 1–2 mahasiswa disabilitas (tunanetra dan/atau Tuli). Jalur: ULD kampus, komunitas disabilitas kampus, Pertuni, Gerkatin, kenalan.
- 1–2 dosen atau asisten: apakah mau memakai pemeriksa? Berapa menit yang wajar untuk memperbaiki satu deck?
- Opsional: 1 staf ULD tentang alur permintaan materi saat ini dan berapa lama prosesnya.

### 13.2 Sebelum semifinal (18–30 Nov), untuk Execution & Validation 20%
**Uji akurasi rumus**
- Dataset 100 gambar rumus dari slide sintetis (variasi: pecahan, integral, matriks, notasi Big-O, subskrip).
- Metrik: % benar tanpa edit, % benar setelah satu edit kecil, % gagal.

**Uji akurasi caption dengan glosarium**
- Potongan audio yang sama dengan §13.1B.
- Bandingkan: STT generik vs STT + bias glosarium vs STT + bias glosarium + koreksi terbatas.
- Metrik utama: penurunan Term Error Rate. Pastikan WER keseluruhan tidak memburuk.

**Uji waktu perbaikan oleh dosen/asisten (3–5 peserta)**
- Deck 30 slide dengan masalah yang diketahui.
- Baseline: perbaikan manual dengan alat biasa (atau estimasi dari wawancara). Dengan Akses: waktu dari unggah sampai terbit.

**Uji kegunaan dengan pengguna screen reader (2–3 peserta, jika bisa dijangkau)**
- Tugas: temukan rumus tertentu, jelaskan isi diagram tertentu, pindah ke bagian tertentu.
- Bandingkan PDF asli vs HTML Akses: tingkat penyelesaian tugas dan waktu.

### 13.3 KPI dampak (untuk abstrak, proposal, dan pitch)
| KPI | Cara ukur |
|---|---|
| % masalah yang bisa diperbaiki otomatis (dengan persetujuan) | Data aplikasi pada dataset audit |
| Waktu membuat satu deck aksesibel | Uji waktu §13.2 |
| Akurasi konversi rumus | Dataset uji §13.2 |
| Penurunan Term Error Rate caption | Uji caption §13.2 |
| Tingkat penyelesaian tugas pengguna screen reader | Uji kegunaan §13.2 |
| Jumlah halaman materi aksesibel yang diterbitkan | Data aplikasi selama pilot |

---

## 🗓️ 14. Timeline & Milestone

| Tanggal | Milestone | Output |
|---|---|---|
| **5 Nov** | ⚠️ Batas pendaftaran | Tim 3–4 orang terdaftar, twibbon diposting |
| 5–8 Nov | Validasi cepat | Audit 30–50 file + PAC, uji caption otomatis, hubungi ULD/komunitas, 3–5 wawancara |
| 8–9 Nov | Tulis abstrak | Draf → review → final (300–500 kata, English) |
| **10 Nov** | Submit preliminary | Abstrak PDF + PDF bukti twibbon |
| 10–18 Nov | Prototipe kasar | Unggah PDF → pemeriksaan → laporan → konversi rumus → HTML (P0 awal) |
| 18 Nov | Pengumuman semifinal | — |
| 18–28 Nov | Validasi dan proposal | Dataset rumus, uji caption dengan glosarium, arsitektur final, proposal ≤ 10 halaman |
| 26–29 Nov | Video 2 menit | Demo: NVDA sebelum vs sesudah, caption generik vs Akses, narasi English |
| **30 Nov** | Submit semifinal | Proposal PDF + video |
| 7 Des | Pengumuman Top 10 | — |
| 7–15 Des | Periode perbaikan | P0 stabil, P1 (caption live, koreksi bersama, jalur permintaan), Playwright + axe-core, repo + README |
| **16 Des** | Final Day (Bandung) | Build session (P2), slide ≤ 15, pitch 10 menit + Q&A 10 menit |

---

## 🧑‍🤝‍🧑 15. Pembagian Peran Tim

| Peran | Tanggung jawab |
|---|---|
| **Product & Research Lead** | Audit file, wawancara, uji kegunaan, metrik, abstrak dan proposal, naskah pitch |
| **Frontend & Accessibility** | UI review berdampingan, HTML aksesibel, viewer caption, axe-core, uji NVDA/keyboard |
| **Document Pipeline** | Worker Python, aturan pemeriksaan + pytest, OCR, pipeline rumus, ekstraksi glosarium |
| **Speech & AI** | Pipeline caption, bias glosarium, koreksi terbatas, dataset uji akurasi caption dan rumus |

Untuk tim 3 orang, peran Speech & AI digabung dengan Document Pipeline, dan caption live digeser ke P2.

---

## 🛠️ 16. Rencana Final Day

**Sebelum datang (repo siap):**
- Commit check-in awal dibuat di lokasi (sesuai aturan).
- P0 dan P1 stabil, tes alur inti hijau, axe-core bersih, seed data terpasang.
- Branch terpisah per fitur P2 dengan rencana tugas yang jelas.

**Build session (fitur P2, dikerjakan paralel):**
| Anggota | Fitur |
|---|---|
| Frontend & Accessibility | Dashboard ULD / prodi (skor per mata kuliah) |
| Document Pipeline | Grafik → tabel data yang bisa dibaca screen reader |
| Speech & AI | Ekspor caption VTT + pemutar rekaman dengan caption |
| Product | Update README, slide, gladi demo |

**Checklist sebelum naik panggung:**
- [ ] README: instalasi, kredensial demo, keterbatasan, AI disclosure
- [ ] Slide ≤ 15 halaman (PDF), dan slide itu sendiri aksesibel
- [ ] NVDA terpasang dan audio laptop bisa diperdengarkan ke juri
- [ ] Mikrofon eksternal untuk demo caption
- [ ] Demo diuji di jaringan venue **dan** mode lokal
- [ ] Video cadangan alur inti siap diputar

---

## 🎤 17. Naskah Demo & Narasi Pitch

### Alur pitch 10 menit (draf)
| Menit | Isi |
|---|---|
| 0:00–1:30 | **Hook:** putar 15 detik NVDA membaca slide kalkulus asli (sintetis): *"graphic… graphic… graphic…"*. "This is what a blind engineering student hears in every lecture." Lalu tampilkan caption otomatis yang mengacaukan "gradient descent". |
| 1:30–3:00 | **Masalah + data:** hasil audit file (% halaman scan, % rumus berupa gambar), term error rate caption, kutipan wawancara. Insight: perbaiki di sumber. |
| 3:00–7:00 | **Demo live:** (1) unggah PDF → laporan dalam < 60 detik; (2) setujui rumus berdampingan; (3) buka HTML dengan NVDA, rumus terbaca dan bisa dijelajahi; (4) presenter mengucapkan kalimat teknis campuran bahasa, caption generik vs caption Akses berdampingan; (5) dashboard ULD (hasil build session). |
| 7:00–8:30 | **Validasi dan dampak:** akurasi rumus, penurunan term error rate, waktu perbaikan per deck, hasil uji pengguna screen reader. |
| 8:30–10:00 | **Arsitektur singkat, privasi (tanpa data disabilitas), curb-cut effect, roadmap, penutup.** |

### Momen wow
Juri memindai QR untuk masuk Ruang Caption. Presenter mengucapkan *"Jadi kita update weight-nya pakai gradient descent dengan learning rate alpha"*, dan caption yang akurat muncul di HP juri. Lalu tampilkan versi caption generik dari kalimat yang sama sebagai pembanding.

---

## ❓ 18. Antisipasi Pertanyaan Juri

| Pertanyaan | Jawaban inti |
|---|---|
| "Penggunanya terlalu sedikit, bukan?" | Curb-cut effect: caption dan HTML aksesibel dipakai mahasiswa yang absen, penutur bukan asli, pengguna HP, dan yang cedera sementara. Selain itu, regulasi mewajibkan kampus menyediakan akomodasi, jadi kebutuhannya ada di tingkat institusi. |
| "Kenapa tidak pakai Ally atau Microsoft Accessibility Checker?" | Office checker hanya untuk file Office dan tidak memperbaiki rumus. Ally berlisensi institusi dan berfokus pada konten berbahasa Inggris. Akses fokus ke STEM berbahasa Indonesia, **memperbaiki** (bukan hanya memeriksa), dan punya caption berbasis glosarium. |
| "Kalau AI salah mendeskripsikan rumus atau gambar?" | Tidak ada yang terbit tanpa tinjauan. Rumus divalidasi sintaksnya dan dirender balik berdampingan. Tunjukkan angka akurasi. |
| "Kalau dosen tidak mau memakai?" | Jalur permintaan: mahasiswa atau relawan bisa mengunggah sendiri. Untuk dosen, cukup satu unggahan dan beberapa menit peninjauan. |
| "Bagaimana dengan privasi perekaman kuliah?" | Persetujuan dosen wajib, indikator rekaman, audio dihapus setelah transkripsi, transkrip hanya untuk anggota kelas. |
| "Apakah ini melanggar hak cipta?" | Versi aksesibel hanya untuk anggota kelas dan non-komersial, sejalan dengan pengecualian untuk penyandang disabilitas di UU Hak Cipta dan Traktat Marrakesh. |
| "Kenapa tidak menerjemahkan ke bahasa isyarat?" | Bahasa isyarat (BISINDO) adalah bahasa tersendiri dan teknologi penerjemahan otomatisnya belum andal. Kami tidak mau menggantikan juru bahasa isyarat dengan sesuatu yang lebih buruk. Caption akurat adalah langkah yang bisa diandalkan hari ini. |
| "Model bisnis atau keberlanjutan?" | Gratis untuk mahasiswa dan dosen. Lisensi kampus untuk dashboard ULD dan laporan pemenuhan akomodasi. |
| "Kenapa keluarannya HTML, bukan PDF yang diperbaiki?" | Memperbaiki PDF menjadi tagged PDF yang benar adalah masalah sulit dan hasilnya tidak konsisten di berbagai pembaca. HTML dengan MathML didukung baik oleh screen reader dan nyaman di HP. |

---

## 🤖 19. Rencana AI Disclosure

Wajib dicantumkan di proposal dan `README.md` repositori.

| Alat | Peran |
|---|---|
| LLM multimodal (Gemini Flash, via Vercel AI SDK) | **Fitur produk:** draf deskripsi gambar, konversi rumus ke LaTeX, OCR, pembersihan glosarium, koreksi caption terbatas |
| Speech-to-Text (Whisper / Google STT) | **Fitur produk:** transkripsi audio kuliah |
| AI coding assistant (sebutkan yang dipakai) | Bantuan menulis kode, review, dan pembuatan tes. Seluruh kode direview tim. |
| AI untuk riset dan penulisan | Brainstorming ide, struktur dokumen, perbaikan bahasa Inggris. Isi dan data divalidasi tim. |

---

## 🔎 20. Hal yang Harus Diverifikasi

- [ ] **Apakah kampus punya ULD**, dan apakah ada staf atau mahasiswa disabilitas yang bisa diwawancarai sebelum 8 Nov?
- [ ] Isi PP 13/2020 dan Permendikbudristek 48/2023 (kewajiban ULD, materi aksesibel), untuk dikutip dengan benar
- [ ] Pasal pengecualian disabilitas di UU Hak Cipta No. 28/2014 dan status ratifikasi Traktat Marrakesh
- [ ] Fitur Anthology Ally (dukungan rumus, bahasa Indonesia) dan apakah kampus sudah memakainya
- [ ] Batas prompt kosakata Whisper dan kualitas bahasa Indonesia. Dukungan phrase set Google STT untuk `id-ID`.
- [ ] Dukungan NVDA + MathCAT untuk MathML, dan apakah ada bacaan bahasa Indonesia
- [ ] Akurasi LLM multimodal untuk rumus dari slide (uji 20 contoh dulu sebelum menjanjikan apa pun)
- [ ] Kuota gratis API LLM dan STT, cukup untuk pilot dan demo?
- [ ] Apakah aturan lomba mengharuskan repo dibuat sejak periode tertentu? (Siapkan repo baru dan commit awal yang rapi.)
- [ ] Nama "Akses": cek ketersediaan dan kemiripan dengan produk lain
- [ ] Data audit dan uji caption terkumpul **sebelum** angka apa pun ditulis di abstrak
