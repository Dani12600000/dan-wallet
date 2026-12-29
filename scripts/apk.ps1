<#
  Gera o APK de testes e, com -Instalar, instala-o no aparelho ligado.
  Funciona sem o servidor do Expo: e uma versao de release, com a chave de testes.
    powershell -ExecutionPolicy Bypass -File scripts/apk.ps1 -Instalar
#>
param(
  [string]$Abi = 'arm64-v8a',
  [switch]$Instalar
)
$ErrorActionPreference = 'Stop'

$raiz = Split-Path $PSScriptRoot -Parent
$app = Join-Path $raiz 'app'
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

Push-Location $app
try {
  Invoke-Passo 'Projeto Android' { npx expo prebuild --platform android --no-install --clean }
  Push-Location android
  try {
    Invoke-Passo 'Compilar' { .\gradlew.bat :app:assembleRelease "-PreactNativeArchitectures=$Abi" --max-workers=2 --no-daemon --console=plain }
  } finally { Pop-Location }
} finally { Pop-Location }

$pasta = New-Item -ItemType Directory -Force (Join-Path $raiz 'apk')
$apk = Join-Path $pasta 'carteira-testes.apk'
Copy-Item (Join-Path $app 'android\app\build\outputs\apk\release\app-release.apk') $apk -Force
Write-Host "APK: $apk"

if ($Instalar) {
  Invoke-Passo 'Instalar' { & "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk }
}
