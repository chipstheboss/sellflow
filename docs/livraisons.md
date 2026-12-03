# Préparation et suivi des livraisons

Depuis l’espace commerçant, ouvrir **Prêtes à expédier**. La liste affiche les commandes confirmées sans colis, avec un nom, un téléphone, une adresse, une ville, au moins un article et un montant COD positif. L’éligibilité est calculée à partir de la commande dès la confirmation. Elle est disponible si le worker est arrêté.

- **Copier les informations pour le transporteur** copie la référence, le nom, le téléphone, l’adresse, la ville et le montant COD. Un champ sélectionnable permet la copie manuelle si le navigateur bloque le presse-papiers.
- **Exporter le CSV** télécharge un fichier pour une commande. Pour un export groupé, cocher les commandes de la page et choisir **Exporter la sélection**. Le CSV utilise UTF-8, le point-virgule et des montants en MAD à deux décimales.
- **Préparer l’expédition** ouvre la fiche commande. Dans **Expédition et livraison**, choisir un transporteur actif de la boutique, saisir le numéro de suivi et la date d’expédition, puis enregistrer.
- **Suivre le colis** ouvre le lien configuré avec le numéro encodé. Si seul le site web est configuré, la fiche affiche un lien vers la page d’accueil du transporteur. Les transitions sont saisies dans SellFlow.

## Transitions

| Statut actuel | Destinations ordinaires |
| --- | --- |
| Non expédiée | Expédiée, à l’enregistrement du colis |
| Expédiée | En transit, Livrée, Échec |
| En transit | Livrée, Échec |
| Échec | En transit, Retournée |
| Livrée, Retournée | Aucune |

Les transitions horodatées sont attribuées au commerçant et figurent dans l’historique chronologique. Pour corriger un statut final, ouvrir **Corriger exceptionnellement le statut final**, choisir la destination, saisir le motif et confirmer l’action. La correction conserve le colis et son numéro de suivi. Une collecte COD déjà enregistrée verrouille le statut final. Livraison, confirmation et paiement COD restent des dimensions indépendantes.

## Vérification

Lancer `npm.cmd test` pour les transitions, la génération du CSV et les liens de suivi. Le parcours navigateur `tests/e2e/shipping.spec.ts` utilise une entreprise fictive créée par `prisma/auth-test-fixtures.ts` et la variable de processus `SELLFLOW_SHIPPING_TEST_FIXTURES`. Il couvre la préparation sur écran mobile, les exports, la concurrence d’expédition, l’isolation et l’audit de correction.
