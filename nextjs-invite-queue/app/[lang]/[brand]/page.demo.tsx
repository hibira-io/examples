import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BrandIntro from '@/components/BrandIntro';
import { LANGS, type Lang } from '@/lib/i18n';
import { LANG_SLUGS } from '@/lib/seo';
import { BRANDS, brandGiveMetadata, brandMetadata, brandOf } from '@/lib/brands';

// Two segments are either
// - a brand's page in a language other than English: /ja/muse/ in the
//   build, /ja/tools/invite-queue/muse/ on hibira.io (lib/brands.ts), or
// - a brand's share page in English: /muse/give/ (the other languages are
//   app/[lang]/[brand]/give).
const OTHER = LANGS.filter((l) => l !== 'en');

export const dynamicParams = false;

export function generateStaticParams() {
  return [...OTHER.flatMap((l) => BRANDS.map((b) => ({ lang: LANG_SLUGS[l], brand: b.id }))), ...BRANDS.map((b) => ({ lang: b.id, brand: 'give' }))];
}

function langOf(slug: string): Lang | undefined {
  return OTHER.find((l) => LANG_SLUGS[l] === slug);
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; brand: string }> }): Promise<Metadata> {
  const { lang, brand } = await params;
  const give = brand === 'give' ? brandOf(lang) : undefined;
  if (give) return brandGiveMetadata(give, 'en');
  const b = brandOf(brand);
  const l = langOf(lang);
  return b && l ? brandMetadata(b, l) : {};
}

export default async function BrandPage({ params }: { params: Promise<{ lang: string; brand: string }> }) {
  const { lang, brand } = await params;
  const give = brand === 'give' ? brandOf(lang) : undefined;
  if (give) return <BrandIntro brand={give} lang="en" />;
  const b = brandOf(brand);
  const l = langOf(lang);
  if (!b || !l) notFound();
  return <BrandIntro brand={b} lang={l} />;
}
