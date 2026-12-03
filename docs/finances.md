# Encaissements et reversements COD

Le lien **Finances** de l’espace commerçant ouvre le tableau financier. La fiche d’une commande offre le lien **Voir les finances** pour accéder directement à ses montants et à son historique.

## Enregistrer les opérations

1. Après livraison, saisir le montant réellement encaissé par le transporteur et la date d’encaissement. Le montant attendu est proposé à la saisie. Le montant constaté peut différer du montant attendu.
2. Pour chaque versement reçu, saisir son montant, sa date et une référence unique dans l’entreprise. Un reversement partiel conserve le solde à recevoir. Pour solder la commande, enregistrer un versement du montant restant.
3. Le tableau de la commande affiche les références, dates et montants de tous les reversements. Les écritures confirmées sont conservées en historique.

Le solde correspond au montant encaissé moins le total des reversements. Pour 249 MAD encaissés, un reversement de 100 MAD laisse 149 MAD à recevoir. Un second reversement de 149 MAD solde la commande. Le statut est calculé par PostgreSQL après chaque opération. L’encaissement et les reversements sont saisis manuellement.

## Tableau financier

Les filtres couvrent la référence de commande, la boutique, le statut financier et la période de création des commandes. Les indicateurs et l’export CSV totalisent ou listent l’ensemble des commandes correspondant aux filtres, y compris celles des autres pages. L’export accepte jusqu’à 10 000 commandes par fichier. Les montants sont exprimés en MAD avec deux décimales.

L’accès aux écritures, aux indicateurs et aux exports est réservé aux commerçants actifs de l’entreprise. Les agents gardent le montant COD attendu sur les commandes qui leur sont affectées pour les opérations de confirmation.

## Recette

`npm.cmd test` vérifie notamment le format des montants, les dates et les références. Le scénario Playwright `tests/e2e/finance.spec.ts` utilise une entreprise de recette fournie par `prisma/auth-test-fixtures.ts` dans `SELLFLOW_FINANCE_TEST_FIXTURES`. Il vérifie les opérations de 249, 100 et 149 MAD, les refus, la concurrence, le périmètre des commerçants, l’historique et l’export.
