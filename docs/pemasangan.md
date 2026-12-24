# Panduan pemasangan

Langkah 1 sampai 3 cukup untuk menjalankan ruang kerja. Langkah berikutnya menambah asisten AI, bot Telegram, ringkasan mingguan, dan superadmin.

## 1. Pasang database

Buat proyek kosong di [Supabase](https://supabase.com). Buka **SQL Editor**, lalu jalankan semua file di `supabase/migrations` satu per satu, sesuai urutan nama. Setiap file cukup dijalankan sekali.

Jangan mengubah migration yang sudah dijalankan. Perubahan skema berikutnya memakai file baru.

## 2. Atur pendaftaran

Buka **Authentication > Sign In / Providers**.

- **Untuk demo:** nyalakan **Allow new users to sign up** dan matikan **Confirm email**. Siapa pun bisa mendaftar tanpa membuktikan emailnya, jadi tutup lagi pendaftarannya setelah demo selesai.
- **Untuk pemakaian pribadi:** matikan **Allow new users to sign up**, lalu buat akun di **Authentication > Users** dengan **Auto Confirm User** aktif.

## 3. Sambungkan aplikasi

Salin `.env.example` menjadi `.env.local`, lalu isi:

| Nama | Isi |
| --- | --- |
| `VITE_SUPABASE_URL` | Alamat proyek Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Kunci **publishable** (`sb_publishable_...`) |

Jangan memakai kunci **secret** atau **service_role**, karena nilai berawalan `VITE_` ikut terkirim ke browser.

## 4. Asisten AI

1. Buat API key di [Groq Console](https://console.groq.com/keys). Di **Data Controls**, nyalakan **Zero Data Retention**.
2. Di Supabase, buka **Edge Functions > Secrets** dan tambahkan `GROQ_API_KEY`.
3. Pasang fungsinya:

   ```bash
   npx supabase functions deploy assistant --project-ref <ref-proyek>
   ```

4. Di Invoult, buka **Pengaturan** dan nyalakan asisten AI.

Fungsi di proyek ini memeriksa setiap pemanggil sendiri, jadi pemeriksaan JWT bawaan dimatikan lewat `supabase/config.toml`. Bila memasang lewat dashboard, matikan **Verify JWT with legacy secret** untuk setiap fungsi.

## 5. Bot Telegram

1. Buat bot di [@BotFather](https://t.me/BotFather) dengan `/newbot`, lalu simpan tokennya di **Edge Functions > Secrets** dengan nama `TELEGRAM_BOT_TOKEN`.
2. Pasang fungsinya:

   ```bash
   npx supabase functions deploy telegram --project-ref <ref-proyek>
   ```

3. Ganti `PROJECT_REF` di `supabase/telegram-schedule.sql`, lalu jalankan isinya di **SQL Editor**. Pengingat dikirim setiap pukul 08.00 WIB.
4. Di Invoult, buka **Pengaturan**, tekan **Hubungkan Telegram**, lalu **Kirim contoh**. Fitur ini membutuhkan paket Pelajar atau Ambis.

## 6. Ringkasan mingguan

Kerjakan langkah 4 dan 5 lebih dulu.

1. Pasang fungsinya:

   ```bash
   npx supabase functions deploy weekly --project-ref <ref-proyek>
   ```

2. Ganti `PROJECT_REF` di `supabase/weekly-schedule.sql`, lalu jalankan isinya di **SQL Editor**. Ringkasan dibuat setiap Senin pagi untuk paket Ambis.

## 7. Superadmin

Hak superadmin tidak bisa didapat dari aplikasi. Buat akun terpisah, lalu jalankan perintah ini di **SQL Editor** dengan email akun tersebut:

```sql
insert into public.admins
select id from auth.users where email = 'EMAIL_ADMIN'
returning user_id;
```

Hasilnya harus satu baris. Akun ini masuk lewat halaman yang sama dan langsung diarahkan ke `/admin`. Untuk mencabut aksesnya:

```sql
delete from public.admins
where user_id = (select id from auth.users where email = 'EMAIL_ADMIN');
```

Untuk mengisi halaman superadmin dengan 26 pengguna contoh, jalankan `supabase/demo/users.sql`. Jalankan hanya di proyek tanpa pengguna sungguhan.

## 8. Tes pemisahan data

Buat dua akun uji yang bukan superadmin, isi baris `TEST_USER_...` di `.env.local`, lalu jalankan:

```bash
npm run test:remote
```

Hasilnya harus diakhiri `All checks passed`. Data ujinya dihapus lagi.

## 9. Pasang website di Vercel

Hubungkan folder ini dengan proyek Vercel (`npx vercel link`), lalu jalankan:

```bash
npx vercel build --prod
npx vercel deploy --prebuilt --prod
```

Build memakai `.env.local` di komputer, dan hanya hasilnya yang diunggah. Mengunggah kode ke GitHub tidak memperbarui website.
