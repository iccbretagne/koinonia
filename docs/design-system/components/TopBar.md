# TopBar

Barre supérieure de 56px, sur mobile et desktop. Remplace l'en-tête peint à la couleur de l'église.

- Fond `surface`, filet `line`, et filet de 3px à la couleur de l'église (`Church.primaryColor`) en bas : l'église reste identifiable sans imposer sa couleur au contraste.
- Page d'espace (mobile) : pastille de couleur + nom de l'église (ouvre le sélecteur d'église), puis Rechercher, Notifications, avatar.
- Page de détail (mobile) : chevron retour, titre tronqué, au plus deux actions puis « ⋯ ».
- Desktop : fil d'Ariane à gauche, champ de recherche « Rechercher… ⌘K » au centre, notifications et avatar à droite.
- `theme-color` du navigateur suit `surface` (clair et sombre).
- Vue pastorale (#882) : pastille `info` « Vue pastorale » juste avant les notifications, à partir de 768px ; sur téléphone, bandeau `info-soft` sous la barre (`PastoralViewStrip` : « Vue pastorale · En savoir plus », bouton « Vue classique », explication en feuille du bas). Absents en vue classique. Un appui ouvre une explication : écrans de gestion masqués, droits inchangés et, pour un compte qui a aussi un rôle classique, « Passer en vue classique » (`PastoralViewBadge`).
