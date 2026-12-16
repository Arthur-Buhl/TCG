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
- Raretés (cadres de Matis, `public/frames/*.webp`, originaux dans `carte_model/`) : commun, rare, épique, légendaire, prismatique, unique (affichée « Secrète », la clé reste `unique`). Poids en ‰ réglables dans `/admin` → onglet Drop (table `rarity_weights`, défaut 600 / 250 / 100 / 40 / 9 / 1).
- `/admin` (réservé aux `profiles.is_admin`) : onglet Créer (titre, type de carte, photo), onglet Modifier (menu déroulant, suppression), invitations.
- Bibliothèque d'images (onglet Images de `/admin`) : upload multiple, bucket privé, URL signées ; en créant/modifiant une carte l'admin choisit une image puis la recadre (zoom/déplacement, `CropEditor` + `lib/cropImage.ts`) ; le recadrage est « cuit » en WebP 600×725 dans `cards.image_url`.
- `/collection` : cartes possédées, inspection, version holo ; `/open` : ouverture du booster.
- Toutes les grilles de cartes se trient par numéro, rareté ou doublons et se filtrent par rareté (avec le nombre de cartes affichées) (`lib/sortCards.ts` + `components/SortSelect.tsx`) ; les doublons s'affichent « +N » (exemplaires en plus).
- `/trades` (`components/TradeCenter.tsx`, filtre par joueur) : un doublon contre un doublon de même rareté d'un autre joueur ; copies normales seulement (pas les holo), on garde toujours 1 exemplaire ; 1 échange accepté / 12 h par joueur (admins illimités, et entre admins seulement) ; propositions expirées après 48 h ou annulées si la carte n'est plus dispo. Marché : « Proposer à tout le monde » (2 appuis) met un doublon au marché, les autres y font une offre, le vendeur accepte celle qu'il veut (l'annonce se ferme). Compteur des propositions reçues dans la barre du haut.

## Code
- `components/Card.tsx` : carte unique (cadre PNG + photo + titre), utilisée partout. `InteractiveCard.tsx` : tilt 3D + holo.
- `components/PackOpener.tsx` + `components/booster/{BoosterPack,CardStack,Recap}.tsx` : animation d'ouverture.
- Tailles pendant l'ouverture (`app/globals.css`) : `--bw` = largeur des cartes (dépend de la hauteur d'écran). Les cartes font ~92 % de la largeur du paquet scellé (canvas de `BoosterPack` en `-inset-[37.65%]`) et déborde de la zone : `.booster-top` descend la zone (paquet ET pile de cartes, pour que la 1re carte apparaisse à la place du paquet), `.pack-below` pousse le texte d'aide sous le paquet.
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
5. `open_pack_v2.sql` : tirage des boosters v2 + colonnes holo. Sa fonction `open_pack()` est remplacée par celle de `admin_pool.sql` (étape 9) : ne jamais ré-exécuter `open_pack_v2.sql` ni une version plus ancienne après, le front attend `{slots:[{card,is_new,is_holo}], next_at}`.

6. `admin_images.sql` : bibliothèque d'images admin (table `admin_images` + bucket PRIVÉ `admin-images`, tout en `is_admin()`).
7. `admin_images_done.sql` : case « Déjà fait » sur les images de la bibliothèque (partagée entre admins).
8. `cards_source_image.sql` : colonne `cards.source_image_id` + trigger qui synchronise automatiquement `admin_images.done`.
9. `admin_pool.sql` : les admins tirent dans un pool à part (nouvelle `open_pack()`, même format de retour) : un Unique tiré par un admin reste tirable par les joueurs, pas de First Drop ni de « Derniers exploits » pour les admins ; nettoie aussi les traces des tests déjà faits.
10. `trades.sql` : échanges (table `trade_offers`, `profiles.last_trade_at`, fonctions `trade_overview`, `create_trade_offer`, `respond_trade_offer`, `cancel_trade_offer`).
11. `trades_market.sql` : marché des échanges (table `trade_listings`, `trade_offers.listing_id`, fonctions `create_listing`, `cancel_listing`, `offer_on_listing` ; remplace `trade_overview`, `respond_trade_offer` et `trade_cleanup`).
12. `usernames_unique.sql` : pseudos uniques sans tenir compte des majuscules (index sur `lower(trim(username))`) + `username_available()` vérifiée à l'inscription.
13. `drop_rates.sql` : table `rarity_weights` + `set_rarity_weights()` (admin, total 1000 ‰) ; remplace `open_pack()` pour lire les poids. Après ça, ne plus ré-exécuter `admin_pool.sql` ni `open_pack_v2.sql`.
14. `trades_v2.sql` : marché public limité à 24 h + échanges privés en 2 étapes (table `private_trades`, fonctions `create_private_trade`, `counter_private_trade`, `respond_private_trade`, `cancel_private_trade` ; remplace `trade_overview`, `trade_cleanup`, `offer_on_listing` et `respond_trade_offer`).
15. `leaderboard.sql` : fonction `get_leaderboard()` (classement par pool — admins entre admins, joueurs entre joueurs — par % de cartes possédées + détail par rareté et holo).
16. `pack_stack.sql` : recharge d'1 booster toutes les 30 min, cumulable jusqu'à 10 pour les joueurs normaux (remplace `open_pack()` de `drop_rates.sql` en conservant `rarity_weights`).
17. `admin_secrete_each.sql` : chaque admin peut tirer 1 exemplaire de chaque carte Secrète (`unique`), sans rien changer pour les joueurs normaux (1/1 global).
18. `cards_storage_delete.sql` : droit de suppression sur le bucket `cards` pour les admins (nettoyage des anciennes photos lors de l'édition/suppression d'une carte).
19. `count_pending_trades.sql` : fonction RPC `count_pending_trades()` qui regroupe en 1 appel les 3 compteurs d'échanges en attente de la barre du haut.
20. `db_cleanup.sql` : payload JSON allégé (`card_public_json()`) dans `trade_overview()` et purge auto des échanges résolus > 7 j et anciens `pulls_log` (> 100 derniers).
21. `secret_mode.sql` : règle de tirage des Secrètes configurable dans `/admin` (`app_settings.secret_mode`, `set_secret_mode()`, `card_drawable()`).
22. `perf_optimizations.sql` : index d'échanges/cartes, policies RLS en `(select auth.uid())`, `trade_overview()` 100 % lecture seule sans `trade_spare()` N+1, et trigger léger de purge sur `pulls_log`.

Après ta propre inscription : `update public.profiles set is_admin = true where username = 'TON_PSEUDO';`

## Pièges connus
- Un compte sans ligne dans `profiles` est renvoyé vers /login en boucle (le trigger d'inscription la crée ; sinon l'insérer à la main).
- Les liens de confirmation d'email pointent vers localhost tant que Supabase → Authentication → URL Configuration n'a pas l'adresse Vercel.
- Les URL de déploiement Vercel du type `tcg-xxxx-….vercel.app` sont figées sur UN commit et protégées par login Vercel ; utiliser l'alias de production.
- Changer le code maître `CHANGE-MOI` avant d'ouvrir le site.
