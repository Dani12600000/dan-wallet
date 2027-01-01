import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';
import { fetch } from 'expo/fetch';
import { PermissionsAndroid } from 'react-native';
import {
  CONTEXTO_PROCURA,
  PORTA_PROCURA,
  SEM_REDE,
  VERSAO_REMOTO,
  contextoDaResposta,
  contextoDoAchado,
  contextoDoPedido,
  emHexadecimal,
  type Destino,
  type Exemplo,
  type Pedido,
  type RegistoRemoto,
  type Resultado,
} from 'nucleo';
import Ligacao from '../modules/ligacao';
import type { BdDaApp } from './bd/ligacao';
import { mensagemDeErro } from './erros';

const TEMPO_MAXIMO = 20_000;
/** O que se faz sozinho não pode ficar muito tempo à espera de um computador desligado. */
const TEMPO_CURTO = 6_000;
/** A procura repete a pergunta umas quantas vezes: num Wi-Fi bom, responde logo à primeira. */
const TEMPO_A_PROCURAR = 1_600;
/** O computador procura durante 12 segundos e descansa 6. */
const ESPERA_BLUETOOTH = 25_000;
/** Por Bluetooth, uma cópia inteira demora. Nas piores ligações passa pouco mais de 1 KB por segundo. */
const tempoBluetooth = (pedido: Pedido, tamanho: number) => (pedido === 'repor' ? 180_000 : 20_000 + tamanho);
const SEM_TENTAR_A_REDE = 60_000;
/** Quantos computadores de outras pessoas se aceitam antes de desistir. */
const COMPUTADORES_A_TENTAR = 3;
/** Onde a chave fica, na zona segura do Android. Nunca vai nas cópias. */
const GUARDADO = 'computador';

export async function lerEmparelhado(): Promise<Destino | null> {
  const texto = await getItemAsync(GUARDADO);
  return texto ? (JSON.parse(texto) as Destino) : null;
}

/** Troca a chave do QR pela definitiva e guarda-a. */
export async function emparelhar(qr: Destino): Promise<Destino> {
  const chave = emHexadecimal(await pedir(qr, 'emparelhar'));
  // Pode ter sido encontrado noutro endereço que não o do QR.
  const destino = { ...qr, ...enderecos.get(qr.chave), chave };
  await setItemAsync(GUARDADO, JSON.stringify(destino));
  return destino;
}

export function esquecerComputador(): Promise<void> {
  return deleteItemAsync(GUARDADO);
}

/** Leva os resultados dos pedidos já tratados e traz os que faltam gravar. */
export async function sincronizar(destino: Destino, resultados: Resultado[]): Promise<RegistoRemoto[]> {
  const resposta = await pedir(destino, 'sincronizar', bytes(JSON.stringify({ resultados, versao: VERSAO_REMOTO, procura: true })), TEMPO_CURTO, false);
  return (JSON.parse(new TextDecoder().decode(resposta)) as { registos: RegistoRemoto[] }).registos;
}

/** Envia uma cópia completa. As automáticas vão-se substituindo umas às outras no computador. */
export async function enviarCopia(bd: BdDaApp, destino: Destino, automatica = false): Promise<void> {
  await pedir(destino, automatica ? 'atualizar' : 'enviar', await bd.exportar(), TEMPO_MAXIMO, !automatica);
}

export async function enviarExemplo(destino: Destino, exemplo: Exemplo): Promise<void> {
  await pedir(destino, 'exemplo', bytes(JSON.stringify(exemplo)), TEMPO_MAXIMO, false);
}

/** Traz a cópia que está escolhida na página do computador. */
export function pedirCopia(destino: Destino): Promise<Uint8Array> {
  return pedir(destino, 'repor');
}

/** A do programa que está aberto no computador. Muda quando ele é aberto outra vez. */
let sessao = '';
/** Depois de a rede falhar e o Bluetooth dar, quando se volta a experimentar a rede. */
let redeOutraVez = 0;
let ultimaVia: Via = 'rede';

export type Via = 'rede' | 'bluetooth';

/** Por onde foi o último pedido que chegou ao computador. */
export const viaUsada = (): Via => ultimaVia;

export const estadoBluetooth = () => Ligacao.estadoBluetooth();

/** Pergunta à pessoa, se ainda for preciso. O Android só mostra a pergunta nas primeiras vezes. */
export async function permitirBluetooth(): Promise<void> {
  if (Ligacao.estadoBluetooth() !== 'sem-permissao') return;
  await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE!,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT!,
  ]);
}

/** O computador respondeu que não conhece este telemóvel, ou que este QR já não serve. */
class Recusado extends Error {}

/** Deixa de se anunciar por Bluetooth, para não gastar bateria com a app fechada. */
export function largarComputador(): void {
  redeOutraVez = 0;
  void Ligacao.fecharBluetooth().catch(() => undefined);
}

interface Resposta {
  estado: number;
  corpo: Uint8Array;
}

/**
 * Pela rede tenta o endereço que conhece e, se não der, procura o computador. Se a
 * rede falhar, vai por Bluetooth. Só dá erro quando falham os dois caminhos.
 */
async function pedir(destino: Destino, pedido: Pedido, dados: Uint8Array = new Uint8Array(), tempo = TEMPO_MAXIMO, aPedidoDaPessoa = true): Promise<Uint8Array> {
  const chave = await AESEncryptionKey.import(destino.chave, 'hex');
  const vinhaDeBluetooth = ultimaVia === 'bluetooth';
  let recusa: Recusado | null = null;
  let recusado = false;
  const falhas: Record<Via, string> = { rede: 'não encontrei o computador.', bluetooth: '' };
  const tentar = async (via: Via, enviar: (corpo: Uint8Array) => Promise<Resposta>): Promise<Uint8Array | null> => {
    try {
      const resposta = await conversar(chave, pedido, dados, enviar);
      ultimaVia = via;
      return resposta;
    } catch (e) {
      // O computador percebeu o pedido e disse que não: por outro caminho dizia o mesmo.
      if (e instanceof RespostaDoComputador) throw e;
      if (!(e instanceof Recusado)) falhas[via] = mensagemDeErro(e);
      // Por Bluetooth pode ser o computador de outra pessoa que também use a app.
      else if (via === 'bluetooth') recusado = true;
      else recusa = e;
      return null;
    }
  };

  const pelaRede = async () => {
    const em = ({ endereco, porta }: Onde) => tentar('rede', (corpo) => ligar(`http://${endereco}:${porta}/${pedido}`, corpo, tempo));
    const conhecido = enderecos.get(destino.chave) ?? destino;
    let resposta = conhecido.endereco === SEM_REDE ? null : await em(conhecido);
    if (!resposta) {
      // Mesmo que o endereço seja igual, vale a pena: ao responder, o computador abriu-se a esta rede.
      const achado = await procurarNaRede(chave);
      resposta = achado && (await em(achado));
      if (resposta) enderecos.set(destino.chave, achado!);
    }
    if (resposta && vinhaDeBluetooth) largarComputador();
    if (!resposta && recusa) throw recusa;
    return resposta;
  };

  const porBluetooth = async () => {
    if (aPedidoDaPessoa) await permitirBluetooth();
    for (let vez = 0; vez < COMPUTADORES_A_TENTAR && !falhas.bluetooth; vez++) {
      const resposta = await tentar('bluetooth', (corpo) => Ligacao.pedirBluetooth(pedido, corpo, ESPERA_BLUETOOTH, tempoBluetooth(pedido, corpo.length)));
      if (resposta) {
        redeOutraVez ||= Date.now() + SEM_TENTAR_A_REDE;
        return resposta;
      }
      if (!falhas.bluetooth) await Ligacao.recusarBluetooth();
    }
    if (recusado) falhas.bluetooth = 'só apareceu um computador que não reconhece este telemóvel. Se for o teu, emparelha-os outra vez.';
    redeOutraVez = 0;
    return null;
  };

  // Enquanto o Bluetooth der, não se perde tempo com a rede a cada pedido.
  const primeiroBluetooth = Date.now() < redeOutraVez && Ligacao.estadoBluetooth() === 'pronto';
  if (!primeiroBluetooth) redeOutraVez = 0;
  for (const caminho of primeiroBluetooth ? [porBluetooth, pelaRede] : [pelaRede, porBluetooth]) {
    const resposta = await caminho();
    if (resposta) return resposta;
  }
  throw new Error(explicarImpossivel(falhas));
}

interface Onde {
  endereco: string;
  porta: number;
}

/** Onde se encontrou cada computador desde que a app abriu. O que interessa guardar fica em lembrarEndereco. */
const enderecos = new Map<string, Onde>();

/** Se o computador mudou de endereço, devolve o destino com o novo, já guardado. */
export async function lembrarEndereco(destino: Destino): Promise<Destino> {
  const novo = enderecos.get(destino.chave);
  if (!novo || (novo.endereco === destino.endereco && novo.porta === destino.porta)) return destino;
  const atualizado = { ...destino, ...novo };
  await setItemAsync(GUARDADO, JSON.stringify(atualizado));
  return atualizado;
}

async function procurarNaRede(chave: AESEncryptionKey): Promise<Onde | null> {
  try {
    const pergunta = await aesEncryptAsync(new Uint8Array(), chave, { additionalData: bytes(CONTEXTO_PROCURA) });
    const achado = await Ligacao.procurar(await pergunta.combined(), PORTA_PROCURA, TEMPO_A_PROCURAR);
    if (!achado) return null;
    const contexto = bytes(contextoDoAchado(await pergunta.iv()));
    const porta = Number(new TextDecoder().decode(await aesDecryptAsync(AESSealedData.fromCombined(achado.dados), chave, { additionalData: contexto })));
    return { endereco: achado.endereco, porta };
  } catch {
    // Respondeu outra coisa qualquer que não o nosso computador.
    return null;
  }
}

/** O que o computador respondeu de propósito, e que a pessoa deve ler. */
class RespostaDoComputador extends Error {}

/** Um pedido e a sua resposta, seja qual for o caminho. */
async function conversar(
  chave: AESEncryptionKey,
  pedido: Pedido,
  dados: Uint8Array,
  enviar: (corpo: Uint8Array) => Promise<Resposta>,
): Promise<Uint8Array> {
  const tentar = async () => {
    const usada = sessao;
    const cifrado = await aesEncryptAsync(dados, chave, { additionalData: bytes(contextoDoPedido(pedido, usada)) });
    return { usada, cifrado, ...(await enviar(await cifrado.combined())) };
  };

  let r = await tentar();
  if (r.estado === 403) {
    const certa = new TextDecoder().decode(r.corpo);
    if (certa !== r.usada && /^[0-9a-f]{32}$/.test(certa)) {
      sessao = certa;
      r = await tentar();
    }
  }
  if (r.estado === 403) {
    throw new Recusado(
      pedido === 'emparelhar'
        ? 'O computador recusou este QR. Lê o que está agora na página.'
        : 'O computador já não reconhece este telemóvel. Emparelha-o outra vez em Definições → Computador.',
    );
  }
  if (r.estado !== 200 && r.estado !== 422) throw new Error(`O computador respondeu com um erro (${r.estado}).`);

  const contexto = bytes(contextoDaResposta(pedido, await r.cifrado.iv()));
  const resposta = await aesDecryptAsync(AESSealedData.fromCombined(r.corpo), chave, { additionalData: contexto }).catch(() => {
    throw new Error('A resposta não veio do programa do computador.');
  });
  if (r.estado === 422) throw new RespostaDoComputador(new TextDecoder().decode(resposta));
  return resposta;
}

async function ligar(url: string, corpo: Uint8Array, tempo: number): Promise<Resposta> {
  const limite = new AbortController();
  const relogio = setTimeout(() => limite.abort(), tempo);
  try {
    const resposta = await fetch(url, { method: 'POST', body: corpo as Uint8Array<ArrayBuffer>, signal: limite.signal });
    return { estado: resposta.status, corpo: new Uint8Array(await resposta.arrayBuffer()) };
  } catch {
    throw new Error(limite.signal.aborted ? 'o computador não respondeu a tempo.' : 'não encontrei o computador.');
  } finally {
    clearTimeout(relogio);
  }
}

function explicarImpossivel({ rede, bluetooth }: Record<Via, string>): string {
  return [
    'Foi impossível ligar ao computador: falhou a rede e falhou o Bluetooth.',
    '• O programa tem de estar aberto no computador, já com a palavra-passe escrita.',
    '• Pela rede: os dois na mesma, sem VPN, e o programa autorizado na firewall.',
    '• Por Bluetooth: ligado nos dois, e perto um do outro.',
    `\nRede: ${rede}\nBluetooth: ${bluetooth}`,
  ].join('\n');
}

const bytes = (texto: string) => new TextEncoder().encode(texto);
