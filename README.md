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
powershell -ExecutionPolicy Bypass -File scripts/apk.ps1 -Instalar
```

O último precisa do JDK 17 em `%USERPROFILE%\.jdks` e do Android SDK em `%LOCALAPPDATA%\Android\Sdk`.

## Base de dados

As migrações estão em `nucleo/src/bd/migracoes.ts`. Uma migração já instalada num telemóvel nunca se altera: acrescenta-se outra.
