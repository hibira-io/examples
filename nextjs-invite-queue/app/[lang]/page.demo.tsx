import type { Metadata } from 'next';
import DemoQueuePage from '@/components/DemoQueuePage';
import BrandIntro from '@/components/BrandIntro';
import { LANGS, type Lang } from '@/lib/i18n';
import { homeMetadata, LANG_SLUGS } from '@/lib/seo';
import { BRANDS, brandMetadata, brandOf } from '@/lib/brands';
import { SITE } from '@/lib/site';

// One segment after the first page is either a language or a brand:
// - /ja/, /zh-tw/ …: the first page in that language (English is /). On
//   hibira.io these are served at /ja/tools/invite-queue/.
// - /muse/, /sora/ …: a brand's page in English (lib/brands.ts); the other
//   languages are app/[lang]/[brand].
const OTHER = LANGS.filter((l) => l !== 'en');

export const dynamicParams = false;

export function generateStaticParams() {
  return [...OTHER.map((l) => ({ lang: LANG_SLUGS[l] })), ...BRANDS.map((b) => ({ lang: b.id }))];
}

function langOf(slug: string): Lang | undefined {
  return OTHER.find((l) => LANG_SLUGS[l] === slug);
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const brand = brandOf(lang);
  if (brand) return brandMetadata(brand, 'en');
  return SITE ? homeMetadata(langOf(lang) ?? 'en', SITE) : {};
}

export default async function LangPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const brand = brandOf(lang);
  if (brand) {
    return (
      <>
        <BrandIntro brand={brand} lang="en" />
        <DemoQueuePage view="get" brand={brand.id} />
      </>
    );
  }
  return <DemoQueuePage view="home" />;
}
