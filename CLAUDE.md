# Code Omerta (TCG entre potes)

Lire aussi `AGENTS.md` : ce Next.js 16 a des changements incompatibles, lire `node_modules/next/dist/docs/` avant de coder.
Les cadres et effets visuels des cartes sont spécifiés dans `CARDS_SPECS.md` (Phase 1 et Phase 2 implémentées).

## Stack
Next.js 16.5 (Turbopack, `cacheComponents` + `partialPrefetching`, `experimental.staleTimes` dynamic 60 s / static 300 s), React 19, Tailwind 4, Three.js, `motion`, `canvas-confetti`, Supabase (Auth avec cache JWKS local, PostgreSQL, Storage).
Déployé sur Vercel (`main` → production, `vercel.json` en région `cdg1`). Variables : `NEXT_PUBLIC_SUPABASE_URL` (`https://<id>.supabase.co`, PAS l'adresse du dashboard) et `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clé `sb_publishable_…`), dans `.env.local` (ignoré par git) et dans Vercel.

## Fonctionnement
- **Connexion & inscription** : email + mot de passe ; inscription avec pseudo unique insensible à la casse (`username_available()`), email (confirmation par mail) et code d'invitation (code maître `app_secrets.invite_code` ou invitation à usage unique générée dans `/admin`).
- **Booster (`/open`)** : **5 boosters de départ** (`STARTER_PACKS = 5`) pour tout nouveau compte, puis recharge d'**1 booster toutes les 30 min** (`COOLDOWN_MS`), cumulable jusqu'à **10** (`MAX_PACK_STACK`) ; les admins n'ont pas de limite. Tirage atomique côté base (`open_pack()`), 5 cartes sans doublon dans un même pack, 1 chance sur 20 de version holo, renvoyées de la moins rare à la plus rare, avec incrémentation de `profiles.packs_opened`.
- **Raretés & Secrètes** : 6 raretés (`public/frames/*.webp`, originaux dans `carte_model/`) : `commun`, `rare`, `epique`, `legendaire`, `prismatique`, `unique` (affichée « Secrète », la clé reste `unique`). Poids sur 10 000 (‱), saisis en % dans `/admin` → Drop (table `rarity_weights`, défaut 6000 / 2500 / 1000 / 400 / 90 / 10). La règle d'obtention des Secrètes est réglable dans `/admin` → Drop (`app_settings.secret_mode` : `global_unique`, `one_per_player`, `unlimited`).
- **Secrètes masquées & portail vidéo** : hors admins, les Secrètes non débloquées sont masquées dans `/collection` et exclues du dénominateur affiché dans `/leaderboard`. Sur les Secrètes associées à une vidéo (`lib/cardVideos.ts`, `public/videos/*.mp4`), un appui maintenu déclenche un portail vidéo cyber-glitch plein écran accompagné d'effets sonores (`public/sounds/secret-*.mp3`).
- **`/admin` (réservé aux `profiles.is_admin`)** : onglets **Créer**, **Modifier** (grille triable/filtrable, édition, suppression avec nettoyage Storage), **Collection** (toutes les cartes visibles), **Images** (upload multiple, bucket privé `admin-images`, URL signées à la demande, recadrage `CropEditor` + `lib/cropImage.ts` cuit en WebP 600×725 dans `cards.image_url`, case « Déjà fait » synchronisée automatiquement et bouton de purge), **Drop** (poids + règle des Secrètes), **Boosters** (attribution ciblée par pseudo + quantité hors plafond dans `profiles.bonus_packs`, historique `booster_grants`), **Messages** (lecture seule des messages envoyés par les joueurs, marquer lu/supprimer), **Propositions** (`components/AdminProposals.tsx` : validation des cartes proposées par les joueurs, édition du titre/rareté/recadrage, acceptation qui crée atomiquement la carte dans `public.cards` et publie la photo dans `cards`, refus avec motif optionnel et nettoyage du bucket privé `card-proposals`), et **Invitations**.
- **`/proposals`** (`components/CardProposals.tsx`) : page pour les joueurs normaux permettant de proposer une carte (titre, rareté publique suggérée, photo recadrée en WebP 600×725 via `CropEditor` stockée dans le bucket privé `card-proposals`, note optionnelle, max 5 en attente), de suivre l'état (`En attente`, `Acceptée · #XXX`, `Refusée` + motif) et d'annuler une proposition en attente.
- **`/settings`** (`components/AccountSettings.tsx`, `app/settings/actions.ts`) : préférences audio/langue, changement de pseudo (`change_username()`), changement de mot de passe, envoi de message à sens unique aux admins (`send_admin_message()`), et suppression de compte (`delete_my_account()`). Accessible depuis `SettingsMenu` ou le pseudo dans `Nav`.
- **`/collection`** : cartes possédées, inspection 3D (`CardInspector` avec bascule Normal / Holo et fermeture sur le fond sans clic traversant), fil « Derniers exploits », solde de **coins** et bouton **Vendre des doublons** (`components/SellDuplicates.tsx` + `app/collection/actions.ts` : vente par rareté ou en masse selon `1 / 2 / 4 / 6 / 10` coins, copies normales uniquement, minimum 1 exemplaire conservé, Secrètes exclues). Clic sur une carte : bouton **Vendre 1 doublon** dans la fenêtre d'inspection (`components/SellCard.tsx`, `sell_card()`, avec confirmation, mêmes prix et règles).
- **`/leaderboard`** : classement par pool (joueurs entre joueurs, admins entre admins) via `get_leaderboard()`, affichant le % de collection, le nombre de packs ouverts (`packs_opened`), et au clic le détail par rareté + holos.
- **Tri & filtres** (`lib/sortCards.ts` + `components/SortSelect.tsx`) : toutes les grilles de cartes se trient par numéro, rareté ou doublons avec bouton d'inversion de sens (↑ / ↓) et se filtrent par rareté (avec le nombre de cartes affichées) ; les doublons s'affichent `+N`.
- **`/trades`** (`components/TradeCenter.tsx`) : trois onglets :
  - **Marché public** : mettre un doublon au marché (annonces expirant au bout de 24 h), faire une offre sur une annonce ou accepter une offre reçue (l'annonce se ferme).
  - **Échange privé** : recherche par pseudo et proposition en 2 étapes (offre → contre-offre → validation).
  - **Market** : boutique de boosters à **100 coins** pièce (`buy_boosters()`, ajoutés dans `profiles.bonus_packs` hors plafond 10/10) et **Roulette** (`components/Roulette.tsx`, `spin_roulette()`) : mises de 10 à 500 coins, on peut tout perdre, Secrète de 0,1 % à 3 %. Tirage dans la base, chances affichées = chances réelles (`roulette_info()`). Une carte gagnée a 1 chance sur 20 d'être Holo ; `packs_opened` ne bouge pas ; les admins paient aussi. Quitter la page pendant l'animation n'annule pas le lancer.
  - Règles communes : copies normales uniquement (pas les holo), minimum 1 exemplaire conservé, même rareté, 1 échange accepté / 12 h (admins illimités et dans leur pool à part), compteur des actions en attente dans la barre du haut (`count_pending_trades()`).

## Style du site (« Dossier Omerta »)
- Neutres chauds, or terni, titres serif, angles nets. Les palettes Tailwind `zinc` et `amber` et les arrondis sont redéfinis dans `app/globals.css` (`@theme`) : utiliser ces classes, pas de couleur en dur.
- Classes communes dans `app/globals.css` : `.page-header`, `.page-title`, `.panel`, `.btn-main`, `.btn-ghost`, `.field`, `.tabs` / `.tab`. En-tête de page : `components/PageHeader.tsx`. Icône de coins : `components/CoinIcon.tsx`.
- `.card-wrapper` et `.booster-css` remettent les valeurs Tailwind d'origine : la refonte ne change pas les cartes ni les boosters.
- Le tapis vert est réservé à la roulette (`.roulette`).

## Code
- `components/Card.tsx` + `components/card/{CardTiltContext,CardVfx,DomedOrnamentCanvas,HoloReliefPhoto,SecretCorruptionCanvas,SecretGlitchSync,SecretPortalCanvas,SecretVideoPortal}.tsx` + `InteractiveCard.tsx` + `CardInspector.tsx` : rendu unique des cartes, VFX statiques/interactifs, tilt 3D, relief Holo, ornements bombés et portail vidéo Secrète.
- `components/PackOpener.tsx` + `components/booster/{BoosterPack,CardBack,CardStack,Recap,RevealBackdrop,TornPack}.tsx` : ouverture 3D, pile interactive et récapitulatif. Booster 3D : `lib/boosterScene.ts` (Three.js avec hibernation WebGL et logo `public/logo.webp`).
- Tailles pendant l'ouverture (`app/globals.css`) : `--bw` = largeur des cartes (dépend de la hauteur d'écran). Les cartes font ~92 % de la largeur du paquet scellé (canvas de `BoosterPack` en `-inset-[37.65%]`) et débordent de la zone : `.booster-top` descend la zone (paquet ET pile de cartes), `.pack-below` pousse le compteur sous le paquet.
- `app/cache-actions.ts`, `components/PageSkeletons.tsx`, `components/Nav.tsx`, `components/NavLinks.tsx` : invalidation du cache routeur client (`invalidateClientRoutes(tag)` après une écriture directe côté client, `updateTag()` dans les server actions) et skeletons de chargement.
- `lib/supabase/{client,server,jwks}.ts` + `proxy.ts` : `createClient()` appelle `await connection()` (requis avec `cacheComponents`), vérification JWT locale via cache JWKS, `React.cache` pour `getSessionUserId()` / `requireProfile()` (redirige vers `/login`).
- `lib/imageCache.ts` + `components/CachedImage.tsx` : cache client des images. `next.config.ts` met `/frames`, `/sounds`, `/videos` et `/logo.webp` en cache un jour : ces fichiers n'ont pas de hash, donc renommer un fichier modifié pour qu'il soit vu tout de suite. `Card` est en `memo` : lui passer des props stables dans les grilles.
- `lib/i18n.ts` / `lib/i18n-server.ts` / `components/I18nProvider.tsx` / `components/SettingsMenu.tsx` : textes FR/EN (jamais en dur ; noms des cartes non traduits), langue dans le cookie `lang`, réglages audio.
- `lib/sfx.ts` : sons du booster et de la roulette synthétisés (son coupé / volume en `localStorage`) et lecture des bruitages du portail Secrète (`public/sounds/secret-*.mp3`). `lib/cardVideos.ts` : association des cartes Secrètes vers `public/videos/*.mp4` (compresser avant d'ajouter : 720 px de large, H.264, `+faststart`, moins de 10 Mo).
- Chaque route a un `loading.tsx` (sinon avertissement « uncached data outside Suspense »).

## SQL Supabase (SQL Editor, rien ne se lance tout seul)
`supabase/schema.sql` couvre la base initiale jusqu'à l'étape 13 (`drop_rates.sql`) ; pour une base neuve, exécuter `schema.sql`, puis `drop_rates.sql` (13, car `schema.sql` crée encore les poids sur 1000 alors que `/admin` les enregistre sur 10 000), puis les étapes 14 à 27. Pour une base déjà créée, exécuter seulement les migrations manquantes dans cet ordre :
1. `invitations.sql` : table `invitations`, `create_invite()`, trigger d'inscription.
2. `grants.sql` : droits API (les projets Supabase récents n'en donnent plus automatiquement ; sans ça, erreur `42501`).
3. `rarities.sql` : 6 raretés, plus de limite à 3 cartes.
4. `cards_delete.sql` : suppression de cartes par l'admin.
5. `open_pack_v2.sql` : tirage des boosters v2 + colonnes holo. Remplacé ensuite par `admin_pool.sql` / `drop_rates.sql` / `pack_stack.sql` : ne jamais ré-exécuter une ancienne version après.
6. `admin_images.sql` : bibliothèque d'images admin (table `admin_images` + bucket PRIVÉ `admin-images`, tout en `is_admin()`).
7. `admin_images_done.sql` : case « Déjà fait » sur les images de la bibliothèque (partagée entre admins).
8. `cards_source_image.sql` : colonne `cards.source_image_id` + trigger qui synchronise automatiquement `admin_images.done`.
9. `admin_pool.sql` : pool séparé pour les admins (un Unique tiré par un admin reste tirable par les joueurs, pas de First Drop ni de « Derniers exploits »).
10. `trades.sql` : échanges (table `trade_offers`, `profiles.last_trade_at`, `trade_overview`, `create_trade_offer`, `respond_trade_offer`, `cancel_trade_offer`).
11. `trades_market.sql` : marché des échanges (table `trade_listings`, `trade_offers.listing_id`, `create_listing`, `cancel_listing`, `offer_on_listing`).
12. `usernames_unique.sql` : pseudos uniques sans tenir compte des majuscules (index sur `lower(trim(username))`) + `username_available()` vérifiée à l'inscription.
13. `drop_rates.sql` : table `rarity_weights` + `set_rarity_weights()` (admin, total 10 000 ‱, convertit les anciens poids sur 1000) ; met à jour `open_pack()` pour lire les poids. Ne pas ré-exécuter après l'étape 16 : elle remettrait une ancienne `open_pack()`.
14. `trades_v2.sql` : marché public limité à 24 h + échanges privés en 2 étapes (table `private_trades`, `create_private_trade`, `counter_private_trade`, `respond_private_trade`, `cancel_private_trade`).
15. `leaderboard.sql` : ajoute `profiles.packs_opened` (avec rattrapage de l'historique) et crée `get_leaderboard()` (classement par pool — admins entre admins, joueurs entre joueurs — par % de cartes possédées, nombre de packs ouverts `packs` et détail par rareté et holo).
16. `pack_stack.sql` : colonne `profiles.packs_opened`, **5 boosters de départ** (`c_starter = 5`), recharge d'1 booster toutes les 30 min cumulable jusqu'à 10 pour les joueurs normaux, et incrémentation de `packs_opened` dans `open_pack()` (remplace `open_pack()` de `drop_rates.sql` en conservant `rarity_weights`).
17. `admin_secrete_each.sql` : chaque admin peut tirer 1 exemplaire de chaque carte Secrète (`unique`), sans rien changer pour les joueurs normaux (1/1 global).
18. `cards_storage_delete.sql` : droit de suppression sur le bucket `cards` pour les admins (nettoyage des anciennes photos lors de l'édition/suppression d'une carte).
19. `count_pending_trades.sql` : fonction RPC `count_pending_trades()` qui regroupe en 1 appel les 3 compteurs d'échanges en attente de la barre du haut.
20. `db_cleanup.sql` : payload JSON allégé (`card_public_json()`) dans `trade_overview()` et purge auto des échanges résolus > 7 j et anciens `pulls_log` (> 100 derniers).
21. `secret_mode.sql` : règle de tirage des Secrètes configurable dans `/admin` (`app_settings.secret_mode`, `set_secret_mode()`, `card_drawable()`).
22. `perf_optimizations.sql` : index d'échanges/cartes, policies RLS en `(select auth.uid())`, `trade_overview()` / `create_*` / `count_pending_trades()` optimisés et trigger léger de purge sur `pulls_log`.
23. `account_boosters_messages.sql` : colonne `profiles.bonus_packs` + `booster_grants` + `grant_boosters()` + mise à jour `open_pack()`, `change_username()`, `delete_my_account()` + durcissement `handle_new_user()`, table `admin_messages` + `send_admin_message()`.
24. `card_proposals.sql` : table `card_proposals`, bucket privé `card-proposals` (2 Mo max, préfixe `<uid>/`), `submit_card_proposal()`, `approve_card_proposal()` (création atomique dans `public.cards` avec verrou consultatif sur `card_number`), et `reject_card_proposal()`.
25. `coins_market.sql` : colonne `profiles.coins`, `sell_duplicates()` (1 / 2 / 4 / 6 / 10 coins par doublon normal, appelle `trade_cleanup()`), et `buy_boosters()` (100 coins / booster, ajoutés dans `profiles.bonus_packs`).
26. `sell_card.sql` : `sell_card(p_card)`, vente d'un seul doublon normal depuis la fenêtre d'une carte (mêmes prix et règles que `sell_duplicates()`).
27. `roulette.sql` : `roulette_odds()` (paliers et chances, seule source), `roulette_info()` et `spin_roulette(p_bet)`. Une rareté sans carte disponible passe sa part à la rareté juste en dessous.

Après ta propre inscription : `update public.profiles set is_admin = true where username = 'TON_PSEUDO';`

## Pièges connus
- **Deux versions de `open_pack()`** : `pack_stack.sql` (16) fixe les taux des joueurs dans le code (50 / 29 / 15 / 4,15 / 1,8 / 0,05 %, `rarity_weights` ne sert qu'aux admins) et un taux Holo par rareté. `account_boosters_messages.sql` (23) la remplace par une version où `rarity_weights` s'applique à tous et où le Holo est à 1 sur 20. La dernière exécutée gagne. Ne pas relancer la 16 après la 23 : les boosters offerts ou achetés (`bonus_packs`) ne s'ouvriraient plus.
- **Lecture trop large via l'API** : les policies `using (true)` sur `cards` et `profiles` laissent un joueur connecté lire les Secrètes masquées, les coins et le statut admin des autres. Le masquage n'est fait qu'à l'affichage.
- Aucun test automatisé : vérifier avec `npx tsc --noEmit`, `npm run lint` (5 erreurs et 2 avertissements déjà connus) et `npm run build`.
- Un compte sans ligne dans `profiles` est renvoyé vers `/login` en boucle (le trigger d'inscription la crée ; sinon l'insérer à la main).
- Les liens de confirmation d'email pointent vers localhost tant que Supabase → Authentication → URL Configuration n'a pas l'adresse Vercel.
- Les URL de déploiement Vercel du type `tcg-xxxx-….vercel.app` sont figées sur UN commit et protégées par login Vercel ; utiliser l'alias de production.
- Changer le code maître `CHANGE-MOI` dans `app_secrets` avant d'ouvrir le site.
