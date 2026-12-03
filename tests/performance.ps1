$ErrorActionPreference='Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$dockerCommand = Get-Command docker.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
$docker = if ($dockerCommand) { $dockerCommand.Source } else {
    Join-Path ([Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)) 'Programs\DockerDesktop\resources\bin\docker.exe'
}
if (-not $dockerCommand -and -not (Test-Path -LiteralPath $docker)) { throw 'Docker CLI is required.' }
function Get-AuditPort {
    $listener=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0)
    $listener.Start()
    try { $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}
# Run against a fresh Compose project and restore the caller's environment on exit.
$envKeys = @('WEB_HOST_PORT', 'MAILPIT_HOST_PORT', 'NEXTAUTH_URL', 'NEXTAUTH_SECRET',
    'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'COMPOSE_PROGRESS')
$previousEnv = @{}
foreach ($key in $envKeys) { $previousEnv[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }
$composeName='sellflow-audit-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$webPort=Get-AuditPort
$mailPort=Get-AuditPort
while ($mailPort -eq $webPort) { $mailPort=Get-AuditPort }
$env:WEB_HOST_PORT="$webPort"
$env:MAILPIT_HOST_PORT="$mailPort"
$env:NEXTAUTH_URL="http://localhost:$webPort"
$env:NEXTAUTH_SECRET=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$env:GOOGLE_CLIENT_ID=''
$env:GOOGLE_CLIENT_SECRET=''
$env:COMPOSE_PROGRESS='quiet'
$seed=@'
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
const db = new PrismaClient();
const companyId = "audit-load-company";
const storeId = "audit-load-store";
const users = Array.from({ length: 20 }, (_, i) => ({
    id: "audit-load-user-" + i,
    token: randomBytes(32).toString("base64url"),
    email: "audit-load-" + i + "@example.test",
}));
try {
    await db.company.create({ data: { id: companyId, slug: companyId, name: "SellFlow performance fictive" } });
    await db.store.create({ data: {
        id: storeId, companyId, name: "Boutique performance", city: "Casablanca",
        address: "1 rue Exemple", contactPhone: "+212600000090", contactEmail: "audit@example.test",
    } });
    await db.user.createMany({ data: users.map(({ id, email }) => ({ id, email, name: id, emailVerified: new Date() })) });
    await db.membership.createMany({ data: users.map(({ id }) => ({ companyId, userId: id, role: "MERCHANT" })) });
    await db.session.createMany({ data: users.map(({ id, token }) => ({
        sessionToken: token, userId: id, expires: new Date(Date.now() + 3600000),
    })) });
    for (let offset = 0; offset < 10000; offset += 500) {
        const cohort = Array.from({ length: 500 }, (_, n) => offset + n);
        await db.customer.createMany({ data: cohort.map((i) => ({
            id: "audit-load-customer-" + i, companyId, name: "Client de test " + i,
            phone: "+2126" + String(i).padStart(8, "0"),
        })) });
        await db.order.createMany({ data: cohort.map((i) => ({
            id: "audit-load-order-" + i, companyId, storeId, customerId: "audit-load-customer-" + i,
            reference: "LOAD-" + i, shippingAddress: "1 rue Exemple", shippingCity: i % 2 ? "Rabat" : "Casablanca",
            codAmount: "249.00", confirmationStatus: ["TO_PROCESS", "PENDING", "CONFIRMED", "CANCELLED"][i % 4],
            createdAt: new Date(Date.now() - (i % 7) * 86400000),
        })) });
        await db.orderItem.createMany({ data: cohort.map((i) => ({
            companyId, orderId: "audit-load-order-" + i, label: "Article de test",
            quantity: 2, unitPrice: "124.50",
        })) });
    }
    console.log(JSON.stringify({ companyId, orders: await db.order.count({ where: { companyId } }), tokens: users.map(x => x.token) }));
} finally {
    await db.$disconnect();
}
'@
$bench=@'
import { readFileSync } from "node:fs";

const { companyId, orders, tokens } = JSON.parse(readFileSync(0, "utf8"));
const origin = process.env.NEXTAUTH_URL;
const root = origin + "/espace/" + companyId;
const routes = { commandes: /Commandes COD/, pilotage: /Tableau de bord/, finances: /Finances/, livraisons: /Prêtes à expédier/ };
const requests = Object.entries(routes);
if (orders !== 10000 || tokens.length !== 20) throw new Error("Incorrect benchmark fixture.");
async function sample(token, [route, page]) {
    const started = performance.now();
    try {
        const response = await fetch(root + "/" + route, {
            redirect: "manual",
            headers: { Cookie: "next-auth.session-token=" + token, Accept: "text/html" },
            signal: AbortSignal.timeout(15000),
        });
        const html = await response.text();
        return { route, elapsed: performance.now() - started, ok: response.status === 200 && page.test(html), status: response.status };
    } catch {
        return { route, elapsed: performance.now() - started, ok: false, status: "timeout or network error" };
    }
}
const warmups = await Promise.all(requests.map((route) => sample(tokens[0], route)));
for (const warm of warmups) if (!warm.ok) throw new Error("Unable to load benchmark route " + warm.route + ": " + warm.status);
const samples = (await Promise.all(tokens.map(async (token, index) => {
    const measurements = [];
    for (let round = 0; round < 5; round++) {
        for (let step = 0; step < requests.length; step++) {
            measurements.push(await sample(token, requests[(index + step + round) % requests.length]));
        }
    }
    return measurements;
}))).flat();
function summary(rows) {
    const sorted = rows.map(({ elapsed }) => elapsed).sort((a,b) => a-b);
    const failures = rows.filter(({ ok }) => !ok);
    return {
        requests: rows.length,
        failures: failures.length,
        failureStatuses: [...new Set(failures.map(({status}) => status))],
        p95ms: Math.round(sorted[Math.ceil(sorted.length * .95) - 1]),
        below2sPct: Math.round(1000 * rows.filter(({ elapsed, ok }) => ok && elapsed < 2000).length / rows.length) / 10,
    };
}
const overall = summary(samples);
console.log(JSON.stringify({
    orders, simultaneousUsers: tokens.length, overall,
    routes: Object.fromEntries(requests.map(([route]) => [route, summary(samples.filter(x => x.route === route))])),
}, null, 2));
if (overall.failures || overall.below2sPct < 95) process.exitCode = 1;
'@
Push-Location -LiteralPath $project
try {
    Write-Output 'Starting a disposable Docker Compose project for the load test.'
    & $docker compose -p $composeName up -d --build --wait --wait-timeout 120
    if ($LASTEXITCODE -ne 0) { throw 'The isolated audit stack did not start.' }
    Write-Output 'Seeding 10,000 fictional orders and 20 independent merchant sessions.'
    $fixtureJson = ($seed | & $docker compose -p $composeName run --rm --no-deps -T db node --input-type=module - | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'The isolated benchmark fixture failed.' }
    $fixtureJson | & node.exe --input-type=module -e $bench
    if ($LASTEXITCODE -ne 0) { throw 'The benchmark did not complete.' }
} finally {
    try {
        & $docker compose -p $composeName down --volumes
        if ($LASTEXITCODE -ne 0) { throw 'Isolated audit stack cleanup failed.' }
    } finally {
        foreach ($key in $envKeys) { [Environment]::SetEnvironmentVariable($key, $previousEnv[$key], 'Process') }
        Pop-Location
    }
}
