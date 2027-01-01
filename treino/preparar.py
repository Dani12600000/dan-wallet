"""Junta os conjuntos descarregados num só formato: pronto/lista.json e as imagens ao lado."""
import io, json, re, zipfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
from comum import CLASSES, MOEDAS, PASTA, PRONTO

D = PASTA / 'dados'
CENTIMOS = {c: i for i, c in enumerate(CLASSES)}
LADO = 1024


def guardar(nome, im, caixas):
    im = im.convert('RGB')
    im.thumbnail((LADO, LADO))
    (PRONTO / nome).parent.mkdir(parents=True, exist_ok=True)
    im.save(PRONTO / nome, quality=92)
    return {'imagem': nome, 'caixas': caixas}


def yolo(ficheiro, classes):
    linhas = (l.split() for l in ficheiro.read_text().splitlines() if l.strip())
    return [[CENTIMOS[classes[int(l[0])]], *map(float, l[1:5])] for l in linhas]


def mesa():
    for f in sorted((D / 'mesa/x/images').glob('*.jpg')):
        caixas = yolo(D / 'mesa/x/labels' / (f.stem + '.txt'), [1, 2, 5, 10, 20, 50, 100, 200])
        # As fotografias seguidas são quase iguais; as últimas ficam para medir.
        yield ('teste' if int(f.stem) > 125 else 'treino'), f'mesa/{f.stem}.jpg', Image.open(f), caixas


def notas():
    classes = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]
    for parte in ('train', 'test'):
        for f in sorted((D / f'notas/x/org_data/{parte}').glob('*.jp*g')):
            # As outras são cópias rodadas e recoloridas destas.
            if not re.fullmatch(r'image\d+', f.stem):
                continue
            caixas = yolo(f.with_suffix('.txt'), classes)
            # Nas que só têm moedas, muitas não estão marcadas.
            if any(CLASSES[c[0]] >= 500 for c in caixas):
                yield ('teste' if parte == 'test' else 'treino'), f'notas/{parte}-{f.stem}.jpg', Image.open(f), caixas


def fotos():
    classes = [10, 1, 100, 20, 2, 200, 50, 5]
    pasta = D / 'fotos/data/train'
    for linha in open(pasta / 'metadata.jsonl', encoding='utf8'):
        j = json.loads(linha)
        im = Image.open(pasta / j['file_name'])
        # As marcas foram feitas sobre a imagem direita, mas multiplicadas pelas medidas da deitada.
        W, H = im.size
        caixas = [[CENTIMOS[classes[c]], (x + w / 2) / W, (y + h / 2) / H, w / W, h / H] for c, (x, y, w, h) in zip(j['objects']['category'], j['objects']['bbox'])]
        grupo = j['file_name'].split('__')[0]
        yield ('teste' if grupo in ('gp4', 'gp6') else 'treino'), f"fotos/{j['file_name'].rsplit('.', 1)[0]}.jpg", ImageOps.exif_transpose(im), caixas


# Notas grandes que ninguém marcou: sem isto, aprendia-se que não são dinheiro. Valor em cêntimos e cantos, de 0 a 1.
POR_MARCAR = {
    'test_0219': [(20000, 0.01, 0.54, 1, 1)], 'train_0114': [(20000, 0.38, 0.63, 1, 0.98)], 'train_0571': [(20000, 0, 0.28, 0.54, 0.83)],
    'train_0603': [(20000, 0.5, 0.61, 0.98, 0.85)], 'train_1058': [(20000, 0.19, 0.03, 0.78, 0.49)],
    'valid_0056': [(20000, 0.01, 0.03, 0.46, 0.97)], 'valid_0173': [(20000, 0.54, 0.02, 0.99, 0.97)],
    'train_0111': [(20000, 0.003, 0.576, 0.189, 0.813)], 'train_0210': [(20000, 0.06, 0.105, 0.3, 0.27)], 'train_0220': [(20000, 0.813, 0.2, 1, 0.665)],
    'train_0368': [(20000, 0.025, 0.49, 0.215, 0.715)], 'train_0667': [(20000, 0, 0.54, 0.15, 0.78)], 'train_0940': [(20000, 0.195, 0.07, 0.415, 0.265)],
    'valid_0122': [(20000, 0.185, 0.02, 0.4, 0.185)], 'train_0979': [(20000, 0.215, 0.1, 0.435, 0.29)], 'train_1122': [(20000, 0.765, 0.11, 0.975, 0.375)],
    'train_0916': [(20000, 0.175, 0.01, 0.43, 0.215), (20000, 0.455, 0.01, 0.705, 0.29), (20000, 0.205, 0.575, 0.465, 0.86), (20000, 0.44, 0.65, 0.69, 0.955)],
    'train-image00446': [(10000, 0.015, 0.64, 0.475, 0.965), (20000, 0.49, 0.64, 0.97, 0.965)],
    'test-image00406': [(10000, 0.065, 0.36, 0.485, 0.69), (20000, 0.067, 0.045, 0.5, 0.35)],
}
# As do pano vermelho, onde todas as de 200 € vinham marcadas como sendo de 50, e uma em que só a do meio é que vinha.
TROCADAS = set('train_0111 train_0210 train_0220 train_0368 train_0667 train_0940 valid_0122 train_0979 train_1122'.split())
TROCADA_DO_MEIO = 'train_0857'
# A mesma fotografia que uma das de medir, mas cortada.
MESMA = set('train_0669 train_0507'.split())
# Há muitas do mesmo sítio, com as mesmas notas. Estas são sítios inteiros, que não aparecem nas de treinar;
# sorteadas, a mesma cena ficava dos dois lados e o resultado parecia melhor do que é.
PARA_MEDIR = set('''test_0015 test_0186 test_0233 train_0145 train_0809 train_0881 train_0898 train_0917 train_0964 train_0997 train_1016 train_1034 train_1047
train_1124 test_0245 train_0337 train_0369 train_0526 train_0538 train_0637 train_0869 train_0943 valid_0148 test_0114 valid_0222 valid_0117 valid_0182
train_0571 train_1058'''.split())


def contagem():
    for f in sorted((D / 'contagem/x').rglob('images/*/*.jpg')):
        caixas = yolo(f.parent.parent.parent / 'labels' / f.parent.name / (f.stem + '.txt'), CLASSES)
        if f.stem in MESMA or not any(c[0] >= MOEDAS for c in caixas):
            continue
        if f.stem in TROCADAS or f.stem == TROCADA_DO_MEIO:
            for c in caixas:
                if c[0] == CENTIMOS[5000] and (f.stem in TROCADAS or abs(c[1] - 0.345) < 0.06):
                    c[0] = CENTIMOS[20000]
        yield ('teste' if f.stem in PARA_MEDIR else 'treino'), f'contagem/{f.stem}.jpg', Image.open(f), caixas


def grandes():
    """Fotografias a sério de notas de 200 e 500 €, só para medir."""
    for nome, *marcas in [
        ('016', (20000, 0, 0, 1, 1)), ('017', (20000, 0, 0, 1, 1)), ('023', (50000, 0.16, 0.095, 0.965, 0.75)), ('024', (50000, 0.04, 0.11, 0.965, 0.87)),
        ('025', (50000, 0.33, 0.05, 0.85, 0.945), (500, 0.12, 0.2, 0.58, 0.84)), ('028', (50000, 0.095, 0.18, 0.945, 0.95)),
    ]:
        yield 'teste', f'grandes/{nome}.jpg', Image.open(D / f'commons/{nome}.jpg'), [de_cantos(*m) for m in marcas]


def de_cantos(valor, x1, y1, x2, y2):
    return [CENTIMOS[valor], (x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1]


def repetidas(treino, teste):
    """As de `contagem` que são a mesma fotografia que uma das de medir, mesmo rodada ou esticada."""
    import cv2, numpy as np
    orb = cv2.ORB_create(600)
    def ler(f):
        im = cv2.imread(str(PRONTO / f['imagem']), 0); k = 480 / max(im.shape)
        im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        return im, *orb.detectAndCompute(im, None)
    with ThreadPoolExecutor(6) as p:
        medir = list(p.map(ler, [f for f in teste if f['imagem'].split('/')[0] in ('notas', 'contagem')]))
        def igual(f):
            a, ka, da = ler(f)
            for b, kb, db in medir:
                if da is None or db is None:
                    continue
                pares = [m for m, *n in cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(da, db, k=2) if n and m.distance < 0.75 * n[0].distance]
                if len(pares) < 25:
                    continue
                m, certos = cv2.findHomography(np.float32([ka[q.queryIdx].pt for q in pares]), np.float32([kb[q.trainIdx].pt for q in pares]), cv2.RANSAC, 4)
                if m is None or certos.sum() < 20:
                    continue
                # Duas notas iguais também batem certo; a mesma fotografia bate certo até no fundo.
                tela = b.shape[::-1]; c = cv2.warpPerspective(a, m, tela)
                dentro = cv2.erode(cv2.warpPerspective((a > 3).astype(np.uint8), m, tela), np.ones((7, 7))) > 0
                if dentro.mean() > 0.4 and np.corrcoef(cv2.blur(c, (5, 5))[dentro], cv2.blur(b, (5, 5))[dentro])[0, 1] > 0.9:
                    return True
            return False
        novas = [f for f in treino if f['imagem'].startswith('contagem')]
        return {f['imagem'] for f, r in zip(novas, p.map(igual, novas)) if r}


def soltas():
    """As imagens oficiais do Banco Central Europeu, para compor cenas. Vão as de todos os valores:
    se só as grandes trouxessem SPECIMEN escrito, era isso que a rede aprendia."""
    lista = []
    for f in sorted((D / 'bce/x').glob('*.jpg')):
        valor = int(re.search(r'ECB (\d+) Euro', f.name)[1]) * 100
        lista.append(guardar(f'bce/{len(lista):02}.jpg', Image.open(f), [[CENTIMOS[valor], 0.5, 0.5, 1, 1]]))
    return lista


def corrigir(fotos):
    """Há países com o mesmo desenho em vários valores, e quem marcou as fotografias trocou alguns.
    O tamanho não engana: numa fotografia de cima, só com um dos valores bate certo com as outras moedas."""
    import statistics
    diametro = [16.25, 18.75, 21.25, 19.75, 22.25, 24.25, 23.25, 25.75]
    trocas = 0
    for f in fotos:
        moedas = [c for c in f['caixas'] if c[0] < 8]
        # Na gp5__13 vê-se bem o 2, apesar do tamanho.
        if len(moedas) < 4 or f['imagem'].startswith(('notas', 'contagem')) or f['imagem'].endswith('gp5__13.jpg'):
            continue
        W, H = Image.open(PRONTO / f['imagem']).size
        tamanho = lambda c: max(c[3] * W, c[4] * H)
        escalas = [tamanho(c) / diametro[c[0]] for c in moedas]
        meio = statistics.median(escalas)
        if statistics.median(abs(x / meio - 1) for x in escalas) > 0.025:
            continue
        for c in moedas:
            if c[0] > 5 or abs(tamanho(c) / diametro[c[0]] / meio - 1) < 0.07:
                continue
            outra = min((0, 1, 2) if c[0] < 3 else (3, 4, 5), key=lambda k: abs(tamanho(c) / diametro[k] / meio - 1))
            if outra != c[0] and abs(tamanho(c) / diametro[outra] / meio - 1) < 0.03:
                c[0] = outra; trocas += 1
    return trocas


def caras():
    """Moedas sozinhas, com as caras de cada país, para compor imagens."""
    import pyarrow.parquet as pq
    lista = []
    for f in sorted((D / 'caras').glob('*.parquet')):
        for k, l in enumerate(pq.read_table(f).to_pylist()):
            nome = f'caras/{f.stem[:5]}-{k}.png'
            (PRONTO / nome).parent.mkdir(parents=True, exist_ok=True)
            im = Image.open(io.BytesIO(l['image']['bytes'])).convert('RGBA')
            im.thumbnail((256, 256))
            im.save(PRONTO / nome)
            lista.append({'imagem': nome, **l['labels']})
    return lista


def vazias():
    """Fotografias do dia a dia, sem dinheiro. As últimas ficam para medir os enganos."""
    nomes = []
    (PRONTO / 'vazias').mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(D / 'vazias/val2017.zip') as z:
        for n in sorted(z.namelist()):
            if n.endswith('.jpg'):
                nome = 'vazias/' + n.rsplit('/', 1)[1]
                (PRONTO / nome).write_bytes(z.read(n)); nomes.append(nome)
    return {'vazias': nomes[:4000], 'vazias_medir': nomes[4000:4300], 'vazias_teste': nomes[4300:]}


if __name__ == '__main__':
    saida = {'treino': [], 'teste': []}
    with ThreadPoolExecutor(6) as p:
        for parte, r in p.map(lambda t: (t[0], guardar(*t[1:])), [t for fonte in (mesa, notas, fotos, contagem, grandes) for t in fonte()]):
            r['caixas'] += [de_cantos(*m) for m in POR_MARCAR.get(r['imagem'].split('/')[1].rsplit('.', 1)[0], [])]
            saida[parte].append(r)
    print('marcas corrigidas:', sum(corrigir(saida[p]) for p in ('treino', 'teste')))
    fora = repetidas(saida['treino'], saida['teste'])
    saida['treino'] = [f for f in saida['treino'] if f['imagem'] not in fora]
    print('repetidas das de medir, que ficam de fora:', len(fora))
    saida['soltas'] = soltas()
    saida['caras'] = caras()
    saida.update(vazias())
    PRONTO.mkdir(exist_ok=True)
    (PRONTO / 'lista.json').write_text(json.dumps(saida), encoding='utf8')
    print({k: len(v) for k, v in saida.items()}, saida['caras'][:3])
