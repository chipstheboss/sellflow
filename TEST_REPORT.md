# Rapport de tests SellFlow

## Recette de finalisation du 17 décembre 2026

- Lint, TypeScript, build Docker de production et **47 tests Vitest réussis**.
- Les **20 migrations** s’appliquent à une base PostgreSQL neuve et isolée ; PostgreSQL, Redis et Mailpit sont opérationnels.
- **23 scénarios Playwright réussis sous Edge**, aucun échec. Le scénario nécessitant une configuration de webhooks en mode connecté a été exclu ; les intégrations ont été testées en simulation.
- Les tests ciblés vérifient le rejeu identique sans doublon, le rejet d’un panier modifié, la protection des articles et du montant après confirmation, le maintien de l’édition de l’adresse et de la note, et le menu sur mobile.
- Recette de **249 MAD** : vitrine, e-mail Mailpit, livreur, GPS émulé, livraison, encaissement puis reversements de 100 et 149 MAD, solde de **0 MAD**. Aucun fournisseur réel n’a été sollicité.
- Cette recette n’a pas migré la base habituelle. Le rapport de charge ci-dessous décrit la recette antérieure.

## Environnement

Recette du 3 décembre 2026 sur Windows avec Docker Desktop (moteur Linux x86_64 29.10.1, 16 vCPU et environ 7,6 Gio de RAM), PostgreSQL 16, Redis 7 et Mailpit. Build de production en Docker avec Node.js 22, Next.js 16.5.0 et React 19.3.1. Actions hôte avec Node.js 26.14.0 et npm 11.21.3. Branche `finalisation-sellflow`, commit de départ `a85fcf3`. Les données de démonstration de l’espace Batistar sont fictives. Le banc de charge utilisait un projet Docker Compose temporaire avec des volumes distincts.

## Tests exécutés

| Vérification | Résultat |
| --- | --- |
| `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` | Réussis. |
| `npm.cmd test` | 28 tests Vitest réussis. |
| Playwright avec sessions de test et la stack Compose | 16 tests réussis. Parmi eux, permissions, flux métier, clavier, Axe et navigation à 360, 768 et 1 440 px. |
| PostgreSQL, migrations et intégrité | 11 migrations appliquées. La recette sur une base jetable a validé l’isolation, les clés étrangères, le rejeu, l’expédition et les écritures financières concurrentes. |
| `tests/automation-recovery.ps1` | Réussi. La recette couvre les tâches perdues et non publiées, un bail abandonné, la suspension et l’absence de renvoi automatique après un résultat incertain. |
| Connexion réelle à SellFlow via Google | Connexion réelle à Batistar lors de la recette initiale. Après la migration, le serveur redirige vers Google et le tableau de bord s’ouvre avec la session existante. |
| `npm.cmd audit` | 0 alerte sur les dépendances installées, contre 13 au début de l’audit. |
| `npm.cmd audit --omit=dev` | 0 alerte de production, contre 6 au début de l’audit. |

## Recette Batistar

La commande `DEMO-BAT-249` correspond à deux articles de 124,50 MAD. L’e-mail de confirmation est arrivé dans Mailpit. Le client a confirmé en deux étapes. La commande est passée par **Expédiée**, **En transit** et **Livrée**. Après encaissement, un reversement fictif de 250 MAD a été refusé. Les reversements de 100 et 149 MAD ont ensuite donné le statut **Totalement reversé** et un solde de 0 MAD.

La commande `DEMO-BAT-179` de 179,90 MAD a été annulée depuis le lien client. Le tableau de bord a affiché deux commandes reçues, une confirmée, une annulée, une livrée et 249 MAD encaissés et reversés. Le journal des messages a affiché des envois locaux sur les canaux e-mail et SMS.

## Charge

Le script [tests/performance.ps1](tests/performance.ps1) se lance depuis PowerShell. Il crée un projet Compose temporaire avec ses propres ports et volumes, charge 10 000 commandes fictives et ouvre 20 sessions commerçantes distinctes. Après l’échauffement, chaque session parcourt les quatre pages cinq fois. Le test mesure le temps écoulé jusqu’à la lecture complète du HTML. Un chargement réussi doit répondre HTTP 200 et afficher le texte attendu. La validation exige au moins 95 % de chargements réussis sous 2 s. L’exécution JavaScript dans le navigateur reste hors de cette mesure.

| Page | Requêtes | p95 initial | p95 final sur Next.js 16 | Succès sous 2 s après correction |
| --- | ---: | ---: | ---: | ---: |
| Commandes | 100 | 1,630 s | 0,400 s | 100 % |
| Tableau de bord | 100 | 1,754 s | 0,374 s | 100 % |
| Finances | 100 | 1,531 s | 0,321 s | 100 % |
| Livraisons | 100 | 5,109 s | 0,318 s | 100 % |
| **Total** | **400** | **3,332 s** | **0,382 s** | **100 %** |

La mesure initiale atteignait 85,8 % de succès sous 2 s. Sur Livraisons, deux réponses HTTP 200 manquaient le marqueur attendu. Après optimisation et mise à jour des dépendances, les 400 requêtes ont réussi sous 2 s, sans échec de vérification. Le script a supprimé la stack et les volumes de recette à la fin.
