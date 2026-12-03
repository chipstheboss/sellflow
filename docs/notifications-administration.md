# Notifications, journal et administration

## Espace commerçant

Le lien **Notifications** indique le nombre de notifications non lues pour le membre connecté. Le centre affiche les confirmations, les annulations, les décisions **Sans réponse** et les envois en échec ou incertains. Chaque commerçant peut marquer ses notifications comme lues, individuellement ou en bloc. Les échecs ouvrent le journal filtré sur la commande. Les règles de notification de confirmation et d’annulation se règlent par boutique dans les automatisations.

Le **Journal des messages** filtre les SMS et e-mails par canal, état, boutique et date de journalisation. L’entrée indique le type de modèle, le destinataire masqué, les dates, l’état et un motif d’erreur filtré. La référence fournisseur est représentée par une empreinte stable. Le journal ne contient ni le corps des messages ni les liens clients. L’aperçu SMS de démonstration reste accessible depuis la fiche commande au commerçant autorisé pendant sa durée de vie.

Un renvoi est possible depuis une entrée en échec ou au résultat incertain si l’état actuel de la commande le permet. Le commerçant confirme l’action. Lorsque l’envoi est incertain ou qu’un autre envoi a été confirmé, le serveur exige une confirmation explicite du risque de doublon. Une entrée source produit une seule intention de renvoi, même lors de requêtes concurrentes. La tentative est tracée séparément et le worker revérifie l’état de la commande, le canal et le statut de l’entreprise. Une tentative incertaine n’est jamais renvoyée automatiquement.

## Administration

Le tableau **Administration de la plateforme** affiche les espaces inscrits, actifs et suspendus. La recherche et le filtre d’état s’appliquent à la liste des entreprises. Les statistiques restent globales. L’administrateur peut suspendre ou réactiver un espace après confirmation. Son accès se limite aux données d’entreprise nécessaires à l’administration.

Pendant une suspension, les pages et opérations métier de l’entreprise sont bloquées. Les intentions planifiées restent en PostgreSQL et redeviennent exécutables après réactivation. Un appel fournisseur déjà parti peut se terminer. Une réservation dont le résultat demeure incertain ne provoque aucun renvoi automatique.

## Recette

`tests/e2e/operations.spec.ts` vérifie les permissions, le masquage, l’isolation entre commerçants, le renvoi concurrent, le passage par Mailpit et les actions administratives. La fixture jetable doit être préparée avec `prepare-operations` et fournie dans `SELLFLOW_OPERATIONS_TEST_FIXTURES`. La recette `tests/automation-recovery.ps1` vérifie le report des tâches pendant une suspension et leur reprise.
