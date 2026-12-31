"""Procura, nas fotografias sem dinheiro, o que o modelo da app toma por dinheiro. São as que mais ensinam."""
import json
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np, onnxruntime as ort
from comum import NA_APP, PRONTO, encaixar, filtrar

FICHEIRO = PRONTO / 'enganos.json'


def procurar(imagens, minimo=0.08):
    """Para cada imagem, as caixas em pontos dela: [classe, certeza, x, y, w, h]."""
    opcoes = ort.SessionOptions(); opcoes.intra_op_num_threads = 2
    s = ort.InferenceSession(str(NA_APP), opcoes, providers=['CPUExecutionProvider'])

    def ver(nome):
        entrada, k = encaixar(cv2.imread(str(PRONTO / nome)))
        saida = s.run(None, {'imagem': entrada.transpose(2, 0, 1).astype(np.float32)[None]})[0][0]
        return nome, [[c, confianca, *(float(v / k) for v in caixa)] for c, confianca, *caixa in filtrar(saida, minimo)]

    with ThreadPoolExecutor(4) as p:
        return dict(p.map(ver, imagens))


if __name__ == '__main__':
    lista = json.loads((PRONTO / 'lista.json').read_text(encoding='utf8'))
    achados = {n: v for n, v in procurar(lista['vazias']).items() if v}
    FICHEIRO.write_text(json.dumps(achados), encoding='utf8')
    print(f"{len(achados)} de {len(lista['vazias'])} fotografias com enganos, {sum(map(len, achados.values()))} caixas")
