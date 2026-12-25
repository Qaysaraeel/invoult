<div align="center">

<img src="public/favicon.svg" alt="Logo Invoult" width="72">

# Invoult

**Ruang kerja lomba untuk mahasiswa dan siswa SMA/SMK.**<br>
Dokumen, deadline, tugas, dan prestasi tersimpan di satu folder project.

[**Buka website**](https://invoult-sage.vercel.app) · [Fitur](#fitur) · [Pratinjau](#pratinjau) · [Arsitektur](#arsitektur) · [Menjalankan proyek](#menjalankan-proyek)

![React](https://img.shields.io/badge/React_19-20232a?logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_8-646cff?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1c1c1c?logo=supabase&logoColor=3ecf8e)
![Telegram](https://img.shields.io/badge/Telegram_Bot-26a5e4?logo=telegram&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

</div>

<a href="https://invoult-sage.vercel.app"><img src="docs/gambar/landing.jpg" alt="Landing page Invoult dengan pratinjau folder project"></a>

## Tentang Invoult

Persiapan lomba sering tercecer: poster ada di grup chat, proposal di folder unduhan, dan tenggat hanya diingat di kepala. Invoult mengumpulkannya di satu tempat. Setiap project punya folder berisi dokumentasi dan file, dan setiap lomba punya jadwal, persyaratan, serta tugasnya sendiri.

Asisten AI membantu bagian yang paling sering ditunda, yaitu mencatat. Kirim poster atau info lomba, lalu periksa drafnya sebelum disimpan.

Proyek ini adalah demo MVP sebuah konsep SaaS untuk kompetisi.

## Fitur

| Bagian | Yang bisa dilakukan |
| --- | --- |
| **Folder project** | Menyusun project dalam folder dan subfolder, menulis dokumentasi, serta menyimpan file dan link. |
| **Lomba** | Mencatat jadwal, persyaratan, tim, dokumen, dan hasil setiap lomba. |
| **Tugas dan kalender** | Mengatur tugas sebagai daftar, Kanban, atau kalender, dan melihat semua tenggat di satu tempat. |
| **Prestasi** | Menyimpan hasil lomba beserta buktinya. |
| **Asisten AI** | Membaca poster atau teks lomba menjadi draf, dan menjawab pertanyaan tentang jadwal. |
| **Bot Telegram** | Mengirim pengingat tenggat setiap pagi, dan mencatat lomba dari poster yang dikirim ke bot. |
| **Ringkasan mingguan** | Merangkum minggu yang lewat dan menyarankan fokus berikutnya setiap Senin. |
| **Superadmin** | Memantau pemakaian, mengatur harga paket, dan memberi kredit, tanpa bisa membaca isi project atau chat. |

Aplikasi tersedia dalam bahasa Indonesia dan Inggris, dengan mode terang dan gelap. Isi ruang kerja bisa dicadangkan dan dipulihkan.

### Paket

| | Gratis | Pelajar | Ambis |
| --- | :---: | :---: | :---: |
| Harga per 30 hari | Rp0 | Rp19.000 | Rp49.000 |
| Kredit AI | 30 | 150 | 400 |
| Semua fitur ruang kerja | ✓ | ✓ | ✓ |
| Riwayat chat | 30 hari | Semua | Semua |
| Bot Telegram | | ✓ | ✓ |
| Ringkasan mingguan | | | ✓ |

## Pratinjau

### Beranda

![Ringkasan project, lomba mendatang, dan tugas tertunda](docs/gambar/beranda.jpg)

| Folder project | Detail lomba |
| :---: | :---: |
| ![Dokumentasi sebuah project](docs/gambar/inovasi.jpg) | ![Jadwal, tim, dan catatan sebuah lomba](docs/gambar/lomba.jpg) |
| **Tugas** | **Kalender** |
| ![Tugas dalam tampilan Kanban](docs/gambar/tugas.jpg) | ![Kalender tugas dan tenggat](docs/gambar/kalender.jpg) |
| **Daftar** | **Pembayaran simulasi** |
| ![Halaman pendaftaran](docs/gambar/daftar.jpg) | ![Pilihan metode pembayaran](docs/gambar/pembayaran.jpg) |

### Asisten AI

<p align="center"><img src="docs/gambar/asisten.jpg" alt="Asisten AI membuat draf lomba dari sebuah poster" width="720"></p>

### Superadmin

![Ringkasan pemakaian semua pengguna](docs/gambar/superadmin.jpg)

Semua nama, lomba, penyelenggara, dan angka pada gambar adalah data contoh.

## Mencoba demo

1. Buka [invoult-sage.vercel.app](https://invoult-sage.vercel.app).
2. Lihat-lihat aplikasinya tanpa akun lewat [demo dengan data contoh](https://invoult-sage.vercel.app/demo).
3. Untuk mencoba semuanya, pilih paket di bagian **Harga**, daftar, lalu selesaikan pembayaran simulasinya. Tidak ada uang yang ditarik.

### Batasan demo

| Berjalan sungguhan | Masih simulasi atau belum ada |
| --- | --- |
| Pendaftaran, login, dan pemisahan data antarakun | Pembayaran paket dan isi ulang kredit |
| Project, lomba, tugas, kalender, prestasi, dan file | Konfirmasi email |
| Asisten AI dan pemakaian kredit | Reset password lewat email |
| Bot Telegram dan ringkasan mingguan | Kolaborasi beberapa akun dalam satu ruang kerja |

Karena semua akun berbagi kuota gratis, demo ini dibatasi: 20 permintaan AI per akun dan 80 untuk semua akun per hari, setiap paket dan isi ulang sekali per 30 hari, serta sekitar 50 MB file per akun dan 800 MB untuk semua akun. Ringkasan mingguan otomatis tidak ikut dihitung. Angkanya bisa diubah di tabel `demo_limits`.

## Arsitektur

```mermaid
flowchart LR
  U[Pengguna] --> W[Aplikasi React]
  U --> T[Bot Telegram]
  W --> A[Supabase Auth]
  W --> D[(PostgreSQL dengan RLS)]
  W --> S[Storage privat]
  W & T --> F[Edge Functions]
  J[Jadwal harian dan mingguan] --> F
  F --> D
  F --> G[Model AI di Groq]
```

- **Data terpisah per akun.** Row Level Security di database menyaring setiap baris menurut akun yang sedang masuk. File disimpan di bucket privat dan dibuka lewat link sementara.
- **Kredit dihitung di server.** Paket, kredit, dan hak akses diperiksa di database, jadi tidak bisa diubah dari browser. Kredit dikembalikan bila AI gagal menjawab.
- **AI tidak menyimpan sendiri.** Jawabannya diperiksa server lalu menjadi draf. Data baru tersimpan setelah pengguna menyetujuinya.
- **Tidak ada kunci rahasia di browser.** Aplikasi hanya memakai kunci publik Supabase. Kunci AI dan token bot hanya ada di server.
- **Landing terpisah dari aplikasi.** Pengunjung tidak mengunduh kode aplikasi sebelum membutuhkannya.

### Struktur folder

```text
src/
├── app/           rute, kerangka halaman, dan navigasi
├── components/    komponen bersama
├── data/          akses data dan tipe
├── features/      satu folder per fitur
└── lib/           bahasa, format, dan koneksi Supabase
supabase/
├── functions/     asisten, bot Telegram, dan ringkasan mingguan
└── migrations/    skema, fungsi, dan aturan database
tests/
├── db/            aturan database dan pemisahan data
└── e2e/           alur pengguna di browser
docs/              panduan pemasangan dan gambar pratinjau
invoult.html       prototipe awal, acuan tampilan untuk tes
```

## Menjalankan proyek

Butuh Node.js 22.22.2 atau versi LTS yang lebih baru, dan satu proyek Supabase kosong.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Isi `.env.local` dan pasang database lebih dulu dengan [panduan pemasangan](docs/pemasangan.md). Setelah itu, buka <http://localhost:5173>.

### Tes

```bash
npm test           # logika dan aturan database
npm run test:e2e   # alur pengguna di Google Chrome
```

Tes memakai PostgreSQL lokal (PGlite) dan tiruan Supabase, Groq, serta Telegram. Jadi, tes tidak membutuhkan akun dan tidak menyentuh data asli.

## Pembuat

Dibuat oleh Qesar ([@Qaysaraeel](https://github.com/Qaysaraeel)).
