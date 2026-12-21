# État du projet
## 20 décembre 2026 — Mise à jour locale et vérifications
Le service web local sur 127.0.0.1:3000 utilise maintenant l'image sellflow-skydive-local, construite hors réseau à partir du code courant et des dépendances déjà présentes. compose.override.yaml ne change que l'image web ; le service web a été recréé sans ses dépendances. La base, le worker et les autres services n'ont pas été redémarrés. Le web est healthy.

Vérifications : lint et TypeScript réussis ; 47 tests unitaires réussis ; build Next de production réussi. Le formulaire et le journal ont été vérifiés sur l'image candidate ; le formulaire mis à jour est visible sur 3000. Sur le serveur temporaire, le rafraîchissement manuel, périodique et au retour sur l'onglet du portail livreur a été testé, avec conservation d'une saisie et du partage GPS simulé.

Limites : aucun test E2E complet sur la base réelle, aucun encaissement ni envoi réel testé. La position initiale et la reprise ont été vérifiées en simulation ; le mouvement continu et un trajet mobile réel restent à vérifier. Les intégrations externes non configurées restent indisponibles. La commande fictive TEST SKYDIVE reste dans la base, en échec, non affectée et non encaissée ; elle peut influencer les indicateurs.
## 20 décembre 2026 — Recette isolée

Sur 3000 : smoke Playwright 2/2 (accueil et santé PostgreSQL, Redis, SMTP) et contrôles ciblés auth/accessibilité 2/2.

En environnement jetable isolé (base et services synthétiques, sans accès externe) : inscription/vérification et rôles 1/1 ; commande manuelle, confirmation téléphonique simulée, affectation, étapes de livraison et comptabilité COD fictive vérifiées. Parcours boutique : achat, e-mail capturé dans Mailpit, confirmation, affectation et suivi client jusqu'à Livrée vérifiés. Aucun vrai message, trajet ou paiement. Ressources temporaires supprimées après les essais.

Périmètre gratuit demandé : WhatsApp, SMS et Shopify hors périmètre ; aucune configuration ni envoi réel pour ces services. Le transport interne a été testé avec des données fictives ; le mouvement GPS sur mobile et l'envoi SMTP vers un destinataire réel restent à vérifier.

## 20 décembre 2026 — Corrections ciblées après essais manuels (avant déploiement)

Code : rejet des téléphones normalisés composés uniquement de zéros ; indication des champs requis et de l'e-mail facultatif ; réinitialisation du journal par navigation complète.

Vérifications : npm run lint (0), tsc --noEmit (0, avant le texte d'aide), test unitaire orders.test.ts (6 tests). Aucun seed ni test DB lancé.

Limites : corrections non déployées dans le conteneur ; réinitialisation du journal non vérifiée sur le nouveau code. Actualisation automatique livreur et GPS restent à vérifier.

## 19 décembre 2026 — Reprise locale sans simulation

- Partir de cet état. Docker web et worker sains, SELLFLOW_V2_MODE=off dans .env et dans les conteneurs. Shopify, WhatsApp et API transporteur désactivés faute de fournisseurs configurés. SMS réservé au mode simulated, bloqué dans les formulaires, la validation et le worker hors test. Gmail SMTP verify OK sans envoi. Mailpit reste une dépendance de Compose.
- PostgreSQL local uniquement. Schéma sellflow_archive créé pour les 83 références SIM-BI et 7 essais dont GPS. 12 politiques restrictives exclude_pfa et deux fonctions client modifiées. Aucune commande supprimée. Définitions originales dans sellflow_archive.original_functions. Script déjà exécuté dans Documents/ChatGPT/PFA 2/SellFlow_archive_locale.sql. Conserver le schéma et les politiques dans les sauvegardes. Ne pas rejouer ni lancer de seed ou de tests e2e sur cette base. Les nouvelles saisies ne sont pas classées automatiquement.
- Contrôles SQL sous sellflow_app sur les 3 commerces actifs. Atlas Évasion 2 commandes, Atelier Zellij 1, Maison Papyrus 0. Toutes confirmées et non expédiées, aucune vente authentifiée par ce contrôle. Aucun colis ou reversement visible. Sept transporteurs de démonstration exclus, livraison interne ajoutée à Zellij et Papyrus. Livreur existant chez Atlas uniquement. Aucun changement des rôles.
- npm test 47/47, parseStore testé via tsx dans les trois modes, docker compose build web worker puis docker compose up -d --no-build --wait web worker, migration checkoutFingerprint appliquée, GET /boutiques 200. Les modifications antérieures du checkout ont été incluses.
- Suite uniquement avec accord sur les données réelles. Vérifier les catalogues et coordonnées, une commande consentie, le GPS sur appareil sans émulation et la remise effective des fonds. Les reversements sont des écritures manuelles. Le scénario GPS et 249 MAD du support historique reste une recette de test. Prévoir HTTPS accessible pour les téléphones et liens externes.

## 15 décembre 2026 — Accès aux achats depuis l’espace livreur

- Mes livraisons propose un lien vers les commandes personnelles dans un nouvel onglet. L’onglet livreur peut rester ouvert pour poursuivre le partage GPS.
- ESLint, TypeScript, 47 tests Vitest et le build Docker passent. Le serveur local est à jour.

## 15 décembre 2026 — Reprise du partage GPS après actualisation

- Le partage reprend après actualisation dans l’onglet livreur où il a été activé, tant que le colis est en transit et que le serveur autorise la position. Le bouton d’arrêt retire la reprise.
- ESLint, TypeScript, 47 tests Vitest et le build Docker passent. La recette Edge vérifie le rechargement, les points côté vendeur et client, et leur retrait à la livraison. La version est active sur le serveur local.

## 15 décembre 2026 — Présentation des écrans métier

- Les retours de page, les actions de navigation et les références abrégées partagent leurs styles sur les écrans métier. Les fiches conservent les références complètes. Les commandes client et les colis livreur utilisent les badges de statut SellFlow. La page Prêtes à expédier distingue la sélection groupée, les détails du colis, la préparation, la copie et les exports individuels.
- ESLint, TypeScript, 47 tests Vitest, la construction Docker et huit scénarios Edge passent. La recette couvre trois largeurs, les notifications, l’affectation livreur, le suivi client et la copie et les exports CSV de la page Livraisons. Le rendu local d’Atelier Zellij a été contrôlé après mise à jour.

## 15 décembre 2026 — Accueil de l’espace de travail

- L’accueil commerçant regroupe les commandes récentes et les notifications dans des panneaux adaptables. Les lignes ouvrent la fiche de commande. Les références longues restent complètes dans les fiches et dans les libellés accessibles. L’équipe se gère depuis Gérer l’entreprise et le changement d’espace depuis Profil.
- ESLint, TypeScript, 47 tests Vitest, le build Docker et les quatre scénarios d’interface Edge passent. La navigation et l’absence de débordement ont été vérifiées à 360, 768 et 1440 px, et le rendu d’Atelier Zellij a été contrôlé sur le serveur local mis à jour.

## 15 décembre 2026 — Rôle affiché dans SellFlow

- Le menu Profil affiche le rôle de l’espace actif sous le nom du compte. La navigation des boutiques et de Mes commandes identifie l’espace client pour les utilisateurs connectés.
- ESLint, TypeScript, les 47 tests Vitest et le build Docker passent. La recette Edge isolée vérifie les libellés Commerçant, Administrateur, Livreur et Espace client.

## 15 décembre 2026 — Envoi des invitations Livreur

- Le serveur web en cours d’exécution utilisait Gmail, tandis que les commandes Compose ponctuelles utilisaient Mailpit. La configuration Gmail a été rendue persistante dans le fichier local ignoré par Git. Le serveur web a été reconstruit et redémarré.
- Les invitations indiquent le rôle et, pour le fonctionnement sur localhost, l’ordinateur à utiliser. SellFlow distingue l’acceptation SMTP de la réception et journalise la référence SMTP sans inclure le code d’invitation. Gmail a accepté le nouvel envoi de test. Une recherche dans le compte destinataire n’a pas encore retrouvé le message.
- ESLint, TypeScript, les 47 tests Vitest, le build Docker et le scénario Edge d’inscription et d’invitation passent. Sur la base isolée, le compte inscrit comme client est devenu livreur après avoir accepté l’invitation reçue dans Mailpit.

## 14 décembre 2026 — Recette de la vitrine au reversement

- Une même commande vitrine de 249 MAD a reçu sa demande de confirmation dans Mailpit. Le client a validé le lien. Le vendeur a affecté le colis, le livreur a partagé une position émulée dans Edge avant de déclarer le colis livré, et le vendeur a enregistré l’encaissement puis deux reversements de 100 et 149 MAD. Le solde final est de 0 MAD. Le client ne voit qu’une position approximative pendant le partage, et un compte tiers ne peut pas lire le suivi.
- ESLint, TypeScript et les 47 tests Vitest passent. Les 23 tests Edge applicables passent sur les deux exécutions, dont les huit relancés après une interruption réseau et l’expiration de sessions de recette. Le test d’administration couvre aussi le champ d’autorisation de vitrine. Le test des webhooks de fournisseurs en mode connecté est exclu de cette recette.
- L’utilisateur a confirmé avoir reçu le code sur un nouveau Gmail et s’être connecté par e-mail et mot de passe. La base locale contient un compte vérifié avec mot de passe et aucun livreur actif. Le GPS d’un téléphone physique et les prestataires externes connectés restent à vérifier. Les tests automatisés ont utilisé une base isolée, Mailpit et des tuiles de carte de test.

## 14 décembre 2026 — Inscription par e-mail et validation des vitrines

- SellFlow propose l’inscription par e-mail avec profil Client, Vendeur ou Livreur, mot de passe haché et code de vérification. Google et les sessions PostgreSQL existantes restent pris en charge. Les nouveaux vendeurs préparent leur catalogue en privé avant validation de la publication par un administrateur. Les livreurs accèdent à une équipe après acceptation d’une invitation à leur adresse vérifiée.
- TypeScript, ESLint, 47 tests Vitest, le build Docker et la comparaison entre les migrations et Prisma passent. Quatre tests Edge passent sur une base isolée avec Mailpit. Ils couvrent le code invalide et son rejet après usage, la déconnexion et la reconnexion, le refus de publication, l’approbation par un administrateur de recette et l’invitation livreur.
- La sauvegarde a été vérifiée, les 19 migrations sont appliquées et le formulaire d’inscription répond sur le port 3000. Il reste à désigner le compte Google qui exercera l’administration de la plateforme locale et à tester la réception du code dans Gmail en conditions réelles.

## 14 décembre 2026 — Position du livreur et suivi client

- Le livreur peut partager sa position depuis un colis interne **En transit**. PostgreSQL conserve le dernier point du partage et son heure. La fiche vendeur affiche le point précis et le client authentifié voit un point arrondi et les étapes de sa commande vitrine. Le serveur vérifie l’affectation et le propriétaire de la commande. L’arrêt, la réaffectation ou la fin du transit retirent le point. La lecture masque aussi une position ancienne de 90 secondes.
- `npm.cmd run lint`, `npm.cmd run typecheck`, les 47 tests Vitest, le build Docker et `prisma migrate diff` passent. Trois tests Playwright dans Edge vérifient le GPS émulé, les permissions et le retrait du point, ainsi que les parcours livreur et vitrine. Les tuiles cartographiques sont interceptées dans la recette automatisée.
- La base locale a été sauvegardée puis mise à jour. Les 18 migrations sont appliquées, les services répondent sur le port 3000 et Mes commandes demande une connexion. Les étapes de répétition figurent dans le [guide des livraisons](docs/livraisons.md#position-pendant-le-trajet).

## 14 décembre 2026 — Rôle Livreur

- Les invitations et la gestion d’équipe acceptent le rôle Livreur. Le commerçant affecte ou réaffecte un colis interne depuis sa fiche. La page Mes livraisons affiche les colis affectés au membre connecté et permet de déclarer En transit, Livrée ou Échec avec un motif. Le serveur vérifie le rôle actif et l’affectation à chaque changement. L’historique attribue les affectations et les changements de statut, et le montant COD reste visible pour les colis en cours.
- `npm.cmd run lint`, `npm.cmd run typecheck` et les 47 tests Vitest passent. Le build Docker et `prisma migrate diff` passent. Trois tests Playwright dans Edge couvrent le parcours Livreur à 390 px, l’expédition manuelle et les finances. La recette isolée vérifie l’invitation avec Mailpit, l’accès par affectation, la réaffectation, la désactivation d’un membre et l’inscription du statut Livrée dans la fiche vendeur.
- La migration additive conserve les expéditions existantes et leur association au transporteur. Une sauvegarde de la base locale a été vérifiée avant l’application. La version tourne sur le port 3000, les 17 migrations sont appliquées et la route Livreur demande une connexion. Le suivi de cette étape repose sur les statuts déclarés par le livreur.

## 8 décembre 2026 — Catalogue dans les commandes manuelles

- Le formulaire Nouvelle commande propose les produits disponibles de la boutique sélectionnée. Il renseigne leur nom et prix et calcule le montant COD à partir des quantités. La saisie libre et la modification du montant COD restent possibles. Le serveur contrôle la disponibilité et le prix du produit sélectionné avant d’enregistrer la commande.
- `npm.cmd run lint`, `npm.cmd run typecheck`, les 47 tests Vitest, le build Docker et `npm.cmd run test:e2e -- tests/e2e/orders.spec.ts --workers=1` passent. Le parcours Edge avec PostgreSQL et Mailpit vérifie le changement de catalogue, le mélange d’un produit du catalogue et d’une ligne libre, le total, la persistance et le rejet d’un prix obsolète ou d’un produit d’une autre boutique.

## 8 décembre 2026 — Logos des trois boutiques

- Trois symboles originaux ont été générés avec ImageGen en carré, avec fond transparent et aplats lisibles en petit. Les prompts décrivent des sommets vert forêt avec un sentier et un accent ocre pour Atlas Évasion, une rosace zellij cobalt et terre cuite pour Atelier Zellij et des feuilles superposées bleu nuit et sauge pour Maison Papyrus.
- Les fichiers WebP sont conservés dans `public/logos`. Les trois logos ont été associés aux boutiques locales et vérifiés dans Edge à 390 et 1 440 px. Chaque vitrine affiche son logo et ses quatre photos de produits.

## 8 décembre 2026 — Logo de la vitrine

- Le logo enregistré dans le profil de la boutique apparaît en haut de sa vitrine. Les fichiers téléversés sont servis depuis SellFlow lorsque la boutique est active et sa vitrine publiée. Les liens d’image configurés dans le profil sont utilisés directement.
- ESLint, TypeScript, 47 tests Vitest, le build Docker et deux parcours Edge passent. Un visiteur anonyme voit le logo téléversé puis son remplacement par un lien. Le parcours de commande et les photos produits ont été revérifiés. La version est en service sur le port 3000.

## 8 décembre 2026 — Téléversement des photos produit

- Le formulaire produit accepte un fichier JPEG, PNG ou WebP et présente un aperçu avant enregistrement. Le navigateur réduit la taille de la photo, PostgreSQL conserve le fichier et la vitrine le lit depuis SellFlow. Le lien HTTPS reste disponible. Une photo téléversée se consulte publiquement lorsque la vitrine est publiée et le produit disponible.
- ESLint, TypeScript, 47 tests Vitest, le build Docker et deux parcours Edge passent. La recette couvre le choix d’un fichier, la publication, le cloisonnement des aperçus et le parcours de commande, ainsi que le téléversement du logo existant. La migration `20261208144000_product_photo_uploads` est appliquée au SellFlow local.

## 8 décembre 2026 — Photos du catalogue

- Les commerçants peuvent associer un lien HTTPS à un produit. Les vitrines affichent la photo dans la fiche produit. Les douze produits fictifs d’Atlas Évasion, Atelier Zellij et Maison Papyrus utilisent des fichiers WebP locaux dans `public/catalogue`.
- Les fichiers ont été générés avec ImageGen à partir d’un prompt commun de photographie produit photoréaliste, en cadrage paysage 4:3, avec sujet centré, lumière diffuse et sans marque, texte ou filigrane. Les fonds sont en pierre pour Atlas Évasion, en plâtre clair pour Atelier Zellij et gris-vert pour Maison Papyrus. Chaque prompt décrit le produit, sa matière, sa couleur et sa présentation.
- ESLint, TypeScript, 47 tests Vitest et le test Edge de commande passent. Le test vérifie aussi l’ajout d’une photo par le vendeur, son affichage et la validation du lien. La migration a été appliquée en local. Les douze photos se chargent dans Edge à 390 et 1 440 px.

## 8 décembre 2026 — Design des boutons

- Les boutons principaux, secondaires, Google et les commandes à icône partagent des dimensions et un espacement cohérents, avec un focus clavier visible et des couleurs adaptées aux deux thèmes. Le tableau de bord distingue la navigation de l’export CSV et présente les actions pleine largeur sur mobile.
- ESLint, TypeScript, les 47 tests Vitest, le build Docker et cinq parcours Edge réussissent. Les essais visuels à 390 et 1 440 px vérifient le rendu clair et sombre, l’espacement, la taille des cibles, le focus et le téléchargement CSV. Le style actualisé est servi sur le port 3000.

## 8 décembre 2026 — Reporting BI vendeur

- Le tableau de bord compare les commandes reçues et le chiffre d’affaires livré à la période précédente de même durée. Il affiche les sources et les dix produits les plus commandés par boutique, avec quantités livrées et valeur des articles. Le CSV quotidien reprend la boutique et la période sélectionnées.
- La base locale contient 83 commandes fictives référencées `SIM-BI-` dans Atlas Évasion, Atelier Zellij et Maison Papyrus. Les états de confirmation et de livraison, deux transporteurs fictifs et les reversements partiels ou complets alimentent les graphiques. Aucun job ni e-mail n’a été déclenché pour ces commandes.
- Les 47 tests Vitest, deux parcours Edge de pilotage et de commande, ESLint, TypeScript et le build Docker passent. Le test de pilotage vérifie les agrégats PostgreSQL, les droits d’accès, les graphiques, le changement de période et les valeurs du CSV. Le reporting utilise les données de la base locale.

## 8 décembre 2026 — Vitrine et commande client

- Les commerçants ajoutent et modifient les produits dans la configuration d’une boutique, puis publient la vitrine. Les boutiques existantes commencent avec une vitrine privée. La connexion Google propose un accès client et un accès vendeur. Les contrôles d’administration et les droits des agents restent rattachés à leur périmètre.
- Le client commande avec l’adresse vérifiée de son compte Google. Les prix sont vérifiés côté serveur. La commande COD et l’intention d’envoi sont enregistrées dans la même transaction. Une soumission rejouée retrouve la même référence. Le worker envoie l’e-mail contenant la boutique, la référence et le lien de confirmation en deux étapes.
- Les 46 tests Vitest, quatre tests Playwright dans Edge, ESLint, TypeScript, la validation Prisma et le build Docker réussissent. La recette Mailpit couvre un seul e-mail après rejeu, le passage à l’état Confirmée, les accès vendeur et la dépublication. La base migrée de recette concorde avec le modèle Prisma.
- La migration `20261208130000_storefront` est appliquée à la base locale existante. La connexion, l’annuaire et le diagnostic PostgreSQL, Redis et SMTP répondent sur le port 3000. La livraison de l’e-mail de vitrine via Gmail et le déploiement public restent à vérifier.

## 7 décembre 2026 — Préparation de l’envoi e-mail réel

- Le web et le worker acceptent un relais SMTP avec authentification chiffrée et une adresse d’expédition commune. Des adresses dédiées restent configurables par type de message. Compose utilise Mailpit par défaut.
- `npm.cmd test` réussit ses 43 tests, dont six sur la configuration SMTP. `npm.cmd run lint`, `npm.cmd run typecheck` et `git diff --check` passent. La configuration Compose vérifie les valeurs par défaut et la propagation des paramètres d’un relais fictif et de l’origine publique vers le worker.
- Le corps des e-mails de confirmation contient le nom de la boutique de la commande et sa référence, y compris avec un modèle personnalisé. Les trois cas de modèle testés portent la suite Vitest à 46 tests réussis. ESLint, TypeScript et `git diff --check` passent également.
- L’authentification Gmail en TLS a réussi depuis Docker. Le web et le worker ont démarré avec le fichier d’environnement privé, en dehors du dépôt. `/api/health` confirme PostgreSQL, Redis et SMTP. Une commande fictive créée dans SellFlow a déclenché un e-mail reçu dans Gmail avec le nom de la boutique, la référence et le lien de confirmation. Le destinataire a confirmé via ce lien sur le même PC. PostgreSQL indique `CONFIRMED` pour cette commande et `SENT` pour son e-mail. Un second e-mail de test a été reçu avec une URL HTTPS temporaire. Le lien a affiché la bonne commande fictive depuis Internet. Le proxy a refusé les routes privées et les jetons étrangers à cette commande. Un autre e-mail envoyé à une adresse distincte est arrivé dans le dossier Spam de Gmail, malgré des résultats SPF, DKIM et DMARC positifs. Le destinataire a validé la commande de test depuis son téléphone en utilisant le lien HTTPS. PostgreSQL a enregistré la confirmation côté client et la consommation du jeton. Les étapes figurent dans le [guide des confirmations](docs/confirmation.md#envoi-e-mail-réel).

## 4 décembre 2026 — Intégrations avancées, prompt 16

- Shopify importe les nouvelles commandes COD en MAD via Admin GraphQL. Les webhooks Shopify, WhatsApp et transporteur vérifient le corps signé et persistent les événements avant l’accusé de réception. Les rejeux testés n’ajoutent qu’une intention par événement.
- WhatsApp utilise les modèles approuvés dans le mode connecté et permet en simulation de parcourir le lien client en deux étapes. Le transporteur intégré crée un colis unique, réutilise la référence client en cas de reprise et ignore les événements obsolètes. Le mode désactivé reste la valeur d’installation par défaut.
- Les deux migrations d’intégration portent le schéma à 13 migrations. Sur une stack de recette isolée, la mise à niveau depuis la V1 a conservé six commandes et deux reversements fictifs. Le build Docker, ESLint, TypeScript, 37 tests Vitest, 16 tests Playwright V1, trois parcours V2 simulés et la recette des webhooks signés avec des clés fictives ont réussi. L’intégrité PostgreSQL et la reprise Redis ont aussi été vérifiées.
- Commandes de recette principales. `docker compose up -d --build --wait`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` et `npm.cmd run test:e2e -- tests/e2e/integrations.spec.ts --grep simulat --workers=1`. Les comptes Shopify et Meta ainsi que le contrat du transporteur restent à valider avec chaque fournisseur sur un environnement de test.

[Guide des intégrations V2](docs/integrations.md)

## 3 décembre 2026 — Documentation et soutenance, prompt 15

- Le [README](README.md) décrit l’installation Windows, l’environnement, les migrations, le seed, le démarrage et les tests. Vérification réussie sur un clone local propre avec une stack Docker isolée, les 11 migrations, la route de santé, Mailpit et le diagnostic du worker.
- Le seed, la persistance après arrêt et la [sauvegarde-restauration](docs/sauvegarde-restauration.md) ont été vérifiés sur données fictives. Les six commandes, deux reversements et 11 migrations de la source ont été retrouvés dans une base restaurée séparée.
- Six tests navigateur ciblés réussis avec des sessions jetables. Le parcours couvre notamment la confirmation et les écritures de 249, 100 et 149 MAD. Les onze diagrammes UML en français ont été rendus en SVG.
- Le guide de démo déroule la soutenance en dix minutes. Les questions du jury et l’audit V1 indiquent les résultats vérifiés et les limites de la V1.

[Démo](DEMO_GUIDE.md) · [Questions du jury](PRESENTATION_QA.md) · [PlantUML](docs/uml/README.md) · [Audit V1](FINAL_AUDIT.md)

## 3 décembre 2026 — Recette V1 et corrections, prompt 14

- Connexion Google réelle et scénario Batistar vérifiés. La commande de 249 MAD a été confirmée, livrée, encaissée et totalement reversée. La seconde commande a été annulée depuis le lien client.
- La nouvelle migration partage le contrôle de complétude des expéditions entre la vue utilisée par Livraisons et la fonction PostgreSQL. Les 11 migrations, les 28 tests Vitest, les 16 tests Playwright, le build, ESLint, TypeScript, l’intégrité PostgreSQL et la reprise Redis ont réussi.
- Le test HTTP sur 10 000 commandes et 20 sessions obtient 400 succès sur 400 sous 2 s, avec un p95 global de 0,382 s. Le p95 de Livraisons est passé de 5,109 s à 0,318 s.
- Next.js 16 et React 19 sont en place. Les audits npm complet et de production donnent zéro alerte. La redirection Google et le tableau de bord Batistar sont vérifiés après la migration. Le prompt 14 est validé en local.

[Audit V1](FINAL_AUDIT.md) · [Rapport de tests](TEST_REPORT.md)

## 3 décembre 2026 — Refonte de l’interface

- Nouvelle page d’accueil et identité bleu nuit, blanc et émeraude. Navigation par rôle, barre latérale rétractable, menu mobile, recherche contextuelle, notifications et menu de profil. Thèmes clair et sombre persistants, avec préférence système au premier accès.
- Styles et composants partagés pour les tableaux, formulaires, badges, KPI, confirmations et squelettes. Écrans d’accès refusé et de page introuvable. Les composants communs disposent d’un catalogue français et respectent la réduction des mouvements demandée par le système.
- Vérifications réussies avec `docker compose up --build --no-deps --wait web`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (28 tests) et Playwright (12 parcours métier et 4 tests d’interface). La recette a parcouru 28 routes à chacune des largeurs 360, 768 et 1 440 px. Les contrôles Axe A/AA sur ordinateur, la navigation au clavier, la recherche, les thèmes, le focus des dialogues et le chargement de l’image ont passé.

[Guide de l’interface et recette](docs/interface.md)

## 3 décembre 2026 — F9 et F10, notifications, journal et administration

- Centre privé et compteur de non-lues par commerçant. Lecture individuelle ou groupée. Les notifications couvrent la confirmation, l’annulation, la clôture sans réponse et les envois en échec ou incertains.
- Journal filtrable par boutique, période, état et canal. Destinataires et références fournisseur masqués, erreurs filtrées. Un renvoi conserve la trace initiale et possède une intention unique. Le risque de doublon doit être confirmé lorsque le client a pu recevoir le message.
- Administration avec recherche, filtre et statistiques globales des espaces. Les protections serveur séparent l’administration des commandes et clients. Le report des tâches pendant une suspension et leur reprise après réactivation ont été vérifiés.
- Migration `20261204010000_message_resends` appliquée, `db:status` à jour. ESLint, TypeScript, 28 tests Vitest, 12 tests Playwright et `tests/automation-recovery.ps1` réussis. La recette a vérifié le masquage, les rôles, le périmètre du destinataire, les renvois concurrents, un renvoi via Mailpit et l’absence de renvoi automatique après un résultat incertain.

[Guide des notifications et de l’administration](docs/notifications-administration.md)

## 3 décembre 2026 — F8, tableau de bord décisionnel

- Le tableau de bord commerçant affiche 12 KPI cliquables et 10 visualisations Recharts. Les filtres couvrent la boutique, aujourd’hui, 7 jours, 30 jours et une période personnalisée.
- PostgreSQL agrège les commandes reçues dans la période selon les dates civiles Europe/Paris et leur état à la consultation. Les liens reprennent les mêmes critères dans les listes de commandes ou de finances. Les taux sans dénominateur affichent **Non applicable**.
- Les tendances quotidiennes, le funnel et les comparaisons des boutiques, des transporteurs, des villes, des agents et des flux COD utilisent des définitions et des dénominateurs documentés.
- `docker compose up --build --wait`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (26 tests) et `npm.cmd run test:e2e -- --workers=3` (11 tests) réussis. La recette a vérifié l’exclusion d’une commande reçue avant la période mais livrée pendant celle-ci, les douze listes, l’affichage des graphiques, les autorisations et l’état vide.

[Définitions et guide du tableau de bord](docs/tableau-de-bord.md)

## 3 décembre 2026 — F7, encaissements et reversements COD

- Espace **Finances** réservé aux commerçants actifs, avec les montants attendus, encaissés, reversés et le solde. Filtres par référence, boutique, statut et période de création. Indicateurs, tableau et CSV respectent les mêmes filtres. Chaque commande affiche son historique de reversements.
- Encaissement après livraison et reversements partiels ou complets en MAD. Les services verrouillent la commande et journalisent les écritures dans la transaction. Les contraintes et déclencheurs PostgreSQL existants assurent l’unicité de la référence par entreprise, le contrôle du solde et le calcul du statut. Aucune migration supplémentaire n’a été nécessaire.
- La recette a vérifié 249 MAD encaissés, 100 MAD reversés avec 149 MAD restants, puis un solde de 0 MAD. Les rejets des valeurs nulles, négatives ou excessives, les doublons, la concurrence, les accès hors périmètre, l’historique et le CSV ont été testés.
- Vérifications réussies avec `docker compose up --build --wait`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (22 tests) et `npm.cmd run test:e2e -- --workers=3` (10 tests Playwright sur données fictives).

[Guide financier](docs/finances.md)

## 3 décembre 2026 — F6, préparation et suivi manuel des livraisons

- Page **Prêtes à expédier** avec copie des coordonnées et du montant COD, export CSV individuel ou par sélection, et accès à la fiche de préparation. Les commandes confirmées et complètes apparaissent dès la confirmation, même si le worker est arrêté.
- Transporteur actif de la boutique, numéro de suivi et date d’expédition enregistrés dans la même transaction que le passage à **Expédiée**. Le lien ouvre le site configuré. Les mises à jour restent manuelles.
- Les transitions sont contrôlées côté serveur et inscrites dans l’historique. Un état final exige une correction explicite avec motif. Un colis existant reste attaché à la commande et une collecte COD enregistrée verrouille la correction.
- Migration `20261203230000_shipping_eligibility` appliquée et `db:status` à jour. ESLint, TypeScript, 19 tests Vitest et 9 scénarios Playwright réussis. La recette livraison a vérifié la copie, les deux exports, les refus d’accès, les commandes incomplètes, l’expédition concurrente, le lien, la date et l’audit d’une correction finale.
- Recette ciblée rejouée sur la stack locale avec `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` et `npm.cmd run test:e2e -- tests/e2e/shipping.spec.ts tests/e2e/smoke.spec.ts --workers=2`. Les 19 tests unitaires et les 3 tests Playwright ciblés passent. Les commandes fictives de recette ont été supprimées.

[Guide de préparation et de suivi](docs/livraisons.md)

## 3 décembre 2026 — F5, automatisations et reprise des tâches

- Règles par boutique avec activation, délais et canaux. Valeurs initiales de 24 h pour la relance et 48 h pour l’affectation depuis le premier envoi. Mode de démonstration à délais courts dans l’interface.
- Les événements de commande créent leurs intentions et exécutions dans la même transaction PostgreSQL. Le worker Node.js réconcilie ces intentions avec Bull 4 et Redis à l’aide de l’identifiant stable du job. Les baux expirés sont récupérés. Les règles et états courants sont revérifiés.
- Envoi initial, relance unique, affectation à un agent actif, clôture téléphonique, notifications de confirmation et d’annulation, liste **Prêtes à expédier** et remerciement optionnel après livraison. Déclencheur de livraison vérifié via le service métier. Les écrans d’expédition restent prévus dans F6.
- Tentatives bornées avec attente exponentielle et supervision par boutique. Un résultat d’envoi incertain reste consultable et ne déclenche pas de renvoi automatique. Les tâches d’attente sont annulées quand une décision est enregistrée.
- Migration `20261203220000_automation_dispatch` appliquée. ESLint, TypeScript, 15 tests Vitest et 8 tests Playwright réussis. La recette Docker a tué le worker, redémarré Redis, supprimé un job fictif et vérifié sa republication, une intention non publiée, un bail abandonné, la suspension et l’absence de renvoi incertain. Quatre prises de bail concurrentes ont produit un seul détenteur. Les données de recette ont été supprimées.
- Recette rejouée après F6. Le parcours Playwright vérifie le journal du contrôle de préparation puis expédie via l’API. Deux mises à jour concurrentes vers **Livrée** donnent une seule transition et un seul remerciement. Le démarrage de Docker Desktop a rétabli l’accès au moteur local.
- Vérifications réussies après reconstruction de la stack avec `docker compose up --build --wait` : `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (19 tests), `tests/automation-recovery.ps1` et les quatre tests Playwright ciblant l’automatisation, la livraison et la santé de l’application. Les fixtures ont été nettoyées.

[Configuration et script de recette](docs/automatisations.md)

## 3 décembre 2026 — F4, confirmation par e-mail et SMS

- Dans la fiche commande, le commerçant peut demander un lien via les canaux de sa boutique. Le worker traite une intention PostgreSQL avec Bull et journalise le résultat par canal. Le SMS simulé est consultable depuis le journal par le commerçant autorisé pendant au plus 30 minutes.
- Les jetons aléatoires de 32 octets sont stockés sous forme d’empreinte SHA-256, avec échéance par défaut de 72 heures. Le GET charge la page sans modifier la commande. Le choix produit une preuve temporaire. Le second POST valide la décision et l’historique dans une transaction PostgreSQL. Un lien utilisé affiche le résultat seul.
- Limitation à 24 requêtes par jeton et 180 par source et par minute. La migration `20261203210000_public_confirmation` est appliquée et Prisma confirme la concordance du schéma.
- ESLint, TypeScript, 12 tests Vitest et 7 tests Playwright passent. La recette a confirmé une commande depuis Mailpit et annulé une autre depuis le SMS simulé. Elle a vérifié les doubles clics, les liens expirés, le refus d’origine externe et la limitation de débit. PostgreSQL confirme une seule consommation par commande, les empreintes et le délai de 72 heures. Les données de recette ont été supprimées.
- Le déclenchement actuel part de la fiche commande. Le déclenchement automatique et les relances planifiées sont prévus dans F5.

[Guide et recette de confirmation](docs/confirmation.md)

## 3 décembre 2026 — F3, commandes COD

- La saisie et la modification partagent la validation des coordonnées, des lignes et des montants décimaux. La référence interne est générée. La référence externe est unique par boutique. Chaque création, modification et affectation est tracée.
- La liste des commandes propose recherche, pagination, tri, filtres par boutique, agent, période Europe/Paris et trois statuts. Le commerçant dispose de l’affectation individuelle et groupée. L’agent retrouve uniquement ses commandes affectées.
- Les lots CSV enregistrent le numéro et le résultat de chaque ligne. Le rejeu retrouve un lot identique et une reprise de lot préserve les lignes acceptées. La concurrence sur une référence est couverte par les verrous et l’unicité PostgreSQL.
- Migration `20261203200000_cod_order_integrity` appliquée pour protéger les montants et lignes après expédition. Les décisions téléphoniques utilisent un service de transition avec verrouillage et historique. Le statut de livraison évolue dans un service séparé. Le COD reste dérivé des écritures.
- ESLint, TypeScript, Docker Compose, 10 tests Vitest et 6 tests Playwright réussis. La recette COD a validé la saisie mobile, les permissions, l’affectation atomique, le blocage après expédition, la pagination et les courses de décision et d’import. Les données de recette ont été supprimées.
- L’envoi automatique des demandes de confirmation et la création opérationnelle d’expéditions restent planifiés dans F4/F5 et F6.

[Guide des commandes et imports CSV](docs/commandes-cod.md)

## 3 décembre 2026 — F2, entreprises, boutiques et équipes

- Le lien **Gérer l’entreprise** ouvre les formulaires de profil, de boutiques, d’équipe et d’invitations. Une entreprise peut gérer plusieurs boutiques avec coordonnées, logo, transporteurs et réglages SMS/e-mail. Les modèles par canal et usage valident les variables et le lien de confirmation.
- Les invitations existantes sont intégrées à la gestion d’équipe. Le commerçant peut révoquer une invitation en attente, modifier les rôles et désactiver ou réactiver un membre. Les changements d’accès sont sérialisés au niveau de l’entreprise. L’adhésion du commerçant connecté est protégée.
- Migration `20261202210000_company_management` appliquée. Le déclencheur PostgreSQL refuse les nouvelles commandes d’une boutique désactivée. Une recette directe a vérifié que les deux commandes existantes étaient conservées et qu’une nouvelle insertion était refusée.
- ESLint, TypeScript, la compilation et le démarrage Compose, quatre tests Vitest et cinq tests Playwright réussis. La recette navigateur a utilisé une largeur de 390 px, vérifié l’absence de débordement et couvert les refus pour les visiteurs, les agents, l’administration et les accès inter-entreprises. Les fixtures PostgreSQL ont été supprimées.
- La configuration et les modèles sont persistés. L’envoi des messages de confirmation des commandes relève de F4/F5.

[Guide de gestion](docs/gestion-entreprise.md)

## 2 décembre 2026 — Authentification et accès

- NextAuth v4 avec Google, compte lié à l’identité Google vérifiée, sessions PostgreSQL et déconnexion avec révocation. Le secret local NextAuth et le mot de passe du rôle d’identité ont été générés dans `.env`.
- Première entreprise créée atomiquement avec son adhésion commerçante. Invitation e-mail avec empreinte, expiration de 72 heures et acceptation liée à l’adresse vérifiée du destinataire.
- Contrôles serveur sur les pages privées et les API métier. Le rôle PostgreSQL `sellflow_auth` est distinct du rôle locataire. La migration des accès a été appliquée. L’administrateur gère le registre et les suspensions. Les routes de commandes restreignent les agents à leurs dossiers affectés.
- ESLint, TypeScript, la compilation Compose et quatre tests Vitest passent. Les quatre tests Playwright passent, dont les redirections par rôle, l’accès anonyme et inter-entreprises, les commandes affectées, l’invitation Mailpit, la suspension et la révocation de session. Les fixtures PostgreSQL ont été supprimées après recette.
- Le test de l’adaptateur avec le rôle PostgreSQL restreint confirme la création d’identité, l’association Google, la création, la prolongation et la suppression d’une session, ainsi que le refus de lire les commandes ou de modifier le marqueur administrateur. La connexion Google réelle reste à essayer après configuration des identifiants OAuth.

[Configuration Google OAuth et recette](docs/authentification.md)

## 2 décembre 2026 — Modèle PostgreSQL et migrations

- 23 modèles Prisma pour F1 à F10, dont trois dimensions d’état indépendantes, montants MAD en `Decimal(14,2)` et intentions durables dans `BackgroundJob`.
- Trois migrations appliquées sur `sellflow`, statut Prisma à jour. Compose exécute le service ponctuel `db` avant le web et le worker. Le rôle applicatif utilise le contexte transactionnel et les politiques PostgreSQL par entreprise.
- Seed rejoué avec 2 entreprises, 6 commandes et 1 intention durable. La commande de 249 MAD est reversée intégralement. Celle de 179,90 MAD a reçu 100 MAD.
- La recette sur une base PostgreSQL distincte passe avec le rôle applicatif. Elle couvre les accès hors périmètre, la suspension, les clés étrangères composées, les doublons de référence et de job, le blocage d’une expédition avant confirmation et deux reversements simultanés. Un seul reversement concurrent est accepté. Le versement du solde fait passer le COD à `PAID_OUT`.
- Le traitement de reprise Redis, les parcours d’identité et les autorisations par rôle restent à implémenter dans leurs phases métier.
- ESLint, TypeScript, Vitest (2 tests), la compilation Compose et Playwright (2 tests) passent. Le web et le worker sont en bonne santé après le passage au compte applicatif restreint. La tâche Bull de diagnostic réussit. La base de recette jetable a été supprimée après vérification.

Le [guide de la base de données et diagramme ERD](docs/base-de-donnees.md) décrit le schéma et la procédure de recette.

## 2 décembre 2026 — Initialisation du socle

Projet initialisé dans `grow` avec Git sur `main`, Next.js 14, React 18, TypeScript, Tailwind CSS 3, ESLint, Prisma 5, NextAuth v4, Bull 4, un worker et les configurations Vitest et Playwright. La base applicative extérieure est restée intacte. Le socle prépare la configuration Google OAuth. Les comptes, boutiques, équipes, migrations métier et fixtures restent à implémenter.

### Environnement et contrôles

- Hôte Windows PowerShell avec Node.js 26.5.1, npm 11.17.0, Git 2.55.0, Docker Engine 29.6.2, Compose 5.3.1 et Docker Desktop en mode Linux sur WSL 2. Les images applicatives utilisent Node.js 22.
- Le bac à sable bloquait l’accès au moteur Docker, le téléchargement npm et la résolution de chemins par esbuild. Les vérifications concernées ont été relancées avec autorisation.
- `docker compose config --quiet` valide la configuration. PostgreSQL, Redis et Mailpit ont démarré avec des contrôles de santé positifs. `SELECT 1` retourne 1, Redis confirme `appendonly=yes` et `maxmemory-policy=noeviction`, Mailpit renvoie HTTP 200 sur `/readyz`.
- `npm.cmd test` réussit ses deux tests Vitest. `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run db:validate` et `npm.cmd run build` passent. L’image Next.js compile également sous Linux avec Node.js 22.
- `docker compose up --build --wait --wait-timeout 180` se termine avec les cinq services en bonne santé. `/api/health` confirme les trois connexions. Le diagnostic `docker compose exec -T worker node --import tsx worker/check.ts` soumet et exécute une tâche Bull avec vérification de PostgreSQL et du SMTP. Un message fictif envoyé depuis le worker est visible dans Mailpit.
- Les deux tests Playwright passent sur Chrome sous Windows contre les conteneurs Compose. Les cinq services restent démarrés.
- `npm audit` signale 13 alertes de dépendances, dont 3 critiques. Les corrections proposées changent de version majeure. La stack imposée est conservée pour le socle local.

Les commandes PowerShell de démarrage, de vérification et d’arrêt figurent dans le [guide de développement](docs/developpement.md).

## 2 décembre 2026 — Phase 0, cadrage

Six documents de cadrage livrés dans `grow`. Le cahier des charges fonctionnel et le rapport de PFA ont été retrouvés dans Téléchargements. Les versions V1 et V2 suivent le cahier des charges fonctionnel. Les séquences Shopify, WhatsApp et transporteur du rapport sont référencées comme conception V2.

Le dossier de travail était vide à l’ouverture. Une base SellFlow distincte a été repérée dans `C:/Saas-gestion-automatisation-master` et consultée. Son manifeste déclare les principales dépendances imposées. Son code comporte des éléments Google OAuth, Shopify, analytics, Bull et Stripe. Le socle COD complet et son déploiement restent à établir dans le dossier de travail. La phase n’a modifié aucun code applicatif.

## Vérifications

| Contrôle | Résultat |
| --- | --- |
| Inventaire documentaire | PDF fonctionnel de 13 pages et chapitre d’architecture du rapport identifiés. Deux copies du PDF fonctionnel sont identiques. |
| Vitest sur la base externe | Premier lancement bloqué par des permissions sur les écritures temporaires et de cache. Reprise avec répertoire temporaire accessible et `npm test -- --run --no-cache --maxWorkers=2 --minWorkers=1`. La suite `tests/analytics.test.ts` échoue au chargement de `@jest/globals`. Zéro test exécuté. |
| Playwright sur la base externe | `playwright test --list` recense 10 scénarios liés à la tarification et à la facturation. La commande vérifie la collecte des scénarios. Leur exécution navigateur reste à faire. |
| Recette V1 | À faire. Aucun module V1 déclaré opérationnel. |

## Phase suivante

Rattacher la base applicative au dossier de travail, corriger la configuration ou les imports de la suite analytics, établir une référence de tests, puis livrer Compose, les migrations et le socle d’accès. Les décisions ouvertes sur les liens simulés, le CSV, l’affectation et les indicateurs figurent dans [ARCHITECTURE.md](ARCHITECTURE.md).

### Contrôle sur PC — catalogue et préparation du flux

- GET local 200 pour la santé, la liste, les 3 vitrines et les 12 images WebP. Chaque boutique publiée a 4 articles actifs avec prix et description. Les coordonnées restent des exemples, le stock physique est à confirmer. Batistar est hors vitrine.
- Atlas Évasion, commande finissant par 14DD259E, une gourde à 159 MAD, compte client lié, confirmée et éligible à l’expédition selon sellflow_shipping_details_valid. Le dossier de 338 MAD ne possède pas de compte client lié. Rôles vendeur et livreur actifs.
- Suite sur localhost PC avec localisation du navigateur sans émulation. Aucun nouvel achat, envoi de mail, changement de statut, encaissement ou reversement lors de ce contrôle. Attendre la sélection de la commande et les événements réels.

### Navigation client et livreur
- L’en-tête des vitrines, commandes personnelles et suivi propose un accès direct par entreprise livreur active. Test dans la session locale depuis Mes commandes vers Mes livraisons Atlas Évasion réussi. ESLint ciblé, 47 tests Vitest et build Docker réussis. Web redéployé et sain.
Reprise commande B3BB9CC6 — 1 serviette Atlas Évasion à 89 MAD, Bouskoura. Créée via Edge normal client. Journal EMAIL SENT et statut PENDING des deux côtés. Gmail client à confirmer sur PC. Ne pas recréer. Vendeur navigateur Codex, livreur Edge InPrivate. Aucun envoi physique ni encaissement attesté.
Suite B3BB9CC6 — message Gmail retrouvé, référence et destinataire contrôlés, confirmation client en deux étapes. Expédition interne ATLAS-B3BB9CC6, affectation et transit via Edge InPrivate. Localisation du PC autorisée une fois, cartes vendeur et client vues, arrêt et disparition vérifiés. PostgreSQL CONFIRMED / IN_TRANSIT, coordonnées effacées, montant encaissé nul, aucun reversement. Interface finances verrouillée avant livraison. Attendre confirmation des faits de livraison, encaissement et remise avant saisie.
Prisma Studio local — lancer .\studio-local.ps1 depuis PowerShell avec Docker SellFlow actif. http://localhost:5555 sur boucle locale uniquement. Arrêt via docker stop sellflow-studio. Rôle sellflow_studio SELECT sur 27 vues filtrées, secrets masqués, données personnelles encore visibles. Moteur partagé PRISMA_QUERY_ENGINE_LIBRARY pour corriger erreur TLS. Health HTTP 200, 27 modèles lus via client et 4 commandes affichées dans Studio.
B3BB9CC6 — Test PFA autorisé sans argent réel. Livraison via commerçant, collecte 89 MAD et reversement unique PFA-COD-B3BB9CC6 validés via SellFlow. DELIVERED / PAID_OUT, solde nul. Archivé dans sellflow_archive.orders et politique restrictive exclude_pfa_b3bb9cc6 sur les 11 tables concernées. Consultation dédiée http://localhost:5556 via Studio-PFA89.ps1 et PFA89.prisma dans Documents/ChatGPT/PFA 2 (Docker sellflow-pfa89, vues pfa89). Ne pas ressaisir.
Tests PFA trois comptes : deux commandes client Atlas Évasion 89 MAD créées via Edge, CD6C3CE2 livraison prévue avec reversements 40 + 49, DA27EE24 échec puis retour. Toutes deux PENDING, EMAIL SENT. Ne pas recréer. Client bloqué sur livraisons vendeur et route livreur, vendeur bloqué sur livreur et administration. Vitest finance et auth-paths 5/5. En attente de Gmail client et Edge InPrivate livreur. Archiver ces deux essais après vérification.
CD6C3CE2 et DA27EE24 confirmées via leurs liens Gmail et expédiées via commerçant. CD6C3CE2 affectée au livreur, DA27EE24 volontairement non affectée pour contrôle de visibilité. Accès client à finances et détail vendeur refusés, suivi client inaccessible au vendeur. Encaissement bloqué avant livraison. Edge InPrivate visible mais capture de fenêtre impossible. Le retour après échec relève du vendeur selon lib/shipping.ts.
Tests PFA terminés via trois sessions. Livreur CD6C3CE2 transit et livré, partage PC relancé après permission, cartes vendeur et client puis GPS effacé. Vendeur collecte 89, reversements 40 puis 49, solde nul. DA27EE24 absent avant affectation, transit puis échec avec motif par livreur, retournée par vendeur, non encaissée. Contrôles UI et SELECT PostgreSQL réussis. Deux commandes archivées, politiques exclude_pfa_cd6c3ce2 et exclude_pfa_da27ee24. Ne pas recréer. Réception directe dans Gmail client à vérifier, liens reçus dans la boîte associée. Compte rendu et CSV dans PFA 2.
20/12 — Audit Docker. Local sellflow sur 3000 avec compose.override.yaml et sellflow-skydive-local. Démo distincte sellflow-tunnel-demo sur 3001 et tunnel Cloudflare laissés arrêtés, volume PostgreSQL indépendant, Mailpit. Contrôle TypeScript et ESLint ciblé réussis. SMTP inchangé. Courriel E2831EBE reçu en spam puis signalé légitime. Modèle par défaut de confirmation e-mail révisé, identifiant généré par Nodemailer, worker reconstruit. Vitest 49/49. Deuxième essai 3937F94F livré dans la boîte de réception du client depuis le compte SMTP SellFlow, lien ouvert sur le PC et référence vérifiée, sans valider ni expédier. Ne pas confondre les deux essais avec des ventes.

20/12 — Consolidation locale mobile. pg_dump -Fc restauré par pg_restore dans une base temporaire puis contrôlé (99 commandes, 7 utilisateurs, 30 reversements, 93 archives, 66 politiques). Sauvegarde dans %LOCALAPPDATA%\SellFlowBackups\20261220-153504 avec rôles sans mots de passe et ancien compose.override.yaml. Ancienne image active sellflow-skydive-local conservée. Suppression ciblée des 13 conteneurs arrêtés v2-test-0e5debeb, tunnel-demo et tunnel-public, volumes conservés. docker compose build web puis up -d --no-deps --wait web sur sellflow-web. Service db dédié aux migrations, npm run db:status à jour (20), compte web restreint. SMTP principal inchangé.
Vitest 49/49, lint, typecheck, git diff --check, Edge smoke 2/2 sur 3000. Recette isolée avec Mailpit sur 3197, Playwright driver-deliveries, finance, delivery-location, interface et storefront 8/8 après adaptation du test au canal EMAIL et aux montants visibles. Menu, panier à 360 px, filtres, navigation à 360/768/1440 px, confirmation, droits livreur, géolocalisation de test et reversements partiels. Pas de téléphone physique ni d’envoi Gmail pour cette recette. Projet jetable sellflow-check-153504 retiré après essais.

20/12 — Regroupement des évolutions locales sur finalisation-sellflow. Contrôles avant publication avec git diff --cached --check et Vitest. Les sauvegardes et paramètres privés restent hors dépôt.

21/12 — Livraison interne. Sauvegarde pg_dump avant nettoyage dans %LOCALAPPDATA%\SellFlowBackups\pre-final-9499349, empreinte contrôlée, pg_restore dans une base séparée, 99 commandes. Archivage des trois essais identifiés E2831EBE, 3937F94F et 36841C2B via sellflow_archive.orders et 11 politiques restrictives exclude_pfa_final949. Quatre tâches annulées, 96 archives et 3 commandes conservées visibles. Transporteur Atlas Évasion renommé Livraison interne.
Interface livreur avec compteurs, alerte de colis à prendre en charge et accusé de lecture dans la session de l’onglet. Chronologie client, état du partage et heures de mise à jour. Bon de livraison imprimable depuis le détail vendeur après expédition. Renvoi refusé en cas d’adresse manquante avant planification. Recette par e-mail sans dépendance SMS. Docker Compose build web, ESLint, TypeScript, Vitest 49/49, Playwright 18/18 en pile isolée avec Mailpit et GPS émulé, dont impression PDF A4 et tests mobile. Après conflit de port temporaire, web recréé avec le fichier de configuration principal et contrôlé sur 3000 (2/2, SMTP Gmail). Aucune ouverture de tunnel. GPS physique à valider.
21/12 — Essai sur les trois sessions locales après déploiement. E1B592F6, Atlas Évasion, 89 MAD, adresse de test sans livraison physique. Client Edge via Google, message reçu directement dans Inbox Gmail, confirmation validée en deux étapes. Commerçant dans Codex, expédition Livraison interne PFA-GPS-E1B592F6 et affectation. Alerte vérifiée dans Edge InPrivate côté livreur et chronologie Expédiée côté client. Reprendre cette commande sur téléphone sans en créer une autre. Pas de partage GPS ni d’encaissement sur cet essai à ce stade.

## 21 décembre 2026 — Suivi GPS sur iPhone et fiche vendeur
Essai réel via tunnel temporaire, commande E1B592F6 maintenue en transit. Deux cartes et heures synchronisées, relevés PostgreSQL successifs. Après déploiement, dernier point iPhone encore visible sur les deux comptes après plus de cinq minutes, signalé en pause. Safari fermé ne fournit aucun nouveau relevé. Après 90 s le point est ancien, après 15 min il est masqué et le fond de carte reste visible en transit. L’arrêt explicite efface le point. La fiche vendeur interroge le suivi toutes les 5 s au premier plan et recharge ses données si le statut change.
Contrôles réussis avec npm run lint, npm run typecheck, npm test (49), docker compose -f compose.yaml build web, up --no-deps --no-build --wait web, Playwright delivery-location.spec.ts en pile isolée sf-gps3198 (Edge, Mailpit, GPS émulé, 2,1 min). Statut automatique expédiée / transit / livrée, interruption de 90 s, reprise, arrêt explicite, retrait des droits et reversements partiel puis total. Seuil de 15 min et mouvement physique non chronométrés sur iPhone. Recharger Safari pour récupérer le nouveau code avant le prochain partage.

## 21 décembre 2026 — Recette finale E1B592F6
Commande PFA Atlas Évasion de 89 MAD terminée. Sur les trois sessions locales, contrôle client en transit, validation Livrée par le livreur, mise à jour automatique client et vendeur sans rechargement manuel. Commerçant, encaissement 89, reversement 40 (solde 49), puis 49 (solde nul). Aucun transfert bancaire ni livraison physique. SELECT PostgreSQL sur Order, Shipment, OrderHistory, Membership, User et Payout, DELIVERED / PAID_OUT, deux écritures pour 89, rôles conformes, position et session GPS effacées. Ne pas rejouer ces opérations sur cette référence.
Recette Playwright Edge isolée sf-final3198 sur Mailpit, 20 réussites, 0 échec, 4 intégrations V2 non exécutées (Shopify, WhatsApp, transporteur, webhooks). Pile temporaire retirée via docker compose down --volumes ciblé sur sf-final3198. Services principaux conservés. Vidéo de démonstration à préparer séparément.

Sauvegarde locale du 21 décembre 2026 avant démonstration. pg_dump -Fc et empreinte SHA-256 hors dépôt. Restauration pg_restore --no-owner --no-acl dans PostgreSQL 16 isolé, effectifs identiques sur les 28 tables publiques, dont 100 commandes, 58 expéditions et 32 reversements. Le contrôle ne couvre pas les rôles du cluster.
