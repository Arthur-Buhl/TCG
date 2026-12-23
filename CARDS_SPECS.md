# Spécifications Techniques & Architecture des Cartes (Potes TCG)

> **État du projet :**
> - **Phase 1 (Terminée) :** Cadres de base, géométrie responsive, composant unique `<Card />`, structure DOM à 2 boîtes et gestion du bandeau de titre.
> - **Phase 2 (Implémentée) :** Inclinaison 3D (tilt), faux relief (`HoloReliefPhoto`), ornements bombés (`DomedOrnamentCanvas`), particules/auras (`CardVfx`), variantes **Holo**, ainsi que la rareté **Secrète** cyber-glitch (`SecretGlitchSync`, `SecretCorruptionCanvas`) et son portail vidéo plein écran (`SecretVideoPortal`, `SecretPortalCanvas`).
>
> **Rôle de ce document :** Référence d'architecture du composant `<Card />` et de ses calques pour toute évolution future.

---

## 1. Assets & Raretés

Les visuels sources fournis par Matis se trouvent dans `/carte_model/` (`Commun.png`, `Rare.png`, `Epique.png`, `Legendaire.png`, `Prismatique.png`, `Secret.png`) et les versions optimisées utilisées en production dans `public/frames/*.webp`.

Toutes les images partagent le même ratio (**3:4**), avec extérieur et fenêtre photo détourés.

| Ordre | Rareté (affichage) | Clé | Fichier source (`carte_model/`) | Cadre principal (`public/frames/`) |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Commun | `commun` | `Commun.png` | `commun.webp` |
| 2 | Rare | `rare` | `Rare.png` | `rare.webp` |
| 3 | Épique | `epique` | `Epique.png` | `epique.webp` |
| 4 | Légendaire | `legendaire` | `Legendaire.png` | `legendaire.webp` |
| 5 | Prismatique | `prismatique` | `Prismatique.png` | `prismatique.webp` |
| 6 | Secrète (`1/1` configurable) | `unique` | `Secret.png` | `unique.webp` |

### Calques découpés pour le mode interactif (`public/frames/`)
- **Épique / Légendaire / Prismatique** : `*-base.webp`, `*-ornaments.webp`, `*-ornaments-crest.webp` (ornements bombés en canvas via `DomedOrnamentCanvas`), plus `prismatique-holo.webp`, `prismatique-holo-base.webp` et `prismatique-vfx.webp`.
- **Secrète (`unique`)** : `unique-base.webp`, `unique-frame-bezel.webp`, `unique-glitches-mid.webp`, `unique-glitches-high.webp`, `unique-ornaments.webp`.

---

## 2. Modèle de Données & Composant Unique

Le composant unique `<Card />` ([components/Card.tsx](components/Card.tsx)) est utilisé partout dans l'application (ouverture de booster, grille de collection, récapitulatif, échanges, roulette, inspection, éditeur admin). Il est exporté en `memo` : garder des props stables dans les grilles.

### Props actuelles de `<Card />` :
- `title` (`string`) : titre affiché dans le bandeau supérieur de la carte.
- `imageUrl` (`string | null`, optionnel) : URL ou chemin de la photo de la carte.
- `photoSlot` (`ReactNode`, optionnel) : contenu personnalisé dans la fenêtre photo (ex. `CropEditor` dans l'admin).
- `rarity` (`'commun' | 'rare' | 'epique' | 'legendaire' | 'prismatique' | 'unique'`) : détermine le cadre et les effets associés.
- `isHolo` (`boolean`, défaut : `false`) : active les effets **Holo / shiny** (foil micro-facettes, étincelles, micro-relief sur la photo ; activé par défaut pour `unique` en inspection/carte).
- `interactive` (`boolean`, défaut : `false`) : active le mode manipulable (tilt 3D via `CardTiltContext`, faux relief en profondeur, particules, shaders/canvas).
- `corruptionMode` (`'in' | 'out' | null`, optionnel) : animation de corruption radiale dans la photo lors de l'entrée/sortie du portail vidéo Secrète (`SecretCorruptionCanvas`).
- `staticVfx` (`boolean`, défaut : `false`) : affiche certains effets visuels en mode statique dans les grilles (ex. flux de plasma Prismatique).
- `className` (`string`, optionnel) : classes supplémentaires sur le wrapper externe.

*Note : Aucune métadonnée (badge de rareté, numéro, doublons) n'est incrustée directement sur le visuel de `<Card />` — ces informations restent affichées à l'extérieur du composant.*

---

## 3. Règles d'Architecture DOM & CSS (CRITIQUE)

Pour que les halos, éclats et débordements de cadre ne soient jamais coupés lors du tilt 3D, `<Card />` respecte une séparation en **2 boîtes découplées** :

### Règle d'or : Gestion du `overflow`
- **INTERDICTION de mettre `overflow: hidden`** sur `.card-wrapper` (le conteneur principal) ni sur `.card-3d-body`.
- Le `overflow: hidden` est appliqué **uniquement sur `.card-photo-layer`** (la fenêtre photo).

### Hiérarchie DOM (dans `components/Card.tsx`)

```html
<!-- 1. CONTENEUR EXTERNE FIXE (ne pivote PAS en 3D, PAS de overflow: hidden) -->
<div class="card-wrapper" data-rarity="prismatique" data-holo="false">

  <!-- SLOT VFX ARRIÈRE-PLAN (halos, aurores, particules fixes derrière la carte) -->
  <div class="card-vfx-back" aria-hidden="true"></div>

  <!-- 2. CONTENEUR INTERNE 3D (pilote le tilt CSS 3D preserve-3d / rotateX / rotateY) -->
  <div class="card-3d-body">

    <!-- Calque 1 : Photo + relief Holo + corruption Secrète (seul calque en overflow: hidden) -->
    <div class="card-photo-layer">
      <!-- Photo / HoloReliefPhoto + SecretCorruptionCanvas -->
    </div>

    <!-- Calque 2 : Cadre WebP transparent (légèrement avancé en translateZ en mode interactif) -->
    <img class="card-frame-layer" src="/frames/prismatique.webp" alt="" />

    <!-- Calque 2b (interactif / Secrète) : Ornements bombés, bezel & calques glitch synchronisés -->

    <!-- Calque 3 : Titre HTML/CSS centré dans le bandeau supérieur -->
    <div class="card-title-layer">
      <span>Titre de la carte</span>
    </div>

    <!-- SLOT HOLO / REFLET (brillance spéculaire et micro-facettes, pointer-events: none) -->
    <div class="card-holo-overlay" aria-hidden="true"></div>

    <!-- SLOT VFX AVANT-PLAN (éclats lumineux sur les bords, pointer-events: none) -->
    <div class="card-vfx-front" aria-hidden="true"></div>

  </div>
</div>
```

### Géométrie mesurée (en % de la carte `3:4`)
- **Raretés standard (`commun` → `prismatique`)** :
  - Fenêtre photo : `left: 11.9%`, `top: 19.7%`, `width: 76.2%`, `height: 69.1%` (léger chevauchement de ~0,4 % sous le cadre pour éviter tout interstice).
  - Bandeau de titre : `left: 12%`, `top: 8.6%`, `width: 76%`, `height: 9.6%`.
- **Secrète (`unique`)** :
  - Fenêtre photo : `left: 19.0%`, `top: 22.8%`, `width: 62.0%`, `height: 64.7%`.
  - Bandeau de titre : `left: 16.0%`, `top: 11.9%`, `width: 66.6%`, `height: 6.4%`.
  - Cadre étendu pour les débordements : `left: -7%`, `top: -7%`, `width: 114%`, `height: 114%`.

---

## 4. Gestion du Bandeau de Titre

Le bandeau supérieur est dimensionné pour accueillir **1 ou 2 lignes de texte** centrées horizontalement et verticalement en unités relatives (`cqw` / `line-clamp-2`) grâce au conteneur de taille inline sur la carte. Sur `unique`, le titre est synchronisé avec les micro-glitchs cyber (`SecretTitleBackdrop`).

---

## 5. État d'avancement

### Phase 1 (Terminée)
- [x] Déplacer et convertir les visuels dans `public/frames/*.webp`.
- [x] Créer le composant unique `<Card />` respectant la structure à 2 boîtes et les slots VFX.
- [x] Intégrer `isHolo` dans le modèle de données et les props.
- [x] Caler la fenêtre photo et le bandeau de titre sur les proportions exactes des cadres.
- [x] Développer l'ensemble des écrans (boosters, collection/index, inspection, échanges, classement, admin, réglages, propositions, Market et roulette).

### Phase 2 (Implémentée)
- [x] Tilt 3D interactif (`InteractiveCard`, `CardTiltContext`) et faux relief Holo (`HoloReliefPhoto`).
- [x] Ornements bombés en relief (`DomedOrnamentCanvas`) et effets d'arrière/avant-plan par rareté (`CardVfx`, `RevealBackdrop`).
- [x] Modèle Secrète cyber-glitch (`SecretGlitchSync`, `SecretCorruptionCanvas`) et portail vidéo plein écran avec bruitages (`SecretVideoPortal`, `SecretPortalCanvas`, `lib/sfx.ts`, `lib/cardVideos.ts`).
