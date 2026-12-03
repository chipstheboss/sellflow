# Architecture cible

## Références et arbitrages

| Source | Usage |
| --- | --- |
| SellFlow_Functional_Specification.pdf, §§ 1–8 | Référence V1 pour F1–F10, R01–R12, rôles, états, périmètre et recette. Les deux copies locales du PDF ont la même empreinte SHA-256. |
| Rapport_PFA_SellFlow.pdf, chapitre 2, pp. 9–27 | Couches Next.js, modèle par espace, persistance des tâches, déploiement, états indépendants, transactions et séquences. |
| STRUCTURE.md et code dans `C:/Saas-gestion-automatisation-master` | Inventaire d’une base existante à rapprocher du projet. Ses documents décrivent l’organisation du code et ses intégrations. |

Le rapport (§§ 1.3.5 et 2.7) prend Shopify, WhatsApp et le transporteur intégré comme scénario de démonstration. Le cahier des charges (§§ 1.3 et 8) fixe la saisie et le CSV, le lien SMS/e-mail et le transport manuel pour la V1. Le plan reprend ce périmètre. Les mécanismes d’intégration externe décrits dans le rapport sont conservés comme conception V2. Les référentiels RM et R ont des numéros différents pour l’expédition et les réponses incertaines. R07 gouverne le lien public, R08 l’expédition manuelle et les réponses incertaines des fournisseurs sont traitées dans les contrats d’adaptateurs.

## Processus et responsabilités

```mermaid
flowchart LR
    UI["Navigateur commerçant / agent / admin"] --> WEB["Next.js 16 · React 19 · Tailwind CSS 3"]
    CLIENT["Client sans compte"] --> WEB
    WEB --> AUTH["NextAuth v4 · Google OAuth"]
    WEB --> APP["Route Handlers Node.js · services TypeScript"]
    APP --> PG["Prisma ORM 5 · PostgreSQL"]
    WORKER["Worker Node.js indépendant"] --> PG
    WORKER <--> REDIS["Bull 4 · Redis"]
    WORKER --> MSG["Adaptateurs SMS et e-mail"]
```

- **Web**. App Router pour les écrans. Les routes privées chargent le contexte serveur. Les Route Handlers sous `app/api` valident les entrées et appellent les services métier sous `lib`. Les mutations web et les traitements différés partagent les mêmes services et règles.
- **Accès**. NextAuth établit la session Google et rattache son identifiant stable au compte local. Résoudre à chaque action l’appartenance active, le rôle et l’état de l’espace à partir de la base. Vérifier l’affectation pour l’agent et appliquer les permissions spécifiques de l’administration. Un lien client autorise uniquement l’accès minimal à sa demande.
- **Déploiement**. Docker Compose provisionne web, worker, PostgreSQL et Redis, avec volumes de données, contrôles de disponibilité et migrations exécutées avant usage. Boîte e-mail locale facultative. Documenter URL publique, callback Google, secrets d’exécution et sauvegarde/restauration PostgreSQL. Le SMS simulé et l’e-mail local servent à la démonstration. Un véritable destinataire externe doit pouvoir ouvrir l’URL configurée.

## Modèle logique et invariants

| Groupe | Modèles cibles et contraintes |
| --- | --- |
| Identité | Utilisateur, espace, appartenance, invitation. Appartenance unique par utilisateur et espace. Indicateur d’administration sur l’utilisateur. |
| Boutique | Boutique rattachée à l’espace, paramètres transporteur, modèles de message et règles d’automatisation. |
| Commande | Client, commande, lignes et historique. Références internes stables. Unicité de la référence externe par boutique si renseignée. Lot CSV et résultat de ligne uniques par lot et ligne. |
| Confirmation | Demande et empreinte unique du jeton, expiration et consommation. Message, notification, exécution de règle et tâche persistante. Clés d’idempotence distinctes pour exécution et livraison par canal. |
| Livraison et COD | Au plus une expédition par commande. Collecte saisie après livraison et reversements multiples par commande. Référence de reversement unique par espace. Montants Prisma Decimal et PostgreSQL numeric, en MAD. |
| Audit | Statut précédent et nouveau, date, origine et acteur si applicable. Événement écrit dans la transaction métier. |

Utiliser des clés étrangères tenant compte de l’espace pour les relations sensibles. Indexer les parcours par espace, boutique, période, références, affectation et états. Appliquer les transitions par mise à jour conditionnelle ou verrou transactionnel. Pour un reversement, verrouiller le dossier ou utiliser une transaction sérialisable avec reprises bornées, recalculer le solde dans la transaction et conserver la contrainte d’unicité. Une correction de livraison auditée doit préserver la cohérence avec les écritures COD existantes.

## Traitements différés

1. Écrire la mutation et l’intention durable dans une transaction PostgreSQL. Enregistrer le type, la charge utile minimale, l’échéance, l’état, les tentatives et la clé stable.
2. Le worker publie dans Bull avec un identifiant déterministe. Réconcilier périodiquement les tâches PostgreSQL échues ou bloquées pour couvrir une interruption entre écriture, publication et consommation.
3. Au traitement, recharger les droits métier, l’état de l’espace, l’état de la commande et la clé d’effet. Différer si l’espace est suspendu. Neutraliser les relances devenues obsolètes. Garantir une seule intention métier malgré les rejeux.
4. Avant un appel externe, réserver l’envoi dans le journal. Relancer de façon bornée un échec certain. Pour un résultat ambigu, utiliser une clé fournisseur ou une interrogation de statut si le canal le permet. Sinon signaler l’incertitude et attendre une décision explicite du commerçant. Un crash après acceptation externe et avant écriture locale suit le même traitement.
5. Configurer Redis avec persistance et sans éviction des clés de file. Mesurer les tâches anciennes, les reprises et les échecs. Un redémarrage avec Redis vide doit rester récupérable depuis PostgreSQL.

## Confirmation publique et décisions à préciser

- Le lien contient au moins 32 octets aléatoires et le jeton est vérifié par son empreinte. Le GET est sans effet. Le premier POST présente un écran de vérification lié à la demande et au choix. Le second consomme le jeton et applique la transition dans la même transaction. Limiter le débit, éviter les caches et empêcher la fuite du lien via journaux ou référents.
- Le PDF demande à la fois un lien consultable en simulation et le stockage du jeton sous forme d’empreinte. Proposition pour la simulation locale à valider en phase F4. Présenter le message dans une boîte de réception de démonstration dédiée à accès restreint, avec rétention courte. Le journal d’audit conserve ses métadonnées masquées. Un lien consommé peut afficher un accusé générique sans résumé de commande. Vérifier le comportement en recette.
- Fixer avant implémentation du CSV la reprise d’une ligne corrigée sans référence externe, en conservant son identité dans le lot. Définir avant F5 la stratégie si aucun agent n’est disponible. Définir avant F8 le fuseau des bornes de cohorte et des séries quotidiennes, ainsi que le dénominateur des parts d’échecs et de retours.
- En V2, reprendre les séquences du rapport pour la réception d’événements authentifiés, la déduplication avant accusé, la conservation des références de demande et le rapprochement des expéditions incertaines.

## Intégrations V2

Les webhooks Shopify, WhatsApp et transporteur vérifient la signature avant de persister les identifiants et champs utiles dans `BackgroundJob`. Le worker Bull réutilise les intentions durables et le contexte transactionnel d’entreprise. Les références externes Shopify, les identifiants fournisseur des messages et la référence de création du colis permettent de relier les mises à jour à la boutique concernée. La création API et la saisie manuelle du colis partagent le verrou de la commande.

La [configuration V2](docs/integrations.md) détaille les modes désactivé, simulé et connecté. Le mode connecté associe les fournisseurs configurés à une boutique de l’instance.

## Réutilisation de l’existant

La base externe contient des routes NextAuth, Shopify, analytics et Stripe, un schéma Prisma et des consommateurs Bull. Le modèle Prisma visible est orienté utilisateur et intégrations, sans modèles d’appartenance, boutique, expédition ou reversement. Vérifier l’écart entre migrations et schéma avant évolution. Préserver les fonctionnalités existantes lors de la reprise. Isoler le parcours COD et auditer le cloisonnement avant toute réutilisation directe d’une route ou d’un agrégat existant.
