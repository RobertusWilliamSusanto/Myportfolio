# Laporan Audit & Keputusan Desain Ulang: `robertus-portfolio` (v2)

## 1. Executive Summary
**Verdict: Tetap gunakan Astro 7 + Preact 11, terapkan desain ulang visual in-place (Opsi A) dengan palet 60/30/10 Midnight Emerald + Sunset Coral, dan tolak migrasi ke plain JavaScript maupun Next.js.**
1. **Akar masalah rasa "jadul" ada pada hierarki visual dan distribusi warna, bukan kecepatan**: `[MEASURED]` Lighthouse baseline mencapai Mobile `98` (`LCP 2185 ms`) dan Desktop `100` (`LCP 530 ms`), namun `1440x900` dark fold didominasi `82.39%` hitam polos `#131313` dengan `0.45%` aksen hijau, hero simetris mendorong `HeroFocusConsole` memotong garis lipat bawah, dan `5/6` kartu proyek tidak memiliki visual preview.
2. **Spike Opsi A memenuhi seluruh kendala keras dan memperbaiki 4x-CPU TBT**: `[MEASURED]` Prototipe Opsi A meraih Lighthouse Mobile `97` (`LCP 2334 ms`, `CLS 0.0008`, `TBT 20 ms`), A11y/BP/SEO `100`, `4x-CPU TBT 210 ms` (turun dari baseline `320–357 ms` yang saat ini gagal gate), dan rasio piksel `68.12% / 29.21% / 1.56%` pada hero `1440x900` dark.
3. **Opsi B (`ClientRouter`) gagal kendala Mobile dan migrasi TS ke JS memberi hasil nol**: `[MEASURED]` `<ClientRouter />` menyuntikkan skrip pre-LCP `5,575 B` gz yang menjatuhkan Mobile Perf ke `89` (`4x-CPU TBT 1057 ms`), sementara TypeScript sudah terkompilasi penuh menjadi JS bersih di `dist/_astro/*.js` sehingga menghapus TS menghemat `0 B` dan merusak validasi skema Zod.

## 2. Assumptions and Unknowns

| Label | Item | Dasar / Catatan |
| --- | --- | --- |
| `[MEASURED]` | Seluruh angka git, `npm ci`, `build`, `tsc`, `audit`, tests, Lighthouse x3, pixel share, WCAG/CVD, dan kedua spike worktree | Diukur langsung pada sesi ini (`2026-12-04`) menggunakan Node `v24.14.0`, npm `11.9.0`, dan Chrome headless |
| `[ASSUMPTION]` | Tujuan utama situs adalah menarik perhatian rekruter teknis, engineering manager, dan kolaborator magang/kerja | Disimpulkan dari `availability.open_to_work: true` di `src/data/profile.json` dan CTA `CV.pdf` di `src/components/Hero.astro` |
| `[ASSUMPTION]` | Bobot nilai CV untuk keahlian React/Next.js bernilai menengah karena posisi target mengutamakan AI/CV dan Backend NestJS | Portofolio sudah menampilkan proyek React/TS pada Card 3 dan Card 6 |
| `[INFERRED]` | Perbandingan visual dari 5 portofolio referensi (`leerob.com`, `paco.me`, `rauno.me`, `emilkowal.ski`, `brittanychiang.com`) mewakili standar portofolio engineer masa kini | Di-probe langsung pada `1440x900`, lalu diekstrak teknik konkretnya tanpa meniru gaya mentah |
| `[UNVERIFIED]` | Perilaku rendering pada Safari/WebKit, Firefox, dan perangkat seluler fisik | Seluruh pengujian berjalan di Google Chrome headless Windows; `@starting-style`, `animation-timeline`, `:has()`, dan `startViewTransition` belum teruji di Safari/Firefox |
| `[UNVERIFIED]` | HTTP response headers live produksi Vercel (`myportfolio-zeta-peach-42.vercel.app`) dan status uptime tautan demo eksternal | Audit berjalan lokal terhadap `dist/`; URL eksternal dan isi biner `public/CV.pdf` tidak di-fetch |

## 3. Phase 0 Repo Safety Findings

Dokumen lama (`docs/DECISION_REPORT.md:4` dan `docs/AGENT.md:178`) tertinggal dari riwayat git aktual. Seluruh cabang fitur yang disebut masih terpisah ternyata sudah ter-merge ke `main`.

1. **Status Cabang & Tree Equality** `[MEASURED]`:
   - `HEAD` saat ini berada di `feat/signature-interactions` (`071ffdf`), working tree bersih.
   - `main` (`c4d370e`, Merge PR #12) sejajar 100% dengan `origin/main` (`0` ahead, `0` behind).
   - `git rev-parse HEAD^{tree}`, `main^{tree}`, dan `origin/main^{tree}` menghasilkan hash identik `e18a122290798f024efee82c0a1caac124aa5e30` (`git diff --stat HEAD..main` kosong).
   - `git branch --no-merged main` dan `git branch -a --no-merged origin/main` keduanya **kosong**. Klaim bahwa `feat/motion-ux-upgrade` (`aa90c9b`) atau `feat/signature-interactions` (`071ffdf`) memiliki commit belum ter-merge sudah tidak berlaku karena PR #9 (`0ad9462`), PR #10 (`f7c7292`), PR #11 (`5d0635d`), dan PR #12 (`c4d370e`) telah masuk ke `main`.
2. **Sisa Branch, Stash, dan Tag** `[MEASURED]`:
   - Terdapat 10 cabang lokal/remote yang sudah ter-merge namun belum dibersihkan: `chore/gitignore-cleanup` (`76ce3cd`), `chore/gitignore-cleanup-b` (`30eadf1`), `exp/interaction-direction` (`a3baaa3`), `feat/add-crypto-project` (`2f70e4f`), `feat/add-partsbin-project` (`c76b52c`), `feat/i18n-id-en` (`3b44e0f`), `feat/motion-ux-upgrade` (`aa90c9b`), `feat/signature-interactions` (`071ffdf`), `migration/astro-preact` (`19ee8df`), dan `refactor/astro-single-source` (`c89c0e8`).
   - Terdapat 1 stash lama: `stash@{0}: On migration/astro-preact: !!GitHub_Desktop<migration/astro-preact>` berisi perubahan `.gitignore` (`+30/-26`).
   - Tag historis yang tersedia: `backup-before-crypto-project`, `backup-pre-i18n`, `backup-pre-refactor-astro-single-source`, `stable-pre-migration`. Belum ada tag pasca-PR #12.
3. **Quality Gate di Tip `main`/`HEAD`** `[MEASURED]`:
   - `build`, `tsc`, `test-functional`, dan `test-content-parity` lulus (`exit 0`), sedangkan `npm run test:motion` gagal (`exit 1`) akibat `4x-CPU TBT` melampaui batas `250 ms` (`320–357 ms`).
4. **Rencana Rekonsiliasi Aman (Belum Dieksekusi)**:
   1. Pindah ke `main` dan sinkronkan fast-forward (`git checkout main; git pull --ff-only origin main`).
   2. Buat tag rollback sebelum pekerjaan apa pun: `git tag -a pre-redesign-20261204 -m "Baseline after PR #12 before v2 redesign"`.
   3. Periksa isi `git stash show -p "stash@{0}"` lalu hapus bila redundan dengan `.gitignore` di `main` (`git stash drop "stash@{0}"`).
   4. Hapus 10 branch lokal yang sudah ter-merge (`git branch -d ...`) dan bersihkan tracking remote (`git fetch --prune`).
   5. Buat cabang fitur baru dari `main` (`git checkout -b feat/visual-redesign-v2`) sebelum menyentuh kode apa pun.

## 4. Baseline Measurements

Seluruh perintah dijalankan langsung pada commit `071ffdf` (identik pohon berkasnya dengan `main` `c4d370e`).

### 4.1 Hasil Command Quality Gates & Build

| Command | Exit Code | Output & Angka Kunci | Label |
| --- | --- | --- | --- |
| `npm ci` | `0` | `384 packages` terpasang (`385 audited`) dalam `27.94s`; `git status` tetap bersih | `[MEASURED]` |
| `npm run build` | `0` | Build `2` halaman (`/` `165,169 B` raw / `32,703 B` gz; `/en` `165,041 B` raw / `32,353 B` gz) dalam `2.53s` (`total wall 10.86s`); `dist/` total `51` berkas (`3,264,716 B` raw / `2,827,367 B` gz) | `[MEASURED]` |
| `npx tsc --noEmit` | `0` | Lulus untuk berkas `.ts`/`.tsx`; tidak memeriksa berkas `.astro` karena `@astrojs/check` tidak terpasang | `[MEASURED]` |
| `npm audit` | `1` | `6` kerentanan (`1 Low`: `@babel/core`; `2 Moderate`: `astro <=7.4.6`, `baseline-browser-mapping`; `3 High`: `browserslist`, `picomatch`, `ws`) | `[MEASURED]` |
| `node tests/test-functional.mjs` | `0` | Semua cek interaktivitas pada `/` dan `/en` lulus (`HeroFocusConsole`, `ProjectFilter`, `CipherPreview`, `ProjectModal`, `CommandPalette`, No-JS SSR, `360–1440px`, `:has()`) | `[MEASURED]` |
| `node tests/test-content-parity.mjs` | `0` | `15` forbidden terms, `6` proyek, `4` pengalaman, pendidikan, dan `6` sertifikasi cocok pada `/` dan `/en` | `[MEASURED]` |
| `npm run test:motion` (Run 1) | `1` | Critical JS `4,464 B`, Deferred JS total `32,211 B`, Inline CSS `10,089 B`, `afterLcp` PASS (`9` chunks >= `588 ms`), **GAGAL** `4x-CPU TBT: 357 ms >= 250 ms` (`longTasks`: `85, 274, 73, 125 ms`) | `[MEASURED]` |
| `npm run test:motion` (Run 2 terisolasi) | `1` | `afterLcp` PASS (`9` chunks >= `496 ms`), **GAGAL** `4x-CPU TBT: 320 ms >= 250 ms` (`longTasks`: `53, 219, 93, 155 ms`) | `[MEASURED]` |

### 4.2 Lighthouse Baseline (3 Run Mobile + 3 Run Desktop, `/` & Verifikasi `/en`)

| Skenario | Run 1 / 2 / 3 (Perf) | Median Perf | A11y / BP / SEO | FCP | LCP | CLS | TBT | Transfer Total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mobile `/` (`390x844`) `[MEASURED]` | `97` / `98` / `98` | **`98`** | `100` / `100` / `100` | `1660 ms` | `2185 ms` | `0.0023` | `11 ms` | `371,523 B` |
| Mobile `/en` (1 run) `[MEASURED]` | `98` | **`98`** | `100` / `100` / `100` | `1660 ms` | `2185 ms` | `0.0025` | `11 ms` | `371,395 B` |
| Desktop `/` (`1350x940`) `[MEASURED]` | `100` / `100` / `100` | **`100`** | `100` / `100` / `100` | `386 ms` | `530 ms` | `0.0008` | `0 ms` | `371,523 B` |

### 4.3 Ketidaksesuaian Dokumen vs Kode Aktual (`[MEASURED]`)
1. **Jumlah islands**: Diagram Mermaid di `docs/ARCHITECTURE.md:42` hanya menulis 3 pulau (`ProjectFilter`, `ProjectModal`, `YoloDemo`), padahal `src/islands/` berisi **6 pulau aktif** (`HeroFocusConsole`, `ProjectFilter`, `CipherPreview`, `YoloDemo`, `ProjectModal`, `CommandPalette`), sesuai teks di `docs/ARCHITECTURE.md:11`.
2. **Jumlah kerentanan npm**: `docs/ARCHITECTURE.md:191` masih menyebut `19` kerentanan akibat `next`, sedangkan `docs/AGENT.md:24` menyebut `5`. Output `npm audit` aktual berjumlah **`6` kerentanan** karena `ws` ikut tercatat.
3. **Skor Mobile & status `test:motion`**: Prompt menyebut Mobile `99` dan `docs/AGENT.md:22` menyatakan `test:motion` lulus. Pengukuran aktual menghasilkan Mobile median **`98`** dan `npm run test:motion` gagal (`320–357 ms` `4x-CPU TBT`), sebagian besar berasal dari hidrasi serentak `client:idle` (`HeroFocusConsole`, `ProjectModal` beserta `240+` baris duplikat `PROJECT_DETAILS` di `src/islands/ProjectModal.tsx:25-266`, dan `CommandPalette`) plus `ProjectFilter` FLIP.
4. **Aset duplikat & tak terpakai**: `src/fonts/` menduplikasi `public/fonts/`, sementara `public/project-ai.jpg` (`1,452,450 B`), `public/Kriptografi.jpg` (`440,487 B`), `public/profile.png` (`134,892 B`), dan variasi `public/images/kriptografi-*` serta `project-todo-*` tetap disalin ke `dist/` sehingga total `dist/` membengkak ke `3.26 MB`.
5. **Tautan data di `ProjectModal.tsx`**: Meski `src/data/projectCatalog.ts` sudah dibuat, `src/islands/ProjectModal.tsx:25-266` masih menyimpan objek `PROJECT_DETAILS` statis sekitar 240 baris dengan label lama `'React/Next.js'` pada Card 4 (`src/islands/ProjectModal.tsx:164`) sehingga ukuran chunk `ProjectModal` mencapai `6,845 B` gz (`18,256 B` raw), menjadi chunk JS terbesar pada bundle.

## 5. Modernity Gap Scorecard

### 5.1 Skor Kesenjangan Modernitas (0–5)

| Dimensi | Skor | Bukti Kode & Observasi Screenshot (`[MEASURED]`) |
| --- | --- | --- |
| a. Visual hierarchy & above-the-fold | **2.0 / 5** | `src/components/Hero.astro:101-183`; `1440-dark-id-fold.png` memakai stack terpusat simetris satu kolom bergaya 2019. `heroBottom` mencapai `983 px` dan `HeroFocusConsole` berada di `top: 703 px` hingga `bottom: 903 px` (terpotong lipatan `900 px`). Di `390x844` dan `360x800`, konsol hampir seluruhnya tenggelam di bawah sticky `BottomNav`. |
| b. Typography | **3.0 / 5** | `src/styles/global.css:4-20` memuat variable font `Geist` (`100 900`, `29.4 KB`) dan `JetBrains Mono` (`100 800`, `31.4 KB`), namun pemakaiannya konvensional (`H1` `60px` weight `700` tracking `-1.5px`, lead `18px`, body `16px`). Tidak ada fitur variable font lanjutan (`tabular-nums`, `font-weight` kontras >250 antar hierarki di hero, atau pemanfaatan lebar editorial `< 65ch` pada paragraf utama). |
| c. Layout & spacing system | **2.5 / 5** | `src/components/MainPage.astro:45-70` menumpuk 7 `<section>` secara vertikal dengan padding seragam `py-16` (`docHeight 6,830 px` = `7.59` layar di `1440x900`). Di `1440-dark-id-projects.png`, Card 1 (`lg:col-span-2`) dan Card 2 (`SIBARISTA`, 1 kolom) sejajar sehingga ruang kosong besar tertinggal di bagian bawah Card 2 akibat `flex-col justify-between`. |
| d. Color system (60/30/10) | **1.5 / 5** | `src/styles/global.css:22-79`. Analisis piksel `1440x900` dark fold menghasilkan `82.39%` hitam polos `#131313`, `13.48%` panel abu-abu `#1c1b1b`, dan `0.45%` hijau emerald; pada light fold bahkan `90.70%` putih polos `#f8f9fa` dan `0.08%` hijau. Selain itu, skema Light gagal WCAG 2.2 AA pada 8 pasangan token (`#059669` di atas `#f8f9fa` hanya `3.57:1`). |
| e. Interaction & motion quality | **3.0 / 5** | `src/styles/motion.css`, `src/islands/*`. Gerakan compositor-only dan dukungan `prefers-reduced-motion` berjalan rapi. Namun di `1440-dark-id-projects.png`, `.filter-indicator-pill` tampak seperti titik kecil di kiri atas saat initial load sebelum interaksi, `About.astro:50-75` merender widget terminal `robertus.info` yang pasif, dan efek spotlight/hover menghilang pada layar sentuh. |
| f. Content presentation of projects | **2.5 / 5** | `src/components/Projects.astro:57-333`, `src/islands/YoloDemo.tsx:64-100`. Hanya Card 1 (`YoloDemo`, yang memakai gambar kolase sama dengan filter CSS alih-alih hasil inferensi asli) dan Card 3 (`CipherPreview`) yang punya elemen interaktif visual; 4 kartu lain murni teks + chip statis tanpa screenshot proyek atau narasi Problem -> Approach -> Result. |
| g. Navigation & IA | **3.5 / 5** | `Navbar.astro`, `BottomNav.astro`, `CommandPalette.tsx`. `Ctrl+K` Command Palette lazy (`0 B` sebelum dibuka) dan sliding `nav-indicator` memodernisasi navigasi, namun single-page sepanjang `6,830 px` membuat pengguna harus membuka `<dialog>` modal sempit untuk membaca rincian proyek alih-alih memiliki tautan studi kasus yang bisa dibagikan langsung. |
| h. Accessibility & i18n parity | **3.5 / 5** | `Lighthouse A11y = 100`, skip link, `<dialog>` focus trap, dan `inert` di filter bekerja baik. Celah tersisa: `34` target interaktif lebih kecil dari `44x44 px` (misal tautan `EN` `14x16 px` di `Navbar.astro:67`, trigger badge kartu `17 px` tinggi), serta `YoloDemo.tsx:61,70,93` masih menampilkan `aria-label` dan `alt` berbahasa Inggris di halaman `/` (`id`). |
| i. Performance budget headroom | **4.0 / 5** | Critical JS hanya `4,464 B` gz (`main.js` + `motion.js`), seluruh pulau Preact (`32,211 B` gz) dimuat sesudah LCP. Headroom jaringan sangat besar untuk gaya visual CSS murni, namun budget `4x-CPU TBT` sudah penuh karena hidrasi `client:idle` beruntun di satu frame (`320–357 ms` vs batas `250 ms`). |

### 5.2 Benchmark Live 5 Portofolio Engineer (`1440x900`, `[MEASURED]`)

| Portofolio | JS Transferred / Decoded | Script / Canvas | Font Utama & H1/Body | Teknik Modern yang Terlihat & Evaluasi Adopsi |
| --- | --- | --- | --- | --- |
| `leerob.com` | `n/a` / `782.3 KB` (`12` JS) | `223` script tag (RSC) / `0` canvas | Iowan Old Style + Caveat; H1 `42.4px` / Body `17px` | Tipografi editorial kontras tinggi, `@property` CSS terdeteksi, nol dekorasi kartu berlebihan. **Adopsi**: rasio ukuran & lebar bacaan editorial yang ketat. |
| `paco.me` | `207.6 KB` / `600.4 KB` (`24` JS) | `22` script / `0` canvas | Sohne + Variable Inter (`100 900`) + Newsreader; H1 `16px` / Body `16px` | `animation-timeline` dan `view-transition` CSS terdeteksi, menu `Cmd+K` sangat responsif, kontras permukaan halus. **Adopsi**: penyederhanaan noise visual dan `Cmd+K` yang sudah ada. |
| `rauno.me` | `n/a` / `1,555.4 KB` (`23` JS) | `20` script / `0` canvas | Custom `X` + JetBrains Mono; H1 `32px` (lead `85px`) | Mikro-interaksi taktil (komponen sandbox inline nyata). **Adopsi**: pertahankan dan rapikan `CipherPreview` / `HeroFocusConsole`, tolak beban JS `1.5 MB`. |
| `emilkowal.ski` | `n/a` / `3,146.9 KB` (`29` JS) | `13` script / `0` canvas | Variable Sans (`100 900`) + Mono + Serif; Body `16px` | Sandbox komponen di dalam artikel, animasi kontekstual singkat (`<300 ms`). **Adopsi**: batasi durasi transisi (`150–250 ms`) dan hindari animasi pada aksi berulang cepat. |
| `brittanychiang.com` | `166.0 KB` / `927.2 KB` (`10` JS) | `13` script / `0` canvas | Variable Inter; H1 `48px` (`700`) / Body `16px` | Latar gelap bernuansa biru-slate dalam (`#0f172a`) dengan kontras panel jelas dan sibling hover spotlight. **Adopsi**: gantikan latar hitam datar `#131313` dengan surface bernuansa (`#071D16`) seperti pola slate `#0f172a`. |

**Kesimpulan Benchmark**: Kelima portofolio tersebut tidak memakai `<canvas>` (`0/5`) dan tidak memakai animasi partikel berat. Kesan modern mereka datang dari **karakter warna permukaan (bukan abu-abu netral), skala tipografi tegas, tata letak asimetris di atas lipatan, dan demonstrasi teknik yang langsung bisa diklik**, sambil tetap menjaga total JS Astro di sini `20x–90x` lebih ringan (`32.2 KB` gz vs `600 KB–3.15 MB` decoded).

### 5.3 Evaluasi Teknik Modern Kandidat (Cost vs Benefit)

| Teknik | Biaya Terukur / Risiko | Manfaat Nyata | Keputusan |
| --- | --- | --- | --- |
| **Bento Layout Asimetris (Hero 2 kolom + Grid Kartu)** | `0 B` JS tambahan; `~250 B` CSS tambahan | Memasukkan `HeroFocusConsole` ke atas lipatan `1440x900` dan memecah kesan templat simetris 2019 (`[MEASURED]` Spike A) | **ADOPT** |
| **Variable Fonts (`Geist` & `JetBrains Mono` sudah ada)** | `0 B` (`geist-latin.woff2` `29.4 KB` & `jetbrains-mono-latin.woff2` `31.4 KB` sudah `weight: 100 900` / `100 800`) | Memberi `font-extrabold` (`800`), tracking ketat (`-0.03em`), dan `tabular-nums` tanpa mengunduh aset baru | **ADOPT** |
| **Scroll-driven Animations (`scroll()` / `view()`)** | Sudah terpasang progresif di `motion.css:118-208` dengan fallback | Mempertahankan garis progres baca & reveal halus `0 B` di Chromium; `[UNVERIFIED on Safari/Firefox]` | **ADOPT (Pertahankan)** |
| **MPA View Transitions (`@view-transition` CSS) vs `<ClientRouter />`** | `<ClientRouter />` menyuntik `5,575 B` gz pre-LCP JS dan menurunkan Mobile Perf `97 -> 89` (`[MEASURED]` Spike B); `@view-transition` CSS `0 B` JS | Untuk situs multi-halaman di fase berikutnya, `@view-transition` CSS memberi transisi antar halaman tanpa merusak LCP atau `DOMContentLoaded` | **DEFER (`@view-transition` CSS untuk Fase 2; TOLAK `<ClientRouter />`)** |
| **CSS `@property` & `color-mix()` Gradients** | Penambahan `@property` + `color-mix()` bersamaan dengan `container-type` menaikkan style recalc (`[MEASURED]` Spike A v1) | Gradien border/surface statis lewat token `rgba` precomputed memberi tampilan setara tanpa ongkos komputasi runtime | **REJECT (`color-mix` / `@property` untuk gradien; pakai CSS vars statis)** |
| **Container Queries (`container-type: inline-size`)** | Bersama `content-visibility: auto`, memicu style/layout recalc berulang saat `motion.js` membaca DOM | Grid kartu proyek saat ini sudah cukup ditangani media query Tailwind (`md:` / `lg:`) | **REJECT** |
| **`content-visibility: auto`** | `[MEASURED]` Saat digabung observer `motion.js`/`main.js` di Spike A v1, `motion.js` melonjak menjadi `323–336 ms` long task (`Style & Layout 844 ms`), Mobile Perf turun `98 -> 85–87` | Penghematan rendering awal tidak sebanding dengan lonjakan TBT saat `DOMContentLoaded` memicu layout paksa | **REJECT** |

## 6. Color System Proposal (60/30/10)

Aturan proporsi 60/30/10 diukur berdasarkan **luas area visual piksel terender**, bukan jumlah CSS token:
- **60% Dominan**: Latar kanvas utama (`--surface`, `--surface-container-lowest`).
- **30% Sekunder**: Permukaan kartu, panel, border struktural, dan tipografi pendukung bernuansa emerald (`--surface-container-low/high`, `--outline-variant`, `--on-surface`, `--secondary`).
- **10% Aksen Kejutan**: Tombol CTA utama, status dot ketersediaan, badge flagship, dan border fokus aktif (`--accent`, `--on-accent`, `--accent-container`, `--accent-fixed`).

### 6.1 Pemetaan 3 Kandidat Skema ke `src/styles/global.css`

| Token CSS (`src/styles/global.css`) | Kandidat 1 (Rekomendasi / Hypothesis): Midnight Emerald + Sunset Coral | Kandidat 2 (Safer): Deep Pine Obsidian + Muted Coral | Kandidat 3 (Bolder): Saturated Forest Editorial + Crimson Coral |
| --- | --- | --- | --- |
| **Dark `:root`** | | | |
| `--bg` / `--surface` (60%) | `#071D16` | `#0A1310` | `#062119` |
| `--surface-container-lowest` | `#05140F` | `#060D0A` | `#041610` |
| `--surface-container-low` (30%) | `#0B2A20` | `#111E1A` | `#0E3B2E` |
| `--surface-container` | `#0E3B2E` | `#162721` | `#144939` |
| `--surface-container-high` | `#144433` | `#1E342C` | `#1A5A46` |
| `--surface-container-highest` | `#1C5843` | `#284239` | `#236E56` |
| `--surface-bright` | `#2B7757` | `#325247` | `#2E7D5B` |
| `--primary` / `--on-primary` | `#ECFDF5` / `#071D16` | `#F3FAF7` / `#0A1310` | `#FFFFFF` / `#062119` |
| `--primary-container` | `#D6F7E8` | `#D6EBE2` | `#D6F7E8` |
| `--on-surface` / `--on-surface-variant` | `#D6F7E8` / `#A7D7C2` | `#E2EFE9` / `#ADC7BC` | `#D6F7E8` / `#B2E5CE` |
| `--outline` / `--outline-variant` | `#7AB89D` / `#3D8F6B` | `#86A99B` / `#477665` | `#86C9AD` / `#358C68` |
| `--secondary` / `--secondary-container` | `#6ED4AA` / `#123F30` | `#5EBE97` / `#113A2C` | `#74DBB0` / `#0B3327` |
| `--secondary-fixed` / `--secondary-fixed-dim` | `#D6F7E8` / `#89D8B7` | `#D6F7E8` / `#89D8B7` | `#D6F7E8` / `#9CE7C6` |
| `--accent` / `--on-accent` (10%) | `#FF806A` / `#2B0B0F` | `#FF917D` / `#290C10` | `#FF8A75` / `#351016` |
| `--accent-container` / `--accent-fixed` | `#4A1820` / `#FFB29D` | `#3D151B` / `#FFC2B3` | `#571A23` / `#FFE5DE` |
| `--dot-color` | `rgba(214, 247, 232, 0.065)` | `rgba(226, 239, 233, 0.06)` | `rgba(214, 247, 232, 0.07)` |
| **Light `html.light`** | | | |
| `--bg` / `--surface` (60%) | `#F4FAF7` | `#F7FAF8` | `#FBF7F5` |
| `--surface-container-lowest` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--surface-container-low` (30%) | `#E8F3EE` | `#EDF3F0` | `#F3ECE8` |
| `--surface-container` | `#DCECE5` | `#E3ECE7` | `#EAE0DA` |
| `--surface-container-high` | `#CEE4DA` | `#D6E3DC` | `#E0D2CA` |
| `--surface-container-highest` | `#BEDACA` | `#C7D8CF` | `#D3C1B7` |
| `--surface-bright` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--primary` / `--on-primary` | `#071D16` / `#F4FAF7` | `#0D1C17` / `#FFFFFF` | `#0E3B2E` / `#FFFFFF` |
| `--primary-container` | `#D6F7E8` | `#DCE8E2` | `#D6F7E8` |
| `--on-surface` / `--on-surface-variant` | `#0B261D` / `#245240` | `#13261F` / `#345246` | `#132A22` / `#365247` |
| `--outline` / `--outline-variant` | `#3A6B57` / `#5B8F79` | `#4B6B5E` / `#638C7B` | `#4B695D` / `#7B7470` |
| `--secondary` / `--secondary-container` | `#174D38` / `#D6F7E8` | `#195E44` / `#DDF4E9` | `#174D38` / `#D6F7E8` |
| `--secondary-fixed` / `--secondary-fixed-dim` | `#0E3B2E` / `#1F6349` | `#0E3B2E` / `#237556` | `#071D16` / `#236B4E` |
| `--accent` / `--on-accent` (10%) | `#B32F2D` / `#FFFFFF` | `#B5332E` / `#FFFFFF` | `#A52E36` / `#FFFFFF` |
| `--accent-container` / `--accent-fixed` | `#FFE5DE` / `#7A1D22` | `#FFE9E4` / `#7D1E22` | `#FFE5DE` / `#351016` |
| `--dot-color` | `rgba(7, 29, 22, 0.065)` | `rgba(13, 28, 23, 0.06)` | `rgba(14, 59, 46, 0.06)` |

### 6.2 Rasio Kontras WCAG 2.2 AA Terhitung (`[MEASURED]` via Rumus Luminance sRGB)

Ambang wajib: `>= 4.5:1` untuk teks normal, `>= 3.0:1` untuk UI component / border interaktif / teks besar.

| Pasangan Token (Peran) | Baseline (Dark / Light) | Kandidat 1 (Dark / Light) | Kandidat 2 (Dark / Light) | Kandidat 3 (Dark / Light) | Syarat |
| --- | --- | --- | --- | --- | --- |
| `primary / surface` (H1, Heading) | `18.58` / `17.77` | `16.66` / `16.60` | `17.81` / `16.72` | `16.94` / `11.72` | `>= 4.5` |
| `on-surface / surface` (Teks Body) | `14.42` / `16.51` | `15.32` / `15.17` | `15.95` / `15.09` | `14.79` / `14.27` | `>= 4.5` |
| `on-surface / surface-container-low` (Teks Kartu) | `13.34` / `15.65` | `13.42` / `14.12` | `14.50` / `14.10` | `10.89` / `13.01` | `>= 4.5` |
| `on-surface-variant / surface` (Lead) | `10.94` / `7.76` | `10.99` / `8.43` | `10.48` / `8.19` | `12.10` / `8.04` | `>= 4.5` |
| `on-surface-variant / surface-container-low` | `10.11` / `7.35` | `9.62` / `7.85` | `9.53` / `7.65` | `8.90` / `7.32` | `>= 4.5` |
| `outline / surface` (Tag Mono) | `5.86` / **`4.45 FAIL`** | `7.67` / `5.81` | `7.33` / `5.61` | `8.85` / `5.67` | `>= 4.5` |
| `outline / surface-container-low` (Tag Kartu) | `5.42` / **`4.22 FAIL`** | `6.71` / `5.40` | `6.67` / `5.24` | `6.52` / `5.17` | `>= 4.5` |
| `secondary / surface` (Tautan) | `9.66` / **`3.57 FAIL`** | `9.75` / `9.22` | `8.34` / `7.33` | `10.09` / `9.15` | `>= 4.5` |
| `secondary / surface-container-low` (Tautan Kartu) | `8.94` / **`3.39 FAIL`** | `8.53` / `8.58` | `7.59` / `6.85` | `7.43` / `8.34` | `>= 4.5` |
| `secondary / surface-container-high` (Badge Chip) | `7.12` / **`2.89 FAIL`** | `6.12` / `7.30` | `5.87` / `5.83` | `4.82` / `6.61` | `>= 4.5` |
| `secondary-fixed / secondary-container` (Pill Aktif) | `7.58` / `6.78` | `10.30` / `10.89` | `11.01` / `10.80` | `12.08` / `15.32` | `>= 4.5` |
| `on-primary / primary` (Tombol Netral) | `18.73` / `18.73` | `16.66` / `16.60` | `17.81` / `17.56` | `16.94` / `12.47` | `>= 4.5` |
| `accent / surface` (Teks/Sorotan Coral) | `9.66` / **`3.57 FAIL`** | `7.14` / `5.91` | `8.62` / `5.75` | `7.38` / `6.48` | `>= 4.5` |
| `on-accent / accent` (Tombol CTA Coral) | `5.06` / **`3.77 FAIL`** | `7.38` / `6.25` | `8.31` / `6.04` | `7.39` / `6.90` | `>= 4.5` |
| `accent-fixed / accent-container` (Badge Coral) | `7.58` / `6.78` | `8.39` / `8.64` | `10.31` / `8.66` | `11.10` / `14.16` | `>= 4.5` |
| `outline-variant / surface-container-low` (Border UI) | **`1.84 FAIL`** / **`1.34 FAIL`** | `3.91` / `3.27` | `3.31` / `3.35` | `3.03` / `3.93` | `>= 3.0` |
| `accent / surface-container-low` (UI Dot Coral) | `8.94` / `3.39` | `6.26` / `5.50` | `7.84` / `5.37` | `5.43` / `5.90` | `>= 3.0` |

Baseline saat ini memiliki **9 pasangan gagal WCAG AA** (1 di Dark, 8 di Light). Ketiga kandidat yang disetel ulang mencatat **0 kegagalan** di Dark maupun Light.

### 6.3 Simulasi Buta Warna (Deuteranopia & Protanopia) dan Risiko Vibrasi (`[MEASURED]`)

Simulasi menggunakan matriks linear sRGB Viénot, Brettel, & Mollon (1999) untuk memeriksa pasangan emerald (`--secondary`) melawan coral (`--accent`):

| Kandidat (Mode) | Simulasi Deuteranopia (`secondary` vs `accent`) | Kontras Deut (`sec` vs `acc` / `acc` vs `bg`) | Simulasi Protanopia (`secondary` vs `accent`) | Kontras Prot (`sec` vs `acc` / `acc` vs `bg`) |
| --- | --- | --- | --- | --- |
| **Kandidat 1 (Dark)** | `#C1BCAD` vs `#BFB068` | `1.15` / `8.13` | `#D1C8A8` vs `#A09568` | `1.79` / `5.74` |
| **Kandidat 1 (Light)** | `#444239` vs `#776B28` | `1.88` / `5.05` | `#4C4737` vs `#564E2B` | `1.11` / `7.92` |
| **Kandidat 2 (Dark)** | `#ACA899` vs `#C6B87B` | `1.20` / `9.49` | `#BBB395` vs `#ABA17B` | `1.23` / `7.25` |
| **Kandidat 2 (Light)** | `#535046` vs `#796D29` | `1.55` / `4.94` | `#5C5743` vs `#59512C` | `1.10` / `7.57` |
| **Kandidat 3 (Dark)** | `#C8C3B3` vs `#C3B573` | `1.17` / `8.33` | `#D8CEAE` vs `#A69C73` | `1.75` / `6.05` |
| **Kandidat 3 (Light)** | `#444239` vs `#6D6332` | `1.67` / `5.68` | `#4C4737` vs `#4F4A35` | `1.04` / `8.30` |

**Temuan Kunci CVD & Vibrasi**:
1. Di seluruh kandidat, kecerahan relatif `--secondary` (`#6ED4AA` / `#5EBE97`) dan `--accent` (`#FF806A` / `#FF917D`) nyaris setara sehingga kontras antara keduanya jatuh ke **`1.03–1.88:1`** pada penglihatan deuteranopia dan protanopia. Artinya, pengunjung dengan CVD merah-hijau tetap dapat membaca kedua warna dengan terang terhadap latar belakang (`acc vs bg >= 4.94:1`), tetapi **tidak dapat membedakan hijau emerald dari coral hanya lewat hue**.
2. **Aturan Penggunaan Wajib**: Jangan pernah menaruh teks coral di atas permukaan emerald jenuh (`#2E7D5B` / `#174D38`) karena menimbulkan chromatic vibration dan gagal kontras. Gunakan coral (`--accent`) eksklusif di atas kanvas gelap (`#071D16`), panel gelap (`#0B2A20`), atau di dalam wadah coral netralnya sendiri (`--accent-container` `#4A1820` / `#FFE5DE`). Setiap sinyal status harus disertai label teks, ikon, atau perbedaan bobot border.

### 6.4 Verifikasi Performa Paint & Proporsi Luas Piksel 60/30/10 (`[MEASURED]`)

- **Pengaruh Paint/TBT**: Baseline `src/styles/motion.css:255` menerapkan multi-layer `box-shadow` saat hover kartu, sementara beberapa tutorial modern memakai orb besar `filter: blur(80px)` atau `backdrop-blur` penuh. Pada Spike A bersih, penghapusan `box-shadow` hover dan pemakaian gradien radial statis dengan variabel precomputed menjaga `4x-CPU TBT` di `210 ms` (turun dari `320–357 ms` baseline) serta `Lighthouse TBT` di `20 ms`.
- **Verifikasi Area Piksel Rendered (`1440x900` dan `390x844`)**:

| Tangkapan Layar | Dominan 60% (Kanvas) | Sekunder 30% (Panel, Border, Mint/Forest Text) | Aksen 10% (Coral / Emerald Highlight) | Netral Teks / Foto |
| --- | --- | --- | --- | --- |
| **Baseline** `1440x900` Dark Hero Fold | `82.39%` | `13.48%` | `0.45%` (emerald) | `3.67%` |
| **Baseline** `1440x900` Light Hero Fold | `90.70%` | `0.41%` | `0.08%` (emerald) | `8.81%` |
| **Spike A (Kandidat 1)** `1440x900` Dark Hero Fold | **`68.12%`** | **`29.21%`** | **`1.56%`** (coral) | `1.11%` |
| **Spike A (Kandidat 1)** `1440x900` Light Hero Fold | **`67.95%`** | **`26.83%`** | **`1.14%`** (coral) | `4.09%` |
| **Spike A (Kandidat 1)** `1440x900` Dark Projects Grid | `44.58%` | `49.51%` | `0.82%` (coral) | `5.08%` |
| **Spike A (Kandidat 1)** `390x844` Dark Hero Fold | `54.45%` | `38.70%` | `4.68%` (coral) | `2.17%` |

**Pilihan Rekomendasi: Kandidat 1 (Midnight Emerald 60/30 + Sunset Coral 10)**. Kandidat 1 mewujudkan identitas warna unik yang diminta owner dengan rasio visual mendekati 60/30/10 (`~56% / ~39% / ~1.5–4.7%` gabungan hero + proyek), mencapai `0` pelanggaran WCAG AA pada dark dan light, serta tetap menjaga kejelasan panel kartu jauh lebih tinggi dibanding Kandidat 2 (terlalu mirip baseline gelap) tanpa risiko kelelahan mata dari hijau pekat di light mode milik Kandidat 3.

## 7. Optimize-vs-Migrate Matrix + Spike Results

### 7.1 Evaluasi Opsi C (TypeScript ke Plain JavaScript): Disanggah Berbasis Bukti

Premis owner untuk "memindahkan semuanya ke JavaScript" **ditolak**. Pemeriksaan terhadap hasil build `dist/_astro/CipherPreview.BWTei7iK.js` membuktikan Vite dan Astro sudah mengompilasi penuh seluruh berkas `.ts`/`.tsx` menjadi plain ES module JavaScript yang ter-minify (`import{i as e}from"./preact.0LJ3gdp1.js"...`).
- **Penghematan bundle dari menghapus TypeScript**: **`0 B`** (`[MEASURED]`).
- **Keuntungan kecepatan LCP/TBT/Lighthouse**: **`0 ms`** dan **`0` poin**.
- **Perbaikan visual**: **`0`** (kode CSS dan HTML yang diterima browser identik).
- **Kerugian nyata**: Hilangnya `strictNullChecks`, pengecekan union `Lang` (`'id' | 'en'`), dan inferensi tipe `ProfileData` dari skema Zod (`src/data/schema.ts`), padahal TypeScript pada proyek ini sudah lolos `npx tsc --noEmit` dengan `exit 0`.

### 7.2 Matriks Keputusan Berbobot (Skala 1–5; Skor Tinggi = Lebih Baik)

| Kriteria | Bobot | A. Astro+Preact Redesign In-Place | B. A + `ClientRouter` & Multi-Page | C. TS -> Plain JS (Stack Sama) | D. Hapus Preact -> Vanilla Astro | E. SvelteKit (`adapter-static`) | F. Next.js Static Export |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Risiko Perf / Lighthouse | 25% | **5** (`97` Mobile, `0` pre-LCP JS) | **2** (`89` Mobile, pre-LCP `5.5 KB`) | **5** (identik baseline) | **5** (hemat `~15 KB` deferred) | **4** (`[ASSUMPTION]` SSR/static ringan) | **1** (`82` Mobile, `4.75s` LCP di PR #10) |
| Visual Ceiling (Seberapa Modern) | 25% | **5** (asimetris, 60/30/10, preview) | **5** (sama + transisi rute) | **1** (mengubah bahasa bukan UI) | **3** (island kompleks mahal ditulis ulang) | **5** (transisi native baik) | **5** (`Motion` penuh, mahal TBT) |
| Biaya Migrasi (Invers) | 15% | **5** (`0` rewrite kerangka) | **3** (`DOMContentLoaded` perlu refactor) | **2** (buang semua tipe & skema) | **2** (tulis ulang 6 island ke DOM manual) | **1** (tulis ulang ~4,000 LOC) | **1** (tulis ulang penuh, sempat gagal symlink) |
| Solo Maintainability | 15% | **5** (single-source + island terisolasi) | **3** (sinkronisasi lifecycle rute + CSS) | **2** (rawan bug runtime i18n/data) | **2** (trap fokus `<dialog>` & FLIP manual) | **4** (satu DSL Svelte) | **4** (ekosistem familiar tapi berat) |
| i18n Fit (`/` + `/en`) | 10% | **5** (Astro i18n + Zod native) | **4** (duplikasi rute per slug) | **4** (hilang validasi tipe `Lang`) | **5** (tetap Astro i18n) | **4** (`[ASSUMPTION]` routing paraglide/manual) | **3** (`output:'export'` perlu setup ekstra) |
| Learning Value & CV Signal | 10% | **4** (kombinasi Islands, WAAPI, A11y) | **4** (plus SPA router) | **1** (nilai negatif di CV engineer) | **3** (vanilla DOM dasar) | **4** (framework sekunder di pasar ID) | **5** (populer, namun CV sudah ada React di Card 3/6) |
| **Total Terbobot (Maks 5.00)** | **100%** | **4.90** | **3.45** | **2.60** | **3.45** | **3.95** | **2.80** |

Hanya **Opsi A** dan **Opsi B** yang lolos filter kertas ke tahap spike worktree (`Opsi C–F` gugur pada biaya migrasi, nilai nol visual, atau kegagalan budget kinerja yang sudah terukur).

### 7.3 Hasil Time-Boxed Spikes (Git Worktree Terisolasi, Dihapus Setelah Selesai)

| Metrik Terukur (`[MEASURED]`) | Baseline (`main`) | Spike A v1 (Dengan `content-visibility` & `container-type`) | Spike A Bersih (Opsi A Final) | Spike B (Opsi B: Opsi A + `<ClientRouter />` + 14 Halaman) |
| --- | --- | --- | --- | --- |
| **Lighthouse Mobile Perf (Median x3)** | `98` (`97, 98, 98`) | `87` (`86, 91, 87`) | **`97`** (`97, 97, 97`) | `89` (`89, 88, 89`, **GAGAL `<95`**) |
| **Lighthouse Mobile A11y / BP / SEO** | `100 / 100 / 100` | `100 / 100 / 100` | **`100 / 100 / 100`** | `100 / 100 / 100` |
| **Lighthouse Mobile FCP / LCP / TBT** | `1660` / `2185` / `11 ms` | `2322` / `2815` / `299 ms` | **`1809` / `2334` / `20 ms`** | `2340` / `2765` / `230 ms` |
| **Lighthouse Mobile CLS** | `0.0023` | `0.0000` | **`0.0008`** | `0.0000` |
| **Lighthouse Desktop (P/A/B/S, LCP)** | `100/100/100/100`, `530 ms` | `100/100/100/100`, `560 ms` | **`100/100/100/100`, `508 ms`** | `100/100/100/100`, `654 ms` |
| **Rute Kasus Studi (`/projects/yolo...`)** | N/A | N/A | N/A | `99`, FCP `1525 ms`, LCP `1675 ms`, TBT `79 ms` |
| **CDP 4x-CPU TBT (Cap `< 250 ms`)** | `320–357 ms` (FAIL) | `415–906 ms` (FAIL) | **`210 ms`** (PASS) | `1,057 ms` (`829 ms` long task) (FAIL) |
| **Script sebelum LCP (`_astro` / Total)** | `0` / `2` | `0` / `2` | **`0` / `2`** | **`1` (`ClientRouter` `5,575 B` gz)** / `3` |
| **Critical JS / Deferred JS / Inline CSS (gz)** | `4,464` / `32,211` / `10,089 B` | `4,464` / `32,192` / `10,438 B` | **`4,464` / `32,192` / `10,354 B`** | `4,464` / `37,767` / `10,801 B` |

## 8. Final Recommendation

**Jalur Terpilih: Opsi A (Desain Ulang In-Place pada Astro 7 + Preact 11 + TypeScript Strict dengan Sistem Warna 60/30/10 Midnight Emerald + Sunset Coral dan Perbaikan `4x-CPU TBT`).**
Rasional: Opsi A menyelesaikan keluhan tampilan jadul di akar masalahnya lewat tata letak hero editorial 2 kolom di atas lipatan, sistem warna 60/30/10 yang lulus seluruh 17 pemeriksaan kontras WCAG AA dark/light, dan kartu proyek terstruktur sambil tetap mempertahankan `0` skrip Astro sebelum LCP, Lighthouse Mobile `97`, Desktop `100`, serta menurunkan `4x-CPU TBT` ke `210 ms`. Mengapa bukan opsi lain: **Opsi B** gagal batas hard Mobile Perf (`89 < 95`) dan menyuntikkan skrip `<ClientRouter />` `5,575 B` gz sebelum LCP yang merusak `DOMContentLoaded` pada `main.js`/`motion.js`; **Opsi C** (TS ke plain JS) membuang type safety dengan penghematan `0 B`; **Opsi D** (hapus Preact) memaksa penulisan ulang 6 pulau interaktif berstandar A11y ke DOM imperatif tanpa manfaat LCP; **Opsi E/F** memerlukan rewrite ribuan baris dengan risiko TBT jauh lebih tinggi (Next.js sudah terbukti di PR #10 menghasilkan Mobile `82` dan LCP `4.75s`).

### Hal yang TIDAK Boleh Dilakukan (Beserta Alasan)
1. **Jangan memindahkan codebase dari TypeScript ke plain JavaScript**: Output produksi di `dist/_astro/*.js` sudah berupa JavaScript murni; langkah ini memberi manfaat `0` pada user dan menghapus jaring pengaman Zod.
2. **Jangan memasang `<ClientRouter />` (`astro:transitions`) pada landing page ber-pulau Preact**: `[MEASURED]` Terbukti menjatuhkan Mobile Perf ke `89`, menambah `5.57 KB` gz JS pre-LCP, dan menaikkan `4x-CPU TBT` ke `1,057 ms`. Jika butuh halaman studi kasus nanti, gunakan MPA CSS `@view-transition { navigation: auto; }`.
3. **Jangan menambahkan `content-visibility: auto` atau `container-type: inline-size` pada section/kartu yang diobservasi `motion.js`**: `[MEASURED]` Memicu lonjakan `Style & Layout` hingga `844 ms` dan menaikkan `motion.js` menjadi `323–336 ms` long task.
4. **Jangan menambahkan orb `filter: blur()` besar, `backdrop-blur` pada `<dialog>`, atau `box-shadow` multi-layer pada `:hover`**: Terbukti menaikkan biaya composite GPU di perangkat low-end; cukup gunakan perubahan `border-color`, `transform`, dan gradien statis.
5. **Jangan mencampur teks coral (`--accent`) langsung di atas latar hijau emerald jenuh**: Simulasi CVD membuktikan kontras kecerahan keduanya hanya `1.03–1.88:1`, menyebabkan teks sulit terbaca bagi penglihatan deuteranopia/protanopia.
6. **Jangan memasang `<input>` secara eager di dalam kartu proyek tersembunyi atau offscreen**: Memicu `styleLayout` berat saat load awal (seperti dicatat di `docs/AGENT.md:186`).

## 9. Atomic Commit Plan

Setiap commit memakai format Conventional Commits, bersifat independen untuk di-revert (`git revert <sha>`), dan mengasumsikan Phase 0 rekonsiliasi sudah selesai.

### 9.1 Urutan Commit Atomik

| # | Commit Message | Perubahan Cakupan | Verification Command | Acceptance Metric |
| --- | --- | --- | --- | --- |
| 1 | `fix(perf): eliminate ProjectModal duplicate catalog and optimize card hover paint` | Hapus 240 baris hardcoded `PROJECT_DETAILS` di `src/islands/ProjectModal.tsx` (pakai penuh prop `catalog`), hapus `box-shadow` hover mahal di `motion.css` | `npm run build && npm run test:motion` | `npm run test:motion` kembali **PASS** (`4x-CPU TBT < 250 ms`), ukuran chunk `ProjectModal` turun >= `3 KB` gz |
| 2 | `chore(assets): prune unused fallback jpgs and duplicate src/fonts` | Hapus `src/fonts/`, optimalkan/kompres `public/project-ai.jpg` (`< 150 KB`) & `public/Kriptografi.jpg` (`< 120 KB`) atau pindahkan ke skrip build | `npm run build && node tests/test-functional.mjs` | Total ukuran `dist/` turun >= `50%` (dari `3.26 MB` ke `< 1.6 MB`), functional test exit `0` |
| 3 | `feat(theme): adopt 60/30/10 Midnight Emerald and Sunset Coral tokens` | Terapkan token Kandidat 1 (Dark `:root` + Light `html.light`) di `src/styles/global.css` dan `src/styles/motion.css`, ganti hardcoded `rgba(52,211,153)` | `npm run build && node tests/test-motion-budgets.mjs` | `Inline CSS` delta `<= +2 KB` gz, kontras WCAG AA Light/Dark `0` error (Lighthouse A11y `100`) |
| 4 | `feat(hero): redesign above-the-fold into asymmetric 2-col layout` | Ubah `Hero.astro` ke grid `lg:grid-cols-12` (identitas + CTA coral `10%` di kiri, snapshot + `HeroFocusConsole` di kanan), aktifkan `font-extrabold` + `tabular-nums`, lokalize `alt` potret | `npm run build && node tests/test-functional.mjs && node tests/test-content-parity.mjs` | Pada `1440x900`, seluruh `HeroFocusConsole` masuk di atas lipatan (`bottom < 900 px`), parity & functional exit `0` |
| 5 | `feat(projects): refine bento card rhythm, coral flagship bar, and authentic media framing` | Samakan tinggi kartu sejajar di `Projects.astro`, tambah aksen coral atas pada kartu flagship, rapikan `.filter-indicator-pill` init di `ProjectFilter.tsx`, lokalize `YoloDemo.tsx` ARIA/`alt` | `npm run build && node tests/test-functional.mjs && node tests/test-content-parity.mjs` | `0` teks Inggris bocor pada `/`, `test-functional` & `test-content-parity` exit `0` |
| 6 | `fix(a11y): enlarge sub-44px interactive targets in Navbar and Projects` | Perluas padding/area sentuh tombol switcher `ID|EN` (`Navbar.astro`) dan trigger pojok kartu proyek ke minimal `44x44 px` (atau `>= 24x24 px` target + padding aman) | `npm run build && node scripts/run-quality-gate.mjs` | Lighthouse Mobile Perf `>= 95`, A11y/BP/SEO = `100`, Console errors `0` |
| 7 | `chore(deps): run targeted audit fix for astro and dev tooling` | Update `astro` ke `^7.4.13+` (`npm audit fix`) dan tambahkan `lint` / `typecheck` scripts tanpa menambah dependensi runtime baru | `npm ci && npm run build && npx tsc --noEmit && npm audit` | `0` kerentanan High/Critical di runtime build, `tsc` & `build` exit `0` |
| 8 | `docs: sync ARCHITECTURE, AGENT, and budget baselines with v2 redesign` | Perbarui jumlah pulau (`6`), status cabang, dan tabel budget terbaru di `docs/ARCHITECTURE.md` & `docs/AGENT.md` | `git diff --check && npm run test:motion` | Seluruh dokumentasi cocok 100% dengan kode & angka terukur |

### 9.2 Tiered Performance Budget (Diperbarui)

| Tier | Batas Keras | Baseline Aktual (`main`) | Target Setelah Redesign (Opsi A) |
| --- | --- | --- | --- |
| **Critical JS (`main.js` + `motion.js`)** | `<= 7,536 B` gz (`+3 KB` ceiling) | `4,464 B` gz (`afterLcp: false`) | `<= 4,500 B` gz (`+0 B` target) |
| **Pre-LCP Astro/Preact Chunks** | **`0` chunk** (`afterLcp` wajib) | `0` chunk (`9` eager >= `496 ms`) | **`0` chunk** |
| **Deferred JS Total (`dist/_astro/*.js`)** | `<= 45,000 B` gz (turun dari `50,505 B` cap) | `32,211 B` gz | `<= 29,000 B` gz (setelah prune `ProjectModal`) |
| **Inline CSS (`<style>` di HTML)** | `<= 14,862 B` gz (`<= +4 KB` vs `aa90c9b`) | `10,089 B` gz | `<= 11,500 B` gz (`10,354 B` di Spike A) |
| **Total `dist/` Size** | `<= 1.6 MB` raw (pangkas JPG raksasa) | `3.26 MB` raw | `<= 1.4 MB` raw |
| **Lighthouse Mobile / Desktop** | Perf `>= 95`, A11y/BP/SEO `= 100`, CLS `<= 0.05` | `98` / `100`, CLS `0.0023` | `>= 97` / `100`, CLS `<= 0.005` |
| **4x-CPU CDP TBT (`test:motion`)** | `< 250 ms` (tripwire `> 200 ms`) | **`320–357 ms` (RED)** | **`<= 210 ms` (GREEN)** |

## 10. Safe-Merge Plan and Rollback

1. **Aturan Cabang & Isolasi Kerja**:
   - Lakukan seluruh commit di atas pada cabang fitur baru (`feat/visual-redesign-v2`) yang bercabang dari `main` terkini setelah Phase 0 rekonsiliasi. Jangan pernah melakukan commit langsung ke `main`.
2. **Kebijakan PR & Quality Gates**:
   - Bagi menjadi maksimum 2 PR logis: **PR-1** (Stabilisasi `fix(perf)`, `chore(assets)`, `chore(deps)`) dan **PR-2** (Redesign Visual `feat(theme)`, `feat(hero)`, `feat(projects)`, `fix(a11y)`, `docs`).
   - Kebijakan merge: **Squash-and-merge** ke `main` untuk menjaga riwayat `main` linear dan mudah di-revert per PR, atau **Merge commit (`--no-ff`)** hanya jika urutan 8 commit atomik ingin dipertahankan di `main` (pilih satu secara konsisten; rekomendasi: **Merge commit dari branch yang sudah rapi atomik** agar setiap langkah 1–8 tetap bisa di-`git revert` satu per satu).
   - Gate wajib sebelum tombol Merge ditekan (semua harus `exit 0` / lulus): `npm ci`, `npm run build`, `npx tsc --noEmit`, `node tests/test-functional.mjs`, `node tests/test-content-parity.mjs`, `npm run test:motion` (`4x-CPU TBT < 250 ms`), `node scripts/run-quality-gate.mjs` (Mobile Perf `>= 95`, A11y/BP/SEO `= 100`), dan `npm audit` (tidak menambah kerentanan High/Critical).
3. **Preview & Rollback Tag**:
   - Verifikasi Vercel Preview Deployment URL dari PR pada `390x844` dan `1440x900` (Dark + Light, `/` + `/en`) sebelum merge.
   - Pastikan tag `pre-redesign-20261204` sudah ter-push ke `origin` sebelum merge PR-1. Jika terjadi regresi di produksi, eksekusi `git revert -m 1 <merge-commit-sha>` atau reset cabang darurat ke tag `pre-redesign-20261204` dan redeploy Vercel.
4. **Verifikasi Pasca-Merge**:
   - Cek production URL `https://myportfolio-zeta-peach-42.vercel.app/` dan `/en`, jalankan ulang Lighthouse mobile terhadap URL produksi, serta pastikan hash commit Vercel deployment sama persis dengan `git rev-parse origin/main`.

## 11. Risks and What Was NOT Verified

| Risiko / Item | Dampak & Status | Mitigasi |
| --- | --- | --- |
| **Kompatibilitas Safari & Firefox** `[UNVERIFIED]` | `@starting-style`, `transition-behavior: allow-discrete`, `animation-timeline: scroll()/view()`, `:has()`, dan `document.startViewTransition` hanya teruji di Chromium. | Pertahankan fallback IntersectionObserver di `public/js/motion.js` dan tes manual pada Firefox + Safari/WebKit (atau BrowserStack/Playwright WebKit) sebelum rilis final. |
| **Performa Sentuh di Perangkat Fisik Low-End** `[UNVERIFIED]` | Simulasi `4x-CPU` Chrome desktop hanya memproyeksikan pelambatan CPU, bukan latensi memori/GPU ponsel kelas pemula. | Uji langsung URL Vercel Preview di ponsel Android nyata dan pantau TBT `< 200 ms`. |
| **Baseline `npm run test:motion` Sudah Merah di `main`** `[MEASURED]` | `4x-CPU TBT` tercatat `320–357 ms` (`> 250 ms`) di `main` karena `ProjectModal` membawa data ganda `240+` baris dan hover shadow berat. | Jalankan PR-1 (`fix(perf)`) lebih dulu untuk memulihkan gate hijau sebelum menambah token/layout baru. |
| **Foto YOLO Saat Ini Simulasi CSS** `[MEASURED]` | `src/islands/YoloDemo.tsx:75` masih menampilkan dua lapis foto `/project-ai.jpg` yang sama dengan CSS filter (`saturate-50`), berisiko menurunkan kredibilitas teknis di mata rekruter AI. | Minta owner menyediakan gambar asli raw input vs hasil bounding-box inferensi YOLO (di luar tugas coding otomatis). |
| **Header Keamanan & Tautan Eksternal Live** `[UNVERIFIED]` | Live `vercel.json` di produksi tidak di-fetch (CSP/HSTS belum terpasang), 3 dari 6 proyek tidak memiliki repo GitHub publik, dan ketersediaan URL demo (`sibarista`, `partsbin`, dll.) belum dicek via HTTP. | Audit header HTTP live dan tambahkan `Strict-Transport-Security` / `Permissions-Policy` bersama owner setelah masalah inline `onclick` dibereskan. |

## 12. Questions for the Owner

1. Apakah Anda memiliki pasangan gambar asli **raw input vs hasil bounding-box YOLO** (bukan kolase grid saat ini) untuk mengganti simulasi filter CSS di `YoloDemo.tsx`?
2. Untuk 3 proyek tanpa repositori publik (`YOLO`, `SIBARISTA`, `Expense Tracker`), apakah memang harus tetap tertutup (NDA/privat) atau ada potongan arsitektur/kode publik yang boleh ditautkan?
3. Pada palet 60/30/10, apakah Anda memilih **Kandidat 1 (Midnight Emerald `#071D16` penuh di latar)** sebagai arah utama, atau lebih nyaman dengan **Kandidat 2 (Deep Pine Obsidian `#0A1310` yang lebih netral)**?
4. Apakah Anda setuju mengganti halaman single-page dengan tombol "Read Full Case Study" menuju **multi-page statis + CSS `@view-transition`** pada fase terpisah setelah redesign visual Opsi A rilis, atau tetap mempertahankan `<dialog>` modal saja?
5. Apakah stash lama `stash@{0}` di branch `migration/astro-preact` (hanya berisi perubahan `.gitignore`) boleh dihapus permanen saat pembersihan Phase 0?
