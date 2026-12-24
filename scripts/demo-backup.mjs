// Builds a backup with made-up demo data, to import in Settings > Restore backup.
// Usage: node scripts/demo-backup.mjs "Display name"
// Add --dark for the dark theme. Dates count from today, so run it again shortly before a presentation. All people, organizers and events are fictional.
import { chromium } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = process.env.DEMO_OUT ?? 'demo'
const now = Date.now()
const day = (n) => new Date(now + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
const at = (n) => new Date(now + n * 86_400_000).toISOString()
const long = (n) => new Date(now + n * 86_400_000).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' })
const year = new Date(now + 60 * 86_400_000).getFullYear()
const site = (path) => `https://example.com/${path}`

const w = { folders: [], innovations: [], sections: [], competitions: [], entries: [], requirements: [], milestones: [], tasks: [], subtasks: [], achievements: [], attachments: [], sectionFiles: [] }
const files = {}
let n = 0
const add = (key, row) => { w[key].push({ id: `${key}-${(n += 1)}`, created_at: at(-60), updated_at: at(-6), ...row }); return w[key].at(-1).id }
const none = { innovation_id: null, competition_id: null, entry_id: null }

// Folders and innovations ----------------------------------------------------
const folder = (name, color, icon, description, parent_id = null, pinned = false) =>
  add('folders', { parent_id, name, description, color, icon, position: n, pinned, updated_at: at(-3) })
const bisnis = folder('Bisnis Digital', 'amber', 'briefcase', 'Ide usaha untuk lomba business plan.', null, true)
const validasi = folder('Tahap Validasi', 'coral', 'star', 'Ide yang masih diuji ke calon pengguna.', bisnis)
const ai = folder('AI & Software', 'purple', 'code', 'Produk untuk lomba software dan AI.')
const desain = folder('UI/UX Design', 'blue', 'layers', 'Studi kasus dan prototipe desain.')
const sosial = folder('Sosial & Lingkungan', 'green', 'globe', 'Karya bertema dampak sosial.')

function innovation(folder_id, name, short_description, status, color, { about, links = [], pinned = false, edited = -5 }) {
  const id = add('innovations', { folder_id, name, short_description, status, color, position: n, pinned, updated_at: at(edited) })
  section(id, 'text', 'About this innovation', { text: about }, 'about')
  section(id, 'links', 'Quick links', { items: links.map(([label, path]) => ({ id: `l${(n += 1)}`, label, url: site(path) })) }, 'quick-links')
  return id
}
const section = (innovation_id, type, title, payload = {}, builtin = null) => add('sections', { innovation_id, type, title, payload, builtin, position: n })
const checks = (...items) => ({ items: items.map(([text, done]) => ({ id: `k${(n += 1)}`, text, done: !!done })) })

const kantin = innovation(bisnis, 'Kantinku', 'Pesan makan kantin tanpa antre', 'In development', '#dc8758', {
  pinned: true, edited: -0.2, links: [['Prototipe', 'kantinku/prototipe'], ['Repositori', 'kantinku/kode'], ['Pitch deck', 'kantinku/deck']],
  about: 'Kantinku membantu siswa memesan makanan kantin sebelum jam istirahat.\n\nMasalah: antrean rata-rata 12 menit dari 20 menit waktu istirahat.\nSolusi: pesan dari kelas, bayar di muka, ambil sesuai nomor.\nPengguna: siswa, penjual kantin, dan pihak sekolah.' })
section(kantin, 'checklist', 'Langkah menuju uji coba', checks(['Wawancara 20 siswa dan 5 penjual', 1], ['Prototipe alur pemesanan', 1], ['Uji coba di satu kantin', 1], ['Laporan untuk penjual'], ['Perjanjian dengan sekolah']))
section(kantin, 'table', 'Perbandingan pesaing', { columns: ['Solusi', 'Harga', 'Kelemahan'], rows: [['Grup chat kelas', 'Gratis', 'Pesanan sering tertukar'], ['Aplikasi antar makanan', 'Ongkir', 'Tidak masuk area sekolah'], ['Kantinku', 'Rp500 per pesanan', 'Perlu dukungan sekolah']] })
const kantinDocs = section(kantin, 'files', 'Dokumen')
const kantinShots = section(kantin, 'gallery', 'Tampilan aplikasi')

const pilah = innovation(ai, 'PilahPintar', 'Kenali jenis sampah dari foto', 'Active', '#4e956b', {
  pinned: true, edited: -1, links: [['Demo web', 'pilahpintar/demo'], ['Dataset', 'pilahpintar/dataset']],
  about: 'PilahPintar mengenali jenis sampah dari foto, lalu memberi tahu tempat membuangnya.\n\nModel berjalan di ponsel, jadi tetap bekerja tanpa internet. Sudah dipakai di tiga bank sampah sekolah.' })
section(pilah, 'table', 'Hasil uji model', { columns: ['Kategori', 'Jumlah foto', 'Akurasi'], rows: [['Organik', '420', '94%'], ['Plastik', '510', '91%'], ['Kertas', '380', '89%'], ['B3', '160', '82%']] })
const pilahShots = section(pilah, 'gallery', 'Tampilan aplikasi')

const tani = innovation(ai, 'TaniCerah', 'Peringatan cuaca dan hama untuk petani', 'In development', '#508d72', {
  edited: -2, links: [['Dokumen riset', 'tanicerah/riset']],
  about: 'TaniCerah mengirim peringatan hujan dan risiko hama lewat pesan singkat, dalam bahasa yang mudah dipahami petani.' })
section(tani, 'checklist', 'Riset lapangan', checks(['Kunjungan ke dua kelompok tani', 1], ['Rekap data cuaca satu musim'], ['Uji pesan singkat ke 10 petani']))

const belajar = innovation(validasi, 'BelajarBareng', 'Cari teman belajar yang cocok', 'Planning', '#926dd0', {
  edited: -4, about: 'BelajarBareng mempertemukan siswa dengan teman belajar berdasarkan mata pelajaran, jadwal, dan cara belajar.' })
section(belajar, 'checklist', 'Asumsi yang perlu diuji', checks(['Siswa mau belajar dengan orang baru'], ['Jadwal kosong siswa cukup mirip', 1], ['Sekolah mau mempromosikan']))
innovation(validasi, 'Titip.in', 'Titip beli antar teman kos', 'Planning', '#5c81c8', { edited: -9, about: 'Teman yang sedang keluar bisa menerima titipan dari penghuni kos yang sama.' })
const ruang = innovation(desain, 'RuangAman', 'Teman cerita untuk siswa', 'Completed', '#5c81c8', {
  edited: -30, links: [['Studi kasus', 'ruangaman/studi-kasus'], ['Prototipe', 'ruangaman/prototipe']],
  about: 'RuangAman adalah rancangan aplikasi yang menghubungkan siswa dengan guru BK secara anonim.\n\nPengujian dengan 8 siswa menaikkan keberhasilan tugas dari 62% menjadi 95%.' })
const ruangShots = section(ruang, 'gallery', 'Tampilan aplikasi')
innovation(sosial, 'Lumbung Buku', 'Tukar buku pelajaran bekas', 'Archived', '#55565c', { edited: -120, about: 'Program tukar buku pelajaran antar angkatan. Dihentikan karena sekolah sudah membuat program serupa.' })

// Competitions ---------------------------------------------------------------
const noResult = { result_placement: '', result_award: '', result_certificate_url: '', result_feedback: '', result_evaluation: '' }
const team = 'Saya (ketua)\nNadia Putri (desain)\nRaka Pratama (pengembang)'
function competition(name, organizer, field, status, deadline, more = {}) {
  const { requirements = [], milestones = [], ...rest } = more
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const id = add('competitions', { name, organizer, field, status, deadline: day(deadline), guidebook_url: site(`${slug}/panduan`), registration_url: site(`${slug}/daftar`), team: '', notes: '', gaps: '', ...noResult, created_at: at(deadline - 40), ...rest })
  requirements.forEach(([text, done]) => add('requirements', { competition_id: id, entry_id: null, text, is_done: !!done, position: n }))
  milestones.forEach(([label, date]) => add('milestones', { competition_id: id, name: label, milestone_date: day(date) }))
  return id
}
const entry = (competition_id, innovation_id, status, more = {}) => add('entries', {
  competition_id, innovation_id, innovation_name_snapshot: w.innovations.find((i) => i.id === innovation_id).name, status, team, notes: '', deadline_override: null, gaps: '', ...noResult, created_at: at(-30), ...more })

const pesta = competition(`Pesta Inovasi Digital ${year}`, 'Universitas Cakrawala', 'Business Plan', 'Preparing', 6, {
  team, notes: 'Biaya pendaftaran Rp75.000 per tim.\nTempat final: Auditorium Universitas Cakrawala.', gaps: 'Proyeksi keuangan belum memakai data uji coba terbaru.',
  requirements: [['Proposal maksimal 15 halaman', 1], ['Pitch deck 10 halaman'], ['Video 3 menit'], ['Scan kartu pelajar semua anggota', 1]],
  milestones: [['Penutupan pendaftaran', 1], ['Pengumpulan proposal', 6], ['Pengumuman finalis', 18], ['Presentasi final', 27]] })
const pestaEntry = entry(pesta, kantin, 'Preparing', { notes: 'Tonjolkan hasil uji coba di kantin sekolah.', gaps: 'Belum ada surat dukungan dari sekolah.' })
const karsa = competition(`Karsa AI Challenge ${year}`, 'Komunitas Karsa Teknologi', 'AI Innovation', 'Submitted', 2, {
  team, notes: 'Hasil seleksi dikirim lewat email ketua tim.', requirements: [['Laporan teknis', 1], ['Tautan demo', 1], ['Pernyataan orisinalitas', 1]],
  milestones: [['Pengumpulan karya', 2], ['Pengumuman semifinal', 7], ['Final daring', 21]] })
entry(karsa, pilah, 'Submitted', { notes: 'Demo web harus tetap aktif sampai pengumuman.' })
const tani1 = competition('Hackathon Desa Maju', 'Yayasan Desa Berdaya', 'Software Development', 'Finalist', 12, {
  team, notes: 'Panitia menyediakan penginapan selama dua hari.', result_feedback: 'Masalahnya nyata. Perjelas cara menjangkau petani tanpa ponsel pintar.',
  requirements: [['Purwarupa yang bisa dicoba'], ['Presentasi 7 menit'], ['Poster A3', 1]], milestones: [['Technical meeting', 4], ['Final', 12]] })
const taniEntry = entry(tani1, tani, 'Finalist')
competition('UX Fest Pelajar', 'Politeknik Bina Kreasi', 'UI/UX Design', 'Planning', 24, {
  notes: 'Tema: layanan publik yang ramah lansia.', requirements: [['Studi kasus PDF'], ['Prototipe yang bisa diklik']], milestones: [['Pendaftaran gelombang 1', 9], ['Pengumpulan karya', 24]] })
const bmc = competition('Lomba Business Model Canvas', 'SMK Nusantara Raya', 'Business Plan', 'Interested', 38, { milestones: [['Webinar pembekalan', 15]] })
entry(bmc, belajar, 'Interested', { team: '' })
const uiux = competition('Festival Desain Nusantara', 'Institut Seni Mandala', 'UI/UX Design', 'Won', -48, {
  team, result_placement: 'Juara 1', result_award: 'Rp5.000.000 dan sertifikat', result_certificate_url: site('sertifikat/desain'),
  result_feedback: 'Riset pengguna kuat dan alurnya mudah diikuti.', result_evaluation: 'Pertahankan cerita pengguna di awal presentasi.', requirements: [['Studi kasus', 1], ['Prototipe', 1]] })
const uiuxEntry = entry(uiux, ruang, 'Won', { result_placement: 'Juara 1', result_award: 'Rp5.000.000 dan sertifikat' })
const hijau = competition('Olimpiade Inovasi Hijau', 'Forum Lingkungan Muda', 'Lingkungan', 'Won', -85, {
  team, result_placement: 'Juara 2', result_award: 'Rp3.000.000', result_certificate_url: site('sertifikat/hijau'), result_feedback: 'Dampaknya terukur di tiga bank sampah.' })
const hijauEntry = entry(hijau, pilah, 'Won', { result_placement: 'Juara 2', result_award: 'Rp3.000.000' })
const startup = competition('Startup Pelajar Expo', 'Inkubator Langkah Awal', 'Business Plan', 'Lost', -62, {
  team, result_placement: '10 besar', result_feedback: 'Model pendapatan belum meyakinkan.', result_evaluation: 'Uji harga ke penjual kantin sebelum lomba berikutnya.' })
entry(startup, kantin, 'Lost', { result_feedback: 'Model pendapatan belum meyakinkan.' })

// Tasks ----------------------------------------------------------------------
function task(name, status, priority, deadline, context = {}, { description = '', steps = [], done } = {}) {
  const id = add('tasks', { name, description, status, previous_active_status: status === 'Done' ? 'In Progress' : null, completed_at: status === 'Done' ? at(done) : null,
    priority, deadline: deadline === null ? null : day(deadline), ...none, ...context, created_at: at(-14), updated_at: at(status === 'Done' ? done : -1) })
  steps.forEach(([text, is_done]) => add('subtasks', { task_id: id, text, is_done: !!is_done, position: n }))
}
task('Perbarui proyeksi keuangan', 'In Progress', 'High', 1, { entry_id: pestaEntry }, { description: 'Pakai data uji coba dua minggu di kantin.', steps: [['Kumpulkan data transaksi', 1], ['Hitung biaya per pesanan', 1], ['Buat skenario 12 bulan']] })
task('Susun pitch deck Kantinku', 'In Progress', 'High', 3, { entry_id: pestaEntry }, { steps: [['Kerangka cerita', 1], ['Halaman masalah dan solusi', 1], ['Halaman model bisnis'], ['Latihan 5 menit']] })
task('Rekam video 3 menit', 'To Do', 'High', 5, { entry_id: pestaEntry }, { steps: [['Tulis naskah'], ['Rekam layar aplikasi'], ['Sunting dan beri teks']] })
task('Minta surat dukungan sekolah', 'Review', 'Medium', 0, { competition_id: pesta }, { description: 'Draf surat sudah dikirim ke wakil kepala sekolah.' })
task('Perbaiki pesan singkat TaniCerah', 'To Do', 'High', -1, { entry_id: taniEntry }, { description: 'Pesan terlalu panjang untuk ponsel lama.' })
task('Siapkan presentasi final 7 menit', 'To Do', 'High', 10, { competition_id: tani1 }, { steps: [['Bagi peran presentasi'], ['Siapkan jawaban untuk juri']] })
task('Tambah foto kategori B3', 'In Progress', 'Medium', 8, { innovation_id: pilah }, { description: 'Akurasi B3 masih 82%. Target 100 foto baru.' })
task('Wawancara 10 siswa BelajarBareng', 'To Do', 'Medium', 14, { innovation_id: belajar })
task('Baca panduan UX Fest', 'To Do', 'Low', 7, { competition_id: w.competitions.find((c) => c.name === 'UX Fest Pelajar').id })
task('Rapikan portofolio lomba', 'To Do', 'Low', null)
task('Kirim laporan teknis Karsa', 'Done', 'High', -3, { competition_id: karsa }, { done: -3.5 })
task('Cetak poster A3', 'Done', 'Medium', -2, { competition_id: tani1 }, { done: -2 })
task('Uji coba Kantinku di kantin', 'Done', 'High', -4, { innovation_id: kantin }, { done: -4 })
task('Selesaikan proposal Pesta Inovasi', 'Done', 'High', -1, { entry_id: pestaEntry }, { done: -1 })
task('Unggah studi kasus RuangAman', 'Done', 'Low', -40, { innovation_id: ruang }, { done: -41 })

// Achievements ---------------------------------------------------------------
const achievement = (name, result, date, level, organizer, more = {}) => add('achievements', { name, result, achieved_date: day(date), level, organizer, award: '', evidence_url: '', notes: '', archived: false, from_result: false, context_snapshot: '', ...none, updated_at: at(date), ...more })
achievement('Festival Desain Nusantara', 'Juara 1', -45, 'National', 'Institut Seni Mandala', { award: 'Rp5.000.000 dan sertifikat', evidence_url: site('sertifikat/desain'), entry_id: uiuxEntry, from_result: true })
achievement('Olimpiade Inovasi Hijau', 'Juara 2', -80, 'Provincial', 'Forum Lingkungan Muda', { award: 'Rp3.000.000', evidence_url: site('sertifikat/hijau'), entry_id: hijauEntry, from_result: true })
achievement('Startup Pelajar Expo', '10 besar', -60, 'National', 'Inkubator Langkah Awal', { innovation_id: kantin, notes: 'Dapat sesi mentoring satu bulan.' })
achievement('Lomba Poster Digital', 'Juara 3', -200, 'District / city', 'Dinas Pemuda Kota', { award: 'Piala dan sertifikat' })
achievement('Beasiswa Kelas Produk Digital', 'Penerima', -150, 'Other', 'Akademi Produk Muda')

// Files ----------------------------------------------------------------------
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const css = '*{box-sizing:border-box;margin:0}body{font-family:-apple-system,"Segoe UI",Arial,sans-serif;color:#1d1f24}'
async function render(html, width, height) {
  await page.setViewportSize({ width, height })
  await page.setContent(`<style>${css}</style>${html}`)
  return page.screenshot()
}
const phone = (color, title, sub, rows, button) => render(`<div style="height:100vh;background:#f6f6f3;display:flex;flex-direction:column">
  <div style="background:${color};color:#fff;padding:56px 28px 28px"><div style="font-size:30px;font-weight:700">${title}</div><div style="margin-top:6px;font-size:17px;opacity:.9">${sub}</div></div>
  <div style="flex:1;padding:22px;display:grid;gap:12px;align-content:start">${rows.map(([a, b]) => `<div style="background:#fff;border-radius:14px;padding:18px;display:flex;justify-content:space-between;gap:12px;font-size:17px"><b>${a}</b><span style="color:#666">${b}</span></div>`).join('')}</div>
  <div style="margin:22px;background:${color};color:#fff;border-radius:14px;padding:18px;text-align:center;font-size:18px;font-weight:600">${button}</div></div>`, 420, 800)
const pdf = async (title, paragraphs) => {
  await page.setContent(`<style>${css}body{padding:24px;line-height:1.6}h1{margin-bottom:18px}h2{margin:20px 0 6px;font-size:18px}</style><h1>${title}</h1>${paragraphs.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join('')}`)
  return page.pdf({ format: 'A4', margin: { top: '20mm', bottom: '20mm', left: '18mm', right: '18mm' } })
}
function attach(name, mime_type, bytes, context, sectionId) {
  const id = add('attachments', { kind: 'file', name, mime_type, size_bytes: bytes.length, external_url: null, ...none, ...context, created_at: at(-6) })
  files[`files/${id}`] = new Uint8Array(bytes)
  if (sectionId) w.sectionFiles.push({ innovation_id: context.innovation_id, section_id: sectionId, attachment_id: id, position: (n += 1) })
}
const link = (name, path, context) => add('attachments', { kind: 'link', name, mime_type: null, size_bytes: null, external_url: site(path), ...none, ...context, created_at: at(-6) })

attach('beranda-kantinku.png', 'image/png', await phone('#c8683a', 'Kantinku', 'Istirahat pertama, 09.40', [['Nasi ayam geprek', 'Rp12.000'], ['Mi goreng telur', 'Rp10.000'], ['Es teh manis', 'Rp3.000'], ['Roti bakar', 'Rp8.000']], 'Pesan sekarang'), { innovation_id: kantin }, kantinShots)
attach('ambil-pesanan.png', 'image/png', await phone('#c8683a', 'Pesanan A-27', 'Siap diambil di loket 2', [['Nasi ayam geprek', '1'], ['Es teh manis', '1'], ['Total', 'Rp15.000']], 'Sudah diambil'), { innovation_id: kantin }, kantinShots)
attach('hasil-pindai.png', 'image/png', await phone('#3f8460', 'Botol plastik', 'Yakin 96%', [['Jenis', 'Plastik PET'], ['Buang ke', 'Tempat kuning'], ['Nilai tukar', 'Rp200 per botol']], 'Pindai lagi'), { innovation_id: pilah }, pilahShots)
attach('ruang-cerita.png', 'image/png', await phone('#4a6fb5', 'RuangAman', 'Cerita tanpa nama', [['Bu Rini', 'Guru BK'], ['Jadwal', 'Hari ini 13.00'], ['Status', 'Bisa dihubungi']], 'Mulai cerita'), { innovation_id: ruang }, ruangShots)
attach('proposal-kantinku.pdf', 'application/pdf', await pdf('Proposal Kantinku', [['Latar belakang', 'Siswa menghabiskan rata-rata 12 dari 20 menit waktu istirahat untuk mengantre.'], ['Solusi', 'Pemesanan dari kelas dengan nomor pengambilan.'], ['Hasil uji coba', 'Dalam dua minggu, 148 pesanan diproses dan waktu tunggu turun menjadi 3 menit.'], ['Model bisnis', 'Biaya layanan Rp500 per pesanan, dibayar oleh penjual.']]), { innovation_id: kantin }, kantinDocs)
attach('catatan-wawancara.txt', 'text/plain', Buffer.from('Wawancara penjual kantin\n\n- Pesanan paling ramai pukul 09.40.\n- Uang kembalian sering kurang.\n- Mau mencoba selama tidak menambah pekerjaan.\n'), { innovation_id: kantin }, kantinDocs)
attach('kerangka-pitch.txt', 'text/plain', Buffer.from('1. Masalah antrean\n2. Solusi Kantinku\n3. Hasil uji coba\n4. Model bisnis\n5. Tim\n'), { entry_id: pestaEntry })
attach('sertifikat-juara-1.png', 'image/png', await render(`<div style="height:100vh;padding:40px;background:#fffdf6"><div style="height:100%;border:3px solid #b08b3e;display:grid;place-content:center;text-align:center;gap:16px"><div style="font-size:44px;font-weight:700">Sertifikat</div><div style="font-size:22px">Festival Desain Nusantara</div><div style="font-size:34px;font-weight:700;color:#b08b3e">Juara 1</div><div style="font-size:18px">Karya: RuangAman</div><div style="font-size:14px;color:#777">Contoh untuk demo</div></div></div>`, 1000, 700), { competition_id: uiux })
link('Buku panduan', 'pesta-inovasi/panduan', { competition_id: pesta })
link('Rekaman technical meeting', 'desa-maju/rekaman', { competition_id: tani1 })

// A poster to send to the assistant or the Telegram bot during a demo.
const poster = await render(`<div style="height:100vh;background:#17324d;color:#fff;padding:70px;display:flex;flex-direction:column;gap:26px;font-size:28px;line-height:1.45">
  <div style="font-size:26px;color:#ffc861">Universitas Samudra Biru mempersembahkan</div><div style="font-size:78px;font-weight:800;line-height:1.05">Gelar Karya Aplikasi ${year}</div><div>Lomba pengembangan aplikasi untuk mahasiswa dan siswa SMA/SMK sederajat</div>
  <div style="background:#fff;color:#17324d;border-radius:18px;padding:32px"><b>Jadwal</b><br>Pendaftaran terakhir: ${long(20)}<br>Pengumpulan karya: ${long(34)}<br>Pengumuman finalis: ${long(44)}<br>Final: ${long(52)}</div>
  <div><b style="color:#ffc861">Syarat</b><br>• Tim 2 sampai 4 orang<br>• Proposal PDF maksimal 10 halaman<br>• Video demo 3 menit</div><div><b style="color:#ffc861">Biaya</b> Rp50.000 per tim</div><div style="margin-top:auto">Daftar: example.com/gelar-karya</div></div>`, 1080, 1350)
await browser.close()

const prefs = {
  assistant: true, language: 'id', dark: process.argv.includes('--dark'), collapsed: false, view: 'grid', repoSort: 'manual', expanded: [bisnis, kantin, `${kantin}-competitions`], taskViews: { standalone: 'board' },
  calendarMode: 'month', calendarType: 'all', notificationsSeen: '',
  widgets: [['stats'], ['weekly'], ['deadlines', true], ['taskQueue', true], ['folders'], ['recent'], ['pinned', true], ['awards', true]].map(([key, half = false]) => ({ key, shown: true, half })),
}
const json = { format: 'invoult-backup', version: 2, exportedAt: at(0), profile: { display_name: process.argv[2] ?? 'Pengguna Demo', workspace_label: 'Ruang lomba', prefs }, workspace: w }
mkdirSync(OUT, { recursive: true })
writeFileSync(`${OUT}/invoult-demo.zip`, zipSync({ 'workspace.json': strToU8(JSON.stringify(json)), ...files }))
writeFileSync(`${OUT}/poster-contoh.png`, poster)
console.log(Object.entries(w).map(([key, rows]) => `${key} ${rows.length}`).join(', '))
