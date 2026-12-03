# Confirmation des commandes

Dans la fiche d’une commande à traiter, le commerçant peut sélectionner **Envoyer le lien de confirmation**. SellFlow enregistre une intention PostgreSQL et la transmet à Bull. Le worker utilise les canaux et le modèle de la boutique. Une demande répétée retrouve la même intention et une réservation par canal évite les envois multiples. Un résultat fournisseur incertain reste visible dans le journal. Il ne déclenche aucune répétition automatique.

- E-mail. En développement, ouvrir [Mailpit](http://localhost:8025) pour lire le message livré par SMTP.
- SMS. Dans **Journal des confirmations**, sélectionner **Voir le SMS simulé**. L’aperçu est limité au commerçant de l’entreprise et conservé en mémoire dans le worker pendant au plus 30 minutes. Les liens déjà transmis gardent leur durée de validité après redémarrage.

## Parcours public

Le lien contient un jeton aléatoire de 32 octets dans le fragment d’URL. Le fragment ne voyage pas dans la requête GET. La page charge un résumé par requête de lecture, puis sépare le choix de la validation finale. La preuve de choix est signée et expire après cinq minutes. La validation et l’historique s’écrivent atomiquement. Une répétition affiche le résultat sans référence, article ni coordonnées. Un lien expiré, révoqué ou invalide est refusé.

Le résumé contient la référence, la ville, les articles et le montant COD. PostgreSQL conserve l’empreinte SHA-256 du jeton et son échéance, fixée à 72 heures par défaut via la configuration de la boutique. Les destinations du journal sont masquées. Les liens bruts passent uniquement par leur canal de livraison. Le simulateur garde son aperçu uniquement en mémoire.

## Configuration locale

- `NEXTAUTH_URL` définit l’origine des liens publics. `NEXTAUTH_SECRET` signe les preuves de choix.
- `SMS_SIMULATOR_KEY` protège le service interne du simulateur. `SELLFLOW_DISPATCH_PASSWORD` correspond au compte de lecture des intentions du worker. Les valeurs locales ont été produites dans `.env`. Utiliser des secrets propres à l’environnement lors d’un déploiement.
- Le limiteur PostgreSQL applique 24 requêtes par jeton et 180 par source par minute. En accès local direct, la limite par source est partagée. Pour une adresse par source derrière un proxy qui réécrit le dernier élément de `X-Forwarded-For`, configurer `CONFIRMATION_TRUST_PROXY=true` et réserver l’accès direct au serveur au proxy.

L’envoi manuel reste accessible depuis la fiche commande. Les [automatisations par boutique](automatisations.md) déclenchent aussi l’envoi initial et les relances planifiées.

## Recette locale

Après démarrage de Compose, les tests navigateur utilisent des comptes et commandes fictifs. Ils récupèrent les messages de Mailpit et du simulateur. Depuis PowerShell, avec un navigateur Playwright installé selon le [guide de développement](developpement.md).

```powershell
$fixtures = docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts
if ($LASTEXITCODE -ne 0) { throw 'Création de la recette impossible.' }
$run = ($fixtures | ConvertFrom-Json).run
try {
    docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts $run prepare-confirmation
    if ($LASTEXITCODE -ne 0) { throw 'Préparation de la recette impossible.' }
    $env:SELLFLOW_CONFIRMATION_TEST_FIXTURES = $fixtures
    npm.cmd run test:e2e -- tests/e2e/confirmation.spec.ts
    if ($LASTEXITCODE -ne 0) { throw 'La recette navigateur a échoué.' }
    docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts $run verify-confirmation
    if ($LASTEXITCODE -ne 0) { throw 'La recette PostgreSQL a échoué.' }
} finally {
    Remove-Item Env:SELLFLOW_CONFIRMATION_TEST_FIXTURES -ErrorAction SilentlyContinue
    docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts $run
}
```
