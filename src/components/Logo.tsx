import { Link } from 'react-router-dom'

/**
 * Same lockup as the storefront header (zebelladesign-web Logo): the ZB monogram beside the wordmark.
 * `light` uses the pale-rose files for the dark sidebar and panels; `to` makes it a link (omit on the login page).
 */
export function Logo({ light = false, size = 'md', to, className = '' }: { light?: boolean; size?: 'sm' | 'md' | 'lg'; to?: string; className?: string }) {
  const sfx = light ? '-light' : ''
  const mark = { sm: 'h-7', md: 'h-10', lg: 'h-12' }[size]
  const word = { sm: 'h-3', md: 'h-[1.05rem]', lg: 'h-5' }[size]
  const body = (
    <>
      <img src={`/brand/logo-mark${sfx}.png`} alt="" width={500} height={414} className={`${mark} w-auto transition-transform duration-700 group-hover:-rotate-3 group-hover:scale-110 group-active:scale-95`} />
      <img src={`/brand/logo-wordmark${sfx}.png`} alt="" width={800} height={132} className={`${word} w-auto transition duration-500 group-hover:translate-x-0.5 group-hover:opacity-80`} />
    </>
  )
  const cls = `group inline-flex shrink-0 items-center ${size === 'sm' ? 'gap-2' : 'gap-3'} ${className}`
  return to
    ? <Link to={to} aria-label="Ze Bella — overview" className={cls}>{body}</Link>
    : <span role="img" aria-label="Ze Bella" className={cls}>{body}</span>
}
