"""O que os guiões do treino têm em comum. As imagens ficam fora do projeto."""
import os, sys, types, zipfile
from pathlib import Path

PASTA = Path(os.environ.get('CARTEIRA_TREINO', Path.home() / '.carteira-treino'))
PRONTO = PASTA / 'pronto'
# Pela ordem das saídas do modelo, em cêntimos. Das notas de 100 € para cima ainda não há imagens.
CLASSES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]
MOEDAS = 8
# As fotografias corrigidas no telemóvel, que o programa do computador recebe.
EXEMPLOS = Path(os.environ.get('CARTEIRA_PASTA', Path.home() / 'Documents' / 'Carteira')) / 'exemplos'
# O modelo que segue na app.
NA_APP = Path(__file__).resolve().parent.parent / 'app/modules/contador/android/src/main/assets/contador.onnx'
# O feitio da câmara do telemóvel ao alto (3:4). Múltiplos de 32.
LARGURA, ALTURA = 384, 512
# O recorte de cada moeda, para a segunda rede (moedas.py).
LADO = 128


def modelo(pesos=None):
    """YOLOX-Nano (Apache-2.0), com as saídas trocadas pelas nossas."""
    import torch
    pasta = PASTA / 'base' / 'yolox'
    if not pasta.exists():
        with zipfile.ZipFile(PASTA / 'base' / 'yolox.zip') as z:
            for n in z.namelist():
                if '/yolox/models/' in n and n.endswith('.py') and not n.endswith('__init__.py'):
                    (pasta / 'models').mkdir(parents=True, exist_ok=True)
                    (pasta / 'models' / n.rsplit('/', 1)[1]).write_bytes(z.read(n))
    # Só os modelos; o resto do YOLOX traz dependências que não se usam.
    if 'yolox' not in sys.modules:
        raiz, modelos, util, log = (types.ModuleType(n) for n in ('yolox', 'yolox.models', 'yolox.utils', 'loguru'))
        raiz.__path__, modelos.__path__ = [str(pasta)], [str(pasta / 'models')]
        util.meshgrid = lambda t: torch.meshgrid(*t, indexing='ij')
        util.bboxes_iou = _iou
        import logging
        log.logger = logging.getLogger('yolox')
        sys.modules.update({'yolox': raiz, 'yolox.models': modelos, 'yolox.utils': util, 'loguru': log})
    from yolox.models.yolo_head import YOLOXHead
    from yolox.models.yolo_pafpn import YOLOPAFPN
    from yolox.models.yolox import YOLOX
    canais = [256, 512, 1024]
    m = YOLOX(YOLOPAFPN(0.33, 0.25, in_channels=canais, depthwise=True), YOLOXHead(len(CLASSES), 0.25, in_channels=canais, depthwise=True))
    for x in m.modules():
        if isinstance(x, torch.nn.BatchNorm2d):
            x.eps, x.momentum = 1e-3, 0.03
    m.head.initialize_biases(1e-2)
    if pesos:
        m.load_state_dict(torch.load(pesos, map_location='cpu', weights_only=True))
    else:
        base = torch.load(PASTA / 'base' / 'yolox_nano.pth', map_location='cpu', weights_only=True)['model']
        meu = m.state_dict()
        m.load_state_dict({k: v for k, v in base.items() if k in meu and v.shape == meu[k].shape}, strict=False)
    return m


def _iou(a, b, xyxy=True):
    import torch
    if not xyxy:
        a, b = (torch.cat([t[:, :2] - t[:, 2:] / 2, t[:, :2] + t[:, 2:] / 2], 1) for t in (a, b))
    canto = torch.min(a[:, None, 2:], b[:, 2:]) - torch.max(a[:, None, :2], b[:, :2])
    comum = canto.clamp(min=0).prod(2)
    return comum / ((a[:, 2:] - a[:, :2]).prod(1)[:, None] + (b[:, 2:] - b[:, :2]).prod(1) - comum + 1e-9)


def exemplos():
    """No formato das outras fotografias: {'imagem', 'caixas': [[classe, x, y, w, h]]}."""
    import json
    lista = []
    for f in sorted(EXEMPLOS.glob('*.json')):
        caixas = json.loads(f.read_text(encoding='utf8'))
        lista.append({'imagem': str(f.with_suffix('.jpg')), 'caixas': [[CLASSES.index(c['denominacao']), c['x'], c['y'], c['w'], c['h']] for c in caixas]})
    return lista


def encaixar(im):
    """A imagem inteira em LARGURA x ALTURA, encostada ao canto. Devolve também a escala."""
    import cv2, numpy as np
    s = min(LARGURA / im.shape[1], ALTURA / im.shape[0])
    p = cv2.resize(im, (round(im.shape[1] * s), round(im.shape[0] * s)), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    fundo = np.full((ALTURA, LARGURA, 3), 114, np.uint8)
    fundo[: p.shape[0], : p.shape[1]] = p
    return fundo, s


def recortar(im, x, y, w, h, lado=LADO, margem=1.1):
    """Um quadrado à volta da moeda. O que sai da imagem fica cinzento."""
    import cv2, numpy as np
    s = lado / (max(w, h) * margem)
    m = np.float32([[s, 0, lado / 2 - x * s], [0, s, lado / 2 - y * s]])
    if s < 0.7:
        k = max(1, round(1 / s)) | 1
        im = cv2.blur(im, (k, k)) if k > 1 else im
    return cv2.warpAffine(im, m, (lado, lado), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(114, 114, 114))


def filtrar(saida, minimo=0.3):
    """Saída do modelo → [(classe, confiança, x, y, w, h)], com o centro e sem repetidas."""
    import numpy as np
    conf = saida[:, 4] * saida[:, 5:].max(1)
    fica = []
    for i in np.argsort(-conf):
        if conf[i] < minimo:
            break
        x, y, w, h = saida[i, :4]
        for _, _, a, b, c, d in fica:
            comum = max(0, min(x + w / 2, a + c / 2) - max(x - w / 2, a - c / 2)) * max(0, min(y + h / 2, b + d / 2) - max(y - h / 2, b - d / 2))
            # Uma moeda em cima de uma nota não é uma repetição.
            parecidas = min(w * h, c * d) > 0.35 * max(w * h, c * d)
            if parecidas and (comum / (w * h + c * d - comum) > 0.5 or comum / min(w * h, c * d) > 0.8):
                break
        else:
            fica.append((int(saida[i, 5:].argmax()), float(conf[i]), x, y, w, h))
    return fica
