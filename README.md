# Tilāwa · تلاوة

Application pour mémoriser et réviser le Coran avec ton récitateur.

## Mettre l'appli en ligne (GitHub Pages, gratuit) — à faire une seule fois

À faire depuis un ordinateur (environ 10 minutes).

1. **Crée un compte** sur https://github.com/signup (gratuit).
2. **Crée un dépôt** : bouton **+** en haut à droite → **New repository**.
   - Repository name : `tilawa`
   - Coche **Public** (obligatoire pour GitHub Pages gratuit)
   - Clique **Create repository**.
3. **Envoie les fichiers** : sur la page du dépôt, clique le lien **uploading an existing file**.
   - Dézippe `Tilawa-site.zip`, ouvre le dossier `tilawa`, sélectionne **tout son contenu**
     (`index.html`, `app.js`, les dossiers `data`, `fonts`, `icons`…) et glisse-le dans la page.
   - Attention : glisse le **contenu** du dossier, pas le dossier lui-même.
   - Clique **Commit changes** en bas.
4. **Active le site** : onglet **Settings** → **Pages** (menu de gauche).
   - Source : **Deploy from a branch**
   - Branch : **main** et **/ (root)** → **Save**.
5. Attends 1 à 2 minutes, puis recharge la page : l'adresse de ton site s'affiche en haut,
   du type `https://ton-pseudo.github.io/tilawa/`.

## L'installer sur iPhone

1. Ouvre l'adresse dans **Safari** (pas Chrome).
2. Bouton **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
3. Ouvre toujours Tilāwa **depuis l'icône** : c'est ce qui protège ta progression
   (Safari peut effacer les données des sites simplement visités, pas celles des applis installées).

## Où sont mes données ?

Ta progression, tes marqueurs et tes fichiers audio restent **uniquement sur ton téléphone**.
Rien n'est envoyé sur GitHub : le dépôt public contient seulement le code et le texte du Coran.
Pense à faire un **Exporter** de temps en temps (onglet Progrès) pour garder une copie.

## Mettre à jour l'appli

Envoie les nouveaux fichiers de la même façon (**Add file → Upload files**), ils remplacent les anciens.
Dans `sw.js`, augmente le numéro de `tilawa-v2` (v3, v4…) pour que les téléphones récupèrent la nouvelle version.

## Sources

- Texte coranique (Uthmani), translittération et traduction française de Muhammad Hamidullah :
  paquet `quran-json` (textes issus de quranenc.com et tanzil.net).
- Découpage juz / hizb : paquet `quran-meta` (Hafs).
- Polices : Amiri Quran et Readex Pro (licence SIL OFL).
