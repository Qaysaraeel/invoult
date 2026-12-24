import { readPrefs } from '../../data/prefs'
import type { Achievement, Competition, Entry, Innovation, Prefs, Profile, Section, Task, Workspace } from '../../data/types'
import { addDays, toYmd } from '../../lib/format'

// All people, organizers and events are made up. Dates count from today.
const day = (n: number) => addDays(toYmd(new Date()), n)
const at = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const year = day(60).slice(0, 4)
const site = (path: string) => `https://example.com/${path}`
const context = { innovation_id: null, competition_id: null, entry_id: null }
const noResult = { result_placement: '', result_award: '', result_certificate_url: '', result_feedback: '', result_evaluation: '' }
const team = 'Pengguna Demo (ketua)\nNadia Putri (desain)\nRaka Pratama (pengembang)'

const innovation = (id: string, folder_id: string, name: string, short_description: string, status: Innovation['status'], color: string, position: number, pinned = false): Innovation =>
  ({ id, folder_id, name, short_description, status, color, position, pinned, updated_at: at(-position) })
const about = (innovation_id: string, text: string, links: [string, string][] = []): Section[] => [
  { id: `${innovation_id}-about`, innovation_id, type: 'text', title: 'About this innovation', builtin: 'about', position: 1, payload: { text } },
  { id: `${innovation_id}-links`, innovation_id, type: 'links', title: 'Quick links', builtin: 'quick-links', position: 2,
    payload: { items: links.map(([label, path]) => ({ id: path, label, url: site(path) })) } },
]
const competition = (id: string, name: string, organizer: string, field: string, status: Competition['status'], deadline: number, more: Partial<Competition> = {}): Competition =>
  ({ id, name, organizer, field, status, deadline: day(deadline), guidebook_url: site(`${id}/panduan`), registration_url: site(`${id}/daftar`), team, notes: '', gaps: '', ...noResult, created_at: at(deadline - 40), ...more })
const entry = (id: string, competition_id: string, innovation_id: string, innovation_name_snapshot: string, status: Entry['status'], more: Partial<Entry> = {}): Entry =>
  ({ id, competition_id, innovation_id, innovation_name_snapshot, status, team, notes: '', deadline_override: null, gaps: '', ...noResult, created_at: at(-30), ...more })
const task = (id: string, name: string, status: Task['status'], priority: Task['priority'], deadline: number, more: Partial<Task> = {}): Task =>
  ({ id, name, description: '', status, previous_active_status: status === 'Done' ? 'In Progress' : null, completed_at: status === 'Done' ? at(deadline) : null,
    priority, deadline: day(deadline), ...context, created_at: at(-14), updated_at: at(-1), ...more })
const achievement = (id: string, name: string, result: string, date: number, level: Achievement['level'], organizer: string, more: Partial<Achievement> = {}): Achievement =>
  ({ id, name, result, achieved_date: day(date), level, organizer, award: '', evidence_url: '', notes: '', archived: false, from_result: false, context_snapshot: '', ...context, updated_at: at(date), ...more })
const requirements = (parent: { competition_id: string | null; entry_id: string | null }, items: [string, boolean][]) =>
  items.map(([text, is_done], i) => ({ id: `${parent.entry_id ?? parent.competition_id}-r${i}`, ...parent, text, is_done, position: i }))
const milestones = (competition_id: string, items: [string, number][]) =>
  items.map(([name, date], i) => ({ id: `${competition_id}-m${i}`, competition_id, name, milestone_date: day(date) }))
const subtasks = (task_id: string, items: [string, boolean][]) => items.map(([text, is_done], i) => ({ id: `${task_id}-s${i}`, task_id, text, is_done, position: i }))

export const demoProfile: Profile = { display_name: 'Pengguna Demo', workspace_label: 'Data contoh' }

export const demoPrefs = (dark: boolean): Prefs => readPrefs({
  assistant: true, language: 'id', dark, expanded: ['bisnis', 'kantinku', 'kantinku-competitions'], taskViews: { standalone: 'board' },
  widgets: [['stats'], ['deadlines', true], ['taskQueue', true], ['folders'], ['recent'], ['pinned', true], ['awards', true]].map(([key, half = false]) => ({ key, shown: true, half })),
})

export const demoWorkspace = (): Workspace => ({
  folders: [
    { id: 'bisnis', parent_id: null, name: 'Bisnis Digital', description: 'Ide usaha untuk lomba business plan.', color: 'amber', icon: 'briefcase', position: 1, pinned: true, updated_at: at(-1) },
    { id: 'software', parent_id: null, name: 'AI & Software', description: 'Produk untuk lomba software dan AI.', color: 'purple', icon: 'code', position: 2, pinned: false, updated_at: at(-2) },
    { id: 'desain', parent_id: null, name: 'UI/UX Design', description: 'Studi kasus dan prototipe desain.', color: 'blue', icon: 'layers', position: 3, pinned: false, updated_at: at(-3) },
  ],
  innovations: [
    innovation('kantinku', 'bisnis', 'Kantinku', 'Pesan makan kantin tanpa antre', 'In development', '#dc8758', 1, true),
    innovation('pilahpintar', 'software', 'PilahPintar', 'Kenali jenis sampah dari foto', 'Active', '#4e956b', 2, true),
    innovation('tanicerah', 'software', 'TaniCerah', 'Peringatan cuaca dan hama untuk petani', 'In development', '#508d72', 3),
    innovation('ruangaman', 'desain', 'RuangAman', 'Teman cerita untuk siswa', 'Completed', '#5c81c8', 4),
  ],
  sections: [
    ...about('kantinku', 'Kantinku membantu siswa memesan makanan kantin sebelum jam istirahat.\n\nMasalah: antrean rata-rata 12 menit dari 20 menit waktu istirahat.\nSolusi: pesan dari kelas, bayar di muka, ambil sesuai nomor.\nPengguna: siswa, penjual kantin, dan pihak sekolah.', [['Prototipe', 'kantinku/prototipe'], ['Pitch deck', 'kantinku/deck']]),
    { id: 'kantinku-langkah', innovation_id: 'kantinku', type: 'checklist', title: 'Langkah menuju uji coba', builtin: null, position: 3, payload: { items: [
      { id: 'k1', text: 'Wawancara 20 siswa dan 5 penjual', done: true }, { id: 'k2', text: 'Prototipe alur pemesanan', done: true },
      { id: 'k3', text: 'Uji coba di satu kantin', done: true }, { id: 'k4', text: 'Perjanjian dengan sekolah', done: false }] } },
    { id: 'kantinku-pesaing', innovation_id: 'kantinku', type: 'table', title: 'Perbandingan pesaing', builtin: null, position: 4, payload: { columns: ['Solusi', 'Harga', 'Kelemahan'],
      rows: [['Grup chat kelas', 'Gratis', 'Pesanan sering tertukar'], ['Aplikasi antar makanan', 'Ongkir', 'Tidak masuk area sekolah'], ['Kantinku', 'Rp500 per pesanan', 'Perlu dukungan sekolah']] } },
    ...about('pilahpintar', 'PilahPintar mengenali jenis sampah dari foto, lalu memberi tahu tempat membuangnya.\n\nModel berjalan di ponsel, jadi tetap bekerja tanpa internet.', [['Demo web', 'pilahpintar/demo']]),
    ...about('tanicerah', 'TaniCerah mengirim peringatan hujan dan risiko hama lewat pesan singkat, dalam bahasa yang mudah dipahami petani.'),
    ...about('ruangaman', 'RuangAman adalah rancangan aplikasi yang menghubungkan siswa dengan guru BK secara anonim.', [['Studi kasus', 'ruangaman/studi-kasus']]),
  ],
  competitions: [
    competition('pesta', `Pesta Inovasi Digital ${year}`, 'Universitas Cakrawala', 'Business Plan', 'Preparing', 6, { notes: 'Biaya pendaftaran Rp75.000 per tim.', gaps: 'Proyeksi keuangan belum memakai data uji coba terbaru.' }),
    competition('desa', 'Hackathon Desa Maju', 'Yayasan Desa Berdaya', 'Software Development', 'Finalist', 12, { notes: 'Panitia menyediakan penginapan selama dua hari.' }),
    competition('uxfest', 'UX Fest Pelajar', 'Politeknik Bina Kreasi', 'UI/UX Design', 'Planning', 24, { team: '', notes: 'Tema: layanan publik yang ramah lansia.' }),
    competition('festival', 'Festival Desain Nusantara', 'Institut Seni Mandala', 'UI/UX Design', 'Won', -48, { result_placement: 'Juara 1', result_award: 'Rp5.000.000 dan sertifikat', result_feedback: 'Riset pengguna kuat dan alurnya mudah diikuti.', result_evaluation: 'Pertahankan cerita pengguna di awal presentasi.' }),
    competition('expo', 'Startup Pelajar Expo', 'Inkubator Langkah Awal', 'Business Plan', 'Lost', -62, { result_placement: '10 besar', result_feedback: 'Model pendapatan belum meyakinkan.', result_evaluation: 'Uji harga ke penjual kantin sebelum lomba berikutnya.' }),
  ],
  entries: [
    entry('pesta-kantinku', 'pesta', 'kantinku', 'Kantinku', 'Preparing', { notes: 'Tonjolkan hasil uji coba di kantin sekolah.', gaps: 'Belum ada surat dukungan dari sekolah.' }),
    entry('desa-tanicerah', 'desa', 'tanicerah', 'TaniCerah', 'Finalist'),
    entry('festival-ruangaman', 'festival', 'ruangaman', 'RuangAman', 'Won', { result_placement: 'Juara 1', result_award: 'Rp5.000.000 dan sertifikat' }),
    entry('expo-kantinku', 'expo', 'kantinku', 'Kantinku', 'Lost', { result_placement: '10 besar', result_feedback: 'Model pendapatan belum meyakinkan.' }),
  ],
  requirements: [
    ...requirements({ competition_id: 'pesta', entry_id: null }, [['Proposal maksimal 15 halaman', true], ['Pitch deck 10 halaman', false], ['Video 3 menit', false]]),
    ...requirements({ competition_id: null, entry_id: 'pesta-kantinku' }, [['Proposal maksimal 15 halaman', true], ['Pitch deck 10 halaman', false], ['Video 3 menit', false]]),
    ...requirements({ competition_id: 'desa', entry_id: null }, [['Purwarupa yang bisa dicoba', false], ['Poster A3', true]]),
    ...requirements({ competition_id: 'uxfest', entry_id: null }, [['Studi kasus PDF', false], ['Prototipe yang bisa diklik', false]]),
  ],
  milestones: [
    ...milestones('pesta', [['Penutupan pendaftaran', 1], ['Pengumuman finalis', 18], ['Presentasi final', 27]]),
    ...milestones('desa', [['Technical meeting', 4]]),
    ...milestones('uxfest', [['Pendaftaran gelombang 1', 9]]),
  ],
  tasks: [
    task('proyeksi', 'Perbarui proyeksi keuangan', 'In Progress', 'High', 1, { entry_id: 'pesta-kantinku', description: 'Pakai data uji coba dua minggu di kantin.' }),
    task('deck', 'Susun pitch deck Kantinku', 'In Progress', 'High', 3, { entry_id: 'pesta-kantinku' }),
    task('video', 'Rekam video 3 menit', 'To Do', 'High', 5, { entry_id: 'pesta-kantinku' }),
    task('surat', 'Minta surat dukungan sekolah', 'Review', 'Medium', 2, { competition_id: 'pesta' }),
    task('final', 'Siapkan presentasi final 7 menit', 'To Do', 'High', 10, { competition_id: 'desa' }),
    task('foto', 'Tambah foto sampah B3', 'To Do', 'Medium', 8, { innovation_id: 'pilahpintar' }),
    task('proposal', 'Selesaikan proposal Pesta Inovasi', 'Done', 'High', -1, { entry_id: 'pesta-kantinku' }),
    task('ujicoba', 'Uji coba Kantinku di kantin', 'Done', 'High', -4, { innovation_id: 'kantinku' }),
  ],
  subtasks: [
    ...subtasks('proyeksi', [['Kumpulkan data transaksi', true], ['Hitung biaya per pesanan', true], ['Buat skenario 12 bulan', false]]),
    ...subtasks('deck', [['Kerangka cerita', true], ['Halaman masalah dan solusi', true], ['Halaman model bisnis', false]]),
    ...subtasks('video', [['Tulis naskah', false], ['Rekam layar aplikasi', false]]),
  ],
  achievements: [
    achievement('juara-festival', 'Festival Desain Nusantara', 'Juara 1', -45, 'National', 'Institut Seni Mandala', { award: 'Rp5.000.000 dan sertifikat', entry_id: 'festival-ruangaman', from_result: true }),
    achievement('juara-hijau', 'Olimpiade Inovasi Hijau', 'Juara 2', -80, 'Provincial', 'Forum Lingkungan Muda', { award: 'Rp3.000.000', innovation_id: 'pilahpintar' }),
    achievement('juara-poster', 'Lomba Poster Digital', 'Juara 3', -200, 'District / city', 'Dinas Pemuda Kota'),
  ],
  attachments: [
    { id: 'panduan', kind: 'link', name: 'Buku panduan', mime_type: null, size_bytes: null, storage_path: null, external_url: site('pesta/panduan'), ...context, competition_id: 'pesta', created_at: at(-6) },
  ],
  sectionFiles: [],
})
