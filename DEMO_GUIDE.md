# Démo SellFlow : une commande de 249 MAD

Suivre une seule référence depuis la vitrine jusqu’au reversement intégral. Garder les intégrations tierces en simulation.

## Préparation

1. Démarrer SellFlow avec le [README](README.md). Ouvrir [SellFlow](http://localhost:3000/) et [Mailpit](http://localhost:8025/). Vérifier la route de santé et garder une commande de secours fictive déjà soldée.
2. Préparer un client vérifié, un commerçant et un livreur actif invité dans le même espace. Utiliser Mailpit pour les codes et les invitations, et des profils de navigateur séparés pour les trois rôles.
3. Publier une vitrine approuvée par l’administrateur, avec un produit à 124,50 MAD et un transporteur fictif actif. Utiliser uniquement des données fictives.

## Parcours

| Étape | Action | Résultat à montrer |
| --- | --- | --- |
| Commander | Côté client, choisir deux articles sur la vitrine et passer commande. | Une référence et **249 MAD** de COD. |
| Confirmer | Dans Mailpit, ouvrir le lien puis cliquer sur **Confirmer** et **Valider ma décision**. | La commande est confirmée ; les articles et le montant sont verrouillés. |
| Affecter | Côté commerçant, préparer l’expédition et affecter le livreur. | Le colis apparaît dans **Mes livraisons**. |
| Suivre | Côté livreur, passer **En transit** et partager la position. Ouvrir les vues commerçant et client. | La carte affiche la position pendant le partage. Préciser si elle est émulée. |
| Livrer | Côté livreur, enregistrer le statut **Livrée**. | Le statut change et le point GPS disparaît. |
| Reverser | Dans **Finances**, encaisser 249 MAD et saisir 100 puis 149 MAD, avec deux références distinctes. | Le solde passe à **149 MAD**, puis à **0 MAD**. |

Si l’enregistrement semble interrompu, vérifier **Mes commandes** avant de repasser commande. Une relance identique conserve la référence ; un panier modifié ne peut pas valider silencieusement l’ancienne commande.

## Plan de secours

- E-mail en retard : ouvrir Mailpit et le journal des messages, ou montrer la commande de secours.
- Carte indisponible : montrer les statuts et préciser les conditions du GPS.
- Temps court : expliquer les trois états séparés, confirmation, livraison et COD, sur la commande déjà préparée.

Voir [les questions du jury](PRESENTATION_QA.md) et [les intégrations V2](docs/integrations.md).
