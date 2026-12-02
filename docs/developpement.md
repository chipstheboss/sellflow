# Développement local sous Windows PowerShell

## Prérequis

Docker Desktop démarré en mode conteneurs Linux avec WSL 2, Docker Compose, Git et Node.js 22 ou plus récent pour les commandes npm de l’hôte. Les images applicatives utilisent Node.js 22. Avec PowerShell, `npm.cmd` et `npx.cmd` exécutent les commandes sans modifier la politique d’exécution des scripts.

```powershell
node --version
npm.cmd --version
git --version
wsl --status
docker version
docker info --format '{{.OSType}}'
docker compose version
```

## Démarrer et vérifier

Depuis la racine du projet, conserver un fichier `.env` existant ou en créer un à partir du modèle. Les identifiants PostgreSQL du modèle sont destinés au développement local. Pour personnaliser le mot de passe utilisé par l’URL Compose, choisir des caractères non réservés dans une URL. Les variables Google OAuth sont réservées à la phase d’authentification.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose config --quiet
docker compose up --build --wait --wait-timeout 180
docker compose ps
Invoke-RestMethod http://localhost:3000/api/health | ConvertTo-Json
docker compose exec -T worker node --import tsx worker/check.ts
docker compose exec -T redis redis-cli CONFIG GET appendonly maxmemory-policy
(Invoke-WebRequest http://localhost:8025/readyz -UseBasicParsing).StatusCode
```

Ouvrir SellFlow sur http://localhost:3000 et Mailpit sur http://localhost:8025. Le diagnostic du worker soumet une tâche à Redis, attend son exécution Bull et vérifie PostgreSQL et SMTP depuis le worker. Le web vérifie ses propres connexions via la route de santé. PostgreSQL, Redis et SMTP sont accessibles sur le réseau Compose. Seules l’interface web et la boîte Mailpit sont publiées sur la boucle locale.

Si le port 3000 est occupé, définir `WEB_HOST_PORT=3001` et `NEXTAUTH_URL=http://localhost:3001` dans `.env`, puis utiliser ce port pour les vérifications. Pour Mailpit, utiliser `MAILPIT_HOST_PORT`. En cas d’échec, consulter `docker compose logs --tail 100 web worker postgres redis mailpit`.

## Tests

Compose lance un service ponctuel `db` pour appliquer les migrations avant le démarrage du web et du worker. Une sortie réussie de ce conteneur est attendue. Les commandes de seed et de recette PostgreSQL figurent dans le [guide de la base de données](base-de-donnees.md).

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Exécuter Playwright avec la stack Compose démarrée. Si le port web change, définir `$env:PLAYWRIGHT_BASE_URL = 'http://localhost:3001'` dans la session PowerShell. Pour utiliser Chrome ou Edge déjà installé sous Windows, définir `$env:PLAYWRIGHT_BROWSER_CHANNEL = 'chrome'` ou `'msedge'` avant le test. Le téléchargement de Chromium est alors facultatif.

## Arrêter et relancer

```powershell
docker compose down
docker compose up --wait
```

Les volumes nommés conservent la base PostgreSQL, les données Redis et les messages Mailpit après `docker compose down`.
