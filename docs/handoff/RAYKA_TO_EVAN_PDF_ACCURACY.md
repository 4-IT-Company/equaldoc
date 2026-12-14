# Handover: worker PDF accuracy, Vision, dan chart → tabel

> **Dari:** Rayka (backend/AI, `apps/worker`)
> **Untuk:** Evan (web, `apps/web`)
> **Tanggal:** 14 Desember 2026
> **Branch:** `feat/pdf-accuracy`

## 1. Ringkasnya

Worker sekarang jauh lebih akurat untuk PDF dan punya beberapa fitur AI baru. **Semua perubahan kontrak bersifat tambahan (opsional).** Web yang sekarang tetap jalan tanpa diubah: tidak ada `IssueType` baru, tidak ada field yang dihapus, dan tidak ada perubahan DB.

Hasil di deck PDF nyata (33 slide hasil export gambar + OCR):

| | Sebelum | Sesudah |
|---|---|---|
| Issue di review queue | 63 | 16 |
| Rumus palsu (`formula_bitmap`) | 30 | 0 |
| Tabel terbaca sebagai tabel | 0 | 12 |
| Readiness awal | 34,4 | 95,9 |

Detail dan benchmark lengkap: [`evidence/pilot-pdf-accuracy/RESULTS.md`](../../evidence/pilot-pdf-accuracy/RESULTS.md).

Efek yang langsung terasa di UI tanpa perubahan kode web:
- Prosa yang mengandung `≤`, `±`, `×` tidak lagi masuk antrean sebagai rumus. Antrean review jadi jauh lebih pendek.
- Tabel muncul sebagai block `table` (`headers` + `rows`) di `slides[].blocks`, tidak lagi sebagai pecahan rumus.
- Background satu halaman penuh tidak lagi jadi issue `missing_alt`. Sekarang jadi block `image` dengan `is_decorative: true`.
- Pecahan dan integral yang tadinya terpecah jadi beberapa crop sekarang satu crop saja.
- Diagram/chart di dalam slide yang berupa gambar sekarang terdeteksi per area, tidak lagi satu gambar per halaman penuh.
- Halaman scan (`image_only_slide`) sekarang punya `draft_alt_text` dari OCR Gemini.

## 2. Yang perlu kamu cek atau ubah (urut prioritas)

### 2.1 Nama env URL worker tidak cocok (bug, perlu sebelum deploy)
- `apps/web/.env` dan `.env.example` memakai `WORKER_URL`.
- `apps/web/src/lib/worker-client.ts` hanya membaca `FASTAPI_WORKER_URL` atau `NEXT_PUBLIC_FASTAPI_WORKER_URL`, lalu jatuh ke `http://127.0.0.1:8000`.
- Di lokal ini kebetulan tetap jalan karena default-nya sama. Di Vercel, web akan memanggil localhost dan gagal.
- **Saran:** pakai `FASTAPI_WORKER_URL` (server-only, jangan `NEXT_PUBLIC_`) di `.env.example` dan di env Vercel. Atau tambahkan `process.env.WORKER_URL` ke `getWorkerBaseUrl()`.

### 2.2 URL worker publik
Worker akan di-deploy ke Hugging Face Spaces (Docker):

```
FASTAPI_WORKER_URL=<akan aku kirim setelah deploy, bentuknya https://<user>-equadoc-worker.hf.space>
```

- Cek hidup: `GET <url>/health`. Pastikan `vision_provider` bernilai `gemini`.
- Space gratis tidur setelah lama tidak dipakai. Request pertama setelah tidur bisa makan 30–60 detik, jadi buka `/health` dulu sebelum demo.
- Parse PDF 33 halaman bisa makan ~20 detik plus waktu Vision. Pastikan timeout fetch ke `/worker/inspect` dan `maxDuration` route Vercel cukup panjang (≥ 60 detik).
- CORS di worker diisi domain Vercel. Kirim domain final ke aku kalau berubah.

### 2.3 Field baru sudah dikirim worker tapi dibuang web
`mapWorkerIssueToItem` (`apps/web/src/lib/server-db.ts`) dan insert `region_meta` di `apps/web/src/lib/supabase/workspace-repo.ts` (~baris 1036) hanya menyalin key tertentu. Field baru di bawah ini belum tersimpan, jadi belum bisa tampil di Review/Reader. Semua sudah ada tipenya di `apps/web/src/types/worker.ts`.

| Field worker | Isi | Saran tampilan |
|---|---|---|
| `issue.region_meta.chart_table` | `{caption, headers, rows, chart_type, confidence, status, note}` untuk issue `chart_image` | Prefill editor fix `semantic_table_html` (Review "Data Chart"). Render jadi `<table>` + `<caption>` di Reader. |
| `issue.region_meta.long_description` | `string[]`, penjelasan diagram per kalimat | Panel "deskripsi panjang" di Review; `<details>` atau `aria-describedby` di Reader. |
| `issue.region_meta.figure_kind` | `diagram` / `chart` / `photo` / `qr_code` / `formula` / `table` / `decorative` / `other` | Badge kecil di kartu issue (opsional). Kalau `decorative`, issue juga datang dengan `suggested_decorative: true` dan `draft_alt_text: null`, jadi tombol "Tandai dekoratif" yang jadi aksi utama. |
| `issue.region_meta.occurrences`, `other_slides` | PPTX: gambar dekoratif yang berulang di banyak slide (logo template, stiker) dilaporkan **sekali** di slide pertamanya. `occurrences` = jumlah kemunculan, `other_slides` = nomor slide lain. | Teks kecil "juga di slide 2, 3, 4". Saat TA menandai dekoratif, terapkan ke semua kemunculan (hash gambar sama, `image_sha256`). |
| `issue.region_meta.ocr_text`, `ocr_text_blocks` | Teks hasil OCR untuk `image_only_slide` | Prefill teks slide hasil OCR untuk dicek TA. |
| `issue.diagnostic_status` | `corrupted` / `needs_fix` / `clean` | Label "Rusak" vs "Perlu perbaikan" di daftar issue. |
| `stats.diagnostics` | `{corrupted, needs_fix, clean}` | Ringkasan di Overview dokumen (opsional). |
| `issue.region_meta.merged_blocks` | Jumlah potongan yang digabung jadi satu crop rumus | Tidak perlu ditampilkan. |

Semua key di atas sekarang punya tipe eksplisit di `region_meta` (`apps/web/src/types/worker.ts`), `npx tsc --noEmit` lolos.

Paling cepat: tambahkan key-key di atas ke objek `region_meta` saat insert issue. Kolomnya JSONB, jadi tidak perlu migrasi DB.

Untuk issue `chart_image`, `latexOrText` sekarang diisi dari `draft_alt_text`, yang berisi alt singkat chart. Isi tabelnya ada di `region_meta.chart_table`.

### 2.3b Perubahan jumlah issue (bukan perubahan kontrak)
Hasil uji di 48 file materi kuliah nyata:
- Halaman PDF yang isinya satu gambar penuh (slide hasil print browser) sekarang menghasilkan **satu** issue `image_only_slide`, bukan tiga (`image_only_slide` + `missing_alt` + `missing_title`). Gambar halaman tetap ada di `slides[].blocks` sebagai blok `image`.
- PDF ekspor PowerPoint yang judulnya jelas (blok teratas ≥ 1,25× ukuran body) tidak lagi dapat `missing_title`.
- Rumus di modul Word (Cambria Math) terdeteksi 32/32. Baris tabel, sel tabel, dan potongan kode tidak lagi dianggap rumus.
- Gambar dekoratif yang berulang di PPTX dilaporkan sekali (lihat `occurrences`).

### 2.4 Endpoint baru: `POST /worker/extract-chart` (P1-01)
Endpoint ini dipakai kalau TA mau mengekstrak ulang tabel dari crop chart, misalnya tombol "Buat tabel dari chart".

Request `multipart/form-data`:
- `document_id` (string)
- `slide_index` (int)
- `chart_image` (PNG/JPEG/WebP, maks `MAX_UPLOAD_MB`)
- `context_text` (opsional)

Response:
```json
{
  "document_id": "doc-1", "slide_index": 17,
  "caption": "Proyeksi CAPEX per tahun (Rp triliun)",
  "headers": ["Tahun", "Total"],
  "rows": [["2027", "24"], ["2028", "44"]],
  "status": "ok",
  "chart_type": "bar",
  "confidence": 0.86,
  "provider": "gemini",
  "note": null,
  "image_sha256": "…",
  "cache_hit": false
}
```

- `status: "needs_manual_edit"` muncul kalau nilainya perkiraan (`~`), ada sel kosong, nilainya bukan angka, atau confidence < 0.5. `note` berisi alasannya, misalnya `estimated_values,empty_cells`. Tampilkan sebagai peringatan "cek angka sebelum publish".
- Error: `400` kalau file bukan gambar atau kosong, `413` kalau terlalu besar, `502` kalau Vision gagal.
- Tipe TS: `ExtractChartResponse` dan `ChartTableDraft` di `apps/web/src/types/worker.ts`.
- `worker-client.ts` belum punya fungsinya. Polanya sama dengan `retryFormulaWithWorker`, tapi pakai `FormData`.

### 2.5 Readiness
- Worker sekarang menghitung `readiness_score_initial = clean / (clean + needs_fix + corrupted)`.
- Web menghitung readiness sendiri di `buildDocumentFromWorkerInspection` dari jumlah item. Angka web tetap konsisten, jadi tidak wajib diubah.
- Kalau mau angka worker yang dipakai, cukup ambil `inspection.readiness_score_initial`.

## 3. Menjalankan worker di lokal

```powershell
cd apps/worker
python -m venv .venv; .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt      # ada dependency baru: pymupdf-layout, numpy
uvicorn main:app --reload --port 8000
```

- Tanpa `.env` atau tanpa `GEMINI_API_KEY`, worker otomatis jalan di mode `mock` (gratis, deterministik).
- Atau pakai Docker: `docker build -t equadoc-worker apps/worker` lalu `docker run --rm -p 8000:7860 equadoc-worker`.
- Swagger: `http://localhost:8000/docs`.

## 4. File yang berubah dan relevan buat kamu

- `apps/web/src/types/worker.ts`: satu-satunya file web yang aku ubah, isinya hanya tipe opsional.
- `apps/worker/README.md`: kontrak endpoint lengkap, termasuk bagian "Optional fields added for PDF accuracy".
- `apps/worker/schemas.py`: sumber kebenaran schema response worker.
- `evidence/pilot-pdf-accuracy/RESULTS.md`: angka Before vs After untuk slide.
- `evidence/pilot-pdf-accuracy/REAL_CORPUS.md`: uji di 48 file materi kuliah nyata (agregat saja, tanpa nama file).

Pertanyaan soal kontrak atau output worker langsung ke aku saja.
