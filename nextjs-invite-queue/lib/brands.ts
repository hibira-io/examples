import type { Metadata } from 'next';
import type { Lang } from './i18n';
import { LANG_SLUGS } from './seo';
import { BASE, LOCALE_PREFIX, SITE } from './site';

// The brands that have their own page, /tools/invite-queue/<id>/ (and
// /ja/tools/invite-queue/<id>/ and so on), for search engines: one page
// per brand and language with its own title, description and canonical.
// Keep this list the same as invite_products in hibira-io/examples-infra
// (infra/variables.tf) and BRAND_PAGES in hibira-io/pusher-server
// (web/portal/src/lib/tools.ts, the sitemap). A brand the queue lists
// without a page here (a vendor's own) still works through /get?product=.

/** note: the brand's own rules worth knowing before lining up or giving (shown on its page and the give form). */
export type Brand = { id: string; icon: string; uses: number; names: Record<Lang, string>; note?: Record<Lang, string> };

export const BRANDS: Brand[] = [
  { id: 'claude-code', icon: 'claude-code.png', uses: 3, names: { en: "Claude Code guest passes", 'zh-TW': "Claude Code 分享碼", 'zh-CN': "Claude Code 分享码", ja: "Claude Code のゲストパス", ko: "Claude Code 게스트 패스", th: "Guest pass ของ Claude Code", vi: "Guest pass Claude Code" } },
  { id: 'sora', icon: 'sora.png', uses: 4, names: { en: "Sora invite codes", 'zh-TW': "Sora 邀請碼", 'zh-CN': "Sora 邀请码", ja: "Sora の招待コード", ko: "Sora 초대 코드", th: "โค้ดเชิญ Sora", vi: "Mã mời Sora" } },
  { id: 'genspark', icon: 'genspark.png', uses: 5, names: { en: "Genspark invite codes", 'zh-TW': "Genspark 邀請碼", 'zh-CN': "Genspark 邀请码", ja: "Genspark の招待コード", ko: "Genspark 초대 코드", th: "โค้ดเชิญ Genspark", vi: "Mã mời Genspark" } },
  { id: 'lovable', icon: 'lovable.png', uses: 5, names: { en: "Lovable invite codes", 'zh-TW': "Lovable 邀請碼", 'zh-CN': "Lovable 邀请码", ja: "Lovable の招待コード", ko: "Lovable 초대 코드", th: "โค้ดเชิญ Lovable", vi: "Mã mời Lovable" } },
  { id: 'windsurf', icon: 'windsurf.png', uses: 5, names: { en: "Windsurf referral codes", 'zh-TW': "Windsurf 推薦碼", 'zh-CN': "Windsurf 推荐码", ja: "Windsurf の紹介コード", ko: "Windsurf 추천 코드", th: "โค้ดแนะนำ Windsurf", vi: "Mã giới thiệu Windsurf" } },
  { id: 'replit', icon: 'replit.png', uses: 5, names: { en: "Replit referral codes", 'zh-TW': "Replit 推薦碼", 'zh-CN': "Replit 推荐码", ja: "Replit の紹介コード", ko: "Replit 추천 코드", th: "โค้ดแนะนำ Replit", vi: "Mã giới thiệu Replit" } },
  { id: 'bolt', icon: 'bolt.png', uses: 5, names: { en: "Bolt referral codes", 'zh-TW': "Bolt 推薦碼", 'zh-CN': "Bolt 推荐码", ja: "Bolt の紹介コード", ko: "Bolt 추천 코드", th: "โค้ดแนะนำ Bolt", vi: "Mã giới thiệu Bolt" } },
  { id: 'kling', icon: 'kling.png', uses: 5, names: { en: "Kling referral codes", 'zh-TW': "可靈 Kling 推薦碼", 'zh-CN': "可灵 Kling 推荐码", ja: "Kling の紹介コード", ko: "Kling 추천 코드", th: "โค้ดแนะนำ Kling", vi: "Mã giới thiệu Kling" } },
  { id: 'hailuo', icon: 'hailuo.png', uses: 5, names: { en: "Hailuo referral codes", 'zh-TW': "海螺 Hailuo 推薦碼", 'zh-CN': "海螺 Hailuo 推荐码", ja: "Hailuo の紹介コード", ko: "Hailuo 추천 코드", th: "โค้ดแนะนำ Hailuo", vi: "Mã giới thiệu Hailuo" } },
  { id: 'suno', icon: 'suno.png', uses: 5, names: { en: "Suno referral codes", 'zh-TW': "Suno 推薦碼", 'zh-CN': "Suno 推荐码", ja: "Suno の紹介コード", ko: "Suno 추천 코드", th: "โค้ดแนะนำ Suno", vi: "Mã giới thiệu Suno" } },
  { id: 'elevenlabs', icon: 'elevenlabs.png', uses: 5, names: { en: "ElevenLabs referral codes", 'zh-TW': "ElevenLabs 推薦碼", 'zh-CN': "ElevenLabs 推荐码", ja: "ElevenLabs の紹介コード", ko: "ElevenLabs 추천 코드", th: "โค้ดแนะนำ ElevenLabs", vi: "Mã giới thiệu ElevenLabs" } },
  { id: 'warp', icon: 'warp.png', uses: 5, names: { en: "Warp referral codes", 'zh-TW': "Warp 推薦碼", 'zh-CN': "Warp 推荐码", ja: "Warp の紹介コード", ko: "Warp 추천 코드", th: "โค้ดแนะนำ Warp", vi: "Mã giới thiệu Warp" } },
  { id: 'raycast', icon: 'raycast.png', uses: 1, names: { en: "Raycast referral codes", 'zh-TW': "Raycast 推薦碼", 'zh-CN': "Raycast 推荐码", ja: "Raycast の紹介コード", ko: "Raycast 추천 코드", th: "โค้ดแนะนำ Raycast", vi: "Mã giới thiệu Raycast" } },
  { id: 'granola', icon: 'granola.png', uses: 5, names: { en: "Granola referral codes", 'zh-TW': "Granola 推薦碼", 'zh-CN': "Granola 推荐码", ja: "Granola の紹介コード", ko: "Granola 추천 코드", th: "โค้ดแนะนำ Granola", vi: "Mã giới thiệu Granola" } },
  { id: 'kimi', icon: 'kimi.png', uses: 5, names: { en: "Kimi referral codes", 'zh-TW': "Kimi 推薦碼", 'zh-CN': "Kimi 推荐码", ja: "Kimi の紹介コード", ko: "Kimi 추천 코드", th: "โค้ดแนะนำ Kimi", vi: "Mã giới thiệu Kimi" } },
  { id: 'doubao', icon: 'doubao.png', uses: 5, names: { en: "Doubao referral codes", 'zh-TW': "豆包 推薦碼", 'zh-CN': "豆包 推荐码", ja: "Doubao の紹介コード", ko: "Doubao 추천 코드", th: "โค้ดแนะนำ Doubao", vi: "Mã giới thiệu Doubao" } },
  { id: 'felo', icon: 'felo.png', uses: 5, names: { en: "Felo referral codes", 'zh-TW': "Felo 推薦碼", 'zh-CN': "Felo 推荐码", ja: "Felo の紹介コード", ko: "Felo 추천 코드", th: "โค้ดแนะนำ Felo", vi: "Mã giới thiệu Felo" } },
  { id: 'tripo', icon: 'tripo.png', uses: 5, names: { en: "Tripo referral codes", 'zh-TW': "Tripo 推薦碼", 'zh-CN': "Tripo 推荐码", ja: "Tripo の紹介コード", ko: "Tripo 추천 코드", th: "โค้ดแนะนำ Tripo", vi: "Mã giới thiệu Tripo" } },
  { id: 'muse', icon: 'muse.png', uses: 30, note: { en: "Only new Muse accounts can redeem a code, within 48 hours of signing up (Settings > Redeem invite code). Giving one? Pick the uses left that your Muse invite panel shows.", 'zh-TW': "Muse 只有新帳號能兌換，而且要在註冊後 48 小時內（設定 > 兌換邀請碼）。要分享的話，人數請選你 Muse 邀請頁上顯示的剩餘次數。", 'zh-CN': "Muse 只有新账号能兑换，而且要在注册后 48 小时内（设置 > 兑换邀请码）。要分享的话，人数请选你 Muse 邀请页上显示的剩余次数。", ja: "Muse のコードを使えるのは新規アカウントだけで、登録から 48 時間以内です（設定 > 招待コードを使う）。譲るときは、Muse の招待画面に出ている残り回数を選んでください。", ko: "Muse 코드는 신규 계정만, 가입 후 48시간 안에 사용할 수 있습니다(설정 > 초대 코드 사용). 나눠 줄 때는 Muse 초대 화면에 표시된 남은 횟수를 선택하세요.", th: "Muse ใช้โค้ดได้เฉพาะบัญชีใหม่ ภายใน 48 ชั่วโมงหลังสมัคร (การตั้งค่า > ใช้โค้ดเชิญ) ถ้าจะแบ่งปัน ให้เลือกจำนวนครั้งที่เหลือตามที่หน้าคำเชิญของ Muse แสดง", vi: "Chỉ tài khoản Muse mới tạo mới đổi được mã, trong 48 giờ sau khi đăng ký (Cài đặt > Đổi mã mời). Khi tặng, hãy chọn số lượt còn lại hiển thị trong trang mời của Muse." }, names: { en: "Muse invite codes", 'zh-TW': "Muse 邀請碼", 'zh-CN': "Muse 邀请码", ja: "Muse の招待コード", ko: "Muse 초대 코드", th: "โค้ดเชิญ Muse", vi: "Mã mời Muse" } },
];

export const brandOf = (id: string | null | undefined): Brand | undefined => BRANDS.find((b) => b.id === id);

/** A brand page's title and description in one language. */
export function brandText(b: Brand, lang: Lang): { title: string; description: string } {
  const name = b.names[lang];
  const n = b.uses;
  switch (lang) {
    case 'zh-TW':
      return { title: `${name}：免費分享、排隊領取`, description: `有多的 ${name}就分享出來，需要的人排隊依序領取。${n > 1 ? `一組可給 ${n} 人，` : ''}免費，也能在聊天室邊等邊聊。` };
    case 'zh-CN':
      return { title: `${name}：免费分享、排队领取`, description: `有多余的 ${name}就分享出来，需要的人排队按顺序领取。${n > 1 ? `一组可给 ${n} 人，` : ''}免费，还能在聊天室边等边聊。` };
    case 'ja':
      return { title: `${name}：無料で譲る・並んでもらう`, description: `余った${name}は譲って、欲しい人は列に並ぶだけ。順番に届きます。${n > 1 ? `1 つのコードを ${n} 人まで。` : ''}無料で、待つ間はチャットもできます。` };
    case 'ko':
      return { title: `${name}: 무료로 나누고 줄 서서 받기`, description: `남는 ${name}는 나눠 주고, 필요하면 줄을 서세요. 순서대로 전달됩니다. ${n > 1 ? `코드 하나를 ${n}명까지. ` : ''}무료이며 기다리는 동안 채팅도 할 수 있습니다.` };
    case 'th':
      return { title: `${name}: แบ่งปันและต่อคิวรับฟรี`, description: `มี${name}เหลือก็แบ่งปัน อยากได้ก็มาต่อคิว ส่งให้ตามลำดับ${n > 1 ? ` โค้ดหนึ่งใช้ได้ ${n} คน` : ''} ฟรี และแชทระหว่างรอได้` };
    case 'vi':
      return { title: `${name}: chia sẻ và xếp hàng nhận miễn phí`, description: `Có ${name} dư thì tặng, cần thì xếp hàng, mã được gửi lần lượt.${n > 1 ? ` Mỗi mã dùng cho ${n} người.` : ''} Miễn phí, có phòng chat trong lúc chờ.` };
    default:
      return { title: `${name}: give one, or line up for one free`, description: `Have spare ${name}? Give them away. Need one? Get in line, and codes go out in turn.${n > 1 ? ` Each code goes to ${n} people.` : ''} Free, with a chat room while you wait.` };
  }
}

/** A brand page's address in a language on the hosted copy. */
export function brandUrl(id: string, lang: Lang): string | undefined {
  if (!SITE) return undefined;
  if (lang === 'en') return `${SITE}${id}/`;
  const slug = LANG_SLUGS[lang];
  return LOCALE_PREFIX ? `https://hibira.io/${slug}${BASE}/${id}/` : `${SITE}${slug}/${id}/`;
}

const OG_LOCALES: Record<Lang, string> = { en: 'en_US', 'zh-TW': 'zh_TW', 'zh-CN': 'zh_CN', ja: 'ja_JP', ko: 'ko_KR', th: 'th_TH', vi: 'vi_VN' };

/** A brand page's metadata in one language. */
export function brandMetadata(b: Brand, lang: Lang): Metadata {
  if (!SITE) return {};
  const { title, description } = brandText(b, lang);
  const url = brandUrl(b.id, lang)!;
  const languages: Record<string, string> = Object.fromEntries((Object.keys(LANG_SLUGS) as Lang[]).map((l) => [l, brandUrl(b.id, l)!]));
  languages['x-default'] = brandUrl(b.id, 'en')!;
  const image = { url: `${SITE}og-${LANG_SLUGS[lang]}.png`, width: 1200, height: 630, alt: title };
  return {
    title: `${title} | Hibira`,
    description,
    alternates: { canonical: url, languages },
    openGraph: { title, description, url, siteName: 'Hibira', type: 'website', locale: OG_LOCALES[lang], images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
}

/**
 * Where a brand's page is in the app (before the base path): /muse/ to get
 * a code, /muse/give/ to share one; under a language prefix (/ja/muse/give/)
 * when `pathname` has one, so moving between them keeps the page's language.
 */
export function brandHref(id: string, give = false, pathname = ''): string {
  const first = pathname.split('/').filter(Boolean)[0] ?? '';
  const prefix = first && first !== LANG_SLUGS.en && Object.values(LANG_SLUGS).includes(first) ? `/${first}` : '';
  return `${prefix}/${id}/${give ? 'give/' : ''}`;
}

/** The brand page an address is, if any: /muse/, /muse/give/, /ja/muse/, /ja/muse/give/. */
export function brandPageOf(pathname: string): { brand: Brand; lang: Lang; give: boolean } | undefined {
  const parts = pathname.split('/').filter(Boolean);
  const give = parts[parts.length - 1] === 'give';
  if (give) parts.pop();
  const lang = parts.length === 1 ? 'en' : parts.length === 2 ? (Object.keys(LANG_SLUGS) as Lang[]).find((l) => l !== 'en' && LANG_SLUGS[l] === parts[0]) : undefined;
  const brand = brandOf(parts[parts.length - 1]);
  return lang && brand ? { brand, lang, give } : undefined;
}

/** A brand's share page (/muse/give/): the brand page's metadata, not indexed on its own. */
export function brandGiveMetadata(b: Brand, lang: Lang): Metadata {
  return { ...brandMetadata(b, lang), robots: { index: false, follow: true } };
}
