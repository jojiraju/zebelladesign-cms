import { Link } from 'react-router-dom'
import { DocEditor, RepeatList } from '../components/DocEditor'
import { SingleImage } from '../components/ImageUploader'
import { Field, Section } from '../components/ui'
import { BookOpen, Quote, Sparkles } from 'lucide-react'
import { RichField } from '../components/RichText'

interface Hero { textInImage?: boolean; imageUrl?: string; mobileImageUrl?: string; eyebrow?: string; heading: string; ctaLabel?: string; ctaHref?: string; secondaryLabel?: string; secondaryHref?: string }
/** Only the parts of the homepage document edited here; other keys (banners, older settings) are loaded and saved back unchanged. */
interface Home {
  hero: Hero
  brandStory: { eyebrow?: string; heading?: string; body?: string; imageUrl?: string; points?: { title: string; text: string }[] }
  editorialMessage?: string
}

const defaults: Home = {
  hero: { textInImage: true, heading: 'Designed to be remembered', ctaHref: '/shop' },
  brandStory: { eyebrow: 'Our Story', heading: '', body: '', points: [] }, editorialMessage: '',
}

export default function ContentPage() {
  return (
    <DocEditor<Home> endpoint="/api/admin/content/homepage" title="Homepage content" permission="content:write" defaults={defaults}
      subtitle="The brand story and editorial statement on the homepage and About page. Leave images empty to use the built-in placeholder artwork.">
      {(d, set) => (
        <>
          <p className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white/70 px-4 py-3 text-sm text-taupe-deep">
            <Sparkles size={15} className="text-gold-deep" />The banner slider at the top of the homepage is edited on the <Link to="/banners" className="link">Banners</Link> page. Best Sellers and New Arrivals come from the checkboxes in each product.
          </p>

          <Section title="Brand story (homepage &amp; About)" hint="Only state facts you can stand behind — avoid unverified claims about manufacturing, sustainability, artisans or heritage." icon={BookOpen} tone="amber" className="grid gap-4 sm:grid-cols-2">
            <Field label="Small label"><input className="field" value={d.brandStory.eyebrow ?? ''} onChange={(e) => set('brandStory', { ...d.brandStory, eyebrow: e.target.value })} /></Field>
            <Field label="Heading"><input className="field" value={d.brandStory.heading ?? ''} onChange={(e) => set('brandStory', { ...d.brandStory, heading: e.target.value })} /></Field>
            <RichField label="Story" className="sm:col-span-2" minHeight="10rem" value={d.brandStory.body ?? ''} onChange={(v) => set('brandStory', { ...d.brandStory, body: v })} placeholder="Tell the Zebella story…" />
            <div className="sm:col-span-2"><SingleImage label="Image (1200 × 1500 px, portrait 4 : 5)" hint="Shown in an arch-shaped frame with a rounded top, so keep the face away from the top corners." folder="content/story" value={d.brandStory.imageUrl} onChange={(u) => set('brandStory', { ...d.brandStory, imageUrl: u })} /></div>
            <div className="sm:col-span-2">
              <span className="label">Highlights (design philosophy, detail, fabric, experience…)</span>
              <RepeatList<{ title: string; text: string }> items={d.brandStory.points ?? []} max={4} addLabel="Add highlight" blank={{ title: '', text: '' }} onChange={(v) => set('brandStory', { ...d.brandStory, points: v })}
                render={(p, patch) => <div className="grid gap-3"><Field label="Title"><input className="field" value={p.title} onChange={(e) => patch({ title: e.target.value })} /></Field><Field label="Text"><textarea rows={2} className="field" value={p.text} onChange={(e) => patch({ text: e.target.value })} /></Field></div>} />
            </div>
          </Section>

          <Section title="Editorial statement" icon={Quote} tone="emerald">
            <Field label="Shown beside the 3D emblem (and as a quote if there are no verified testimonials)"><input className="field" value={d.editorialMessage ?? ''} onChange={(e) => set('editorialMessage', e.target.value)} /></Field>
          </Section>
        </>
      )}
    </DocEditor>
  )
}
