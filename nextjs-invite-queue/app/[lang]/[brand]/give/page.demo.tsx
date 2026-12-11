import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BrandIntro from '@/components/BrandIntro';
import { LANGS, type Lang } from '@/lib/i18n';
import { LANG_SLUGS } from '@/lib/seo';
import { BRANDS, brandGiveMetadata, brandOf } from '@/lib/brands';

// A brand's share page in a language other than English: /ja/muse/give/
// (/ja/tools/invite-queue/muse/give/ on hibira.io). English is /muse/give/,
// in app/[lang]/[brand].
const OTHER = LANGS.filter((l) => l !== 'en');

export const dynamicParams = false;

export function generateStaticParams() {
  return OTHER.flatMap((l) => BRANDS.map((b) => ({ lang: LANG_SLUGS[l], brand: b.id })));
}

function langOf(slug: string): Lang | undefined {
  return OTHER.find((l) => LANG_SLUGS[l] === slug);
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; brand: string }> }): Promise<Metadata> {
  const { lang, brand } = await params;
  const b = brandOf(brand);
  const l = langOf(lang);
  return b && l ? brandGiveMetadata(b, l) : {};
}

export default async function BrandGivePage({ params }: { params: Promise<{ lang: string; brand: string }> }) {
  const { lang, brand } = await params;
  const b = brandOf(brand);
  const l = langOf(lang);
  if (!b || !l) notFound();
  return <BrandIntro brand={b} lang={l} />;
}
