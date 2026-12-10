'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { brandOf, brandText, type Brand } from '@/lib/brands';
import { LANGS, type Lang } from '@/lib/i18n';
import { LANG_SLUGS } from '@/lib/seo';
import { useLangIfKnown } from './I18n';
import { BASE_PATH } from '@/lib/demo';

const GIVE: Record<Lang, string> = {
  en: 'Have one to spare? Share it',
  'zh-TW': '有多的？分享出來',
  'zh-CN': '有多余的？分享出来',
  ja: '余っていたら譲る',
  ko: '남는 코드가 있나요? 나눠 주기',
  th: 'มีเหลือไหม? แบ่งปันเลย',
  vi: 'Có mã dư? Chia sẻ ngay',
};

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
        <Link href={`/give?product=${encodeURIComponent(brand.id)}`} className="brand-intro-give">
          {GIVE[lang]}
        </Link>
      </div>
    </section>
  );
}

/**
 * What the static HTML shows before the language is known (<I18n fallback>):
 * on a brand page (/muse/, /ja/muse/), its heading in the page's language,
 * so search engines read it; elsewhere nothing.
 */
export function StaticBrandIntro() {
  const parts = (usePathname() ?? '').split('/').filter(Boolean);
  const lang = parts.length === 2 ? LANGS.find((l) => l !== 'en' && LANG_SLUGS[l] === parts[0]) : parts.length === 1 ? 'en' : undefined;
  const brand = brandOf(parts[parts.length - 1]);
  return lang && brand ? <BrandIntro brand={brand} lang={lang} /> : null;
}
