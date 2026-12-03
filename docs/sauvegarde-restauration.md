# Sauvegarde et restauration PostgreSQL

Une archive PostgreSQL couvre les données de SellFlow, ses tables, séquences et migrations. Elle peut contenir des coordonnées, des sessions et l’historique financier. Conserver le fichier dans un emplacement protégé hors du dépôt. Sur une autre machine, utiliser le même nom de propriétaire PostgreSQL, démarrer la stack pour provisionner les rôles attendus par les permissions de l’archive, puis restaurer dans une base distincte.

Ces commandes utilisent PowerShell 7 et le service `postgres` démarré. `docker compose cp` transfère le fichier binaire tel quel.

## Sauvegarder

```powershell
$backupDir = Join-Path $env:LOCALAPPDATA 'SellFlow\backups'
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
$id = [Guid]::NewGuid().ToString('N')
$containerArchive = "/tmp/sellflow-$id.dump"
$archive = Join-Path $backupDir "sellflow-$id.dump"

docker compose exec -T postgres sh -ec 'umask 077; pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f "$1"' sh $containerArchive
if ($LASTEXITCODE -ne 0) { throw 'Sauvegarde PostgreSQL impossible.' }
docker compose cp "postgres:$containerArchive" $archive
if ($LASTEXITCODE -ne 0) { throw 'Copie de la sauvegarde impossible.' }
docker compose exec -T postgres rm -f $containerArchive
Get-Item -LiteralPath $archive | Select-Object FullName, Length
```

Vérifier que la taille du fichier est positive. La valeur de `$archive` désigne ce fichier et peut être redéfinie avec son chemin absolu lors d’une session ultérieure.

## Restaurer dans une nouvelle base

```powershell
if (-not (Test-Path -LiteralPath $archive -PathType Leaf)) { throw 'Archive introuvable.' }
$id = [Guid]::NewGuid().ToString('N')
$restored = "sellflow_restore_$id"
$containerArchive = "/tmp/sellflow-$id.dump"

docker compose exec -T postgres sh -ec 'umask 077; touch "$1"' sh $containerArchive
if ($LASTEXITCODE -ne 0) { throw 'Fichier temporaire impossible.' }
docker compose cp $archive "postgres:$containerArchive"
if ($LASTEXITCODE -ne 0) { throw 'Transfert de la sauvegarde impossible.' }
try {
    docker compose exec -T postgres sh -ec 'createdb -U "$POSTGRES_USER" -T template0 "$1"' sh $restored
    if ($LASTEXITCODE -ne 0) { throw 'Creation de la nouvelle base impossible.' }
    docker compose exec -T postgres sh -ec 'pg_restore -U "$POSTGRES_USER" -d "$1" --single-transaction --exit-on-error "$2"' sh $restored $containerArchive
    if ($LASTEXITCODE -ne 0) { throw 'Restauration PostgreSQL impossible.' }
} finally {
    docker compose exec -T postgres rm -f $containerArchive
}
```

Comparer les résultats sur la base d’origine et sur la base restaurée. En cas d’activité après la sauvegarde, comparer à des chiffres relevés au moment de l’export.

```powershell
$verification = @'
SELECT count(*) AS migrations FROM public."_prisma_migrations"
WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
SELECT count(*) AS commandes FROM public."Order";
SELECT count(*) AS reversements FROM public."Payout";
'@

$verification | docker compose exec -T postgres sh -ec 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
$verification | docker compose exec -T postgres sh -ec 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' sh $restored
```

Avec le seed seul, les deux bases doivent renvoyer six commandes et le même nombre de migrations appliquées. La recette V1 en avait onze. La V2 en ajoute deux. Contrôler aussi l’historique et les montants avant de faire pointer une instance vers la nouvelle base. Pour utiliser cette copie, arrêter les écritures sur l’ancienne instance, renseigner le nom de la base restaurée dans `POSTGRES_DB` et relancer Compose pour recréer les services avec les nouvelles connexions.

Les rôles du cluster, les secrets `.env`, la file Redis et la boîte Mailpit suivent leur propre procédure de récupération. Les intentions des jobs PostgreSQL font partie de l’archive. Une répétition de la restauration sur une stack isolée avec des canaux de test permet de contrôler la reprise sans expédier de messages aux clients.

Détails des outils dans les références [pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html) et [pg_restore](https://www.postgresql.org/docs/16/app-pgrestore.html) de PostgreSQL 16.
