"""Imagens para o treino: fotografias a sério mexidas e cenas compostas com moedas e notas recortadas delas."""
import json, math, random
import cv2, numpy as np
from comum import ALTURA, CLASSES, LARGURA, MOEDAS, PRONTO, encaixar

cv2.setNumThreads(1)
# Em milímetros.
DIAMETRO = {1: 16.25, 2: 18.75, 5: 21.25, 10: 19.75, 20: 22.25, 50: 24.25, 100: 23.25, 200: 25.75}
NOTA = {500: (120, 62), 1000: (127, 67), 2000: (133, 72), 5000: (140, 77), 10000: (147, 80), 20000: (153, 80), 50000: (160, 82)}


class Cenas:
    def __init__(self, tamanho, exemplos=()):
        lista = json.loads((PRONTO / 'lista.json').read_text(encoding='utf8'))
        self.fotos = lista['treino'] + [*exemplos]
        # As deste conjunto são muitas e quase só de notas: à parte, para não tirarem a vez às outras.
        self.muitas = [f for f in self.fotos if f['imagem'].startswith('contagem')]
        self.poucas = [f for f in self.fotos if not f['imagem'].startswith('contagem')]
        # As que têm notas grandes são as que mais faltam.
        self.com_grandes = [f for f in self.muitas if any(c[0] > 11 for c in f['caixas'])]
        self.vazias = lista['vazias']
        # As que o modelo já confundiu aparecem mais vezes.
        enganos = PRONTO / 'enganos.json'
        self.enganosas = list(json.loads(enganos.read_text(encoding='utf8'))) if enganos.exists() else self.vazias
        self.tamanho = tamanho
        self.recortes = {}
        self.por_classe = {c: [] for c in range(len(CLASSES))}
        for f in self.fotos:
            for k, c in enumerate(f['caixas']):
                self.por_classe[c[0]].append((f, k))
        self.soltas = {c: [(f, 0) for f in lista['soltas'] if f['caixas'][0][0] == c] for c in range(MOEDAS, len(CLASSES))}

    def __len__(self):
        return self.tamanho

    def __getitem__(self, i):
        random.seed(); np.random.seed(random.randrange(2**32))
        sorte = random.random()
        im, caixas = (self.vazia(), []) if sorte < 0.25 else self.composta() if sorte < 0.65 else self.a_serio()
        im = estragar(im)
        rotulos = np.zeros((60, 5), np.float32)
        for k, c in enumerate(caixas[:60]):
            rotulos[k] = c
        return im.transpose(2, 0, 1).astype(np.float32), rotulos

    def ler(self, f):
        return cv2.imread(str(PRONTO / f['imagem']))

    def vazia(self):
        """Uma fotografia sem dinheiro, inteira ou só um bocado, para aprender o que não o é."""
        im = cv2.imread(str(PRONTO / random.choice(self.enganosas if random.random() < 0.6 else self.vazias)))
        H, W = im.shape[:2]
        w = min(W, H * LARGURA / ALTURA) * random.uniform(0.45, 1); h = w * ALTURA / LARGURA
        x, y = random.uniform(0, W - w), random.uniform(0, H - h)
        im = cv2.resize(im[int(y): int(y + h), int(x): int(x + w)], (LARGURA, ALTURA), interpolation=cv2.INTER_AREA)
        return im[:, ::-1].copy() if random.random() < 0.5 else im

    def fundo(self):
        """Um pedaço sem dinheiro de uma fotografia, ou uma cor com textura."""
        sorte = random.random()
        if sorte < 0.4:
            return self.vazia()
        if sorte < 0.85:
            f = random.choice(self.fotos); im = self.ler(f); H, W = im.shape[:2]
            for _ in range(12):
                w = random.uniform(0.2, 0.7) * W; h = min(H, w * ALTURA / LARGURA)
                x, y = random.uniform(0, W - w), random.uniform(0, H - h)
                if all(x + w < (a - c / 2) * W or x > (a + c / 2) * W or y + h < (b - d / 2) * H or y > (b + d / 2) * H for _, a, b, c, d in f['caixas']):
                    p = cv2.resize(im[int(y): int(y + h), int(x): int(x + w)], (LARGURA, ALTURA))
                    return np.rot90(p, 2).copy() if random.random() < 0.5 else p
        base = np.full((ALTURA, LARGURA, 3), [random.randrange(15, 245) for _ in 'bgr'], np.float32)
        if random.random() < 0.5:
            base[:] = base.mean() + (base - base.mean()) * 0.25
        for n in (4, 16, 64):
            r = np.random.randn(n * random.choice((1, 1, 4)), n, 1).astype(np.float32)
            base += cv2.resize(r, (LARGURA, ALTURA), interpolation=cv2.INTER_CUBIC)[..., None] * random.uniform(0, 14)
        return base.clip(0, 255).astype(np.uint8)

    def recorte(self, classe):
        # As oficiais são iguais em todos os valores, no papel e no que trazem escrito: não dizem qual é.
        sorte = 0 if classe < MOEDAS else 0.3 if len(self.por_classe[classe]) > 100 else 0.5 if len(self.por_classe[classe]) > 20 else 0.85
        f, k = random.choice(self.soltas[classe] if random.random() < sorte or not self.por_classe[classe] else self.por_classe[classe])
        chave = f['imagem'], k
        if chave not in self.recortes:
            self.recortes[chave] = self.cortar_da_foto(f, k)
        return self.recortes[chave]

    def cortar_da_foto(self, f, k):
        im = self.ler(f); H, W = im.shape[:2]
        _, x, y, w, h = f['caixas'][k]
        p = im[max(0, round((y - h / 2) * H)): round((y + h / 2) * H), max(0, round((x - w / 2) * W)): round((x + w / 2) * W)]
        # Ficam em memória, em cada processo: maiores do que isto, esgotavam-na.
        k = min(1, 320 / max(1, *p.shape[:2]))
        p = cv2.resize(p, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 and min(p.shape[:2]) > 8 else p.copy()
        return p, w * W / max(1, h * H)

    def composta(self):
        im = self.fundo(); caixas = []; ocupado = []
        # Quantos milímetros cabem na largura da imagem.
        com_notas = random.random() < 0.5
        px = LARGURA / (random.uniform(190, 330) if com_notas else random.uniform(75, 260))
        lote = [random.choice([8, 9, 10, 11, 12, 13, 13, 14, 14]) for _ in range(random.randint(1, 4))] if com_notas else []
        lote += [random.randrange(MOEDAS) for _ in range(random.choice([0, 1, 2, 3, 4, 6, 9, 14]) if com_notas else random.choice([0, 1, 1, 2, 3, 4, 5, 7, 9, 12, 16, 22]))]
        for c in lote:
            p, razao = self.recorte(c)
            if min(p.shape[:2]) < 20:
                continue
            moeda = c < MOEDAS
            if moeda:
                if not 0.85 < razao < 1.18:
                    continue
                w = h = DIAMETRO[CLASSES[c]] * px * random.uniform(0.98, 1.02)
                angulo = random.uniform(0, 360)
            else:
                if not 1.65 < razao < 2.15:
                    continue
                w, h = (v * px for v in NOTA[CLASSES[c]])
                angulo = random.choice([0, 90, 180, 270]) + random.uniform(-12, 12)
            for _ in range(15):
                x, y = random.uniform(w * 0.35, LARGURA - w * 0.35), random.uniform(h * 0.35, ALTURA - h * 0.35)
                # As moedas podem tocar-se um pouco; as notas, sobrepor-se em leque.
                if all(math.hypot(x - a, y - b) > ((w + d) / 2 * random.uniform(0.86, 1.1) if moeda and m else 0.38 * min(w, d) if not moeda and not m else 0) for a, b, d, m in ocupado):
                    break
            else:
                continue
            r = math.radians(angulo); cw, ch = (w, h) if moeda else (abs(w * math.cos(r)) + abs(h * math.sin(r)), abs(w * math.sin(r)) + abs(h * math.cos(r)))
            colar(im, p if moeda else amarrotar(p), x, y, w, h, angulo, moeda)
            # O que ficou tapado por esta deixa de contar.
            if not moeda:
                caixas = [k for k in caixas if not (abs(k[1] - x) < cw * 0.36 and abs(k[2] - y) < ch * 0.36)]
            ocupado.append((x, y, w, moeda))
            caixas += cortar([c, x, y, cw, ch])
        return im, caixas

    def a_serio(self):
        sorte = random.random()
        f = random.choice(self.com_grandes if sorte < 0.15 else self.muitas if sorte < 0.4 else self.poucas); im = self.ler(f); H, W = im.shape[:2]
        so_moedas = all(c[0] < MOEDAS for c in f['caixas'])
        angulo = random.uniform(0, 360) if so_moedas else random.choice([0, 90, 180, 270]) + random.uniform(-7, 7)
        s = min(LARGURA / W, ALTURA / H) * random.uniform(0.6, 1.7)
        m = cv2.getRotationMatrix2D((W / 2, H / 2), angulo, s)
        # Fica com uma das moedas ou notas dentro da imagem.
        _, cx, cy, *_ = random.choice(f['caixas']) if f['caixas'] else (0, 0.5, 0.5)
        meio = m @ [(0.5 + cx) / 2 * W, (0.5 + cy) / 2 * H, 1]
        m[:, 2] += [LARGURA * random.uniform(0.3, 0.7) - meio[0], ALTURA * random.uniform(0.3, 0.7) - meio[1]]
        saida = cv2.warpAffine(im, m, (LARGURA, ALTURA), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=[random.randrange(256)] * 3)
        caixas = []
        c0, s0 = abs(math.cos(math.radians(angulo))), abs(math.sin(math.radians(angulo)))
        for c, x, y, w, h in f['caixas']:
            x, y = m @ [x * W, y * H, 1]; w, h = w * W * s, h * H * s
            w, h = ((w + h) / 2,) * 2 if c < MOEDAS and so_moedas else (w * c0 + h * s0, w * s0 + h * c0)
            caixas += cortar([c, x, y, w, h])
        return saida, caixas


def cortar(caixa):
    c, x, y, w, h = caixa
    x1, y1, x2, y2 = max(0, x - w / 2), max(0, y - h / 2), min(LARGURA, x + w / 2), min(ALTURA, y + h / 2)
    if x2 <= x1 or y2 <= y1 or (x2 - x1) * (y2 - y1) < 0.4 * w * h or min(x2 - x1, y2 - y1) < 6:
        return []
    return [[c, (x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1]]


def amarrotar(p):
    """Uma nota usada: vincos, cor gasta e papel que não está direito. Os valores com poucas imagens precisam disto."""
    H, W = p.shape[:2]
    f = p.astype(np.float32)
    for _ in range(random.choice((0, 1, 1, 2, 3))):
        # De um lado do vinco fica mais escuro, e a diferença vai-se perdendo.
        d = (np.arange(W) - random.uniform(0.15, 0.85) * W)[None, :] if random.random() < 0.7 else (np.arange(H) - random.uniform(0.2, 0.8) * H)[:, None]
        f *= (1 + random.uniform(-0.22, 0.22) * np.sign(d) * np.exp(-np.abs(d) / (W * random.uniform(0.03, 0.3))))[..., None]
    if random.random() < 0.5:
        g = f.mean(2, keepdims=True); papel = np.float32([205, 218, 222]) * random.uniform(0.75, 1.05)
        f = g + (f - g) * random.uniform(0.5, 1.1)
        k = random.uniform(0, 0.3); f = f * (1 - k) + papel * k
    f = f.clip(0, 255).astype(np.uint8)
    if random.random() < 0.6:
        q = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
        m = cv2.getPerspectiveTransform(q, q * (1 - 0.08) + np.float32([W, H]) * np.random.uniform(0, 0.08, (4, 2)).astype(np.float32))
        # As margens que sobram seguem a cor da borda.
        f = cv2.warpPerspective(f, m, (W, H), borderMode=cv2.BORDER_REPLICATE)
    return f


def colar(im, p, x, y, w, h, angulo, moeda):
    H, W = p.shape[:2]
    mascara = np.zeros((H, W), np.float32)
    if moeda:
        cv2.ellipse(mascara, ((W / 2, H / 2), (W * 0.97, H * 0.97), 0), 1, -1)
    else:
        mascara[int(H * 0.02): int(H * 0.98), int(W * 0.01): int(W * 0.99)] = 1
    # Só se mexe no quadrado à volta da peça.
    raio = math.hypot(w, h) / 2 + 8
    x0, y0 = max(0, int(x - raio)), max(0, int(y - raio))
    im = im[y0: int(y + raio) + 1, x0: int(x + raio) + 1]
    alto, largo = im.shape[:2]; tela = (largo, alto); x, y = x - x0, y - y0
    a, b = w / W, h / H; r = math.radians(angulo)
    m = np.array([[a * math.cos(r), -b * math.sin(r), 0], [a * math.sin(r), b * math.cos(r), 0]])
    m[:, 2] = [x, y] - m[:, :2] @ [W / 2, H / 2]
    modo = cv2.INTER_AREA if a < 1 else cv2.INTER_LINEAR
    if a < 0.5:
        k = max(1, int(0.5 / a)); p = cv2.blur(p, (k, k))
    peca = cv2.warpAffine(p, m, tela, flags=modo)
    alfa = cv2.GaussianBlur(cv2.warpAffine(mascara, m, tela), (3, 3), 0)
    # A sombra, do lado contrário à luz.
    d = random.uniform(1, 4); r = random.uniform(0, 6.28)
    sombra = cv2.GaussianBlur(cv2.warpAffine(alfa, np.float32([[1, 0, d * math.cos(r)], [0, 1, d * math.sin(r)]]), tela), (0, 0), random.uniform(1, 4)) * random.uniform(0.1, 0.6)
    brilho = random.uniform(0.75, 1.25)
    im[:] = (im * (1 - sombra[..., None]) * (1 - alfa[..., None]) + np.clip(peca * brilho, 0, 255) * alfa[..., None]).astype(np.uint8)


def estragar(im):
    """Luz, cor, desfoque e ruído, como numa câmara com pouca luz."""
    f = im.astype(np.float32)
    f *= random.uniform(0.6, 1.35) * np.float32([random.uniform(0.86, 1.14), 1, random.uniform(0.86, 1.14)])
    cinza = f.mean(2, keepdims=True)
    f = cinza + (f - cinza) * random.uniform(0.65, 1.3)
    f = (f - f.mean()) * random.uniform(0.75, 1.25) + f.mean()
    if random.random() < 0.5:
        g = cv2.resize(np.random.uniform(0.65, 1.3, (2, 2)).astype(np.float32), (LARGURA, ALTURA), interpolation=cv2.INTER_LINEAR)
        f *= g[..., None]
    if random.random() < 0.35:
        k = random.choice((3, 3, 5)); n = np.zeros((k, k), np.float32)
        n[k // 2] = 1 / k
        f = cv2.GaussianBlur(f, (k, k), 0) if random.random() < 0.5 else cv2.filter2D(f, -1, n if random.random() < 0.5 else n.T)
    if random.random() < 0.4:
        f += np.random.randn(ALTURA, LARGURA, 1) * random.uniform(1, 9)
    return f.clip(0, 255).astype(np.uint8)
