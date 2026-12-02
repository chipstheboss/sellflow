# Commandes COD

Dans l’espace commerçant, **Voir les commandes** ouvre une liste avec recherche par référence, nom ou téléphone, filtres de boutique, d’agent, de période et de statut, tri et pagination à 20 commandes. Les dates sont interprétées en Europe/Paris et la date de fin est incluse. L’espace agent expose uniquement les dossiers qui lui sont actuellement affectés.

## Saisie, modification et affectation

Une commande contient les coordonnées du client, l’adresse de livraison, de 1 à 50 lignes de produits, le montant COD en MAD et une référence interne générée. La référence externe est facultative et unique par boutique. Les montants sont traités comme des décimaux. Le montant à encaisser est saisi explicitement pour permettre, par exemple, des frais de livraison.

Le commerçant modifie la commande avant expédition. Après expédition, la note interne reste modifiable et les coordonnées, lignes et montant sont verrouillés dans le service. PostgreSQL protège aussi le montant et les lignes écrites par le compte applicatif. Le commerçant peut affecter une commande depuis sa fiche, ou cocher plusieurs commandes puis appliquer la même affectation. L’agent doit être actif et appartenir à l’entreprise.

## Import CSV

Depuis **Imports CSV**, télécharger le modèle UTF-8. Il utilise le point-virgule. L’import accepte aussi un séparateur virgule avec le même en-tête. Chaque enregistrement représente une commande. `produits_json` contient un tableau, par exemple `[{"label":"Coffret","quantity":2,"unitPrice":"124.50"}]`. Suivre les guillemets du modèle pour échapper le JSON et les champs multilignes.

Un fichier contient au plus 250 enregistrements et 512 Kio. Chaque enregistrement a un numéro logique, en comptant l’en-tête comme ligne 1. Les champs et le nombre de colonnes sont validés individuellement. Un en-tête invalide ou des guillemets dont la structure empêche de découper le fichier produisent une erreur avant import.

Le rapport indique les lignes acceptées, les rejets et doublons, ainsi que les références créées. Soumettre à nouveau un fichier identique retrouve son lot. Pour corriger des lignes rejetées, ouvrir **Reprendre ce lot** et préserver le nombre, l’ordre et le contenu des lignes déjà acceptées. Les lignes acceptées sont ignorées même en l’absence de référence externe. Le verrou de référence et la contrainte PostgreSQL empêchent les doublons entre imports concurrents. Un lot interrompu reste consultable et reprenable.

## Statuts et historique

Confirmation, livraison et COD restent indépendants. Le service de transition enregistre le statut précédent, le prochain statut, l’origine, la date et la note d’appel. Une décision concurrente opposée est refusée. Une décision identique est rejouable sans doubler l’événement. Les agents ne peuvent décider que pour leurs commandes affectées. La clôture Sans réponse est réservée à un dossier en attente avec une note d’appel.

L’expédition et ses corrections explicites seront intégrées au module de livraison. Le service central de livraison vérifie déjà la présence d’une expédition et les transitions autorisées. Le statut COD reste dérivé des écritures PostgreSQL. L’envoi automatique de la demande de confirmation relève des phases F4 et F5.

## Tests

`npm.cmd test` exécute les tests unitaires. Pour la recette d’intégration, démarrer Compose et disposer de Chromium ou de Chrome selon le [guide de développement](developpement.md).

```powershell
$fixtures = docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts
if ($LASTEXITCODE -ne 0) { throw 'Création des données de recette impossible.' }
$run = ($fixtures | ConvertFrom-Json).run
try {
    docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts $run prepare-orders
    if ($LASTEXITCODE -ne 0) { throw 'Préparation des commandes impossible.' }
    $env:SELLFLOW_ORDERS_TEST_FIXTURES = $fixtures
    npm.cmd run test:e2e -- tests/e2e/orders.spec.ts
    if ($LASTEXITCODE -ne 0) { throw 'Échec de la recette des commandes.' }
} finally {
    Remove-Item Env:SELLFLOW_ORDERS_TEST_FIXTURES -ErrorAction SilentlyContinue
    docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts $run
}
```
