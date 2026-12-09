# Panduan Deploy SANTOSA CARE+ ke Vercel (`vercel.app`)

Aplikasi ini sudah dikonfigurasi agar dapat berjalan penuh (Frontend React + Backend `/api/*` Serverless) di Vercel.

## File Konfigurasi yang Sudah Disiapkan
1. `vercel.json` — Mengatur build Vite (`dist/`), pemetaan `/api/*` ke serverless function, serta fallback SPA ke `index.html`.
2. `api/handler.ts` → `api/index.js` — Entrypoint Vercel Serverless Function yang otomatis dibundel oleh `npm run build` untuk seluruh endpoint `/api/*`.
3. `server/app.ts` & `server/store.ts` — Mendukung penyimpanan permanen via **Upstash Redis / Vercel KV** dan fallback otomatis ke `/tmp` pada lingkungan serverless Vercel.

---

## Langkah Deploy ke Vercel

### 1. Upload Kode ke GitHub (atau Gunakan Vercel CLI)
- Push seluruh folder project ini ke repository GitHub Anda (bisa *Private* maupun *Public*).
- Pastikan file `vercel.json`, folder `api/`, `server/`, `src/`, `public/`, dan `package.json` ikut ter-upload.

### 2. Import Project di Vercel
1. Buka [https://vercel.com](https://vercel.com) dan login (disarankan menggunakan akun GitHub).
2. Klik **Add New... → Project**, lalu pilih repository aplikasi ini.
3. Pada bagian **Build & Output Settings**, biarkan default (otomatis terbaca dari `vercel.json`):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`

### 3. Pasang Penyimpanan Permanen (Upstash Redis — Gratis)
Karena Vercel bersifat *serverless* (disk lokal tidak permanen), hubungkan database Redis gratis agar data siswa, pelanggaran, surat, dan akun tidak hilang saat server *restart*:
1. Di dashboard project Vercel Anda, buka tab **Storage** (atau **Integrations / Marketplace**).
2. Pilih **Upstash** → **Upstash for Redis** (tersedia paket **Free Tier**), lalu hubungkan ke project ini.
3. Vercel otomatis akan menambahkan Environment Variables `KV_REST_API_URL` dan `KV_REST_API_TOKEN` (atau `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN`).

> **Catatan:** Jika belum menghubungkan Upstash Redis, aplikasi tetap bisa dibuka dan diuji di Vercel menggunakan penyimpanan sementara `/tmp`, namun data perubahan akan kembali ke bawaan saat fungsi serverless mengalami *cold start*.

### 4. Atur Environment Variables
Masuk ke **Settings → Environment Variables** di dashboard Vercel dan tambahkan variabel berikut:
- `SESSION_SECRET`: isi teks acak panjang (minimal 32 karakter, misalnya `santosa-care-rahasia-2026-produksi-aman`) agar sesi login tidak terputus.
- `ADMIN_PASSCODE` *(opsional)*: sandi master awal untuk username `admin`. Jika dikosongkan, halaman pertama kali akan menampilkan formulir aktivasi Admin baru.
- `GEMINI_API_KEY` *(opsional)*: kunci API Gemini jika ingin mengaktifkan transkripsi & resume *voice note* berbasis AI di server.
- Kosongkan `VITE_API_BASE_URL` karena frontend dan backend sudah berada dalam satu domain `.vercel.app` yang sama.

### 5. Klik **Deploy**
- Setelah proses *build* selesai, aplikasi langsung online pada alamat `https://nama-project-anda.vercel.app`.
- Anda juga dapat memverifikasi backend aktif dengan membuka `https://nama-project-anda.vercel.app/api/health`.
