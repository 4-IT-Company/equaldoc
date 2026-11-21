# Tenggat

> **One class deadline record. Know what is due, what changed, and why.**

Tenggat membantu PJ matkul mengubah pengumuman tugas yang tersebar menjadi catatan tenggat bersama yang memiliki sumber dan riwayat perubahan. Mahasiswa melihat tenggat saat ini, perubahan sejak terakhir mereka meninjau tugas, dan informasi yang masih perlu diklarifikasi.

| Parameter | Keputusan |
|---|---|
| Kompetisi | STACK 2026, GDGoC ITB |
| Pilihan kasus | **Case 1: Smarter Campus and Learning** |
| Pengguna awal | PJ matkul/komting sebagai pengelola; mahasiswa kelas tersebut sebagai pembaca dan pengusul |
| Platform | Web mobile-first; instalasi aplikasi tidak wajib |
| Status | Konsep dan rencana validasi. Belum ada kode atau hasil uji pengguna. Semua implementasi dibuat baru untuk STACK 2026. |
| Posisi produk | Koordinasi informasi tugas kelas, bukan planner pribadi atau chatbot umum |
| Dokumen | Dokumen kerja internal. Abstrak, proposal, video, README, slide, dan pitch wajib berbahasa Inggris. |

## 1. Masalah yang ingin dibuktikan

**Hipotesis utama:** satu kelas menghabiskan usaha berulang untuk menemukan, memastikan, dan menyebarkan versi terkini dari pengumuman tugas. Tenggat yang berubah atau memiliki keterangan tidak lengkap membuat catatan pribadi dan pesan lama tidak lagi dapat diandalkan.

Contoh sintetis: tugas semula dikumpulkan Jumat. Pengumuman berikutnya memperpanjang tenggat menjadi Senin untuk kelas B saja. Kalender LMS masih menunjukkan Jumat. Mahasiswa perlu mengetahui tanggal yang berlaku untuk kelasnya, sumber keputusan itu, dan apa yang berubah.

Pisahkan empat penyebab saat wawancara:
- **Tidak tahu:** pengumuman tidak ditemukan atau tidak terbaca.
- **Tidak yakin:** ada dua versi, konteks kelas tidak jelas, atau waktu tidak disebutkan.
- **Lupa:** informasi benar sudah diketahui tetapi tidak diingat.
- **Tidak selesai:** informasi diketahui tetapi waktu, pemahaman, atau kapasitas kerja tidak cukup.

Tenggat berfokus pada dua penyebab pertama. Jangan mengklaim menyelesaikan prokrastinasi, pemahaman materi, atau semua tugas terlambat.

**Bukti saat ini:** pengalaman pendiri yang disebut dalam ide awal, ditambah literatur eksternal di §20. Frekuensi masalah, kesediaan PJ memakai produk, dan dampak lokal belum diketahui. Jangan menulis statistik pengguna Indonesia sebelum penelitian lokal dilakukan.

## 2. Insight dan perubahan sudut pandang

> **Unit pekerjaan bukan satu mahasiswa yang menambahkan tanggal. Unit pekerjaan adalah satu kelas yang mempertahankan informasi tugas yang dapat ditelusuri.**

AI capture adalah alat pengurang input, bukan alasan utama produk ada. Kalender bersama sudah dapat membagikan tanggal. Tenggat perlu membuktikan bahwa pengelolaan sumber, perubahan, dan ketidakpastian memberi manfaat tambahan dengan beban pengelola yang dapat diterima.

Tiga pertanyaan yang dijawab layar utama:
1. Apa yang harus dikumpulkan?
2. Apa yang berubah sejak saya terakhir meninjaunya?
3. Dari mana informasi ini, dan apa yang belum pasti?

**Batas klaim:** catatan yang disetujui kurator bukan keputusan resmi universitas. Produk membantu kelas menyelaraskan informasi, tidak menentukan kebijakan dosen.

## 3. Pengguna dan jalur adopsi

### Pengguna utama: PJ matkul / komting
- Sudah meneruskan pengumuman dan menerima pertanyaan ulang.
- Ingin memperbarui satu catatan, bukan menjawab pertanyaan yang sama berkali-kali.
- Memilih sumber, mengklarifikasi konflik, dan menerbitkan perubahan.
- Dapat menunjuk kurator cadangan untuk mengurangi ketergantungan pada satu orang.

### Pengguna penerima manfaat: mahasiswa satu kelas
- Membuka tampilan mobile untuk melihat tenggat dan perubahan.
- Dapat mengusulkan koreksi dengan sumber; tidak bebas mengganti catatan terbit.
- Tidak harus memberikan nomor telepon, alasan ketidakhadiran, atau data kesehatan.

### Jalur awal
PJ membuat kelas, memasukkan beberapa tugas, lalu membagikan undangan ke grup yang sudah ada. PJ dapat menyalin ringkasan terbit untuk ditempel kembali ke WA. Isi ringkasan memuat versi/waktu pembaruan dan menyebut bahwa salinan dapat menjadi usang; sumber lengkap tetap privat untuk anggota.

**Tidak ada bot yang membaca grup WA.** Pengguna memilih teks yang akan dimasukkan. Anggota perlu masuk untuk mengakses feed privat. Mode personal terpisah tidak termasuk scope inti: produk masih mempunyai risiko adopsi dan ketergantungan pada kurator.

## 4. Alternatif dan diferensiasi yang harus diuji

| Alternatif | Kemampuan yang diakui | Pertanyaan pembanding |
|---|---|---|
| Google Calendar / spreadsheet bersama yang dikelola PJ | Satu orang dapat mengelola informasi untuk seluruh kelas | Apakah sumber dan riwayat perubahan Tenggat mengurangi kesalahan dengan usaha pemeliharaan yang sebanding? |
| Todoist | Halaman produk menyebut capture dari teks, foto, suara, dan email [S1] | Apakah alur koordinasi revisi satu kelas lebih mudah di Tenggat? Jangan mengklaim Todoist hanya input manual. |
| MyStudyLife | Schedule Scan, iCal import, dan AI assistant sudah didokumentasikan [S2] | Apakah kebutuhan kelas berbeda dari kebutuhan planner siswa? Jangan mengklaim tidak ada AI atau impor. |
| LMS / Google Classroom | Dapat menyediakan pengumuman dan tenggat resmi | Apakah kelas sasaran benar-benar memiliki informasi penting di luar platform tersebut? |
| Pengumuman/pin WA | Tidak memerlukan kebiasaan atau aplikasi baru | Apakah tampilan lintas matkul dan perubahan benar-benar lebih berguna daripada pengumuman yang dikelola dengan baik? |

**Diferensiasi yang diusulkan, belum terbukti unik:** pengumuman sumber → usulan → persetujuan kurator → riwayat revisi → penanda perubahan untuk pembaca. Tidak mengklaim sebagai produk pertama atau satu-satunya. Lakukan perbandingan hands-on sebelum proposal.

## 5. Value proposition dan prinsip

**English pitch:**
> “Tenggat helps class representatives turn scattered assignment announcements and revisions into one source-backed deadline timeline, so classmates can see what is due, what changed, and what still needs clarification.”

Prinsip:
- **Capture once, coordinate as a class.** Kurangi pengetikan ulang tanpa menjanjikan nol input.
- **Explain the change.** Tanggal lama, tanggal baru, sumber, dan alasan keputusan dapat dibaca.
- **Show uncertainty honestly.** Informasi tidak lengkap tidak diubah menjadi kepastian palsu.
- **Keep the human decision.** AI mengusulkan; kurator menerbitkan.
- **Do not create another inbox without removing work.** Beban PJ adalah metrik utama, bukan biaya yang disembunyikan.

## 6. Core user journey

### A. Pengumuman pertama
1. PJ memilih kelas dan menempel potongan pengumuman.
2. Pengguna meninjau/redaksi teks sebelum dikirim ke penyedia AI; input manual tetap tersedia.
3. AI mengusulkan judul, frasa tenggat, cara pengumpulan, dan potongan bukti per field.
4. Tanggal relatif meminta tanggal pesan asli. Waktu yang tidak disebutkan tetap kosong.
5. PJ memperbaiki draf lalu menerbitkan revisi pertama.
6. Anggota melihat tugas, sumber, dan label **Curator-confirmed**, bukan “officially verified”.

### B. Perubahan atau pertentangan
1. Anggota memasukkan pengumuman baru dan memilih tugas yang mungkin terkait.
2. Sistem dapat menyarankan kandidat tugas, tetapi tidak menggabungkan atau mengganti otomatis.
3. Usulan yang menantang informasi terbit membuka tanda **Needs clarification**. Tanggal terakhir yang diterbitkan tetap terlihat sebagai informasi sebelumnya, bukan dipresentasikan sebagai kepastian terkini.
4. Kurator membandingkan sumber dan cakupan kelas. Tidak ada aturan “LMS selalu menang” atau “pesan terbaru selalu menang”.
5. Kurator menerima perubahan atau menolak usulan dengan alasan. Penyelesaian yang masih tidak pasti dapat ditunda tanpa menebak tanggal.
6. Penerimaan menghasilkan revisi baru. Penolakan dicatat sebagai keputusan dan tidak mengubah isi tugas terbit.

### C. Kembali setelah tidak membuka aplikasi
1. Mahasiswa membuka **This week** dan **Changes to review**.
2. Kartu perubahan menunjukkan perbedaan terhadap revisi yang terakhir ditinjau, bukan sekadar tanggal terbaru.
3. Mahasiswa memilih **Mark reviewed** untuk revisi itu. Tidak ada pengakuan otomatis bahwa notifikasi telah dibaca atau dipahami.
4. Status pengerjaan pribadi tetap terpisah. Revisi baru tidak otomatis membatalkan status done, tetapi perubahan tetap harus tampak.

### D. Pemakaian ringan oleh PJ
Setelah menerbitkan perubahan, PJ menyalin ringkasan untuk grup WA. Tidak ada integrasi WhatsApp yang wajib agar alur ini bekerja. Ini membantu distribusi, tetapi tidak menjamin semua anggota membaca versi terbaru.

## 7. Scope kompetisi

### Core: harus bekerja sebelum final
| Bagian | Acceptance criterion |
|---|---|
| Akses kelas | Buat/gabung kelas, kurator dan anggota; nonanggota tidak dapat membaca data |
| Capture teks + manual | Teks → draf bersumber → review → terbit; gagal AI tidak menghapus input |
| Usulan dan klarifikasi | Anggota dapat mengusulkan koreksi; hanya kurator dapat memutuskan |
| Riwayat revisi | Perubahan tidak menimpa jejak lama; alasan dan aktor tercatat |
| Timeline dan perubahan | Tenggat lintas kelas, waktu tidak diketahui terlihat, perubahan sejak revisi ditinjau dapat dibaca |
| Status pribadi | Mark reviewed dan done bersifat pribadi; tidak menjadi dashboard pengawasan mahasiswa |
| Ringkasan untuk dibagikan | PJ menyalin ringkasan versi terbit, tanpa sumber privat atau data anggota |
| Demo aman | Akun sintetis untuk kurator, anggota, dan nonanggota; dataset sintetis |

### Setelah core terbukti, pilih berdasarkan pilot
- Ekspor kalender sebagai pelengkap, bukan satu-satunya tempat klarifikasi ditampilkan. Tidak boleh mengekspor tanggal yang masih diperselisihkan seolah-olah pasti; aturan ekspor dan sinkronisasi harus didesain dahulu.
- Pengingat melalui satu kanal yang dipilih pengguna. Tidak menjanjikan pengiriman tepat waktu tanpa pengujian kanal dan penjadwal.
- Capture gambar/PDF jika penelitian menunjukkan teks tidak cukup.
- PWA Share Target hanya setelah diuji pada perangkat sasaran; paste tetap tersedia.

### Di luar komitmen kompetisi saat ini
Sinkron LMS otomatis, bot Telegram/WhatsApp, heatmap berbobot asumsi, AI study coach, OCR massal RPS, mode planner pribadi terpisah, dashboard performa mahasiswa, dan aplikasi native.

Revisi dan klarifikasi adalah inti produk, bukan fitur tambahan. Jangan menunda perbaikan reliability atau fitur inti untuk menghasilkan progres final-day yang terlihat.

## 8. Arsitektur teknis yang direncanakan

| Lapisan | Pilihan awal | Batas tanggung jawab |
|---|---|---|
| UI | Next.js, React, Tailwind, shadcn/ui | Capture, review, timeline, perbandingan revisi |
| Server | Next.js Route Handlers / Server Actions + Zod | Auth, validasi input, ekstraksi, transisi data |
| Data/auth | Supabase PostgreSQL + Auth + RLS | Keanggotaan, usulan, revisi, status pribadi |
| AI | Structured output melalui Vercel AI SDK; kandidat Gemini Flash | Hanya ekstraksi draf; pilihan model setelah evaluasi biaya, privasi, dan kualitas |
| Pembaruan UI | Refetch setelah aksi; Realtime jika bermanfaat | Database tetap sumber state; jangan mengandalkan event realtime untuk riwayat perubahan |
| Deploy | Vercel + Supabase | Pilihan awal; cek kuota dan akses tim |
| Pengujian | Vitest untuk logika, browser untuk alur pengguna | Keamanan akses, ambiguitas, konflik revisi, dan reliability |

Tidak memerlukan cron, penyimpanan dokumen, atau integrasi LMS pada core. Untuk demo offline, sediakan lingkungan lokal yang benar-benar diuji dengan akun demo lokal; Google OAuth dan LLM cloud tidak diasumsikan bekerja tanpa internet. Mode manual harus tetap menyelesaikan alur. Rekaman demo adalah cadangan presentasi, bukan bukti bahwa sistem live bekerja offline.

## 9. Model data konseptual

Ini kontrak desain, bukan skema yang sudah diimplementasikan.

| Entitas | Field / invariants penting |
|---|---|
| `classes` | Identitas matkul, section, term, timezone; token undangan di-hash, kedaluwarsa, dapat dicabut |
| `class_members` | Unik `(class_id, user_id)`, role curator/member; penggantian kurator tidak meninggalkan kelas tanpa pengelola |
| `tasks` | Identitas stabil, `class_id`, `current_revision_id` nullable sebelum terbit |
| `sources` | `class_id`, pengunggah, excerpt yang sudah ditinjau, `message_date` nullable, `captured_at`; tanggal capture tidak sama dengan tanggal pesan |
| `proposals` | `task_id`, pengusul, `base_revision_id`, kandidat field, alasan, `pending/accepted/rejected`, pengambil keputusan dan waktu keputusan |
| `proposal_sources` | Relasi proposal–sumber; semuanya harus berasal dari kelas yang sama |
| `task_revisions` | `task_id`, urutan versi, judul, `due_date` nullable jika belum diketahui, `due_time` nullable dan hanya boleh diisi jika tanggal diketahui, timezone, cara kumpul, penerbit, waktu, alasan; snapshot immutable setelah terbit |
| `revision_sources` | Sumber yang digunakan untuk keputusan versi tersebut; tidak hilang ketika usulan ditutup |
| `clarifications` | Tugas, usulan/sumber terkait, alasan, `open/resolved`, penyelesai dan catatan; pertanyaan dapat diajukan tanpa tanggal alternatif |
| `user_task_state` | Unik `(user_id, task_id)`, state pengerjaan, `reviewed_revision_id`; hanya pemilik dapat membaca/menulis |

Tanggal dan jam disimpan terpisah agar date-only tidak berubah menjadi pukul 23:59. Untuk waktu spesifik, konversi menggunakan zona waktu kelas. Riwayat versi dan pointer versi terbit berubah dalam satu transaksi.

## 10. Aturan kepercayaan dan perilaku sulit

### Ekstraksi
- AI menghasilkan kandidat dan kutipan pendukung, bukan otoritas penentu deadline.
- Input sumber diperlakukan sebagai data, bukan instruksi untuk menjalankan aksi atau membuka URL.
- Jangan menampilkan confidence numerik sebagai probabilitas benar tanpa kalibrasi. Gunakan penjelasan konkret: “message date needed”, “time not stated”, atau “multiple interpretations”.
- Parser deterministik membantu konsistensi untuk pola yang didukung; tidak menyelesaikan ambiguitas bahasa dengan sendirinya.
- Jangan memotong input diam-diam sehingga konteks penting hilang. Minta pengguna memilih excerpt jika melampaui batas.

| Input sintetis | Perilaku yang diharapkan |
|---|---|
| “Dikumpul Jumat” dengan tanggal pesan diketahui | Usulkan tanggal, minta konfirmasi; waktu tidak disebutkan |
| “Jumat depan” | Tanyakan Jumat yang dimaksud; jangan menerbitkan interpretasi tanggal otomatis |
| “Besok jam 12 siang” tanpa tanggal pesan | Minta tanggal pesan, bukan gunakan hari capture |
| “H+7 setelah praktikum” | Minta tanggal praktikum dan konfirmasi cara menghitung |
| “Sebelum kelas minggu depan” | Minta jadwal pertemuan relevan; jangan mengarang jam |
| “10/11 23.59” | Tampilkan interpretasi format dan tahun untuk dikonfirmasi dalam konteks kelas |
| “Untuk kelas B mundur Senin” | Pastikan section dan tugas cocok; tidak mengubah kelas A |
| Tidak ada tenggat | Simpan draf atau tampilkan deadline unknown; jangan menghasilkan deadline fiktif |

### Publikasi dan konflik
- Anggota mengusulkan; kurator menerbitkan. Tidak ada voting tiga orang yang dianggap membuktikan kebenaran.
- Label `Curator-confirmed` menyatakan siapa yang meninjau, bukan jaminan dosen menyetujui.
- Klarifikasi terbuka menjadi overlay pada versi terbit. Menutup satu klarifikasi tidak menutup pertanyaan lain yang masih terbuka.
- Publikasi mengecek `base_revision_id`. Jika dua kurator bekerja bersamaan, keputusan kedua atas versi usang harus ditinjau ulang, bukan menimpa keputusan pertama.
- Pencocokan judul/tanggal hanya saran. Perpanjangan lebih dari tiga hari tetap mungkin merupakan tugas yang sama.
- Source lebih baru tidak otomatis lebih benar: bisa merujuk kelas lain, tugas lain, atau koreksi yang keliru.

### Membaca dan mengakui perubahan
- “Reviewed” mengacu pada revisi tertentu, bukan boolean tugas selamanya.
- Melihat v1 lalu terbit v2 membuat perubahan terlihat lagi. Mengakui v1 setelah v2 terbit tidak mengakui v2.
- Jika pengguna melewatkan beberapa versi, tampilkan perbedaan dari revisi yang mereka tinjau dan sediakan riwayat lengkap.
- Klarifikasi terbuka selalu terlihat, meskipun revisi terakhir sudah ditandai reviewed.
- Tidak ada receipt publik, ranking kepatuhan, atau klaim bahwa membuka halaman berarti memahami perubahan.

## 11. Privasi dan keamanan

- Tidak mengambil seluruh chat, daftar anggota WA, atau data LMS secara diam-diam.
- Sebelum panggilan AI, pengguna memilih excerpt dan meninjau redaksi. Deteksi nomor/email membantu, tetapi tidak menjamin nama atau data sensitif lain hilang.
- Jelaskan penyedia AI dan penggunaan data; sediakan input manual tanpa pengiriman ke AI.
- Anggota hanya melihat data kelasnya. Draf belum diajukan hanya terlihat pengusul; setelah diajukan, bukti relevan dapat ditinjau kelas sesuai kebijakan yang dijelaskan kepada pengusul.
- Enforce otorisasi pada server/database, bukan sekadar menyembunyikan tombol. Pengguna tidak boleh mempromosikan role sendiri atau memasukkan sumber dari kelas lain.
- Status done/reviewed dan catatan pribadi tidak dapat dilihat kurator.
- Hindari excerpt sensitif pada log, analytics, dan ringkasan WA. Kunci server tidak masuk browser/repo.
- Rencanakan penghapusan data dan masa retensi. Riwayat bisnis immutable tidak berarti data pribadi harus disimpan selamanya; penghapusan sumber perlu meninggalkan penanda evidence unavailable tanpa menyalin kembali isinya.
- Semua data demo dan screenshot presentasi sintetis. Penelitian nyata membutuhkan izin, minimisasi data, dan pelaporan agregat; anonymization bukan izin otomatis untuk publikasi chat.

## 12. Risiko produk dan keputusan go/no-go

| Risiko | Cara memeriksa | Respons bila terbukti |
|---|---|---|
| Kurator mendapat pekerjaan tambahan | Ukur seluruh waktu capture, koreksi, publikasi, dan menjawab pertanyaan | Sederhanakan atau hentikan jika beban naik tanpa manfaat pembaca |
| Masalah utama sebenarnya tidak mengerjakan tugas | Wawancara insiden terakhir, pisahkan empat penyebab di §1 | Jangan mengklaim Tenggat cocok; pertimbangkan masalah lain |
| Shared calendar sudah cukup | Benchmark melawan kalender bersama yang dikelola PJ | Jangan menambahkan AI hanya untuk berbeda |
| Revisi/konflik jarang terjadi | Audit pengumuman dengan izin dan periode yang dinyatakan | Fokus pada koordinasi dasar hanya jika bermanfaat; jangan memaksakan narasi konflik |
| PJ tidak tersedia | Cari kurator cadangan dan uji alur handover | Nyatakan dependency; personal mode bukan bukti masalah adopsi selesai |
| Mahasiswa tidak kembali ke aplikasi | Amati penggunaan, bukan jawaban “tertarik” | Uji ringkasan di kanal yang sudah dipakai sebelum menambah integrasi |
| AI menghemat input tetapi menambah koreksi | Bandingkan waktu total dengan form manual | Gunakan manual jika lebih cepat/andal |
| Informasi salah menyebar ke sekelas | Bukti, review kurator, klarifikasi dan riwayat | Hentikan klaim kepastian; sumber resmi tetap dapat diperiksa langsung |

## 13. Rencana validasi dan metrik

### Sebelum abstrak: insiden dulu, survei kemudian
Target rekrutmen awal: 2 PJ dan 4–6 mahasiswa dari kelas yang dapat diakses tim. Ini target kegiatan, bukan jumlah responden yang sudah ada.

Pertanyaan non-leading:
1. Ceritakan terakhir kali kamu mencari atau memastikan tenggat. Apa yang kamu lakukan?
2. Pernahkah informasi berubah? Tunjukkan contoh yang boleh dibahas, tanpa mengunggah chat pribadi.
3. Ketika tugas terlambat, apakah tidak tahu, tidak yakin, lupa, atau tidak sempat menyelesaikan?
4. Siapa yang memperbarui kalender/catatan kelas sekarang? Berapa usaha yang diperlukan?
5. Bagaimana kelas menentukan pengumuman mana yang berlaku saat dua versi berbeda?
6. Apa yang membuat solusi yang sudah digunakan cukup baik atau tidak cukup baik?

Audit terbatas dengan persetujuan: jumlah pengumuman relevan, revisi, klarifikasi, pertanyaan ulang, dan kanalnya. Nyatakan periode, kelas, cara memilih sampel, dan keterbatasan. Jangan menganggap setiap anggota mengetik tanggal secara terpisah.

Jika melakukan survei 30–50 responden, laporkan sebagai convenience sample. Jangan memakai pertanyaan “seberapa membantu aplikasi kami?” sebagai bukti adopsi atau dampak.

### Uji konsep sebelum membangun penuh
Gunakan kartu layar/prototipe sederhana dengan sumber sintetis. Minta peserta menemukan deadline, menjelaskan asalnya, mengusulkan revisi, dan mengenali informasi belum pasti. Bandingkan dengan workflow existing mereka.

### Uji terukur sebelum semifinal
- Baseline wajib mencakup shared calendar/spreadsheet yang dikelola PJ, bukan hanya chat mentah.
- Gunakan dua set skenario sintetis yang setara; tukar urutan baseline/Tenggat antarpeserta untuk mengurangi learning effect.
- Sertakan tanggal eksplisit, waktu tidak disebutkan, pesan lama dengan “besok”, perubahan tenggat, dan pengumuman kelas lain.
- Laporkan waktu total sekaligus jawaban benar; hasil cepat tetapi salah bukan keberhasilan.
- Nilai waktu PJ untuk membuat/memperbarui catatan secara terpisah dari waktu pembaca.
- Penilaian AI memakai contoh yang tidak dipakai menyetel prompt. Laporkan hasil ekstraksi sebelum koreksi manusia dan hasil akhir setelah koreksi secara terpisah.
- Ukur juga safe abstention: berapa contoh ambigu ditandai dengan benar, berapa dipaksa menjadi tanggal salah, dan berapa contoh jelas tidak berhasil diekstrak.

| Metrik | Definisi |
|---|---|
| Ketepatan informasi terkini | Proporsi tugas yang dijawab dengan versi benar; kasus belum pasti harus dikenali sebagai belum pasti |
| Waktu menemukan informasi | Median waktu per skenario dengan hasil benar, disertai jumlah error |
| Beban kurator | Total menit capture, review, perubahan, dan klarifikasi selama periode pengamatan |
| Kesalahan versi lama | Jumlah peserta menggunakan deadline superseded setelah revisi tersedia |
| Beban pertanyaan ulang | Pertanyaan soal deadline per pengumuman selama periode pilot; catat perubahan volume tugas |
| Cakupan dan kebaruan feed | Pengumuman relevan yang masuk dan jeda publikasi; feed kosong tidak dianggap sukses karena sedikit pertanyaan |
| Pemakaian nyata | PJ memperbarui dan mahasiswa kembali tanpa terus diingatkan tim peneliti |

Pilot sasaran: 1–2 kelas selama sekitar dua minggu jika memperoleh izin. Tetapkan target keberhasilan sebelum pengukuran; contoh target perencanaan adalah waktu pencarian turun 30% tanpa peningkatan error dan tanpa kenaikan beban total PJ. Angka ini bukan hasil atau prediksi. Klaim tugas terlambat berkurang memerlukan pengamatan lebih panjang dan kontrol terhadap faktor lain.

## 14. Timeline kompetisi

| Tanggal | Fokus dan output |
|---|---|
| 5 Nov | Pendaftaran tim 3–4 orang dan kewajiban promosi sesuai handbook |
| 5–8 Nov | Wawancara insiden, audit terbatas, pilih masalah berdasarkan bukti |
| 8–9 Nov | Abstrak English 300–500 kata; identitas, kasus, bukti, flow, teknologi, rencana dampak |
| 10 Nov, 23:59 WIB | Abstrak PDF tanpa cover terpisah + PDF bukti twibbon |
| 10–18 Nov | Prototipe capture/review/publish dan perbandingan perubahan |
| 18 Nov | Pengumuman semifinal |
| 18–28 Nov | Uji baseline, izin pilot, perbaiki scope dan reliability |
| 26–29 Nov | Proposal maksimal 10 halaman utama dan video maksimal 2 menit |
| 30 Nov, 23:59 WIB | Submit semifinal; cantumkan status aktual dan AI disclosure |
| 7 Des | Pengumuman top 10 |
| 7–15 Des | Stabilkan core; pilih tambahan hanya dari bukti pilot dan ketentuan resmi |
| 16 Des | Final Bandung: build session, README, deck maksimal 15 slide, pitch/demo 10 menit + Q&A 10 menit |

Tanggal mengikuti dokumen konteks yang diberikan, bukan pengecekan ulang ke penyelenggara. Durasi build session dan batas implementasi sebelum final perlu dikonfirmasi; jangan menganggap contoh prompt “3 jam” sebagai ketentuan resmi yang sudah diverifikasi.

## 15. Pembagian peran

| Peran | Tanggung jawab |
|---|---|
| Product/research | Rekrutmen, izin, baseline, metrik, abstrak/proposal, narasi |
| Frontend/UX | Capture review, timeline, perubahan, aksesibilitas keyboard/mobile |
| Backend/data | Auth, RLS, transaksi publikasi, revisi dan klarifikasi |
| AI/reliability | Evaluasi ekstraksi, tanggal ambigu, fallback manual, skenario keamanan dan konflik |

Untuk tiga orang, gabungkan AI/reliability dengan backend; pembagian tidak menghilangkan kewajiban review bersama.

## 16. Rencana final day dan acceptance scenarios

Sebelum final: core sudah stabil, akun dan dataset sintetis tersedia, setup lokal diuji, README mendokumentasikan instalasi, kredensial demo, keterbatasan, dan kontribusi AI.

Pilih peningkatan substantif sesuai aturan dan hasil pilot, misalnya filter perubahan lintas kelas atau ekspor kalender dengan aturan ketidakpastian yang jelas. Jangan sengaja menyisakan fitur inti atau bug keamanan untuk dikerjakan di panggung. Rekam commit check-in/akhir dan jelaskan perubahan yang benar-benar dikerjakan.

Skenario yang harus dijalankan pada aplikasi ketika implementasi tersedia:
1. PJ terbitkan tugas; anggota melihat sumber yang sama; nonanggota ditolak.
2. Anggota usulkan perpanjangan; tanggal lama tetap dapat dilacak dan ditandai perlu klarifikasi.
3. Kurator terima usulan; v2 terbit, perubahan terlihat untuk pembaca v1.
4. Dua kurator mencoba menerbitkan dari v1; keputusan kedua tidak menimpa v2 diam-diam.
5. Pengguna meninjau v1 setelah v2 tersedia; v2 tetap belum ditinjau.
6. Dua klarifikasi terbuka; menyelesaikan satu tidak menyembunyikan yang lain.
7. “Besok” tanpa tanggal pesan tidak menghasilkan tanggal otomatis; date-only tidak menjadi 23:59.
8. AI tidak tersedia; input manual tetap dapat diterbitkan tanpa kehilangan teks.
9. Status done/reviewed pengguna tidak terbaca oleh anggota lain atau kurator.

Ini daftar acceptance untuk implementasi mendatang, bukan klaim pengujian telah lulus.

## 17. Demo dan narasi pitch

Hook: **“The deadline changed. Your screenshot did not.”** Semua pesan, nama, dan screenshot demonstrasi dibuat sintetis.

Demo pendek:
- Terbitkan tugas Jumat dari pengumuman pertama.
- Buka sebagai mahasiswa dan tinjau versi pertama.
- Masukkan pengumuman perpanjangan khusus kelas B; tampilkan klarifikasi, bukan overwrite.
- Kurator bandingkan sumber lalu terbitkan Senin dengan alasan.
- Kembali sebagai mahasiswa: perbedaan Jumat → Senin terlihat, sumber dapat dibuka, revisi baru belum ditinjau.
- Jika ditanya reliability, tunjukkan contoh ambigu yang meminta klarifikasi dan jalur input manual.

Pitch 10 menit: sekitar 2 menit masalah/bukti, 4 menit demo, 2 menit hasil validasi yang benar-benar ada, 2 menit arsitektur/batasan. Tidak mengklaim notifikasi diterima semua orang atau perubahan benar secara resmi hanya karena kurator menekan tombol.

## 18. Antisipasi pertanyaan juri

| Pertanyaan | Jawaban yang dapat dipertanggungjawabkan |
|---|---|
| Mengapa bukan shared calendar? | Itu baseline kami. Kami menguji apakah sumber, revisi, dan klarifikasi memberi manfaat tambahan; tidak mengklaim kalender tidak bisa dipakai bersama. |
| Mengapa AI? | Untuk mengurangi re-entry. Jika waktu review lebih besar daripada form manual, AI tidak wajib dipakai. |
| Siapa menentukan yang benar? | Kurator meninjau sumber dan dapat bertanya kepada dosen. Produk menampilkan status keputusan, bukan menerbitkan kebijakan akademik. |
| Jika tidak ada kurator? | Workflow kelas tidak terpelihara; ini risiko yang diuji. Kami tidak menyembunyikannya dengan menjanjikan cold start hilang. |
| Apakah semua tugas pasti tercakup? | Tidak. Sistem hanya mengetahui sumber yang dimasukkan; cakupan dan keterlambatan publikasi diukur. |
| Bagaimana privasi WA? | Tidak membaca grup. Pengguna meninjau excerpt yang dipilih sebelum mengirimnya ke AI/kelas. Redaksi otomatis tidak dijamin sempurna. |
| Keberlanjutan? | Ukur biaya per kelas aktif dan kesediaan pengelola melanjutkan pilot. Pembayaran/lisensi institusi belum tervalidasi. |

## 19. AI disclosure

| Penggunaan | Yang harus diungkapkan |
|---|---|
| Fitur produk | Model/provider aktual, data yang dikirim, ekstraksi draf, human review, dan batasannya |
| Coding assistant | Alat yang dipakai, bagian pekerjaan yang dibantu, review dan pengujian oleh tim |
| Riset/penulisan | Bantuan brainstorming, pencarian sumber, restrukturisasi konsep, dan bahasa; tim memeriksa klaim dan tidak membuat data pengguna fiktif |

Dokumen ini juga dibantu AI. Jangan menyatakan seluruh kode telah direview atau seluruh tes lulus sebelum implementasi dan verifikasi benar-benar dilakukan.

## 20. Sumber dan pekerjaan pembuktian yang tersisa

Sumber web diperiksa pada 4 November 2026. Kemampuan produk berasal dari dokumentasi vendor, bukan pengujian hands-on. Literatur luar Indonesia tidak membuktikan prevalensi atau permintaan di kampus sasaran.

- **[S1] Todoist — AI Tools:** https://www.todoist.com/ai-tools . Capture teks/foto/suara/email sudah dipasarkan; otomatisasi capture bukan pembeda tunggal.
- **[S2] MyStudyLife — FAQ:** https://mystudylife.com/faq/ . Mendokumentasikan Schedule Scan, iCal import, dan Scout AI.
- **[S3] Lopez et al., 2024 — Students bypass the syllabus to utilize alternate LMS locations for assignment deadlines:** https://doi.org/10.1152/advan.00004.2024 . Naskah dibaca di https://digitalcommons.chapman.edu/cgi/viewcontent.cgi?article=1658&context=sees_articles . Survei 324 mahasiswa dan 14 dosen di beberapa institusi AS; mahasiswa menggunakan beberapa lokasi LMS untuk mencari deadline. Penulis membahas risiko informasi tidak konsisten/usang. Bukan studi efektivitas Tenggat dan bukan data WhatsApp Indonesia.

Checklist:
- [ ] Insiden lokal, izin penelitian, dan baseline shared calendar terdokumentasi.
- [ ] Ada PJ yang bersedia menjalankan pilot, bukan hanya mengatakan ide menarik.
- [ ] Kompetitor diuji dengan skenario sama sebelum membuat klaim pembeda.
- [ ] Kemampuan model, kebijakan data, biaya, dan akses deploy diperiksa sebelum dipilih.
- [ ] Aturan pre-build, repo, dan durasi build session dikonfirmasi ke penyelenggara.
- [ ] Nama/domain Tenggat diperiksa sebelum branding final.
- [ ] Hasil penelitian, target, dan asumsi selalu diberi label berbeda.

## 21. Sudut pandang lain: kandidat terpisah, bukan tambahan fitur Tenggat

Semua konsep berikut adalah **hipotesis produk**. Jangan menggabungkannya ke Tenggat. Tim harus memilih satu kasus dan satu masalah utama sebelum submission.

### A. BalikKelas — kembali belajar setelah melewatkan pertemuan

**Case 1. Pergeseran masalah:** bukan “di mana semua catatan?”, tetapi “apa yang berubah dan apa yang harus saya lakukan sebelum kelas berikutnya?”

Pengguna awal: mahasiswa yang melewatkan pertemuan karena sakit, tanggung jawab perawatan keluarga, atau kendala lain. Tidak perlu menyatakan diagnosis/alasan absen. Rekan kelas atau peer mentor adalah pengelola paket pemulihan.

Alur: pilih pertemuan yang terlewat → buka paket singkat yang ditinjau manusia berisi konsep utama, materi wajib, perubahan instruksi, dan tindakan sebelum kelas berikutnya → buka sumber yang relevan → tanyakan satu hal yang belum jelas kepada peer mentor.

Batas scope: satu matkul pilot, tanpa merekam kelas diam-diam, tanpa janji menggantikan dosen, tanpa otomatis menyimpulkan tugas dari materi yang tidak tersedia. AI hanya membantu menyusun materi yang boleh dibagikan; prioritas belajar ditinjau mentor.

Bukti konteks: Trinity College Dublin menyebut bahwa mahasiswa dengan penyakit berkelanjutan dapat melewatkan kuliah dan merekomendasikan materi lebih awal serta prioritas reading list [S4]. Ini mendukung perhatian pada akses, tidak membuktikan kebutuhan aplikasi baru di Indonesia.

Alternatif: teman kelas, catatan LMS, rekaman, dan alat pencatat seperti Glean. Pembeda yang harus dibuktikan adalah rencana re-entry yang dapat ditindaklanjuti, bukan ringkasan AI. Ukur waktu menyusun rencana kembali, tindakan penting yang terlewat, dan beban mentor. Jangan mengklaim peningkatan nilai dari demo singkat.

**Kill criterion:** jika bottleneck sebenarnya materi tidak tersedia atau tidak ada yang mau menyiapkan paket, aplikasi tidak memperbaikinya. Dibutuhkan izin berbagi dan pengelola yang nyata.

### B. SiapUrus — persiapan layanan sebelum mengajukan

**Case 2. Pergeseran masalah:** bukan “bagaimana antre lebih cepat?”, tetapi “bagaimana menghindari pengajuan yang harus diulang karena persiapan belum lengkap?”

Pengguna awal: warga yang dibantu organisasi komunitas untuk satu layanan administrasi, dengan pengelola layanan sebagai mitra pemeriksa persyaratan. Pilih satu prosedur; jangan membuat chatbot semua layanan pemerintah.

Alur: pengelola memasukkan persyaratan dari sumber resmi dan memberi versi/tanggal review → pengguna menjawab beberapa pertanyaan cabang → menerima checklist khusus kasusnya → pertanyaan yang belum jelas diteruskan kepada pengelola → pengguna melanjutkan ke kanal resmi yang sesuai, online atau loket. Statusnya **checklist reviewed**, bukan jaminan permohonan disetujui.

Batas scope: tidak menyimpan NIK, foto KTP, atau dokumen finansial pada prototipe; cukup status kepemilikan dokumen. Tidak mengirim permohonan resmi atau memutuskan kelayakan. Aturan cabang deterministik dan disetujui pengelola, bukan tebakan LLM.

Bukti konteks: artikel resmi Dukcapil 3 September 2026 menjelaskan pengajuan pisah KK melalui IKD, dokumen berbeda sesuai keadaan pemohon, serta pemeriksaan kelengkapan oleh petugas [S5]. Ini menunjukkan workflow persyaratan dan alternatif digital yang sudah ada, bukan bukti bahwa pengguna memerlukan aplikasi tambahan. Jangan mengklaim semua urusan membutuhkan kunjungan. Halaman Ombudsman yang dicoba tidak dapat dibuka; tidak digunakan untuk klaim prevalensi pengajuan ulang.

Alternatif: checklist resmi, informasi petugas, dan portal layanan/IKD yang sudah tersedia. Ukur kesalahan persiapan pada skenario yang disetujui pengelola; pilot selanjutnya mengukur pengajuan/kunjungan ulang akibat kekurangan persyaratan, bukan seluruh penolakan layanan.

**Kill criterion:** jika checklist resmi sudah jelas dan mudah diakses, atau petugas tidak dapat memelihara versi persyaratan, jangan membangun lapisan informasi baru yang cepat usang.

### C. TuntasServis — tindak lanjut perbaikan yang belum selesai

**Case 2. Pergeseran masalah:** bukan “siapa bisa memperbaiki barang?”, tetapi “apa langkah berikutnya setelah barang belum berhasil diperbaiki?”

Pengguna awal: pengelola satu komunitas reparasi berkala. Fokus pada kasus yang menunggu komponen atau informasi pemilik dan bisa diteruskan ke sesi berikutnya.

Alur: relawan mencatat hasil pemeriksaan dan alasan tertunda → menetapkan tindakan berikutnya serta penanggung jawab → pemilik melihat apa yang perlu disediakan/dikonfirmasi → pengelola memeriksa kesiapan sebelum menjadwalkan sesi lanjutan → relawan berikutnya membaca handover → hasil akhir dicatat.

Tidak ada diagnosis AI, pembelian komponen otomatis, marketplace teknisi, atau jaminan keselamatan. Identifikasi komponen dan kelayakan perbaikan tetap keputusan relawan yang kompeten.

Bukti konteks: Repair Café melaporkan lebih dari 37.000 perbaikan dicatat pada 2024, dengan 62% berhasil [S6]. Analisis terpisah atas data 2021 menyebut komponen sebagai alasan pada 40% dari 525 perbaikan gagal yang memiliki catatan penyebab [S7]. Angka tersebut bukan data Indonesia dan tidak menunjukkan bahwa software follow-up akan memperbaiki semua kegagalan.

Alternatif: buku servis, WA, RepairMonitor, dan software tiket seperti RepairDesk. Pembeda potensial: kesinambungan antarsesi dan relawan berganti, bukan ticket tracking secara umum. Ukur kasus tertunda yang memiliki next action jelas, sesi ulang tanpa prasyarat lengkap, dan penyelesaian kasus yang memang layak dilanjutkan.

**Kill criterion:** jika komponen tidak tersedia/terlalu mahal atau produk tidak layak diperbaiki, tracking tidak menghilangkan hambatan tersebut. Cari bukti kasus yang macet karena koordinasi, bukan mengubah masalah pasokan menjadi masalah notifikasi.

### Sumber tambahan dan batas riset

- **[S4] Trinity College Dublin, Significant Ongoing Illness:** https://www.tcd.ie/disability/information-for-teaching-and-professional-staff/disability-awareness-information/significant-ongoing-illness/ . Panduan dukungan mahasiswa, bukan evaluasi BalikKelas.
- **[S5] Ditjen Dukcapil, Pisah Kartu Keluarga Kini Cukup dari Ponsel:** https://dukcapil.kemendagri.go.id/blog/read/pisah-kartu-keluarga-kini-cukup-dari-ponsel-ajukan-lewat-aplikasi-ikd . Artikel 3 September 2026 dibaca penuh; menjelaskan persyaratan, pengajuan melalui IKD, dan verifikasi petugas. Konfirmasi prosedur lokal sebelum merancang pilot.
- **[S6] Repair Café, RepairMonitor 2024:** https://www.repaircafe.org/en/category/repairmonitor-en/ . Teks laporan 13 Mei 2025 dibaca pada halaman kategori; unduhan PDF 2024 gagal, sehingga detail PDF tidak digunakan.
- **[S7] Repair Café, Spare parts crucial for better repair:** https://www.repaircafe.org/en/repairmonitor-spare-parts-crucial-for-better-repair/ . Artikel 7 April 2022 membahas data 2021; tahun dan denominator tidak boleh dihilangkan ketika mengutip.
- **[S8] Glean, pengantar alat pencatat:** https://www.glean.co/hubfs/How%20to%20talk%20about%20Glean_.pdf . Hasil pencarian menunjukkan alat capture catatan kelas; fetch dokumen gagal dan produk belum diuji hands-on.
- **[S9] RepairDesk, Ticket Management:** https://help.repairdesk.co/portal/en/kb/articles/ticket-management . Halaman dibaca penuh: workflow, status history, catatan internal, parts, serta follow-up email/SMS sudah tersedia. TuntasServis tidak boleh mengklaim fitur tersebut baru; produk belum diuji hands-on.

**[INFERENCE] Prioritas saat ini:** validasi Tenggat lebih dahulu karena akses mahasiswa/PJ sudah disebut dalam konteks tim. BalikKelas menarik jika ada peer mentor dan pengguna yang bersedia co-design. SiapUrus atau TuntasServis hanya layak diprioritaskan jika tim memiliki mitra layanan nyata. Tidak ada skor peluang menang sebelum bukti pengguna tersedia.

## 22. Catatan revisi konsep

Revisi 4 November 2026:
- Mengganti posisi “capture tanpa mengetik” menjadi koordinasi informasi kelas dengan sumber dan revisi.
- Menetapkan PJ sebagai pengguna awal; mengakui dependency kurator dan risiko adopsi.
- Menghapus voting sebagai bukti kebenaran, prioritas mutlak LMS, dan jam default yang tidak bersumber.
- Memindahkan revisi/klarifikasi ke core; memperkecil komitmen integrasi dan fitur tambahan.
- Menyelaraskan model data, acceptance scenarios, demo, privasi, timeline, dan jawaban juri dengan posisi baru.
- Mengganti klaim kompetitor manual-only dengan kemampuan terdokumentasi dan rencana benchmark yang adil.
- Menambahkan riset bersumber dan tiga kandidat masalah terpisah, dengan batas bukti dan kill criteria.
