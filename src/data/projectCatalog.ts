import { projects, getLocalized, type Lang } from './profile';
import type { ProjectRoom } from './schema';

export interface ProjectReleaseMeta {
  version: string;
  os: string;
  size: string;
}

export interface ProjectCatalogItem {
  id: string;
  triggerId: string;
  room: ProjectRoom;
  flagship: boolean;
  title: string;
  badge: string;
  category: string;
  impact: string;
  description: string;
  techStack: string[];
  metrics: string;
  highlights: string[];
  modalHighlights: string[];
  archFlow: string[];
  image: string | null;
  imageAlt: string;
  imageOrientation: 'landscape' | 'portrait';
  demoUrl: string | null;
  todoUrl: string | null;
  repoUrl: string | null;
  releaseUrl: string | null;
  releaseMeta: ProjectReleaseMeta | null;
}

const SPECS_MAP: Record<
  string,
  {
    metrics: { id: string; en: string };
    highlights: { id: string[]; en: string[] };
    modalHighlights: { id: string[]; en: string[] };
  }
> = {
  rgraph: {
    metrics: {
      id: '100% client-side • First Load JS route / turun 40,3% (243 kB -> 145 kB), ranking 70/30 semantik-leksikal',
      en: '100% client-side • Route / First Load JS cut 40.3% (243 kB -> 145 kB), 70/30 semantic-lexical ranking'
    },
    highlights: {
      id: [
        'Zero-upload privacy: ekstraksi PDF via pdf.worker.min.mjs lokal, chunking teks, & simpan permanen di IndexedDB (Dexie)',
        'Hybrid ranking 70% cosine similarity (all-MiniLM-L6-v2 ONNX Web Worker) + 30% skor leksikal dengan fallback offline otomatis',
        'Validasi magic bytes %PDF-, ekspor sitasi 1-klik (APA, IEEE, MLA), & unit test regresi di Vitest'
      ],
      en: [
        'Zero-upload privacy: local pdf.worker.min.mjs extraction, text chunking, & persistent IndexedDB storage (Dexie)',
        '70% semantic cosine similarity (all-MiniLM-L6-v2 ONNX Web Worker) + 30% lexical scoring with automatic offline fallback',
        '%PDF- magic-byte validation, 1-click citation export (APA, IEEE, MLA), & Vitest regression suite'
      ]
    },
    modalHighlights: {
      id: [
        'Zero-upload privacy: browser mengekstrak teks PDF memakai pdf.worker.min.mjs lokal, memecahnya menjadi chunk, dan menyimpan indeks permanen di IndexedDB (Dexie) tanpa pengiriman file ke server',
        'Hybrid ranking adaptif: menggabungkan 70% semantic cosine similarity dari model ONNX all-MiniLM-L6-v2 (Transformers.js/WASM di Web Worker) dan 30% lexical scoring, lalu turun otomatis ke mode leksikal saat offline atau model belum siap',
        'Optimasi bundle produksi: dynamic import pdfjs-dist memangkas First Load JS pada route / sebesar 40,3% (dari 243 kB menjadi 145 kB)',
        'Keandalan & alur riset: validasi header magic bytes %PDF-, ekspor sitasi 1-klik format APA, IEEE, dan MLA, serta unit test regresi menggunakan Vitest'
      ],
      en: [
        'Zero-upload privacy: extracts PDF pages via local pdf.worker.min.mjs, chunks text, and persists indexes in IndexedDB (Dexie) without sending files to a server',
        'Adaptive hybrid ranking: blends 70% semantic cosine similarity from all-MiniLM-L6-v2 ONNX embeddings (Transformers.js/WASM in a Web Worker) with 30% lexical scoring, falling back to lexical search offline or while the model loads',
        'Production bundle optimization: dynamically importing pdfjs-dist cuts Route / First Load JS by 40.3% (243 kB to 145 kB)',
        'Reliability & research workflow: validates %PDF- magic bytes on ingest, exports 1-click citations in APA, IEEE, and MLA formats, and guards regressions with Vitest unit tests'
      ]
    }
  },
  yolo: {
    metrics: {
      id: '>90% evaluasi pada eksperimen, regresi bounding box multi-kelas',
      en: '>90% evaluation in experiments, multi-class bounding box regression'
    },
    highlights: {
      id: ['Arsitektur deep learning CNN dengan transfer learning', 'Pipeline pra-pemrosesan data, pelabelan, & augmentasi citra'],
      en: ['CNN deep learning architecture with transfer learning', 'Dataset preprocessing, labeling, & image augmentation pipeline']
    },
    modalHighlights: {
      id: [
        'Implementasi arsitektur deep learning CNN dengan transfer learning',
        'Pipeline pra-pemrosesan data, pelabelan, dan augmentasi citra',
        'Evaluasi model dengan presisi tinggi (>90%) pada beragam kondisi',
        'Optimasi latensi inferensi untuk pemrosesan visual real-time'
      ],
      en: [
        'CNN deep learning architecture implementation with transfer learning',
        'Dataset preprocessing, labeling, and image augmentation pipeline',
        'High-accuracy model evaluation (>90%) across diverse test scenarios',
        'Inference latency optimization for real-time visual processing'
      ]
    }
  },
  sibarista: {
    metrics: {
      id: 'Portal produksi aktif di Vercel dengan basis data serverless Neon',
      en: 'Production portal active on Vercel with Neon serverless database'
    },
    highlights: {
      id: ['Role-Based Access Control (RBAC) dengan JWT', 'Migrasi skema & relasi Prisma ORM + Cloudinary SDK'],
      en: ['Role-Based Access Control (RBAC) with JWT', 'Prisma ORM relational schema + Cloudinary SDK uploads']
    },
    modalHighlights: {
      id: [
        'Role-Based Access Control (RBAC) dengan JSON Web Token (JWT)',
        'Migrasi skema basis data dan relasi menggunakan Prisma ORM',
        'UploadService media terintegrasi dengan Cloudinary SDK',
        'Public REST API dengan paginasi dan validasi DTO'
      ],
      en: [
        'Role-Based Access Control (RBAC) with secure JSON Web Tokens',
        'Database schema migration and relational queries with Prisma ORM',
        'Media asset upload pipeline integrated with Cloudinary SDK',
        'Public REST API endpoints with pagination, filtering, and DTO validation'
      ]
    }
  },
  kriptografi: {
    metrics: {
      id: 'Validasi determinan & invers modular K⁻¹ mod 26, riwayat sesi & JSON I/O',
      en: 'Modular inverse K⁻¹ mod 26 validation, searchable history & JSON I/O'
    },
    highlights: {
      id: ['5 cipher: Hill 2×2, Vigenère, Playfair, Affine, Caesar', 'Ekspor/impor JSON riwayat sesi via drag & drop'],
      en: ['5 ciphers: Hill 2×2, Vigenère, Playfair, Affine, Caesar', 'JSON session history export/import via drag-and-drop']
    },
    modalHighlights: {
      id: [
        'Enkripsi dan dekripsi 5 cipher: Hill 2×2, Vigenère, Playfair, Affine, Caesar',
        'Validasi otomatis determinan dan perhitungan invers modular matriks kunci Hill',
        'Riwayat sesi interaktif: filter, pencarian, salin, muat ulang, dan hapus',
        'Fitur ekspor riwayat ke file JSON dan impor data lewat drag & drop'
      ],
      en: [
        'Encryption and decryption for 5 ciphers: Hill 2×2, Vigenère, Playfair, Affine, Caesar',
        'Automated determinant check and modular inverse K⁻¹ matrix calculation for Hill 2×2',
        'Interactive session history: search, filter, copy, reload, and delete',
        'Export history to JSON file and import via drag-and-drop'
      ]
    }
  },
  portfolio: {
    metrics: {
      id: 'Lighthouse Mobile A11y/BP/SEO 100 • strict hash-pinned CSP • budget motion terkontrol',
      en: 'Mobile Lighthouse A11y/BP/SEO 100 • strict hash-pinned CSP • tiered motion budgets'
    },
    highlights: {
      id: ['Astro 7 SSG bilingual (ID/EN) + validasi Zod build-time', 'Three Architectural Doors vanilla TS & hash-pinned CSP'],
      en: ['Bilingual Astro 7 SSG (ID/EN) + build-time Zod validation', 'Vanilla TS Three Architectural Doors & hash-pinned CSP']
    },
    modalHighlights: {
      id: [
        'Arsitektur Astro 7 static bilingual (/ dan /en) dengan validasi skema Zod build-time di src/data/schema.ts',
        'Switcher Three Architectural Doors berbasis vanilla TS + WAAPI compositor-only yang dimuat lazy setelah LCP',
        'Strict hash-pinned HTTP Content-Security-Policy (4 hash SHA-256) tanpa inline on*= handler',
        'Skor Lighthouse Mobile A11y/BP/SEO 100 dan dukungan penuh mode reduced-motion / No-JS'
      ],
      en: [
        'Bilingual Astro 7 static architecture (/ and /en) with build-time Zod validation in src/data/schema.ts',
        'Vanilla TS Three Architectural Doors switcher with compositor-only WAAPI loaded lazily after LCP',
        'Strict hash-pinned HTTP Content-Security-Policy (4 SHA-256 hashes) with zero inline on*= handlers',
        'Mobile Lighthouse A11y/BP/SEO 100 scores with full reduced-motion and No-JS fallback support'
      ]
    }
  },
  oplan: {
    metrics: {
      id: 'Daftar tugas Today/Upcoming responsif dengan antarmuka web modern',
      en: 'Responsive Today/Upcoming task scheduling in a modern web UI'
    },
    highlights: {
      id: ['Tampilan jadwal Today & Upcoming yang ringkas dan mobile-friendly', 'Evolusi alur otomatisasi Python ke antarmuka web responsif'],
      en: ['Compact, mobile-friendly Today & Upcoming schedule views', 'Evolved from Python automation workflows into a responsive web UI']
    },
    modalHighlights: {
      id: [
        'Pengelompokan tugas harian Today dan Upcoming dengan penanda waktu yang jelas',
        'Konversi fungsionalitas logika otomatisasi Python ke antarmuka web responsif',
        'Antarmuka gelap kontras tinggi yang nyaman digunakan pada layar mobile',
        'Struktur komponen modular menggunakan JavaScript, React/Next.js, dan Tailwind CSS'
      ],
      en: [
        'Today and Upcoming daily task grouping with clear scheduling timestamps',
        'Conversion of Python automation logic into a responsive web interface',
        'High-contrast dark interface tailored for mobile daily planning',
        'Modular component structure built with JavaScript, React/Next.js, and Tailwind CSS'
      ]
    }
  },
  'expense-tracker': {
    metrics: {
      id: 'Pembukuan terstruktur, kalkulasi saldo dan anggaran otomatis',
      en: 'Structured ledger bookkeeping, automated balance and budget calculations'
    },
    highlights: {
      id: ['Kategorisasi otomatis & ekspor ke format tabel terstruktur', 'Ringkasan analitik visual untuk evaluasi anggaran berkala'],
      en: ['Automated categorization & tabular format export', 'Visual summary analytics for periodic budget tracking']
    },
    modalHighlights: {
      id: [
        'Algoritma kategorisasi otomatis untuk pencatatan pengeluaran',
        'Parsing data dan ekspor ke format tabel data terstruktur',
        'Ringkasan analitik visual untuk evaluasi anggaran berkala',
        'Antarmuka bersih dan responsif untuk input transaksi cepat'
      ],
      en: [
        'Automated categorization algorithm for tracking expenses',
        'Data parsing and export to structured tabular formats',
        'Visual summary analytics for periodic budget tracking',
        'Clean responsive user interface for quick transaction inputs'
      ]
    }
  },
  partsbin: {
    metrics: {
      id: 'Kalkulasi kesiapan rakit BOM live, deteksi stok menipis, & dukungan Workbox PWA',
      en: 'Live BOM build readiness calculation, low-stock alerts, & Workbox PWA support'
    },
    highlights: {
      id: ['Pencarian nama/laci (Bin), filter 7 kategori, kontrol stok cepat', 'Kalkulator BOM live, daftar defisit belanja & ekspor PDF'],
      en: ['Name/bin drawer search, 7-category filtering, quick stock controls', 'Live BOM calculator, shortage shopping list & PDF export']
    },
    modalHighlights: {
      id: [
        'Katalog komponen elektronika dengan pencarian nama/laci (Bin), filter 7 kategori, dan kontrol stok cepat',
        'Kalkulator Bill of Materials (BOM) live untuk menghitung persentase kesiapan rakit, total biaya, dan defisit stok',
        'Dukungan Progressive Web App (Workbox PWA) dengan penyimpanan draf formulir lokal serta tema gelap/terang',
        'Ekspor dokumen PDF langsung, pelacakan status pengerjaan proyek, dan daftar belanja kekurangan komponen'
      ],
      en: [
        'Electronics component catalog with name/bin drawer search, 7-category filtering, and quick stock controls',
        'Live Bill of Materials (BOM) calculator computing build readiness percentage, total cost, and stock deficits',
        'Progressive Web App (Workbox PWA) support with local form draft persistence and dark/light theme',
        'Direct PDF document export, physical project progress tracking, and automated shopping deficit lists'
      ]
    }
  },
  unduhin: {
    metrics: {
      id: '100% lokal (0 telemetry/iklan/cookie) • NSIS zero-bundling SHA-256 • 4 panel: Media, Gambar/PDF, & Dokumen Pure Rust',
      en: '100% local (zero telemetry/ads/cookies) • Zero-bundling NSIS SHA-256 • 4 panels: Media, Image/PDF, & Pure Rust Docs'
    },
    highlights: {
      id: [
        'Installer NSIS zero-bundling: lazy download yt-dlp, Deno, & FFmpeg LGPL Shared terverifikasi SHA-256 tanpa telemetry, iklan, atau ekstraksi cookie',
        'Unduh YouTube strict HTTPS (isolasi Windows Job Object) & konversi media 2 arah dengan inspeksi ffprobe nyata, auto stream-copy, dan validasi format ganda',
        'Gambar & PDF 2 arah offline (Rust image/pdf-writer + worker pdfjs-dist lokal 0 network request) serta gabung/potong PDF, DOCX, XLSX Pure Rust + System Bridge 0 MB'
      ],
      en: [
        'Zero-bundling NSIS installer: SHA-256 verified lazy downloads for yt-dlp, Deno, & FFmpeg LGPL Shared with zero telemetry, ads, or cookie extraction',
        'Strict HTTPS YouTube downloads (Windows Job Object isolation) & two-way media conversion with real ffprobe inspection, auto stream-copy, and dual-format validation',
        'Offline two-way Image & PDF (Rust image/pdf-writer + local pdfjs-dist worker, 0 network requests) plus Pure Rust PDF/DOCX/XLSX merge/split & 0 MB System Bridge'
      ]
    },
    modalHighlights: {
      id: [
        'Zero-Bundling Lazy Engine & privasi lokal: Tauri v2 (Rust + React 19, TypeScript, Vite) dengan installer NSIS ringan yang mengunduh yt-dlp, Deno, dan FFmpeg LGPL Shared secara lazy berverifikasi SHA-256 tanpa telemetry, iklan, maupun ekstraksi cookie browser',
        'Panel Unduh URL & Konversi Media 2 Arah: unduhan YouTube strict HTTPS dengan isolasi pohon proses Windows Job Object, serta konversi video/audio berbasis inspeksi stream ffprobe nyata, remux stream-copy otomatis, dan validasi format ganda',
        'Panel Gambar & PDF 2 Arah Offline: konversi Gambar → Gambar/PDF via Pure Rust (image + pdf-writer) dan PDF → Gambar melalui worker pdfjs-dist lokal dengan 0 network request dalam UI 2-kolom Warm Cream',
        'Panel Gabung & Potong Dokumen Offline: pemrosesan PDF, DOCX, dan XLSX 100% Pure Rust (lopdf, quick-xml, calamine, rust_xlsxwriter) tanpa instalasi Office/LibreOffice, ditambah opsional System Bridge 0 MB PDF ↔ DOCX (LibreOffice / MS Word COM)'
      ],
      en: [
        'Zero-Bundling Lazy Engine & local privacy: Tauri v2 (Rust + React 19, TypeScript, Vite) ships a lightweight NSIS installer that performs SHA-256 verified lazy downloads of yt-dlp, Deno, and FFmpeg LGPL Shared with zero telemetry, zero ads, and zero browser cookie extraction',
        'URL Download & Two-Way Media Panels: strict HTTPS YouTube downloads with Windows Job Object process-tree isolation, plus two-way media conversion using real ffprobe stream inspection, automatic stream-copy remuxing, and dual-format validation',
        'Offline Two-Way Image & PDF Panel: Image → Image/PDF conversion in Pure Rust (image + pdf-writer) and PDF → Image rendering via a local pdfjs-dist worker with 0 network requests inside a Warm Cream 2-column UI',
        'Offline Document Merge & Split Panel: 100% Pure Rust processing for PDF, DOCX, and XLSX (lopdf, quick-xml, calamine, rust_xlsxwriter) without Office or LibreOffice, paired with an optional 0 MB PDF ↔ DOCX System Bridge (LibreOffice / MS Word COM)'
      ]
    }
  },
  cutroom: {
    metrics: {
      id: 'Open-Source MIT • 100% lokal (Rp0), installer inti NSIS < 15 MB, selisih overlay 0 px & tanpa telemetry',
      en: 'Open-Source MIT • 100% local (Rp0), < 15 MB core NSIS installer, 0 px overlay drift & zero telemetry'
    },
    highlights: {
      id: [
        'Thin UI + Pure Rust Core (cutroom-core): pemrosesan piksel, ICC->sRGB (moxcms), zero-copy crop, & batas memori adaptif (sysinfo) di Rust native',
        'Cross-Language Golden Vector: shared/golden-vectors/grid.json diuji serentak via cargo test (proptest) & vitest (selisih 0 px)',
        'Modular AI Pack & Zero Telemetry: installer NSIS < 15 MB, AI pack DirectML/CPU terpisah (Range resume + SHA-256), ORT_DISABLE_TELEMETRY=1 & CSP connect-src \'none\''
      ],
      en: [
        'Thin UI + Pure Rust Core (cutroom-core): pixel processing, ICC->sRGB (moxcms), zero-copy slicing, & adaptive memory caps (sysinfo) in native Rust',
        'Cross-Language Golden Vector: shared/golden-vectors/grid.json verified concurrently via cargo test (proptest) & vitest (0 px drift)',
        'Modular AI Pack & Zero Telemetry: < 15 MB NSIS installer, opt-in DirectML/CPU AI pack (Range resume + SHA-256), ORT_DISABLE_TELEMETRY=1 & CSP connect-src \'none\''
      ]
    },
    modalHighlights: {
      id: [
        'Thin UI + Pure Rust Core (cutroom-core): UI React/TS tipis hanya merender kanvas dan overlay; seluruh pemrosesan piksel, konversi profil warna ICC ke sRGB (moxcms), pemotongan zero-copy, dan batas memori adaptif (sysinfo) berjalan di Rust native',
        'Cross-Language Golden Vector: kontrak uji shared/golden-vectors/grid.json diverifikasi serentak oleh cargo test (proptest) dan vitest untuk menjamin selisih 0 px antara garis overlay UI dan potongan piksel Rust',
        'Modular AI Pack & Zero Telemetry: installer inti NSIS tetap ringan (< 15 MB) karena runtime ONNX DirectML x64 dan model (isnet-general-use, u2netp, modnet_fp16) diunduh terpisah atas konfirmasi pengguna dengan HTTP Range resume & pin SHA-256',
        'Privasi keras tanpa telemetry: ORT_DISABLE_TELEMETRY=1 dan WebView2 CSP connect-src \'none\' untuk alur kerja 100% lokal (Open-Source MIT, Rp0)'
      ],
      en: [
        'Thin UI + Pure Rust Core (cutroom-core): thin React/TS UI renders only canvas and overlays; all pixel processing, ICC-to-sRGB color conversion (moxcms), zero-copy slicing, and adaptive memory limits (sysinfo) run in native Rust',
        'Cross-Language Golden Vector: shared/golden-vectors/grid.json contract verified concurrently by cargo test (proptest) and vitest to guarantee 0 px drift between UI overlay guides and Rust pixel slices',
        'Modular AI Pack & Zero Telemetry: core NSIS installer stays lightweight (< 15 MB) by downloading the x64 ONNX DirectML runtime and models (isnet-general-use, u2netp, modnet_fp16) separately on user consent with HTTP Range resume & SHA-256 pinning',
        'Hard zero-telemetry posture: ORT_DISABLE_TELEMETRY=1 and WebView2 CSP connect-src \'none\' for a 100% local workflow (Open-Source MIT, Rp0)'
      ]
    }
  },
  robi: {
    metrics: {
      id: 'Open-Source MIT • 0,0% idle CPU (GetMessageW), zero browser engine/tokio, 6 modul + HUD/lirik + Robi Link LAN E2EE',
      en: 'Open-Source MIT • 0.0% idle CPU (GetMessageW), zero browser engine/tokio, 6 modules + HUD/lyrics + E2EE Robi Link LAN'
    },
    highlights: {
      id: [
        'Pure Rust Win32, Direct2D, DirectWrite, DirectComposition, & WinHTTP (0,0% idle CPU via blocking GetMessageW) + Kotlin Android Companion tanpa Compose/WebView',
        '6 modul utilitas (Pomodoro, PDH + Top 5 proses, Quick Controls, Kurs desimal eksak, AI Gemini DPAPI/Ollama, 5-slot Notes + AI Summarize) + GamingHud & lirik SMTC/LRCLIB',
        'Robi Link LAN lokal (RFC 1918, off secara default): E2EE ChaCha20-Poly1305 + HKDF-SHA256, QR ephemeral 120 dtk, DPAPI/Keystore, clipboard sync, & streaming file 64 KB SHA-256'
      ],
      en: [
        'Pure Rust Win32, Direct2D, DirectWrite, DirectComposition, & WinHTTP (0.0% idle CPU via blocking GetMessageW) + native Kotlin Android Companion with zero Compose/WebView',
        '6 utility modules (Pomodoro, PDH + Top 5 processes, Quick Controls, exact-decimal FX, Gemini DPAPI/Ollama AI, 5-slot Notes + AI Summarize) + GamingHud & SMTC/LRCLIB lyrics',
        'Opt-in local LAN Robi Link (RFC 1918): ChaCha20-Poly1305 + HKDF-SHA256 E2EE, 120s ephemeral QR pairing, DPAPI/Keystore secrets, clipboard sync, & 64 KB SHA-256 file streaming'
      ]
    },
    modalHighlights: {
      id: [
        'Fondasi zero-bloat lintas platform: desktop Windows Pure Rust (Win32, Direct2D, DirectWrite, DirectComposition, WinHTTP) tanpa browser engine maupun tokio dengan 0,0% idle CPU via blocking GetMessageW, dipasangkan dengan Kotlin Android Companion (minSdk 29–targetSdk 35, tanpa Compose/WebView)',
        '6 modul utilitas inti: Pomodoro, Hardware Monitor PDH (GPU/CPU/RAM + Top 5 proses), Quick Controls & Brightness (WMI/DDC-CI, Core Audio, WinRT Radios), Currency Converter desimal eksak, AI & Translate (Gemini DPAPI / Ollama lokal), serta 5-slot Notes + AI Summarize',
        'Overlay real-time: GamingHud click-through dengan intipan notifikasi toast via UserNotificationListener serta pil Synced Lyrics melalui WinRT SMTC + LRCLIB dengan cache lokal 50 lagu',
        'Robi Link (LAN lokal Rp0, off secara default): filter RFC 1918 dengan 0,0% idle CPU saat nonaktif, enkripsi E2EE ChaCha20-Poly1305 + kunci per-sesi HKDF-SHA256, pairing QR ephemeral 120 detik, penyimpanan rahasia Windows DPAPI & Android Keystore, sinkronisasi clipboard dua arah (eksklusi password manager), dan transfer file streaming chunk 64 KB langsung ke disk terverifikasi SHA-256'
      ],
      en: [
        'Cross-platform zero-bloat core: Pure Rust Windows shell (Win32, Direct2D, DirectWrite, DirectComposition, WinHTTP) without browser engines or tokio, holding 0.0% idle CPU via blocking GetMessageW, paired with a native Kotlin Android Companion (minSdk 29–targetSdk 35, zero Compose/WebView)',
        '6 core utility modules: Pomodoro, PDH Hardware Monitor (GPU/CPU/RAM + Top 5 processes), Quick Controls & Brightness (WMI/DDC-CI, Core Audio, WinRT Radios), exact-decimal Currency Converter, AI & Translate (DPAPI-encrypted Gemini / local Ollama), and 5-slot Notes + AI Summarize',
        'Real-time overlays: click-through GamingHud with toast notification peek via UserNotificationListener, plus a Synced Lyrics pill driven by WinRT SMTC + LRCLIB with a 50-track local cache',
        'Robi Link (zero-cloud local LAN, off by default): RFC 1918 filtering with 0.0% idle CPU when disabled, ChaCha20-Poly1305 E2EE + HKDF-SHA256 per-session keys, 120s ephemeral QR pairing, Windows DPAPI & Android Keystore secret storage, bidirectional clipboard sync (excluding password managers), and SHA-256 verified 64 KB chunked streaming file transfers directly to disk'
      ]
    }
  }
};

const TRIGGER_MAP: Record<string, string> = {
  'rgraph': 'rgraph',
  'yolo-object-detection': 'yolo',
  'sibarista-tourism-system': 'sibarista',
  'kriptografi-klasik-security': 'kriptografi',
  'robertus-portfolio': 'portfolio',
  'oplan': 'oplan',
  'expense-tracker-automation': 'expense-tracker',
  'partsbin-inventory-bom': 'partsbin',
  'unduhin': 'unduhin',
  'cutroom': 'cutroom',
  'robi': 'robi'
};

const ARCH_FLOW_MAP: Record<string, (lang: Lang) => string[]> = {
  rgraph: () => ['Local PDF.js Worker', 'Dexie (IndexedDB)', 'ONNX Web Worker (MiniLM)', '70/30 Hybrid Rank'],
  sibarista: () => ['Public API', 'NestJS + JWT & RBAC', 'Prisma ORM', 'PostgreSQL (Neon) + Cloudinary'],
  portfolio: () => ['profile.json + Zod', 'Astro 7 SSG', 'Preact Islands', 'Tailwind CSS'],
  oplan: (lang) => ['Python Logic', 'React/Next.js UI', lang === 'id' ? 'Jadwal Today/Upcoming' : 'Today/Upcoming Views', 'Tailwind CSS'],
  'expense-tracker': (lang) => ['Python', 'Data Management', lang === 'id' ? 'Kalkulasi Anggaran' : 'Budget Calculations'],
  partsbin: (lang) => [lang === 'id' ? 'Katalog & Laci (Bin)' : 'Catalog & Bins', 'BOM Calculator', 'Supabase PG', 'Workbox PWA'],
  unduhin: () => [
    'Tauri v2 + React 19 (Warm Cream)',
    'Lazy Engine (yt-dlp/Deno/FFmpeg)',
    'Pure Rust Media & Doc Core',
    'Local Output + 0 MB Bridge'
  ],
  cutroom: () => [
    'Input Image',
    'Rust Core (EXIF & ICC->sRGB)',
    'Grid / ONNX DirectML / Palette',
    'Local File / ZIP'
  ],
  robi: () => [
    'Win32 + Direct2D/DComp (Rust)',
    '6 Modules + GamingHud & Lyrics',
    'Robi Link LAN (ChaCha20 + HKDF)',
    'Kotlin Android Companion'
  ]
};

export function getPublicProjectCatalog(lang: Lang): ProjectCatalogItem[] {
  return projects
    .filter((p) => p.title?.public !== false)
    .map((p) => {
      const triggerId = TRIGGER_MAP[p.id] || p.id;
      const links = p.links || {};
      const demoEntry = links.live_demo || links.portfolio_live;
      const releaseEntry = links.release;
      const todoEntry = links.todo_live;
      const repoEntry = links.github;
      const specs = SPECS_MAP[triggerId];
      const img = p.assets?.image;
      const releaseMeta =
        p.release_meta && p.release_meta.public !== false
          ? { version: p.release_meta.version, os: p.release_meta.os, size: p.release_meta.size }
          : null;
      const archBuilder = ARCH_FLOW_MAP[triggerId];
      return {
        id: p.id,
        triggerId,
        room: p.room,
        flagship: Boolean(p.flagship?.public && p.flagship.value),
        title: getLocalized(p.title, lang),
        badge: p.badge?.public ? getLocalized(p.badge, lang) : '',
        category: p.category?.public ? getLocalized(p.category, lang) : '',
        impact: p.impact?.public ? getLocalized(p.impact, lang) : '',
        description: p.description?.public ? getLocalized(p.description, lang) : '',
        techStack: p.tech_stack?.public ? p.tech_stack.value : [],
        metrics: specs ? specs.metrics[lang] : '',
        highlights: specs ? specs.highlights[lang] : [],
        modalHighlights: specs ? specs.modalHighlights[lang] : [],
        archFlow: archBuilder ? archBuilder(lang) : [],
        image: img?.public && img.source ? img.source : null,
        imageAlt: img?.public && img.alt ? getLocalized(img.alt, lang) : getLocalized(p.title, lang),
        imageOrientation: img?.orientation === 'portrait' ? 'portrait' : 'landscape',
        demoUrl: demoEntry?.public && demoEntry.url ? demoEntry.url : null,
        todoUrl: todoEntry?.public && todoEntry.url ? todoEntry.url : null,
        repoUrl: repoEntry?.public && repoEntry.url ? repoEntry.url : null,
        releaseUrl: releaseEntry?.public && releaseEntry.url ? releaseEntry.url : null,
        releaseMeta
      };
    });
}
