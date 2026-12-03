# Démo SellFlow en 10 minutes

Montrer comment un commerçant suit une commande de 249 MAD jusqu’au reversement intégral. Le client de la démo est fictif. Le commerçant utilise son compte Google de test.

## Préparation avant la soutenance

1. Démarrer Docker Desktop et suivre [l’installation du README](README.md#installation-sous-windows). Vérifier que SellFlow et Mailpit s’ouvrent et que le worker est opérationnel.
2. Tester **Continuer avec Google** avec le compte autorisé pour le callback de cette instance. Créer un espace si nécessaire. Garder l’onglet connecté.
3. Dans **Gérer l’entreprise**, créer ou choisir une boutique de démo active. Dans **Configurer**, activer l’e-mail, puis ajouter un transporteur fictif actif à la boutique, par exemple **Transporteur Démo**. Vérifier aussi les délais d’automatisation. Une demande initiale activée peut envoyer le lien dès la création.
4. Ouvrir SellFlow sur [localhost:3000](http://localhost:3000/) et Mailpit sur [localhost:8025](http://localhost:8025/). Préparer une référence de répétition puis une référence différente pour la présentation. Répéter le parcours et conserver une commande de secours déjà soldée.
5. Pour isoler les chiffres du scénario, utiliser une boutique dédiée à la présentation. Pour les répétitions, utiliser une autre boutique ou un intervalle distinct. Les références de reversement doivent être uniques dans l’entreprise.

## Données à saisir

| Champ | Exemple fictif |
| --- | --- |
| Référence externe | `DEMO-COD-249-01`. Incrémenter le suffixe à chaque essai dans la même boutique. |
| Client | Client Démo, `client-demo@example.test`, `0600000000` |
| Livraison | 12 rue de Démonstration, Casablanca |
| Articles | 2 × Kit démo à 124,50 MAD, montant COD de 249,00 MAD |
| Colis | Transporteur Démo, `SUIVI-DEMO-01`, date du jour |
| Reversements | 100,00 MAD puis 149,00 MAD, date du jour, références uniques `REV-DEMO-01-A` et `REV-DEMO-01-B` |

## Déroulé chronométré

| Temps | Action à l’écran | Résultat et point à expliquer |
| --- | --- | --- |
| 0:00 à 1:00 | Présenter le problème COD sur la page d’accueil. | Un paiement est collecté à la livraison, puis reversé au commerçant. Un même dossier suit le colis, les communications et le solde. |
| 1:00 à 2:00 | Ouvrir l’espace commerçant et montrer la boutique et ses canaux dans **Gérer l’entreprise**. | Google identifie l’utilisateur. Son adhésion détermine ses droits dans l’espace. |
| 2:00 à 3:30 | **Voir les commandes** → **Nouvelle commande**. Saisir les données du tableau et enregistrer. | La fiche affiche la référence interne, le total COD de 249 MAD et l’historique de création. |
| 3:30 à 5:00 | Si le bouton **Envoyer le lien de confirmation** est disponible, cliquer dessus. Si la règle a déjà lancé un envoi, attendre l’e-mail. Dans Mailpit, repérer le message par destinataire ou référence. Ouvrir son lien dans un navigateur privé, choisir **Confirmer** puis **Valider ma décision**. Rafraîchir la fiche commerçant. | Le client peut décider sans session. Le premier écran permet la vérification, la seconde action inscrit la décision. La commande devient **Confirmée**. |
| 5:00 à 6:30 | **Prêtes à expédier** → **Préparer l’expédition**. Saisir le transporteur, le suivi et la date, puis **Enregistrer l’expédition**. Enchaîner **En transit**, puis **Livrée** avec **Mettre à jour le statut**. | La commande sort de la liste de préparation. Les transitions sont saisies par le commerçant et figurent dans l’historique. |
| 6:30 à 8:30 | Depuis la fiche, ouvrir **Voir les finances**. Enregistrer 249 MAD d’encaissement. Enregistrer le premier reversement de 100 MAD, puis celui de 149 MAD. Confirmer les opérations dans le dialogue. | Solde de 249, puis 149, puis 0 MAD. Le statut passe de **Encaissé** à **Partiellement reversé** et enfin **Totalement reversé**. Montrer les deux références de versement. |
| 8:30 à 9:30 | Ouvrir **Tableau de bord**, filtrer sur la boutique et une période incluant la création, puis cliquer sur **Montant reversé**. | La période porte sur la date de réception des commandes. Si une seule commande existe pour le filtre, afficher une reçue, une confirmée, une livrée, 249 MAD encaissés et reversés, et 0 MAD à recevoir. |
| 9:30 à 10:00 | Afficher le SVG du [diagramme de composants](docs/uml/README.md#générer-les-svg-pour-la-soutenance) ou l’[audit V1](FINAL_AUDIT.md). | Expliquer le rôle de PostgreSQL et du worker, puis citer une limite V1 et une piste V2. |

## Reprise rapide pendant la présentation

- Si Google est indisponible, garder l’onglet déjà connecté et ouvrir l’espace directement. Une nouvelle connexion requiert l’accès à Google.
- Si le message tarde, ouvrir **Journal des messages**, contrôler son état et rechercher la référence courante dans Mailpit. En cas de blocage, passer à la commande fictive déjà confirmée et soldée, puis montrer ses traces.
- Si une référence de versement existe déjà, prendre un nouveau suffixe. Si le tableau affiche des montants plus élevés, vérifier la boutique et la période.
- Le seed du README permet d’illustrer les données d’une installation vierge. Pour la démo interactive, utiliser l’espace associé à votre compte.

Préparer ensuite les réponses courtes à l’aide des [questions du jury](PRESENTATION_QA.md).
