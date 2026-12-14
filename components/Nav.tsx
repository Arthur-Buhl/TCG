import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NavLinks from "@/components/NavLinks";
import { signOut } from "@/app/login/actions";

export default async function Nav() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("username, is_admin").eq("id", user.id).single();

  return (
    <nav className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 text-sm">
        <Link href="/open" className="mr-4 font-serif text-base font-bold tracking-wide text-amber-200">Code Omerta</Link>
        <NavLinks isAdmin={!!profile?.is_admin} />
        <form action={signOut} className="ml-auto flex items-center gap-3">
          <span className="hidden text-zinc-500 sm:inline">{profile?.username}</span>
          <button className="text-zinc-400 hover:text-white">Déconnexion</button>
        </form>
      </div>
    </nav>
  );
}
