import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Ruler, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { errMsg } from '../lib/util'
import { useToast } from './ui'
import { Tip } from './Tip'

export interface Img { url: string; path?: string; alt?: string }

const OK_IMG = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const OK_VIDEO = ['video/mp4', 'video/webm']
const MAX_IMG = 8 * 1024 * 1024
const MAX_VIDEO = 50 * 1024 * 1024

/** Quick client-side check of type and size (the server enforces the same limits), then upload. */
export async function uploadFile(file: File, folder: string, opts: { video?: boolean } = {}): Promise<Img> {
  const isVideo = OK_VIDEO.includes(file.type)
  if (opts.video ? !isVideo : !OK_IMG.includes(file.type)) throw new Error(opts.video ? 'Use an MP4 or WebM video.' : 'Use a JPG, PNG, WebP or AVIF image.')
  if (file.size > (opts.video ? MAX_VIDEO : MAX_IMG)) throw new Error(`File is too large (max ${opts.video ? 50 : 8} MB).`)
  const body = new FormData()
  body.append('file', file)
  body.append('folder', folder)
  body.append('kind', opts.video ? 'video' : 'image')
  return api<Img>('/api/admin/uploads', { method: 'POST', body })
}

/** Click-or-drop target shared by both editors. */
function DropZone({ busy, multiple, onFiles, className = '', children }: { busy: boolean; multiple?: boolean; onFiles(files: File[]): void; className?: string; children: React.ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <>
      <button type="button" disabled={busy} data-over={over} className={`dropzone grid place-items-center text-center ${className}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)) }}>
        {busy ? <span className="grid place-items-center gap-2 text-sm text-gold-deep"><Loader2 className="animate-spin" />Uploading…</span> : children}
      </button>
      <input ref={input} type="file" accept={OK_IMG.join(',')} multiple={multiple} hidden onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
    </>
  )
}

const Prompt = ({ text }: { text: string }) => (
  <span className="grid place-items-center gap-1.5 px-3 py-2">
    <span className="grid h-10 w-10 place-items-center rounded-full bg-gold-soft text-gold-deep"><ImagePlus size={20} /></span>
    <span className="text-sm font-semibold text-ink">{text}</span>
    <span className="text-xs text-taupe-deep">Click or drag &amp; drop · JPG, PNG, WebP, AVIF · max 8 MB</span>
  </span>
)

/** Multi-image gallery editor with reorder (first image is the primary/cover image). */
export function GalleryEditor({ images, onChange, folder, hint }: { images: Img[]; onChange(next: Img[]): void; folder: string; hint?: string }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function add(files: File[]) {
    if (!files.length) return
    setBusy(true)
    const added: Img[] = []
    for (const f of files) {
      try { added.push(await uploadFile(f, folder)) } catch (e) { toast(`${f.name}: ${errMsg(e)}`, 'error') }
    }
    if (added.length) onChange([...images, ...added])
    setBusy(false)
  }
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= images.length) return
    const next = [...images]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <div className="space-y-4">
      {hint && <SizeHint text={hint} />}
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.url + i} className="group relative overflow-hidden rounded-xl border border-line bg-cream shadow-sm transition hover:shadow-lg">
              <img src={img.url} alt={img.alt ?? ''} className="aspect-[3/4] w-full object-cover transition duration-300 group-hover:scale-105" />
              {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-espresso px-2.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.16em] text-[#e8cf9e] shadow">Cover</span>}
              <div className="absolute inset-x-0 bottom-0 flex translate-y-full justify-between bg-gradient-to-t from-black/70 to-transparent p-2 pt-6 text-white transition group-hover:translate-y-0 group-focus-within:translate-y-0 [@media(hover:none)]:translate-y-0">
                <Tip title="Move earlier" wrap><button type="button" aria-label="Move earlier" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-8 w-8 place-items-center rounded-lg bg-white/20 backdrop-blur hover:bg-white/35 disabled:opacity-30"><ArrowLeft size={15} /></button></Tip>
                <Tip title="Remove image"><button type="button" aria-label="Remove image" onClick={() => onChange(images.filter((_, k) => k !== i))} className="grid h-8 w-8 place-items-center rounded-lg bg-red-500/80 hover:bg-red-500"><Trash2 size={15} /></button></Tip>
                <Tip title="Move later" wrap><button type="button" aria-label="Move later" onClick={() => move(i, 1)} disabled={i === images.length - 1} className="grid h-8 w-8 place-items-center rounded-lg bg-white/20 backdrop-blur hover:bg-white/35 disabled:opacity-30"><ArrowRight size={15} /></button></Tip>
              </div>
            </li>
          ))}
        </ul>
      )}
      <DropZone busy={busy} multiple onFiles={(f) => void add(f)} className="w-full py-8"><Prompt text={images.length ? 'Add more images' : 'Upload product images'} /></DropZone>
    </div>
  )
}

/** Optional product video: preview, replace, remove. Reports uploads in progress so the form can wait for them. */
export function VideoField({ value, onChange, folder, label, onBusyChange }: { value?: string; onChange(url: string): void; folder: string; label: string; onBusyChange?(busy: boolean): void }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const working = (b: boolean) => { setBusy(b); onBusyChange?.(b) }
  async function pick(file?: File) {
    if (!file) return
    working(true)
    try { onChange((await uploadFile(file, folder, { video: true })).url); toast('Video uploaded') } catch (err) { toast(errMsg(err), 'error') }
    working(false)
  }
  return (
    <div>
      <span className="label">{label}</span>
      {value ? (
        <div className="flex flex-wrap items-start gap-4">
          <video key={value} src={value} controls muted playsInline preload="metadata" className="aspect-[9/16] w-40 rounded-xl border border-line bg-black object-cover" />
          <div className="flex flex-col gap-2">
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : 'Replace video'}</button>
            <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => onChange('')}>Remove video</button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={busy} className="dropzone grid w-full place-items-center py-6 text-center" onClick={() => input.current?.click()}>
          {busy
            ? <span className="grid place-items-center gap-2 text-sm text-gold-deep"><Loader2 className="animate-spin" />Uploading video… keep this page open</span>
            : <span className="grid place-items-center gap-1 px-3"><span className="text-sm font-semibold text-ink">Upload a video</span><span className="text-xs text-taupe-deep">Click to choose · MP4 or WebM · max 50 MB</span></span>}
        </button>
      )}
      {/* Cleared after each pick so choosing the same file again still uploads it. */}
      <input ref={input} type="file" accept={OK_VIDEO.join(',')} hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

/** Recommended size and how the website crops the picture, shown above an upload area. */
function SizeHint({ text }: { text: string }) {
  return <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-ivory px-2.5 py-1.5 text-xs leading-relaxed text-taupe-deep"><Ruler size={13} className="mt-0.5 shrink-0 text-gold-deep" />{text}</p>
}

/** Single image field (banners, categories, hero…). */
export function SingleImage({ value, onChange, folder, label, hint }: { value?: string; onChange(url: string): void; folder: string; label: string; hint?: string }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  async function pick(files: File[]) {
    const f = files[0]
    if (!f) return
    setBusy(true)
    try { onChange((await uploadFile(f, folder)).url) } catch (err) { toast(errMsg(err), 'error') }
    setBusy(false)
  }
  return (
    <div>
      <span className="label">{label}</span>
      {hint && <SizeHint text={hint} />}
      {value ? (
        <div className="group relative overflow-hidden rounded-xl border border-line bg-cream">
          <img src={value} alt="" className="mx-auto h-72 w-full object-contain" />
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/45 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:items-end [@media(hover:none)]:bg-transparent [@media(hover:none)]:pb-3 [@media(hover:none)]:opacity-100">
            <label className="btn btn-sm cursor-pointer">{busy ? 'Uploading…' : 'Replace'}<input type="file" accept={OK_IMG.join(',')} hidden onChange={(e) => { void pick(Array.from(e.target.files ?? [])); e.target.value = '' }} /></label>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => onChange('')}>Remove</button>
          </div>
          {busy && <div className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 className="animate-spin text-gold-deep" /></div>}
        </div>
      ) : (
        <DropZone busy={busy} onFiles={(f) => void pick(f)} className="h-40 w-full"><Prompt text="Upload image" /></DropZone>
      )}
    </div>
  )
}
