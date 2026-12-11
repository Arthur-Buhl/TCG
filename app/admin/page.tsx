import { notFound } from "next/navigation";
import AdminCardForm from "@/components/AdminCardForm";
import { requireProfile } from "@/lib/supabase/server";
import type { Card } from "@/lib/types";

export default async function AdminPage() {
  const { supabase, profile } = await requireProfile();
  if (!profile.is_admin) notFound();

  const { data } = await supabase.from("cards").select("*").order("card_number");
  const cards = (data ?? []) as Card[];

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Admin — les 3 Légendaires</h1>
      <div className="space-y-10">
        {[1, 2, 3].map((n) => (
          <AdminCardForm key={n} cardNumber={n} card={cards.find((c) => c.card_number === n)} />
        ))}
      </div>
    </main>
  );
}
