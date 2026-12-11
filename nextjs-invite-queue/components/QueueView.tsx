'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Pusher from 'pusher-js';
import { useLang, useT } from './I18n';
import HeroGlobe from './HeroGlobe';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { brandHref, brandOf } from '@/lib/brands';
import { track } from './Analytics';
import { ASK_URL, askBrand, hasSupport, openSupport } from './LiveChat';
import { api, ApiError } from '@/lib/api';
import VendorPanel, { VendorIntro } from './Vendor';
import { VENDOR_STRINGS } from '@/lib/vendor-strings';
import { API, AUTH_URL, BASE_PATH, SIGNUP_URL, SOURCE_URL, iconUrl } from '@/lib/demo';
import type { ErrorCode } from '@/lib/strings';
import type { Lang } from '@/lib/i18n';

// The whole page: the line, the email sign-in, giving codes and the chat.
// It reads everything from GET /state and reads it again when Hibira says
// something changed: "state" on the public channel invite-queue, "me" on
// the person's own private channel. Chat messages arrive in full.

type Product = {
  id: string;
  name: string;
  names?: Record<string, string>;
  icon?: string;
  hosts?: string[];
  kind?: 'invite' | 'referral';
  official?: boolean;
  uses?: number;
  open: number;
  waiting: number;
};
type Message = { id: number; uid: string; name: string; text: string; at: number };
type Taken = { id: number; product: string; value: string; takenAt: number; report: 'ok' | 'bad' | null; canReport: boolean };
type Given = { id: number; product: string; state: 'open' | 'offered' | 'taken'; at: number; report: 'ok' | 'bad' | null; uses?: number; taken?: number; offered?: number };
type Me = {
  uid: string;
  email: string;
  /** How they signed in: "email" (a code or Google), "line" or "facebook" (no email kept). */
  via?: string;
  name: string;
  admin: boolean;
  blocked: boolean;
  newGiver?: boolean;
  cooldownUntil: number;
  cooldowns?: Record<string, number>;
  entry: null | Place;
  entries?: Place[];
  taken: Taken[];
  given: Given[];
};
type Place = { product?: string; state: 'waiting' | 'offered'; products: string[]; ahead: number; offer: null | { product: string; deadline: number } };
type State = { products: Product[]; waiting: number; served: number; holdHours: number; chat: Message[]; me: Me | null };

const TOKEN = 'invite-queue-token';
// Which provider a LINE or Facebook sign-in left for (for the login event).
const PROVIDER_KEY = 'invite-queue-provider';
const PROVIDER_NAMES: Record<string, string> = { line: 'LINE', facebook: 'Facebook' };
const CHANNEL = 'invite-queue';

function readToken() {
  try {
    return localStorage.getItem(TOKEN) ?? '';
  } catch {
    return '';
  }
}

function writeToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN, token);
    else localStorage.removeItem(TOKEN);
  } catch {}
}

export default function QueueView({
  appKey,
  host,
  port,
  tls,
  view,
  turnstile = '',
  brand,
  google = '',
  providers = [],
}: {
  appKey: string;
  host: string;
  port: number;
  tls: boolean;
  view: View;
  /** Cloudflare Turnstile site key: when set, sending an email code needs the check. */
  turnstile?: string;
  /** On a brand's own page (app/[lang], lib/brands.ts): the brand this page is about. */
  brand?: string;
  /** Google OAuth client ID: when set, the sign-in card has a "Sign in with Google" button too. */
  google?: string;
  /** "line" and "facebook" when the demo backend has them set up (its /config). */
  providers?: string[];
}) {
  const t = useT();
  const lang = useLang();
  const [state, setState] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [online, setOnline] = useState(0);
  const [live, setLive] = useState(false);
  const [error, setError] = useState('');
  const tokenRef = useRef('');
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const s = await api<State>('/state', tokenRef.current);
      if (tokenRef.current && !s.me) {
        writeToken('');
        tokenRef.current = '';
      }
      setState(s);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  // Many people read again after each change: spread them over a moment.
  const refreshSoon = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(load, 200 + Math.random() * 1500);
  }, [load]);

  useEffect(() => {
    // Back from LINE or Facebook (the demo backend's invite-queue-oauth.js):
    // the session, or why there is none, is in the fragment.
    const back = new URLSearchParams(window.location.hash.slice(1));
    const fresh = back.get('iq_token');
    const why = back.get('iq_auth');
    if (fresh || why) {
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
      const method = sessionStorage.getItem(PROVIDER_KEY) ?? 'provider';
      sessionStorage.removeItem(PROVIDER_KEY);
      if (fresh) {
        writeToken(fresh);
        track('login', { method });
      } else if (why === 'banned') setError(t.errors.banned);
      else if (why === 'expired') setError(t.errors.provider_expired);
      else if (why !== 'cancelled') setError(t.errors.provider);
    }
    const saved = readToken();
    tokenRef.current = saved;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const [pusher, setPusher] = useState<Pusher | null>(null);
  useEffect(() => {
    const p = new Pusher(appKey, {
      wsHost: host,
      wsPort: port,
      wssPort: port,
      forceTLS: tls,
      enabledTransports: ['ws', 'wss'],
      cluster: '',
      channelAuthorization: {
        endpoint: AUTH_URL,
        transport: 'ajax',
        customHandler: ({ socketId, channelName }, callback) => {
          fetch(AUTH_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Bearer ${tokenRef.current}` },
            body: new URLSearchParams({ socket_id: socketId, channel_name: channelName }),
          })
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
            .then(
              (data) => callback(null, data),
              (err) => callback(err, null),
            );
        },
      },
    });
    p.connection.bind('state_change', (s: { current: string }) => setLive(s.current === 'connected'));
    // Back after a dropped connection: catch up on what was missed.
    p.connection.bind('connected', load);
    const ch = p.subscribe(CHANNEL);
    ch.bind('pusher:subscription_count', (d: { subscription_count: number }) => setOnline(d.subscription_count));
    ch.bind('state', refreshSoon);
    ch.bind('chat', (m: Message) => setState((s) => (s && !s.chat.some((x) => x.id === m.id) ? { ...s, chat: [...s.chat, m].slice(-100) } : s)));
    ch.bind('chat-removed', ({ id }: { id: number }) => setState((s) => (s ? { ...s, chat: s.chat.filter((m) => m.id !== id) } : s)));
    setPusher(p);
    return () => {
      p.disconnect();
      setPusher(null);
    };
  }, [appKey, host, port, tls, load, refreshSoon]);

  const uid = state?.me?.uid;
  const products = state?.products;
  // A brand picked on the first page (?product=) is the one this page is
  // about: show it instead of every brand again.
  const [chosen, setChosen] = useState<string | null>(null);
  // On a brand's page: get in line for it (/muse/) or share a code of it
  // (/muse/give/). An older ?mode=give link moves to /muse/give/.
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const mode: 'get' | 'give' = brand && view === 'give' ? 'give' : 'get';
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!brand || view === 'give' || params.get('mode') !== 'give') return;
    params.delete('mode');
    const rest = params.toString();
    router.replace(brandHref(brand, true, pathname) + (rest ? `?${rest}` : ''));
  }, [brand, view, pathname, router]);
  useEffect(() => {
    setChosen(products && view !== 'home' ? (brand && products.some((p) => p.id === brand) ? brand : chosenProduct(products)) : null);
  }, [products, view, brand]);
  useEffect(() => {
    if (!uid || !pusher) return;
    const name = `private-invite-queue-${uid}`;
    const ch = pusher.subscribe(name);
    const seen = { offer: false };
    ch.bind('me', () => {
      api<State>('/state', tokenRef.current).then(
        (s) => {
          setState(s);
          const offer = s.me?.entry?.offer;
          if (offer && !seen.offer) {
            seen.offer = true;
            const p = products?.find((x) => x.id === offer.product);
            notify(t.notifyTitle, t.notifyBody(p?.names?.[lang] || p?.name || offer.product));
          }
        },
        () => {},
      );
    });
    return () => pusher.unsubscribe(name);
  }, [pusher, uid, t, products, lang]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
      setError('');
      try {
        return await fn();
      } catch (err) {
        const code = err instanceof ApiError ? err.code : 'network';
        if (code === 'sign_in') {
          writeToken('');
          tokenRef.current = '';
          load();
        }
        setError(t.errors[code as ErrorCode] ?? t.errors.network);
        return undefined;
      }
    },
    [t, load],
  );

  const pending = useRef(new Set<string>());
  const call = useCallback(
    async (path: string, body: unknown = {}) => {
      if (pending.current.has(path)) return undefined;
      pending.current.add(path);
      try {
        const res = await run(() => api<{ me?: Me } & Record<string, unknown>>(path, tokenRef.current, body));
        if (res?.me) setState((s) => (s ? { ...s, me: res.me! } : s));
        return res;
      } finally {
        pending.current.delete(path);
      }
    },
    [run],
  );

  const signedIn = (newToken: string, me: Me) => {
    writeToken(newToken);
    tokenRef.current = newToken;
    setState((s) => (s ? { ...s, me } : s));
    load();
  };

  const signOut = async () => {
    await api('/auth/logout', tokenRef.current, {}).catch(() => {});
    writeToken('');
    tokenRef.current = '';
    setState((s) => (s ? { ...s, me: null } : s));
  };

  if (failed && !state) {
    return (
      <main className="queue">
        <p className="error">{t.demoUnavailable}</p>
    </main>
    );
  }
  if (!state) return null;
  const me = state.me;
  const name = (id: string) => {
    const p = state.products.find((x) => x.id === id);
    return p?.names?.[lang] || p?.name || id;
  };

  const chosenP = chosen ? state.products.find((p) => p.id === chosen) : undefined;

  const directory = availableFirst(state.products);
  // Get and Give start with the brand: pick it first, then sign in or fill the form.
  const hasOffer = Boolean((me?.entries ?? (me?.entry ? [me.entry] : [])).some((p) => p.offer));
  const pickFirst = !chosenP && (view === 'get' ? !me?.entry : view === 'give');
  // A brand's own page to get (/muse/) or share (/muse/give/) a code; a
  // brand without one (a vendor's own) uses /get?product= and /give?product=.
  const pageHref = (id: string, give = false) => (brandOf(id) ? brandHref(id, give, pathname) : `/${give ? 'give' : 'get'}?product=${encodeURIComponent(id)}`);
  // The brand the signed-in person is lined up for, if any.
  const myBrand = me?.entry ? me.entry.offer?.product ?? me.entry.product ?? me.entry.products[0] : undefined;
  const myHref = myBrand ? pageHref(myBrand) : undefined;
  const nav = (
    <nav className="tabs" aria-label={t.title}>
      {(
        [
          ['/', 'home', t.navBrands],
          ...(myHref ? ([[myHref, 'mine', t.navMine]] as const) : []),
          ['/vendor', 'vendor', VENDOR_STRINGS[lang].tab],
        ] as const
      ).map(([href, v, label]) => {
        const on = v === 'mine' ? Boolean(brand && brand === myBrand && mode === 'get') || (!brand && view === 'get') : v === 'home' ? (brand ? brand !== myBrand || mode === 'give' : view === 'home' || view === 'give') : view === v;
        return (
          <Link key={v} href={href} className={'tab' + (on ? ' tab-on' : '')} aria-current={on ? 'page' : undefined}>
            {label}
            {v === 'mine' && !on && me?.entry?.state === 'offered' && <span className="tab-alert" aria-hidden="true" />}
          </Link>
        );
      })}
    </nav>
  );
  const stats = (
    <ul className="stats" aria-live="polite">
      <li>
        <span className={'status-dot' + (live ? ' on' : '')} aria-hidden="true" />
        <strong>{t.online(Math.max(online, 1))}</strong>
      </li>
      <li>
        <strong>{t.inLine(state.waiting)}</strong>
      </li>
      <li>
        <strong>{t.served(state.served)}</strong>
      </li>
    </ul>
  );

  const rules = (
    <section className="card rules">
      <h2>{t.rulesTitle}</h2>
      <ul>
        {t.rules(state.holdHours).map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </section>
  );
  const powered = (
    <section className="card powered">
      <h2>{t.poweredTitle}</h2>
      <p>{t.poweredBody}</p>
      <p className="actions">
        <a className="button primary" href={SIGNUP_URL} onClick={() => track('signup_click', { source: 'invite_queue' })}>
          {t.poweredCta}
        </a>
        <a href={SOURCE_URL}>{t.poweredSource}</a>
      </p>
    </section>
  );

  return (
    <main className={'queue' + (brand ? ' queue-brand' : '')}>
      {brand ? (
        // A brand's page: its heading is BrandIntro above; here just the live numbers.
        <div className="live-bar">{stats}</div>
      ) : (
        <header className={'hero' + (view === 'home' ? '' : ' hero-compact')}>
          <HeroGlobe />
          <div className="hero-top">
            <img className="hero-logo" src={`${BASE_PATH}/brand/invite-queue.svg`} alt="" width={64} height={64} />
            <span className={'status' + (live ? ' status-connected' : '')}>{live ? t.live : t.offline}</span>
          </div>
          <h1>{t.title}</h1>
          <p className="hero-lead">{t.subtitle}</p>
          {stats}
        </header>
      )}

      {nav}

      {me?.entry?.state === 'offered' && myHref && !(brand === myBrand && mode === 'get') && (
        <Link href={myHref} className="turn-banner">
          {t.turnBanner}
        </Link>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {view === 'home' || pickFirst ? (
        <Directory products={directory} name={name} href={pageHref} lang={lang} give={view === 'give'} />
      ) : view === 'vendor' ? (
        <div className="vendor-page">
          {!me ? (
            <>
              <VendorIntro />
              <SignIn lang={lang} onDone={signedIn} run={run} turnstile={turnstile} google={google} providers={providers} />
            </>
          ) : (
            <>
              <Account me={me} call={call} onSignOut={signOut} />
              <VendorPanel token={tokenRef.current} listed={state.products} />
            </>
          )}
        </div>
      ) : (
        // A brand picked: what to do on the left, the account and the rules beside it.
        <div className="workspace">
          <div className="col">
            {chosenP && (
              <section className="card chosen" aria-labelledby="chosen-title">
                <div className={'chosen-row' + (brand ? ' chosen-row-brand' : '')}>
                  {!brand && <ProductIcon product={chosenP} size={40} />}
                  <span className={brand ? 'sr-only' : 'chosen-main'}>
                    <span className="product-card-name" id="chosen-title">
                      {name(chosenP.id)}
                      {chosenP.official && <span className="official">{VENDOR_STRINGS[lang].official}</span>}
                    </span>
                    <span className="product-card-rule">{t.cardRule(chosenP.uses ?? 1)}</span>
                  </span>
                  <span className="product-card-counts">
                    <span>
                      <strong>{chosenP.open}</strong> {t.colCodes}
                    </span>
                    <span>
                      <strong>{chosenP.waiting}</strong> {t.colWaiting}
                    </span>
                  </span>
                  {brand && (
                    <div className="segmented" role="tablist">
                      <Link href={brandHref(brand, false, pathname)} role="tab" aria-selected={mode === 'get'} className={mode === 'get' ? 'on' : ''} scroll={false}>
                        {t.modeGet}
                      </Link>
                      <Link href={brandHref(brand, true, pathname)} role="tab" aria-selected={mode === 'give'} className={mode === 'give' ? 'on' : ''} scroll={false}>
                        {t.modeGive}
                      </Link>
                    </div>
                  )}
                </div>
              </section>
            )}

            {!me ? (
              <SignIn lang={lang} onDone={signedIn} run={run} turnstile={turnstile} google={google} providers={providers} title={chosenP && view === 'get' ? t.signInFor(name(chosenP.id)) : undefined} />
            ) : view === 'get' ? (
              <>
                {/* The code just taken comes first; an offer waiting to be taken comes before it. */}
                {me.taken.length > 0 && !hasOffer && <TakenList me={me} call={call} name={name} />}
                <Line me={me} products={directory} call={call} name={name} lang={lang} preset={chosen ?? undefined} />
                {me.taken.length > 0 && hasOffer && <TakenList me={me} call={call} name={name} />}
              </>
            ) : (
              <Give me={me} products={state.products} call={call} name={name} preset={chosen ?? undefined} onBrandPage={Boolean(brand)} />
            )}
            {me && <Account me={me} call={call} onSignOut={signOut} />}
            {rules}
          </div>
          <div className="col">
            {/* On a wide screen the chat fills this column; on a phone it is the floating button. */}
            <div className="chat-inline">
              <Chat messages={state.chat} me={me} call={call} />
              <SupportLink />
            </div>
            {powered}
          </div>
        </div>
      )}

      {view !== 'vendor' && (view === 'home' || pickFirst) && (
        <div className="info-row">
          {me && <Account me={me} call={call} onSignOut={signOut} />}
          {rules}
          {powered}
        </div>
      )}
      {view !== 'vendor' && <ChatDock messages={state.chat} me={me} call={call} online={online} phoneOnly={view !== 'home' && !pickFirst} />}
    </main>
  );
}

function chosenProduct(products: Product[]): string | null {
  const id = new URLSearchParams(window.location.search).get('product');
  return id && products.some((p) => p.id === id) ? id : null;
}

function notify(title: string, body: string) {
  document.title = `● ${title}`;
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
  } catch {}
}

type Run = <T>(fn: () => Promise<T>) => Promise<T | undefined>;
/** Spare places at which the share form says codes go out in turns. */
const SUPPLY_NOTE_MIN = 3;

type Call = (path: string, body?: unknown) => Promise<({ me?: Me } & Record<string, unknown>) | undefined>;

function SignIn({
  lang,
  onDone,
  run,
  turnstile,
  google,
  providers,
  title,
}: {
  lang: string;
  onDone: (token: string, me: Me) => void;
  run: Run;
  turnstile: string;
  google: string;
  providers: string[];
  /** The card's heading, when it says what signing in is for. */
  title?: string;
}) {
  const t = useT();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const human = useTurnstile(turnstile, lang);
  const waiting = human.on && !human.token;

  const inFlight = useRef(false);
  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const ok = await run(() => api('/auth/start', '', { email, lang, human: human.token || undefined }));
    inFlight.current = false;
    setBusy(false);
    human.reset();
    if (ok) setSent(true);
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const res = await run(() => api<{ token: string; me: Me }>('/auth/verify', '', { email, code, lang }));
    if (res) track('login', { method: 'email_code' });
    inFlight.current = false;
    setBusy(false);
    if (res) onDone(res.token, res.me);
  };

  const offered = providers.filter((p) => p in PROVIDER_NAMES);
  // Where LINE or Facebook sends the person back: this page, as it is now.
  const [pageUrl, setPageUrl] = useState('');
  useEffect(() => setPageUrl(window.location.href.split('#')[0]), []);

  const withGoogle = async (credential: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const res = await run(() => api<{ token: string; me: Me }>('/auth/google', '', { credential, lang }));
    if (res) track('login', { method: 'google' });
    inFlight.current = false;
    setBusy(false);
    if (res) onDone(res.token, res.me);
  };

  return (
    <section className="card">
      <h2>{title ?? (google || offered.length ? t.signInAny : t.signInTitle)}</h2>
      <p className="muted small">{t.signInHint}</p>
      {(google || offered.length > 0) && !sent && (
        <>
          {google && <GoogleButton clientId={google} lang={lang} onCredential={withGoogle} />}
          {offered.map((p) => (
            <a
              key={p}
              className={`provider-button provider-${p}`}
              href={`${API}/auth/${p}/start?${new URLSearchParams({ return: pageUrl, lang })}`}
              onClick={(e) => {
                sessionStorage.setItem(PROVIDER_KEY, p);
                // The view may have changed without a reload: come back to the page as it is now.
                e.currentTarget.href = `${API}/auth/${p}/start?${new URLSearchParams({ return: window.location.href.split('#')[0], lang })}`;
              }}
            >
              <ProviderLogo id={p} />
              <span>{t.continueWith(PROVIDER_NAMES[p])}</span>
            </a>
          ))}
          <p className="or small muted" aria-hidden="true">
            <span>{t.orEmail}</span>
          </p>
        </>
      )}
      {human.on && <div ref={human.ref} className="human" />}
      {!sent ? (
        <form onSubmit={send} className="row">
          <label className="grow">
            <span className="sr-only">{t.email}</span>
            <input type="email" required autoComplete="email" placeholder={t.email} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="primary" disabled={busy || waiting}>
            {t.sendCode}
          </button>
        </form>
      ) : (
        <>
          <p className="small">{t.codeSent(email)}</p>
          <form onSubmit={verify} className="row">
            <label className="grow">
              <span className="sr-only">{t.codeLabel}</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]{6,7}"
                maxLength={7}
                required
                placeholder={t.codeLabel}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button className="primary" disabled={busy}>
              {t.verify}
            </button>
          </form>
          <p className="links small">
            <button type="button" className="link" onClick={() => send()} disabled={busy || waiting}>
              {t.resend}
            </button>
            <button type="button" className="link" onClick={() => (setSent(false), setCode(''))}>
              {t.changeEmail}
            </button>
          </p>
        </>
      )}
    </section>
  );
}

function Account({ me, call, onSignOut }: { me: Me; call: Call; onSignOut: () => void }) {
  const t = useT();
  const [name, setName] = useState(me.name);
  useEffect(() => setName(me.name), [me.name]);
  return (
    <section className="card">
      <p className="row between small">
        <span className="muted">{me.via && me.via !== 'email' && !me.email ? t.signedInWith(PROVIDER_NAMES[me.via] ?? me.via) : t.signedInAs(me.email)}</span>
        <button type="button" className="link" onClick={onSignOut}>
          {t.signOut}
        </button>
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          call('/me', { name });
        }}
      >
        <label className="grow">
          <span className="small muted">{t.nameLabel}</span>
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="secondary" disabled={name.trim() === me.name}>
          {t.save}
        </button>
      </form>
    </section>
  );
}

function availableFirst(products: Product[]) {
  return [...products.filter((p) => p.open > 0), ...products.filter((p) => !(p.open > 0))];
}

function Line({ me, products, call, name, lang, preset }: { me: Me; products: Product[]; call: Call; name: (id: string) => string; lang: string; preset?: string }) {
  const t = useT();
  const places = me.entries ?? (me.entry ? [me.entry] : []);
  const placeOf = (p: Place) => p.product ?? p.products[0];
  const cooldowns = me.cooldowns ?? {};
  const [pick, setPick] = useState('');
  const [ask, setAsk] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const chosen = preset ?? chosenProduct(products);
    setPick((p) => (preset ? preset : p || chosen || products[0]?.id || ''));
  }, [products, preset]);
  const offers = places.filter((p) => p.offer);
  useEffect(() => {
    if (!offers.length) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [offers.length]);
  const fmt = (at: number, withDate = false) =>
    new Intl.DateTimeFormat(lang, withDate ? { dateStyle: 'medium', timeStyle: 'short' } : { timeStyle: 'short' }).format(new Date(at));

  const join = async () => {
    if (ask && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    const joined = await call('/queue/join', { product: pick });
    if (joined) track('join_queue', { products: pick });
  };
  const waitUntil = cooldowns[pick] ?? 0;
  // More codes than people (Muse): no line to speak of, so one tap joins and shows the code.
  const picked = products.find((p) => p.id === pick);
  const instant = Boolean(picked && picked.open > picked.waiting);
  const claim = async () => {
    const res = await call('/queue/join', { product: pick });
    if (!res) return;
    track('join_queue', { products: pick, instant: 1 });
    const mine = res.me?.entries ?? (res.me?.entry ? [res.me.entry] : []);
    if (mine.some((p) => p.offer && p.offer.product === pick)) await call('/offer/take', { product: pick });
  };

  return (
    <>
      {offers.map((p) => {
        const offer = p.offer!;
        const left = Math.max(0, offer.deadline - now);
        const h = Math.floor(left / 3_600_000);
        const m = Math.floor((left % 3_600_000) / 60_000);
        const sec = Math.floor((left % 60_000) / 1000);
        return (
          <section key={offer.product} className="card turn" aria-live="assertive">
            <h2>{t.turnTitle(name(offer.product))}</h2>
            <p className="countdown">
              {h}:{String(m).padStart(2, '0')}:{String(sec).padStart(2, '0')}
            </p>
            <p className="small">{t.turnHint(fmt(offer.deadline))}</p>
            <p className="actions">
              <button className="primary" onClick={() => call('/offer/take', { product: offer.product })}>
                {t.take}
              </button>
              <button className="secondary" onClick={() => call('/offer/pass', { product: offer.product })}>
                {t.pass}
              </button>
            </p>
          </section>
        );
      })}
      {!offers.length && (
        <section className="card">
          <h2>{!places.length && instant && !waitUntil ? t.claimNow : t.lineTitle}</h2>
          {places.length ? (
            <>
              <p className="small muted">{t.myLines}</p>
              <ul className="my-lines">
                {places.map((p) => {
                  const id = placeOf(p);
                  const product = products.find((x) => x.id === id);
                  return (
                    <li key={id}>
                      {product ? <ProductName product={product} name={name} /> : <span>{name(id)}</span>}
                      <strong className="small">{t.ahead(p.ahead)}</strong>
                      <button className="secondary" onClick={() => call('/queue/leave', { product: id })}>
                        {t.leave}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="small muted">{t.oneLine(name(placeOf(places[0])))}</p>
              <p className="small muted">{t.waitingHint}</p>
            </>
          ) : (
            <div className="stack">
              {!preset && (
                <div className="field">
                  <span className="small muted" id="line-brand">{t.pickProducts}</span>
                  <BrandPicker products={products} value={pick} onChange={setPick} name={name} labelledBy="line-brand" />
                </div>
              )}
              {waitUntil > 0 ? (
                <p className="small">{t.cooldown(fmt(waitUntil, true))}</p>
              ) : instant ? (
                <>
                  <p className="small muted">{t.claimHint(picked!.open)}</p>
                  <p className="actions">
                    <button className="primary" onClick={claim}>
                      {t.claimNow}
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <Switch checked={ask} onChange={setAsk} label={t.notifyAsk} />
                  <p className="actions">
                    <button className="primary" disabled={!pick} onClick={join}>
                      {t.join}
                    </button>
                  </p>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}

function TakenList({ me, call, name }: { me: Me; call: Call; name: (id: string) => string }) {
  const t = useT();
  const [copied, setCopied] = useState(0);
  const copy = (c: Taken) => {
    navigator.clipboard?.writeText(c.value).then(
      () => {
        setCopied(c.id);
        setTimeout(() => setCopied(0), 1500);
      },
      () => {},
    );
  };
  return (
    <section className="card">
      <h2>{t.yourCodes}</h2>
      <ul className="list">
        {me.taken.map((c) => (
          <li key={c.id}>
            <span className="small muted">{name(c.product)}</span>
            <span className="row">
              <code className="code grow">{c.value}</code>
              <button className="secondary small-button" onClick={() => copy(c)}>
                {copied === c.id ? t.copied : t.copy}
              </button>
            </span>
            {c.report === 'ok' && <span className="small ok">{t.reportedOk}</span>}
            {c.report === 'bad' && <span className="small bad">{t.reportedBad}</span>}
            {c.canReport && (
              <span className="row small">
                <button className="secondary small-button" onClick={() => call('/taken/report', { id: c.id, works: true })}>
                  {t.works}
                </button>
                <button className="secondary small-button" onClick={() => call('/taken/report', { id: c.id, works: false })}>
                  {t.broken}
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Give({ me, products, call, name, preset, onBrandPage = false }: { me: Me; products: Product[]; call: Call; name: (id: string) => string; preset?: string; onBrandPage?: boolean }) {
  const t = useT();
  const lang = useLang();
  const [product, setProduct] = useState(products[0]?.id ?? '');
  useEffect(() => {
    const chosen = preset ?? chosenProduct(products);
    if (chosen) setProduct(chosen);
  }, [products, preset]);
  const [text, setText] = useState('');
  const [thanks, setThanks] = useState('');
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const max = products.find((p) => p.id === product)?.uses ?? 1;
  const [left, setLeft] = useState(max);
  useEffect(() => setLeft(max), [max]);
  const STATE = { open: t.stateOpen, offered: t.stateOffered, taken: t.stateTaken };

  const give = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    const codes = text
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    inFlight.current = true;
    setSending(true);
    const res = await call('/codes', { product, codes, uses: Math.min(left, max) }).finally(() => {
      inFlight.current = false;
      setSending(false);
    });
    if (res) track('give_codes', { product, count: codes.length });
    if (res) {
      setText('');
      setThanks(t.given(Number(res.added) || codes.length));
    }
  };

  const current = products.find((p) => p.id === product);
  const spare = current ? current.open - current.waiting : 0;
  return (
    <section className="card">
      <h2>{t.giveTitle}</h2>
      {current && spare >= SUPPLY_NOTE_MIN && <p className="small supply-note">{t.giveSupply(spare, name(current.id))}</p>}
      {me.blocked ? (
        <p className="small bad">{t.blocked}</p>
      ) : (
        <form onSubmit={give} className="stack">
          <p className="small muted">{t.giveHint}</p>
          {!preset && (
            <div className="field">
              <span className="small muted" id="give-brand">{t.giveProduct}</span>
              <BrandPicker products={products} value={product} onChange={setProduct} name={name} labelledBy="give-brand" />
            </div>
          )}
          {(() => {
            const hosts = products.find((p) => p.id === product)?.hosts ?? [];
            // A brand page already shows its note above.
            const note = onBrandPage ? undefined : brandOf(product)?.note?.[lang];
            return (
              <>
                {hosts.length > 0 && <p className="small muted">{t.giveHosts(hosts.join(', '))}</p>}
                {note && <p className="small brand-note">{note}</p>}
              </>
            );
          })()}
          {max > 1 && (
            <div className="field">
              <span className="small muted" id="give-left">{t.giveLeft(max)}</span>
              <Steps max={max} value={left} onChange={setLeft} labelledBy="give-left" />
              <span className="small muted">{t.giveUses(left)}</span>
            </div>
          )}
          {me.newGiver && <p className="small muted">{t.giveNewGiver}</p>}
          <label>
            <span className="small muted">{t.giveCodes}</span>
            <textarea rows={3} value={text} onChange={(e) => (setText(e.target.value), setThanks(''))} spellCheck={false} autoComplete="off" />
          </label>
          <p className="actions">
            <button className="primary" disabled={!text.trim() || sending}>
              {t.give}
            </button>
            {thanks && <span className="small ok">{thanks}</span>}
          </p>
        </form>
      )}
      {me.given.length > 0 && (
        <>
          <h3 className="small muted">{t.yourGiven}</h3>
          <ul className="list">
            {me.given.map((c) => (
              <li key={c.id} className="row between small">
                <span>
                  {name(c.product)} · {STATE[c.state]}
                  {(c.uses ?? 1) > 1 && ` · ${t.givenTaken((c.offered ?? 0) + (c.taken ?? 0), c.taken ?? 0, c.uses ?? 1)}`}
                  {c.report && ` · ${c.report === 'ok' ? t.reportOk : t.reportBad}`}
                </span>
                {c.state === 'open' && (
                  <button className="link" onClick={() => call('/codes/withdraw', { id: c.id })}>
                    {t.withdraw}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** "Need help?": opens Hibira's support chat, whose own corner button this page leaves out (hibira.io only). */
function SupportLink() {
  const t = useT();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const check = () => setOn(hasSupport());
    check();
    window.addEventListener('hibira-livechat:ready', check);
    return () => window.removeEventListener('hibira-livechat:ready', check);
  }, []);
  return on ? (
    <button type="button" className="link chat-support" onClick={openSupport}>
      {t.chatSupport}
    </button>
  ) : null;
}

/** The chat room as a button in the bottom-right corner that opens a panel, with a count of new messages. */
function ChatDock({ messages, me, call, online, phoneOnly = false }: { messages: Message[]; me: Me | null; call: Call; online: number; phoneOnly?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const last = messages.length ? messages[messages.length - 1].id : 0;
  useEffect(() => {
    if (open || !seen) setSeen(last);
  }, [open, last, seen]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  const unread = messages.filter((m) => m.id > seen && m.uid !== me?.uid).length;
  return (
    <div className={'chat-dock' + (open ? ' open' : '') + (phoneOnly ? ' phone-only' : '')}>
      {open && (
        <div className="chat-panel" role="dialog" aria-label={t.chatTitle}>
          <button type="button" className="icon chat-close" title={t.chatClose} aria-label={t.chatClose} onClick={() => setOpen(false)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
          <Chat messages={messages} me={me} call={call} />
          <SupportLink />
        </div>
      )}
      <button type="button" className="chat-fab" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          {open ? <path d="M6 9l6 6 6-6" strokeLinecap="round" /> : <path d="M4 5h16v11H9l-5 4z" />}
        </svg>
        <span className="chat-fab-label">{t.chatTitle}</span>
        <span className="chat-fab-online">
          <span className="status-dot on" aria-hidden="true" />
          {Math.max(online, 1)}
        </span>
        {unread > 0 && !open && <span className="chat-fab-badge">{unread > 99 ? '99+' : unread}</span>}
      </button>
    </div>
  );
}

function Chat({ messages, me, call }: { messages: Message[]; me: Me | null; call: Call }) {
  const t = useT();
  const [text, setText] = useState('');
  const [reported, setReported] = useState<number[]>([]);
  const box = useRef<HTMLOListElement>(null);
  const atBottom = useRef(true);

  useEffect(() => {
    const el = box.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await call('/chat', { text });
    if (res) setText('');
  };

  return (
    <section className="card chat">
      <h2>{t.chatTitle}</h2>
      <ol
        className="messages"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {messages.length === 0 && <li className="muted small">{t.chatEmpty}</li>}
        {messages.map((m) => (
          <li key={m.id} className={m.uid === me?.uid ? 'mine' : ''}>
            <span className="who" style={{ color: color(m.uid) }}>
              {m.name}
              {m.uid === me?.uid && <span className="muted"> ({t.you})</span>}
            </span>
            <span className="text">{m.text}</span>
            {me && m.uid !== me.uid && (
              <span className="tools">
                {me.admin ? (
                  <>
                    <button className="icon" title={t.remove} aria-label={t.remove} onClick={() => call('/admin/chat/delete', { id: m.id })}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                      </svg>
                    </button>
                    <button className="icon" title={t.ban} aria-label={t.ban} onClick={() => call('/admin/ban', { uid: m.uid })}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="m5.6 5.6 12.8 12.8" />
                      </svg>
                    </button>
                  </>
                ) : (
                  <button
                    className="icon"
                    title={t.report}
                    aria-label={t.report}
                    disabled={reported.includes(m.id)}
                    onClick={() => call('/chat/report', { id: m.id }).then((r) => r && setReported((x) => [...x, m.id]))}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M4 22V4M4 4h12l-2 4 2 4H4" />
                    </svg>
                  </button>
                )}
              </span>
            )}
          </li>
        ))}
      </ol>
      {me ? (
        <form onSubmit={send} className="row">
          <label className="grow">
            <span className="sr-only">{t.chatPlaceholder}</span>
            <input value={text} maxLength={300} placeholder={t.chatPlaceholder} onChange={(e) => setText(e.target.value)} />
          </label>
          <button className="primary" disabled={!text.trim()}>
            {t.send}
          </button>
        </form>
      ) : (
        <p className="small muted">{t.chatSignIn}</p>
      )}
    </section>
  );
}

function color(uid: string) {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 45%)`;
}

/** One brand: the whole card is the link to its page, with how many codes wait and who waits. */
function BrandCard({ product: p, name, href, lang }: { product: Product; name: string; href: string; lang: string }) {
  const t = useT();
  const status = p.open > 0 ? ['ready', t.statusReady(p.open)] : p.waiting > 0 ? ['line', t.statusLine(p.waiting)] : ['empty', t.statusEmpty];
  return (
    <Link href={href} className={'brand-card' + (p.open > 0 ? ' has-codes' : '')} onClick={() => track('choose', { path: href, product: p.id })}>
      <ProductIcon product={p} size={40} />
      <span className="brand-card-text">
        <span className="brand-card-name">
          {name}
          {p.official && <span className="official">{VENDOR_STRINGS[lang as Lang].official}</span>}
        </span>
        <span className="brand-card-rule">{t.cardRule(p.uses ?? 1)}</span>
      </span>
      <span className={`brand-status brand-status-${status[0]}`}>{status[1]}</span>
    </Link>
  );
}

/**
 * The first page: every brand, searchable, the ones with codes first. Each
 * card opens the brand's page to get a code, or, after "Share", to share one.
 */
function Directory({ products, name, href, lang, give = false }: { products: Product[]; name: (id: string) => string; href: (id: string, give?: boolean) => string; lang: string; give?: boolean }) {
  const t = useT();
  const [giving, setGiving] = useState(give);
  useEffect(() => setGiving(give), [give]);
  const [q, setQ] = useState('');
  const [ready, setReady] = useState(false);
  const needle = q.trim().toLowerCase();
  const shown = products.filter((p) => (!ready || p.open > 0) && (!needle || name(p.id).toLowerCase().includes(needle) || p.id.includes(needle) || p.name.toLowerCase().includes(needle)));
  const readyCount = products.filter((p) => p.open > 0).length;
  return (
    <section className="directory" aria-labelledby="pick-title">
      <div className="directory-head">
        <h2 id="pick-title">{giving ? t.giveTitle : t.pickTitle}</h2>
        <button type="button" className={'button share-cta ' + (giving ? 'primary' : 'secondary')} aria-pressed={giving} onClick={() => setGiving((g) => !g)}>
          {giving ? t.modeGet : t.shareCta}
        </button>
      </div>
      <div className="directory-tools">
        <label className="search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">{t.search}</span>
          <input type="search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="chips" role="group">
          <button type="button" className={'chip' + (!ready ? ' on' : '')} aria-pressed={!ready} onClick={() => setReady(false)}>
            {t.filterAll} <span>{products.length}</span>
          </button>
          <button type="button" className={'chip' + (ready ? ' on' : '')} aria-pressed={ready} onClick={() => setReady(true)}>
            {t.filterReady} <span>{readyCount}</span>
          </button>
        </div>
      </div>
      {shown.length ? (
        <ul className="brand-cards">
          {shown.map((p) => (
            <li key={p.id}>
              <BrandCard product={p} name={name(p.id)} href={href(p.id, giving)} lang={lang} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{t.noMatch}</p>
      )}
      <p className="pick-more">
        <a className="ask-brand" href={ASK_URL} onClick={askBrand}>
          {t.askBrand}
        </a>
        <Link href="/vendor" className="vendor-link">
          {VENDOR_STRINGS[lang as Lang].homeLink}
        </Link>
      </p>
    </section>
  );
}

function ProductIcon({ product, size }: { product: Product; size: number }) {
  const src = iconUrl(product.icon);
  return src ? (
    <img className="product-icon" src={src} alt="" width={size} height={size} />
  ) : (
    <span className="product-icon product-dot" style={{ width: size, height: size }} aria-hidden="true" />
  );
}

/** The brand list as a button and a menu with each brand's icon (no native select). */
function BrandPicker({ products, value, onChange, name, labelledBy }: { products: Product[]; value: string; onChange: (id: string) => void; name: (id: string) => string; labelledBy: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = products.find((p) => p.id === value);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const move = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  };
  return (
    <div className={'picker' + (open ? ' open' : '')} ref={box}>
      <button type="button" className="picker-button" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={labelledBy} onClick={() => setOpen((o) => !o)}>
        {current ? <ProductName product={current} name={name} /> : <span />}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul className="picker-list" role="listbox" aria-labelledby={labelledBy} onKeyDown={move}>
          {products.map((p) => (
            <li
              key={p.id}
              role="option"
              tabIndex={-1}
              aria-selected={p.id === value}
              onClick={() => (onChange(p.id), setOpen(false))}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onChange(p.id), setOpen(false))}
            >
              <ProductName product={p} name={name} />
              <span className="small muted">
                {p.open} {t.colCodes}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** An on/off switch with its label (no native checkbox). */
function Switch({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="switch-row" onClick={() => onChange(!checked)}>
      <span className="switch" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="small">{label}</span>
    </button>
  );
}

/** A number from 1 to max as a row of buttons (no native select). */
function Steps({ max, value, onChange, labelledBy }: { max: number; value: number; onChange: (n: number) => void; labelledBy: string }) {
  // Up to 10, one button per number; past that, a − / + stepper keeps the row short.
  if (max > 10) {
    const set = (n: number) => onChange(Math.min(max, Math.max(1, n)));
    return (
      <div className="steps stepper" role="group" aria-labelledby={labelledBy}>
        <button type="button" aria-label={String(Math.max(1, value - 1))} disabled={value <= 1} onClick={() => set(value - 1)}>
          −
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={String(Math.min(max, value + 1))} disabled={value >= max} onClick={() => set(value + 1)}>
          +
        </button>
        <button type="button" className={value === max ? 'on' : ''} aria-label={String(max)} onClick={() => set(max)}>
          {max}
        </button>
      </div>
    );
  }
  return (
    <div className="steps" role="radiogroup" aria-labelledby={labelledBy}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" role="radio" aria-checked={n === value} className={n === value ? 'on' : ''} onClick={() => onChange(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

function ProductName({ product, name }: { product: Product; name: (id: string) => string }) {
  return (
    <span className="product-name">
      <ProductIcon product={product} size={20} />
      <span>{name(product.id)}</span>
    </span>
  );
}

type Turnstile = {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
};

let turnstileScript: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  turnstileScript ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => {
      const ts = (window as unknown as { turnstile?: Turnstile }).turnstile;
      if (ts) resolve(ts);
      else reject(new Error('turnstile'));
    };
    s.onerror = () => {
      turnstileScript = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return turnstileScript;
}

type GoogleId = {
  initialize(o: Record<string, unknown>): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
};

let googleScript: Promise<GoogleId> | null = null;

function loadGoogle(): Promise<GoogleId> {
  googleScript ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => {
      const id = (window as unknown as { google?: { accounts?: { id?: GoogleId } } }).google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error('google'));
    };
    s.onerror = () => {
      googleScript = null;
      reject(new Error('google'));
    };
    document.head.appendChild(s);
  });
  return googleScript;
}

// Google's own "Sign in with Google" button (Google Identity Services): it
// hands back an ID token, which the server checks (POST /auth/google).
/** LINE's and Facebook's logos, white on their brand-coloured buttons. */
function ProviderLogo({ id }: { id: string }) {
  const d = id === 'line' ? 'M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314' : 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z';
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path fill="currentColor" d={d} />
    </svg>
  );
}

function GoogleButton({ clientId, lang, onCredential }: { clientId: string; lang: string; onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  useEffect(() => {
    let gone = false;
    loadGoogle().then(
      (id) => {
        if (gone || !ref.current) return;
        id.initialize({ client_id: clientId, callback: (r: { credential?: string }) => r.credential && cb.current(r.credential), ux_mode: 'popup' });
        const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        ref.current.replaceChildren();
        id.renderButton(ref.current, { type: 'standard', theme: dark ? 'filled_black' : 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', logo_alignment: 'center', locale: lang, width: Math.min(ref.current.clientWidth || 320, 400) });
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [clientId, lang]);
  return <div ref={ref} className="google-button" />;
}

// Cloudflare Turnstile before an email code goes out. It shows itself only
// when Cloudflare wants the person to click; the token is good for one send.
function useTurnstile(siteKey: string, lang: string) {
  const ref = useRef<HTMLDivElement>(null);
  const widget = useRef<{ ts: Turnstile; id: string } | null>(null);
  const [token, setToken] = useState('');

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    loadTurnstile().then(
      (ts) => {
        if (gone || !ref.current) return;
        const id = ts.render(ref.current, {
          sitekey: siteKey,
          language: lang.toLowerCase(),
          appearance: 'interaction-only',
          callback: (t: string) => setToken(t),
          'expired-callback': () => setToken(''),
          'error-callback': () => setToken(''),
        });
        widget.current = { ts, id };
      },
      () => {},
    );
    return () => {
      gone = true;
      if (widget.current) widget.current.ts.remove(widget.current.id);
      widget.current = null;
      setToken('');
    };
  }, [siteKey, lang]);

  const reset = useCallback(() => {
    setToken('');
    if (widget.current) widget.current.ts.reset(widget.current.id);
  }, []);

  return { ref, token, reset, on: Boolean(siteKey) };
}

export type View = 'home' | 'get' | 'give' | 'vendor';
