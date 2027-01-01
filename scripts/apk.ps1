<#
  Gera um APK de release e, com -Instalar, instala-o no aparelho ligado.
    powershell -ExecutionPolicy Bypass -File scripts/apk.ps1          (app de testes)
    powershell -ExecutionPolicy Bypass -File scripts/apk.ps1 -Real    (app de uso real)

  A app real e assinada com a chave definitiva, em %USERPROFILE%\.dan-wallet.
  Se essa chave se perder, nao ha forma de atualizar a app sem a desinstalar.

  Compila numa copia em C:\dw: as ferramentas nativas do Android falham no
  Windows com caminhos compridos. Essa pasta pode ser apagada a vontade.
#>
param(
  [string]$Abi = 'arm64-v8a',
  [string]$Copia = 'C:\dw',
  [switch]$Real,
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
$env:VARIANTE = if ($Real) { 'real' } else { 'testes' }
$env:DAN_WALLET_CHAVE = "$env:USERPROFILE\.dan-wallet\chave.properties"
if ($Real -and -not (Test-Path $env:DAN_WALLET_CHAVE)) { throw "Falta a chave definitiva em $env:DAN_WALLET_CHAVE. Repoe a copia que guardaste; nao cries outra." }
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
robocopy $raiz $Copia /MIR /XD node_modules .git .expo apk dist pronto instaladores "$raiz\app\android" "$Copia\app\android" /XF '.copia-*' /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -ge 8) { throw 'Falhou: Copiar o projeto' }

# So reinstala ou recria o projeto Android quando o que os define mudou.
function Test-Mudou([string]$Nome, [string[]]$Ficheiros, [string]$Extra = '') {
  $script:soma = $Extra + (($Ficheiros | ForEach-Object { (Get-FileHash $_).Hash }) -join '')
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
    if (Test-Mudou 'android' (@('..\package-lock.json', 'package.json', 'app.config.ts', 'nome.json') + (Get-ChildItem assets, plugins -File -ErrorAction SilentlyContinue).FullName) "$env:VARIANTE$env:DAN_WALLET_ATUALIZACOES") {
      Invoke-Passo 'Projeto Android' { npx expo prebuild --platform android --no-install --clean }
      Set-Content $registo $soma
    }
    Push-Location android
    try {
      # O Gradle so ve mudancas em app/. Sem isto, uma mudanca so em nucleo/ nao entrava no APK.
      $pacote = Join-Path $app 'android\app\build\generated\assets\react'
      if (Test-Path $pacote) { Remove-Item $pacote -Recurse -Force -Confirm:$false }
      # useLegacyPackaging comprime as bibliotecas nativas: o APK fica com quase metade do tamanho.
      Invoke-Passo 'Compilar' { .\gradlew.bat :app:assembleRelease --init-script "$Copia\scripts\caminhos-curtos.gradle" "-PreactNativeArchitectures=$Abi" "-Pexpo.useLegacyPackaging=true" --max-workers=2 --no-daemon --console=plain }
    } finally { Pop-Location }
  } finally { Pop-Location }
} finally { Pop-Location }

$pasta = New-Item -ItemType Directory -Force (Join-Path $raiz 'apk')
$feito = Join-Path $app 'android\app\build\outputs\apk\release\app-release.apk'
if ($Real) {
  # Confirma a chave antes de entregar o APK: com outra, o Android recusava a atualizacao.
  $esperada = (Get-Content "$PSScriptRoot\impressao-da-chave.txt" -Raw).Trim()
  $assinador = Get-ChildItem "$env:ANDROID_HOME\build-tools\*\apksigner.bat" | Select-Object -Last 1
  $certificado = (& $assinador.FullName verify --print-certs $feito) -join "`n"
  if ($LASTEXITCODE -ne 0 -or $certificado -notmatch $esperada) { throw 'O APK nao esta assinado com a chave definitiva.' }
}
$apk = Join-Path $pasta $(if ($Real) { 'dan-wallet.apk' } else { 'dan-wallet-testes.apk' })
Copy-Item $feito $apk -Force
Write-Host "APK: $apk"

if ($Instalar) {
  Invoke-Passo 'Instalar' { & "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk }
}
