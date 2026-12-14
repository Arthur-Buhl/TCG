import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/login/actions";

export default async function Nav() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("username, is_admin").eq("id", user.id).single();

  return (
    <nav className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3 text-sm">
        <Link href="/open" className="font-bold">Code Omerta</Link>
        <Link href="/open" className="text-zinc-400 hover:text-white">Booster</Link>
        <Link href="/collection" className="text-zinc-400 hover:text-white">Collection</Link>
        {profile?.is_admin && <Link href="/admin" className="text-zinc-400 hover:text-white">Admin</Link>}
        <form action={signOut} className="ml-auto flex items-center gap-3">
          <span className="hidden text-zinc-500 sm:inline">{profile?.username}</span>
          <button className="text-zinc-400 hover:text-white">Déconnexion</button>
        </form>
      </div>
    </nav>
  );
}
