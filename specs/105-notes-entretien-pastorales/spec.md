# Spec 105 — Notes d'entretien pastorales confidentielles

- **Numéro** : 105
- **Statut** : Validée (accord d'Ismaël du 2026-12-22, chiffrement côté serveur retenu)
- **Créée le** : 2026-12-22
- **Branche suggérée** : `feat/notes-entretien-pastorales`

## Contexte & problème

Le berger ou le pasteur qui accompagne une personne (rendez-vous pastoral, suivi d'un nouveau
converti) n'a aujourd'hui aucun endroit dans Koinonia pour consigner ce qui s'est dit en
entretien. Les notes vivent sur papier, dans un téléphone ou dans un document partagé, sans
garantie de confidentialité. Le contenu d'un entretien pastoral relève du secret pastoral :
personne d'autre que celui qui l'a mené ne doit le lire, **pas même l'administration de l'église
ni celle de la plateforme**.

## Utilisateurs concernés

- **Berger, pasteur, assistant pasteur** (profil pastoral rattaché à son compte dans l'église) :
  tient son carnet d'entretiens.
- **Accompagnant MSDP** (accompagnant possible du suivi pastoral) : idem.
- **Admin, Super Admin, Secrétaire, Référent soins pastoraux** et tout autre rôle : **aucun accès**
  au contenu ni à la liste des personnes du carnet d'un autre, quelle que soit sa permission.

## Comportement attendu

### Scénario principal

1. Le berger ouvre « Mes entretiens » dans l'espace Pastoral.
2. Il ajoute une personne à son carnet : par son nom, ou en la choisissant parmi les rendez-vous
   et suivis qui lui sont confiés.
3. Sur la fiche de la personne, il saisit une note : date de l'entretien, type (rendez-vous,
   appel, visite, autre), compte rendu, sujets de prière.
4. Il relit, corrige ou supprime ses notes à tout moment.
5. Il exporte en PDF l'historique d'une personne, ou celui de plusieurs personnes à la fois
   (un seul PDF, ou un fichier par personne dans une archive), éventuellement limité à une période.

### Scénarios alternatifs / cas limites

- **Changement d'accompagnant** : les notes restent à leur auteur ; le nouvel accompagnant ne les
  voit pas. L'auteur peut **transmettre** une ou plusieurs notes à un autre accompagnant de
  l'église : celui-ci en reçoit une **copie** dans son propre carnet, marquée « Transmise par … le
  … », et est prévenu sans que le contenu figure dans la notification.
- **Fin de fonction** : un auteur qui n'est plus berger ni accompagnant garde l'accès en lecture,
  correction, export et suppression à ses notes existantes, mais ne peut plus ajouter de personne.
- **Toute autre personne** qui tente d'ouvrir une fiche ou une note qui n'est pas la sienne
  reçoit la même réponse que si elle n'existait pas.
- **Personne supprimée du carnet** : ses notes sont supprimées avec elle, après confirmation.
- **Compte supprimé** : son carnet est supprimé avec lui.
- **Chiffrement indisponible** (clé non configurée sur l'instance) : le carnet affiche qu'il est
  indisponible ; aucune note n'est jamais enregistrée en clair.

## Critères d'acceptation

- [ ] Un berger, un pasteur ou un accompagnant MSDP crée une personne, des notes, les modifie et
      les supprime.
- [ ] Un Admin et un Super Admin ne voient ni l'entrée « Mes entretiens » d'un autre, ni ses
      personnes, ni ses notes, ni ses exports : 404 sur toute adresse d'un objet d'autrui.
- [ ] Le nom de la personne, le compte rendu et les sujets de prière sont illisibles dans la base
      et dans les sauvegardes sans la clé de l'instance.
- [ ] Une note copiée en base sous un autre auteur ou une autre personne n'est pas déchiffrable.
- [ ] L'export d'une personne produit un PDF ; l'export groupé produit un PDF unique ou une archive
      d'un PDF par personne, filtrables par période.
- [ ] La transmission crée une copie chez le destinataire, prévenu sans contenu.
- [ ] Ni le journal d'audit, ni les notifications, ni l'assistant IA, ni le serveur MCP ne
      contiennent ou n'exposent le contenu d'une note.

## Hors périmètre

- Chiffrement de bout en bout par phrase secrète (écarté au profit du chiffrement côté serveur,
  voir ADR-0039).
- Notes partagées entre plusieurs accompagnants (une note a un seul lecteur : son auteur).
- Recherche plein texte dans les notes.
- Outil de rotation de la clé (le format la prévoit, l'outil viendra si nécessaire).
- Accès par l'assistant IA ou le serveur MCP.

## Questions ouvertes

- Aucune bloquante. Durée de conservation : à fixer plus tard si l'église le souhaite.
