import { Root } from './layout';
import DemoQueuePage from '@/components/DemoQueuePage';

// The hosted demo's layout (next.config.ts: only *.demo.tsx files are routes
// in a demo build): the same page, with the queue mounted once here rather
// than by each route, so moving between Home, Queue, Share and a brand's
// page is a client-side change of view with nothing reloading. The routes
// only carry each address's metadata and static text (a brand's heading).
export { metadata, viewport } from './layout';

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <Root app={<DemoQueuePage />}>{children}</Root>;
}
