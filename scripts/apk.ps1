<#
  Gera o APK de testes e, com -Instalar, instala-o no aparelho ligado.
  Funciona sem o servidor do Expo: e uma versao de release, com a chave de testes.
    powershell -ExecutionPolicy Bypass -File scripts/apk.ps1 -Instalar

  Compila numa copia em C:\dw: as ferramentas nativas do Android falham no
  Windows com caminhos compridos. Essa pasta pode ser apagada a vontade.
#>
param(
  [string]$Abi = 'arm64-v8a',
  [string]$Copia = 'C:\dw',
  [switch]$Instalar
)
$ErrorActionPreference = 'Stop'

$raiz = Split-Path $PSScriptRoot -Parent
$app = Join-Path $Copia 'app'
$jdk = Get-ChildItem "$env:USERPROFILE\.jdks" -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Select-Object -Last 1
if (-not $jdk) { throw "Falta o JDK 17 em $env:USERPROFILE\.jdks" }

# So valem para este script; nao mudam o Java nem o Android do resto do PC.
$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:VARIANTE = 'testes'
$env:NODE_ENV = 'production'
$env:EXPO_NO_TELEMETRY = '1'
$env:CI = '1'

function Invoke-Passo([string]$Nome, [scriptblock]$Passo) {
  Write-Host "== $Nome"
  & $Passo
  if ($LASTEXITCODE -ne 0) { throw "Falhou: $Nome" }
}

# O robocopy apaga na copia o que ja nao existe no projeto: so pode correr numa pasta nossa.
$marca = Join-Path $Copia '.copia-dan-wallet'
if ((Test-Path $Copia) -and -not (Test-Path $marca)) { throw "$Copia ja existe e nao foi criada por este script. Usa -Copia com outra pasta." }
New-Item -ItemType Directory -Force $Copia | Out-Null
New-Item -ItemType File -Force $marca | Out-Null

Write-Host '== Copiar o projeto'
robocopy $raiz $Copia /MIR /XD node_modules .git .expo apk dist "$raiz\app\android" "$Copia\app\android" /XF '.copia-*' /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -ge 8) { throw 'Falhou: Copiar o projeto' }

# So reinstala ou recria o projeto Android quando o que os define mudou.
function Test-Mudou([string]$Nome, [string[]]$Ficheiros) {
  $script:soma = ($Ficheiros | ForEach-Object { (Get-FileHash $_).Hash }) -join ''
  $script:registo = Join-Path $Copia ".copia-$Nome"
  -not ((Test-Path $registo) -and (Get-Content $registo -Raw).Trim() -eq $soma)
}

Push-Location $Copia
try {
  if (Test-Mudou 'dependencias' @('package-lock.json')) {
    Invoke-Passo 'Dependencias' { npm ci --no-audit --no-fund }
    Set-Content $registo $soma
  }
  Push-Location app
  try {
    if (Test-Mudou 'android' (@('..\package-lock.json', 'package.json', 'app.config.ts', 'nome.json') + (Get-ChildItem assets, plugins -File -ErrorAction SilentlyContinue).FullName)) {
      Invoke-Passo 'Projeto Android' { npx expo prebuild --platform android --no-install --clean }
      Set-Content $registo $soma
    }
    Push-Location android
    try {
      Invoke-Passo 'Compilar' { .\gradlew.bat :app:assembleRelease --init-script "$Copia\scripts\caminhos-curtos.gradle" "-PreactNativeArchitectures=$Abi" --max-workers=2 --no-daemon --console=plain }
    } finally { Pop-Location }
  } finally { Pop-Location }
} finally { Pop-Location }

$pasta = New-Item -ItemType Directory -Force (Join-Path $raiz 'apk')
$apk = Join-Path $pasta 'carteira-testes.apk'
Copy-Item (Join-Path $app 'android\app\build\outputs\apk\release\app-release.apk') $apk -Force
Write-Host "APK: $apk"

if ($Instalar) {
  Invoke-Passo 'Instalar' { & "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk }
}
