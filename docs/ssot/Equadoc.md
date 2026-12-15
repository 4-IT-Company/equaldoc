# Equadoc — Single Source of Truth (SSOT)

> **Collaborative STEM Learning Content Remediation into Accessible HTML5 & MathML for Visually Impaired University Students**

---

## 0. Kontrol Dokumen dan Tata Kelola SSOT

| Atribut Dokumen | Detail |
|---|---|
| **Kode & Versi Dokumen** | `EQUADOC-SSOT-v1.0` |
| **Status Penguncian** | **FULLY LOCKED SSOT v1.0** *(Identitas tim `4 IT OTW Big Tech` terkunci)* |
| **Tanggal Pembaruan Terakhir** | 8 November 2026 |
| **Kompetisi Sasaran** | **STACK 2026 by GDGoC ITB** (*"Agent of the Ocean: Vibing Beyond the Code"*) |
| **Bahasa Dokumen** | Bahasa Indonesia (Acuan Kerja Internal) — **Seluruh luaran kompetisi eksternal wajib Full English** |
| **Direktori Bukti Terkait** | [evidence/README.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/README.md) |

### Aturan Tata Kelola Satu Sumber Kebenaran (*Governance Rules*)
1. **Satu Fakta, Satu Tempat (*Single Point of Definition*):** Seluruh statistik nasional, hasil audit dokumen, tolok ukur ilmiah, dan target kinerja didefinisikan secara tunggal pada **Bagian 2 (Master Fact Sheet)** dengan pengenal unik (`F-01` s.d. `F-20`). Bagian lain di dalam dokumen ini maupun dokumen turunan wajib mengacu persis pada angka tersebut.
2. **Pemisahan Tegas Fakta Terverifikasi vs Target Rencana:**
   - Klaim berstatus `VERIFIED` wajib memiliki skrip/CSV bukti di [evidence/](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/README.md) atau sumber publik yang telah diverifikasi di [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md).
   - Klaim berstatus `TARGET` atau `PLANNED` **dilarang keras ditulis menggunakan kalimat lampau/selesai** pada Abstrak, Proposal, Video, maupun Pitch Deck (mematuhi aturan Handbook: *"Planned features must not be represented as completed functionality"*).
3. **Prosedur Perubahan:** Setiap perubahan ruang lingkup fitur, arsitektur, atau metrik wajib memperbarui Bagian 2 (Fact Sheet) dan Bagian 9.2 (Architecture Decision Log) terlebih dahulu sebelum mengubah draf eksternal.

### Riwayat Revisi (*Changelog*)

| Versi | Tanggal | Ringkasan Perubahan Substantif |
|---|---|---|
| `v0.1` | Pra-Nov 2026 | Eksplorasi awal konsep *Akses* (cakupan ganda: dokumen + live captioning). |
| `v0.9` | Nov 2026 | Pemfokusan produk menjadi **Equadoc** pasca-evaluasi kritis ([Evaluasi.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/Evaluasi.md)); pemangkasan modul live caption dari MVP. |
| `v1.0` | 8 Nov 2026 | Audit ulang menyeluruh terhadap [Handbook STACK 2026.docx](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/Handbook%20STACK%202026.docx); pembuatan repositori bukti reproduksibel ([evidence/](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/README.md)); penyelarasan arsitektur dual-input (`.pptx` OpenXML + `.pdf`) dan validator Node.js Temml; penghapusan klaim belum teruji; penyusunan *Abstract Source Block* (Bagian 21). |

---

## Daftar Isi

1. [Identitas Proyek, Tim, dan Kepatuhan Handbook](#1-identitas-proyek-tim-dan-kepatuhan-handbook)
2. [Master Fact Sheet](#2-master-fact-sheet)
3. [Masalah dan Bukti Empiris Lapangan](#3-masalah-dan-bukti-empiris-lapangan)
4. [Insight Kunci, Posisi Solusi, dan Kesesuaian Case 1](#4-insight-kunci-posisi-solusi-dan-kesesuaian-case-1)
5. [Target Pengguna dan Persona Kolaboratif](#5-target-pengguna-dan-persona-kolaboratif)
6. [Analisis Kompetitor, Model Biaya, dan Diferensiasi](#6-analisis-kompetitor-model-biaya-dan-diferensiasi)
7. [Alur Kerja Utama (Core User Journeys)](#7-alur-kerja-utama-core-user-journeys)
8. [Cakupan Fitur, Scope Triage, dan Batasan Ruang Lingkup](#8-cakupan-fitur-scope-triage-dan-batasan-ruang-lingkup)
9. [Arsitektur Teknis Sistem dan Decision Log](#9-arsitektur-teknis-sistem-dan-decision-log)
10. [Model Data Relasional](#10-model-data-relasional)
11. [Logika Inti Pemrosesan Dokumen dan Rumus](#11-logika-inti-pemrosesan-dokumen-dan-rumus)
12. [Privasi, Keamanan Data, Hak Cipta, dan Etika Demo](#12-privasi-keamanan-data-hak-cipta-dan-etika-demo)
13. [Manajemen Risiko Teknis dan Operasional](#13-manajemen-risiko-teknis-dan-operasional)
14. [Protokol Validasi dan Indikator Dampak](#14-protokol-validasi-dan-indikator-dampak)
15. [Timeline Eksekusi dan Pembagian Peran Tim](#15-timeline-eksekusi-dan-pembagian-peran-tim)
16. [Rencana Kesiapan Final Day (18–19 Des 2026)](#16-rencana-final-day-build-session)
17. [Skenario Pitching dan Demonstrasi 10 Menit](#17-skenario-pitching-dan-demonstrasi-10-menit)
18. [Strategi Pertahanan Tanya Jawab Juri](#18-strategi-pertahanan-tanya-jawab-juri)
19. [Deklarasi Bantuan Kecerdasan Buatan (AI Disclosure)](#19-deklarasi-bantuan-kecerdasan-buatan-ai-disclosure)
20. [Pemetaan Kriteria Penilaian Handbook ke SSOT](#20-pemetaan-kriteria-penilaian-handbook-ke-ssot)
21. [Abstract Source Block (Acuan Resmi Preliminary)](#21-abstract-source-block-acuan-resmi-preliminary)
22. [Gate Kesiapan SSOT dan Checklist Pra-Submit](#22-gate-kesiapan-ssot-dan-checklist-pra-submit)
23. [Daftar Pustaka dan Referensi Terverifikasi](#23-daftar-pustaka-dan-referensi-terverifikasi)

---

## 1. Identitas Proyek, Tim, dan Kepatuhan Handbook

### 1.1 Parameter Utama Proyek

| Parameter | Nilai Terkunci |
|---|---|
| **Nama Proyek** | **Equadoc** (*Equal & Accessible STEM Documents*) |
| **Judul Resmi Kompetisi (EN)** | *Equadoc: Collaborative STEM Courseware Remediation into Navigable HTML5 and MathML for Visually Impaired Students* |
| **Kompetisi & Penyelenggara** | STACK 2026 (*Solution Technology Arena for Coding & Knowledge*) — GDGoC ITB |
| **Tema Kompetisi** | *"Agent of the Ocean: Vibing Beyond the Code"* *(Catatan Handbook: Tema laut adalah latar naratif eksplorasi; proyek tidak wajib membahas isu kelautan dan penggunaan AI agent bersifat opsional).* |
| **Pilihan Kasus Utama** | **Case 1: Smarter Campus and Learning** |
| **Pertanyaan Kasus** | *"How might we help students learn, collaborate, and access campus opportunities more effectively?"* |
| **Sub-Masalah Spesifik** | *Learning materials that are difficult to access* (khususnya slide dan modul perkuliahan STEM bagi mahasiswa disabilitas netra dan *low vision*) |
| **Standar Aksesibilitas Acuan** | **WCAG 2.2 Level AA** (untuk antarmuka aplikasi web dan dokumen keluaran HTML5) & **PDF/UA — ISO 14289** (sebagai acuan pemeriksaan struktur berkas PDF masukan) |
| **Status Keaslian Kode** | **100% Baru (*Newly Created for STACK 2026*)**. Saat tahap Preliminary berada pada fase desain arsitektur dan bukti audit masalah; implementasi prototipe dimulai untuk proyek ini tanpa mendaur ulang karya lomba sebelumnya. |

### 1.2 Identitas Tim (*Wajib Dikunci Konsisten Sejak Registrasi*)

> [!IMPORTANT]
> Handbook mewajibkan penggunaan `team-name identifier` yang **sama persis** di seluruh tahap kompetisi, beranggotakan **3–4 mahasiswa aktif WNI** (boleh lintas universitas), serta susunan anggota bersifat tetap setelah penutupan registrasi.

| Peran Kompetisi | Nama Lengkap | Institusi / Universitas | Peran Teknis di Equadoc | Status Bukti Promosi (4 Syarat) |
|---|---|---|---|---|
| **Team Leader** *(Official Contact)* | **Evan Christian Nainggolan** | *(Sesuai Registrasi)* | Product, Accessibility Research & Pitch Lead | `[ ] Twibbon [ ] Poster [ ] 3 Grup [ ] Follow` |
| **Member 2** | **Rayhan Agnan Kusuma** | *(Sesuai Registrasi)* | Full-Stack & Assistive UI Engineer | `[ ] Twibbon [ ] Poster [ ] 3 Grup [ ] Follow` |
| **Member 3** | **Rayka Dharma Pranandita** | *(Sesuai Registrasi)* | Document Parser & Vision Pipeline Engineer | `[ ] Twibbon [ ] Poster [ ] 3 Grup [ ] Follow` |
| **Member 4** | **Naufal Ardhana** | *(Sesuai Registrasi)* | MathML QA, Screen Reader Testing & Data Engineer | `[ ] Twibbon [ ] Poster [ ] 3 Grup [ ] Follow` |

### 1.3 Peta Tahapan, Deliverable, dan Tenggat Resmi (`23:59 WIB / UTC+7`)

| Tanggal | Tahap | Deliverable Resmi (Wajib Bahasa Inggris) | Ketentuan Kritis Handbook |
|---|---|---|---|
| **20 Okt – 5 Nov 2026** | Registrasi Awal (Gratis) | Formulir registrasi + pemenuhan 4 syarat promosi per anggota | Twibbon feed IG, poster IG, broadcast 3 grup chat, dan follow `@gdgocitb` wajib dipenuhi **setiap individu termasuk ketua**. |
| **10 Nov 2026** | **Preliminary Submission** | 1. PDF Abstrak (**300–500 kata**, tanpa cover terpisah)<br>2. 1 PDF gabungan bukti Twibbon seluruh anggota | Tidak mengumpulkan proposal, video, prototipe, deck, atau surat orisinalitas. *Source acknowledgments* diletakkan setelah abstrak dan dikecualikan dari hitung kata. |
| **18 Nov 2026** | Pengumuman Semifinal | Pembayaran biaya registrasi semifinal per tim | Detail nominal dan batas pembayaran diumumkan bersama hasil kelolosan. |
| **30 Nov 2026** | **Semifinal Submission** | 1. PDF Proposal (**maks. 10 halaman isi**, di luar cover, referensi, dan lampiran Declaration of Originality bertanda tangan)<br>2. 1 Video tim (**maks. 2 menit**, min. 1080p, audio jelas) | Format saran: A4, font 11–12 pt, spasi 1.15, margin 2.5 cm. Wajib menyatakan secara jujur bagian yang sudah selesai vs yang masih akan dibangun. Tidak perlu Lean Canvas terpisah. |
| **7 Des 2026** | Pengumuman Top 10 | Konfirmasi kehadiran Final Day (rencana luring di Bandung) | Biaya transportasi dan akomodasi ditanggung mandiri oleh peserta. |
| **7–18 Des 2026** | Product Improvement *(Final Prep)* | Peningkatan akurasi PDF, Supabase RLS + Server Publish Gate, `P1-01`, `P1-02`, Docker *offline fallback*, deployment gratis, serta bukti validasi mitra/WCAG | Seluruh kode pengembangan dikerjakan hingga batas pengumpulan **18 Des 2026 (23:59 WIB)** (tidak ada sesi live coding saat Final Day). |
| **19 Des 2026** | **Final Day *(Pitching Only — Auditorium IPTEKS CC Timur ITB)*** | 1. Pastikan 3 tautan final (Repositori, Deployment/Demo, Deck `16:9` $\le 15$ slide) sudah terbuka sebelum 18 Des 23:59 WIB<br>2. **Pitching & Live Demo 10 menit + Q&A 10 menit** *(Full English, tanpa build session)* | Wajib memiliki minimal 1 *core user flow* utuh yang berjalan andal, cadangan demo lokal (*Docker offline fallback*), pengungkapan batasan/simulasi jujur, serta kesiapan Q&A seluruh anggota. |

---

## 2. Master Fact Sheet

Seluruh angka dan klaim utama Equadoc dikunci pada tabel ini:

| Fact ID | Kategori | Pernyataan / Nilai Terkunci | Sumber / Artefak Bukti | Status |
|---|---|---|---|---|
| `F-01` | Demografi Nasional | Terdapat **3.128 mahasiswa penyandang disabilitas aktif** yang tersebar di **282 perguruan tinggi** di Indonesia berdasarkan data PDDikti Kemdiktisaintek (Juni 2026). | Paparan Direktur Belmawa Kemdiktisaintek, Benny Bandanadjaja ([evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-01`) | `VERIFIED` |
| `F-02` | Ragam Disabilitas | Pada pencatatan atribut ragam disabilitas PDDikti, **disabilitas netra menempati peringkat pertama (1.727 tercatat)**, diikuti disabilitas rungu (1.656) dan fisik (1.532). *(Catatan metodologis: total per kategori melampaui 3.128 individu karena satu mahasiswa dapat memiliki pencatatan disabilitas ganda/majemuk di PDDikti).* | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-01` | `VERIFIED` |
| `F-03` | Mandat Regulasi | **Permendikbudristek No. 48 Tahun 2023**, **UU No. 8 Tahun 2016 (Pasal 40 & 42)**, dan **PP No. 13 Tahun 2020** mewajibkan perguruan tinggi memfasilitasi Unit Layanan Disabilitas (ULD) serta menyediakan Akomodasi yang Layak (termasuk format materi belajar aksesibel) dengan ancaman **sanksi administratif**. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-02`, `S-03` | `VERIFIED` |
| `F-04` | Kepatuhan Hak Cipta | **UU Hak Cipta No. 28 Tahun 2014 (Pasal 44)**, **PP No. 27 Tahun 2019**, dan ratifikasi **Traktat Marrakesh (Perpres No. 1 Tahun 2020)** mengizinkan adaptasi karya non-komersial ke format aksesibel bagi penyandang disabilitas hambatan baca cetak dengan penyebutan sumber dan perlindungan distribusi. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-04` | `VERIFIED` |
| `F-05` | Privasi Data | Status kesehatan/disabilitas merupakan Data Pribadi Spesifik menurut **UU PDP No. 27 Tahun 2022**; Equadoc tidak menyimpan kolom status disabilitas pengguna. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-05` | `VERIFIED` |
| `F-06` | Audit Lokal — Sampel & Alt-Text | Audit komputasional OpenXML terhadap **11 deck slide kuliah nyata (299 slide)** lintas 4 rumpun mata kuliah teknik/informatika menemukan **248 elemen gambar pada 127 slide**, di mana **216 gambar (87,1%) tidak memiliki atribut deskripsi alt-text** dan tidak ditandai dekoratif. | [audit_pptx.py](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pptx.py), [audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_results.csv) | `VERIFIED` |
| `F-07` | Audit Lokal — Struktur Navigasi | Dari **299 slide** yang diaudit, **196 slide (65,6%) tidak memiliki placeholder judul semantik (`title`/`ctrTitle`)**, sehingga melumpuhkan navigasi kerangka judul pada pembaca layar. | [audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_results.csv) | `VERIFIED` |
| `F-08` | Audit Lokal — Slide Tanpa Teks Isi | Terdapat **7 slide bermuatan gambar yang sama sekali tidak memiliki teks isi (*zero body text*)**, termasuk **5 dari 23 slide (21,7%)** pada modul praktikum IoT Arduino (serta 2 slide dengan nol karakter teks sama sekali). | [audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_results.csv) | `VERIFIED` |
| `F-09` | Audit Lokal — Populasi Rumus OMML | Terdapat **831 ekspresi persamaan matematika OpenXML (`<m:oMath>`) dalam 568 blok formula (`<m:oMathPara>`)** pada 3 deck bermuatan matematis (533 pada Kalkulus Aplikasi Integral, 295 pada Kalkulus Koordinat Kutub, dan 3 pada Kriptografi AES). | [audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_results.csv) | `VERIFIED` |
| `F-10` | Audit Lokal — Degradasi Ekspor PDF | Saat ke-3 deck bermuatan rumus (82 halaman) diekspor melalui fungsi *Save As PDF* bawaan PowerPoint, lapisan teks mengalami **67 insiden korupsi simbol integral menjadi karakter aksara Sinhala `න` (`U+0DB1`)**, sementara pohon tag menghasilkan **839 teks `/Alt` linear berbahasa Inggris** (rata-rata **61,6 karakter**, maksimum **403 karakter**, dengan **149 entri melebihi 100 karakter**) yang tidak dapat dinavigasi per suku. | [audit_pdf.py](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pdf.py), [pdf_audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/pdf_audit_results.csv), [pdf_degradation_samples.txt](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/pdf_degradation_samples.txt) | `VERIFIED` |
| `F-11` | Tolok Ukur Remediasi PDF Manual | Studi CHI '25 (Schmitt-Koopmann et al., 2025; `arXiv:2503.22216`) membuktikan bahwa pengguna pemula yang meremediasi PDF ilmiah dengan **Adobe Acrobat Pro** hanya mencapai akurasi penandaan tag **39,2%** (pengguna mahir **42,0%**), dan **14 dari 19 partisipan gagal menuntaskan tugas dalam batas 20 menit**. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-06` | `VERIFIED` |
| `F-12` | Bukti Alur Kerja Relawan Kampus | Literatur pendidikan inklusi Indonesia (Jurnal Inklusi UNESA, 2021; studi PSLD UB & PLD UIN Sunan Kalijaga) membuktikan bahwa adaptasi bahan ajar dan pendampingan baca secara operasional dijalankan oleh **relawan mahasiswa sebaya (*peer volunteers*)** dan asisten kelas, bukan dosen sendirian. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-07` | `VERIFIED` |
| `F-13` | Kompatibilitas MathML & MathCAT | Standar web **HTML5 + MathML** didukung secara native oleh peramban modern dan pustaka open-source **MathCAT** (terintegrasi bawaan sejak **NVDA 2025.1+**), yang mendukung aturan pembacaan matematika interaktif dalam **Bahasa Indonesia** dan **Bahasa Inggris**, berbeda dengan penampil PDF peramban yang gagal meneruskan semantik MathML. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-08`, `S-09` | `VERIFIED` |
| `F-14` | Risiko Akurasi AI pada STEM | Panduan aksesibilitas STEM Johns Hopkins University WSE (2025) menegaskan bahwa deskripsi otomatis AI murni rentan menghasilkan kekeliruan konsep teknis sehingga wajib melalui verifikasi manusia (*human-in-the-loop*). | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-10` | `VERIFIED` |
| `F-15` | Batas Teknis Whisper (Roadmap P2) | Parameter `initial_prompt` pada OpenAI Whisper API memproses maksimal **224 token terakhir** (acuan desain fitur masa depan P2). | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-11` | `VERIFIED` |
| `F-16` | Kapabilitas Faktual Kompetitor | Anthology Ally telah mendukung Bahasa Indonesia dan AI Alt Text Assistant namun memerlukan lisensi institusi terikat LMS; Mathpix unggul pada OCR matematika namun merupakan utilitas individual/API berbayar tanpa ruang kolaborasi kelas. | [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) `S-12` | `VERIFIED` |
| `F-17` | Target Efisiensi Waktu Remediasi | **Target desain MVP:** Menurunkan durasi peninjauan dan penerbitan 1 deck kuliah ukuran standar ($\sim 30$ slide) menjadi **$\le 5$ menit** oleh asisten praktikum atau relawan. | Akan diuji terukur pada tahap Semifinal (Bagian 14.2) | `TARGET` |
| `F-18` | Target Validitas Sintaks Rumus | **Target desain MVP:** Mencapai **$\ge 95\%$ tingkat kelolosan kompilasi MathML deterministik** (Temml) pada dataset uji $N \ge 50$ persamaan STEM setelah mekanisme *1x self-correction retry*. | [evidence/pilot-formula/README.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/pilot-formula/README.md) | `TARGET` |
| `F-19` | Target Navigasi Pengguna Asistif | **Target pengujian kegunaan:** Pengguna pembaca layar mampu menavigasi struktur judul slide dan menemukan serta menelusuri suku pembilang/penyebut persamaan sasaran dalam waktu **$< 60$ detik**. | Protokol uji aksesibilitas Bagian 14.2 | `TARGET` |

---

## 3. Masalah dan Bukti Empiris Lapangan

### 3.1 Pernyataan Masalah Sistemik
Mahasiswa penyandang disabilitas sensorik penglihatan (tunanetra dan *low vision*) menghadapi hambatan struktural berat saat menempuh program studi Sains, Teknologi, Rekayasa, dan Matematika (STEM). Materi perkuliahan harian hampir selalu dibagikan dalam bentuk salindia PowerPoint (`.pptx`) atau ekspor dokumen portabel (`.pdf`) tanpa struktur semantik aksesibel: diagram rangkaian atau grafik dipublikasikan tanpa teks alternatif (*alt-text*), urutan baca terpecah, dan persamaan matematika berubah menjadi karakter rusak atau rentetan teks panjang yang mustahil ditelusuri per suku menggunakan pembaca layar (*screen reader*).

### 3.2 Data Urgensi Nasional dan Landasan Regulasi
- **Skala Populasi Terdampak (`F-01`, `F-02`):** Data PDDikti Kemdiktisaintek per Juni 2026 mencatat **3.128 mahasiswa penyandang disabilitas di 282 perguruan tinggi Indonesia**, dengan kelompok **disabilitas netra sebagai kategori tercatat terbesar (1.727 catatan atribut)**.
- **Kewajiban Hukum & Ancaman Sanksi (`F-03`):** Melalui **Permendikbudristek No. 48 Tahun 2023** (turunan **UU No. 8 Tahun 2016 Pasal 40 & 42** serta **PP No. 13 Tahun 2020**), pemerintah mewajibkan perguruan tinggi menyediakan Akomodasi yang Layak—termasuk penyesuaian format materi pembelajaran—di bawah ancaman sanksi administratif bertingkat mulai dari teguran tertulis hingga pembekuan izin. Namun, sebagian besar program studi tidak memiliki perkakas teknis yang terjangkau dan praktis di tingkat kelas untuk memenuhi mandat tersebut.

### 3.3 Hasil Audit Komputasional pada 11 Deck Kuliah Nyata (`F-06` – `F-09`)
Tim mengeksekusi skrip audit deterministik ([audit_pptx.py](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pptx.py)) terhadap **11 berkas `.pptx` perkuliahan aktif (total 299 slide)** lintas empat rumpun mata kuliah teknik dan informatika. Berikut adalah rincian faktual per berkas sesuai [audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_results.csv):

| Berkas Materi Kuliah (`.pptx`) | Rumpun Mata Kuliah | Slide | Tanpa Judul Semantik | Gambar | Tanpa Alt-Text | % Tanpa Alt | Slide Gambar Tanpa Teks Isi | Ekspresi `<m:oMath>` |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `Bab 4 Aplikasi Integral Tertentu 1 2024.pptx` | Kalkulus & Matematika | 38 | 37 | 89 | 85 | 95,5% | 0 | 533 |
| `Bab 5 Koord Kutub 1 2024.pptx` | Kalkulus & Matematika | 34 | 33 | 92 | 89 | 96,7% | 0 | 295 |
| `IoT-3_21_ARDUINO_English.pptx` | IoT & Sistem Tertanam | 23 | 4 | 12 | 3 | 25,0% | 5 | 0 |
| `Kriptografi Part 2 - ... Cipher.pptx` | Kriptografi & Keamanan Siber | 27 | 0 | 11 | 11 | 100,0% | 1 | 0 |
| `Kriptografi Part 3 - ... (DES).pptx` | Kriptografi & Keamanan Siber | 24 | 0 | 18 | 15 | 83,3% | 0 | 0 |
| `Kriptografi Part 4 - ... (AES).pptx` | Kriptografi & Keamanan Siber | 10 | 1 | 1 | 1 | 100,0% | 0 | 3 |
| `Post-Exploitation.pptx` | Kriptografi & Keamanan Siber | 22 | 0 | 1 | 1 | 100,0% | 1 | 0 |
| `[3] 6 pilar (1).pptx` | Smart City, AI & Tata Kelola Data | 31 | 31 | 6 | 3 | 50,0% | 0 | 0 |
| `[4] Infrastruktur Smart City (1).pptx` | Smart City, AI & Tata Kelola Data | 37 | 37 | 4 | 2 | 50,0% | 0 | 0 |
| `[6] Infrastruktur dan Penerapan AI ... .pptx` | Smart City, AI & Tata Kelola Data | 37 | 37 | 12 | 5 | 41,7% | 0 | 0 |
| `[7] Regulasi, Tata Kelola, dan Big Data.pptx` | Smart City, AI & Tata Kelola Data | 16 | 16 | 2 | 1 | 50,0% | 0 | 0 |
| **TOTAL AGREGAT (11 DECK)** | **4 Rumpun STEM/Informatika** | **299** | **196 (65,6%)** | **248** | **216** | **87,1%** | **7** | **831** |

**Batasan Metodologis Sampel Awal:** Sampel awal berjumlah 11 deck dari lingkungan perkuliahan sarjana informatika dan matematika dasar; meskipun belum mewakili seluruh disiplin universitas nasional, konsistensi kegagalan aksesibilitas lintas keempat rumpun menunjukkan pola sistemik pada alur pembuatan materi dosen.

### 3.4 Kegagalan Ekspor PDF Bawaan pada Materi Bermuatan Rumus (`F-10`, `F-13`)
Audit kedua menggunakan `PyMuPDF` ([audit_pdf.py](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pdf.py)) mengevaluasi apa yang terjadi ketika ke-3 deck bermuatan rumus matematika (**82 halaman**, memuat **831 ekspresi `<m:oMath>`**) diekspor ke PDF melalui fitur *Save As PDF* bawaan PowerPoint ([pdf_audit_results.csv](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/pdf_audit_results.csv)):

1. **Korupsi Simbol Matematika pada Lapisan Teks (*Glyph Substitution Corruption*):**
   Tercatat **67 kemunculan** di mana simbol integral ($\int$) rusak menjadi karakter aksara Sinhala `න` (`U+0DB1`) dan struktur pecahan bertumpuk kehilangan garis pembagi. Contoh faktual pada Slide 8 *Bab 4 Aplikasi Integral Tertentu*:
   $$\int_0^1 3x \, dx + \int_1^3 (4 - x^2) \, dx = \frac{19}{6} \text{ sat luas}$$
   terekstraksi sebagai teks rusak:
   `𝐿= 𝐿1 + 𝐿2 = න 0 1 3𝑥𝑑𝑥+ න 1 3 4 −𝑥2 𝑑𝑥= 19 6 𝑠𝑎𝑡𝑙𝑢𝑎𝑠`
2. **Deskripsi `/Alt` Linear Panjang yang Mustahil Dinavigasi Suku-demi-Suku:**
   Pohon tag PDF menyisipkan **839 entri `/Alt` linear berbahasa Inggris** dengan panjang rata-rata **61,6 karakter**, panjang maksimum **403 karakter**, dan **149 rumus melebihi 100 karakter** (contoh nyata 378 karakter pada Bab 4: *"cap V equals pi integral from minus 1 to 0 of , superscript base , open paren 2 x close paren , end base , squared minus open paren minus square root of..."*). Mahasiswa tunanetra dipaksa mendengarkan ratusan kata bahasa Inggris secara sekuensial tanpa bisa melompat ke batas atas integral, pembilang, atau penyebut.
3. **Kegagalan Penampil PDF Peramban vs Keunggulan Native HTML5 + MathML (`F-13`):**
   Dokumentasi konsorsium DAISY dan Ordecto (2026) mengonfirmasi bahwa penampil PDF bawaan peramban modern tetap gagal meneruskan pohon semantik MathML ke pembaca layar. Sebaliknya, dokumen **HTML5 + MathML** didukung secara native oleh mesin peramban dan dibaca secara interaktif dalam **Bahasa Indonesia maupun Bahasa Inggris** oleh pustaka **MathCAT** yang terintegrasi bawaan sejak **NVDA 2025.1+**.

---

## 4. Insight Kunci, Posisi Solusi, dan Kesesuaian Case 1

### 4.1 Tiga Insight Pendiri Desain Equadoc
1. **Remediasi Pra-Distribusi Dua Jalur (*Dual-Input Pre-Distribution Remediation*):**
   Alih-alih mengklaim mengubah cara dosen mengetik di aplikasi desktop atau memaksa perbaikan *Tagged PDF* pasca-kerusakan (yang menurut `arXiv:2503.22216` hanya menghasilkan akurasi tag 39,2% pada pemula), Equadoc memotong rantai degradasi tepat **sebelum materi didistribusikan ke kelas**:
   - Jika pengelola kelas mengunggah berkas asli **`.pptx`**, Equadoc mengekstrak pohon rumus OpenXML (`<m:oMath>`) secara **deterministik** sebelum sempat dirusak oleh ekspor PDF.
   - Jika mahasiswa atau relawan hanya memiliki berkas **`.pdf` warisan (*legacy PDF*)** atau slide berisi potongan gambar rumus (*bitmap*), Equadoc menjalankan ekstraksi *Vision LLM* yang dikawal parser matematis deterministik (**Temml**) dan peninjauan visual berdampingan (*Side-by-Side Review*).
2. **Kolaborasi Berpusat pada Ekosistem Mahasiswa (*Student-Powered Classroom Loop*):**
   Berdasarkan bukti empiris di kampus inklusi Indonesia (`F-12`), adaptasi materi secara nyata digerakkan oleh **asisten praktikum mahasiswa** dan **relawan pendamping sebaya (*peer volunteers*)**. Equadoc memfasilitasi gotong royong akademik ini sekaligus memberi mahasiswa disabilitas tombol umpan balik langsung (*Flag Inaccessible Element*) jika ditemukan bagian yang masih membingungkan.
3. **Efek *Curb-Cut* untuk Seluruh Peserta Kelas:**
   Keluaran HTML5 responsif Equadoc menguntungkan seluruh mahasiswa di kelas: tampilan mengalir rapi di layar ponsel tanpa *pinch-to-zoom* seperti PDF lanskap, seluruh teks slide dapat dicari (*full-text search*), dan setiap rumus memiliki tombol salin kode LaTeX untuk penulisan laporan praktikum atau skripsi.

### 4.2 Keselarasan Eksplisit dengan Case 1 (*Smarter Campus and Learning*)
Case 1 menanyakan: *"How might we help students learn, collaborate, and access campus opportunities more effectively?"* dengan intended users mencakup *"students, student organizations, peer mentors, and campus service users"*.
Equadoc menjawab ketiganya secara langsung:
- **Learn:** Mahasiswa tunanetra mempelajari kalkulus, kriptografi, dan sistem tertanam secara mandiri menggunakan navigasi rumus MathCAT berbahasa Indonesia.
- **Collaborate:** Asisten mahasiswa (*teaching assistants*), relawan sebaya ULD (*peer mentors/volunteers*), dan mahasiswa pengguna pembaca layar berkolaborasi dalam satu alur verifikasi dan pelaporan perbaikan materi kelas.
- **Access Campus Opportunities:** Membuka akses nyata bagi mahasiswa disabilitas netra terhadap mata kuliah dan laboratorium STEM yang sebelumnya tertutup oleh hambatan format dokumen.

---

## 5. Target Pengguna dan Persona Kolaboratif

```mermaid
flowchart LR
    subgraph Upstream ["Kolaborator Kelas (Hulu)"]
        TA["Asisten Mahasiswa / TA<br/>Unggah .pptx/.pdf & tinjau rumus"]
        VOL["Relawan Sebaya / Peer Mentor<br/>Bantu deskripsi diagram teknis"]
        LEC["Dosen Pengampu<br/>Otorisasi materi kelas"]
    end

    subgraph Engine ["Platform Web Equadoc"]
        PIPE["Dual-Input Parser (OpenXML + PDF)<br/>Vision Draft + Temml Node Validator<br/>Side-by-Side Human Verification"]
    end

    subgraph Downstream ["Mahasiswa Pengguna Kelas (Hilir)"]
        BLIND["Mahasiswa Tunanetra / Low Vision<br/>Navigasi Heading & MathCAT + Lapor Isu"]
        PEERS["Mahasiswa Kelas Umum<br/>Baca Mobile Reflow & Salin LaTeX"]
    end

    Upstream --> Engine --> Downstream
    BLIND -- "Flag Inaccessible Element (P0)" --> Engine
```

| Persona | Karakteristik & Konteks Kampus | Kebutuhan Utama | Peran Aktif di Equadoc |
|---|---|---|---|
| **1. Mahasiswa Tunanetra / Low Vision (Penerima Manfaat & Ko-Evaluator Utama)** | Mahasiswa sarjana STEM pengguna pembaca layar NVDA (Windows) atau TalkBack/VoiceOver (ponsel). | Menavigasi struktur slide per bab, menelusuri suku rumus secara mandiri menjelang ujian, dan melaporkan deskripsi gambar yang kurang jelas. | Membaca keluaran HTML5 + MathML, menyalin sintaks LaTeX untuk tugas, dan mengirim laporan perbaikan elemen spesifik (*Flag Element*). |
| **2. Asisten Perkuliahan / Praktikum (*Student TA*)** | Mahasiswa tingkat atas yang membantu dosen mengelola modul mingguan dan praktikum laboratorium. | Meremediasi slide mingguan dengan cepat tanpa harus menguasai standar rumit PDF/UA atau mengetik ulang ratusan baris LaTeX. | Mengunggah `.pptx` atau `.pdf`, memeriksa kesesuaian visual rumus di panel *Side-by-Side*, dan menerbitkan halaman materi kelas. |
| **3. Relawan Pendamping Sebaya (*Peer Volunteer* / ULD)** | Mahasiswa anggota komunitas inklusi/ULD atau rekan sekelas pendamping mahasiswa disabilitas (`F-12`). | Alat kerja terstruktur agar proses pendampingan baca (*reading assistance*) tidak berulang dari nol setiap semester. | Menyunting draf deskripsi alt-text pada diagram teknis (rangkaian Arduino, arsitektur jaringan) dan menindaklanjuti laporan mahasiswa. |
| **4. Dosen Pengampu Mata Kuliah** | Pendidik pemilik hak cipta salindia perkuliahan yang wajib memenuhi Permendikbudristek 48/2023 namun memiliki keterbatasan waktu tridarma. | Kepastian bahwa materi kelasnya patuh regulasi inklusi dan rumus tidak salah terkonversi tanpa beban teknis tambahan. | Membuka ruang mata kuliah, mendelegasikan peninjauan ke asisten kelas, dan menyetujui publikasi internal kelas. |

---

## 6. Analisis Kompetitor, Model Biaya, dan Diferensiasi

### 6.1 Pembandingan Jujur terhadap Solusi Eksisting (`F-11`, `F-16`)

| Platform / Solusi | Kapabilitas Faktual Saat Ini (2025–2026) | Keterbatasan di Konteks Kelas Kampus Indonesia & Celah Equadoc |
|---|---|---|
| **Anthology Ally (Blackboard Ally)** | Terintegrasi dengan LMS institusi; telah mendukung Bahasa Indonesia, OCR PDF pindaian, konversi Office Math, serta *AI Alt Text Assistant* untuk gambar/diagram STEM. | **Pengadaan Tingkat Institusi & Terikat LMS:** Memerlukan kontrak lisensi enterprise tingkat universitas dan integrasi administrator LMS pusat, sehingga tidak dapat langsung diadopsi secara mandiri oleh asisten praktikum, komunitas relawan mahasiswa, atau kampus yang memakai LMS kustom ringan. Tidak menyediakan antarmuka pembanding render rumus berdampingan untuk kolaborasi asisten-relawan. |
| **Mathpix (Snip & Convert API)** | Akurasi tinggi pada OCR matematika ke LaTeX/MathML/HTML dan fitur *speech-to-math*. | **Utilitas Konversi Individual, Bukan Ruang Kelas:** Dirancang sebagai alat konversi perorangan atau API berbayar per halaman; tidak memiliki manajemen akses kelas berbasis peran, alur antrean verifikasi wajib (*strict human-in-the-loop*), maupun umpan balik pelaporan elemen dari mahasiswa pembaca layar. |
| **Microsoft 365 Accessibility Checker & Copilot** | Pemeriksa alt-text, kontras, dan urutan baca langsung di dalam editor PowerPoint desktop. | **Hanya di Sisi Penulis File Sumber:** Tidak menyelesaikan ribuan berkas PDF perkuliahan yang sudah terlanjur diekspor tanpa tag struktur dan beredar ke mahasiswa; keluaran ekspor PDF bawaannya justru merusak simbol integral menjadi karakter rusak (`F-10`). |
| **Adobe Acrobat Pro (PDF/UA Remediation)** | Perkakas standar industri untuk penyuntingan pohon tag PDF/UA secara manual maupun semi-otomatis. | **Tingkat Kegagalan Pengguna Tinggi & Kendala Penampil PDF:** Studi `arXiv:2503.22216` (`F-11`) membuktikan pengguna pemula hanya meraih akurasi tag **39,2%** dan 14 dari 19 peserta gagal selesai dalam 20 menit; selain itu, penampil PDF peramban tetap gagal mengekspos MathML ke pembaca layar (`F-13`). |

### 6.2 Keberlanjutan dan Transparansi Struktur Biaya (*Cost Realism*)
Equadoc **tidak mengklaim tanpa biaya server sama sekali**, melainkan dirancang agar biaya operasional per kelas sangat rendah dan transparan:
1. **Jalur Deterministik Gratis untuk `.pptx`:** Ekstraksi teks, hierarki slide, dan rumus OpenXML (`<m:oMath>`) berjalan murni menggunakan pemrosesan XML deterministik tanpa memanggil API AI berbayar.
2. **Pemanggilan AI Multimodal Selektif (*Pay-Only-for-Gaps*):** Model Vision LLM hanya dipanggil untuk elemen gambar yang belum memiliki alt-text (`87,1%` gambar pada audit) dan potongan rumus *bitmap* dari berkas PDF warisan. Dengan rata-rata ~22,5 gambar per deck (`F-06`), biaya inferensi API per deck salindia berada pada kisaran fraksi sen dolar AS menggunakan model multimodal kelas efisien.
3. **Model Adopsi:** Perangkat lunak inti bersifat terbuka untuk penggunaan kelas akademik dan komunitas relawan mahasiswa, dengan opsi dukungan terkelola (*managed institutional hosting & laporan kepatuhan ULD*) pada peta jalan jangka panjang bagi pimpinan fakultas/universitas.

### 6.3 Empat Pilar Diferensiasi Utama Equadoc
1. **Dual-Path STEM Equation Pipeline (Deterministik OMML + Vision Guardrail):** Menggabungkan konversi langsung OpenXML `<m:oMath>` (untuk `.pptx`) dan ekstraksi Vision + validasi sintaks deterministik **Temml** (untuk `.pdf`/bitmap) sehingga meminimalkan risiko halusinasi simbol matematika.
2. **Strict Side-by-Side Verification (Tanpa Persetujuan Massal Rumus):** Melarang *bulk approval* otomatis pada persamaan sains; setiap rumus dirender berdampingan dengan potongan gambar asli untuk diverifikasi cepat oleh asisten kelas.
3. **Semantic HTML5 + MathML Output (Siap NVDA MathCAT Bahasa Indonesia):** Menghasilkan halaman web responsif dengan elemen `<math>` standar W3C beserta anotasi LaTeX yang siap dinavigasi per suku di NVDA 2025.1+ (`F-13`).
4. **Student-Driven Collaborative Loop:** Menghubungkan asisten mahasiswa, relawan sebaya, dan mekanisme pelaporan isu langsung oleh mahasiswa pengguna pembaca layar dalam satu alur kelas tertutup yang patuh UU PDP dan UU Hak Cipta.

---

## 7. Alur Kerja Utama (Core User Journeys)

### 7.1 Journey A — Remediasi Materi oleh Asisten / Relawan Kelas (*Core Demo Flow — P0*)
1. **Unggah Materi Kelas:** Asisten praktikum atau dosen mengunggah berkas `.pptx` atau `.pdf` ke ruang mata kuliah tertutup.
2. **Inspeksi Struktur Deterministik:** Worker memetakan jumlah slide/halaman, mendeteksi slide tanpa judul semantik (`F-07`), slide gambar tanpa teks isi (`F-08`), gambar tanpa alt-text (`F-06`), serta memisahkan rumus native `<m:oMath>` dari potongan gambar rumus *bitmap*.
3. **Penyusunan Draf Perbaikan:**
   - Elemen `<m:oMath>` pada `.pptx` dikonversi secara deterministik menjadi sintaks LaTeX/MathML.
   - Gambar tanpa alt-text dan potongan rumus *bitmap* pada `.pdf` dikirim ke Vision LLM untuk menghasilkan draf deskripsi teknis kontekstual dan draf LaTeX.
4. **Validasi Sintaks Deterministik (Temml Node Layer):** Seluruh draf LaTeX diuji kompilasinya oleh mesin **Temml** di lapisan server Node.js. Jika sintaks gagal kompilasi, sistem menjalankan maksimal *1x self-correction retry*; jika tetap gagal, item diberi bendera merah `Needs Manual Edit`.
5. **Verifikasi Visual Berdampingan (*Side-by-Side Review Workspace*):**
   - Panel kiri menampilkan potongan visual asli dari slide/PDF; panel kanan menampilkan hasil render matematis MathML serta teks pelafalan struktur utamanya.
   - Peninjau menyetujui atau menyunting LaTeX dengan pratinjau instan menggunakan tombol antarmuka atau pintasan keyboard ber-modifier (`Alt+Shift+A` setujui item aktif, `Alt+Shift+E` fokus editor, `Alt+Shift+N` item berikutnya — mematuhi WCAG 2.1.4).
   - **Aturan Integritas Akademik:** Tombol *Publish* terkunci hingga seluruh item bertipe persamaan matematika berstatus `Verified` satu per satu.
6. **Penerbitan Dokumen HTML5 + MathML:** Sistem menghasilkan halaman web materi terstruktur di dalam ruang kelas dan memperbarui skor kesiapan aksesibilitas dokumen.

### 7.2 Journey B — Mahasiswa Tunanetra Mempelajari Materi & Melaporkan Isu (*Core User Flow — P0*)
1. Mahasiswa membuka halaman materi mata kuliah melalui peramban laptop atau ponsel.
2. Dengan pembaca layar **NVDA + MathCAT** (atau pembaca layar seluler):
   - Mahasiswa menekan pintasan heading (`H` / `2` / `3`) untuk berpindah cepat antar-slide yang kini memiliki hierarki `<h2>` terstandar.
   - Saat fokus tiba pada gambar rangkaian atau grafik, pembaca layar membacakan alt-text teknis yang telah diverifikasi asisten.
   - Saat fokus tiba pada elemen `<math>`, mahasiswa masuk ke mode navigasi matematika interaktif untuk menelusuri batas integral, pembilang, dan penyebut per suku dalam Bahasa Indonesia atau Bahasa Inggris.
3. Mahasiswa mengaktifkan tombol aksesibel **`Copy LaTeX`** (dapat dijangkau dengan tombol `Tab` dan `Enter`) di samping persamaan untuk menyalin ekspresi asli dari tag `<annotation encoding="application/x-tex">` ke lembar kerja tugasnya.
4. Apabila ada deskripsi diagram atau simbol yang dirasa ambigu, mahasiswa menekan tombol **`Flag Element`** pada blok tersebut, memilih kategori kendala, dan mengirim catatan singkat yang langsung membuka kembali antrean revisi bagi asisten/relawan kelas.

### 7.3 Journey D — Jalur Akomodasi Mandiri Mahasiswa / Relawan Sebaya (*P0 Role Support*)
Apabila dosen pengampu belum mengaktifkan ruang kelas resmi, mahasiswa penyandang disabilitas bersama relawan pendamping ULD dapat membuat **Ruang Belajar Akomodasi Privat** (dibatasi khusus anggota pendamping terdaftar tanpa akses publik kelas penuh) untuk meremediasi berkas materi perkuliahan yang mereka terima secara sah demi pemenuhan hak belajar mandiri (`F-04`).

---

## 8. Cakupan Fitur, Scope Triage, dan Batasan Ruang Lingkup

Pembagian ruang lingkup dirancang disiplin untuk mengamankan bobot **Functionality & Reliability (30%)** dan **Final Day Execution (10%)** di babak Final:

| ID Fitur | Prioritas | Nama Fitur & Spesifikasi Singkat | PIC Utama | Target Selesai |
|---|---|---|---|---|
| `P0-01` | **P0 (Core MVP)** | **Dual-Input Structural Inspector (`.pptx` & `.pdf`):** Ekstraksi struktur slide OpenXML (`zipfile`/`lxml`) & PDF (`PyMuPDF`), deteksi gambar tanpa alt-text, slide tanpa judul semantik, dan isolasi elemen rumus. | Engineer 3 | 24 Nov 2026 (Pra-Semifinal) |
| `P0-02` | **P0 (Core MVP)** | **Hybrid Formula & Alt-Text Engine:** Konversi deterministik `<m:oMath>` (`.pptx`) + draf Multimodal Vision LLM (`.pdf`/bitmap) + validasi sintaks deterministik **Temml** di Node.js dengan *1x retry*. | Engineer 3 + Engineer 2 | 26 Nov 2026 (Pra-Semifinal) |
| `P0-03` | **P0 (Core MVP)** | **Side-by-Side Review Workspace:** Antarmuka verifikasi berdampingan (crop asli vs render MathML), larangan *bulk approval* rumus, editor LaTeX *live preview*, dan pintasan keyboard ber-modifier (WCAG 2.1.4). | Engineer 2 | 28 Nov 2026 (Pra-Semifinal) |
| `P0-04` | **P0 (Core MVP)** | **Accessible HTML5 + MathML Viewer:** Penampil materi kelas patuh WCAG 2.2 AA (navigasi heading semantik, mode kontras tinggi/ukuran teks, dukungan MathCAT, dan tombol aksesibel `Copy LaTeX`). | Engineer 2 + Lead | 28 Nov 2026 (Pra-Semifinal) |
| `P0-05` | **P0 (Core MVP)** | **Student Element Flagging Loop:** Tombol aksesibel per elemen pada halaman baca mahasiswa untuk melaporkan ketidakjelasan alt-text/rumus langsung ke antrean asisten kelas. | Engineer 2 | 12 Des 2026 (Pra-Final) |
| `P0-06` | **P0 (Core MVP)** | **Course Auth & Role-Based Access Control (RBAC):** Autentikasi Supabase + RLS untuk peran `lecturer`, `assistant`, `volunteer`, dan `student` beserta pemisahan ruang kelas vs ruang akomodasi privat. | Engineer 2 | 12 Des 2026 (Pra-Final) |
| `P1-01` | **P1 (Final Readiness)** | **Chart-to-Semantic HTML Table Extractor:** Ekstraksi grafik batang/garis statis pada slide menjadi tabel HTML aksesibel (`<table>`, `<thead>`, `<th scope="col">`) lengkap dengan kartu verifikasi nilai oleh asisten (plus *graceful manual starter template* saat ekstraktor offline). | Engineer 3 + Engineer 1 | **Pra-18 Des 2026** |
| `P1-02` | **P1 (Final Readiness)** | **Formula Structural Summary & Keyboard Diff Aid:** Pembangkit ringkasan struktur rumus berbahasa Indonesia (misal *"pecahan dengan integral tentu pada penyebut"*) serta penyorot token LaTeX berisiko tinggi (`-`, `^`, `_`, `\le`, `\frac`) dengan klik-ke-seleksi editor pada panel review asisten. | Engineer 1 + Engineer 2 | **Pra-18 Des 2026** |
| `P2-01` | **P2 (Roadmap)** | **Glossary-Guided Post-Lecture Audio Transcription:** Ekstraksi maksimal 25 istilah teknis teratas ($< 224$ token Whisper `F-15`) dari slide terverifikasi untuk memandu transkripsi rekaman kuliah ke WebVTT bagi mahasiswa Tuli. | Roadmap Pasca-Lomba | Pasca-STACK 2026 |
| `P2-02` | **P2 (Roadmap)** | **Live Classroom Captioning & ULD Institutional Dashboard:** Streaming transkripsi langsung di kelas dan dasbor agregasi kepatuhan akreditasi inklusi tingkat universitas. | Roadmap Pasca-Lomba | Pasca-STACK 2026 |
| `P2-03` | **P2 (Roadmap)** | **Ekspor Format Braille Digital (BRF / PEF) & Integrasi LTI LMS:** Konektor standar LTI 1.3 untuk Moodle/Canvas kampus dan konversi MathML ke notasi Braille Nemeth/UEB. | Roadmap Pasca-Lomba | Pasca-STACK 2026 |

### Diluar Cakupan Kompetisi (*Explicitly Out-of-Scope*)
- Meremediasi dan menulis ulang berkas biner `.pdf` menjadi *Tagged PDF* berstandar PDF/UA (sengaja dihindari berdasarkan bukti empiris `F-11` dan `F-13`).
- Pengenalan tulisan tangan bebas dosen di papan tulis fisik secara *real-time* melalui kamera kelas.
- Penyimpanan data rekam medis atau surat keterangan disabilitas mahasiswa (`F-05`).

---

## 9. Arsitektur Teknis Sistem dan Decision Log

### 9.1 Diagram Arsitektur Sistem

```mermaid
flowchart TB
    subgraph Client ["1. Client Layer (Web Browser - WCAG 2.2 AA)"]
        UI["Next.js App Router + React + Radix UI Primitives"]
        REV["Side-by-Side Review UI (Live Temml Preview + Modifier Hotkeys)"]
        READ["Accessible Course Reader (HTML5 + Native MathML + Flag Issue)"]
    end

    subgraph AppServer ["2. Application & Math Validation Layer (Node.js / Next.js Route Handlers)"]
        API["API Routes & Server Actions (Zod Schema Validation)"]
        TEMML["Deterministic Math Engine (Temml JS: LaTeX Validation & MathML Serializer)"]
    end

    subgraph DocWorker ["3. Document Inspection & Vision Worker (Python 3.12 + FastAPI)"]
        PPTX_P["OpenXML Parser (zipfile + lxml: Slide Hierarchy, Alt-Text, Native OMML)"]
        PDF_P["PDF Parser (PyMuPDF: Text Layer, Glyph Check, Formula Region Crop)"]
        VISION["Multimodal Vision Client (Structured JSON Drafts for Missing Alt & Bitmap Math)"]
    end

    subgraph DataLayer ["4. Persistence & Private Storage (Supabase)"]
        DB[("PostgreSQL + Row Level Security (Zero Medical Data)")]
        BUCKET["Private Storage Buckets (Short-Lived Signed URLs)"]
    end

    UI --> API
    REV --> API
    READ --> API
    API --> TEMML
    API --> PPTX_P
    API --> PDF_P
    PPTX_P --> VISION
    PDF_P --> VISION
    VISION -- "Draft LaTeX & Alt-Text JSON" --> API
    TEMML -- "Validated MathML + TeX Annotation" --> DB
    API --> DB
    API --> BUCKET
```

### 9.2 Architecture Decision Log (ADR)

| ADR ID | Keputusan Arsitektur | Alasan Teknis & Mitigasi Risiko |
|---|---|---|
| `ADR-001` | **Keluaran Utama Berupa HTML5 + MathML, Bukan Tagged PDF** | Remediasi Tagged PDF sulit dilakukan pengguna non-ahli (`F-11`: akurasi pemula 39,2%) dan penampil PDF peramban gagal meneruskan MathML ke pembaca layar (`F-13`). HTML5 + MathML kompatibel langsung dengan NVDA 2025.1+ (MathCAT) dan responsif di perangkat seluler. |
| `ADR-002` | **Eksekusi Validator Temml di Lapisan Node.js (Next.js), Bukan di Python Worker** | **Temml** adalah pustaka JavaScript/TypeScript murni. Menjalankannya secara native di lapisan server Node.js (dan berbagi paket yang sama untuk *live preview* di sisi klien) menghilangkan overhead *subprocess* lintas-bahasa di dalam kontainer Python FastAPI serta menjamin kesamaan hasil render 100% antara server dan panel tinjauan asisten. |
| `ADR-003` | **Dukungan Langsung `.pptx` (OpenXML) Sejak P0 Bersama `.pdf`** | Audit kami membuktikan berkas `.pptx` menyimpan 831 rumus secara terstruktur dalam `<m:oMath>` (`F-09`) sebelum dirusak oleh ekspor PDF (`F-10`). Memproses `.pptx` langsung di P0 membuat konversi rumus Office bersifat deterministik, cepat, dan hemat biaya API, sementara jalur `.pdf` menangani materi warisan. |
| `ADR-004` | **Larangan *Bulk Approval* Rumus & Pintasan Keyboard Ber-Modifier** | Skor keyakinan (*confidence*) LLM tidak terkalibrasi untuk menjamin kebenaran tanda matematika (`F-14`). Setiap rumus wajib diverifikasi manusia satu per satu. Untuk menjaga kecepatan kerja tanpa melanggar **WCAG 2.1.4 (Character Key Shortcuts)**, seluruh pintasan cepat menggunakan kombinasi modifier (`Alt+Shift+Key`) dan dapat dinonaktifkan. |
| `ADR-005` | **Tanpa Kolom Status Disabilitas & Ruang Kelas Berbasis RLS** | Mematuhi UU PDP No. 27/2022 (`F-05`) dengan tidak menyimpan data sensitif disabilitas, serta mematuhi pembatasan distribusi karya cipta (`F-04`) melalui *Row Level Security* ketat dan *Signed URLs* berumur pendek. |

---

## 10. Model Data Relasional

Skema basis data inti hanya mencakup entitas aktif P0 dan P1 (tanpa kolom rekam medis/status disabilitas):

```mermaid
erDiagram
    users ||--o{ course_members : joins
    courses ||--o{ course_members : has
    courses ||--o{ documents : contains
    documents ||--o{ issues : flags
    issues ||--o| fixes : resolves
    documents ||--o{ accessible_outputs : publishes
    accessible_outputs ||--o{ reader_reports : receives

    users {
        uuid id PK
        text email
        text full_name
        timestamptz created_at
    }

    courses {
        uuid id PK
        text course_code
        text course_name
        text workspace_mode "classroom_official | private_accommodation"
        uuid created_by FK
        text invite_code_hash
    }

    course_members {
        uuid course_id FK
        uuid user_id FK
        text role "lecturer | assistant | volunteer | student"
        timestamptz joined_at
    }

    documents {
        uuid id PK
        uuid course_id FK
        uuid uploaded_by FK
        text file_name
        text file_type "pptx | pdf"
        text source_rights_attestation "author_authorized | private_accommodation | synthetic_open"
        text storage_path
        int slide_or_page_count
        real readiness_score "0.0 - 100.0"
        text status "analyzing | reviewing | published"
    }

    issues {
        uuid id PK
        uuid document_id FK
        int page_number
        text issue_type "missing_alt | formula_omml | formula_bitmap | missing_title | image_only_slide | chart_image"
        text wcag_ref "1.1.1 | 1.3.1 | 2.4.2 | 2.4.6"
        jsonb region_meta "bbox_or_shape_id"
        text status "pending_review | verified | flagged_by_student"
    }

    fixes {
        uuid id PK
        uuid issue_id FK
        text fix_format "mathml_tex | alt_text | heading_text | semantic_table_html"
        text extraction_origin "deterministic_omml | vision_llm_draft | manual_author"
        text draft_latex_or_text
        text validated_mathml_or_html
        boolean temml_compile_passed
        uuid verified_by FK
        timestamptz verified_at
    }

    accessible_outputs {
        uuid id PK
        uuid document_id FK
        int version_number
        text html_bundle_path
        timestamptz published_at
    }

    reader_reports {
        uuid id PK
        uuid output_id FK
        uuid issue_id FK
        uuid reported_by FK
        text category "unclear_alt | math_readout_issue | broken_order"
        text note
        text status "open | resolved"
    }
```

---

## 11. Logika Inti Pemrosesan Dokumen dan Rumus

### 11.1 Heuristik Inspeksi Dokumen Deterministik
Selaras dengan skrip bukti di [evidence/audit/](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pptx.py), pemeriksaan tahap awal berjalan 100% berbasis aturan deterministik:
1. **Deteksi Gambar Tanpa Alt-Text (WCAG 1.1.1):**
   - Pada `.pptx`: Memeriksa setiap simpul `<p:pic>`; menandai isu apabila atribut `descr` pada `<p:cNvPr>` kosong dan elemen tidak memiliki penanda `<adec:decorative val="1"/>`.
   - Pada `.pdf`: Memeriksa objek gambar/figur yang tidak memiliki entri `/Alt` bermakna pada pohon struktur dokumen.
2. **Deteksi Slide Tanpa Judul Semantik (WCAG 2.4.2 / 2.4.6):**
   - Menandai slide `.pptx` yang tidak memiliki bentuk `<p:ph type="title"/>` atau `<p:ph type="ctrTitle"/>` berisi teks, lalu mengusulkan baris teks berukuran font terbesar di bagian atas slide sebagai kandidat `<h2>` untuk disetujui peninjau.
3. **Deteksi Slide Gambar Tanpa Teks Isi & Korupsi Glyph Matematika (WCAG 1.1.1 / 1.3.1):**
   - Menandai slide yang memiliki elemen `<a:blip>` namun nol karakter teks isi (*body text*), serta memindai lapisan teks PDF terhadap pola substitusi karakter rusak (seperti `U+0DB1` `න` atau blok *Private Use Area*).

### 11.2 Dual-Path STEM Equation Pipeline

```mermaid
flowchart TD
    SRC["Masukan Elemen Persamaan Matematika"] --> TYPE{"Jenis Sumber?"}

    TYPE -- ".pptx Native (<m:oMath>)" --> OMML["Konverter Deterministik OMML ke LaTeX"]
    TYPE -- ".pdf Region / Gambar Bitmap" --> VIS["Vision LLM: Ekstraksi LaTeX Terstruktur"]

    OMML --> TEMML{"Validator Node.js: Temml.renderToString()"}
    VIS --> TEMML

    TEMML -- "Error Sintaks (Percobaan 1)" --> RETRY["Prompt Koreksi Mandiri dengan Pesan Error Parser (Maks. 1x)"]
    RETRY --> TEMML
    TEMML -- "Masih Gagal" --> MANUAL["Status: Needs Manual Edit di Editor LaTeX"]

    TEMML -- "Valid" --> PREVIEW["Hasilkan MathML + <annotation encoding='application/x-tex'>"]
    MANUAL --> PANEL["Side-by-Side Verification Panel (Crop Asli vs Render Visual)"]
    PREVIEW --> PANEL

    PANEL --> HUMAN{"Tinjauan Manusia per Item (Tanpa Bulk Approve)"}
    HUMAN -- "Koreksi" --> EDIT["Sunting LaTeX Instan -> Kompilasi Ulang Temml"]
    EDIT --> PANEL
    HUMAN -- "Setujui (Alt+Shift+A)" --> LOCK["Simpan MathML Terverifikasi & Buka Kunci Publikasi"]
```

### 11.3 Struktur Markup Keluaran Aksesibel
Setiap persamaan yang telah disetujui disuntikkan ke dalam templat HTML5 menggunakan pembungkus semantik yang mendukung pembaca layar sekaligus penyalinan kode sumber:

```html
<figure class="equadoc-math-block" id="eq-slide8-05" aria-labelledby="eq-label-slide8-05">
  <math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
    <semantics>
      <!-- Pohon Presentation MathML hasil kompilasi deterministik Temml -->
      <mrow><!-- ... elemen mrow, mfrac, munderover ... --></mrow>
      <annotation encoding="application/x-tex">
        L = L_1 + L_2 = \int_0^1 3x\,dx + \int_1^3 (4 - x^2)\,dx = \frac{19}{6}\text{ sat luas}
      </annotation>
    </semantics>
  </math>
  <div class="equadoc-actions">
    <button type="button" data-copy-tex-from="eq-slide8-05">Copy LaTeX</button>
    <button type="button" data-flag-element="eq-slide8-05">Flag Element</button>
  </div>
</figure>
```

---

## 12. Privasi, Keamanan Data, Hak Cipta, dan Etika Demo

| Domain Kepatuhan | Kebijakan & Kontrol Teknis pada Equadoc |
|---|---|
| **Pelindungan Data Pribadi (UU PDP No. 27/2022)** | **Nol Data Sensitif Medis (`F-05`):** Equadoc tidak meminta, memproses, atau menyimpan status disabilitas pengguna. Seluruh peserta di ruang kelas resmi mengakses dokumen HTML5 yang sama; fitur pelaporan elemen mencatat kendala konten dokumen, bukan profil medis pelapor. |
| **Hak Cipta & Pembatasan Distribusi (UU No. 28/2014 Pasal 44, PP No. 27/2019, Perpres No. 1/2020)** | **Pemisahan Mode Distribusi (`F-04`):**<br>1. *Classroom Official Mode:* Digunakan apabila materi diunggah langsung oleh dosen pengampu atau asisten atas izin dosen pemilik materi, sehingga versi HTML5 sah diakses seluruh peserta kelas terdaftar.<br>2. *Private Accommodation Mode (Journey D):* Apabila materi diunggah mandiri oleh mahasiswa disabilitas/relawan pendamping untuk akomodasi belajar, akses dibatasi ketat hanya bagi mahasiswa bersangkutan dan pendamping terdaftar sesuai prinsip pengecualian non-komersial penyandang disabilitas.<br>3. Seluruh halaman dilindungi autentikasi RLS, dilengkapi header `noindex, nofollow`, dan mencantumkan atribusi sumber asli. |
| **Etika Data Demonstrasi Lomba (Handbook Compliance)** | Mematuhi aturan Handbook (*"Demonstrations should use appropriately authorized or synthetic data"*): berkas kuliah nyata di `./ppt/` **hanya** diproses secara lokal untuk statistik agregat anonim. Seluruh demo aplikasi, rekaman video semifinal, dan pengujian publik menggunakan **salindia STEM sintetis orisinal buatan tim** yang mereplikasi pola rumus dan diagram hasil temuan audit. |
| **Keamanan Kredensial & Rahasia Repositori** | Seluruh kunci API layanan disimpan sebagai variabel lingkungan server (`.env` masuk `.gitignore`; repositori hanya memuat `.env.example`). Sesuai aturan Handbook (*"Share credentials safely and avoid committing secrets to the repository"*), akun demo juri pada Final Day diserahkan melalui lembar/kanal instruksi penjurian resmi, **bukan ditulis terbuka di `README.md` publik**. |

---

## 13. Manajemen Risiko Teknis dan Operasional

| ID | Risiko Spesifik | Dampak | Mitigasi Teknis & Operasional |
|---|---|---|---|
| `R-01` | **Kesalahan Halus Simbol Matematika oleh Vision LLM** (misal $\le$ terbaca $<$, tanda minus hilang pada eksponen) | Tinggi (Kesalahan konsep akademik bagi mahasiswa tunanetra) | 1. Jalur `.pptx` mengekstrak `<m:oMath>` secara deterministik tanpa OCR vision.<br>2. Untuk jalur `.pdf`/bitmap, *bulk approval* dikunci mati; asisten wajib membandingkan gambar asli dan hasil render secara berdampingan per rumus (`ADR-004`).<br>3. Mahasiswa memiliki tombol `Flag Element` untuk koreksi cepat pasca-terbit. |
| `R-02` | **Perbedaan Perilaku Pembacaan MathML Antar-Peramban** | Sedang | Pengujian kompatibilitas difokuskan pada kombinasi rujukan resmi konsorsium DAISY: **Mozilla Firefox & Google Chrome/Edge terbaru di Windows dengan NVDA 2025.1+ (MathCAT built-in)**, ditambah tombol cadangan pembacaan teks struktur rumus dan salin LaTeX. |
| `R-03` | **Gangguan Internet / Wi-Fi di Lokasi Final Day Bandung** | Tinggi (Mengancam 30% nilai *Functionality & Reliability*) | Menyiapkan paket **Localhost Offline-Ready Fallback**: kontainer Docker PostgreSQL lokal, server Next.js + FastAPI lokal, serta cache respons draf untuk berkas salindia sintetis cadangan apabila API eksternal tidak terjangkau dari jaringan venue. |
| `R-04` | **Keengganan Asisten / Relawan Meninjau Banyak Slide** | Sedang | Antarmuka hanya menampilkan slide yang memiliki temuan isu (melewati slide teks bersih secara otomatis), dilengkapi pintasan keyboard ber-modifier (`Alt+Shift+A/E/N`) yang aman terhadap standar WCAG 2.1.4. |
| `R-05` | **Latensi & Batas Kuota API Multimodal saat Pemrosesan Deck Besar** | Sedang | Pemrosesan potongan gambar dilakukan secara asinkron per halaman dengan antrean *batch* terukur, *caching* berbasis hash SHA-256 gambar (logo berulang di tiap footer slide tidak diproses ulang!), dan batas ukuran unggahan. |

---

## 14. Protokol Validasi dan Indikator Dampak

Sesuai ketentuan Handbook (*"Research findings, user numbers, test results, and development progress must be reported accurately"*), Equadoc memisahkan secara transparan bukti yang **sudah terverifikasi saat ini** dan protokol pengujian yang **dijadwalkan untuk tahap Semifinal & Final**:

### 14.1 Bukti Dasar yang Telah Terverifikasi Saat Ini (`VERIFIED` — Pra-Submit 10 Nov)
- **Audit Kebutuhan Empiris Terukur:** Eksekusi skrip reproduksibel pada 11 deck kuliah STEM (299 slide) membuktikan **87,1% gambar tanpa alt-text (`F-06`)**, **65,6% slide tanpa judul semantik (`F-07`)**, **831 ekspresi rumus `<m:oMath>` (`F-09`)**, serta **67 insiden korupsi simbol integral menjadi `න` dan 149 deskripsi linear >100 karakter saat diekspor ke PDF (`F-10`)**.
- **Validasi Literatur & Tolok Ukur Industri:** Kegagalan alur remediasi PDF manual tervalidasi melalui studi `arXiv:2503.22216` (`F-11`: skor pemula 39,2% di Adobe Acrobat Pro), dan kelayakan alur kerja relawan mahasiswa tervalidasi melalui studi kampus inklusi nasional (`F-12`).

### 14.2 Rencana Pengujian Terukur Menuju Semifinal & Final (`TARGET` / `PLANNED`)
1. **Benchmark Akurasi Pipeline Rumus ($N \ge 50$ Persamaan STEM — Target Semifinal 30 Nov):**
   - Menjalankan protokol di [evidence/pilot-formula/README.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/pilot-formula/README.md) untuk mencatat tingkat kelolosan kompilasi Temml percobaan pertama, pasca-*retry* (target `F-18`: $\ge 95\%$), dan kecocokan semantik eksak sebelum peninjauan manusia.
2. **Uji Waktu Remediasi oleh Asisten Mahasiswa ($N \ge 5$ Partisipan Asisten/Relawan — Target Semifinal/Final):**
   - Mengukur waktu rata-rata penyelesaian peninjauan deck sintetis 30 slide menggunakan Equadoc (target `F-17`: $\le 5$ menit per deck) serta tingkat kesalahan rumus yang lolos setelah verifikasi berdampingan (target: $0$ kesalahan simbol kritis).
3. **Evaluasi Aksesibilitas Otomatis & Pembaca Layar Nyata (Target Pra-Final 15 Des):**
   - Audit otomatis menggunakan **axe-core / Lighthouse Accessibility** pada antarmuka penampil HTML5 (target: 0 pelanggaran kritis WCAG 2.2 AA).
   - Pengujian tugas terstruktur menggunakan **NVDA 2025.1+ dengan MathCAT Bahasa Indonesia** (serta minimal 1 sesi uji bersama pengguna pembaca layar/komunitas ULD kampus apabila tersedia dalam jendela waktu lomba; jika diuji internal dengan mode layar tertutup/*screen-curtain simulation*, status pengujian wajib diungkap jujur sebagai *blindfolded assistive technology test* sesuai aturan kejujuran Handbook).

---

## 15. Timeline Eksekusi dan Pembagian Peran Tim

### 15.1 Jadwal Kerja Terukur (`Semua Tenggat Resmi pada 23:59 WIB`)

| Rentang Tanggal | Fase Kerja | Aktivitas & Luaran Terukur | PIC |
|---|---|---|---|
| **8–9 Nov 2026** | Finalisasi Preliminary | Penguncian identitas anggota tim, penulisan final Abstrak Bahasa Inggris dari Bagian 21, konsolidasi 1 PDF bukti Twibbon seluruh anggota. | Lead + Seluruh Tim |
| **10 Nov 2026** | **Submit Preliminary** | Unggah PDF Abstrak (300–500 kata, tanpa cover) + PDF Bukti Twibbon sebelum 23:59 WIB; simpan tanda terima & arsip berkas. | Lead |
| **11–18 Nov 2026** | Fondasi Repositori & Parser | Inisialisasi repositori baru STACK 2026, skema Supabase + RLS, modul Python inspeksi `.pptx`/`.pdf`, dan pengumuman Semifinal (18 Nov). | Eng 2 + Eng 3 |
| **19–26 Nov 2026** | Pembangunan Core MVP (P0) | Integrasi konverter OMML, klien Vision LLM, validator Node.js Temml (`P0-02`), panel *Side-by-Side Review* (`P0-03`), dan penampil HTML5 + MathML (`P0-04`). | Eng 2 + Eng 3 |
| **27–29 Nov 2026** | Pengujian Awal & Video 2 Menit | Eksekusi benchmark $N \ge 50$ rumus, rekaman kontras suara NVDA (PDF rusak vs HTML5 MathCAT), penulisan Proposal $\le 10$ halaman + tanda tangan Declaration of Originality. | Lead + Seluruh Tim |
| **30 Nov 2026** | **Submit Semifinal** | Pengumpulan PDF Proposal + Video 1080p ($\le 2$ menit) sebelum 23:59 WIB. | Lead |
| **7–17 Des 2026** | Product Improvement (Top 10) | Penyelesaian `P0-05` (*Student Flagging Loop*), `P0-06` (RBAC + Supabase RLS + Server Publish Gate), `P1-01` & `P1-02`, audit otomatis `axe-core`, ekspor HTML5 mandiri, serta paket Docker *offline fallback*. | Seluruh Tim |
| **18 Des 2026** | Pembekuan Kode & Submit Final (`23:59 WIB`) | Finalisasi `README.md` (EN), Deck `16:9` ($\le 15$ slide + logo `s.id/AssetsSTACK2026`), gladi penuh 10+10 menit + simulasi Docker offline, dan submit 3 tautan final. | Seluruh Tim |
| **19 Des 2026** | **FINAL DAY (Auditorium IPTEKS CC Timur ITB, Bandung — 07:30 WIB)** | **Pitching Only (Tanpa Build Session):** Presentasi & Live Demo 10 menit + Q&A 10 menit (*Full English*). | Seluruh Tim |

### 15.2 Pembagian Tanggung Jawab Anggota (3–4 Orang)
- **Anggota 1 — Product, Accessibility & Research Lead (Ketua Tim):** Metodologi pengujian WCAG 2.2 AA & NVDA MathCAT, kepatuhan regulasi/Handbook, penyusunan dokumen bahasa Inggris (Abstrak, Proposal, Deck), serta orkestrasi alur demonstrasi.
- **Anggota 2 — Full-Stack & Assistive UI Engineer:** Arsitektur Next.js App Router, komponen aksesibel Radix UI, validator server Node.js Temml, antarmuka *Side-by-Side Review* dengan pintasan ber-modifier, penampil HTML5 + MathML, dan Supabase Auth/RLS.
- **Anggota 3 — Document Parser & Vision Pipeline Engineer:** Layanan FastAPI Python, ekstraksi OpenXML `.pptx` (`<m:oMath>`, hierarki bentuk, hash gambar) & `PyMuPDF`, integrasi Vision LLM terstruktur, serta modul `P1-01` ekstraksi grafik ke tabel HTML.
- **Anggota 4 — MathML QA, Evaluation & Reliability Engineer *(Jika 4 Orang; jika 3 orang dibagi ke Anggota 1 & 3)*:** Kurasi salindia STEM sintetis pengujian, eksekusi benchmark akurasi rumus, pengujian lintas peramban + screen reader, dan penyiapan lingkungan Docker *localhost fallback*.

---

## 16. Rencana Final Day Build Session

> [!NOTE]
> Berdasarkan **`STACK 2026 Final Day Pocket Book.docx`** terbaru, Final Day **19 Desember 2026** berformat **Pitching-only (tanpa sesi live coding)**. Seluruh pekerjaan `P1-01` & `P1-02` serta penguatan produksi diselesaikan sebelum batas submisi **18 Desember 2026 pukul 23:59 WIB** (checklist rinci ada di [FINAL_READINESS.md](./FINAL_READINESS.md)).

### Kondisi Prototipe Saat Check-In Pagi Final Day (Commit Awal Tercatat)
- Seluruh alur inti P0 (`P0-01` s.d. `P0-06`) telah berfungsi utuh: unggah `.pptx`/`.pdf` $\to$ deteksi isu & konversi rumus $\to$ verifikasi *Side-by-Side* $\to$ publikasi HTML5 + MathML $\to$ pembacaan NVDA MathCAT + fitur *Flag Element*.
- Grafik batang/garis pada slide masih diperlakukan sebagai gambar biasa yang hanya memiliki alt-text naratif singkat (belum diekstraksi menjadi struktur sel tabel data HTML).

### Dua Tugas Pengembangan Substantif Saat Build Session (P1 Scope)
1. **Tugas Substantif 1 (`P1-01`) — Chart-to-Semantic HTML Table Extractor & Verification Card:**
   - Mengimplementasikan endpoint ekstraksi data seri dari gambar grafik sederhana menjadi struktur JSON tervalidasi, merendernya menjadi elemen `<table class="equadoc-data-table">` lengkap dengan `<caption>` dan `<th scope="col">`, serta menambahkan kartu verifikasi nilai tabel di panel asisten agar mahasiswa tunanetra dapat menelusuri baris dan kolom angka grafik secara presisi.
2. **Tugas Substantif 2 (`P1-02`) — Formula Risk Token Highlighter & Indonesian Structural Preview:**
   - Menambahkan penganalisis deterministik pada panel *Side-by-Side Review* yang menyorot operator/batas rawan tertukar (tanda negatif, subskrip/superskrip bersarang, ketaksamaan $\le$/$<$) serta menampilkan pratinjau ringkasan struktur berbahasa Indonesia untuk mempercepat verifikasi asisten tanpa mengorbankan ketelitian.

### Prosedur Penutupan Sesi (*Cutoff Protocol* — Administratif Wajib)
- Menghentikan seluruh perubahan kode sebelum tenggat sesi *build*.
- Mencatat hash commit awal dan commit akhir, daftar fitur selesai vs batasan/simulasi yang tersisa, kontribusi per anggota, serta deklarasi bantuan AI ke dalam `README.md` produk (kredensial akun demo diserahkan terpisah secara aman di luar repositori publik).

---

## 17. Skenario Pitching dan Demonstrasi 10 Menit

Alokasi waktu mengikuti format resmi Handbook (**10 menit presentasi + live demo**, dilanjutkan **10 menit Q&A**; deck PDF maksimal **15 slide** di luar cover & lampiran):

| Menit | Segmen | Narasi & Aksi Panggung (Full English) |
|---|---|---|
| **0:00 – 1:15** | **1. Acoustic Empathy Hook** | Putar pembaca layar NVDA selama 15 detik pada PDF ekspor salindia kalkulus sintetis yang mereplikasi temuan Slide 8: terdengar ejaan rusak simbol integral dan pembacaan grafik kosong. Paparkan temuan audit lokal (`F-06`, `F-10`) dan urgensi nasional 3.128 mahasiswa disabilitas di 282 kampus (`F-01`, `F-03`). |
| **1:15 – 2:30** | **2. Problem Insight & Case 1 Fit** | Jelaskan mengapa perbaikan PDF manual gagal (`arXiv:2503.22216`: akurasi pemula 39,2% `F-11`) dan mengapa Equadoc memberdayakan kolaborasi asisten mahasiswa, relawan sebaya (`F-12`), dan pelaporan mahasiswa langsung ke format web HTML5 + MathML. |
| **2:30 – 6:30** | **3. Live End-to-End Demonstration** | 1. **Upload & Inspect:** Asisten mengunggah salindia STEM sintetis ke Equadoc; sistem mendeteksi gambar tanpa alt-text, slide tanpa judul, dan persamaan matematika.<br>2. **Strict Side-by-Side Review:** Tunjukkan perbandingan potongan rumus asli vs render MathML Temml, perlihatkan bahwa tombol *Publish* terkunci sebelum rumus diverifikasi, koreksi 1 subskrip secara *live*, lalu setujui dengan pintasan `Alt+Shift+A`.<br>3. **Final Day Feature Showcase:** Tunjukkan ekstraksi grafik menjadi tabel HTML semantik (`P1-01`) yang baru diselesaikan saat Build Session.<br>4. **Screen Reader Navigation & Student Feedback:** Buka halaman HTML5 terbitan, jalankan NVDA + MathCAT Bahasa Indonesia menelusuri pembilang dan penyebut integral menggunakan tombol panah keyboard, tekan `Copy LaTeX`, dan demonstrasikan tombol `Flag Element`. |
| **6:30 – 8:30** | **4. Architecture & Validation** | Jelaskan arsitektur dual-input (`.pptx` OMML deterministik + `.pdf` Vision + Node.js Temml validator), hasil pengujian terukur (akurasi kompilasi, waktu peninjauan, audit axe-core), serta keterbatasan sistem secara jujur. |
| **8:30 – 10:00** | **5. Privacy, Sustainability & Closing** | Tekankan desain nol data medis (UU PDP `F-05`), kontrol akses kelas berjenjang (UU Hak Cipta `F-04`), struktur biaya API selektif yang sangat ringan, dan visi integrasi inklusif lintas kampus Indonesia. |

---

## 18. Strategi Pertahanan Tanya Jawab Juri

### Q1: *"Anthology Ally sudah mendukung Bahasa Indonesia dan AI Alt Text, sedangkan Mathpix sangat akurat untuk OCR rumus. Mengapa Equadoc tetap dibutuhkan?"*
- **Jawaban Inti:** Kami mengakui keunggulan keduanya secara faktual (`F-16`). Namun, Anthology Ally adalah sistem tingkat institusi yang terikat kontrak lisensi enterprise pada LMS tertentu, sehingga tidak bisa langsung dipakai oleh asisten praktikum atau relawan ULD di mayoritas 282 kampus inklusi Indonesia. Sebaliknya, Mathpix adalah utilitas konversi perorangan/API tanpa manajemen kelas, tanpa penguncian verifikasi *Side-by-Side* wajib per rumus, dan tanpa alur umpan balik isu dari mahasiswa pembaca layar. Equadoc menjembatani celah tersebut sebagai ruang kerja kolaboratif ringan tingkat kelas yang memproses `.pptx` secara deterministik dan `.pdf` dengan pengaman sintaks Temml.

### Q2: *"Mengapa tidak membuat add-in di dalam PowerPoint saja agar diperbaiki langsung oleh dosen saat menulis slide?"*
- **Jawaban Inti:** Ada dua realitas lapangan di kampus Indonesia: pertama, studi literatur inklusi nasional (`F-12`) menunjukkan bahwa adaptasi materi tidak dikerjakan dosen sendirian melainkan oleh asisten dan relawan sebaya setelah salindia selesai disusun dosen; kedua, ribuan materi perkuliahan beredar dalam bentuk berkas `.pdf` warisan yang file `.pptx` aslinya sudah tidak tersedia bagi mahasiswa/relawan. Dengan mendukung `.pptx` (ekstraksi OMML murni sebelum rusak) sekaligus `.pdf` (remediasi visual terverifikasi) menjadi HTML5 + MathML, Equadoc menyelesaikan kedua skenario sekaligus dan menghindari kerusakan ekspor PDF bawaan (`F-10`).

### Q3: *"Bagaimana Anda mencegah AI mengarang simbol matematika yang salah dan menyesatkan mahasiswa tunanetra saat belajar ujian?"*
- **Jawaban Inti:** Kami menerapkan pertahanan berlapis (*Defense-in-Depth*): (1) untuk berkas `.pptx`, rumus `<m:oMath>` dikonversi secara deterministik berbasis struktur XML tanpa menebak lewat Vision LLM; (2) untuk potongan gambar pada `.pdf`, keluaran LaTeX wajib lolos kompilasi deterministik mesin **Temml**; (3) sistem memblokir *bulk approval* pada seluruh item rumus sehingga asisten wajib membandingkan potongan asli dan render visual secara berdampingan; dan (4) mahasiswa memiliki tombol `Flag Element` untuk menandai bagian yang mencurigakan.

### Q4: *"Mengapa keluarannya berupa halaman Web HTML5 di luar file PDF, bukan memperbaiki file PDF-nya langsung?"*
- **Jawaban Inti:** Berdasarkan riset CHI '25 (`arXiv:2503.22216`, `F-11`), remediasi tag PDF di Adobe Acrobat Pro sangat rentan gagal (akurasi pemula hanya 39,2% dan 14 dari 19 peserta kehabisan waktu 20 menit). Lebih krusial lagi, dokumentasi teknis DAISY dan Ordecto (`F-13`) membuktikan bahwa mesin penampil PDF bawaan peramban Chrome/Edge gagal meneruskan pohon MathML ke screen reader. Sebaliknya, HTML5 + MathML didukung secara native oleh peramban dan pustaka MathCAT pada NVDA 2025.1+ untuk navigasi per suku berbahasa Indonesia.

### Q5: *"Apakah membagikan materi hasil konversi ke seluruh kelas melanggar hak cipta buku/slide?"*
- **Jawaban Inti:** Tidak, karena Equadoc memisahkan dua mode ruang kerja sesuai UU Hak Cipta No. 28/2014 Pasal 44 dan Perpres No. 1/2020 (`F-04`): *Classroom Official Mode* mewajibkan pengunggah adalah dosen pemilik hak atau asisten atas otorisasi dosen untuk kelas tertutupnya sendiri; sementara *Private Accommodation Mode* membatasi akses hanya bagi mahasiswa penyandang disabilitas dan pendamping terdaftar secara non-komersial tanpa pengindeksan publik.

### Q6: *"Populasi mahasiswa tunanetra tercatat 1.727 di seluruh Indonesia. Bagaimana meyakinkan kampus bahwa sistem ini layak diadopsi luas?"*
- **Jawaban Inti:** Pertama, Permendikbudristek No. 48 Tahun 2023 (`F-03`) menjadikan penyediaan materi aksesibel sebagai kewajiban hukum mutlak dengan sanksi administratif bagi perguruan tinggi, berapa pun jumlah mahasiswa disabilitas di satu prodi. Kedua, melalui *curb-cut effect*, keluaran HTML5 responsif Equadoc langsung bermanfaat bagi seluruh mahasiswa umum di kelas untuk membaca materi di ponsel dengan nyaman, mencari kata kunci lintas slide, dan menyalin rumus LaTeX untuk laporan akademik.

---

## 19. Deklarasi Bantuan Kecerdasan Buatan (AI Disclosure)

Mematuhi aturan Handbook (*"Material AI assistance must be disclosed in the proposal and product README, including the tool and its role"*):

| Komponen / Tahap | Perkakas / Model AI | Peran Spesifik & Tanggung Jawab Tim Manusia |
|---|---|---|
| **Runtime Produk — Draf Alt-Text & OCR Rumus Bitmap** | Multimodal Vision LLM API *(versi model produksi spesifik dikunci pada pembekuan MVP 18 Nov 2026 dan dicantumkan persis di Proposal & `README.md`)* | Menghasilkan draf awal deskripsi gambar teknis dan sintaks LaTeX khusus untuk potongan gambar rumus pada PDF/bitmap. **Divalidasi deterministik oleh Temml dan wajib disetujui manusia per item.** |
| **Runtime Produk — Konversi OMML & Validasi Matematika** | Parser XML Deterministik & Pustaka Open-Source **Temml** (Non-AI) | Mengonversi `<m:oMath>` dan mengompilasi LaTeX ke MathML standar W3C secara deterministik tanpa model generatif. |
| **Pengembangan Perangkat Lunak & Penyelarasan Dokumen** | AI Coding & Research Assistant (Antigravity IDE) | Membantu penelusuran silang dokumentasi standar aksesibilitas, pembuatan kerangka uji (*scaffolding*), dan peninjauan konsistensi dokumentasi. Seluruh skrip audit, arsitektur, kode aplikasi, dan pengujian diverifikasi serta dipertanggungjawabkan penuh oleh anggota tim terdaftar. |

---

## 20. Pemetaan Kriteria Penilaian Handbook ke SSOT

### 20.1 Preliminary Phase (Total 100%)

| Kriteria Handbook | Bobot | Bagian Pengampu di SSOT | Bukti Penguat Utama |
|---|---:|---|---|
| **Problem Clarity** (*Specific users, a real need, and relevant supporting evidence*) | **30%** | Bagian 2 (`F-01`..`F-10`), Bagian 3, Bagian 5 | Data PDDikti 3.128 mahasiswa (`F-01`), Permendikbudristek 48/2023 (`F-03`), audit reproduksibel 11 deck / 299 slide: 87,1% tanpa alt-text (`F-06`) & 67 korupsi integral `න` + 149 alt linear >100 karakter (`F-10`). |
| **Fit to the Selected Case** (*Clear connection between problem, solution, and chosen case*) | **20%** | Bagian 1.1, Bagian 4.2, Bagian 5, Bagian 7.2 | Pemetaan langsung ke *Case 1: Smarter Campus and Learning* melalui kolaborasi asisten mahasiswa, relawan sebaya, mahasiswa pembaca layar, dan mekanisme `Flag Element`. |
| **Value and Originality** (*Usefulness and distinction from existing alternatives*) | **25%** | Bagian 4.1, Bagian 6.1, Bagian 6.3, Bagian 11.2 | Dual-path pipeline (`.pptx` OMML deterministik + `.pdf` Vision + Temml Node validator), larangan *bulk approval* berdampingan, keluaran HTML5 + MathML untuk NVDA MathCAT Bahasa Indonesia. |
| **Feasibility** (*Realistic scope, technology, and development plan*) | **15%** | Bagian 8, Bagian 9, Bagian 15, Bagian 16 | Pemangkasan tegas modul audio live ke P2; fokus 100% pada remediasi dokumen STEM dengan jadwal terukur menuju 30 Nov & 18–19 Des. |
| **Abstract Clarity** (*Coherent explanation and compliance with required format*) | **10%** | Bagian 1.3, Bagian 21, Bagian 22 | *Abstract Source Block* (Bagian 21) patuh batas 300–500 kata, bahasa Inggris penuh, tanpa cover terpisah, dan memisahkan *Source Acknowledgments*. |

### 20.2 Semifinal Phase (Total 100%) & Final Phase (Total 100%)

| Tahap | Kriteria & Bobot | Bagian Pengampu di SSOT |
|---|---|---|
| **Semifinal** | Problem Understanding (**25%**), Solution Design (**25%**), Technical Feasibility (**20%**), Execution & Validation (**20%**), Communication (**10%**) | Bagian 3 & Bagian 6.1 (Problem & Alternatives), Bagian 4 & Bagian 7 (Workflow & Value), Bagian 8–Bagian 11 (Architecture & Scope), Bagian 13–Bagian 16 (Validation, Risks, Milestones, Final Day Plan), Bagian 12 & Bagian 19 (Honest Progress & AI Disclosure). |
| **Final Day** | Functionality & Reliability (**30%**), Problem Fit (**20%**), Technical Quality (**15%**), Usability & Accessibility (**10%**), Validation & Impact (**10%**), Final Day Execution (**10%**), Pitch & Technical Understanding (**5%**) | Bagian 7.1–Bagian 7.2 & Bagian 13 `R-03` (Core Flow + Offline Fallback), Bagian 4.2 (Case Fit), Bagian 9–Bagian 12 (Architecture, RLS, Safe Secrets), Bagian 9.2 `ADR-004` & Bagian 11.3 (WCAG 2.2 AA & Modifier Hotkeys), Bagian 14 (Tests & Honest Limitations), Bagian 16 (`P1-01` & `P1-02` Traceable Commits), Bagian 17–Bagian 18 (10-Min Demo & Q&A Defense). |

---

## 21. Abstract Source Block (Acuan Resmi Preliminary)

> [!IMPORTANT]
> Blok ini disusun khusus mengikuti **Format 7-Bagian Resmi dari Guidelines_Abstract STACK 2026** (panitia GDGoC ITB) agar naskah final [Abstract_STACK2026_English.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/Abstract_STACK2026_English.md) patuh 100% pada seluruh kriteria penilaian:
> 1. **Panjang Kata:** **460 kata isi murni (493 kata dengan judul bagian)**, tepat di tengah batas **300–500 kata** (tidak termasuk Source Acknowledgments).
> 2. **Format Dokumen:** PDF 1 halaman tanpa cover terpisah (*without a separate cover*).
> 3. **Blok Identitas:** Team name, project title, selected case, and members (dengan penanda leader) di kepala naskah.
> 4. **Bahasa:** Full English formal.
> 5. **7 Bagian Berurutan:** 1. Problem, 2. Intended Users, 3. Supporting Observations or Evidence, 4. Proposed Solution and Core User Flow, 5. How It Differs from Existing Alternatives, 6. Planned Technologies, 7. Expected Benefit and Development Plan.
> 6. **Integritas Bukti Lapangan & Berita Nasional:** Bagian 3 menggabungkan data makro nasional Kemdiktisaintek PDDikti/berita (3.128 mahasiswa, 282 kampus, 1.727 disabilitas netra), audit komputasional lokal (11 deck, 299 slide, 87,1% tanpa alt, 65,6% tanpa judul), serta tolok ukur saintifik Adobe Acrobat Pro 39,2% (CHI '25).
> 7. **Daftar Rujukan:** Sumber publik dan literatur diakui pada bagian *Source Acknowledgments* setelah naskah abstrak.

### Naskah Terverifikasi (Terkunci Sesuai Guidelines)

**Identity Block:**
- **Team Name:** 4 IT OTW Big Tech
- **Project Title:** Equadoc: Collaborative STEM Courseware Remediation into Navigable HTML5 and MathML for Visually Impaired Students
- **Selected Case:** Case 1: Smarter Campus and Learning
- **Members:** Evan Christian Nainggolan (leader), Rayhan Agnan Kusuma, Rayka Dharma Pranandita, Naufal Ardhana

**Abstract Sections:**
1. **Problem (51 kata):** Undergraduate students with visual impairments pursuing STEM degrees in Indonesian universities face severe academic exclusion from inaccessible digital courseware. Although Permendikbudristek No. 48/2023 mandates reasonable accommodations under administrative sanctions, everyday lecture slides and exported PDFs remain unreadable by screen readers: mathematical formulas degrade into corrupted glyphs and diagrams lack alternative text.
2. **Intended Users (44 kata):** Student teaching assistants managing weekly slides, peer volunteers and campus disability service units (ULD) adapting materials, and visually impaired students studying STEM courses using screen readers. Document adaptation in Indonesian universities is practically driven by student assistants and peer volunteers rather than isolated faculty.
3. **Supporting Observations or Evidence (97 kata):** National reports (Kemdiktisaintek PDDikti, June 2026) document 3,128 disabled students across 282 Indonesian campuses, with visual impairment forming the largest group (1,727 records). Locally, our audit of 11 undergraduate STEM lecture decks (299 slides) found that 87.1% of images (216 of 248) lack alt-text and 65.6% of slides lack semantic headings. Exporting 831 native equations across three decks to PDF produced 67 integral glyph corruptions and 839 linear descriptions reaching 403 characters. In benchmark studies, novice users remediating scientific PDFs in Adobe Acrobat Pro achieved only 39.2% tag accuracy, with 14 of 19 failing within 20 minutes.
4. **Proposed Solution and Core User Flow (97 kata):** Equadoc is a collaborative web platform converting .pptx and .pdf courseware into WCAG 2.2 AA-compliant HTML5 with native MathML. The core flow has four steps: (1) an assistant uploads a lecture deck, which an automated worker inspects for missing headings, unlabelled visuals, and formulas; (2) OpenXML formulas convert deterministically, while PDF formulas receive AI drafts validated by the Temml math engine; (3) the assistant reviews each equation side-by-side against its original crop (bulk approval is prohibited); (4) visually impaired students read the accessible document using NVDA with MathCAT, copy LaTeX, and flag unclear elements back to reviewers.
5. **How It Differs from Existing Alternatives (47 kata):** Unlike Anthology Ally, which requires enterprise LMS contracts unavailable to most Indonesian classrooms, Equadoc enables lightweight, class-level adoption. Unlike Mathpix, an individual OCR utility lacking role management or student feedback, Equadoc integrates assistants, volunteers, and screen-reader users into a structured verification loop with deterministic validation before publication.
6. **Planned Technologies (48 kata):** A Next.js frontend with Radix UI primitives, a Node.js validation layer running the Temml LaTeX-to-MathML compiler, a Python FastAPI worker with OpenXML and PyMuPDF parsers, and Supabase PostgreSQL with row-level security. A multimodal vision API drafts alt-text and bitmap formulas; all drafts require deterministic compilation and human sign-off.
7. **Expected Benefit and Development Plan (76 kata):** Expected benefit: targets reducing deck remediation review to under five minutes (estimated), achieving at least 95% formula compilation, and enabling sub-60-second screen-reader navigation. Classmates also benefit from mobile reflow and LaTeX copying. Development plan: Semifinal delivers the dual-input parser, Temml validator, review workspace, and accessible reader; pre-final adds student element flagging; Final Day implements chart-to-table extraction and formula risk highlighting. The main risk is vision-model equation hallucination, mitigated by deterministic compilation checks and mandatory human verification.

---

## 22. Gate Kesiapan SSOT dan Checklist Pra-Submit

### 22.1 Status Gate Kesiapan `EQUADOC-SSOT-v1.0`
- [x] **Gate 1 — Verifikasi Statistik & Literatur:** Angka PDDikti (`3.128` kepala & `1.727` catatan netra beserta penjelasan pencatatan disabilitas majemuk), pasal regulasi (UU 8/2016 Pasal 40 & 42, Permendikbudristek 48/2023, UU 28/2014 Pasal 44, PP 27/2019, Perpres 1/2020, UU PDP 27/2022), dan tolok ukur `arXiv:2503.22216` (`39,2%` akurasi pemula) telah diverifikasi di [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md).
- [x] **Gate 2 — Bukti Audit Reproduksibel di Workspace:** Skrip [audit_pptx.py](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pptx.py) dan [audit_pdf.py](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/audit/audit_pdf.py) beserta keluaran CSV telah dieksekusi dan menghasilkan angka identik dengan Fact Sheet (`F-06`..`F-10`).
- [x] **Gate 3 — Eliminasi Kontradiksi Arsitektur & Scope:** `.pptx` diproses langsung sejak P0 (`ADR-003`), Temml ditempatkan secara akurat di Node.js (`ADR-002`), P1 dibatasi tepat 2 tugas substantif Final Day (tanpa menghitung `README.md` sebagai fitur), pintasan keyboard memakai modifier patuh WCAG 2.1.4 (`ADR-004`), dan kredensial demo dipisahkan dari repositori publik.
- [x] **Gate 4 — Kepatuhan Kejujuran Klaim Handbook:** Klaim yang belum memiliki log pengujian dipisahkan tegas sebagai `TARGET` (`F-17`..`F-19`); tolok ukur durasi tanpa sumber dihapus dan diganti literatur terverifikasi (`F-11`).
- [x] **Gate 5 — Pengisian Identitas Tim Final:** Tim `4 IT OTW Big Tech` (Evan Christian Nainggolan [Leader], Rayhan Agnan Kusuma, Rayka Dharma Pranandita, Naufal Ardhana) terkunci pada Bagian 1.2 dan Abstrak.

### 22.2 Checklist Administratif Pra-Submit Preliminary (Tenggat: 10 Nov 2026, 23:59 WIB)
- [ ] Periksa kesesuaian format dengan contoh resmi panitia pada `https://s.id/AbstractMaterialSTACK2026`.
- [ ] Finalisasi berkas PDF Abstrak Bahasa Inggris (**300–500 kata**, tanpa cover terpisah, memuat nama tim, judul proyek, case terpilih, dan nama seluruh anggota).
- [ ] Pastikan **setiap anggota tim (termasuk ketua)** telah menyelesaikan ke-4 syarat promosi registrasi di `https://s.id/RegistrationMaterialsSTACK2026`:
  - [ ] Unggah Twibbon resmi ke feed Instagram pribadi (menggunakan template, caption, dan tag resmi; akun tidak dikunci/tetap dapat diverifikasi selama masa penjurian).
  - [ ] Unggah poster resmi STACK 2026 ke akun Instagram pribadi.
  - [ ] Bagikan pesan broadcast resmi STACK 2026 ke **3 grup chat berbeda per orang**.
  - [ ] Ikuti (*follow*) akun Instagram resmi `@gdgocitb`.
- [ ] Konsolidasikan bukti Twibbon seluruh anggota ke dalam **1 berkas PDF tersendiri** yang memuat: nama anggota, handle Instagram, URL unggahan, dan tangkapan layar yang memperlihatkan unggahan sekaligus identitas akun.
- [ ] Unggah kedua berkas PDF melalui formulir/platform resmi sebelum **10 Nov 2026 pukul 23:59 WIB**, simpan bukti tanda terima (*submission receipt*), dan arsipkan salinan persis berkas yang dikirim.

---

## 23. Daftar Pustaka dan Referensi Terverifikasi

Seluruh referensi di bawah ini telah diverifikasi pada [evidence/sources.md](file:///c:/Users/asus/OneDrive/Documents/RANDOM%20IT/lomba/gdgoc-itb/evidence/sources.md) dan siap dicantumkan pada bagian *Source Acknowledgments* Abstrak (dikecualikan dari batas 300–500 kata) maupun daftar pustaka Proposal Semifinal:

1. **Kemdiktisaintek RI / DetikEdu (2026).** *Jumlah Mahasiswa Disabilitas RI Capai 3.128 Orang, Tersebar di 282 Kampus.* Paparan Direktorat Pembelajaran dan Kemahasiswaan (Belmawa) berbasis PDDikti. https://www.detik.com/edu/perguruan-tinggi/d-8536719/jumlah-mahasiswa-disabilitas-ri-capai-3-128-orang-tersebar-di-282-kampus
2. **Kementerian Pendidikan, Kebudayaan, Riset, dan Teknologi RI (2023).** *Permendikbudristek Nomor 48 Tahun 2023 tentang Akomodasi yang Layak untuk Peserta Didik Penyandang Disabilitas pada Satuan Pendidikan Anak Usia Dini Formal, Pendidikan Dasar, Pendidikan Menengah, dan Pendidikan Tinggi.* JDIH BPK RI. https://peraturan.bpk.go.id/Details/285711/permendikbudriset-no-48-tahun-2023
3. **Republik Indonesia (2016 & 2020).** *Undang-Undang Nomor 8 Tahun 2016 tentang Penyandang Disabilitas (Pasal 40 & Pasal 42)* serta *Peraturan Pemerintah Nomor 13 Tahun 2020 tentang Akomodasi yang Layak untuk Peserta Didik Penyandang Disabilitas.* JDIH BPK RI. https://peraturan.bpk.go.id/Details/132596/pp-no-13-tahun-2020
4. **Republik Indonesia (2014, 2019, & 2020).** *UU Nomor 28 Tahun 2014 tentang Hak Cipta (Pasal 44)*, *PP Nomor 27 Tahun 2019 tentang Fasilitas Akses Terhadap Ciptaan Bagi Penyandang Disabilitas*, dan *Perpres Nomor 1 Tahun 2020 tentang Pengesahan Traktat Marrakesh*.
5. **Republik Indonesia (2022).** *Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).*
6. **Schmitt-Koopmann, F. M., Huang, E. M., Hutter, H.-P., & Darvishy, A. (2025).** *Towards More Accessible Scientific PDFs for People with Visual Impairments: Step-by-Step PDF Remediation to Improve Tag Accuracy.* Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems (CHI '25) / arXiv:2503.22216. https://arxiv.org/abs/2503.22216
7. **Jurnal Pendidikan Inklusi Universitas Negeri Surabaya / UNESA (2021).** *Tantangan dan Strategi Pendidikan Inklusi di Perguruan Tinggi di Indonesia: Literature Review.* Jurnal Inklusi, Vol. 4 No. 2, hlm. 92–102. https://journal.unesa.ac.id/index.php/ji/article/download/10905/5643/44379
8. **The DAISY Consortium & NV Access (2025–2026).** *Accessible STEM using MathCAT & Built-in MathCAT Indonesian Speech Support in NVDA 2025.1+.* https://daisy.org/news-events/articles/accessible-stem-using-mathcat/
9. **Ordecto Technical Accessibility Guide (2026).** *What Is MathML? Accessible Math in PDF and Web Browsers.* https://ordecto.com/mathml
10. **Johns Hopkins University WSE Accessibility (2025).** *InSightFull: Alt Text, AI Accuracy & Accessibility in STEM.* https://accessibility.jhu.edu/wp-content/uploads/sites/31/InSightFull-Alt-Text-Accurate-AI-and-Accessibility-in-STEM.pdf
11. **OpenAI Platform Documentation (2025–2026).** *Speech to Text Guide: Prompting & the 224-Token Context Limit.* https://platform.openai.com/docs/guides/speech-to-text/prompting
12. **Anthology Inc. (2025–2026).** *Anthology Ally Product Specification: AI Alt Text Assistant & Multilingual Support.* https://www.anthology.com/products/teaching-and-learning/learning-effectiveness/anthology-ally