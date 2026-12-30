$ErrorActionPreference = 'Stop'

$projectUrl = 'https://ktdbrvbcffxnsqiwpjmm.supabase.co'
$databasePassword = Read-Host 'Digite a senha do banco PostgreSQL do Supabase'

if ([string]::IsNullOrWhiteSpace($databasePassword)) {
    throw 'A senha do banco nao pode ficar vazia.'
}

$databasePasswordEncoded = [Uri]::EscapeDataString($databasePassword)

$randomGenerator = [Security.Cryptography.RandomNumberGenerator]::Create()
$randomBytes = New-Object byte[] 32
$randomGenerator.GetBytes($randomBytes)
$randomGenerator.Dispose()
$platformToken = ($randomBytes | ForEach-Object { $_.ToString('x2') }) -join ''

$databaseUrl = "postgresql://postgres:$databasePasswordEncoded@db.ktdbrvbcffxnsqiwpjmm.supabase.co:5432/postgres"

$content = @"
NODE_ENV=development
HOST=127.0.0.1
API_PORT=3001
DATABASE_URL=$databaseUrl
DATABASE_SSL=true
APP_ORIGIN=http://127.0.0.1:5173
PLATFORM_ADMIN_TOKEN=$platformToken
TRUST_PROXY=false
"@

Set-Content -Path '.env' -Value $content.TrimStart() -Encoding utf8
Write-Host 'Arquivo .env criado. A senha e o token administrativo nao foram exibidos.'
Write-Host "Supabase URL configurada: $projectUrl"
