# dan-wallet

App Android de uso pessoal para o dinheiro físico na carteira e as dívidas com outras pessoas.

- `nucleo/`: regras do dinheiro e base de dados, em TypeScript puro, com testes.
- `app/`: a app, em Expo. O nome visível está em `app/nome.json`.
- `pc/`: o programa do computador, que recebe os dados da app e os mostra numa página.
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

## No computador

Abre `Abrir no computador.cmd` com dois cliques (ou `npm run computador`). A página abre no browser e pede a palavra-passe das cópias; a janela preta tem de ficar aberta. Na app, Definições → Computador → Emparelhar lê o QR da página, uma única vez.

A partir daí ligam-se sozinhos na mesma rede, com a app aberta: o que se faz na página entra no telemóvel, e o que muda no telemóvel aparece na página. Os dados a sério estão só no telemóvel, que recusa o que não bater certo.

A página mostra a última cópia com os pedidos à espera já aplicados (`pc/src/vista.ts`), pelas mesmas regras que a app usa para os gravar (`nucleo/src/bd/remoto.ts`). Para um pedido novo, acrescenta-o a `nucleo/src/remoto.ts` e sobe `VERSAO_REMOTO`: uma app antiga não recebe pedidos que não sabe gravar.

- **Na rede**, cada pedido e cada resposta vão cifrados em AES-256-GCM com uma chave combinada ao emparelhar. A chave fica na zona segura do Android e, no computador, em `ligacao.segredo`, cifrada com a palavra-passe. O programa só ouve na placa de rede escolhida, e a página só abre neste computador.
- **As cópias** ficam em `Documentos\Carteira`, cifradas com a palavra-passe (scrypt e AES-256-GCM). Sem a palavra-passe não há forma de as abrir. Os dados decifrados só existem em memória; os CSV exportados não vão cifrados. Das cópias automáticas (`-auto`) fica a última de cada dia; as outras nunca se apagam sozinhas.
- **O olho** da página é independente do da app. Os valores são tapados no programa, antes de a página sair (`moldura`, em `pc/src/paginas.ts`), e só a palavra-passe os volta a mostrar.
- O formato dos pedidos está em `nucleo/src/ligacao.ts` e o dos ficheiros em `pc/src/cofre.ts`.
- Para experimentar sem mexer nas cópias a sério, define `CARTEIRA_PASTA` com outra pasta.

## Chave de assinatura

A app a sério é assinada com a chave em `%USERPROFILE%\.dan-wallet` (`chave.p12` e `chave.properties`). Nunca entra no Git. Sem ela não é possível atualizar a app instalada, por isso guarda uma cópia da pasta inteira fora deste computador. `scripts/impressao-da-chave.txt` é pública e serve só para confirmar que a chave é a certa.

## Base de dados

As migrações estão em `nucleo/src/bd/migracoes.ts`. Uma migração já instalada num telemóvel nunca se altera: acrescenta-se outra.
