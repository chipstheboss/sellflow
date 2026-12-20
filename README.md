# SellFlow

SellFlow est une application de gestion des commandes avec paiement à la livraison (COD), réalisée dans le cadre d’un PFA à l’EMSI Casablanca. Le commerçant centralise les commandes, les réponses des clients, les livraisons et les sommes à recevoir du transporteur. Les montants sont exprimés en dirhams marocains (MAD).

## Problème et objectifs

Une commande COD passe par plusieurs personnes. Lorsque la confirmation, le suivi du colis et le reversement sont consignés dans des outils différents, le commerçant a du mal à savoir quoi expédier et quel montant lui reste dû. SellFlow rattache ces informations à une même commande et conserve l’historique des décisions.

| Profil | Fonctions V1 |
| --- | --- |
| Commerçant | Créer un espace, configurer ses boutiques et inviter l’équipe. Saisir ou importer des commandes CSV, les affecter, envoyer une confirmation, suivre les livraisons, rapprocher les versements et consulter les indicateurs. |
| Agent | Consulter ses commandes affectées et enregistrer le résultat d’un appel. |
| Client | Commander avec un compte vérifié et suivre ses commandes. Confirmer ou annuler via un lien temporaire, sans session. |
| Livreur | Mettre à jour ses colis affectés et partager sa position pendant un trajet. |
| Administrateur de plateforme | Consulter les états des espaces, les suspendre et les réactiver. |

Les règles par boutique pilotent les demandes de confirmation, les relances et les affectations. Le journal des messages et les notifications renseignent le commerçant sur leur résultat. Voir [les exigences et critères de recette](REQUIREMENTS.md).

## Architecture et stack

L’interface et les API utilisent **Next.js 16, React 19, TypeScript et Tailwind CSS**. **NextAuth v4** conserve les sessions dans **PostgreSQL 16** via **Prisma 5**. La connexion se fait avec Google ou par mot de passe après vérification de l’adresse e-mail. PostgreSQL porte les commandes, les droits par espace, les écritures COD et les intentions de traitement.

Un worker **Node.js 22** réconcilie les intentions PostgreSQL avec la file **Bull 4 / Redis 7**, puis traite les imports et les messages. **Mailpit** reçoit les e-mails de développement et le worker simule le canal SMS. **Docker Compose** orchestre les services. Voir [l’architecture](ARCHITECTURE.md) et [les diagrammes PlantUML](docs/uml/README.md).

## Installation sous Windows

Utiliser Git, PowerShell 7 et Docker Desktop démarré avec le moteur Linux sur WSL 2. Le navigateur suffit à utiliser l’application. Node.js 22 et npm sont nécessaires pour les tests et le développement sur l’hôte. L’accès Internet sert à récupérer les images et les dépendances et à joindre Google lors de la connexion.

```powershell
git --version
docker info --format '{{.OSType}}'  # Attendu : linux
docker compose version
git clone https://github.com/chipstheboss/sellflow.git
Set-Location sellflow
```

Pour une recette avant fusion de la branche de finalisation, ajouter `--branch finalisation-sellflow` à `git clone`.

Créer `.env` depuis le modèle et générer le secret NextAuth dans ce fichier. La commande conserve tout `.env` déjà présent.

```powershell
if (-not (Test-Path -LiteralPath '.env')) {
    $template = Get-Content -Raw -LiteralPath '.env.example'
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [Convert]::ToBase64String($bytes)
    $envFile = $template -replace '(?m)^NEXTAUTH_SECRET=(?=\r?$)', ('NEXTAUTH_SECRET=' + $secret)
    [IO.File]::WriteAllText((Join-Path (Get-Location).Path '.env'), $envFile)
}
```

| Variables dans `.env` | Usage |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Propriétaire et base PostgreSQL. Les valeurs du modèle servent à la recette locale. |
| `SELLFLOW_APP_PASSWORD`, `SELLFLOW_AUTH_PASSWORD`, `SELLFLOW_DISPATCH_PASSWORD` | Mots de passe des rôles distincts de l’application, de l’authentification et de la distribution des jobs. |
| `NEXTAUTH_URL`, `NEXTAUTH_SECRET` | URL ouverte dans le navigateur et secret aléatoire NextAuth. Si un fichier existant contient un secret vide, renseigner cette valeur avant la connexion. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Client OAuth web créé dans Google Auth Platform. |
| `WEB_HOST_PORT`, `MAILPIT_HOST_PORT` | Ports locaux, par défaut 3000 et 8025. Modifier aussi `NEXTAUTH_URL` et le callback Google en cas de changement du port web. |
| `SMS_SIMULATOR_KEY`, `AUTOMATION_LEASE_SECONDS`, `CONFIRMATION_TRUST_PROXY` | Clé interne du simulateur, durée du bail des jobs et confiance dans les en-têtes du proxy. En local, laisser la confiance au proxy à `false`. |

Le fichier `.env` contient les secrets locaux et Git l’ignore. Pour se connecter sans Google en recette, s’inscrire par e-mail et lire le code dans Mailpit. Pour activer Google, créer un client OAuth Web, inscrire les comptes autorisés si l’audience est en mode test et déclarer exactement `http://localhost:3000/api/auth/callback/google`. Voir [la configuration Google OAuth](docs/authentification.md).

### Démarrer et vérifier les migrations

```powershell
docker compose config --quiet
docker compose up --build --wait --wait-timeout 180
docker compose ps -a
Invoke-RestMethod http://localhost:3000/api/health
```

La page d’accueil est disponible sur [localhost:3000](http://localhost:3000/) et la boîte e-mail sur [localhost:8025](http://localhost:8025/). La route de santé doit répondre avec `healthy: true`. Le service ponctuel `db` applique les migrations Prisma et provisionne les rôles PostgreSQL, puis sort avec le code 0. Le web et le worker démarrent après lui. Les commandes suivantes donnent l’état des migrations et le résultat d’un traitement de contrôle du worker.

```powershell
docker compose run --rm --no-deps -T db npm run db:status
docker compose exec -T worker node --import tsx worker/check.ts
```

### Ajouter les données de démonstration

```powershell
docker compose run --rm --no-deps -T db npm run db:seed
```

Le seed facultatif et idempotent peuple Boutique Nour et Atelier Rif avec des données fictives. Pour une démo depuis votre compte Google, créez votre espace et votre boutique à la première connexion et suivez le [guide de démo](DEMO_GUIDE.md). Les espaces du seed sont rattachés à des utilisateurs fictifs.

### Arrêter et reprendre

```powershell
docker compose down
docker compose up --wait
```

Les volumes nommés conservent les données entre ces deux commandes. Après une modification des sources qui doit entrer dans l’image, relancer `docker compose up --build --wait --wait-timeout 180`. Voir [les diagnostics Docker](docs/developpement.md).

## Sauvegarde et restauration

Le [guide PostgreSQL](docs/sauvegarde-restauration.md) exporte une archive binaire dans un dossier hors du dépôt et la restaure dans une nouvelle base. Il inclut les contrôles de migrations et de données et décrit ce qu’il faut reconfigurer si l’application change d’hôte.

## Tests et recette

Les commandes suivantes utilisent Node.js et les dépendances du verrou npm.

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Pour Playwright, utiliser une stack locale de recette et installer Chromium avec `npx.cmd playwright install chromium`. Le [guide de développement](docs/developpement.md#tests) explique les sessions jetables requises par les parcours authentifiés. Les vérifications [PostgreSQL](docs/base-de-donnees.md#recette-dintégrité-postgresql), de [reprise Redis](docs/automatisations.md#recette-de-récupération) et de [charge HTTP](TEST_REPORT.md) s’exécutent sur des données de recette. Consulter l’[audit V1](FINAL_AUDIT.md) et le [rapport de tests](TEST_REPORT.md) pour les résultats.

## Limites V1 et perspectives

Le commerçant prépare les expéditions et peut les affecter à un livreur interne. Le GPS est facultatif et n’est disponible que pendant le trajet partagé. SellFlow enregistre les encaissements et les reversements : il ne déplace pas l’argent. En développement, les e-mails restent dans Mailpit et les SMS sont simulés. Le COD est en MAD. Les [intégrations V2](docs/integrations.md) ajoutent Shopify, WhatsApp et un adaptateur transporteur, avec un mode de simulation local. Les autres plateformes, les frais et corrections comptables, les abonnements, l’IA et les campagnes marketing restent des perspectives.

Pour la soutenance, privilégier le [parcours local complet](DEMO_GUIDE.md). Les simulations Shopify, WhatsApp et transporteur ne remplacent pas des essais chez les fournisseurs.

## Documentation

- [Démo de 10 minutes](DEMO_GUIDE.md), [questions du jury](PRESENTATION_QA.md) et [diagrammes UML en français](docs/uml/README.md).
- [Architecture](ARCHITECTURE.md), [modèle de données](docs/base-de-donnees.md), [plan de réalisation](IMPLEMENTATION_PLAN.md) et [état du projet](PROJECT_STATUS.md).
- [Authentification](docs/authentification.md), [entreprises, boutiques et équipes](docs/gestion-entreprise.md), [commandes et CSV](docs/commandes-cod.md), [confirmation](docs/confirmation.md) et [automatisations](docs/automatisations.md).
- [Livraisons](docs/livraisons.md), [finances](docs/finances.md), [tableau de bord](docs/tableau-de-bord.md), [notifications et administration](docs/notifications-administration.md), [interface et accessibilité](docs/interface.md).
- [Développement](docs/developpement.md), [sauvegarde et restauration](docs/sauvegarde-restauration.md), [intégrations V2](docs/integrations.md) et [consignes de contribution](AGENTS.md).
