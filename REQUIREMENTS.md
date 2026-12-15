# Exigences et critères de recette

Référence fonctionnelle **SellFlow Functional Specification**, v1.0, décembre 2026, 13 pages. Les modules, règles et statuts ci-dessous reprennent les sections 4 à 6. Le [rapport de PFA](ARCHITECTURE.md) guide les choix techniques. Ses séquences d’intégration relèvent du périmètre V2 retenu ici.

## V1 — Modules

Les dépendances désignent les modules dont chaque fonctionnalité consomme les services ou données. F4 et F5 communiquent par des événements et des commandes métier.

| Module | Fonctionnalités | Dépendances | Critères de validation |
| --- | --- | --- | --- |
| F1 Comptes | Connexion Google ou e-mail vérifié par code, compte local, création d’espace, adhésion par invitation, rôle par espace et indicateur d’administration séparé. | Google OAuth, SMTP | L’inscription vérifie l’adresse. Le vendeur peut préparer une vitrine privée et la publier après autorisation de l’administrateur. Le livreur rejoint l’espace invité. Une demande sans session, sans droit, inter-espace ou issue d’un espace suspendu échoue. |
| F2 Boutiques et équipe | Boutiques avec nom, coordonnées, ville, adresse, MAD et logo facultatif. Paramétrage transporteurs, canaux, expéditeurs et modèles à variables. Invitations, rôles et désactivation des membres. | F1 | Le commerçant crée et modifie une boutique, invite un agent puis révoque son accès. Une boutique désactivée conserve son historique et refuse toute nouvelle commande. |
| F3 Commandes | Saisie, modèle CSV téléchargeable, résultat par ligne, références internes et externes, détail et historique, recherche, filtres, tri, pagination, affectations individuelles et groupées. | F1, F2 | Un CSV mêlant lignes valides, invalides et dupliquées produit un bilan motivé. Un rejeu conserve les lignes déjà acceptées. Recherche par référence, nom ou téléphone. Filtres par confirmation, livraison, COD, boutique, agent et période. Tri par date ou montant. L’agent ne voit que ses dossiers. Les coordonnées sont modifiables avant expédition et les montants sont verrouillés après expédition. |
| F4 Confirmation | Message asynchrone SMS, e-mail ou les deux. SMS simulable, e-mail via boîte locale ou fournisseur. Lien temporaire à deux étapes, relance et reprise téléphonique. | F2, F3, F5, F9 | Le GET et le premier POST laissent la commande intacte. Le second POST valide ou annule une seule fois. Les liens invalides, expirés ou consommés ne révèlent aucune donnée de commande. Un agent affecté peut saisir la réponse et une note, ou clôturer après un appel infructueux. |
| F5 Automatisations | Règles simples par boutique, activables et éditables, avec délai et canal. Création → demande ou affectation. Absence de réponse → relance, affectation ou clôture après tentative. Confirmation → notification ou liste prête à expédier. Annulation → notification. Livraison → remerciement. | F2, F3, F4, F6, F9 | Un événement rejoué ne déclenche qu’une exécution par règle, commande et déclencheur. La règle et le résultat figurent dans l’historique. Un traitement en attente reste récupérable après redémarrage de Redis. |
| F6 Expédition manuelle | Liste prête à expédier, copie des informations client et du montant, export CSV de la sélection, saisie du transporteur, du suivi et de la date, mises à jour manuelles et lien de suivi si configuré. | F2, F3, F4 | Seule une commande confirmée et complète sans colis apparaît dans la liste. Deux demandes concurrentes créent au plus une expédition. Chaque transition est tracée. Une correction d’état final passe par une action explicite et auditée. |
| F7 Collecte et reversements | Montants décimaux en MAD, collecte après livraison, reversements partiels ou totaux avec date et référence unique, solde et statut calculés. | F3, F6 | Après collecte de 249 MAD, un reversement de 100 MAD donne un solde de 149 MAD. Le versement de 149 MAD solde le dossier. Zéro, dépassement et doublon sont refusés. Des écritures concurrentes ne rendent jamais le solde négatif. |
| F8 Tableau de bord | Filtres par boutique et période (aujourd’hui, 7 jours, 30 jours, personnalisée), volumes, taux, montants et tendances quotidiennes. Chaque indicateur ouvre la liste correspondante. | F3, F4, F6, F7 | Une cohorte fictive donne les mêmes résultats sur le tableau de bord et dans la liste filtrée. Un dénominateur nul affiche « non applicable ». L’agent n’a accès ni au tableau de bord ni aux agrégats financiers. |
| F9 Messages et notifications | Journal par boutique et commande, canal, destinataire masqué, modèle, date, état, référence fournisseur et erreur filtrée. Renvoi contrôlé et notifications de confirmation, annulation, absence de réponse et échec d’envoi. | F1, F2, F3, F4 | Un échec certain est consultable et peut être relancé par le commerçant. Un résultat incertain exige une confirmation explicite avant renvoi. Les journaux ne révèlent ni coordonnées complètes ni secrets. |
| F10 Administration | Liste des espaces avec état et date de création. Activation et suspension. | F1, F2, F5 | L’administrateur peut suspendre et réactiver un espace sans accès aux commandes ni aux clients. Les actions métier sont bloquées et les tâches différées pendant la suspension. |

Le commerçant agit dans son espace. L’agent consulte ses commandes affectées et enregistre les décisions téléphoniques associées. Le client sans compte consulte un résumé minimal via un lien lié à sa commande, puis confirme ou annule. L’administrateur agit sur le registre des espaces. Toutes les autorisations sont vérifiées côté serveur.

## Règles métier

| Règle | Exigence | Vérification attendue |
| --- | --- | --- |
| R01 Isolation | Chaque donnée métier appartient à un espace. Toutes les relations restent internes à celui-ci. Une suspension bloque les actions métier. | Deux espaces, test des lectures, mutations, exports, liens et jobs, y compris après suspension. |
| R02 Validité | Client, téléphone valide, adresse, au moins une ligne de quantité positive et montant COD positif en MAD. Contrôle de complétude à l’expédition. | La saisie et le CSV rejettent les données invalides. Une commande incomplète est signalée avant expédition. |
| R03 Unicité | Le couple boutique et référence externe est unique lorsqu’une référence externe existe. Le CSV conserve le lot et le numéro de ligne. | Rejeu du même lot, correction d’une ligne rejetée et import concurrent d’une même référence. |
| R04 Décision | Confirmation et annulation possibles à l’état À traiter ou En attente. Rejeu sans effet additionnel. | Deux décisions opposées concurrentes produisent un seul état final et un seul événement métier. |
| R05 Relance | Une seule relance automatique. Délais proposés de 24 h et 48 h depuis la demande initiale, configurables par boutique. Après tentative infructueuse de l’agent, clôturer Sans réponse. Toute décision annule ou neutralise les relances restantes. | Horloge contrôlée, décision avant échéance, rejeu de tâches et parcours sans réponse. |
| R06 Affectation | Agent actif du même espace. Décision téléphonique limitée aux dossiers qui lui sont affectés. | Agent tiers, désactivé ou réaffecté refusé côté serveur. |
| R07 Lien | Jeton aléatoire d’au moins 32 octets, empreinte seule dans le stockage du jeton, lié à une commande, durée par défaut de 72 h configurable. GET sans mutation, décision en deux POST, débit limité. | GET d’un scanner, premier POST, jeton invalide ou expiré, double clic et dépassement du débit. |
| R08 Expédition | Confirmation acquise, coordonnées valides et un seul colis par commande. | Refuser une commande en attente, annulée, sans réponse, incomplète ou déjà expédiée. |
| R09 Transitions | Dimensions séparées et transitions autorisées, datées et attribuées. Les événements anciens ou rejoués ne font pas régresser un état final. | Vérifier les transitions, la protection des états terminaux et l’audit d’une correction manuelle explicite. |
| R10 Reversements | Montant strictement positif et inférieur ou égal au solde. Référence unique par espace. Solde = collecté − somme des reversements. | Cas partiel, total, doublon et deux reversements simultanés au-delà du solde cumulé. |
| R11 Indicateurs | Cohorte des commandes reçues dans la période, avec leur état à la consultation. Taux de confirmation = confirmées / reçues. Taux de livraison = livrées / expédiées. Afficher « non applicable » si le dénominateur vaut zéro. | Inclure une commande reçue avant la période et livrée pendant celle-ci. Vérifier son exclusion et la cohérence des montants, taux et listes. |
| R12 Rejeu | Contraintes uniques et transactions garantissant un seul effet pour un message, une décision et un reversement malgré les reprises. | Simuler doublons, concurrence et interruption après écriture PostgreSQL ou après appel fournisseur. |

## États et indicateurs

- Confirmation. À traiter → En attente. À traiter ou En attente → Confirmée ou Annulée selon R04. La clôture Sans réponse suit la tentative infructueuse. Confirmée, Annulée et Sans réponse sont finaux.
- Livraison. Non expédiée → Expédiée → En transit, Livrée ou Échec. En transit → Livrée ou Échec. Échec → En transit ou Retournée. Livrée et Retournée sont finaux en traitement ordinaire.
- COD. Non collecté → Collecté → Partiellement reversé ou Reversé. Partiellement reversé → Reversé. Calcul à partir des écritures, indépendamment de l’état d’expédition.
- Tableau de bord. Volumes reçus, confirmés, annulés, sans réponse, expédiés, livrés, échoués et retournés. Chiffre d’affaires = somme du COD attendu des livrées. Collecté, reversé et solde utilisent la même cohorte. Fournir les tendances de commandes et de ventes par jour.

## Validation transversale

- **Sécurité** — tester la matrice des droits et le cloisonnement serveur. Masquer les coordonnées et retirer jetons et secrets de la télémétrie.
- **Fiabilité** — démontrer le rejeu sans doublon et la reprise depuis PostgreSQL après perte de Redis. Simuler une panne et vérifier que l’échec est visible.
- **Performance** — mesurer au moins 95 % des chargements courants sous 2 s avec 10 000 commandes et 20 utilisateurs simultanés, hors fournisseurs externes. Documenter environnement et mesures.
- **Ergonomie** — recette desktop et mobile, page client mobile-first, champs étiquetés, clavier utilisable, statuts lisibles sans couleur.
- **Exploitation** — reproduire l’installation Compose, le chargement de données fictives et une restauration testée.
- **Maintenabilité** — services métier séparés des routes, contrats TypeScript, Vitest pour règles et intégrations et Playwright pour parcours.
- **Démonstration** — Boutique Nour, commande de 2 × 124,50 MAD, confirmation client en deux étapes, expédition manuelle, mise à jour jusqu’à Livrée, collecte de 249 MAD puis reversement de 249 MAD. Le tableau de bord reflète la livraison et le règlement.

## V2 — Extensions

1. Import automatique Shopify et autres plateformes, avec OAuth et webhooks.
2. WhatsApp comme canal de confirmation.
3. Création de colis et suivi via API et webhooks transporteurs, avec rapprochement des réponses incertaines.
4. Déduction automatique des frais transporteur et corrections comptables.
5. Abonnements et facturation.
6. Assistance IA et campagnes marketing.
