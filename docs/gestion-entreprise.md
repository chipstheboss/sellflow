# Gestion des entreprises, boutiques et équipes

Depuis l’espace commerçant, ouvrir **Gérer l’entreprise**. La page regroupe le nom de l’entreprise, ses boutiques, ses membres et les invitations en attente. Les API de gestion vérifient le rôle commerçant actif, le statut de l’entreprise et le périmètre de chaque identifiant.

## Boutiques

- **Nouvelle boutique** ouvre le formulaire. La devise est le MAD. Le logo peut venir d’une URL HTTP ou HTTPS ou d’un fichier PNG, JPEG, GIF ou WebP de 256 Kio au maximum.
- **Configurer** permet de modifier le profil, les coordonnées et le nom d’expéditeur, et d’activer le canal SMS, e-mail ou les deux.
- **Désactiver la boutique** conserve les commandes, l’historique et les réglages. PostgreSQL refuse toute nouvelle commande pour cette boutique. La réactivation rouvre la saisie.
- Une boutique peut enregistrer plusieurs transporteurs. Pour générer le lien de suivi d’un colis, saisir une URL contenant exactement un marqueur `{trackingNumber}` après le domaine.

## Équipe

Les invitations sont envoyées par e-mail et reçues dans Mailpit en développement. Le rôle choisi est appliqué à l’acceptation. Un commerçant peut changer le rôle ou désactiver et réactiver l’accès d’un autre membre. Les actions sensibles demandent confirmation. Sa propre adhésion reste protégée. Les dossiers et leurs relations historiques restent conservés quand un membre est désactivé. Une invitation en attente peut être révoquée pour rendre son lien inutilisable.

## Modèles de messages

Une boutique peut personnaliser la confirmation, la relance et le remerciement dans chaque canal. Pour l’e-mail, renseigner l’objet et le texte. Les variables `{{customerName}}`, `{{reference}}`, `{{storeName}}` et `{{codAmount}}` sont disponibles. Les messages de confirmation et de relance comportent `{{confirmationLink}}` dans le corps. Les réglages sont persistés. Les [automatisations](automatisations.md) utilisent ces modèles pour les confirmations, les relances et les remerciements.

## API

| Méthode | Chemin relatif à `/api/companies/{companyId}` | Action |
| --- | --- | --- |
| GET, PATCH | `/settings` | Lire la gestion ou renommer l’entreprise |
| POST | `/stores` | Créer une boutique |
| GET, PATCH | `/stores/{storeId}` | Lire et modifier une boutique, ou basculer son statut avec le champ `active` |
| POST | `/stores/{storeId}/carriers` | Ajouter un transporteur |
| PATCH | `/stores/{storeId}/carriers/{carrierId}` | Modifier ses données ou son statut |
| PUT | `/stores/{storeId}/templates/{channel}/{kind}` | Enregistrer un modèle |
| POST, DELETE | `/invitations`, `/invitations/{invitationId}` | Inviter ou révoquer une invitation |
| PATCH | `/members/{membershipId}` | Modifier `role`, `active` ou les deux |

Les écritures demandent une session, l’origine SellFlow et un corps JSON. Pour une révocation, utiliser un objet JSON vide.
