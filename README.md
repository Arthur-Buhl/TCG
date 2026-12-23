# Code Omerta (TCG)

Jeu de cartes à collectionner (TCG) privé entre amis avec ouverture de boosters 3D, versions Holo, cartes Secrètes à portail vidéo, échanges publics/privés, coins, roulette et classement.

## Fonctionnalités

- **Boosters 3D (`/open`)** : ouverture interactive du paquet (glisser pour déchirer, rotation du paquet et de la pile de 5 cartes), **5 boosters de départ** offerts à la création du compte, puis **1 booster toutes les 30 min** (cumulable jusqu'à **10**, admins illimités).
- **6 raretés & versions Holo** : `Commun`, `Rare`, `Épique`, `Légendaire`, `Prismatique` et `Secrète` (`unique`), avec 1 chance sur 20 de tirer une version **Holo**.
- **Cartes Secrètes immersives** : sur les cartes Secrètes associées à une vidéo, un appui maintenu déclenche un portail cyber-glitch plein écran avec effets sonores dédiés.
- **Collection & inspection 3D (`/collection`)** : tri par numéro, rareté ou doublons (sens réversible ↑/↓), filtre par rareté, inspection inclinable en 3D avec bascule **Normal / Holo**, masquage des cartes Secrètes non débloquées et fil **Derniers exploits**.
- **Coins** : monnaie fictive gagnée en vendant ses doublons normaux (`1 / 2 / 4 / 6 / 10` coins selon la rareté, un exemplaire toujours conservé, Holo et Secrètes exclues), par lot ou à l'unité depuis la fenêtre d'une carte.
- **Classement (`/leaderboard`)** : classement par pool (joueurs entre joueurs, admins entre admins) selon l'avancement de collection, avec le nombre de packs ouverts et le détail par rareté et Holo.
- **Échanges (`/trades`)** :
  - **Marché public** : mise en ligne d'un doublon visible pendant 24 h par tout le pool ;
  - **Échange privé** : proposition ciblée par pseudo en 2 étapes (offre → contre-offre → validation).
  - Uniquement entre doublons de même rareté et en copies normales (1 échange accepté / 12 h pour les joueurs).
- **Market (dans `/trades`)** :
  - **Boosters** : 100 coins pièce ;
  - **Roulette** : mise de 10 à 500 coins ; plus elle est grosse, plus les cartes rares sont probables (Secrète de 0,1 % à 3 %), mais on peut tout perdre. Tirage dans la base, chances affichées à l'écran.
- **Propositions (`/proposals`)** : les joueurs proposent des cartes, les admins les valident ou les refusent.
- **Réglages (`/settings`)** : pseudo, mot de passe, message aux admins et suppression du compte.
- **Administration (`/admin`)** : création, édition, recadrage photo et suppression des cartes, bibliothèque d'images privée, réglage des taux de drop et de la règle des Secrètes (`Unique 1/1`, `1 par joueur`, `Illimité`), attribution de boosters, messages et propositions des joueurs, et gestion des codes d'invitation.
- **FR / EN & Audio** : interface bilingue et contrôle du volume dans les réglages.

## Stack technique

- **Framework** : Next.js 16.5 (Turbopack, `cacheComponents`, `partialPrefetching`), React 19
- **Styles & animations** : Tailwind CSS 4, Motion, Three.js (`three`), `canvas-confetti`
- **Backend** : Supabase (Auth + cache JWKS, PostgreSQL + RLS/RPC, Storage)
- **Déploiement** : Vercel (région `cdg1`)

## Installation locale

1. Installer les dépendances :

```bash
npm install
```

2. Créer `.env.local` à la racine avec les variables Supabase :

```env
NEXT_PUBLIC_SUPABASE_URL=https://<id-projet>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<cle_publique_supabase>
```

3. Lancer le serveur de développement :

```bash
npm run dev
```

Scripts disponibles :
- `npm run dev` : serveur local de développement
- `npm run build` : build de production
- `npm run lint` : vérification ESLint

## Base de données Supabase

Exécuter `supabase/schema.sql` dans le **SQL Editor** de Supabase pour initialiser la base, puis appliquer les migrations suivantes dans l'ordre indiqué dans [CLAUDE.md](CLAUDE.md#sql-supabase-sql-editor-rien-ne-se-lance-tout-seul).

## Documentation

- [CLAUDE.md](CLAUDE.md) : architecture, fonctionnement détaillé, fichiers clés et ordre complet des migrations SQL.
- [CARDS_SPECS.md](CARDS_SPECS.md) : spécifications des cadres, géométrie et architecture DOM/VFX du composant `<Card />`.
- [AGENTS.md](AGENTS.md) : consignes Next.js 16 de l'espace de travail.
