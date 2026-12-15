# Préparation et suivi des livraisons

Depuis l’espace commerçant, ouvrir **Prêtes à expédier**. La liste affiche les commandes confirmées sans colis, avec un nom, un téléphone, une adresse, une ville, au moins un article et un montant COD positif. L’éligibilité est calculée à partir de la commande dès la confirmation. Elle est disponible si le worker est arrêté.

- **Copier les informations pour le transporteur** copie la référence, le nom, le téléphone, l’adresse, la ville et le montant COD. Un champ sélectionnable permet la copie manuelle si le navigateur bloque le presse-papiers.
- **Exporter le CSV** télécharge un fichier pour une commande. Pour un export groupé, cocher les commandes de la page et choisir **Exporter la sélection**. Le CSV utilise UTF-8, le point-virgule et des montants en MAD à deux décimales.
- **Préparer l’expédition** ouvre la fiche commande. Dans **Expédition et livraison**, choisir un transporteur actif de la boutique, saisir le numéro de suivi et la date d’expédition, puis enregistrer.
- **Suivre le colis** ouvre le lien configuré avec le numéro encodé. Si seul le site web est configuré, la fiche affiche un lien vers la page d’accueil du transporteur. Les transitions sont saisies dans SellFlow.

## Livraisons internes

Un commerçant invite un membre avec le rôle **Livreur** depuis **Gérer l’entreprise → Équipe**. Le livreur ouvre l’invitation avec le compte Google correspondant. Il accède à **Mes livraisons** depuis SellFlow ou depuis le menu des espaces.

Pour une commande confirmée, le commerçant enregistre d’abord l’expédition manuelle, puis choisit le livreur dans **Expédition et livraison**. Le livreur accède uniquement aux colis internes qui lui sont affectés. Il peut passer le colis **En transit**, le déclarer **Livré** ou signaler un **Échec** avec un motif. Une réaffectation retire l’accès à l’ancien livreur. L’historique de la commande attribue chaque action à son auteur. Les retours, corrections finales et écritures COD relèvent du commerçant.

Pour une répétition locale, utiliser un transporteur nommé **Livraison interne**, deux profils navigateur et un numéro de suivi de test. Avec Mailpit comme service e-mail, le lien d’invitation est disponible sur le port local 8025. Les actions du livreur utilisent la même commande, les mêmes statuts et la même base PostgreSQL que le vendeur.

## Position pendant le trajet

1. Depuis une commande passée en vitrine, le client ouvre **Suivre ma commande** ou **Mes commandes** avec le compte Google utilisé lors de l’achat. Le vendeur enregistre l’expédition interne et affecte le colis.
2. Le livreur passe le colis **En transit**, choisit **Partager ma position** et autorise la localisation dans le navigateur. Garder l’écran livreur ouvert pendant le partage.
3. Le vendeur voit la position et l’heure de la dernière mise à jour dans **Expédition et livraison**. Le client voit les étapes et un point approximatif sur sa commande. Le partage se coupe lorsque le livreur l’arrête, que le colis quitte l’état En transit ou que l’affectation change. Une position sans actualisation cesse d’être visible au bout de 90 secondes.

Pour la soutenance, utiliser trois profils Edge sur le PC et ouvrir SellFlow via `http://localhost:3000`. Dans le profil livreur, ouvrir **F12**, puis **Ctrl+Maj+P → Show Sensors**. Dans **Location**, choisir une position personnalisée. Passer par exemple de `34.020643, -6.841651` à `34.021839, -6.842713` pour déplacer le point près de Rabat. La position est envoyée environ toutes les 10 secondes et la carte se rafraîchit toutes les 5 secondes. Les fonds de carte OpenStreetMap nécessitent une connexion Internet. [Guide Sensors dans Edge](https://learn.microsoft.com/fr-fr/microsoft-edge/devtools/sensors/)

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
