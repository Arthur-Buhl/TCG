# Code Omerta (TCG entre potes)

Lire aussi `AGENTS.md` : ce Next.js 16 a des changements incompatibles, lire `node_modules/next/dist/docs/` avant de coder.
Les cadres de cartes sont spécifiés dans `CARDS_SPECS.md` (phase 1 faite, phase 2 = effets visuels).

## Stack
Next.js 16.5 (Turbopack, `cacheComponents` + `partialPrefetching`), React 19, Tailwind 4, Supabase (auth, base, storage), `motion` (animations), canvas-confetti.
Déployé sur Vercel (`main` → production). Variables : `NEXT_PUBLIC_SUPABASE_URL` (https://<id>.supabase.co, PAS l'adresse du dashboard) et `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clé `sb_publishable_…`), dans `.env.local` (ignoré par git) et dans Vercel.

## Fonctionnement
- Connexion email + mot de passe ; inscription avec pseudo + code d'invitation + email (confirmation par mail).
- Code d'invitation : soit le code maître (`app_secrets.invite_code`), soit un code à usage unique généré dans `/admin`.
- Booster : 5 cartes toutes les 90 min (les admins n'ont pas de délai). Tirage atomique côté base (`open_pack()`), pondéré par rareté ; pas de doublon dans un pack ; une carte Unique ne tombe qu'une fois ; 1 chance sur 20 de version holo. Cartes renvoyées de la moins rare à la plus rare.
- Raretés (cadres de Matis, `public/frames/*.webp`, originaux dans `carte_model/`) : commun, rare, épique, légendaire, prismatique, unique. Poids en ‰ dans `open_pack_v2.sql` : 600 / 250 / 100 / 40 / 9 / 1.
- `/admin` (réservé aux `profiles.is_admin`) : onglet Créer (titre, type de carte, photo), onglet Modifier (menu déroulant, suppression), invitations.
- Bibliothèque d'images (onglet Images de `/admin`) : upload multiple, bucket privé, URL signées ; en créant/modifiant une carte l'admin choisit une image puis la recadre (zoom/déplacement, `CropEditor` + `lib/cropImage.ts`) ; le recadrage est « cuit » en WebP 600×725 dans `cards.image_url`.
- `/collection` : cartes possédées, inspection, version holo ; `/open` : ouverture du booster.

## Code
- `components/Card.tsx` : carte unique (cadre PNG + photo + titre), utilisée partout. `InteractiveCard.tsx` : tilt 3D + holo.
- `components/PackOpener.tsx` + `components/booster/{BoosterPack,CardStack,Recap}.tsx` : animation d'ouverture.
- `lib/supabase/server.ts` : `createClient()` appelle `await connection()` (sinon erreur `Date.now()` avec cacheComponents) ; `requireProfile()` redirige vers /login.
- Textes de l'interface en FR/EN dans `lib/i18n.ts` (jamais en dur) : `getT()` côté serveur (`lib/i18n-server.ts`), `useT()` côté navigateur (`components/I18nProvider.tsx`). Langue dans le cookie `lang`, choisie dans l'engrenage (`components/SettingsMenu.tsx`, avec le son). Les noms de cartes ne se traduisent pas.
- Sons du booster synthétisés dans `lib/sfx.ts` (son coupé / volume en localStorage). Booster 3D : `lib/boosterScene.ts` (three.js).
- Chaque route a un `loading.tsx` (sinon avertissement « uncached data outside Suspense »).

## SQL Supabase (SQL Editor, rien ne se lance tout seul)
`supabase/schema.sql` contient TOUT pour une base neuve. Pour une base déjà créée, exécuter seulement les migrations manquantes, dans cet ordre :
1. `invitations.sql` : table invitations, `create_invite()`, trigger d'inscription.
2. `grants.sql` : droits API (les projets Supabase récents n'en donnent plus automatiquement ; sans ça, erreur 42501).
3. `rarities.sql` : 6 raretés, plus de limite à 3 cartes.
4. `cards_delete.sql` : suppression de cartes par l'admin.
5. `open_pack_v2.sql` : tirage des boosters v2 + colonnes holo. C'est la SEULE version de `open_pack()` à garder : ne jamais ré-exécuter une ancienne, le front attend `{slots:[{card,is_new,is_holo}], next_at}`.

6. `admin_images.sql` : bibliothèque d'images admin (table `admin_images` + bucket PRIVÉ `admin-images`, tout en `is_admin()`).
7. `admin_images_done.sql` : case « Déjà fait » sur les images de la bibliothèque (partagée entre admins).
8. `cards_source_image.sql` : colonne `cards.source_image_id` + trigger qui synchronise automatiquement `admin_images.done`.

Après ta propre inscription : `update public.profiles set is_admin = true where username = 'TON_PSEUDO';`

## Pièges connus
- Un compte sans ligne dans `profiles` est renvoyé vers /login en boucle (le trigger d'inscription la crée ; sinon l'insérer à la main).
- Les liens de confirmation d'email pointent vers localhost tant que Supabase → Authentication → URL Configuration n'a pas l'adresse Vercel.
- Les URL de déploiement Vercel du type `tcg-xxxx-….vercel.app` sont figées sur UN commit et protégées par login Vercel ; utiliser l'alias de production.
- Changer le code maître `CHANGE-MOI` avant d'ouvrir le site.
