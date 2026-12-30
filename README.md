# dan-wallet

App Android de uso pessoal para o dinheiro físico na carteira e as dívidas com outras pessoas.

- `nucleo/`: regras do dinheiro e base de dados, em TypeScript puro, com testes.
- `app/`: a app, em Expo. O nome visível está em `app/nome.json`.
- `scripts/`: gerar e instalar o APK.
- `IDEIAS.md`: sugestões por fazer.

## Comandos

```powershell
npm install
npm test
npm run tipos
powershell -ExecutionPolicy Bypass -File scripts/apk.ps1 -Real
powershell -ExecutionPolicy Bypass -File scripts/apk.ps1
```

Os dois últimos geram `apk/carteira.apk` (a app a sério) e `apk/carteira-testes.apk` (app separada, com dados próprios). Com `-Instalar`, instalam no telemóvel ligado por cabo. Precisam do JDK 17 em `%USERPROFILE%\.jdks` e do Android SDK em `%LOCALAPPDATA%\Android\Sdk`.

Em cada versão nova, aumenta `version` e `versionCode` em `app/app.config.ts`.

## Chave de assinatura

A app a sério é assinada com a chave em `%USERPROFILE%\.dan-wallet` (`chave.p12` e `chave.properties`). Nunca entra no Git. Sem ela não é possível atualizar a app instalada, por isso guarda uma cópia da pasta inteira fora deste computador. `scripts/impressao-da-chave.txt` é pública e serve só para confirmar que a chave é a certa.

## Base de dados

As migrações estão em `nucleo/src/bd/migracoes.ts`. Uma migração já instalada num telemóvel nunca se altera: acrescenta-se outra.
