# SellFlow

SellFlow est un SaaS de gestion des commandes avec paiement à la livraison (COD), réalisé dans le cadre d’un PFA à l’EMSI Casablanca. Il couvre la saisie des commandes, la confirmation des clients, le suivi de livraison et le rapprochement des encaissements et reversements en MAD.

## Périmètre

- **V1** — Google OAuth, espaces, boutiques et équipe, saisie et import CSV, confirmation SMS ou e-mail en deux étapes, relance et reprise par un agent, expédition manuelle, collecte et reversements partiels, tableau de bord, journal de messages et administration.
- **V2** — import Shopify et autres plateformes, confirmation WhatsApp, API et webhooks transporteurs, frais et corrections comptables, facturation des abonnements, IA et campagnes marketing.

## Documentation

- [Exigences et recette](REQUIREMENTS.md)
- [Architecture cible](ARCHITECTURE.md)
- [Base de données et diagramme ERD](docs/base-de-donnees.md)
- [Authentification et configuration Google OAuth](docs/authentification.md)
- [Gestion des entreprises, boutiques et équipes](docs/gestion-entreprise.md)
- [Commandes COD et imports CSV](docs/commandes-cod.md)
- [Confirmation des commandes par e-mail et SMS](docs/confirmation.md)
- [Automatisations et recette de récupération](docs/automatisations.md)
- [Préparation et suivi des livraisons](docs/livraisons.md)
- [Encaissements et reversements COD](docs/finances.md)
- [Tableau de bord et définitions des indicateurs](docs/tableau-de-bord.md)
- [Notifications, journal et administration](docs/notifications-administration.md)
- [Interface et recette d’accessibilité](docs/interface.md)
- [Plan de réalisation](IMPLEMENTATION_PLAN.md)
- [État du projet](PROJECT_STATUS.md)
- [Consignes de contribution](AGENTS.md)

## Exécution locale

Ouvrir PowerShell dans le dossier du projet avec Docker Desktop démarré en mode Linux.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build --wait --wait-timeout 180
docker compose ps
Invoke-RestMethod http://localhost:3000/api/health
```

SellFlow est disponible sur http://localhost:3000 et Mailpit sur http://localhost:8025. Pour arrêter les services en conservant les volumes, exécuter `docker compose down`.

Le [guide PowerShell](docs/developpement.md) détaille les prérequis, les diagnostics du worker, les tests et les commandes de relance.
