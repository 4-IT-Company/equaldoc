# Handoff Documentation: Dev B (Worker) → Dev A (Frontend & Temml)

> **Dari:** Rayka Dharma Pranandita (Role 4 — MVP Dev B: Document Parser & Vision Pipeline)  
> **Untuk:** Rayhan Agnan Kusuma (Role 3 — MVP Dev A: Next.js Frontend, Supabase Auth/DB, & Node.js Temml Validator)  
> **Tanggal:** 21 November 2026 *(Siap integrasi menuju MVP Freeze 23 Nov 2026)*  
> **Acuan:** [Equadoc.md](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/docs/ssot/Equadoc.md) | [FLOW.md](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/docs/ssot/FLOW.md) | [JOBDESK.md](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/docs/ssot/JOBDESK.md)

---

## 1. Ringkasan Status Dev B (`P0-01` & `P0-02` Ready for Integration)

Seluruh layanan backend Python FastAPI di `apps/worker/` beserta korpus uji sintetis bebas hak cipta sudah selesai dibangun dan diverifikasi:

- **Parser `.pptx` Deterministik (`P0-01` & `P0-02`):** Ekstraksi urutan slide kanonis (`presentation.xml`), traversal rekursif `<p:grpSp>`, eksklusi ketat `<mc:Fallback>`, deteksi `missing_title` + kandidat `<h2>`, deteksi `missing_alt` + `quality_note` (filename/URL mentah), deduplikasi gambar `SHA-256` + heuristik `suggested_decorative`, ekstraksi tabel native `<a:tbl>`, flagging `<c:chart>`, serta konversi deterministik `<m:oMath>` / `<m:oMathPara>` → LaTeX kompatibel **Temml**.
- **Parser `.pdf` (`PyMuPDF`):** Deteksi substitusi glyph korupsi (`U+0DB1` `න` Sinhala, PUA, `U+FFFD`) & blok font matematika dengan crop PNG 216 DPI (`crop_image_base64`), ekstraksi gambar tertanam dengan SHA-256 deduplikasi, serta deteksi halaman scan (`image_only_slide`).
- **Vision LLM Selektif (`gemini-2.5-flash` + Cache `SHA-256`):** Prinsip *Pay-Only-for-Gaps* (hanya dipanggil untuk `missing_alt` non-dekoratif dan `formula_bitmap`), dilengkapi **persistent disk cache** (`apps/worker/.cache/vision_cache.json`) serta mode **`mock`** otomatis jika `GEMINI_API_KEY` kosong agar UI dapat dibangun gratis dan deterministik.
- **Hasil Pengujian Terverifikasi:**
  - `17 / 17` unit & API integration tests lulus (`pytest apps/worker/tests -v`).
  - `55 / 55 (100%)` persamaan uji sintetis (`N >= 50` untuk `F-18`) lolos kompilasi `temml@^0.11.0` di Node.js ([benchmark_results.json](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/evidence/pilot-formula/benchmark_results.json)).
  - `20` deck kuliah nyata (`772` slide, `243` rumus `<m:oMath>`) ter-parse dengan **0 crash** dan **243 / 243 (100%)** lolos kompilasi Temml.

Referensi detail worker: [apps/worker/README.md](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/apps/worker/README.md) & [apps/worker/schemas.py](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/apps/worker/schemas.py).

---

## 2. Cara Menjalankan Worker Secara Lokal

### A. Mode `mock` (Rekomendasi untuk Dev UI `/review` & `/read` — Rp 0)
Jika file `.env` belum dibuat atau `GEMINI_API_KEY` kosong, worker otomatis berjalan di mode `mock` (tidak memanggil API eksternal, tetapi seluruh response, crop base64, draft LaTeX, dan cache SHA-256 tetap bekerja utuh):

```powershell
# Dari root repositori
cd apps/worker

# Buat & aktifkan venv (jika belum)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Jalankan server FastAPI di port 8000
uvicorn main:app --reload --port 8000
```

### B. Mode `gemini` (`gemini-2.5-flash` — Untuk Uji Nyata / Video / Demo)
```powershell
Copy-Item apps/worker/.env.example apps/worker/.env
# Edit apps/worker/.env:
#   VISION_PROVIDER=gemini
#   GEMINI_API_KEY=<isi-api-key-google-ai-studio>
apps/worker/.venv/Scripts/uvicorn.exe main:app --app-dir apps/worker --reload --port 8000
```

- **Swagger / OpenAPI UI:** `http://localhost:8000/docs`
- **Cache Offline Fallback:** Semua respons Vision API otomatis tersimpan di `apps/worker/.cache/vision_cache.json` berdasarkan `SHA-256` gambar.

---

## 3. Kontrak 4 Endpoint FastAPI (`http://localhost:8000`)

### 1) `GET /health`
Cek kesiapan service dan provider Vision yang aktif (`"mock"` atau `"gemini"`):
```json
{
  "status": "healthy",
  "service": "equadoc-worker",
  "version": "1.0.0",
  "vision_provider": "mock",
  "vision_model": "gemini-2.5-flash"
}
```

### 2) `POST /worker/inspect` (`multipart/form-data`)
- **Form Fields:**
  - `document_id`: `string` (UUID record `documents` di Supabase)
  - `file_type`: `"pptx"` | `"pdf"` (harus cocok dengan ekstensi `file`; selain ini mengembalikan HTTP `400`)
  - `file`: binary file (maks. `50 MB`; melebihi batas mengembalikan HTTP `413`)
- **Contoh Ringkas Response (`200 OK`):**
```json
{
  "document_id": "doc-uuid-123",
  "file_type": "pptx",
  "total_slides": 10,
  "readiness_score_initial": 26.5,
  "issues_detected": 26,
  "stats": {
    "total_slides": 10,
    "slides_with_issues": 10,
    "missing_titles": 1,
    "total_images": 13,
    "missing_alt": 13,
    "decorative_images": 0,
    "suggested_decorative_images": 10,
    "unique_image_hashes": 4,
    "omml_formulas": 11,
    "bitmap_formulas": 0,
    "image_only_slides": 1,
    "charts_detected": 0,
    "vision_api_calls": 3,
    "vision_cache_hits": 0
  },
  "slides": [
    {
      "slide_index": 2,
      "has_semantic_title": true,
      "title_text": "Calculus: Definite Integral Area",
      "title_candidate": null,
      "blocks": [
        {
          "element_id": "s2-title",
          "block_type": "heading",
          "text": "Calculus: Definite Integral Area",
          "items": null,
          "headers": null,
          "rows": null,
          "alt_text": null,
          "latex": null,
          "inline_math_ids": [],
          "is_decorative": false,
          "image_sha256": null
        },
        {
          "element_id": "s2-math-1",
          "block_type": "math_block",
          "text": null,
          "latex": "\\int_{0}^{1} 3x dx=\\frac{3}{2}",
          "inline_math_ids": [],
          "is_decorative": false,
          "image_sha256": null
        }
      ],
      "speaker_notes": null,
      "has_issues": true
    }
  ],
  "issues": [
    {
      "element_id": "s2-math-1",
      "page_number": 2,
      "issue_type": "formula_omml",
      "wcag_ref": "1.3.1",
      "extraction_origin": "deterministic_omml",
      "region_meta": {
        "shape_id": "3",
        "paragraph_id": "s2-sp3-p2",
        "is_inline": false,
        "display_mode": "block",
        "complexity": "expression",
        "bbox_emu": [457200, 1463040, 8229600, 4800600]
      },
      "image_sha256": null,
      "suggested_decorative": false,
      "quality_note": null,
      "context_text": "Calculus: Definite Integral Area",
      "crop_image_base64": null,
      "draft_latex": "\\int_{0}^{1} 3x dx=\\frac{3}{2}",
      "draft_alt_text": null,
      "draft_heading": null,
      "confidence_score": 1.0,
      "needs_manual_edit": false
    }
  ]
}
```

### 3) `POST /worker/retry-formula` (`application/json`)
Dipanggil oleh Next.js (`POST /api/math/validate`) ketika `Temml.renderToString()` gagal pada percobaan pertama (**maks. 1× retry** sesuai `Equadoc.md` §11.2):
- **Request:**
```json
{
  "issue_id": "issue-uuid-atau-element-id",
  "crop_image_base64": "data:image/png;base64,...",
  "failed_latex": "\\frac{1}{2",
  "temml_error": "Expected '}', got 'EOF'",
  "context_text": "Slide 2: Definite Integral"
}
```
- **Response (`200 OK`):**
```json
{
  "issue_id": "issue-uuid-atau-element-id",
  "corrected_latex": "\\frac{1}{2}",
  "provider": "mock",
  "needs_manual_edit": false,
  "note": "mock_retry_applied_for: Expected '}', got 'EOF'"
}
```

### 4) `POST /worker/extract-chart` (`multipart/form-data`) — *Final Day Stub (`P1-01`)*
- Form fields: `document_id`, `slide_index`, `chart_image`.
- Saat ini mengembalikan stub `{"document_id", "slide_index", "caption", "headers", "rows", "status": "stub_p1_01"}` untuk diimplementasikan saat **Final Day Build Session (16 Des 2026)**.

---

## 4. TypeScript Interfaces Siap Pakai (`apps/web/types/worker.ts`)

Salin kontrak berikut langsung ke project Next.js agar tipe client/server sinkron 100% dengan `apps/worker/schemas.py`:

```typescript
export type IssueType =
  | "missing_alt"
  | "formula_omml"
  | "formula_bitmap"
  | "missing_title"
  | "image_only_slide"
  | "chart_image";

export type ExtractionOrigin =
  | "deterministic_omml"
  | "vision_llm_draft"
  | "heuristic_candidate";

export type WcagRef = "1.1.1" | "1.3.1" | "2.4.2" | "2.4.6";

export type BlockType =
  | "heading"
  | "paragraph"
  | "list"
  | "math_block"
  | "image"
  | "table"
  | "chart";

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  vision_provider: string;
  vision_model: string;
}

export interface SlideBlock {
  element_id: string;
  block_type: BlockType;
  text: string | null;
  items: string[] | null;
  headers: string[] | null;
  rows: string[][] | null;
  alt_text: string | null;
  latex: string | null;
  inline_math_ids: string[];
  is_decorative: boolean;
  image_sha256: string | null;
}

export interface SlideDocument {
  slide_index: number;
  has_semantic_title: boolean;
  title_text: string | null;
  title_candidate: string | null;
  blocks: SlideBlock[];
  speaker_notes: string | null;
  has_issues: boolean;
}

export interface IssueDraft {
  element_id: string;
  page_number: number;
  issue_type: IssueType;
  wcag_ref: WcagRef;
  extraction_origin: ExtractionOrigin;
  region_meta: {
    shape_id?: string;
    paragraph_id?: string;
    is_inline?: boolean;
    display_mode?: "inline" | "block";
    complexity?: "simple_inline" | "expression";
    bbox_emu?: [number, number, number, number];
    bbox?: [number, number, number, number];
    px_size?: [number, number];
    original_descr?: string;
    corrupted_glyphs?: string[];
    raw_text_preview?: string;
    [key: string]: unknown;
  };
  image_sha256: string | null;
  suggested_decorative: boolean;
  quality_note: string | null;
  context_text: string | null;
  crop_image_base64: string | null;
  draft_latex: string | null;
  draft_alt_text: string | null;
  draft_heading: string | null;
  confidence_score: number;
  needs_manual_edit: boolean;
}

export interface InspectionStats {
  total_slides: number;
  slides_with_issues: number;
  missing_titles: number;
  total_images: number;
  missing_alt: number;
  decorative_images: number;
  suggested_decorative_images: number;
  unique_image_hashes: number;
  omml_formulas: number;
  bitmap_formulas: number;
  image_only_slides: number;
  charts_detected: number;
  vision_api_calls: number;
  vision_cache_hits: number;
}

export interface InspectionResult {
  document_id: string;
  file_type: "pptx" | "pdf";
  total_slides: number;
  readiness_score_initial: number;
  issues_detected: number;
  stats: InspectionStats;
  slides: SlideDocument[];
  issues: IssueDraft[];
}

export interface RetryFormulaRequest {
  issue_id?: string | null;
  crop_image_base64?: string | null;
  failed_latex: string;
  temml_error: string;
  context_text?: string | null;
}

export interface RetryFormulaResponse {
  issue_id: string | null;
  corrected_latex: string;
  provider: string;
  needs_manual_edit: boolean;
  note: string | null;
}
```

---

## 5. Panduan Integrasi Alur Next.js (`FLOW.md`)

1. **`POST /api/documents/upload`:**
   - Unggah berkas asli ke Supabase Private Storage Bucket dan buat baris `documents` (`status = 'analyzing'`).
   - Kirim `multipart/form-data` ke `POST http://localhost:8000/worker/inspect`.
   - Simpan `slides[]` AST sebagai JSON (di Supabase Storage atau kolom `jsonb` tambahan) — dibutuhkan oleh tahap `publish` agar tidak perlu me-parse ulang file asli.
   - Insert seluruh `issues[]` ke tabel `issues` & draf awal ke tabel `fixes`. (Opsional: upload `crop_image_base64` ke Supabase Storage Private Bucket dan simpan path-nya, atau tampilkan langsung saat MVP).
   - Update `documents.slide_or_page_count = result.total_slides`, `readiness_score = result.readiness_score_initial`, dan `status = 'reviewing'`.
   - Jalankan validasi awal **Temml** untuk setiap item `formula_omml` dan `formula_bitmap`.

2. **`POST /api/math/validate` (Lapisan Node.js Temml — `ADR-002`):**
   - Panggil `temml.renderToString(latex, { displayMode: issue.region_meta.display_mode === "block", throwOnError: true, xml: true, annotate: true })`.
   - Jika error pada percobaan ke-1: panggil `POST http://localhost:8000/worker/retry-formula` (maks. 1×), lalu jalankan `temml.renderToString()` sekali lagi terhadap `corrected_latex`.
   - Simpan hasil `<math>...</math>` (bersama `<annotation encoding="application/x-tex">`) ke `fixes.validated_mathml_or_html` dan set `fixes.temml_compile_passed = true/false` (jika tetap gagal, UI `/review` tampilkan badge merah `Needs Manual Edit`).

3. **Halaman `/review` (Side-by-Side Workspace):**
   - Filter sidebar kiri memakai `slides.filter(s => s.has_issues)` (slide bersih dilewati otomatis sesuai `FLOW.md` §1).
   - **Saran Dekoratif:** Jika `issue.suggested_decorative === true` (misal logo kampus berulang di pojok atau background full-slide), tampilkan chip *"Suggested Decorative"* dan tombol cepat **Mark Decorative** (karena Vision API sengaja melewati gambar ini untuk menghemat kuota).
   - **Pengelompokan Inline Math (`ADR-004`):** Gunakan `region_meta.is_inline`, `region_meta.complexity` (`"simple_inline"` vs `"expression"`), dan `region_meta.paragraph_id` untuk menampilkan variabel inline pendek dalam konteks satu kalimat/kartu agar cepat ditinjau asisten, namun tombol **Approve** tetap harus per item rumus (dilarang *bulk approve* rumus).
   - **Publish Lock:** Kunci tombol `Publish HTML5` hingga **100% item bertipe `formula_omml` & `formula_bitmap`** berstatus `verified`.

4. **`POST /api/documents/[docId]/publish` & Halaman `/read`:**
   - Lakukan *hydration* dari `slides[]` AST + seluruh `fixes` terverifikasi:
     - `block_type === "heading"` → `<h2 id="slide-{slide_index}">` (pakai `draft_heading` terverifikasi jika dulunya `missing_title`).
     - `block_type === "paragraph"` → ganti setiap token `{{math:<element_id>}}` dengan inline `<math>` MathML tervalidasi (atau tombol `Copy LaTeX` bila perlu).
     - `block_type === "math_block"` → bungkus `<figure class="equadoc-math-block">` + `<math display="block">` + tombol aksesibel `Copy LaTeX` (`Equadoc.md` §11.3).
     - `block_type === "image"` → lewati jika `is_decorative === true` (atau ditandai dekoratif saat review); selain itu render `<figure><img src="..." alt="{verified_alt_text}" /></figure>`.
     - `block_type === "table"` → render langsung `<table class="equadoc-data-table"><thead><tr><th scope="col">...` dari `headers` dan `rows`.

---

## 6. File Demo Sintetis Siap Pakai (Aman Hak Cipta)

Gunakan dua file sintetis berikut untuk menguji alur Upload → Review → Read serta rekaman Video Semifinal (jangan gunakan berkas kuliah nyata untuk demo publik):

1. [synthetic_stem_demo.pptx](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/evidence/pilot-formula/artifacts/synthetic_stem_demo.pptx)
   - **10 slide** (Kalkulus Integral, Kriptografi RSA/Diffie-Hellman, Aljabar Linear, Probabilitas, IoT Telemetry, & Tabel Perbandingan).
   - Mencakup **11 persamaan `<m:oMath>` native**, **1 slide tanpa judul semantik** (Slide 6), **3 diagram STEM unik** tanpa alt-text, **10 logo berulang** (otomatis `suggested_decorative: true`), **1 slide gambar tanpa teks isi** (Slide 9), dan **1 tabel native** (Slide 10).
2. [synthetic_stem_demo.pdf](file:///d:/main/Documents/explore/competitions/ongoing/hackathons/stack/evidence/pilot-formula/artifacts/synthetic_stem_demo.pdf)
   - **3 halaman** PDF warisan: Halaman 1 mengandung simulasi korupsi glyph `U+0DB1` (`න`) pada integral tentu, Halaman 2 mengandung rumus modular RSA + diagram, Halaman 3 berupa halaman gambar penuh (`image_only_slide`).

---

## 7. Catatan Edge Case & Batasan MVP

- **`crop_image_base64` bernilai `null` pada `formula_omml`:** Untuk rumus `.pptx` native, tidak ada crop gambar dari PowerPoint; tampilkan `context_text` (kalimat/judul slide) di panel kiri `/review` dan editor LaTeX + live render Temml di panel kanan.
- **Gambar `.wmf` / `.emf` tidak terdekode:** Pada kasus langka gambar vektor lama di `.pptx`, `crop_image_base64` bernilai `null` dengan `needs_manual_edit: true` dan `quality_note: "unsupported_vector_format:.wmf"`. Pastikan komponen `<img>` di `/review` memiliki fallback UI yang rapi saat `crop_image_base64` kosong.
- **Endpoint Chart (`P1-01`):** `/worker/extract-chart` sengaja masih berstatus stub (`stub_p1_01`) dan baru dikerjakan saat **Final Day Build Session (16 Des 2026)**.
- **Perbedaan versi minor `image` di demo vs produksi:** Saat ini `crop_image_base64` dikirim langsung dalam JSON `/worker/inspect` agar worker tetap *stateless*. Jika payload deck sangat besar nanti, upload crop ke Supabase Storage cukup dilakukan sekali oleh API route Next.js sebelum menyimpan row `issues`.
