# Spec — Modifier une demande comptable en attente

- **Numéro** : 098
- **Statut** : Implémentée
- **Créée le** : 2026-12-06
- **Branche suggérée** : `feat/modifier-demande-comptable`

> ⚠️ Cette spec décrit **QUOI** et **POURQUOI** — jamais **COMMENT**.
> Aucun nom de table, de librairie, d'endpoint ou de composant ici. Le technique va dans `plan.md`.

## Contexte & problème

Une fois envoyée, une demande comptable (note de frais ou avance ponctuelle) ne peut plus être
corrigée. Une faute de frappe dans le montant, un mauvais département ou une avance déposée par
erreur en note de frais : la seule issue est d'**annuler** la demande puis d'en **soumettre une
nouvelle**. Le demandeur ressaisit alors tout, redépose ses pièces, et la comptabilité reçoit deux
avis, dont une annulation.

Tant que la comptabilité n'a pas pris la demande en charge (état « En attente »), rien ne justifie
de la figer : personne n'a encore travaillé dessus. Les pièces jointes, elles, se gèrent déjà sur
la fiche pendant cette période. Il manque la même souplesse pour le reste de la demande.

## Utilisateurs concernés

- **Demandeur** : la personne qui a soumis la demande, quel que soit son rôle (Admin, Ministre,
  Resp. département, titulaire d'un profil pastoral, ou STAR pour une note issue de la navette).
  C'est la **seule** personne qui peut modifier la demande.
- **Comptable / administration** (traitement des demandes) : ne modifie pas la demande d'autrui.
  Elle voit toujours la version à jour, et sait qu'elle a été modifiée.
- **Ministre, Resp. département** (consultation de leur périmètre) et **lecture pastorale** : voient
  la version à jour, sans pouvoir la modifier.
- Super Admin, Secrétaire, Faiseur de Disciples, Reporter, Référent soins pastoraux : aucun
  changement.

## Comportement attendu

### Scénario principal

1. Pierre, responsable du département Son, soumet une note de frais « Câbles XLR » de 45 € alors
   que le ticket indique 54 €.
2. Il ouvre sa demande, toujours « En attente », et clique sur « Modifier ».
3. Le formulaire s'ouvre, prérempli avec le type, le département, l'intitulé, le montant et la
   description de la demande.
4. Il corrige le montant à 54 € et enregistre.
5. Il revient sur la fiche de sa demande : elle affiche 54 €, reste « En attente », garde son
   numéro, sa date de soumission et ses pièces jointes.
6. La comptabilité est prévenue que la demande a été modifiée. En l'ouvrant, elle voit 54 € et la
   mention qu'elle a été modifiée après sa soumission (date).

### Scénarios alternatifs / cas limites

- **Tout est modifiable** : le type (note de frais ↔ avance ponctuelle), l'intitulé, la
  description, le montant et le département, y compris passer en « Personnel (sans département) »
  et inversement.
- **Pièces jointes** : elles restent gérées sur la fiche, comme aujourd'hui. Le formulaire de
  modification ne les touche pas et le signale.
- **Prise en charge entre-temps** : si la comptabilité prend en charge (ou rejette) la demande
  pendant que le demandeur la modifie, l'enregistrement est refusé avec un message clair et rien
  n'est changé.
- **Demande qui n'est plus en attente** (en traitement, validée, rejetée, annulée) : le bouton
  « Modifier » n'apparaît pas, et une tentative est refusée. Une demande rejetée se corrige
  toujours par « Corriger la demande ».
- **Complément d'un dépassement** (spec 078) : reste une note de frais. Le montant peut changer,
  sans dépasser le dépassement restant à demander, le montant actuel de cette demande compris.
- **Occurrence d'une demande récurrente** : garde un département (« Personnel » refusé). La
  modification ne porte que sur cette occurrence, jamais sur la série ni sur les occurrences
  suivantes.
- **Note de frais issue de la navette** (remboursement d'une avance personnelle ou dépense reprise
  par la comptabilité) : seuls l'intitulé et la description se modifient. Montant, type et
  département restent verrouillés, alignés sur la ligne de navette ; le formulaire l'indique.
- **Un autre que le demandeur** (même Admin ou Comptable) : pas de bouton « Modifier », et une
  tentative est refusée.
- **Lecture pastorale** : aucune action, comme aujourd'hui.
- **Département d'une autre église** ou inconnu : refusé.

## Critères d'acceptation

- [x] Le demandeur voit « Modifier » sur sa demande « En attente », et nulle part ailleurs.
- [x] Le formulaire est prérempli avec les valeurs actuelles de la demande.
- [x] Type, intitulé, description, montant et département s'enregistrent tous.
- [x] Après modification, la demande reste « En attente », avec la même date de soumission et les
      mêmes pièces jointes.
- [x] Une demande prise en charge ou rejetée pendant la modification n'est pas modifiée, et le
      demandeur en est averti.
- [x] Ni la comptabilité, ni un responsable, ni la lecture pastorale ne peuvent modifier la
      demande d'autrui.
- [x] Un complément de dépassement ne peut ni devenir une avance ni dépasser le dépassement
      restant.
- [x] Une occurrence de demande récurrente ne peut pas perdre son département.
- [x] La comptabilité voit qu'une demande a été modifiée après sa soumission, et quand.
- [x] La modification est conservée dans l'historique des actions de l'église (valeurs avant et
      après).
- [x] La comptabilité est prévenue de chaque modification, sans que l'avis contienne autre chose
      que ce que montre déjà la fiche.
- [x] Sur une note de frais issue de la navette, seuls l'intitulé et la description changent ;
      montant, type et département sont refusés.

## Hors périmètre

- Modifier une demande déjà prise en charge, validée, rejetée ou annulée.
- Modifier une demande d'autrui (comptabilité comprise).
- Modifier une **série** récurrente (périodicité, date, montant des occurrences à venir).
- Changer la gestion des pièces jointes.
- Transformer une demande ponctuelle en demande récurrente, ou l'inverse.

## Questions ouvertes

Tranchées le 2026-12-06 :

- La comptabilité est prévenue **à chaque modification**, quelle qu'elle soit.
- Note de frais issue de la navette : **intitulé et description** seulement.
