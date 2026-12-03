# Diagrammes UML de SellFlow

| Vue | Fichier PlantUML |
| --- | --- |
| Cas d’utilisation | [01-cas-utilisation.puml](01-cas-utilisation.puml) |
| Classes du domaine | [02-classes.puml](02-classes.puml) |
| Connexion Google | [03-sequence-authentification.puml](03-sequence-authentification.puml) |
| Création d’une commande | [04-sequence-creation.puml](04-sequence-creation.puml) |
| Confirmation par le client | [05-sequence-confirmation.puml](05-sequence-confirmation.puml) |
| Automatisation | [06-sequence-automatisation.puml](06-sequence-automatisation.puml) |
| Expédition et suivi | [07-sequence-livraison.puml](07-sequence-livraison.puml) |
| Encaissement et reversement COD | [08-sequence-reversement.puml](08-sequence-reversement.puml) |
| Composants | [09-composants.puml](09-composants.puml) |
| Déploiement local sous Docker Compose | [10-deploiement.puml](10-deploiement.puml) |
| États d’une commande | [11-etats-commande.puml](11-etats-commande.puml) |

Les classes représentent les entités les plus utiles à la présentation. Le schéma complet et les règles d’intégrité sont dans [Prisma](../../prisma/schema.prisma) et le [guide de la base](../base-de-donnees.md).

## Générer les SVG pour la soutenance

Depuis la racine du projet, avec Docker Desktop démarré, copier les sources dans un dossier de travail temporaire puis lancer le moteur PlantUML.

```powershell
$uml = Join-Path ([IO.Path]::GetTempPath()) ('sellflow-uml-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $uml | Out-Null
Copy-Item -Path '.\docs\uml\*.puml' -Destination $uml
docker run --rm --network none --mount "type=bind,source=$uml,target=/work" ghcr.io/plantuml/plantuml -charset UTF-8 -tsvg -failfast2 /work
if ($LASTEXITCODE -ne 0) { throw 'Generation PlantUML impossible.' }
Get-ChildItem -LiteralPath $uml -Filter '*.svg'
```

Ouvrir les SVG depuis le dossier affiché ou importer les vues retenues dans le support de présentation. La notation et les options de génération sont décrites dans la [documentation PlantUML](https://plantuml.com/command-line).
