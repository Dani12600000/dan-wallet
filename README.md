# Dan-Wallet

Uma carteira para o dinheiro físico: quantas notas e moedas tens, quanto somam, e quem deve a quem. Os teus dados ficam no teu telemóvel. Não há contas, nem login, nem servidores.

## De onde vem

Começou por ser um projeto pessoal: a carteira do Dan, e daí o nome Dan Wallet. Servia só para eu saber quanto dinheiro trazia comigo e o que me deviam. Foi crescendo, e achei melhor deixá-la pública, para quem lhe quiser dar uso.

## O que faz

- **Carteira:** sabe quantas notas e moedas tens de cada valor e, ao gastar ou receber, propõe as que entregas e o troco.
- **Câmara:** conta as notas e moedas que estão à frente do telemóvel, ao vivo e sem internet, e confere o troco. Ainda não reconhece as notas de 100, 200 e 500 €.
- **Dívidas:** quem te deve e a quem deves, com pagamentos em partes, data-limite e uma imagem para enviar à pessoa. Os juros são opcionais, com a percentagem e o mínimo que escolheres.
- **Contas:** separa dinheiro de donos diferentes que anda na mesma carteira.
- **Histórico:** pesquisar, corrigir e apagar registos antigos. O resto recalcula-se sozinho.
- **Computador:** faz quase tudo o mesmo numa página no computador, ligada ao telemóvel pela rede de casa.
- **Privacidade:** esconder os valores, abrir com a impressão digital e cópias de segurança.

É para Android, em português e só com euros.

## Como está organizado

- `nucleo/`: regras do dinheiro e base de dados, em TypeScript puro, com testes.
- `app/`: a app, em Expo. O nome visível está em `app/nome.json`.
- `pc/`: o programa do computador, que recebe os dados da app e os mostra numa página.
- `treino/`: ensinar a câmara a reconhecer notas e moedas, em Python.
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

Os dois últimos geram `apk/dan-wallet.apk` (a app a sério) e `apk/dan-wallet-testes.apk` (app separada, com dados próprios). Com `-Instalar`, instalam no telemóvel ligado por cabo. O primeiro precisa da chave de assinatura (mais abaixo); para experimentar, usa o segundo. Precisam do JDK 17 em `%USERPROFILE%\.jdks` e do Android SDK em `%LOCALAPPDATA%\Android\Sdk`.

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

## Câmara

A câmara é um módulo próprio (`app/modules/contador`, em Kotlin): corre em cada imagem duas redes pequenas, no telemóvel e sem internet. A primeira (YOLOX-Nano) encontra as notas e moedas; a segunda diz o valor de cada moeda, vista de perto, ou que afinal não é uma. As regras que juntam várias imagens seguidas e comparam os tamanhos das moedas estão em `nucleo/src/camara.ts`. O que se conta só entra na carteira ao gravar um Gastei ou um Recebi.

Quando se corrige uma fotografia, ela segue para o computador emparelhado e fica em `Documentos\Carteira\exemplos`, sem cifra. Podes apagá-las à vontade. Para treinar com elas:

```powershell
python treino/enganos.py
python treino/moedas.py
python treino/exportar.py
python treino/avaliar.py
```

`enganos.py` procura, em fotografias sem dinheiro, o que a versão atual toma por dinheiro, e as redes aprendem com isso. `moedas.py` demora uns 8 minutos e ensina a distinguir as moedas. Para encontrar melhor as peças, ou para as notas, corre antes `python treino/treinar.py 3000 --continuar`, que demora perto de 40, e `exportar.py` antes de procurar os enganos.

Precisa de uma placa NVIDIA e das imagens e ferramentas em `%USERPROFILE%\.carteira-treino`, que ficam fora do Git: usa o Python de `venv\Scripts` dessa pasta. `preparar.py` junta as imagens descarregadas. Depois de exportar, gera um APK novo.

O modelo vem do [YOLOX](https://github.com/Megvii-BaseDetection/YOLOX) (Apache 2.0). As imagens são dos conjuntos `davidemartinelli710/euro-coins-and-bills` (MIT) e `janstaffa/euro-coins-dataset` (Apache 2.0), no Kaggle, e `3v3r51nc3/eurocoin-vision-dataset` (MIT), no Hugging Face. As fotografias sem dinheiro são do conjunto [COCO](https://cocodataset.org) (val2017), só para treinar.

## Chave de assinatura

A app a sério é assinada com a chave em `%USERPROFILE%\.dan-wallet` (`chave.p12` e `chave.properties`). Nunca entra no Git. Sem ela não é possível atualizar a app instalada, por isso guarda uma cópia da pasta inteira fora deste computador. `scripts/impressao-da-chave.txt` é pública e serve só para confirmar que a chave é a certa.

## Base de dados

As migrações estão em `nucleo/src/bd/migracoes.ts`. Uma migração já instalada num telemóvel nunca se altera: acrescenta-se outra.
