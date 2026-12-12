# Spécifications Techniques & Architecture des Cartes (Potes TCG)

> **Note pour le développeur & son assistant IA (Claude) :**
> Ce projet se déroule en **2 phases** :
> - **Phase 1 (Actuelle) :** Mise en place de l'application, des mécaniques (ouverture de boosters, collection/index, zoom sur une carte) avec les **cadres PNG de base** (sans effets visuels).
> - **Phase 2 (Ultérieure) :** Ajout des effets visuels avancés (halos, particules, éruptions Prismatique), de l'inclinaison 3D (tilt), du faux relief, de l'épaisseur et des variantes **Holo (shiny)**.
>
> **Objectif de ce document :** Garantir que le composant de carte créé en Phase 1 soit déjà architecturé proprement pour que la Phase 2 puisse s'y greffer sans refactorisation.

---

## 1. Assets & Raretés

Les 6 cadres de cartes sont actuellement fournis dans le dossier `/carte_model` à la racine du projet.
*Vous êtes libres de les déplacer dans le dossier d'assets public adapté à la stack choisie (ex. `public/frames/` ou `src/assets/frames/`).*

Toutes les images sont des **PNG transparents** (extérieur et fenêtre centrale déjà détourés, bandeau de titre vide) partageant exactement le même ratio (**3:4**) et les mêmes proportions.

| Ordre | Rareté (affichage) | Clé recommandée | Fichier source |
| :---: | :--- | :--- | :--- |
| 1 | Commun | `commun` | `Commun.png` |
| 2 | Rare | `rare` | `Rare.png` |
| 3 | Épique | `epique` | `Epique.png` |
| 4 | Légendaire | `legendaire` | `Legendaire.png` |
| 5 | Prismatique | `prismatique` | `Prismatique.png` |
| 6 | Unique 1/1 | `unique` | `Unique.png` |

---

## 2. Modèle de Données & Composant Unique

Il faut impérativement créer **un seul composant réutilisable** (ex. `<Card />`) utilisé partout dans l'application (ouverture de booster, grille de collection/index, vue zoomée/inspection).

### Props / Champs minimums à prévoir dès la Phase 1 :
- `title` (`string`) : Le titre affiché dans le bandeau supérieur de la carte.
- `imageUrl` (`string`) : L'URL ou le chemin de la photo de la carte.
- `rarity` (`'commun' | 'rare' | 'epique' | 'legendaire' | 'prismatique' | 'unique'`) : Détermine le cadre PNG chargé et les futurs effets.
- `isHolo` (`boolean`, défaut : `false`) : **À prévoir dès maintenant dans le modèle de données et les props** (même si aucun effet visuel n'est codé en Phase 1). Servira en Phase 2 pour les versions "shiny" (surbrillance, reflets, altération de bordure).
- `interactive` (`boolean`, défaut : `false`) : Permettra de distinguer une carte statique dans une grille d'une carte manipulable en 3D (ouverture de booster ou clic dans l'index).

*Note : Aucune autre information (badge de rareté, numéro, doublons) ne doit être incrustée directement sur le visuel de la carte. Si ces infos existent, elles seront affichées à l'extérieur du composant carte.*

---

## 3. Règles d'Architecture DOM & CSS (CRITIQUE)

Pour permettre les futurs effets (halos qui débordent, inclinaison 3D style Pokémon TCG, faux relief entre le cadre et la photo, et effets d'arrière-plan qui restent fixes quand la carte pivote), le composant `<Card />` **doit respecter cette hiérarchie** :

### Règle d'or : Gestion du `overflow`
- **INTERDICTION de mettre `overflow: hidden`** sur le conteneur principal de la carte (sinon les futurs halos dorés et éruptions Prismatique qui dépassent du cadre seront coupés net).
- Le `overflow: hidden` doit être appliqué **uniquement sur le conteneur de la photo** à l'intérieur.

### Structure HTML recommandée (2 boîtes découplées)

```html
<!-- 1. CONTENEUR EXTERNE FIXE (ne pivote PAS en 3D, PAS de overflow: hidden) -->
<div class="card-wrapper" data-rarity="prismatique" data-holo="false">

  <!-- SLOT VFX ARRIÈRE-PLAN (Phase 2 : halos, aurores, particules qui restent derrière sans pivoter) -->
  <div class="card-vfx-back" aria-hidden="true"></div>

  <!-- 2. CONTENEUR INTERNE 3D (C'est lui qui pivotera en CSS 3D : perspective / rotateX / rotateY) -->
  <div class="card-3d-body">

    <!-- Calque 1 : La photo (recadrée proprement dans la fenêtre centrale) -->
    <div class="card-photo-layer">
      <img src="..." alt="..." /> <!-- object-fit: cover -->
    </div>

    <!-- Calque 2 : Le cadre PNG transparent (Phase 2 : légèrement avancé en translateZ pour le faux relief) -->
    <img class="card-frame-layer" src="/frames/Prismatique.png" alt="" />

    <!-- Calque 3 : Le titre en HTML/CSS pur (centré dans le bandeau supérieur) -->
    <div class="card-title-layer">
      <span>Titre de la carte</span>
    </div>

    <!-- SLOT HOLO / REFLET (Phase 2 : brillance au survol / mode isHolo, pointer-events: none) -->
    <div class="card-holo-overlay" aria-hidden="true"></div>

    <!-- SLOT VFX AVANT-PLAN (Phase 2 : éclats lumineux sur les bords, pointer-events: none) -->
    <div class="card-vfx-front" aria-hidden="true"></div>

  </div>
</div>
```

### Points clés pour le CSS :
1. **Attributs de données (`data-rarity`, `data-holo`) :** Toujours les exposer sur `.card-wrapper` pour faciliter le ciblage CSS/JS lors de la Phase 2.
2. **Calques non-bloquants :** Tous les slots VFX (`.card-vfx-back`, `.card-holo-overlay`, `.card-vfx-front`) doivent avoir `pointer-events: none`.
3. **Préparation 3D :** `.card-3d-body` devra pouvoir accueillir `transform-style: preserve-3d` sans casser l'affichage (ce qui permettra en Phase 2 d'ajouter facilement une mini-épaisseur et un léger `translateZ` sur `.card-frame-layer` pour le faux relief).
4. **Pas de retournement complet (Flip) :** Il n'y a pas de dos de carte à gérer pour l'inspection ; la rotation 3D future sera uniquement une inclinaison légère (tilt sur les côtés/haut/bas).

---

## 4. Gestion du Bandeau de Titre

Le bandeau supérieur des 6 PNG a été volontairement agrandi pour accueillir **1 ou 2 lignes de texte**.
- Le texte doit être **centré horizontalement et verticalement** à l'intérieur de la zone du bandeau (en utilisant des pourcentages relatifs à la taille de la carte pour rester responsive, que la carte soit petite dans une grille ou grande en zoom).
- Prévoir un retour à la ligne propre (`word-wrap` / `line-clamp: 2`) et une taille de police adaptative (ex. `clamp()` ou `cqw` avec `container-type: inline-size` sur la carte) pour que le texte ne déborde jamais du bandeau.

---

## 5. Résumé : Ce qu'il faut faire maintenant (Phase 1)

- [ ] Déplacer les 6 PNG de `carte_model/` vers le dossier d'assets du projet.
- [ ] Créer le composant unique `<Card />` respectant la structure à 2 boîtes (sans `overflow: hidden` global) et les slots VFX vides.
- [ ] Intégrer le champ `isHolo` dans le modèle de données (sans coder l'effet visuel).
- [ ] Caler proprement la fenêtre de la photo (`object-fit: cover`) et la zone de texte (1-2 lignes) sur les proportions des PNG.
- [ ] Développer les fonctionnalités de l'app (boosters, collection/index, vue détaillée au clic).