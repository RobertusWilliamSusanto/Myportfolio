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
      id: 'Installer ~4,2 MB, konversi 2 arah 100% offline, lazy download SHA-256 & Windows Job Object',
      en: '~4.2 MB installer, 100% offline two-way conversion, SHA-256 lazy downloads & Windows Job Object'
    },
    highlights: {
      id: [
        'Video/audio via FFmpeg LGPL shared & ffprobe; gambar/PDF via Rust image/pdf-writer & pdfjs-dist lokal',
        'Tema sidebar Warm Cream, lazy engine terverifikasi SHA-256, & isolasi proses Windows Job Object'
      ],
      en: [
        'Video/audio via FFmpeg LGPL shared & ffprobe; Image/PDF via Rust image/pdf-writer & local pdfjs-dist',
        'Warm Cream sidebar UI, SHA-256 verified lazy engine downloads, & Windows Job Object isolation'
      ]
    },
    modalHighlights: {
      id: [
        'Antarmuka desktop Windows Tauri v2 (React + TypeScript) dengan tema sidebar Warm Cream dan unduhan URL YouTube',
        'Konversi 2 arah 100% offline untuk Video/Audio melalui FFmpeg LGPL shared & ffprobe lokal',
        'Konversi 2 arah 100% offline untuk Gambar/PDF memakai Rust image/pdf-writer dan pdfjs-dist lokal',
        'Distribusi installer ringan ~4,2 MB, lazy download engine terverifikasi SHA-256, dan isolasi pohon proses Windows Job Object'
      ],
      en: [
        'Windows desktop app built with Tauri v2 (React + TypeScript), Warm Cream sidebar UI, and YouTube URL downloader',
        '100% offline two-way Video/Audio conversion powered by local FFmpeg LGPL shared & ffprobe',
        '100% offline two-way Image/PDF conversion using Rust image/pdf-writer and local pdfjs-dist',
        'Lightweight ~4.2 MB installer, SHA-256 verified lazy engine downloads, and Windows Job Object process-tree isolation'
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
      id: 'Open-Source MIT • Biner native < 1 MB (~603 KB), idle CPU 0,0%, 0 frame idle, verifikasi SHA-256',
      en: 'Open-Source MIT • Native binary < 1 MB (~603 KB), 0.0% idle CPU, 0 idle frames, SHA-256 verified'
    },
    highlights: {
      id: [
        'Event loop blocking GetMessageW + worker thread on-demand (Arc<AtomicBool> & generation ID) tanpa PeekMessageW busy loop atau tokio',
        'Pipeline grafis Direct3D 11 iGPU (DXGI_GPU_PREFERENCE_MINIMUM_POWER) -> Direct2D -> DirectComposition dengan pemulihan device-lost',
        'Penyimpanan atomik (MoveFileExW), mode portabel (robi.portable), enkripsi API key Windows DPAPI, dan auto-hide layar penuh (SetWinEventHook)'
      ],
      en: [
        'Blocking GetMessageW event loop + on-demand worker threads (Arc<AtomicBool> & generation ID) with no PeekMessageW busy loops or tokio',
        'Direct3D 11 iGPU (DXGI_GPU_PREFERENCE_MINIMUM_POWER) -> Direct2D -> DirectComposition render pipeline with device-lost recovery',
        'Atomic disk writes (MoveFileExW), portable mode (robi.portable), Windows DPAPI key encryption, and fullscreen auto-hide (SetWinEventHook)'
      ]
    },
    modalHighlights: {
      id: [
        '4 lapisan tanpa bloat (UI Shell, Render Engine, Module Controllers, Platform Services): hanya memakai crate windows + serde/serde_json tanpa Electron, Tauri, WebView2, atau async runtime',
        'Model thread & IPC aman: UI thread COM STA berhenti di GetMessageW (0,0% CPU idle), sementara worker Brightness (COM MTA), Hardware (PDH 1 dtk saat tab aktif), Currency, dan AI melapor lewat VecDeque<WorkerEvent> + WM_APP_WORKER_EVENT',
        'Render DirectComposition ramah laptop hybrid-GPU: swap chain fixed-size dengan IDCompositionRectangleClip, dirty-flag WM_PAINT (0 Present saat idle), serta owned popup HWND EDIT agar input teks tetap mendukung IME tanpa merusak WS_EX_NOREDIRECTIONBITMAP',
        'Keamanan & persistensi lokal: kunci Gemini dienkripsi lewat Windows DPAPI (CryptProtectData) dan dikirim hanya pada header x-goog-api-key, konfigurasi/cache disimpan atomik via MoveFileExW, serta rilis portabel robi.exe (~603 KB) disertai checksum SHA-256'
      ],
      en: [
        'Four lean layers (UI Shell, Render Engine, Module Controllers, Platform Services): depends only on windows + serde/serde_json with zero Electron, Tauri, WebView2, or async runtime overhead',
        'Thread & IPC isolation: COM STA UI thread parks on GetMessageW (0.0% idle CPU), while Brightness (COM MTA), Hardware (1s PDH on active tab only), Currency, and AI workers post results via VecDeque<WorkerEvent> + WM_APP_WORKER_EVENT',
        'Hybrid-GPU-safe DirectComposition pipeline: fixed-size swap chain clipped with IDCompositionRectangleClip, dirty-flag WM_PAINT (0 idle Present calls), plus an owned popup HWND EDIT preserving native IME and focus rules on WS_EX_NOREDIRECTIONBITMAP',
        'Local security & atomic persistence: Gemini keys stay encrypted with Windows DPAPI (CryptProtectData) and travel only in x-goog-api-key headers, JSON state writes atomically via MoveFileExW, and portable robi.exe (~603 KB) ships with a SHA-256 checksum'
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
    'Tauri v2 UI (React/TS)',
    'Rust IPC Commands (Job Object + SHA-256)',
    'FFmpeg/ffprobe LGPL + pdfjs-dist',
    'Local Downloads (100% Offline)'
  ],
  cutroom: () => [
    'Input Image',
    'Rust Core (EXIF & ICC->sRGB)',
    'Grid / ONNX DirectML / Palette',
    'Local File / ZIP'
  ],
  robi: () => [
    'Win32 UI Shell (GetMessageW)',
    'Direct2D + DirectComposition (iGPU)',
    'On-Demand Workers (PDH / WMI / FX / AI)',
    'WinHTTP + DPAPI + Atomic JSON'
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
