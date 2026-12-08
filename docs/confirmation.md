# Confirmation des commandes

Dans la fiche d’une commande à traiter, le commerçant peut sélectionner **Envoyer le lien de confirmation**. SellFlow enregistre une intention PostgreSQL et la transmet à Bull. Le worker utilise les canaux et le modèle de la boutique. Une demande répétée retrouve la même intention et une réservation par canal évite les envois multiples. Un résultat fournisseur incertain reste visible dans le journal. Il ne déclenche aucune répétition automatique.

- E-mail. En développement, ouvrir [Mailpit](http://localhost:8025) pour lire le message livré par SMTP. L’e-mail de confirmation contient le nom de la boutique et la référence de la commande. SellFlow ajoute les détails manquants au modèle personnalisé.
- SMS. Dans **Journal des confirmations**, sélectionner **Voir le SMS simulé**. L’aperçu est limité au commerçant de l’entreprise et conservé en mémoire dans le worker pendant au plus 30 minutes. Les liens déjà transmis gardent leur durée de validité après redémarrage.

## Parcours public

Le lien contient un jeton aléatoire de 32 octets dans le fragment d’URL. Le fragment ne voyage pas dans la requête GET. La page charge un résumé par requête de lecture, puis sépare le choix de la validation finale. La preuve de choix est signée et expire après cinq minutes. La validation et l’historique s’écrivent atomiquement. Une répétition affiche le résultat sans référence, article ni coordonnées. Un lien expiré, révoqué ou invalide est refusé.

Le résumé contient la référence, la ville, les articles et le montant COD. PostgreSQL conserve l’empreinte SHA-256 du jeton et son échéance, fixée à 72 heures par défaut via la configuration de la boutique. Les destinations du journal sont masquées. Les liens bruts passent uniquement par leur canal de livraison. Le simulateur garde son aperçu uniquement en mémoire.

## Configuration locale

- `NEXTAUTH_URL` définit l’origine des liens publics. `NEXTAUTH_SECRET` signe les preuves de choix.
- `SMS_SIMULATOR_KEY` protège le service interne du simulateur. `SELLFLOW_DISPATCH_PASSWORD` correspond au compte de lecture des intentions du worker. Les valeurs locales ont été produites dans `.env`. Utiliser des secrets propres à l’environnement lors d’un déploiement.
- Le limiteur PostgreSQL applique 24 requêtes par jeton et 180 par source par minute. En accès local direct, la limite par source est partagée. Pour une adresse par source derrière un proxy qui réécrit le dernier élément de `X-Forwarded-For`, configurer `CONFIRMATION_TRUST_PROXY=true` et réserver l’accès direct au serveur au proxy.

L’envoi manuel reste accessible depuis la fiche commande. Les [automatisations par boutique](automatisations.md) déclenchent aussi l’envoi initial et les relances planifiées.

## Envoi e-mail réel

1. Publier SellFlow sur une origine HTTPS accessible aux clients. Définir `NEXTAUTH_URL` sur cette origine pour le web et les liens du worker sous Compose. Pour la connexion de l’équipe, déclarer aussi l’URL publique suivie de `/api/auth/callback/google` dans Google OAuth.
2. Vérifier l’adresse d’expédition auprès d’un relais SMTP transactionnel, selon ses règles de validation du domaine. Définir `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD` et `SMTP_FROM` dans l’environnement du déploiement. Utiliser `starttls` pour STARTTLS ou `tls` pour TLS implicite, selon le relais. `SMTP_FROM` sert aussi aux invitations. `CONFIRMATION_FROM` et `INVITATION_FROM` permettent de choisir des adresses vérifiées distinctes.
3. Redémarrer le web et le worker avec cette configuration. Activer le canal **E-mail** dans la boutique et saisir une adresse de test accessible à l’équipe sur une commande. Depuis la commande, envoyer le lien, vérifier le journal des confirmations, ouvrir le message depuis un autre appareil et vérifier que le choix du client est enregistré dans SellFlow.

Conserver `SMTP_PASSWORD` dans les secrets du déploiement ou dans un fichier d’environnement local ignoré par Git. Compose utilise Mailpit avec la configuration locale par défaut.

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
