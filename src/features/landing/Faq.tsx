import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Mark } from '../../components/Mark'

/** The id is on the answer: a link to it opens the question. */
const QUESTIONS: [question: string, answer: string, id?: string][] = [
  ['Invoult untuk siapa?', 'Untuk mahasiswa dan siswa SMA/SMK sederajat yang ikut lomba, baik sendiri maupun sebagai pencatat untuk timnya.'],
  ['Apa bedanya dengan Notion atau spreadsheet?', 'Di sana kamu menyusun sistemnya sendiri. Di Invoult, project, lomba, syarat, tugas, dan prestasi sudah saling terhubung sejak awal.'],
  ['Apakah AI bisa salah membaca poster?', 'Bisa. Karena itu hasilnya selalu berupa draf. Periksa dulu tanggal dan syaratnya, lalu simpan.'],
  ['Ke mana data saya dikirim saat memakai AI?', 'Ke Groq, penyedia AI yang kami pakai, dan hanya setelah kamu menyalakan asisten. Yang dikirim adalah pesan dan gambarmu, serta data lomba, tugas, dan project. File dan isi bagian project tidak dikirim.', 'faq-data'],
  ['Apa itu kredit AI?', 'Satu pertanyaan memakai 1 kredit, dan pesan dengan gambar memakai 2. Kalau kreditnya habis, semua fitur selain AI tetap bisa dipakai.', 'faq-kredit'],
  ['Apakah Invoult sudah bisa dipakai umum?', 'Invoult masih prototipe, tetapi kamu sudah bisa membuat akun dan mencobanya. Pembayaran paketnya masih simulasi, jadi tidak ada uang yang ditarik.'],
]
const HOP = 560

/** One question is open at a time, and the mascot sits on its card. It hops along when another one opens. */
export function Faq() {
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const mascot = useRef<HTMLDivElement>(null)
  const y = useRef<number>(null)
  useEffect(() => {
    const card = list.current!.querySelectorAll('details')[at]!, figure = mascot.current!
    const from = y.current ?? card.offsetTop, start = performance.now()
    const still = y.current === null || matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    // The card moves while the answers fold and unfold, so its place is read again every frame.
    const step = (now: number) => {
      const n = still ? 1 : Math.min(1, Math.max(0, now - start) / HOP), ease = n * n * (3 - 2 * n)
      y.current = from + (card.offsetTop - from) * ease
      figure.style.transform = `translateY(${y.current - 46 * Math.sin(Math.PI * n)}px)`
      if (n < 1) frame = requestAnimationFrame(step)
    }
    step(start)
    const size = new ResizeObserver(() => { if (performance.now() - start > HOP || still) step(start + HOP) })
    size.observe(list.current!)
    return () => { cancelAnimationFrame(frame); size.disconnect() }
  }, [at])
  return (
    <section className="lp-faq" id="faq">
      <h2>Yang sering ditanyakan</h2>
      <div className="lp-asks" ref={list}>
        <div className="lp-sitter" ref={mascot} aria-hidden="true">
          <Mark />
          <svg viewBox="0 0 80 84"><path d="M27 50V66q0 5-6 5M53 50V66q0 5 6 5M13 30Q4 36 6 46M67 30Q76 36 74 46" /><g><ellipse cx="31" cy="36" rx="4" ry="5.600" /><ellipse cx="49" cy="36" rx="4" ry="5.600" /></g></svg>
        </div>
        {QUESTIONS.map(([question, answer, id], i) => (
          <details key={question} name="faq" open={i === 0 || undefined} className={i === at ? 'at' : ''} onToggle={(e) => { if (e.currentTarget.open) setAt(i) }}>
            <summary>{question}<Icon name="plus" /></summary><p id={id}>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
