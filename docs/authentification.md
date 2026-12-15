# Authentification SellFlow

SellFlow accepte Google OpenID Connect et l’inscription par e-mail. Les deux modes utilisent les sessions NextAuth persistées dans PostgreSQL. SellFlow conserve l’identifiant du compte Google et l’adresse vérifiée. Les jetons d’accès Google ne sont pas conservés. La déconnexion révoque la session en base.

## Inscription par e-mail

Depuis **Connexion → Créer un compte par e-mail**, saisir son nom, son adresse, son profil et un nouveau mot de passe SellFlow d’au moins 15 caractères. Le code reçu comporte six chiffres, expire après dix minutes et ne peut être validé qu’une fois. Après cinq codes incorrects, utiliser **Renvoyer le code**. Le serveur impose une minute entre deux envois pour la même inscription. Pour les connexions suivantes, utiliser l’e-mail et le mot de passe SellFlow. Un compte Google existant conserve sa méthode de connexion.

- **Client**. La vérification donne accès aux vitrines et au suivi de ses commandes.
- **Vendeur**. La vérification ouvre la création de l’espace et le catalogue privé. L’administrateur autorise la première publication depuis **Administration de la plateforme → Vitrine**. Les espaces préexistants conservent leur accès à la publication.
- **Livreur**. La vérification crée le compte. Le vendeur donne accès à son équipe par invitation à la même adresse. Le rôle et les colis affectés sont contrôlés côté serveur.

En recette locale, lire le code dans Mailpit. Pour une adresse Gmail réelle, le code est envoyé par le relais SMTP déjà configuré pour SellFlow. Le serveur stocke une empreinte du code et un hachage scrypt du mot de passe.

## Configuration avec votre compte Google

1. Dans Google Cloud Console, sélectionnez votre projet et configurez Google Auth Platform. Si l’application externe est en mode test, ajoutez les comptes Google autorisés dans **Audience**. [Documentation Google](https://developers.google.com/workspace/guides/create-credentials)
2. Dans **Clients**, créez un identifiant OAuth de type **Application Web**. Ajoutez exactement `http://localhost:3000/api/auth/callback/google` aux **URI de redirection autorisés**. Adaptez le port et le domaine à l’URL réelle de SellFlow. [URI de redirection Google](https://developers.google.com/identity/protocols/oauth2/web-server)
3. Renseignez `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` dans le fichier local `.env`. Conservez le `NEXTAUTH_SECRET` local et vérifiez que `NEXTAUTH_URL` correspond à l’adresse utilisée dans le navigateur. Gardez ces valeurs dans le fichier local.
4. Appliquez ces variables par `docker compose up -d web` et essayez **Continuer avec Google** sur http://localhost:3000/connexion.

Pour autoriser un administrateur réel, connectez d’abord le compte Google choisi, puis exécutez depuis PowerShell avec son adresse exacte.

```powershell
docker compose run --rm db node --import tsx prisma/promote-admin.ts 'votre-adresse-google@example.com'
```

Cette commande exige un compte Google lié et vérifié. Le marqueur de plateforme est indépendant des rôles d’entreprise.

## Autorisations

- Une session valide réoriente vers l’accueil correspondant au profil et aux adhésions actives. Plusieurs espaces, ou uniquement des accès inactifs, mènent au sélecteur. Un vendeur sans adhésion peut créer un espace une seule fois à partir de l’écran de démarrage.
- Le commerçant peut envoyer une invitation par e-mail. Le lien expire après 72 heures et sa valeur brute est transportée dans le fragment de l’URL. Le navigateur la garde dans l’onglet pendant Google OAuth. Le serveur exige un compte avec l’adresse vérifiée correspondante et vérifie que l’espace est actif avant d’ajouter l’adhésion.
- Chaque lecture commerçante passe par une transaction PostgreSQL limitée à l’entreprise après validation de l’adhésion. Pour un agent, la clause d’affectation est appliquée aux listes et aux fiches. Le login d’identité dispose de droits dédiés et d’un accès limité aux opérations globales du registre. Les API refusent à l’administrateur les commandes et clients même si une ancienne adhésion existe.
- Les pages d’accueil, de connexion et de reprise d’invitation sont publiques. Le point de santé et les endpoints NextAuth restent accessibles à leur usage technique. L’acceptation, la création d’espace et les API métier exigent une session. Les mutations métier exigent l’origine SellFlow. Le suivi de commande vitrine utilise un compte client. La [confirmation de commande](confirmation.md) utilise un lien temporaire.
- La recette Mailpit utilise des adresses fictives. Pour une livraison externe, configurer le transport SMTP d’un environnement réel.

## Vérification locale sans Google

La recette Playwright vérifie les redirections depuis des sessions PostgreSQL jetables, dont les cookies sont créés par le banc de test. Elle couvre le cloisonnement, les affectations, la suspension, l’acceptation d’une invitation via Mailpit, la création d’entreprise et la révocation lors de la déconnexion. Le véritable échange OAuth se vérifie avec le projet Google configuré.

Sur la stack de développement démarrée, lancer la recette avec PowerShell. Les sessions fictives restent dans l’environnement du processus de test et les enregistrements de test sont supprimés en fin de recette.

```powershell
$fixtureJson = docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts
if ($LASTEXITCODE -ne 0) { throw 'Création des données de test impossible.' }
$fixture = $fixtureJson | ConvertFrom-Json
$env:SELLFLOW_AUTH_TEST_FIXTURES = $fixtureJson
try {
    npm.cmd run test:e2e -- tests/e2e/auth.spec.ts
    if ($LASTEXITCODE -ne 0) { throw 'Échec de Playwright.' }
} finally {
    Remove-Item Env:SELLFLOW_AUTH_TEST_FIXTURES
    docker compose run --rm --no-deps db node --import tsx prisma/auth-test-fixtures.ts $fixture.run
}
```
