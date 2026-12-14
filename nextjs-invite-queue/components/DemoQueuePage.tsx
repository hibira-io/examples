'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import QueueView, { type View } from '@/components/QueueView';
import { useT } from '@/components/I18n';
import { DEMO_API } from '@/lib/demo';
import { brandPageOf } from '@/lib/brands';

const VIEWS: View[] = ['get', 'give', 'vendor'];

/**
 * The view and brand an address is: /muse/ or /ja/muse/ → get a muse code,
 * /muse/give/ → share one, /vendor/ → vendor area, /, /ja/ → home. /get/
 * and /give/ (?product=) are only for a brand without its own page.
 */
export function viewOf(pathname: string): { view: View; brand?: string } {
  const page = brandPageOf(pathname);
  if (page) return { view: page.give ? 'give' : 'get', brand: page.brand.id };
  const last = pathname.split('/').filter(Boolean).pop() ?? '';
  if ((VIEWS as string[]).includes(last)) return { view: last as View };
  return { view: 'home' };
}

// The hosted demo: the app key and host come from the demo backend, which
// keeps the demo app's secret (page.tsx reads them from .env.local). Mounted
// once by layout.demo.tsx; the address picks the view.
export default function DemoQueuePage() {
  const t = useT();
  const { view, brand } = viewOf(usePathname() ?? '/');
  const [config, setConfig] = useState<{ key: string; host: string; port: number; tls: boolean; turnstile?: string; google?: string; providers?: string[] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${DEMO_API}/config`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setConfig, () => setFailed(true));
  }, []);

  if (failed) {
    return (
      <main className="queue">
        <p className="error">{t.demoUnavailable}</p>
      </main>
    );
  }
  if (!config) return null;
  return <QueueView appKey={config.key} host={config.host} port={config.port} tls={config.tls} view={view} turnstile={config.turnstile} brand={brand} google={config.google} providers={config.providers} />;
}
