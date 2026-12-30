import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLASSES, type Exemplo } from 'nucleo';

/** Guarda uma fotografia corrigida no telemóvel. É daqui que o treino (treino/) as lê. */
export function guardarExemplo(pasta: string, { nome, imagem, caixas }: Exemplo): void {
  const jpeg = Buffer.from(String(imagem), 'base64');
  const certas =
    Array.isArray(caixas) &&
    caixas.every((c) => CLASSES.includes(c.denominacao) && [c.x, c.y, c.w, c.h].every((n) => Number.isFinite(n) && n >= 0 && n <= 2));
  // O nome passa a ser um ficheiro: só pode ter algarismos.
  if (!/^\d{1,16}$/.test(nome) || jpeg.readUInt16BE(0) !== 0xffd8 || !certas) throw new Error('A fotografia não veio como devia.');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, `${nome}.jpg`), jpeg);
  writeFileSync(join(pasta, `${nome}.json`), JSON.stringify(caixas));
}
