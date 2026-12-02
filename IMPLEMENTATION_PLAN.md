# Plan de réalisation

Ordre de réalisation proposé pour livrer des parcours intégrés par incréments. La matrice des exigences et les critères d’acceptation se trouvent dans [REQUIREMENTS.md](REQUIREMENTS.md).

| Phase | Travaux et ordre | Conditions de sortie |
| --- | --- | --- |
| 0 Cadrage | Lire le cahier des charges et le rapport, examiner le code repéré, documenter écarts, règles et tests. | Documentation cohérente et état initial consigné. |
| 1 Socle et accès | Rattacher la base applicative au dossier de travail. Rétablir les tests de référence. Configurer migrations, Compose, worker, exécution locale et fixtures. F1 puis F2 et registre F10. | Démarrage reproductible. Connexion Google testée dans un environnement avec identifiants OAuth. Deux espaces isolés, invitations et révocation testées. |
| 2 Commandes | F3 après F1/F2. Valider le schéma, la saisie, le CSV, l’affectation, les listes et le détail. | Vitest sur validité et unicité, tests avec PostgreSQL pour les courses d’insertion, Playwright commerçant et agent. R01–R03 et R06. |
| 3 Confirmation et automatisation | Socle de journal F9 et persistance F5, puis lien F4 et adaptateurs. Brancher relance, reprise, notifications et suspension F10. | Tests de lien et double POST, décisions concurrentes, trajet 24/48 h, Redis vide au redémarrage, échec certain et résultat incertain. R04–R07 et R12. |
| 4 Expédition et COD | F6 après F4, puis F7 après F6. Ajouter copie, export, suivi et correction auditée. Conserver la collecte et les reversements avec contraintes et transactions. | Playwright pour livraison et règlement. Tests PostgreSQL concurrents sur expédition, référence et solde. R08–R10 et R12. |
| 5 Pilotage | F8 à partir des états F3/F4/F6 et écritures F7. | Comparaison des agrégats et listes sur des données connues, dénominateurs nuls, permissions et fuseaux testés. R11. |
| 6 Recette V1 | Exécuter la recette transversale, vérifier le scénario 249 MAD, suivre les régressions existantes, mesurer la performance et restaurer une sauvegarde. | Résultats et anomalies documentés, parcours mobile et desktop vérifiés, démonstration locale reproductible. |

### Vérification à chaque modification

Exécuter les tests pertinents après chaque modification. Réserver Vitest aux règles et aux services, utiliser PostgreSQL et Redis de test pour les invariants de concurrence et de reprise, puis Playwright pour les résultats visibles aux points d’entrée réels. À chaque fin de phase, exécuter les suites de régression disponibles et consigner commandes, résultats, corrections et éléments à vérifier dans [PROJECT_STATUS.md](PROJECT_STATUS.md). Utiliser des données fictives et un environnement de test distinct. La recette performance est une mesure dédiée avec 20 utilisateurs concurrents.

### V2

Préparer les contrats d’adaptateurs V1 de façon à réutiliser les règles et le suivi. Planifier Shopify, WhatsApp et le transporteur intégré après recette V1. Réutiliser les scénarios du chapitre 2 du rapport pour les notifications répétées, réponses incertaines et statuts tardifs. Les frais transporteur, corrections comptables, abonnements, IA et campagnes ont leurs propres critères à formaliser avant leur phase.
