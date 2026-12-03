# Questions de soutenance SellFlow

## Produit

**Quel problème résout SellFlow ?**

Dans une vente COD, la confirmation du client, la livraison et le reversement sont trois étapes distinctes. SellFlow réunit leur suivi par commande pour savoir quoi expédier, retrouver les décisions et calculer le solde dû par le transporteur.

**Qui intervient ?**

Le commerçant gère l’espace, ses boutiques, les commandes, les livraisons et les finances. L’agent traite ses commandes affectées. Le client confirme depuis un lien temporaire. L’administrateur pilote l’état des espaces avec des droits séparés.

**Pourquoi trois statuts par commande ?**

Chacun répond à une question. Le client a-t-il accepté ? Où est le colis ? Combien a été encaissé et reversé ? La démo termine avec **Confirmée**, **Livrée** et **Reversé** sur le même dossier.

**Que se passe-t-il si le client ne répond pas ?**

Une boutique peut programmer une relance puis une affectation. Avec les valeurs initiales, la relance arrive après 24 h et l’affectation après 48 h depuis le premier envoi. Un agent actif peut ensuite consigner une réponse téléphonique ou clôturer après une tentative.

## Architecture et intégrité

**Pourquoi Google OAuth ?**

Google vérifie l’identité. NextAuth ouvre une session dans SellFlow et l’application contrôle les adhésions et les rôles. Les opérations métier exigent ces droits même lorsque l’utilisateur possède une session valide.

**Comment une entreprise est-elle isolée d’une autre ?**

Le serveur vérifie la session et l’adhésion active avant de choisir le contexte d’entreprise de la transaction. PostgreSQL ajoute des règles par ligne sur les tables métier. Les requêtes d’agent ajoutent le filtre d’affectation. L’administration utilise un périmètre distinct.

**Comment éviter une décision due à l’aperçu d’un e-mail ?**

L’ouverture du lien lit la commande et le premier choix crée une preuve temporaire. La confirmation finale consomme le jeton et écrit l’historique dans une transaction. Le jeton est stocké sous forme d’empreinte et expire.

**Pourquoi conserver des jobs dans PostgreSQL si Redis fournit une file ?**

PostgreSQL enregistre l’intention dans la même transaction que l’événement métier. Cela donne au worker une source persistante pour publier et reprendre les jobs Bull après une perte de la file. Une clé stable, un bail et les contrôles d’état réduisent le risque de traiter deux fois un événement. Un envoi incertain requiert une décision explicite avant un nouvel essai d’envoi.

**Le transporteur alimente-t-il le suivi ?**

En V1, le commerçant enregistre le colis et ses transitions. SellFlow permet de copier ou d’exporter les informations et d’ouvrir un lien de suivi configuré. Une correction d’état final exige un motif et une décision explicite. Un encaissement enregistré bloque cette correction.

**Deux reversements simultanés peuvent-ils dépasser le solde ?**

Les écritures sont transactionnelles. Le verrou sur la commande sérialise les opérations et PostgreSQL contrôle la référence et le solde. Sur 249 MAD encaissés, un versement de 100 laisse 149. Le dernier versement de 149 ramène le solde à zéro. Un excédent, un montant nul ou un doublon sont rejetés.

**Comment lire les taux ?**

Le taux de confirmation rapporte les confirmées aux reçues. Le taux de livraison rapporte les livrées aux expédiées. Le filtre retient les commandes créées dans la période, puis évalue leur état actuel. Un dénominateur nul affiche **Non applicable**. Les liens ouvrent les listes filtrées correspondantes.

## Vérification et perspectives

**Qu’est-ce qui a été testé ?**

La recette V1 locale a validé le build, ESLint et TypeScript, 28 tests Vitest, 16 scénarios Playwright, 11 migrations, l’intégrité PostgreSQL et la reprise Redis. Le parcours réel Google et la commande de 249 MAD ont aussi été vérifiés dans l’environnement de démonstration. [Rapport de tests](TEST_REPORT.md)

**Quelle charge a été mesurée ?**

Sur 10 000 commandes et 20 sessions, les 400 requêtes du scénario final ont réussi sous deux secondes. Le 95e percentile global était de 0,382 s et celui de Livraisons de 0,318 s. Ces mesures décrivent le jeu de données, les routes et l’environnement de la [recette locale](TEST_REPORT.md).

**Comment remettre l’application en service ?**

Recréer la stack à partir des sources et du fichier d’environnement, puis appliquer la procédure de restauration PostgreSQL dans une base distincte. Vérifier les migrations, les données et les canaux avant de réorienter les connexions. [Guide de sauvegarde](docs/sauvegarde-restauration.md)

**Que reste-t-il pour la production et la V2 ?**

Sur l’hébergement retenu, vérifier HTTPS et le callback Google, configurer les secrets et les fournisseurs réels, et répéter la restauration. Les pistes fonctionnelles couvrent l’import depuis Shopify, WhatsApp, les interfaces transporteur, les frais et corrections comptables, les abonnements et les usages IA ou marketing.
