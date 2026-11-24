# Equadoc Frontend Design System & Landing Page Blueprint (`design.md`)

> **Dokumen Acuan Desain UI/UX Equadoc (STACK 2026)**  
> Mengadopsi **100% tipografi, komposisi spasial, dan tata letak** dari gambar referensi landing page pilihan, yang dipadukan dengan **skema warna identitas Equadoc (Editorial Ocean Teal & Warm Paper)** serta standar aksesibilitas **WCAG 2.2 Level AA**.

---

## 1. Analisis Forensik Referensi & Prinsip Adaptasi

| Aspek Visual | Di Gambar Referensi | Adaptasi di Equadoc (1:1 Layout & Font, Warna Equadoc) |
|---|---|---|
| **Font Utama** | **Plus Jakarta Sans** *(Geometric-Humanist Sans dengan ciri khas huruf `a` dua tingkat dan huruf `g` satu tingkat terbuka, x-height tinggi, tracking rapat)* | **Plus Jakarta Sans** (`700 Bold` untuk Headline, `600 SemiBold` untuk Tombol/Label, `500 Medium` untuk Subheadline). Ditambah **IBM Plex Mono** khusus untuk blok sintaks LaTeX di dalam aplikasi. |
| **Tata Letak Hero** | **3-Zone Symmetrical Framing:** Kolom tengah terpusat (Logo bulat melayang → Headline 2 baris → Subheadline 1 baris → 2 Tombol CTA) diapit oleh **3 kartu melayang miring di kiri** dan **3 kartu melayang miring di kanan**. | **100% Identik.** Posisi koordinat, kemiringan derajat rotasi (`rotate`), ukuran kartu, bayangan (*elevation shadow*), pola *halftone dots* kiri bawah, dan garis grid latar belakang dipertahankan persis sama. |
| **Warna Aksen Utama** | Ungu elektrik (`#6E3FF3`) | **Deep Ocean Teal (`#0B5D6B`)** untuk tombol utama, kata kunci headline kedua, kartu kiri-bawah, pola *halftone dots*, dan aksen ikon vektor. |
| **Latar Belakang** | Putih terang dengan grid tipis (`1px`) yang memudar secara radial di bagian tengah. | **Warm Alabaster / Paper (`#F7F5F0` menuju `#FFFFFF` di pusat hero)** dengan garis grid struktural tipis (`1px solid rgba(22, 24, 26, 0.04)`). |
| **Logo Tengah Atas** | Lencana lingkaran putih melayang (`68px × 68px`) dengan ikon heksagonal ungu di tengah. | **Logo Placeholder Equadoc (`68px × 68px`)** dengan bayangan lembut bertinta teal dan komponen `<LogoPlaceholder />` yang siap diganti 1-klik saat logo final selesai. |

---

## 2. Sistem Tipografi (1:1 Font Match)

Font wajib diimpor melalui `next/font/google` agar render huruf identik dengan gambar referensi:

```tsx
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';

export const fontSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const fontMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'swap',
});
```

### Skala Tipografi & Aturan Tracking

| Elemen UI | Font Family | Weight | Ukuran (Desktop / Mobile) | Line Height | Letter Spacing | Warna |
|---|---|---|---|---|---|---|
| **Hero Headline (H1)** | `Plus Jakarta Sans` | `700 (Bold)` | `64px` (`4rem`) / `40px` (`2.5rem`) | `1.12` (`112%`) | `-0.035em` | Baris 1: `#16181A`<br>Kata Aksen Baris 2: `#0B5D6B` |
| **Hero Subheadline** | `Plus Jakarta Sans` | `500 (Medium)` | `16px` (`1rem`) / `15px` | `1.55` | `-0.01em` | `#5C646D` |
| **Tombol CTA (Primary & Secondary)** | `Plus Jakarta Sans` | `600 (SemiBold)` | `14px` (`0.875rem`) | `1.0` | `-0.01em` | Primary: `#FFFFFF`<br>Secondary: `#16181A` |
| **Angka Metrik Kartu Kanan Atas (`98.4%` / `831`)** | `Plus Jakarta Sans` | `700 (Bold)` | `28px` (`1.75rem`) | `1.05` | `-0.03em` | `#16181A` |
| **Judul Kartu Melayang** | `Plus Jakarta Sans` | `600 (SemiBold)` | `12px` – `13px` | `1.35` | `-0.01em` | `#16181A` (atau `#FFFFFF` di kartu teal) |
| **Label Pill Status (`Low / Medium / High`)** | `Plus Jakarta Sans` | `600 (SemiBold)` | `12px` (`0.75rem`) | `1.0` | `0em` | `#16181A` |
| **Kode Sintaks LaTeX (Di Dalam Aplikasi)** | `IBM Plex Mono` | `500 (Medium)` | `13px` (`0.8125rem`) | `1.5` | `0em` | `#16181A` |

---

## 3. Skema Warna Equadoc (Color Tokens)

Menggantikan warna ungu pada gambar referensi dengan palet **Equadoc Proofreading & Ocean Teal** yang memenuhi kontras **WCAG 2.2 Level AA**:

### 3.1. Warna Permukaan & Tinta (Surfaces & Ink)
* `--bg-canvas`: `#F7F5F0` *(Warm Paper — latar dasar aplikasi & tepi luar hero)*
* `--bg-hero-center`: `#FFFFFF` *(Pure White radial glow di pusat hero agar kartu melayang tampak tajam)*
* `--bg-card`: `#FFFFFF` *(Permukaan kartu melayang)*
* `--bg-skeleton`: `#ECEAE4` *(Baris kerangka teks di dalam kartu dekoratif)*
* `--ink-primary`: `#16181A` *(Hitam tinta utama untuk H1 dan teks penting — rasio kontras > 15:1)*
* `--ink-secondary`: `#5C646D` *(Abu-abu batu tulis untuk subheadline — rasio kontras > 5.7:1)*
* `--ink-muted`: `#8C949E` *(Abu-abu label mikro seperti `"Equation 3 of 12"`)*
* `--border-subtle`: `#E4E2DC` *(Garis batas tipis `1px` pada kartu dan tombol sekunder)*

### 3.2. Warna Aksen Utama (Primary Brand Accent)
* `--accent-primary`: `#0B5D6B` *(Deep Ocean Teal — menggantikan ungu `#6E3FF3` pada teks highlight H1, tombol CTA kiri, kartu kiri-bawah, halftone dots, dan doodle garis)*
* `--accent-primary-hover`: `#084853` *(State hover tombol CTA utama)*
* `--accent-primary-Mid`: `#147A8C` *(Aksen sekunder pada elemen kartu kiri-atas dan gradien halus ikon logo)*
* `--accent-primary-soft`: `#E6F2F4` *(Latar belakang lembut untuk badge atau fokus)*

### 3.3. Warna Semantik Kartu & Status (Wajib Ikon + Teks)
* `--status-verified`: `#0F9D76` *(Emerald Teal-Green — digunakan pada pita hijau pop-out di kartu kiri-atas dan chip status `"Verified"` di kanan-bawah)*
* `--status-verified-bg`: `#ECFDF5` *(Tint latar chip `"Verified"`)*
* `--status-pending`: `#D97706` *(Warm Amber — digunakan pada garis aksen atas kartu metrik kanan-atas, ikon lencana kuning, dan chip `"Pending"`)*
* `--status-pending-bg`: `#FEF3C7` *(Lingkaran latar ikon kartu kanan-atas)*
* `--status-flagged`: `#DC2626` *(Crimson Red — digunakan pada ikon chip `"Flagged"` di kanan-bawah)*
* `--focus-ring`: `#0B5D6B` *(Outline fokus keyboard `3px solid #0B5D6B` dengan `outline-offset: 2px`)*

---

## 4. Arsitektur Tata Letak Landing Page (1:1 Spatial Blueprint)

```
+---------------------------------------------------------------------------------------------------+
|  [Grid Latar 64px x 64px Halus]                                                                   |
|                                                                            +-------------------+  |
|        (Doodle Loop)                                                       | [Icon] 831        |  |
|     +-----------------------+                                              | Formulas Audited  |  |
|     | Equation 3 of 12      |                                              +-------------------+  |
|     | What is the definite  |                    +------+                    (Rotasi +12deg)      |
|  .  | integral bound?       |                    | LOGO |                                         |
| . . | +--------------------+ |                   +------+                                         |
| . . | | [v] MathML Valid   | |                                                +----------------+  |
| . . | +--------------------+ |         A place to level up your               | +------------+ |  |
|     |  [ Verify Equation ]  |           STEM accessibility game               | |  Integral  | |  |
|     +-----------------------+                                                 | |  MathCAT   | |  |
|       (Rotasi -14deg)     [Cube]    Transform STEM lecture slides and PDFs    | |  Preview   | |  |
|                                     into navigable HTML5 and MathML with      | +------------+ |  |
|  . .  +-------------------------+       human-verified precision.       [Tag] | Equation 2/34  |  |
| . . . | [Thumb] | Slide 14 Alt  |                                             | ============== |  |
| . . . |         | ============= |   +----------------------+ +--------------+ +----------------+  |
| . . . |         | [Avatar] TA   |   | Remediate Courseware | | Open Reader  |  (Rotasi -10deg)    |
|  . .  +-------------------------+   +----------------------+ +--------------+                     |
| . . .   (Rotasi +3deg)                                                                            |
| . . .                                                                      +-------------------+  |
| . . +------------------------+                                             | Flag | Pend | Ver |  |
| . . | Deck Audit 28 of 30    |                                             +-------------------+  |
|  .  | ====================== |                                               (Rotasi +13deg)      |
|     +------------------------+                                                                    |
|       (Rotasi -12deg)                                                                             |
+---------------------------------------------------------------------------------------------------+
```

### 4.1. Spesifikasi Kanvas & Latar Belakang
* **Container Utama:** `position: relative`, `width: 100%`, `min-height: 100vh`, `overflow: hidden`, `display: flex`, `align-items: center`, `justify-content: center`.
* **Pattern Grid Latar:**
  ```css
  background-color: #F7F5F0;
  background-image: 
    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.92) 0%, rgba(247, 245, 240, 0.4) 70%),
    linear-gradient(to right, rgba(22, 24, 26, 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(22, 24, 26, 0.04) 1px, transparent 1px);
  background-size: 100% 100%, 64px 64px, 64px 64px;
  ```
* **Halftone Dot Cluster (Kiri Bawah):**
  * SVG pattern berisi titik-titik lingkaran (`r="2.5"` s.d. `r="4"`) berwarna `#0B5D6B` dengan opasitas `0.75`, disusun melengkung konsentris di belakang kartu kiri-tengah dan kiri-bawah (`left: -40px`, `bottom: 40px`, `width: 280px`, `height: 460px`).

---

## 5. Spesifikasi Detail Setiap Elemen Hero

### 5.1. Placeholder Logo Equadoc (Top-Center)
Sesuai catatan Anda, logo dibuat sebagai komponen placeholder terisolasi (`components/brand/LogoPlaceholder.tsx`) agar mudah diganti ketika logo final Equadoc selesai:
* **Wadah Lingkaran (Outer Orb):**
  * Ukuran: `68px × 68px`, `border-radius: 9999px`
  * Background: `#FFFFFF`
  * Border: `1px solid rgba(11, 93, 107, 0.08)`
  * Box Shadow: `0 14px 34px -4px rgba(11, 93, 107, 0.16), 0 4px 10px -2px rgba(22, 24, 26, 0.05)`
  * Margin Bawah ke H1: `28px`
* **Ikon Placeholder di Dalamnya:**
  * Ukuran: `32px × 32px`
  * Bentuk sementara: Kubus/Heksagon isometrik (persis gaya geometri logo di gambar referensi) dengan warna `#0B5D6B` dan `#147A8C` serta simbol sama-dengan (`=`) atau kurung matematika di dalamnya.
  * **Cara Replace Nanti:** Cukup ganti file `/public/logo-equadoc.svg` atau isi komponen `<LogoPlaceholder />` tanpa menyentuh layout halaman.

### 5.2. Blok Teks & CTA Tengah (Center Column)
* **Lebar Maksimum:** `max-width: 720px`, `z-index: 20`, `padding: 0 24px`.
* **Headline (H1):**
  * Baris 1: `A place to level up your` (Warna `#16181A`)
  * Baris 2: `<span class="text-[#0B5D6B]">STEM accessibility</span> game` (Kata `"STEM accessibility"` berwarna `#0B5D6B`, kata `"game"` berwarna `#16181A`).
  * *(Catatan: Jika ingin 1 kata persis seperti `"physiotherapy"` di referensi, gunakan: `A place to level up your` / `<span class="text-[#0B5D6B]">courseware</span> accessibility` atau `<span class="text-[#0B5D6B]">accessibility</span> game`).*
* **Subheadline:**
  * Teks: `"Remediate STEM lecture slides and PDFs into navigable HTML5 and MathML with human-verified precision."`
  * Margin atas: `20px`, Margin bawah: `36px`.
* **Baris Tombol CTA (`display: inline-flex`, `gap: 14px`):**
  1. **Primary CTA (Kiri):**
     * Teks: `"Open Review Workspace"` (menuju `/courses`)
     * Warna: Background `#0B5D6B`, Teks `#FFFFFF`
     * Ukuran: `height: 48px`, `padding: 0 26px`, `border-radius: 10px`
     * Shadow: `0 10px 22px -4px rgba(11, 93, 107, 0.38)`
  2. **Secondary CTA (Kanan):**
     * Teks: `"Try Accessible Reader"` (menuju `/courses/demo/read/calculus-integral`)
     * Warna: Background `#FFFFFF`, Teks `#16181A`, Border `1px solid #E2E0D8`
     * Ukuran: `height: 48px`, `padding: 0 26px`, `border-radius: 10px`
     * Shadow: `0 2px 6px rgba(22, 24, 26, 0.04)`

---

### 5.3. Sayap Kiri — 3 Kartu Melayang & 2 Doodle (Left Flank)

Diposisikan secara absolut pada desktop (`≥1024px`) di sisi kiri (`left: 3%` s.d. `5%`):

1. **Kartu Kiri-Atas (Formula Quiz/Verification Card):**
   * **Geometri:** `width: 240px`, `padding: 18px`, `border-radius: 16px`, `background: #FFFFFF`, `transform: rotate(-14deg)`, `box-shadow: 0 20px 40px -12px rgba(22, 24, 26, 0.10)`, `border: 1px solid #ECEAE4`.
   * **Isi:**
     * Label kecil: `"Equation 3 of 12"` (`10px`, `#8C949E`)
     * Pertanyaan/Judul: `"Verify definite integral bounds before publishing to class?"` (`12px`, `600`, `#16181A`)
     * **Pop-out Green Pill Bar (Menonjol keluar kartu di kiri & kanan seperti referensi):**
       * `width: calc(100% + 36px)`, `margin-left: -18px`, `background: #0F9D76` (Emerald), `color: #FFFFFF`, `border-radius: 8px`, `padding: 8px 12px`, `box-shadow: 0 8px 16px -4px rgba(15, 157, 118, 0.35)`.
       * Menampilkan badge bulat `"B"` + garis skeleton putih / teks `"Temml MathML Validated"`.
     * 2 baris opsi skeleton abu-abu lembut (`#F2F0EA`) di bawahnya.
     * Tombol bawah penuh: `"Verify Equation"` (`background: #0B5D6B`, `color: #FFFFFF`, `border-radius: 8px`, `height: 30px`, `font-size: 11px`).

2. **Kartu Kiri-Tengah (Slide Alt-Text Media Card):**
   * **Geometri:** `width: 255px`, `padding: 12px`, `border-radius: 14px`, `background: #FFFFFF`, `transform: rotate(3deg)`, `box-shadow: 0 16px 36px -10px rgba(22, 24, 26, 0.09)`, `border: 1px solid #ECEAE4`.
   * **Isi (`display: flex`, `gap: 12px`, `align-items: center`):**
     * **Kiri:** Kotak thumbnail (`76px × 68px`, `border-radius: 10px`) menampilkan preview diagram rangkaian/grafik STEM kontras tinggi.
     * **Kanan:** 2 garis skeleton abu-abu, tanggal/kode `"WCAG 2.2 AA • Slide 14"` (`10px`, `#8C949E`), serta baris avatar bulat kecil + nama `"Verified by Teaching Assistant"` (`11px`, `600`, `#16181A`).

3. **Kartu Kiri-Bawah (Solid Teal Progress Card):**
   * **Geometri:** `width: 235px`, `padding: 16px 20px`, `border-radius: 14px`, `background: #0B5D6B` (menggantikan kartu blok ungu di referensi), `transform: rotate(-12deg)`, `box-shadow: 0 18px 36px -8px rgba(11, 93, 107, 0.35)`.
   * **Isi:**
     * Judul tengah putih: `"Slide Deck 2 of 11"` (`12px`, `600`, `#FFFFFF`)
     * 2 batang progress/skeleton putih transparan (`background: rgba(255, 255, 255, 0.22)`, `height: 7px`, `border-radius: 99px`) di bawahnya.

4. **Aksen Vektor Sayap Kiri:**
   * **Doodle Loop Keriting:** Di sudut kanan-atas Kartu Kiri-Atas (`stroke: #0B5D6B`, `stroke-width: 2.5px`, `fill: none`).
   * **Ikon Kubus Isometrik (`3D Grid Cube`):** Di antara Kartu Kiri-Atas dan Kiri-Tengah (`stroke: #0B5D6B`, `stroke-width: 1.75px`, `transform: rotate(15deg)`).

---

### 5.4. Sayap Kanan — 3 Kartu Melayang & 1 Doodle (Right Flank)

Diposisikan secara absolut pada desktop (`≥1024px`) di sisi kanan (`right: 3%` s.d. `5%`):

1. **Kartu Kanan-Atas (Top-Bordered Metric Badge Card):**
   * **Geometri:** `width: 185px`, `padding: 14px 18px`, `border-radius: 14px`, `background: #FFFFFF`, `border-top: 4px solid #D97706` (Warm Amber seperti garis oranye di referensi), `transform: rotate(12deg)`, `box-shadow: 0 16px 32px -10px rgba(22, 24, 26, 0.09)`.
   * **Isi (`display: flex`, `align-items: center`, `gap: 12px`):**
     * Lingkaran ikon amber lembut (`36px × 36px`, `background: #FEF3C7`, ikon kilat/check `#D97706`).
     * Kolom angka:
       * Angka besar: `"831"` (`28px`, `700 Bold`, `#16181A`)
       * Subjudul: `"Equations Parsed"` (`11px`, `500`, `#8C949E`)

2. **Kartu Kanan-Tengah (Layered MathML Flashcard Stack):**
   * **Geometri:** `width: 265px`, `padding: 18px`, `border-radius: 20px`, `background: #FFFFFF`, `transform: rotate(-10deg)`, `box-shadow: 0 24px 48px -12px rgba(22, 24, 26, 0.12)`, `border: 1px solid #ECEAE4`. Memiliki 2 lapis kartu bayangan di belakang sisi kanannya untuk efek tumpukan kartu (*card deck*).
   * **Isi:**
     * Kotak visual dalam (`height: 170px`, `border-radius: 12px`, `border: 1px solid #E6F2F4`, `background: #FAFDFD`): menampilkan render visual persamaan Integral Kalkulus berstruktur (`\int_0^1 3x\,dx + \int_1^3 (4-x^2)\,dx = \frac{19}{6}`) dengan penyorot suku pembilang/batas warna teal (`#0B5D6B`) dan badge suara `"NVDA + MathCAT Ready"`.
     * Judul di bawah kotak: `"Equation 2 of 52"` (`13px`, `600`, `#16181A`, `text-align: center`, `margin-top: 14px`).
     * 2 baris skeleton abu-abu lembut (`#F2F0EA`) di bagian paling bawah.

3. **Kartu Kanan-Bawah (Segmented Status Pill Bar):**
   * **Geometri:** `padding: 8px 10px`, `border-radius: 16px`, `background: #FFFFFF`, `transform: rotate(13deg)`, `box-shadow: 0 14px 30px -8px rgba(22, 24, 26, 0.10)`, `border: 1px solid #ECEAE4`, `display: inline-flex`, `gap: 8px`.
   * **Isi (3 Chip Berdampingan — Ikon + Teks):**
     * **Chip 1:** `"Low"` / `"Flagged"` + ikon wajah/peringatan merah (`#DC2626`), border tipis `#F2F0EA`.
     * **Chip 2:** `"Medium"` / `"Pending"` + ikon netral/jam amber (`#D97706`), border tipis `#F2F0EA`.
     * **Chip 3:** `"High"` / `"Verified"` + ikon senyum/centang emerald (`#0F9D76`), dengan border aktif `1.5px solid #0F9D76` dan background lembut `#ECFDF5` (persis chip `"High"` hijau di referensi).

4. **Aksen Vektor Sayap Kanan:**
   * **Ikon Kepingan Puzzle (`Puzzle Piece Outline`):** Menempel di tepi kiri Kartu Kanan-Tengah (`stroke: #0B5D6B`, `stroke-width: 2px`, `fill: #FFFFFF`, `width: 44px`, `height: 44px`, `transform: rotate(-18deg)`).

---

## 6. Perilaku Responsif (Responsive Breakpoints)

Agar tampilan selalu rapi dan tidak bertabrakan di layar kecil:

| Breakpoint | Perilaku Tata Letak Hero |
|---|---|
| **Desktop Besar (`≥ 1280px`)** | Seluruh 6 kartu melayang (3 kiri, 3 kanan) dan doodle vektor tampil penuh pada skala `100%` mengapit kolom tengah. |
| **Laptop Kecil (`1024px – 1279px`)** | Sayap kartu kiri dan kanan diskalakan ke `transform: scale(0.85)` dan digeser sedikit ke tepi layar (`left: -20px`, `right: -20px`) agar kolom teks tengah (`max-w-[640px]`) tetap lega. |
| **Tablet & Mobile (`< 1024px`)** | Kartu melayang tidak menumpuk di atas teks. Kolom tengah (Logo, H1, Subheadline, 2 CTA) tampil penuh di atas, diikuti oleh **baris showcase kartu pilihan (2–3 kartu dalam grid horizontal rapi)** di bawah tombol CTA. |

---

## 7. Kesinambungan ke 10 Route Aplikasi Equadoc

Bahasa desain dari landing page ini diteruskan secara konsisten ke seluruh route aplikasi yang telah dikunci:

1. **Konsistensi Font:** Seluruh halaman aplikasi (`/courses`, `/review`, `/read`) tetap memakai **Plus Jakarta Sans** untuk UI/navigasi dan **IBM Plex Mono** untuk editor LaTeX.
2. **Konsistensi Kartu & Border:** Sudut membulat `12px–16px`, border `1px solid #E4E2DC`, dan permukaan putih `#FFFFFF` di atas kanvas `#F7F5F0` dipakai pada panel **Side-by-Side Review** (`/courses/[courseId]/documents/[docId]/review`).
3. **Konsistensi Chip Status:** Ketiga chip di Kartu Kanan-Bawah (`Flagged`, `Pending`, `Verified`) menjadi komponen badge status standar di halaman **Document Overview** (`/documents/[docId]`) dan **Student Flags Queue** (`/flags`).
4. **Kepatuhan Aksesibilitas (WCAG 2.2 AA):**
   * Seluruh kartu dekoratif melayang di landing page diberi atribut `aria-hidden="true"` agar pembaca layar (NVDA) langsung fokus membacakan judul utama, penjelasan Equadoc, dan kedua tombol CTA tanpa terganggu teks dekoratif miring.
   * Mendukung `@media (prefers-reduced-motion: reduce)` untuk mematikan efek *floating animation* bagi pengguna sensitif gerak.
