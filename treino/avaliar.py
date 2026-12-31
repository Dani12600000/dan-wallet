"""Mede quanto acerta, nas fotografias que ficaram de fora do treino, o modelo que está na app ou outro ONNX.  python treino/avaliar.py [modelo.onnx]"""
import collections, json, sys
import cv2, numpy as np
from comum import ALTURA, CLASSES, LARGURA, NA_APP, PRONTO, encaixar, filtrar


def medir(correr, minimo=0.4):
    """`correr` recebe uma imagem 3 x ALTURA x LARGURA e devolve as saídas."""
    grupos = collections.defaultdict(collections.Counter); trocas = collections.Counter(); tudo = []
    for f in json.loads((PRONTO / 'lista.json').read_text(encoding='utf8'))['teste']:
        im = cv2.imread(str(PRONTO / f['imagem'])); H, W = im.shape[:2]
        entrada, s = encaixar(im)
        vistas = filtrar(correr(entrada.transpose(2, 0, 1).astype(np.float32)[None])[0], minimo)
        certas = [(c, x * W * s, y * H * s, w * W * s, h * H * s) for c, x, y, w, h in f['caixas']]
        g = grupos[f['imagem'].split('/')[0]]; livres = list(vistas)
        for c, x, y, w, h in certas:
            perto = min(livres, key=lambda v: abs(v[2] - x) / w + abs(v[3] - y) / h, default=None)
            if perto and abs(perto[2] - x) < w * 0.35 and abs(perto[3] - y) < h * 0.35:
                livres.remove(perto); g['encontradas'] += 1; g['certas'] += perto[0] == c
                if perto[0] != c:
                    trocas[CLASSES[c], CLASSES[perto[0]]] += 1
        g['objetos'] += len(certas); g['a_mais'] += len(livres); g['imagens'] += 1
        g['total_certo'] += sum(CLASSES[c[0]] for c in certas) == sum(CLASSES[v[0]] for v in vistas)
        tudo.append((f['imagem'], [CLASSES[c[0]] for c in certas], vistas))
    for n, g in grupos.items():
        print(f"{n:6} encontradas {g['encontradas']}/{g['objetos']}  certas {g['certas']}  a mais {g['a_mais']}  total certo {g['total_certo']}/{g['imagens']}")
    print('trocas', trocas.most_common(8), flush=True)
    lista = json.loads((PRONTO / 'lista.json').read_text(encoding='utf8'))['vazias_medir']
    enganos = sum(bool(filtrar(correr(encaixar(cv2.imread(str(PRONTO / n)))[0].transpose(2, 0, 1).astype(np.float32)[None])[0], minimo)) for n in lista)
    print(f'sem dinheiro: enganou-se em {enganos} de {len(lista)} fotografias', flush=True)
    return sum(g['certas'] - g['a_mais'] for g in grupos.values()) / sum(g['objetos'] for g in grupos.values()) - enganos / len(lista), tudo


if __name__ == '__main__':
    import onnxruntime as ort
    s = ort.InferenceSession(sys.argv[1] if len(sys.argv) > 1 else str(NA_APP), providers=['CPUExecutionProvider'])
    print(round(medir(lambda x: s.run(None, {'imagem': x})[0])[0], 4))
