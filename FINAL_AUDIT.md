# Audit V1 SellFlow

**État au 3 décembre 2026** · Prompts 14 et 15 validés dans l’environnement local. Les vérifications de l’hébergement restent à réaliser lors du déploiement.

La recette porte sur la branche `finalisation-sellflow`, à partir du commit `a85fcf3`. L’application, le worker, PostgreSQL 16, Redis 7 et Mailpit ont démarré sous Docker Desktop sur Windows. Les résultats et les limites des mesures sont détaillés dans [TEST_REPORT.md](TEST_REPORT.md).

## Modules et règles

| Module | Ce qui a été vérifié |
| --- | --- |
| F1 Comptes | Connexion réelle avec Google et accès à l’espace local. Les tests automatisés couvrent aussi les rôles, les sessions, les invitations et l’isolation. |
| F2 Boutiques et équipe | Création de la boutique et du transporteur de démonstration. Les parcours automatisés couvrent invitations, rôles et boutique désactivée. |
| F3 Commandes | Deux saisies via l’interface, dont deux articles à 124,50 MAD. Les tests d’import couvrent la validation, la déduplication et le rejeu du CSV. |
| F4 Confirmation | E-mail dans Mailpit et décision client en deux étapes. Le journal local indique les deux canaux envoyés. Les tests automatisés couvrent aussi le SMS simulé et les liens déjà utilisés ou expirés. |
| F5 Automatisations | Demandes envoyées par le worker. Les tests automatisés couvrent relance, affectation, clôture et reprise après redémarrage de Redis. |
| F6 Livraison | Expédition manuelle, suivi, passage en transit puis livraison. La liste des expéditions a passé le test de charge après correction. |
| F7 COD | Collecte de 249 MAD, refus à 250 MAD, reversements de 100 et 149 MAD et solde de 0 MAD. Les contrôles PostgreSQL couvrent les écritures concurrentes. |
| F8 Tableau de bord | Deux commandes, une confirmée, une annulée, une livrée, 249 MAD encaissés et reversés. Les parcours automatisés couvrent les filtres et la cohérence avec les listes. |
| F9 Notifications | Journal avec destinataires masqués. Le parcours automatisé couvre les états, les notifications et les renvois. |
| F10 Administration | Le parcours Playwright couvre la séparation des rôles et la suspension des entreprises. |

Les scénarios d’intégrité et d’accès couvrent R01–R03, R06 et R08. Les scénarios de confirmation et de reprise couvrent R04, R05, R07, R09 et R12. La finance et le tableau de bord vérifient R10 et R11. La couverture décrit les scénarios exécutés et les règles qu’ils exercent.

## Corrections validées

- Livraisons utilise une vue PostgreSQL qui vérifie les coordonnées et la présence d’articles en une requête. La vue respecte les permissions et les politiques d’isolation des tables sources. Le contrôle métier de l’expédition partage la règle avec la liste et l’export CSV.
- Next.js a été mis à niveau vers 16.5.0 et React vers 19.3.1. Les pages et les routes traitent les paramètres asynchrones et NextAuth v4 reste en place. Nodemailer, Vitest et leurs dépendances ont également été mis à jour. Les audits npm complet et de production donnent zéro alerte.
- Le scénario de charge est reproductible avec [tests/performance.ps1](tests/performance.ps1). Le résultat final est de 400 requêtes réussies sur 400 sous 2 s. Livraisons passe d’un p95 de 5,109 s à 0,318 s.

## Vérifications après la recette locale

La version Next.js 16 fonctionne dans l’instance locale Batistar. La demande de connexion renvoie vers Google et le tableau de bord s’ouvre toujours avec la session existante. Les deux commandes fictives et les montants du scénario de démo sont conservés.

## Documentation et recette de soutenance

- Le [README](README.md) a servi à recréer une stack à partir d’un clone local propre sous Windows sur deux ports distincts. Les 11 migrations se sont appliquées, le service `db` est sorti avec le code 0 et le web, Mailpit et le diagnostic du worker ont répondu.
- Deux exécutions du seed ont laissé six commandes et deux entreprises fictives. L’archive PostgreSQL restaurée dans une base distincte contenait les mêmes migrations, commandes, montants, reversements, événements d’historique et politiques d’isolation. La reprise après `docker compose down` a conservé les données. Voir le [guide de sauvegarde et de restauration](docs/sauvegarde-restauration.md).
- Six tests Playwright ciblés ont repassé sur la stack de recette avec Edge et des sessions jetables. Ils couvrent l’accueil, l’accès par rôle, la confirmation via Mailpit ou SMS simulé et le scénario COD à 249 MAD. Le véritable échange Google reste celui de la recette Batistar.
- Les onze [diagrammes PlantUML](docs/uml/README.md) ont été rendus en SVG. Le [guide de démo](DEMO_GUIDE.md) déroule le cas COD en dix minutes. Les [questions de soutenance](PRESENTATION_QA.md) couvrent le produit, l’architecture et les résultats.

Avant de publier, vérifier sur l’environnement déployé le callback Google HTTPS, les secrets d’exécution et la procédure de sauvegarde et de restauration. La [recette V2](PROJECT_STATUS.md) et son [guide d’intégration](docs/integrations.md) sont documentés séparément.
