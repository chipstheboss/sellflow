# Base de données SellFlow

PostgreSQL 16 et Prisma ORM 5. Les montants sont en MAD et utilisent `Decimal(14, 2)`. Les dates sont stockées en `timestamptz`. Le modèle couvre F1 à F10.

```mermaid
erDiagram
    User ||--o{ Account : "identités OAuth"
    User ||--o{ Session : sessions
    User ||--o{ Membership : appartient
    Company ||--o{ Membership : équipe
    Company ||--o{ Invitation : invite
    Membership ||--o{ Invitation : émet
    Company ||--o{ Store : possède
    Company ||--o{ Customer : connaît
    Store ||--o{ Order : reçoit
    Customer ||--o{ Order : passe
    Membership o|--o{ Order : traite
    Order ||--o{ OrderItem : contient
    Order ||--o{ OrderHistory : trace
    Membership o|--o{ OrderHistory : agit
    Order ||--o{ ConfirmationToken : confirme
    Store ||--o{ MessageTemplate : configure
    Order ||--o{ MessageLog : messages
    MessageTemplate o|--o{ MessageLog : modèle
    Store ||--o{ AutomationRule : automatise
    AutomationRule ||--o{ AutomationExecution : déclenche
    Order ||--o{ AutomationExecution : exécute
    Store ||--o{ Carrier : paramètre
    Order ||--o| Shipment : expédie
    Carrier ||--o{ Shipment : transporte
    Order ||--o{ Payout : reverse
    Membership ||--o{ Payout : enregistre
    Store ||--o{ ImportBatch : importe
    Membership ||--o{ ImportBatch : soumet
    ImportBatch ||--o{ ImportRow : détaille
    Order o|--o{ ImportRow : produit
    Order ||--o{ Notification : notifie
    Membership ||--o{ Notification : reçoit
    Store ||--o{ BackgroundJob : planifie
    Order o|--o{ BackgroundJob : traite
    ImportBatch o|--o{ BackgroundJob : importe
```

## Contraintes et responsabilités

| Modules | Modèles et invariants |
| --- | --- |
| F1, F2, F10 | Identités globales et sessions compatibles NextAuth, rôle d’espace dans Membership, administrateur sur User, invitations à empreinte, boutiques MAD et paramètres de confirmation. |
| F3 | Commandes, clients, lignes, historique et imports. Référence interne unique dans l’espace, référence externe unique par boutique si fournie. Une ligne CSV est identifiée par lot et numéro. Les index couvrent les recherches par date, montant, client, agent et statuts. |
| F4, F5, F9 | Jetons SHA-256, dates et empreintes uniques, modèles par canal et usage. Journal masqué, clé d’envoi, relance unique par commande et canal, exécutions uniques par règle, commande et déclencheur. Les notifications sont dédupliquées par destinataire. |
| F6 | Un colis par commande, suivi unique pour le transporteur de la boutique. Un déclencheur vérifie la confirmation et la complétude de la commande à la création du colis. La vue d’éligibilité est aussi utilisée par la liste de préparation. |
| F7 | Collecte après livraison. Le registre des reversements est en ajout seul. Un déclencheur verrouille la commande par mise à jour conditionnelle et rejette tout dépassement, même en concurrence. Le total reversé et le statut COD sont dérivés et protégés en écriture pour le rôle applicatif. |
| F8 | Trois colonnes indépendantes sur Order pour la confirmation, la livraison et le COD. Les agrégats utilisent la date de création pour la cohorte et les états courants. |
| F5, F10 | BackgroundJob conserve la cible, l’idempotence, l’échéance, les tentatives et l’expiration du bail. Les index permettent le balayage par état/échéance et état/bail. Le worker réconcilie ces intentions avec Bull. |

Les services métier sont responsables des transitions R04/R09, de la validation complète des coordonnées et des lignes à la saisie, des permissions par rôle, de la sélection d’un agent actif, de la création d’historique lors de chaque action et de la coordination entre la décision, la consommation du jeton et les jobs restants.

### Isolation

Les clés étrangères composites avec `companyId`, et `storeId` lorsqu’une boutique commune est requise, empêchent les relations hors périmètre. Les politiques RLS sont forcées sur les tables métier. Le login applicatif `sellflow_app` hérite du rôle `sellflow_tenant`. Chaque opération d’espace doit passer par `withCompany` après un contrôle d’autorisation côté serveur. La variable PostgreSQL de contexte est limitée à la transaction. Sans contexte, aucune ligne métier n’est visible. Une suspension masque les données métier et les jobs à la connexion locataire.

Le propriétaire PostgreSQL est réservé au service Compose `db` pour les migrations et le seed. Les identités globales, l’administration de plateforme, la résolution initiale des adhésions, la résolution des liens publics et la reprise inter-espaces demanderont des accès étroits dans leurs services respectifs. Le rôle locataire n’a aucun accès direct aux tables globales d’identité.

`SELLFLOW_APP_PASSWORD` configure le mot de passe applicatif, distinct de `POSTGRES_PASSWORD`. Les valeurs du modèle d’environnement et les valeurs de repli Compose servent au développement local.

## Migrations et données de démonstration

Depuis PowerShell, avec un `.env` local et Docker Desktop démarré.

```powershell
docker compose up --build --wait --wait-timeout 180
docker compose run --rm db npm run db:status
docker compose run --rm db npm run db:seed
```

Le service ponctuel `db` applique les migrations et provisionne les rôles applicatifs avant le démarrage du web et du worker. L’administrateur de migration doit pouvoir créer les rôles PostgreSQL. Le seed est explicite et idempotent. Il peuple Boutique Nour et Atelier Rif avec des données fictives, dont une commande de 249 MAD entièrement reversée et une de 179,90 MAD partiellement reversée. Les comptes Google et les sessions sont créés lors de l’authentification Google.

## Recette d’intégrité PostgreSQL

Créer une base de recette vierge avec les identifiants locaux par défaut. Adapter `-U sellflow` si le propriétaire PostgreSQL a été renommé.

```powershell
docker compose exec -T postgres createdb -U sellflow sellflow_test_integrity
docker compose run --rm --no-deps db sh -c 'export DATABASE_URL=${DATABASE_URL%/*}/sellflow_test_integrity?schema=public && npm run db:migrate && npm run db:seed && node --import tsx prisma/verify.ts'
```

La recette teste les lectures sans contexte et entre entreprises, les insertions hors périmètre, les références uniques, la création d’un colis avant confirmation, le rejeu d’un job, la concurrence des reversements et l’effet d’une suspension. Elle modifie la base de recette, qui doit être recréée pour chaque exécution.
