import { Sparkles } from 'lucide-react'
import { DocEditor, RepeatList } from '../components/DocEditor'
import { SingleImage } from '../components/ImageUploader'
import { Field, Section } from '../components/ui'

/** One slide of the slider at the top of the homepage. Stored in the homepage document as `heroSlides` (`hero` mirrors slide 1). */
interface Hero { textInImage?: boolean; imageUrl?: string; mobileImageUrl?: string; eyebrow?: string; heading: string; ctaLabel?: string; ctaHref?: string; secondaryLabel?: string; secondaryHref?: string }
interface Home { hero: Hero; heroSlides?: Hero[] }

const FIRST: Hero = { textInImage: true, heading: 'Designed to be remembered', ctaHref: '/shop' }

/** Homepage banner slider. Edits only the slides; the rest of the homepage document is loaded and saved back unchanged. */
export default function BannersPage() {
  return (
    <DocEditor<Home> endpoint="/api/admin/content/homepage" title="Banners" permission="content:write" defaults={{ hero: FIRST }}
      subtitle="The banner slider at the top of the homepage. Upload finished artwork with the text and buttons in the image. With two or more banners it plays as a slider, in this order.">
      {(d, set) => {
        // Older content kept a single `hero`; show it as banner 1 until banners are saved.
        const slides = d.heroSlides ?? (d.hero?.imageUrl ? [d.hero] : [])
        // The storefront shows `heroSlides` when there are 2+, else `hero`: keep `hero` as the first slide so both agree.
        const setSlides = (v: Hero[]) => { set('heroSlides', v); set('hero', v[0] ?? FIRST) }
        return (
          <Section title="Homepage banners" hint={`${slides.length} of 8 · use the arrows to change the order. Changes go live when you save.`} icon={Sparkles} tone="rose" className="grid gap-4">
            <RepeatList<Hero> items={slides} onChange={setSlides} max={8} reorder itemLabel={(i) => `Banner ${i + 1}`} addLabel="Add banner"
              blank={{ textInImage: true, heading: '', ctaHref: '/shop' }}
              render={(h, patch) => (
                <div className="grid gap-4 sm:grid-cols-2">
                  <SingleImage label="Desktop image (2700 × 1000 px, 27 : 10)" folder="content/hero" value={h.imageUrl} onChange={(u) => patch({ imageUrl: u, textInImage: true })}
                    hint="Fills the full width on tablets and computers. Put the text and button in the picture, at least 100 px in from every edge." />
                  <SingleImage label="Mobile image (1080 × 1920 px, 9 : 16)" folder="content/hero" value={h.mobileImageUrl} onChange={(u) => patch({ mobileImageUrl: u, textInImage: true })}
                    hint="Fills the phone screen, shown as is with no text added. Put the text and button in the picture; keep the top 100 px clear for the menu and logo, and the bottom 200 px clear for the slider dots and the bottom bar." />
                  <Field label="Link" hint="Where visitors go when they tap the banner."><input className="field" placeholder="/shop" value={h.ctaHref ?? ''} onChange={(e) => patch({ ctaHref: e.target.value })} /></Field>
                  <Field label="Image description" hint="Read aloud by screen readers and used by search engines — what the banner says."><input className="field" value={h.heading ?? ''} onChange={(e) => patch({ heading: e.target.value })} /></Field>
                </div>
              )} />
          </Section>
        )
      }}
    </DocEditor>
  )
}
