// Textes de l'interface en français et en anglais. Les noms des cartes ne sont jamais traduits.
// Langue choisie dans les réglages (engrenage de la barre du haut), gardée dans le cookie `lang`.
import type { Rarity } from "./types";

export const LANGS = ["fr", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "lang";
export const parseLang = (v: string | undefined | null): Lang => (v === "en" ? "en" : "fr");

const fr = {
  locale: "fr-FR",
  loading: "Chargement…",
  rarity: {
    commun: "Commun", rare: "Rare", epique: "Épique", legendaire: "Légendaire", prismatique: "Prismatique", unique: "Unique 1/1",
  } satisfies Record<Rarity, string>,
  nav: { booster: "Booster", collection: "Collection", admin: "Admin", logout: "Déconnexion" },
  settings: {
    open: "Réglages", title: "Réglages", sound: "Son", soundOn: "Activé", soundOff: "Coupé", volume: "Volume",
    language: "Langue",
  },
  login: {
    tagline: "3 Légendaires. 0,1 %. Bonne chance.", signIn: "Connexion", signUp: "Inscription",
    username: "Pseudo", invite: "Code d'invitation", email: "Email", password: "Mot de passe",
    submitIn: "Se connecter", submitUp: "Créer mon compte",
    errCredentials: "Email ou mot de passe incorrect.", errUsername: "Pseudo : 2 à 24 caractères.",
    errInvite: "Code d'invitation invalide ou pseudo déjà pris.", confirm: "Compte créé ! Confirme ton email puis connecte-toi.",
  },
  open: {
    title: "Ouvrir un booster",
    subtitle: "5 cartes toutes les 1h30, tirées parmi toutes les cartes du jeu.",
    adminNoLimit: " (Admin : sans limite de temps.)",
    ready: "Ton booster est prêt", recharging: "Booster en recharge",
    hint: "Glisse de gauche à droite sur le paquet pour le déchirer, ou touche-le.",
    nextIn: "Prochain booster dans", openPack: "Ouvrir le booster", packLabel: "BOOSTER · 5 CARTES",
    cardOf: (i: number, n: number) => `Carte ${i} / ${n}`,
    tapToNext: "touche la carte pour passer", lastCard: "la dernière carte…",
    flip: "Retourner la carte", seeRecap: "Voir le récapitulatif", next: "Carte suivante →",
    isNew: "NOUVEAU", yourPull: "Ton tirage", again: "Ouvrir un autre booster", inspectHint: "Touche une carte pour l'inspecter.",
  },
  collection: {
    complete: "Collection complète ★", sortBy: "Trier par", sortNumber: "Numéro", sortRarity: "Rareté",
    feedTitle: "Derniers exploits", feedEmpty: "Personne n'a encore réussi l'exploit.",
    pulled: "a tiré", aLegendary: "une Légendaire",
    inspect: (name: string) => `Inspecter ${name}`, inspecting: (name: string) => `Inspection de ${name}`,
    close: "Fermer", holoVersion: "Version holo",
    holoLocked: "Pas encore débloquée : tire cette carte en version holo dans un booster",
    holoNotUnlocked: "Version holo non débloquée.", firstDrop: "First Drop",
  },
  admin: {
    cards: "Cartes", invitations: "Invitations", generate: "Générer un code", noInvite: "Aucune invitation pour l'instant.",
    usedBy: (u: string) => `utilisé par ${u}`, copy: "Copier", copied: "Copié ✓",
    tabCreate: "Créer une carte", tabEdit: (n: number) => `Modifier (${n})`, tabCollection: (n: number) => `Collection (${n})`,
    tabImages: (n: number) => `Images (${n})`, noCards: "Aucune carte pour l'instant.", edit: (name: string) => `Modifier ${name}`,
    backToCards: "← Retour aux cartes",
    // Formulaire de carte
    title: "Titre (1-2 lignes)", rarityLabel: "Type de carte (cadre)", photo: "Photo", closeLibrary: "Fermer la bibliothèque",
    pickFromLibrary: (n: number) => `Choisir dans la bibliothèque (${n} à faire)`, importPhoto: "Importer une image",
    sourceImage: "Repartir de l'image d'origine",
    saving: "Enregistrement…", save: "Enregistrer", create: "Créer la carte", delete: "Supprimer",
    deleteConfirm: (no: string, name: string) => `Supprimer définitivement ${no} « ${name} » ?\nElle disparaîtra aussi des collections des joueurs.`,
    directEdit: "Édition directe sur la carte", preview: "Aperçu", cardNamePlaceholder: "Nom de la carte",
    importing: "Import dans la bibliothèque…", saved: "Enregistré ✓", error: (m: string) => `Erreur : ${m}`,
    deleteRefused: "suppression refusée (droits admin ?)", imageNotLoaded: "L'image n'est pas encore chargée.",
    // Recadrage
    loadError: "Impossible de charger cette image.", zoomOut: "Dézoomer", zoom: "Zoom", zoomIn: "Zoomer",
    rotateLeft: "Pivoter à gauche de 90°", rotation: "Rotation", rotateRight: "Pivoter à droite de 90°",
    cropHint: "Glisse sur la carte pour déplacer, molette pour zoomer.", reset: "Réinitialiser",
    // Bibliothèque
    libEmpty: "Aucune image dans la bibliothèque.", done: "Fait", alreadyDone: "Déjà fait",
    noTodo: "Aucune image à faire.", noDone: "Aucune image marquée comme faite.", noImages: "Aucune image pour l'instant.",
    uploading: (i: number, n: number) => `Envoi ${i}/${n}…`,
    added: (n: number) => `${n} image${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""} ✓`,
    errorAfter: (ok: number, n: number, m: string) => `Erreur après ${ok}/${n} : ${m}`,
    editRefused: "modification refusée", runDoneSql: " (as-tu exécuté admin_images_done.sql ?)",
    deleteImageConfirm: "Supprimer cette image de la bibliothèque ?\n(Les cartes déjà créées avec ne changent pas.)",
    imageDeleted: "Image supprimée ✓", deleteImage: "Supprimer l'image",
    libInfo: "Visibles par les admins uniquement. Une image passe en « Déjà fait » dès qu'une carte est créée avec.",
    addImages: "Ajouter des images", sending: "Envoi…",
    filterTodo: (n: number) => `À faire (${n})`, filterDone: (n: number) => `Déjà faites (${n})`, filterAll: (n: number) => `Toutes (${n})`,
  },
};

export type Dict = typeof fr;

const en: Dict = {
  locale: "en-GB",
  loading: "Loading…",
  rarity: { commun: "Common", rare: "Rare", epique: "Epic", legendaire: "Legendary", prismatique: "Prismatic", unique: "Unique 1/1" },
  nav: { booster: "Booster", collection: "Collection", admin: "Admin", logout: "Log out" },
  settings: { open: "Settings", title: "Settings", sound: "Sound", soundOn: "On", soundOff: "Off", volume: "Volume", language: "Language" },
  login: {
    tagline: "3 Legendaries. 0.1%. Good luck.", signIn: "Sign in", signUp: "Sign up",
    username: "Username", invite: "Invite code", email: "Email", password: "Password",
    submitIn: "Sign in", submitUp: "Create my account",
    errCredentials: "Wrong email or password.", errUsername: "Username: 2 to 24 characters.",
    errInvite: "Invalid invite code or username already taken.", confirm: "Account created! Confirm your email, then sign in.",
  },
  open: {
    title: "Open a booster",
    subtitle: "5 cards every 1h30, drawn from every card in the game.",
    adminNoLimit: " (Admin: no time limit.)",
    ready: "Your booster is ready", recharging: "Booster recharging",
    hint: "Swipe left to right across the pack to tear it open, or tap it.",
    nextIn: "Next booster in", openPack: "Open the booster", packLabel: "BOOSTER · 5 CARDS",
    cardOf: (i, n) => `Card ${i} / ${n}`,
    tapToNext: "tap the card to continue", lastCard: "the last card…",
    flip: "Flip the card", seeRecap: "See summary", next: "Next card →",
    isNew: "NEW", yourPull: "Your pull", again: "Open another booster", inspectHint: "Tap a card to inspect it.",
  },
  collection: {
    complete: "Collection complete ★", sortBy: "Sort by", sortNumber: "Number", sortRarity: "Rarity",
    feedTitle: "Latest feats", feedEmpty: "Nobody has pulled it off yet.",
    pulled: "pulled", aLegendary: "a Legendary",
    inspect: (name) => `Inspect ${name}`, inspecting: (name) => `Inspecting ${name}`,
    close: "Close", holoVersion: "Holo version",
    holoLocked: "Not unlocked yet: pull this card as a holo in a booster",
    holoNotUnlocked: "Holo version not unlocked.", firstDrop: "First Drop",
  },
  admin: {
    cards: "Cards", invitations: "Invitations", generate: "Generate a code", noInvite: "No invitations yet.",
    usedBy: (u) => `used by ${u}`, copy: "Copy", copied: "Copied ✓",
    tabCreate: "Create a card", tabEdit: (n) => `Edit (${n})`, tabCollection: (n) => `Collection (${n})`,
    tabImages: (n) => `Images (${n})`, noCards: "No cards yet.", edit: (name) => `Edit ${name}`,
    backToCards: "← Back to cards",
    title: "Title (1-2 lines)", rarityLabel: "Card type (frame)", photo: "Photo", closeLibrary: "Close the library",
    pickFromLibrary: (n) => `Pick from the library (${n} to do)`, importPhoto: "Import an image",
    sourceImage: "Start again from the original image",
    saving: "Saving…", save: "Save", create: "Create the card", delete: "Delete",
    deleteConfirm: (no, name) => `Permanently delete ${no} “${name}”?\nIt will also disappear from players' collections.`,
    directEdit: "Edit directly on the card", preview: "Preview", cardNamePlaceholder: "Card name",
    importing: "Importing into the library…", saved: "Saved ✓", error: (m) => `Error: ${m}`,
    deleteRefused: "deletion refused (admin rights?)", imageNotLoaded: "The image has not loaded yet.",
    loadError: "Could not load this image.", zoomOut: "Zoom out", zoom: "Zoom", zoomIn: "Zoom in",
    rotateLeft: "Rotate 90° left", rotation: "Rotation", rotateRight: "Rotate 90° right",
    cropHint: "Drag on the card to move, scroll to zoom.", reset: "Reset",
    libEmpty: "No images in the library.", done: "Done", alreadyDone: "Already done",
    noTodo: "No images to do.", noDone: "No images marked as done.", noImages: "No images yet.",
    uploading: (i, n) => `Uploading ${i}/${n}…`,
    added: (n) => `${n} image${n > 1 ? "s" : ""} added ✓`,
    errorAfter: (ok, n, m) => `Error after ${ok}/${n}: ${m}`,
    editRefused: "change refused", runDoneSql: " (did you run admin_images_done.sql?)",
    deleteImageConfirm: "Delete this image from the library?\n(Cards already made with it don't change.)",
    imageDeleted: "Image deleted ✓", deleteImage: "Delete the image",
    libInfo: "Visible to admins only. An image becomes “Already done” as soon as a card is created with it.",
    addImages: "Add images", sending: "Uploading…",
    filterTodo: (n) => `To do (${n})`, filterDone: (n) => `Already done (${n})`, filterAll: (n) => `All (${n})`,
  },
};

export const DICTS: Record<Lang, Dict> = { fr, en };
