'use client';

import { usePathname } from 'next/navigation';
import { brandPageOf, brandText, type Brand } from '@/lib/brands';
import type { Lang } from '@/lib/i18n';
import { useLangIfKnown } from './I18n';
import { BASE_PATH } from '@/lib/demo';

/**
 * A brand page's heading and description (lib/brands.ts): in the page's own
 * language in the static HTML, then in the visitor's language like the rest
 * of the page.
 */
export default function BrandIntro({ brand, lang: pageLang }: { brand: Brand; lang: Lang }) {
  const lang = useLangIfKnown() ?? pageLang;
  const { description } = brandText(brand, lang);
  return (
    <section className="brand-intro" lang={lang}>
      <img className="product-icon" src={`${BASE_PATH}/products/${brand.icon}`} alt="" width={48} height={48} />
      <div>
        <h1>{brand.names[lang]}</h1>
        <p className="muted">{description}</p>
        {brand.note && <p className="brand-intro-note small">{brand.note[lang]}</p>}
      </div>
    </section>
  );
}

/**
 * What the static HTML shows before the language is known (<I18n fallback>):
 * on a brand page (/muse/, /ja/muse/, /muse/give/), its heading in the
 * page's language, so search engines read it; elsewhere nothing.
 */
export function StaticBrandIntro() {
  const page = brandPageOf(usePathname() ?? '');
  return page ? <BrandIntro brand={page.brand} lang={page.lang} /> : null;
}
