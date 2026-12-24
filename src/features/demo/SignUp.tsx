import { Dialog } from '../../components/Overlay'

/** Plain links out of the landing page's window: the login page belongs to the real app. */
const Links = () => <><a className="btn" href="/login" target="_top">Masuk</a><a className="btn primary" href="/register" target="_top">Daftar</a></>

export const SignUpDialog = () => (
  <Dialog title="Masuk untuk melanjutkan" footer={<Links />}>
    <p className="muted">Di demo ini kamu bisa melihat semua halaman. Untuk menambah, mengubah, atau bertanya ke asisten AI, masuk atau buat akun dulu.</p>
  </Dialog>
)

/** In place of the pages that are about an account. */
export const SignUpPage = () => (
  <div className="surface empty">
    <h2>Halaman ini butuh akun</h2>
    <p>Pengaturan, cadangan, Telegram, dan paket tersedia setelah kamu masuk.</p>
    <div className="heading-actions" style={{ justifyContent: 'center', marginTop: 16 }}><Links /></div>
  </div>
)
