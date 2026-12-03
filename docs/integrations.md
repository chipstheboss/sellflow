# Intégrations V2 SellFlow

Les intégrations se configurent par les variables de `.env`. Le téléchargement Git et Docker local ne nécessitent aucun compte Shopify, WhatsApp ou transporteur.

| Mode | Comportement |
| --- | --- |
| `off` | Valeur par défaut. Les parcours V1 utilisent la saisie ou le CSV, l’e-mail ou le SMS et l’expédition manuelle. |
| `simulated` | Le commerçant peut rejouer des événements Shopify, ouvrir un aperçu WhatsApp fictif et faire évoluer un colis simulé. Les trois simulateurs passent par le worker local. |
| `live` | Les fournisseurs configurés sont activés pour une seule boutique de l’instance. L’administrateur renseigne les identifiants de l’espace et de la boutique dans `SELLFLOW_V2_COMPANY_ID` et `SELLFLOW_V2_STORE_ID`. Ces identifiants se lisent dans l’adresse de la page de configuration de la boutique. |

Après une modification de configuration, exécuter `docker compose up -d --build --wait` pour recréer le web et le worker et exécuter les migrations. Les secrets restent dans le fichier local ignoré par Git. Une intégration réelle nécessite les paramètres de son fournisseur et les autorisations de son compte. Exécuter les essais sur une instance et des données de recette.

## Simuler chaque extension

Définir `SELLFLOW_V2_MODE=simulated`, puis ouvrir une boutique active depuis **Gérer l’entreprise** → **Configurer**.

1. **Shopify**. Dans **Intégrations**, saisir un identifiant numérique puis lancer **Simuler un événement Shopify**. Après import, rechercher `SHOPIFY-<identifiant>` dans les commandes. La fiche contient deux articles fictifs et un montant COD de 249 MAD. Rejouer le même identifiant pour vérifier le traitement unique.
2. **WhatsApp**. Dans **Confirmation des commandes**, activer WhatsApp et enregistrer. Créer une commande au nom d’un client fictif avec un téléphone de test. Demander la confirmation, ou attendre l’envoi initial automatique, puis ouvrir **Voir le WhatsApp simulé** dans la fiche. Le journal affiche **Distribué**. Ouvrir le lien dans une fenêtre privée et choisir **Confirmer** ou **Annuler**, puis **Valider ma décision**. L’aperçu est accessible au commerçant de l’espace pendant 30 minutes en mémoire du worker.
3. **Transporteur**. Ajouter un transporteur actif à la boutique et ouvrir une commande confirmée et complète. Sous **Transporteur simulé**, choisir le transporteur puis **Créer un colis simulé**. Attendre le numéro `SIM-…`, simuler **En transit**, puis **Livrée**. Rejouer un statut antérieur et vérifier que l’état final est conservé. Le parcours financier V1 s’ouvre ensuite normalement.

## Connexion Shopify réelle

- Installer une application appartenant à la même organisation Shopify que la boutique. Autoriser au moins `read_orders` et l’accès aux données client protégées nécessaires au traitement des coordonnées d’expédition. Définir `SHOPIFY_SHOP_DOMAIN` avec le domaine permanent `.myshopify.com`, ainsi que `SHOPIFY_CLIENT_ID` et `SHOPIFY_CLIENT_SECRET`. Le worker échange ces identifiants contre un jeton serveur temporaire avec le flux OAuth client credentials. [Authentification Shopify](https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant)
- Définir `SHOPIFY_COD_GATEWAY` à la valeur exacte renvoyée dans `paymentGatewayNames` pour le paiement à la livraison. La version par défaut de Shopify Admin GraphQL est `2026-10` et se configure avec `SHOPIFY_API_VERSION`. Le worker relit la commande par son GID et importe son solde à collecter en MAD si elle attend encore un paiement et dispose de coordonnées et de lignes valides. La commande importée est identifiée comme **Shopify** dans sa fiche. [Objet Order Shopify](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/Order)
- Abonner l’application au thème `orders/create` sur `https://<hôte>/api/integrations/shopify`. SellFlow vérifie la signature sur le corps brut et le domaine de la boutique. Il accuse réception après écriture en PostgreSQL. Un identifiant stable déduplique le webhook et la référence externe déduplique la commande, même si un événement distinct la désigne à nouveau. La copie locale et ses décisions COD restent sous contrôle du commerçant. L’import couvre les nouvelles commandes créées après l’abonnement. [Vérification des webhooks Shopify](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries)

## WhatsApp Cloud API réelle

- Configurer `WHATSAPP_API_VERSION`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` et un `WHATSAPP_VERIFY_TOKEN` choisi pour le callback. Utiliser `https://<hôte>/api/integrations/whatsapp` comme URL, puis abonner le numéro au champ `messages`. SellFlow vérifie l’empreinte du corps brut et associe les états au numéro et à la référence du message. [Webhooks WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages)
- Définir le nom du modèle de confirmation approuvé dans `WHATSAPP_CONFIRMATION_TEMPLATE` et la langue dans `WHATSAPP_TEMPLATE_LANGUAGE`. Configurer un bouton URL dynamique à l’index 0, avec le préfixe `https://<hôte>/confirmation#` correspondant exactement à `NEXTAUTH_URL`. SellFlow transmet le suffixe du bouton. Les réglages facultatifs `WHATSAPP_REMINDER_TEMPLATE` et `WHATSAPP_THANK_YOU_TEMPLATE` désignent les modèles approuvés pour ces règles. Le remerciement utilise un modèle sans paramètre dynamique. [Modèles WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview)
- Activer le canal dans la boutique et utiliser des numéros internationaux au format `+…` de destinataires ayant accepté ce canal. Le journal affiche **Accepté par WhatsApp**, **Distribué**, **Lu** ou **Échec WhatsApp** selon les statuts reçus. Un événement ancien ou répété ne rétrograde pas le message. Les réponses d’envoi ambiguës restent traitées par la procédure de renvoi du journal. Une règle de confirmation par WhatsApp utilise les modèles Meta configurés. Les modèles e-mail et SMS restent éditables dans SellFlow.

## Adaptateur transporteur réel

Sélectionner dans `CARRIER_ID` l’identifiant d’un transporteur actif de la boutique configurée. Renseigner `CARRIER_API_URL` (base HTTPS), `CARRIER_API_TOKEN` et `CARRIER_WEBHOOK_SECRET` sur le serveur. L’adaptateur attend le contrat HTTP ci-dessous. Utiliser une passerelle de conversion si l’API choisie expose un autre contrat.

| Échange | Contrat |
| --- | --- |
| `GET shipments/<clientReference>` | Réponse 200 avec le colis existant. Réponse 404 s’il est absent. Authentification `Authorization: Bearer …`. |
| `POST shipments` | Corps JSON avec `clientReference`, `name`, `phone`, `address`, `city`, `amount` et `currency: "MAD"`. Le fournisseur doit respecter la clé `Idempotency-Key`, égale à `clientReference`, et retourner le même colis en cas de reprise. |
| Colis retourné par GET ou POST | `clientReference`, `trackingNumber`, `status` et `observedAt` en date ISO UTC. Les statuts acceptés sont `SHIPPED`, `IN_TRANSIT`, `DELIVERED`, `FAILED` et `RETURNED`. |
| Webhook `POST /api/integrations/carrier` | `eventId`, `clientReference`, `status` et `observedAt`. L’en-tête `X-SellFlow-Signature` contient `sha256=<HMAC hexadécimal>` du corps brut. |

Le commerçant crée le colis depuis la commande. En cas de timeout ou de conflit, le worker recherche d’abord le colis chez le transporteur en réutilisant la même clé. Après épuisement des reprises, **Rapprocher la demande** réutilise cette clé. Une création encore incertaine bloque le second enregistrement manuel. Si l’adaptateur change d’URL ou de transporteur, traiter les demandes ouvertes avec la configuration d’origine avant de réorienter les appels. **Synchroniser le suivi** interroge le transporteur pour le colis intégré. Le webhook et la synchronisation partagent les transitions métier et protègent les états finaux. Les événements différés et répétitions sont dédupliqués en base.

## Recette et limites

- `npm.cmd test` vérifie les signatures, la portée de configuration, la connexion Shopify, le modèle WhatsApp et le rapprochement transporteur avec réponses HTTP de test.
- `tests/e2e/integrations.spec.ts` exerce les trois parcours simulés. Préparer une fixture marchande jetable selon le [guide de développement](developpement.md#tests), mettre sa valeur JSON dans `SELLFLOW_V2_TEST_FIXTURES`, puis exécuter `npm.cmd run test:e2e -- tests/e2e/integrations.spec.ts --workers=1`.
- Pour la connexion réelle, il faut une boutique de test Shopify, des modèles Meta approuvés et un fournisseur transporteur conforme au contrat. Vérifier les callbacks HTTPS et les autorisations sur les environnements de test de ces fournisseurs avant d’activer leur usage réel.
