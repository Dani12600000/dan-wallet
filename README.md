# Dan-Wallet

Uma carteira para o dinheiro físico: quantas notas e moedas tens, quanto somam, e quem deve a quem. Os teus dados ficam no teu telemóvel. Não há contas, nem login, nem servidores. A única coisa que vai à internet é a pergunta ao GitHub se há uma versão nova, e não leva nada teu.

## Descarregar

Está tudo na [última versão](https://github.com/Dani12600000/dan-wallet/releases/latest), em "Assets":

- **Telemóvel Android:** o ficheiro que acaba em `android.apk`. Precisa do Android 7 ou mais recente e de um processador de 64 bits, como têm quase todos. O telemóvel pede autorização para instalar, por não vir da Play Store.
- **Windows:** `windows.exe`.
- **Linux:** `linux.deb` (Ubuntu, Debian e Mint) ou `linux.AppImage` (os outros).
- **Mac:** `mac-arm64.dmg` (Apple Silicon, M1 ou mais recente) ou `mac-x64.dmg` (Intel).

O programa do computador é opcional. Ainda não é assinado, por isso o sistema avisa da primeira vez: vê [No computador](#no-computador).

## De onde vem

Começou por ser um projeto pessoal: a carteira do Dan, e daí o nome Dan Wallet. Servia só para eu saber quanto dinheiro trazia comigo e o que me deviam. Foi crescendo, e achei melhor deixá-la pública, para quem lhe quiser dar uso.

## O que faz

- **Carteira:** sabe quantas notas e moedas tens de cada valor e, ao gastar ou receber, propõe as que entregas e o troco.
- **Câmara:** conta as notas e moedas que estão à frente do telemóvel, ao vivo e sem internet, e confere o troco. As notas de 200 e 500 € foram testadas com poucas fotografias: confirma sempre o valor.
- **Dívidas:** quem te deve e a quem deves, com pagamentos em partes, data-limite e uma imagem para enviar à pessoa. Os juros são opcionais, com a percentagem e o mínimo que escolheres.
- **Contas:** separa dinheiro de donos diferentes que anda na mesma carteira.
- **Gráficos:** para onde foi o dinheiro, por categorias, o que entrou e saiu em cada mês, quanto havia na carteira e quem te deve.
- **Histórico:** pesquisar, corrigir e apagar registos antigos. O resto recalcula-se sozinho.
- **Computador:** faz quase tudo o mesmo num programa para Windows, Linux e Mac, ligado ao telemóvel pela rede de casa.
- **Privacidade:** esconder os valores, abrir com a impressão digital e cópias de segurança.

É para Android, em português e só com euros.

## Como está organizado

- `nucleo/`: regras do dinheiro e base de dados, em TypeScript puro, com testes.
- `app/`: a app, em Expo. O nome visível e a versão estão em `app/nome.json`.
- `pc/`: o programa do computador: recebe os dados da app e mostra-os numa página, dentro de uma janela própria.
- `treino/`: ensinar a câmara a reconhecer notas e moedas, em Python.
- `scripts/`: gerar e instalar o APK, e publicar versões.
- `NOVIDADES.md`: o que mudou em cada versão.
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

## Publicar uma versão

O telemóvel e o computador têm sempre o mesmo número. Sobe `versao` em `app/nome.json`, escreve o que mudou em `NOVIDADES.md`, faz commit e push, e corre:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/release.ps1
powershell -ExecutionPolicy Bypass -File scripts/release.ps1 -Publicar
```

O primeiro corre os testes, faz o APK e cria no GitHub uma release em rascunho, que só o dono vê. O GitHub junta-lhe os instaladores do computador em uns minutos. O segundo confirma que não falta nenhum ficheiro e publica-a. Só a partir daí é que as apps a encontram, e só se o repositório for público.

- **No telemóvel**, a app avisa no início, descarrega o APK e abre a instalação do Android (`app/src/atualizar.ts`). O Android só aceita versões assinadas com a mesma chave. O Play Protect da Google pode propor analisar a app, por não vir da Play Store; é normal. A app de testes não procura versões.
- **No Windows e no Linux**, o programa descarrega a versão nova sozinho, confere-a e pergunta quando a instala (`pc/src/atualizar.ts`). O `.deb` pede a palavra-passe do computador.
- **No Mac**, só avisa e abre a página: instalar sozinho obriga a uma conta paga da Apple.
- Para simular no emulador, gera a app de testes com `DAN_WALLET_ATUALIZACOES` a apontar para um ficheiro com o formato da resposta do GitHub.

## No computador

Instala o programa e abre-o: pede a palavra-passe das cópias, que escolhes da primeira vez. Na app, Definições → Computador → Emparelhar lê o QR que está em "Telemóvel", uma única vez.

O programa ainda não é assinado, por isso o sistema avisa antes de o abrir pela primeira vez. No Windows, carrega em "Mais informações" e depois em "Executar mesmo assim". No Mac, tenta abri-lo uma vez e autoriza-o em Definições do Sistema → Privacidade e Segurança. Se a firewall perguntar, deixa-o receber ligações na tua rede.

A partir daí ligam-se sozinhos, com a app e o programa abertos, pela rede ou, se ela falhar, por Bluetooth: o que se faz na página entra no telemóvel, e o que muda no telemóvel aparece na página. Os dados a sério estão só no telemóvel, que recusa o que não bater certo.

A página mostra a última cópia com os pedidos à espera já aplicados (`pc/src/vista.ts`), pelas mesmas regras que a app usa para os gravar (`nucleo/src/bd/remoto.ts`). Para um pedido novo, acrescenta-o a `nucleo/src/remoto.ts` e sobe `VERSAO_REMOTO`: uma app antiga não recebe pedidos que não sabe gravar.

- **O caminho:** a app tenta o último endereço conhecido, depois pergunta a toda a rede onde está o computador (`pc/src/procura.ts`) e, por fim, anuncia-se por Bluetooth e espera que o computador se ligue (`pc/src/bluetooth.ts`). Só desiste quando falha tudo. Do lado do telemóvel está em `app/src/computador.ts` e `app/modules/ligacao`.
- **Por Bluetooth** passa o mesmo que pela rede, igualmente cifrado, só que mais devagar. As fotografias da câmara esperam pela rede.
- **Pelos dois caminhos**, cada pedido e cada resposta vão cifrados em AES-256-GCM com uma chave combinada ao emparelhar. A chave fica na zona segura do Android e, no computador, em `ligacao.segredo`, cifrada com a palavra-passe. O programa só ouve na placa de rede escolhida, e a página só abre neste computador.
- **As cópias** ficam em `Documentos\Dan-Wallet`, cifradas com a palavra-passe (scrypt e AES-256-GCM). Sem a palavra-passe não há forma de as abrir. Os dados decifrados só existem em memória; os CSV exportados não vão cifrados. Das cópias automáticas (`-auto`) fica a última de cada dia; as outras nunca se apagam sozinhas.
- **A pasta antiga:** até à versão 0.10.1 chamava-se `Carteira`. Quem já lá tem cópias continua a usá-la (`pc/src/pasta.ts`).
- **O olho** da página é independente do da app. Os valores são tapados no programa, antes de a página sair (`moldura`, em `pc/src/paginas.ts`), e só a palavra-passe os volta a mostrar.
- O formato dos pedidos está em `nucleo/src/ligacao.ts` e o dos ficheiros em `pc/src/cofre.ts`.
- Para experimentar sem mexer nas cópias a sério, define `CARTEIRA_PASTA` com outra pasta.

### Fazer os instaladores

```powershell
npm run computador
npm run instalador
node pc/testes/janela.mjs pc/instaladores/win-unpacked/Dan-Wallet.exe
node pc/testes/bluetooth.mjs
```

O primeiro abre a janela a partir do código. O segundo faz o instalador do sistema onde corre, em `pc/instaladores`. O terceiro abre o programa já feito, numa pasta à parte, e confirma que funciona. O quarto abre o código com um telemóvel Bluetooth a fingir. Os de Linux (`.deb` e AppImage) e de Mac (`.dmg`) fazem-se no GitHub, em Actions → "Programa do computador". A janela está em `pc/src/janela.ts` e os instaladores em `pc/instalador.mjs`.

## Câmara

A câmara é um módulo próprio (`app/modules/contador`, em Kotlin): corre em cada imagem duas redes pequenas, no telemóvel e sem internet. A primeira (YOLOX-Nano) encontra as notas e moedas; a segunda diz o valor de cada moeda, vista de perto, ou que afinal não é uma. As regras que juntam várias imagens seguidas e comparam os tamanhos das moedas estão em `nucleo/src/camara.ts`. O que se conta só entra na carteira ao gravar um Gastei ou um Recebi.

Quando se corrige uma fotografia, ela segue para o computador emparelhado e fica em `exemplos`, na pasta das cópias, sem cifra. O treino procura-as em `Documentos\Carteira`, ou na pasta que estiver em `CARTEIRA_PASTA`. Podes apagá-las à vontade. Para treinar com elas:

```powershell
python treino/enganos.py
python treino/moedas.py
python treino/exportar.py
python treino/avaliar.py
```

`enganos.py` procura, em fotografias sem dinheiro, o que a versão atual toma por dinheiro, e as redes aprendem com isso. `moedas.py` demora uns 8 minutos e ensina a distinguir as moedas. Para encontrar melhor as peças, ou para as notas, corre antes `python treino/treinar.py 3000 --continuar`, que demora perto de 40, e `exportar.py` antes de procurar os enganos.

Precisa de uma placa NVIDIA e das imagens e ferramentas em `%USERPROFILE%\.carteira-treino`, que ficam fora do Git: usa o Python de `venv\Scripts` dessa pasta. `preparar.py` junta as imagens descarregadas. Depois de exportar, gera um APK novo.

O modelo vem do [YOLOX](https://github.com/Megvii-BaseDetection/YOLOX) (Apache 2.0). As imagens são dos conjuntos `davidemartinelli710/euro-coins-and-bills` (MIT) e `janstaffa/euro-coins-dataset` (Apache 2.0), no Kaggle, e `3v3r51nc3/eurocoin-vision-dataset` (MIT), no Hugging Face. As notas de 100 e 200 € vêm sobretudo de `angelocao339/money-count-corr1` (Apache 2.0), no Kaggle, com várias marcas corrigidas em `preparar.py`. As imagens oficiais das notas, com a palavra «specimen», são do [Banco Central Europeu](https://www.ecb.europa.eu/euro/banknotes/images/html/index.pt.html) e servem só para compor cenas de treino. As fotografias de 200 e 500 € com que se mede são da [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Euro_banknotes), e não entram no treino. As fotografias sem dinheiro são do conjunto [COCO](https://cocodataset.org) (val2017), só para treinar.

## Aspeto

As cores estão em `app/src/tema.ts` e repetem-se em `pc/src/estilo.ts`. A letra é a [Gabarito](https://github.com/naipefoundry/gabarito) (SIL Open Font License 1.1): a app leva a do pacote `@expo-google-fonts/gabarito`, e o programa leva a de `pc/src/letra.ts`, que se gera com `python scripts/letra.py`.

## Chave de assinatura

A app a sério é assinada com a chave em `%USERPROFILE%\.dan-wallet` (`chave.p12` e `chave.properties`). Nunca entra no Git. Sem ela não é possível atualizar a app instalada, por isso guarda uma cópia da pasta inteira fora deste computador. `scripts/impressao-da-chave.txt` é pública e serve só para confirmar que a chave é a certa.

## Base de dados

As migrações estão em `nucleo/src/bd/migracoes.ts`. Uma migração já instalada num telemóvel nunca se altera: acrescenta-se outra.

## Licença

O código tem a licença [MIT](LICENSE): podes usá-lo, mudá-lo e partilhá-lo, desde que mantenhas o nome do autor. A letra e o modelo de base da câmara têm as licenças deles, indicadas em [Aspeto](#aspeto) e em [Câmara](#câmara).
