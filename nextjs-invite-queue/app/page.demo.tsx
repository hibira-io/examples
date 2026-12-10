import type { Metadata } from 'next';
import { homeMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata: Metadata = SITE ? homeMetadata('en', SITE) : {};

// The queue is mounted once by layout.demo.tsx; this route carries the first
// page's metadata.
export default function DemoPage() {
  return null;
}
