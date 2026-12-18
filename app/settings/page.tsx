import AccountSettings from "@/components/AccountSettings";
import { requireProfile } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const { supabase, profile } = await requireProfile();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <AccountSettings
        username={profile.username}
        email={user?.email ?? ""}
        isAdmin={!!profile.is_admin}
      />
    </main>
  );
}
