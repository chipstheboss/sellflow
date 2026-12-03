# Automatisations SellFlow

Dans **Gérer l’entreprise**, ouvrir **Configurer** pour la boutique puis **Automatisations de la boutique**. Chaque règle peut être activée, désactivée ou différée. Les règles d’envoi acceptent un canal explicite déjà activé pour la boutique. La demande initiale hérite de tous les canaux configurés si aucun canal n’est choisi. Une relance et un remerciement utilisent chacun un seul canal.

| Événement | Action par défaut |
| --- | --- |
| Commande créée | Demande de confirmation immédiate |
| Attente depuis la première demande envoyée | Une relance après 24 h et affectation à un agent actif après 48 h |
| Appel infructueux | L’agent affecté enregistre **Sans réponse** et une note. La décision clôture la commande et annule ses tâches d’attente. |
| Commande confirmée | Journalisation du contrôle de préparation et notification au commerçant |
| Commande annulée | Notification au commerçant |
| Commande livrée | Remerciement si la règle est activée. Elle est désactivée par défaut. |

La [liste des livraisons](livraisons.md) affiche les commandes éligibles dès la confirmation, indépendamment de l’exécution de la règle de préparation.

Les notifications apparaissent dans l’espace commerçant. Le journal de la boutique affiche les exécutions récentes, les tentatives, les motifs d’erreur et la commande concernée. La fiche commande conserve les traces de traitement et les messages envoyés.

## Démonstration

Sélectionner **Préparer des délais de démonstration**, puis enregistrer. La relance est immédiate et l’affectation suit après une minute. Les deux délais peuvent être réglés à zéro pour une recette rapide. Les délais enregistrés s’appliquent aux intentions créées ensuite. Une règle désactivée au moment d’exécuter une tâche remet son résultat à ignoré.

## Fiabilité

Les intentions et les exécutions sont enregistrées dans la transaction qui crée la commande ou enregistre son événement. Bull utilise l’identifiant PostgreSQL du job. Le worker indépendant réconcilie les jobs PostgreSQL à chaque cycle. Un job perdu dans Redis est republié et un bail expiré permet à un autre worker de reprendre la tâche. Le bail dure 120 secondes par défaut. Le paramètre local `AUTOMATION_LEASE_SECONDS` permet de le régler de 5 à 600 secondes pour la recette.

Les statuts de l’entreprise, de la commande et de la règle sont revérifiés. Les tâches d’une entreprise suspendue sont différées. Les relances et affectations restantes sont annulées après une décision. Une demande au transport déjà commencée peut se terminer, auquel cas son journal reflète le résultat réel.

Les reprises sont limitées à cinq tentatives avec attente exponentielle plafonnée à une minute. Elles couvrent une erreur technique ou un échec fournisseur certain et temporaire. Une réservation incertaine bloque tout nouvel envoi du même message, y compris après un arrêt brutal. Le journal masque les destinataires et conserve des codes d’erreur sans lien de confirmation.

## Recette de récupération

Exécuter le script uniquement sur une stack locale de recette. Il crée ses propres commandes, redémarre Redis, arrête brutalement puis relance le worker. Il retire les entrées Redis d’un seul job fictif et supprime ses fixtures PostgreSQL.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/automation-recovery.ps1
```

La recette navigateur `tests/e2e/automation.spec.ts` utilise une fixture jetable enregistrée dans `SELLFLOW_AUTOMATION_TEST_FIXTURES`. Suivre la procédure de [recette des confirmations](confirmation.md) pour créer la fixture et la nettoyer, en remplaçant le nom de la variable et le fichier Playwright. Le scénario expédie une commande via l’API, envoie deux mises à jour concurrentes vers **Livrée** et vérifie qu’un seul remerciement part.
