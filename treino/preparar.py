"""Junta os conjuntos descarregados num só formato: pronto/lista.json e as imagens ao lado."""
import io, json, re, zipfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
from comum import CLASSES, PASTA, PRONTO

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


def corrigir(fotos):
    """Há países com o mesmo desenho em vários valores, e quem marcou as fotografias trocou alguns.
    O tamanho não engana: numa fotografia de cima, só com um dos valores bate certo com as outras moedas."""
    import statistics
    diametro = [16.25, 18.75, 21.25, 19.75, 22.25, 24.25, 23.25, 25.75]
    trocas = 0
    for f in fotos:
        moedas = [c for c in f['caixas'] if c[0] < 8]
        # Na gp5__13 vê-se bem o 2, apesar do tamanho.
        if len(moedas) < 4 or f['imagem'].startswith('notas') or f['imagem'].endswith('gp5__13.jpg'):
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
        for parte, r in p.map(lambda t: (t[0], guardar(*t[1:])), [t for fonte in (mesa, notas, fotos) for t in fonte()]):
            saida[parte].append(r)
    print('marcas corrigidas:', sum(corrigir(saida[p]) for p in ('treino', 'teste')))
    saida['caras'] = caras()
    saida.update(vazias())
    PRONTO.mkdir(exist_ok=True)
    (PRONTO / 'lista.json').write_text(json.dumps(saida), encoding='utf8')
    print({k: len(v) for k, v in saida.items()}, saida['caras'][:3])
