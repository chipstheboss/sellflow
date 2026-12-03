# Consignes de travail SellFlow

- Travaille directement dans le projet. Lis [REQUIREMENTS.md](REQUIREMENTS.md), [ARCHITECTURE.md](ARCHITECTURE.md) et [PROJECT_STATUS.md](PROJECT_STATUS.md) avant d’intervenir.
- Respecte la stack du projet. Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 3, Node.js et Route Handlers, NextAuth v4 et Google OAuth, PostgreSQL et Prisma ORM 5, Bull 4 et Redis, worker Node.js, Docker Compose, Vitest et Playwright.
- Implémente les fonctionnalités dans leurs points d’entrée réels, avec données persistantes et autorisations côté serveur. Préserve les fonctionnalités existantes. Justifie et documente toute suppression nécessaire.
- Applique F1–F10 et R01–R12 à la V1. Suis le périmètre V2 décrit dans le référentiel.
- Lance les tests après chaque modification, corrige les erreurs avant de terminer et vérifie les parcours concernés. Pour une phase documentaire dépourvue de code local, contrôle la cohérence des fichiers et indique les limites de toute vérification effectuée sur une base externe.
- Mets à jour [PROJECT_STATUS.md](PROJECT_STATUS.md) à chaque fin de phase avec les résultats obtenus, les anomalies, les commandes exécutées et les vérifications restantes. Réserve la mention « vérifié » aux comportements effectivement testés.
