# Instance de démonstration

Une instance de Koinonia **à part**, remplie de personnes fictives, pour montrer l'application
(et, plus tard, la nouvelle interface 2.0) sans exposer aucune donnée réelle. On y entre par
l'écran **« Entrer en tant que… »**, sans compte Google, en choisissant un profil.

## Sommaire

- [Principe](#principe)
- [Ce que contient le jeu de données](#ce-que-contient-le-jeu-de-données)
- [Mise en place sur la VM de recette](#mise-en-place-sur-la-vm-de-recette)
- [Déployer](#déployer)
- [Remettre les données à neuf](#remettre-les-données-à-neuf)
- [Garde-fous](#garde-fous)

## Principe

- **Même VM que la recette, instance distincte** : dossier `/opt/koinonia-demo`, service
  `koinonia-demo`, son propre port, son propre `shared/.env`, son propre routeur Traefik.
- **Même serveur MariaDB, base distincte** `koinonia_demo` avec son utilisateur. Jamais la base
  de la recette : le seed vide **toute** la base avant de la régénérer, les migrations des deux
  instances peuvent diverger, et comptes, Super Admins et réglages d'instance (assistant, MCP,
  sites) sont communs à une base.
- **Aucune tâche planifiée** (ni cron, ni sauvegarde, ni worker audio) et **aucun SMTP** : la
  démo n'envoie rien.
- Déployée par le workflow **Deploy Staging**, cible `demo`. Le bandeau affiche « Démo — données
  fictives ».

## Ce que contient le jeu de données

Source : `prisma/fixtures/demo.ts`, joué par `prisma/seed-dev.ts` avec `SEED_FIXTURE=demo`.

- Structure calquée sur la production (ministères, départements, fonctions système) — des
  libellés d'organisation, aucune personne — plus une petite église secondaire.
- Environ 125 personnes fictives, **un prénom unique** chacune, **5 à 10 par équipe** (comptes
  liés compris), quelques-unes dans deux départements. Règles vérifiées par
  `prisma/fixtures/__tests__/demo.test.ts`.
- Un compte par profil, au domaine réservé `demo.invalid` : Sarah (STAR), Lydie (équipe
  Librairie), Daniel (responsable Régie technique), Josué (plusieurs responsabilités : deux
  départements, disciples, berger d'une famille), Esther (ministre de l'Ordre), Ruth (soins
  pastoraux), Priscille (secrétaire), Matthieu (comptable), Paul (Admin de l'église), Pasteur Élie.
- **Dates relatives au jour du seed** : six cultes passés avec comptes rendus, sept à venir
  (dimanche 10 h 30, date limite la veille à midi). Au prochain culte, l'Entretien, la Navette et
  la Régie technique n'ont personne de planifié : c'est l'alerte « planning pas encore fait ».
- Le reste du contenu métier du seed de développement (absences, demandes, discipolat, tâches,
  salle, rendez-vous pastoraux, demandes comptables, intégration, candidature, audio) en petite
  quantité.

## Mise en place sur la VM de recette

À faire une fois, en `sudo`, sur la VM de recette. Les chemins et commandes de base sont ceux de
[serveur.md](deploiement/serveur.md) ; seules les différences sont données ici.

### 1. Vérifier la mémoire disponible

```bash
free -h
```

Une instance de plus demande environ 0,5 à 1 Go (modèle de l'assistant compris).

### 2. Base de données

```sql
CREATE DATABASE koinonia_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'koinonia_demo'@'localhost' IDENTIFIED BY 'MOT_DE_PASSE_DISTINCT';
GRANT ALL PRIVILEGES ON koinonia_demo.* TO 'koinonia_demo'@'localhost';
FLUSH PRIVILEGES;
```

### 3. Dossiers et `shared/.env`

```bash
sudo mkdir -p /opt/koinonia-demo/{releases,shared/uploads,logs}
sudo chown -R koinonia:koinonia /opt/koinonia-demo
sudo -u koinonia editor /opt/koinonia-demo/shared/.env
```

```bash
DATABASE_URL=mysql://koinonia_demo:MOT_DE_PASSE_DISTINCT@localhost:3306/koinonia_demo
AUTH_SECRET=GENERER_AVEC_openssl_rand_-base64_32
AUTH_URL=https://demo.votre-domaine.com
AUTH_TRUST_HOST=true
PORT=3002
FILE_STORAGE_DIR=/opt/koinonia-demo/shared/uploads
# Écran « Entrer en tant que… » (src/lib/demo-mode.ts). JAMAIS ailleurs que sur la démo.
KOINONIA_DEMO=true
# Facultatif : votre compte Google pour administrer la plateforme de démo.
SUPER_ADMIN_EMAILS=
GOOGLE_CLIENT_ID=votre-google-client-id
GOOGLE_CLIENT_SECRET=votre-google-client-secret
```

Ne rien mettre d'autre : ni `SMTP_*`, ni `CRON_SECRET`, ni `VAPID_*`, ni bucket S3. Sans SMTP,
les emails sont simplement journalisés. Si un compte Google doit s'y connecter, ajouter
`https://demo.votre-domaine.com/api/auth/callback/google` aux URI de redirection OAuth.

### 4. Service systemd

Copier l'unité de la recette en changeant le chemin et le nom :

```bash
sed 's#/opt/koinonia/#/opt/koinonia-demo/#g; s#^Description=Koinonia$#Description=Koinonia (démo)#' \
  /etc/systemd/system/koinonia.service | sudo tee /etc/systemd/system/koinonia-demo.service
sudo systemctl daemon-reload
sudo systemctl enable koinonia-demo
```

Vérifier dans l'unité obtenue : `WorkingDirectory`, `EnvironmentFile` et `ExecStart` pointent sur
`/opt/koinonia-demo`, `HOSTNAME=127.0.0.1`. Puis autoriser l'utilisateur de déploiement à
redémarrer ce service, à côté des règles existantes
([ci-cd.md](deploiement/ci-cd.md#accès-de-déploiement--serveur-et-secrets-github)) :

```bash
sudo visudo -f /etc/sudoers.d/koinonia
# ajouter : koinonia ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart koinonia-demo
```

### 5. DNS et Traefik

- Entrée DNS `demo.votre-domaine.com` vers l'IP de la VM de recette.
- Fichier `/etc/traefik/dynamic/koinonia-demo.yml`, calqué sur celui de la recette :

```yaml
http:
  routers:
    koinonia-demo:
      rule: "Host(`demo.votre-domaine.com`)"
      entryPoints:
        - websecure
      service: koinonia-demo
      tls:
        certResolver: letsencrypt
      # reprendre les middlewares d'en-têtes de sécurité du routeur de recette
  services:
    koinonia-demo:
      loadBalancer:
        servers:
          - url: "http://127.0.0.1:3002"
```

### 6. Environnement GitHub `demo`

Settings → Environments → **New environment** `demo`, avec les mêmes secrets que `staging`
(même VM) sauf :

| Secret | Valeur |
|---|---|
| `DEPLOY_PATH` | `/opt/koinonia-demo` |

## Déployer

Actions → **Deploy Staging** → Run workflow → branche voulue, **target = `demo`**. Le build pose
le bandeau « Démo », embarque `dist/seed-dev.mjs`, applique les migrations sur `koinonia_demo` et
redémarre `koinonia-demo` (jamais le service ni le worker de la recette).

## Remettre les données à neuf

Sur la VM, après un déploiement `demo` (le seed embarqué correspond alors au schéma déployé) :

```bash
cd /opt/koinonia-demo/current
sudo -u koinonia sh -c 'set -a; . /opt/koinonia-demo/shared/.env; set +a; SEED_FIXTURE=demo node dist/seed-dev.mjs'
```

Le script affiche la base visée (`… /koinonia_demo`) avant de la **vider** : vérifier cette ligne.
Toutes les sessions sont fermées. Depuis un poste de développement, `npm run db:seed:demo` fait la
même chose (via un tunnel SSH, comme pour la [formation](staging.md#jeu-de-données-de-formation)).

Pour une remise à neuf chaque nuit, une unité `koinonia-demo-seed.timer` peut lancer la même
commande ; non installée par défaut.

## Garde-fous

- `KOINONIA_DEMO=true` n'apparaît **que** dans `/opt/koinonia-demo/shared/.env`. Même s'il
  fuitait ailleurs, l'écran n'ouvrirait que des comptes au domaine `demo.invalid`, jamais un Super
  Admin ; ces comptes n'existent que dans la base de démo.
- Aucune donnée de production n'entre dans la démo : le seed n'en lit aucune.
- La démo ne partage ni base, ni `.env`, ni `AUTH_SECRET`, ni dossier de fichiers avec la
  recette ; la production reste sur sa propre VM.
