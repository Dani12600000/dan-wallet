<#
  Publica uma versao nova no GitHub, em dois passos:
    powershell -ExecutionPolicy Bypass -File scripts/release.ps1            (prepara um rascunho, que so o dono ve)
    powershell -ExecutionPolicy Bypass -File scripts/release.ps1 -Publicar  (mostra-o a toda a gente)

  Antes: sobe a versao em app/nome.json, escreve o que mudou em NOVIDADES.md, e faz commit e push.

  O APK faz-se neste computador, porque a chave que o assina nunca sai daqui.
  Os instaladores do computador fazem-se no GitHub.
#>
param([switch]$Publicar)
$ErrorActionPreference = 'Stop'

$dono = 'Dani12600000'
$env:GH_REPO = "$dono/dan-wallet"
$raiz = Split-Path $PSScriptRoot -Parent
$versao = (Get-Content "$raiz\app\nome.json" -Raw | ConvertFrom-Json).versao
$etiqueta = "v$versao"

function Confirmar([string]$Falha) { if ($LASTEXITCODE -ne 0) { throw $Falha } }

# So para este script: nao muda a conta ativa.
$antes = $env:GH_TOKEN
$env:GH_TOKEN = gh auth token --user $dono
Confirmar "Falta entrar no GitHub com a conta $dono."
Push-Location $raiz
try {
  $existente = gh release list --limit 100 --json 'tagName,isDraft' | ConvertFrom-Json | ForEach-Object { $_ } | Where-Object { $_.tagName -eq $etiqueta }
  Confirmar 'Nao consegui ver as releases.'
  if ($existente -and -not $existente.isDraft) { throw "A $etiqueta ja esta publicada. Sobe a versao em app/nome.json." }

  if ($Publicar) {
    if (-not $existente) { throw "Ainda nao ha rascunho da $etiqueta. Corre primeiro este script sem -Publicar." }
    $tem = (gh release view $etiqueta --json assets | ConvertFrom-Json).assets.name
    $nome = "Dan-Wallet-$versao"
    $falta = @("$nome-android.apk", "$nome-windows.exe", "$nome-windows.exe.blockmap", 'latest.yml', "$nome-linux.deb", "$nome-linux.AppImage", 'latest-linux.yml', "$nome-mac-arm64.dmg", "$nome-mac-x64.dmg") | Where-Object { $tem -notcontains $_ }
    # Com ficheiros a menos, as atualizacoes falhavam a quem ja tem o programa.
    if ($falta) { throw "Falta na release: $($falta -join ', '). Ve se a tarefa do GitHub ja acabou." }
    gh release edit $etiqueta --draft=false --latest
    Confirmar 'Nao consegui publicar.'
    return
  }

  if (git status --porcelain) { throw 'Ha alteracoes por gravar. Faz commit primeiro.' }
  git fetch --quiet origin main
  Confirmar 'Nao consegui falar com o GitHub.'
  $commit = git rev-parse HEAD
  if ($commit -ne (git rev-parse origin/main)) { throw 'O que esta aqui nao e o que esta no GitHub. Faz push primeiro.' }

  $texto = [IO.File]::ReadAllText("$raiz\NOVIDADES.md") -replace "`r", ''
  $parte = [regex]::Match($texto, "(?ms)^## $([regex]::Escape($versao))\n(.*?)(?=^## |\z)")
  if (-not $parte.Success -or -not $parte.Groups[1].Value.Trim()) { throw "Falta a $versao em NOVIDADES.md." }

  npm run tipos
  Confirmar 'Os tipos nao passam.'
  npm test
  Confirmar 'Os testes nao passam.'
  & "$PSScriptRoot\apk.ps1" -Real

  $pasta = Join-Path ([IO.Path]::GetTempPath()) "dan-wallet-$versao"
  New-Item -ItemType Directory -Force $pasta | Out-Null
  $apk = Join-Path $pasta "Dan-Wallet-$versao-android.apk"
  Copy-Item "$raiz\apk\dan-wallet.apk" $apk -Force
  $notas = Join-Path $pasta 'novidades.md'
  [IO.File]::WriteAllText($notas, $parte.Groups[1].Value.Trim())

  if ($existente) { gh release edit $etiqueta --target $commit --notes-file $notas }
  else { gh release create $etiqueta --draft --target $commit --title "Dan-Wallet $versao" --notes-file $notas }
  Confirmar 'Nao consegui criar o rascunho.'
  gh release upload $etiqueta $apk --clobber
  Confirmar 'Nao consegui enviar o APK.'
  gh workflow run computador.yml --ref main -f "release=$etiqueta"
  Confirmar 'Nao consegui iniciar a tarefa dos instaladores.'
  Remove-Item $pasta -Recurse -Force -Confirm:$false
  Write-Host "`nRascunho da $etiqueta criado. Quando a tarefa acabar (uns 5 minutos), corre este script com -Publicar."
} finally {
  Pop-Location
  $env:GH_TOKEN = $antes
}
