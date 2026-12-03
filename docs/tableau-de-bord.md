# Tableau de bord SellFlow

Le lien **Tableau de bord** est disponible dans chaque espace commerçant actif. Choisir une boutique et un intervalle. **Aujourd’hui**, **7 jours** et **30 jours** incluent la journée en cours. La période personnalisée inclut ses deux dates. Les bornes et les regroupements quotidiens utilisent Europe/Paris, y compris aux changements d’heure.

## Cohorte et indicateurs

Une commande appartient à la cohorte si sa date de création tombe dans la période et si sa boutique correspond au filtre. Chaque résultat utilise l’état actuel des commandes de cette cohorte. Une commande reçue avant la période et livrée pendant celle-ci reste hors cohorte.

| Indicateur | Calcul et liste ouverte |
| --- | --- |
| Reçues | Toutes les commandes de la cohorte |
| Confirmées, annulées, sans réponse | Commandes ayant l’état de confirmation indiqué |
| Expédiées | Commandes dans un état de livraison postérieur à « Non expédiée », y compris échecs et retours |
| Livrées | Commandes actuellement livrées |
| Taux de confirmation | Confirmées ÷ reçues. Le lien ouvre le dénominateur, avec les statuts dans la liste |
| Taux de livraison | Livrées ÷ expédiées. Le lien ouvre le dénominateur, avec les statuts dans la liste |
| Chiffre d’affaires livré | Somme du COD attendu des commandes livrées. Le lien ouvre ces commandes dans les finances |
| Encaissé, reversé | Sommes des écritures des commandes de la cohorte. Chaque lien ouvre les commandes contribuant au montant |
| Solde à recevoir | Somme des encaissements moins les reversements. Le lien ouvre les commandes dont le solde est positif |

Un taux dont le dénominateur est nul affiche **Non applicable**. Les liens conservent la boutique et les dates. Les montants sont agrégés en décimal par PostgreSQL.

## Visualisations

- Les courbes de commandes et de chiffre d’affaires regroupent la cohorte par **jour de réception**. La courbe de chiffre d’affaires attribue le COD attendu des commandes livrées au jour où elles ont été reçues. Jusqu’à 366 jours, les jours sans commande sont affichés à zéro. Sur une période plus longue, seuls les jours de réception observés sont affichés.
- Les statuts de confirmation et de livraison répartissent **toutes les commandes reçues**. Le funnel présente les étapes reçue, confirmée, expédiée et livrée. Le pourcentage de chaque étape est rapporté au total reçu.
- Les boutiques et les villes comparent les volumes. Les taux divisent les confirmées par les reçues et les livrées par les expédiées de chaque groupe. La ville de livraison est regroupée sans tenir compte de la casse ni des espaces aux extrémités.
- Les transporteurs sont comparés par boutique à partir du colis enregistré. Livraison, échec et retour sont rapportés aux commandes expédiées de chaque transporteur. Échec et retour décrivent l’état actuel du colis.
- Pour les agents, la confirmation est rapportée aux commandes de la cohorte qui leur sont actuellement affectées. La comparaison inclut le volume sans réponse et garde les affectations aux membres inactifs. Elle mesure l’état du portefeuille affecté.
- Les encaissements et reversements sont ventilés par **jour de réception de la commande** et reflètent les montants cumulés au moment de la consultation, même si des opérations ont été enregistrées après la fin de la période. Les deux séries peuvent être activées ou masquées.

Les graphiques comparatifs montrent jusqu’à huit groupes. Le tableau sous chaque graphique donne accès à tous les groupes. Les volumes prioritaires sont ceux reçus ou affectés, et les volumes expédiés pour les transporteurs.

## Recette

Lancer `npm.cmd test` pour vérifier les périodes, les changements d’heure, les ratios et les liens. Le scénario `tests/e2e/dashboard.spec.ts` utilise la fixture `prepare-dashboard` de `prisma/auth-test-fixtures.ts` dans `SELLFLOW_DASHBOARD_TEST_FIXTURES`. Il compare les douze KPI aux listes, contrôle les frontières calendaires, les autorisations, les graphiques et l’état vide.
