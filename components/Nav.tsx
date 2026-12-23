import Link from "next/link";
import { createClient, getSessionProfile, getSessionUserId } from "@/lib/supabase/server";
import NavLinks from "@/components/NavLinks";
import SettingsMenu from "@/components/SettingsMenu";
import { signOut } from "@/app/login/actions";
import { getT } from "@/lib/i18n-server";

/** Actions d'échange en attente (1 RPC unique, avec fallback si count_pending_trades.sql n'est pas encore exécuté). */
async function countPendingTrades(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data, error } = await supabase.rpc("count_pending_trades");
  if (!error && typeof data === "number") return data;
  if (error?.code !== "PGRST202") return 0;

  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [pub, privTo, privFrom] = await Promise.all([
    supabase.from("trade_offers").select("id", { count: "exact", head: true })
      .eq("to_user", userId).eq("status", "pending").gt("created_at", since),
    supabase.from("private_trades").select("id", { count: "exact", head: true })
      .eq("to_user", userId).eq("status", "awaiting_counter").gt("created_at", since),
    supabase.from("private_trades").select("id", { count: "exact", head: true })
      .eq("from_user", userId).eq("status", "awaiting_confirm").gt("created_at", since),
  ]);
  return (pub.count ?? 0) + (privTo.count ?? 0) + (privFrom.count ?? 0);
}

/** Messages non lus pour les admins (retourne 0 si la table n'existe pas encore). */
async function countUnreadMessages(supabase: Awaited<ReturnType<typeof createClient>>, isAdmin: boolean) {
  if (!isAdmin) return 0;
  const { count, error } = await supabase
    .from("admin_messages")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);
  return error ? 0 : (count ?? 0);
}

/** Propositions de cartes en attente pour les admins (retourne 0 si la table n'existe pas encore). */
async function countPendingProposals(supabase: Awaited<ReturnType<typeof createClient>>, isAdmin: boolean) {
  if (!isAdmin) return 0;
  const { count, error } = await supabase
    .from("card_proposals")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return error ? 0 : (count ?? 0);
}

export default async function Nav() {
  const { supabase, userId } = await getSessionUserId();
  if (!userId) return null;
  const { profile } = await getSessionProfile();
  if (!profile) return null;
  const [t, pendingTrades, unreadMessages, pendingProposals] = await Promise.all([
    getT(),
    countPendingTrades(supabase, userId),
    countUnreadMessages(supabase, !!profile.is_admin),
    countPendingProposals(supabase, !!profile.is_admin),
  ]);

  return (
    <nav className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-3 text-sm sm:px-4">
        <Link
          href="/open"
          aria-label="Code Omerta"
          title="Code Omerta"
          className="mr-1.5 flex shrink-0 items-center transition-transform hover:scale-105 sm:mr-3"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
          <img
            src="/logo.webp"
            alt="Code Omerta"
            width={40}
            height={40}
            draggable={false}
            className="h-9 w-9 select-none object-contain sm:h-10 sm:w-10"
          />
        </Link>
        <NavLinks isAdmin={!!profile.is_admin} pendingTrades={pendingTrades} unreadMessages={unreadMessages} pendingProposals={pendingProposals} />
        <div className="ml-auto flex shrink-0 items-center gap-0 sm:gap-3">
          <SettingsMenu />
          <form action={signOut} className="flex items-center gap-3">
            <Link href="/settings" className="hidden text-zinc-400 transition-colors hover:text-amber-300 sm:inline">
              {profile.username}
            </Link>
            <button aria-label={t.nav.logout} title={t.nav.logout} className="grid h-11 min-w-10 place-items-center text-zinc-400 transition-colors hover:text-zinc-100">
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
