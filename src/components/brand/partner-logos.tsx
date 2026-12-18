import Image, { type StaticImageData } from 'next/image'
import { cn } from '@/lib/cn'
import aeiforoOnLight from './assets/aeiforo.png'
import aeiforoOnDark from './assets/aeiforo-on-dark.png'
import smartEsgOnLight from './assets/smartesg.png'
import smartEsgOnDark from './assets/smartesg-on-dark.png'

/*
 * Partner logos, from the official artwork (./assets). Each has a full-colour version for light
 * surfaces and an on-dark version whose dark wordmark turns light. They are static imports, so
 * they are served as hashed files under /_next/static and render on both the platform and the
 * passport host.
 *
 * `tone="auto"` follows the theme ([data-theme=dark]); pass `tone="onDark"` where the surface is
 * always dark (the console sidebar). Height comes from className, e.g. `h-5`.
 */

type Tone = 'auto' | 'onDark'

interface LogoProps {
  className?: string
  /** hide from assistive tech when the surrounding element already names it */
  decorative?: boolean
  tone?: Tone
}

function PartnerLogo({
  name,
  light,
  dark,
  className,
  decorative,
  tone = 'auto',
}: LogoProps & { name: string; light: StaticImageData; dark: StaticImageData }) {
  const img = (src: StaticImageData, extra?: string) => (
    <Image
      src={src}
      alt={decorative ? '' : name}
      aria-hidden={decorative || undefined}
      unoptimized
      draggable={false}
      className={cn('h-5 w-auto shrink-0 select-none', className, extra)}
    />
  )
  if (tone === 'onDark') return img(dark)
  return (
    <>
      {img(light, 'dark:hidden')}
      {img(dark, 'hidden dark:block')}
    </>
  )
}

/** Aeiforo wordmark (globe "o"). */
export function AeiforoLogo(props: LogoProps) {
  return <PartnerLogo name="Aeiforo" light={aeiforoOnLight} dark={aeiforoOnDark} {...props} />
}

/** SmartESG logo; the Chinese company-name line is omitted (illegible at these sizes). */
export function SmartEsgLogo(props: LogoProps) {
  return <PartnerLogo name="SmartESG" light={smartEsgOnLight} dark={smartEsgOnDark} {...props} />
}
