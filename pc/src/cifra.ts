import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { TAMANHO_IV } from 'nucleo';

const TAMANHO_VERIFICACAO = 16;

/** AES-256-GCM. O contexto não fica no resultado, mas é preciso o mesmo para decifrar. */
export function cifrar(chave: Buffer, dados: Uint8Array, contexto: string | Buffer): Buffer {
  const iv = randomBytes(TAMANHO_IV);
  const cifra = createCipheriv('aes-256-gcm', chave, iv);
  cifra.setAAD(Buffer.from(contexto));
  return Buffer.concat([iv, cifra.update(dados), cifra.final(), cifra.getAuthTag()]);
}

/** Dá erro se a chave ou o contexto forem outros, ou se algum byte tiver mudado. */
export function decifrar(chave: Buffer, cifrado: Buffer, contexto: string | Buffer): Buffer {
  if (cifrado.length < TAMANHO_IV + TAMANHO_VERIFICACAO) throw new Error('Conteúdo cifrado incompleto.');
  const fim = cifrado.length - TAMANHO_VERIFICACAO;
  const cifra = createDecipheriv('aes-256-gcm', chave, cifrado.subarray(0, TAMANHO_IV), {
    authTagLength: TAMANHO_VERIFICACAO,
  });
  cifra.setAAD(Buffer.from(contexto));
  cifra.setAuthTag(cifrado.subarray(fim));
  return Buffer.concat([cifra.update(cifrado.subarray(TAMANHO_IV, fim)), cifra.final()]);
}

/** Lenta de propósito (cerca de meio segundo), para dificultar tentar muitas palavras-passe. */
export function chaveDaSenha(senha: string, sal: Buffer): Buffer {
  return scryptSync(senha.normalize('NFKC'), sal, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });
}
