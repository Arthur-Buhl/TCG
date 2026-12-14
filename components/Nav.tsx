import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NavLinks from "@/components/NavLinks";
import SettingsMenu from "@/components/SettingsMenu";
import { signOut } from "@/app/login/actions";
import { getT } from "@/lib/i18n-server";

/** Propositions d'échange reçues et pas encore expirées (48 h) ; count null si trades.sql n'a pas été exécuté. */
function countPendingTrades(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  return supabase.from("trade_offers").select("id", { count: "exact", head: true })
    .eq("to_user", userId).eq("status", "pending").gt("created_at", since);
}

export default async function Nav() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, t, { count: pendingTrades }] = await Promise.all([
    supabase.from("profiles").select("username, is_admin").eq("id", user.id).single(),
    getT(),
    countPendingTrades(supabase, user.id),
  ]);

  return (
    <nav className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-3 text-sm sm:px-4">
        {/* Sur téléphone, le logo texte laisse la place aux liens */}
        <Link href="/open" className="mr-4 hidden shrink-0 font-serif text-base font-bold tracking-wide text-amber-200 sm:block">Code Omerta</Link>
        <NavLinks isAdmin={!!profile?.is_admin} pendingTrades={pendingTrades ?? 0} />
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
          <SettingsMenu />
          <form action={signOut} className="flex items-center gap-3">
            <span className="hidden text-zinc-500 sm:inline">{profile?.username}</span>
            <button aria-label={t.nav.logout} title={t.nav.logout} className="grid h-8 min-w-8 place-items-center text-zinc-400 hover:text-white">
              <span className="hidden sm:inline">{t.nav.logout}</span>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] sm:hidden" fill="none" stroke="currentColor" strokeWidth={1.6}
                strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}
