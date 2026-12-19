import { createFileRoute, useRouter } from "@tanstack/react-router";
import agGridCss from "ag-grid-community/css/ag-grid.css?url";
import {
  DatabaseBackup,
  HandCoins,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Receipt,
  Sun,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  adminLogout,
  getAdminData,
  getUsdCadRates,
  type AdminDoc,
  type AdminResult,
  type FxRate,
} from "@/plush/admin.functions";
import { AccountsPanel, ActivityPanel, ChangePasswordForm } from "@/plush/admin/AccountPanels";
import { BrandMark } from "@/plush/admin/Brand";
import { ImportPanel, LoginForm, Overview } from "@/plush/admin/Panels";
import { todayIso } from "@/plush/admin/format";
import { centreOf, switchThemeWithReveal } from "@/plush/core/view-transition";
import { earliestUsdDate, hasUsd, rateOn, toCad } from "@/plush/admin/fx";
import { ExpensesTab, IncomeTab, ItemsTab, MembersTab, OrdersTab } from "@/plush/admin/sections";

// Private team admin: inventory, orders, expenses, grants & sponsorships, and
// membership fees, with a personal account per person. Sign-in, roles and all
// data live server-side (see src/plush/admin.functions.ts); this page only
// renders what the signed-in person is allowed to see. Kept out of search
// engines with noindex.

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Admin · Team PLUSH" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
    links: [
      // All first-party stylesheets, so the CSP (style-src 'self') needs nothing
      // new. AG Grid's CSS is loaded as a file instead of being injected.
      { rel: "stylesheet", href: "/fonts.css" },
      { rel: "stylesheet", href: agGridCss },
      { rel: "stylesheet", href: "/plush-admin.css" },
    ],
  }),
  loader: () => getAdminData(),
  staleTime: 0,
  component: AdminPage,
});

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, group: "Team" },
  { id: "items", label: "Inventory", icon: Package, group: "Team" },
  { id: "orders", label: "Orders", icon: Receipt, group: "Money" },
  { id: "expenses", label: "Expenses", icon: Wallet, group: "Money" },
  { id: "income", label: "Grants & sponsors", icon: HandCoins, group: "Money" },
  { id: "members", label: "Member fees", icon: Users, group: "Money" },
  { id: "activity", label: "Activity", icon: History, group: "Admin" },
  { id: "import", label: "Import / backup", icon: DatabaseBackup, group: "Admin" },
  { id: "accounts", label: "Accounts", icon: KeyRound, group: "Admin" },
] as const;

const ROLE_NAME = { owner: "Owner", editor: "Editor", viewer: "Viewer" } as const;
type TabId = (typeof TABS)[number]["id"];

function AdminPage() {
  const result = Route.useLoaderData();

  if (result.status === "ok") {
    return (
      <main className="plush-admin">
        <Dashboard data={result} />
      </main>
    );
  }

  return (
    <main className="plush-admin pa-auth-page">
      <div className="pa-auth-theme">
        <ThemeToggle />
      </div>
      {result.status === "signed-out" && <LoginForm />}
      {result.status === "change-password" && (
        <div className="pa-auth-card is-wide">
          <ChangePasswordForm me={result.me} forced />
        </div>
      )}
      {result.status === "not-configured" && (
        <Notice title="Not set up yet">
          {result.missing.includes("password") && (
            <>
              Set <code>ADMIN_PASSWORD</code> (12+ characters; the built-in <code>owner</code>{" "}
              sign-in) and <code>ADMIN_SESSION_SECRET</code> (32+ characters) in the Vercel
              project&apos;s environment variables.{" "}
            </>
          )}
          {result.missing.includes("database") && (
            <>Connect the Upstash Redis store to this Vercel project. </>
          )}
          Then redeploy.
        </Notice>
      )}
      {result.status === "storage-error" && (
        <Notice title="Couldn't reach the database">
          Upstash didn&apos;t answer. Refresh in a minute; the function logs have details.
        </Notice>
      )}
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="pa-auth-card">
      <BrandMark />
      <h1 className="pa-auth-title">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function Dashboard({ data }: { data: Extract<AdminResult, { status: "ok" }> }) {
  const { doc, me, activity, accounts, contactsHidden } = data;
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [confirmAll, setConfirmAll] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isOwner = me.role === "owner";
  const cad = useCadView(doc);
  // Converted numbers are display-only: no editing while the CAD view is on.
  const roleCanEdit = me.role !== "viewer";
  const canEdit = roleCanEdit && !cad.on;
  const view = cad.doc;
  const tabs = TABS.filter(
    (t) => (t.id !== "accounts" || isOwner) && (t.id !== "import" || roleCanEdit),
  );
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];

  async function signOut(everywhere = false) {
    await adminLogout({ data: { everywhere } });
    await router.invalidate();
  }

  const counts: Partial<Record<TabId, number>> = {
    items: doc.items.length,
    orders: doc.orders.length,
    expenses: doc.expenses.length,
    income: doc.income.length,
    members: doc.members.length,
    accounts: accounts?.length,
  };
  const groups = [...new Set(tabs.map((t) => t.group))];
  const navRef = useRef<HTMLElement>(null);
  const indicator = useNavIndicator(navRef, tab);

  return (
    <div className="pa-shell">
      <aside className="pa-sidebar">
        <BrandMark />
        <nav ref={navRef} aria-label="Admin sections" className="pa-nav">
          <span className="pa-nav-indicator" aria-hidden="true" ref={indicator} />
          {groups.map((g) => (
            <div key={g} className="pa-nav-group">
              <div className="pa-nav-heading">{g}</div>
              {tabs
                .filter((t) => t.group === g)
                .map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      aria-current={tab === t.id ? "page" : undefined}
                      className="pa-nav-item"
                    >
                      <Icon aria-hidden="true" size={16} strokeWidth={1.75} />
                      <span className="flex-1 text-left">{t.label}</span>
                      {counts[t.id] !== undefined && (
                        // Keyed by the number, so it pops when a record is added or removed.
                        <span key={counts[t.id]} className="pa-count">
                          {counts[t.id]}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="pa-user">
          <div className="pa-avatar" aria-hidden="true">
            {me.name.trim().charAt(0).toUpperCase() || "?"}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{me.name}</div>
            <div className="text-xs text-muted-foreground">{ROLE_NAME[me.role]}</div>
          </div>
        </div>
      </aside>

      <div className="pa-main">
        <header className="pa-topbar">
          <div>
            <h1 className="pa-page-title">{current.label}</h1>
            <p className="text-xs text-muted-foreground">
              {doc.updatedAt
                ? `Last change ${new Date(doc.updatedAt).toLocaleString("en-CA")}`
                : "Nothing saved yet"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cad.available && (
              <button
                type="button"
                onClick={cad.toggle}
                aria-pressed={cad.on}
                disabled={cad.loading}
                className={`pa-btn text-sm ${cad.on ? "" : "is-light"}`}
                title="Convert every USD amount to CAD at the Bank of Canada rate for its date"
              >
                {cad.loading ? "Getting rates…" : cad.on ? "Showing all in CAD" : "Show all in CAD"}
              </button>
            )}
            {!me.builtin && (
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-expanded={showPassword}
                className="pa-btn is-light text-sm"
              >
                My password
              </button>
            )}
            <button
              type="button"
              onClick={() => (confirmAll ? signOut(true) : setConfirmAll(true))}
              onBlur={() => setConfirmAll(false)}
              className="pa-btn is-light text-sm"
              title={
                isOwner
                  ? "Ends every signed-in session for the whole team"
                  : "Ends your sessions on every device"
              }
            >
              {confirmAll
                ? isOwner
                  ? "Sure? Sign out the whole team"
                  : "Sure? Sign out all my devices"
                : isOwner
                  ? "Sign out everyone"
                  : "Sign out everywhere"}
            </button>
            <button type="button" onClick={() => signOut()} className="pa-btn is-light text-sm">
              <LogOut aria-hidden="true" size={14} />
              Sign out
            </button>
            <ThemeToggle />
          </div>
        </header>

        <div className="pa-content">
          {showPassword && (
            <div className="mb-6">
              <ChangePasswordForm me={me} forced={false} onDone={() => setShowPassword(false)} />
            </div>
          )}
          {contactsHidden && (
            <p className="pa-banner mb-4">View-only account: member contact details are hidden.</p>
          )}
          {cad.error && (
            <p role="alert" className="pa-banner is-error mb-4">
              {cad.error}
            </p>
          )}
          {cad.on && cad.latest && (
            <p className="pa-banner mb-4" role="status">
              <strong>All amounts in CAD.</strong> USD amounts are converted at the Bank of Canada
              daily rate for each row&apos;s date (latest: 1 USD = {cad.latest[1].toFixed(4)} CAD on{" "}
              {cad.latest[0]}). Editing is off in this view —{" "}
              <button type="button" className="underline" onClick={cad.toggle}>
                show original currencies
              </button>{" "}
              to make changes.
            </p>
          )}

          {/* Keyed by section, so each one fades in when you switch to it. */}
          <div key={tab} role="region" aria-label={current.label} className="pa-enter">
            {tab === "overview" && <Overview doc={view} />}
            {tab === "items" && <ItemsTab doc={view} canEdit={canEdit} />}
            {tab === "orders" && <OrdersTab doc={view} canEdit={canEdit} />}
            {tab === "expenses" && <ExpensesTab doc={view} canEdit={canEdit} />}
            {tab === "income" && <IncomeTab doc={view} canEdit={canEdit} />}
            {tab === "members" && (
              <MembersTab doc={view} canEdit={canEdit} contactsHidden={contactsHidden} />
            )}
            {tab === "activity" && <ActivityPanel entries={activity} />}
            {tab === "import" && roleCanEdit && <ImportPanel doc={doc} isOwner={isOwner} />}
            {tab === "accounts" && accounts && <AccountsPanel accounts={accounts} me={me} />}
          </div>
        </div>
      </div>
    </div>
  );
}

// Same saved setting as the homepage's moon/sun button (src/plush/core/theme.ts).
const THEME_KEY = "plush-theme";

function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(THEME_KEY) === "dark";
    } catch {
      // Storage blocked (private mode etc.): just stay light.
    }
    document.documentElement.classList.toggle("dark", saved);
    setDark(saved);
  }, []);

  const button = useRef<HTMLButtonElement>(null);

  function toggle() {
    const next = !dark;
    // The new theme spreads out in a circle from this button, as on the homepage.
    switchThemeWithReveal(() => {
      document.documentElement.classList.toggle("dark", next);
      flushSync(() => setDark(next));
    }, centreOf(button.current));
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      // Not saved; the switch still works for this visit.
    }
  }

  const Icon = dark ? Sun : Moon;
  return (
    <button
      ref={button}
      type="button"
      onClick={toggle}
      className="pa-icon-btn"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
    >
      <Icon aria-hidden="true" size={16} strokeWidth={1.75} />
    </button>
  );
}

/**
 * The highlight behind the current sidebar item, which slides to the new
 * item when you switch sections. Returns a ref for the highlight element.
 */
function useNavIndicator(navRef: React.RefObject<HTMLElement | null>, tab: string) {
  const bar = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const nav = navRef.current;
      const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!nav || !active || !bar.current) return;
      const style = bar.current.style;
      style.setProperty("--x", `${active.offsetLeft}px`);
      style.setProperty("--y", `${active.offsetTop}px`);
      style.setProperty("--w", `${active.offsetWidth}px`);
      style.setProperty("--h", `${active.offsetHeight}px`);
      if (!bar.current.classList.contains("is-on")) {
        // First placement: jump straight there (the CSS has no transition until
        // .is-on), then only fade in. Later switches slide.
        void bar.current.offsetWidth;
        bar.current.classList.add("is-on");
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [navRef, tab]);
  return bar;
}

const CAD_VIEW_KEY = "plush-admin:cad-view";

/**
 * "Show all in CAD": fetches Bank of Canada USD→CAD rates (once per page load)
 * and returns a converted copy of the data. Remembers the choice per browser.
 */
function useCadView(doc: AdminDoc) {
  const available = hasUsd(doc);
  const [on, setOn] = useState(false);
  const [rates, setRates] = useState<FxRate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(): Promise<boolean> {
    if (rates) return true;
    setLoading(true);
    setError(null);
    try {
      const start = earliestUsdDate(doc, todayIso()) ?? todayIso();
      const result = await getUsdCadRates({ data: { start } });
      if (!result.ok) {
        setError("Couldn't get exchange rates from the Bank of Canada. Try again in a minute.");
        return false;
      }
      setRates(result.rates);
      return true;
    } catch {
      setError("Couldn't get exchange rates. Check your connection and try again.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function toggle() {
    const next = !on;
    if (next && !(await load())) return;
    setOn(next);
    try {
      localStorage.setItem(CAD_VIEW_KEY, next ? "1" : "0");
    } catch {
      // Private mode / blocked storage: the choice just isn't remembered.
    }
  }

  // Restore the last choice once the page is in the browser.
  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(CAD_VIEW_KEY) === "1";
    } catch {
      saved = false;
    }
    if (saved && available) void load().then((ok) => ok && setOn(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available]);

  const active = on && available && rates !== null;
  const converted = useMemo(
    () => (active && rates ? toCad(doc, rates) : doc),
    [active, rates, doc],
  );
  const latest: FxRate | null =
    rates && rates.length > 0 ? [rates[rates.length - 1][0], rateOn(rates, null)] : null;
  return { available, on: active, loading, error, toggle, doc: converted, latest };
}
