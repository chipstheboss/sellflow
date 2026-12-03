$ErrorActionPreference = 'Stop'
$fixtureMount = (Join-Path (Get-Location) 'prisma/auth-test-fixtures.ts') + ':/app/prisma/auth-test-fixtures.ts:ro'
$recoveryMount = (Join-Path (Get-Location) 'prisma/automation-recovery.ts') + ':/app/prisma/automation-recovery.ts:ro'
$claimMount = (Join-Path (Get-Location) 'tests/concurrent-claim.ts') + ':/app/worker/claim-test.ts:ro'
$run = $null

function Run-Recovery([string]$Mode) {
    docker compose run --rm --no-deps -v $recoveryMount db node --import tsx prisma/automation-recovery.ts $run $Mode
    if ($LASTEXITCODE -ne 0) { throw "Recovery step failed ($Mode)" }
}

try {
    $json = docker compose run --rm --no-deps -v $fixtureMount db node --import tsx prisma/auth-test-fixtures.ts
    if ($LASTEXITCODE -ne 0) { throw 'Fixture creation failed.' }
    $run = ($json | ConvertFrom-Json).run
    $job = "$run-recovery-lost"
    $key = "bull:sellflow-system:$job"
    Run-Recovery 'prepare'

    $published = $false
    for ($attempt = 0; $attempt -lt 10 -and -not $published; $attempt++) {
        $published = (docker compose exec -T redis redis-cli EXISTS $key) -eq '1'
        if (-not $published) { Start-Sleep -Seconds 1 }
    }
    if (-not $published) { throw 'The dispatcher did not publish the delayed test job.' }

    docker compose kill -s SIGKILL worker
    if ($LASTEXITCODE -ne 0) { throw 'Worker fault injection failed.' }
    docker compose restart redis
    if ($LASTEXITCODE -ne 0) { throw 'Redis restart failed.' }
    for ($attempt = 0; $attempt -lt 15; $attempt++) {
        if ((docker compose exec -T redis redis-cli PING) -eq 'PONG') { break }
        Start-Sleep -Seconds 1
    }
    if ((docker compose exec -T redis redis-cli EXISTS $key) -ne '1') { throw 'Redis did not restore the delayed job.' }

    # Simulate losing the delayed job after restart. Touch only the fixture ID.
    docker compose exec -T redis redis-cli ZREM bull:sellflow-system:delayed $job | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Delayed fixture removal failed.' }
    docker compose exec -T redis redis-cli DEL $key | Out-Null
    if ($LASTEXITCODE -ne 0 -or (docker compose exec -T redis redis-cli EXISTS $key) -ne '0') { throw 'Fixture job still exists.' }
    Run-Recovery 'concurrent'
    docker compose run --rm --no-deps -v $claimMount worker node --import tsx worker/claim-test.ts $run
    if ($LASTEXITCODE -ne 0) { throw 'Concurrent claim check failed.' }
    Run-Recovery 'paused'

    docker compose up -d --no-deps worker
    if ($LASTEXITCODE -ne 0) { throw 'Worker restart failed.' }
    Start-Sleep -Seconds 3
    Run-Recovery 'check-paused'
    Run-Recovery 'resume'

    $finished = $false
    for ($attempt = 0; $attempt -lt 25 -and -not $finished; $attempt++) {
        docker compose run --rm --no-deps -v $recoveryMount db node --import tsx prisma/automation-recovery.ts $run verify
        if ($LASTEXITCODE -eq 0) { $finished = $true }
        elseif ($LASTEXITCODE -ne 2) { throw 'Recovery assertions failed.' }
        else { Start-Sleep -Seconds 1 }
    }
    if (-not $finished) { throw 'Recovered jobs did not finish.' }
} finally {
    docker compose up -d --no-deps redis worker
    if ($null -ne $run) {
        docker compose run --rm --no-deps -v $fixtureMount db node --import tsx prisma/auth-test-fixtures.ts $run
        if ($LASTEXITCODE -ne 0) { throw 'Fixture cleanup failed.' }
    }
}
