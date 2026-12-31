"""Treina a rede que diz o valor de cada moeda já encontrada, vista de perto.  python treino/moedas.py [passos]

O modelo principal encontra bem as moedas, mas vê a imagem reduzida e confunde as da mesma cor.
Esta parte do que ele aprendeu e só olha para o recorte de cada uma.
"""
import json, math, sys, time
import cv2, numpy as np, torch
from torch import nn
from torch.nn import functional as F
from comum import CLASSES, LADO, MOEDAS, PASTA, PRONTO, exemplos, modelo, recortar

GUARDADO = 160  # os recortes guardam-se maiores, com margem para rodar e mexer


class Moedas(nn.Module):
    """Recebe N x 3 x LADO x LADO (BGR, 0 a 255) e devolve as probabilidades das 8 moedas e, no fim, de não ser nenhuma."""

    def __init__(self, base):
        super().__init__()
        self.base = base.backbone.backbone
        self.fim = nn.Sequential(nn.Dropout(0.2), nn.Linear(256, MOEDAS + 1))

    def pontos(self, x):
        return self.fim(self.base(x)['dark5'].mean((2, 3)))

    def forward(self, x):
        return self.pontos(x).softmax(1)


def das_fotografias(lista):
    for f in lista:
        caixas = [c for c in f['caixas'] if c[0] < MOEDAS]
        im = cv2.imread(str(PRONTO / f['imagem'])) if caixas else None
        for c, x, y, w, h in caixas:
            H, W = im.shape[:2]
            yield recortar(im, x * W, y * H, w * W, h * H, GUARDADO, 1.4), c


def das_caras():
    """As faces de cada país. Não trazem a caixa: procura-a o modelo principal."""
    import onnxruntime as ort
    from comum import NA_APP, encaixar, filtrar
    s = ort.InferenceSession(str(NA_APP), providers=['CPUExecutionProvider'])
    valor = {'cent': 1, 'cents': 1, 'euro': 100, 'euros': 100}
    for f in json.loads((PRONTO / 'lista.json').read_text(encoding='utf8'))['caras']:
        im = cv2.imread(str(PRONTO / f['imagem']))
        entrada, k = encaixar(im)
        vistas = filtrar(s.run(None, {'imagem': entrada.transpose(2, 0, 1).astype(np.float32)[None]})[0][0], 0.3)
        n = f['value'].rstrip('centsuro')
        if len(vistas) == 1 and vistas[0][0] < MOEDAS:
            _, _, x, y, w, h = vistas[0]
            yield recortar(im, x / k, y / k, w / k, h / k, GUARDADO, 1.4), CLASSES.index(int(n) * valor[f['value'][len(n):]])


def do_que_nao_e():
    """O que o modelo principal já tomou por moeda, e bocados ao acaso."""
    import random
    random.seed(1)
    achados = json.loads((PRONTO / 'enganos.json').read_text(encoding='utf8'))
    for nome, caixas in achados.items():
        im = cv2.imread(str(PRONTO / nome))
        for c, _, x, y, w, h in caixas[:6]:
            if c < MOEDAS:
                yield recortar(im, x, y, w, h, GUARDADO, 1.4), MOEDAS
        if random.random() < 0.5:
            H, W = im.shape[:2]; t = random.uniform(0.08, 0.4) * min(H, W)
            yield recortar(im, random.uniform(0, W), random.uniform(0, H), t, t, GUARDADO, 1.4), MOEDAS


def mexer(x):
    """Roda, inclina, desfoca e muda a luz, tudo na placa gráfica."""
    n, d = len(x), x.device
    u = lambda a, b, *t: torch.rand(n, *t, device=d) * (b - a) + a
    a, i = u(0, 2 * math.pi), u(0, 2 * math.pi)
    # Uma moeda inclinada fica achatada numa direção qualquer.
    achatar = torch.where(u(0, 1) < 0.4, u(1, 1.5), torch.ones(n, device=d))
    rot = lambda t: torch.stack([torch.stack([t.cos(), -t.sin()], 1), torch.stack([t.sin(), t.cos()], 1)], 1)
    m = rot(a) @ torch.diag_embed(torch.stack([achatar, torch.ones(n, device=d)], 1)) @ rot(i)
    m = m * (u(0.88, 1.15) / 1.4 * 1.1)[:, None, None]
    m = torch.cat([m, u(-0.07, 0.07, 2, 1)], 2)
    x = F.grid_sample(x, F.affine_grid(m, (n, 3, LADO, LADO), align_corners=False), align_corners=False, padding_mode='border')
    # Vista de longe: menos pontos por moeda.
    longe = int(torch.randint(28, LADO + 60, (1,)))
    if longe < LADO:
        x = F.interpolate(F.interpolate(x, longe, mode='area'), LADO, mode='bilinear', align_corners=False)
    cinza = x.mean(1, keepdim=True)
    x = cinza + (x - cinza) * u(0.4, 1.4, 1, 1, 1)
    media = x.mean((1, 2, 3), keepdim=True)
    x = (x - media) * u(0.6, 1.4, 1, 1, 1) + media * u(0.6, 1.4, 1, 1, 1)
    x = x * torch.cat([u(0.82, 1.18, 1, 1, 1), torch.ones(n, 1, 1, 1, device=d), u(0.82, 1.18, 1, 1, 1)], 1)
    # Reflexos e sombras largas, e outra peça a tapar uma ponta.
    x = x * F.interpolate(u(0.6, 1.4, 1, 3, 3), LADO, mode='bicubic', align_corners=False)
    y, z = torch.meshgrid(*[torch.linspace(-1, 1, LADO, device=d)] * 2, indexing='ij')
    lado, longe = u(0, 2 * math.pi, 1, 1), u(1.15, 2.6, 1, 1)
    tapa = ((y - longe * lado.sin()) ** 2 + (z - longe * lado.cos()) ** 2 < 0.8) & (u(0, 1, 1, 1) < 0.5)
    x = torch.where(tapa[:, None], u(20, 230, 3, 1, 1), x)
    return (x + torch.randn_like(x) * u(0, 9, 1, 1, 1)).clamp(0, 255)


def main():
    passos = int(sys.argv[1]) if len(sys.argv) > 1 else 2500
    torch.manual_seed(1)
    lista = json.loads((PRONTO / 'lista.json').read_text(encoding='utf8'))['treino'] + exemplos() * 4
    fotos, caras = list(das_fotografias(lista)), list(das_caras())
    nada = list(do_que_nao_e())[:4000]
    print(f'{len(fotos)} moedas de fotografias, {len(caras)} faces, {len(nada)} que não são moedas', flush=True)
    x = torch.from_numpy(np.stack([p for p, _ in fotos + caras + nada])).permute(0, 3, 1, 2).cuda()
    y = torch.tensor([c for _, c in fotos + caras + nada]).cuda()
    # Cada valor aparece o mesmo número de vezes, e as fotografias a sério contam mais.
    peso = 1 / torch.bincount(y[: len(fotos)], minlength=MOEDAS + 1).float()[y] / MOEDAS
    peso[len(fotos):] = 0.35 / max(1, len(caras))
    peso[len(fotos) + len(caras):] = 0.5 / len(nada)
    m = Moedas(modelo(PASTA / 'modelo.pth')).cuda().to(memory_format=torch.channels_last)
    o = torch.optim.AdamW(m.parameters(), 1e-3, weight_decay=0.02)
    ritmo = torch.optim.lr_scheduler.OneCycleLR(o, 2e-3, total_steps=passos, pct_start=0.1)
    escala = torch.amp.GradScaler('cuda'); inicio, soma, certas = time.time(), 0, 0
    m.train()
    for k in range(1, passos + 1):
        i = torch.multinomial(peso, 128, replacement=True)
        with torch.autocast('cuda', torch.float16):
            p = m.pontos(mexer(x[i].float()).to(memory_format=torch.channels_last))
            perda = F.cross_entropy(p.float(), y[i], label_smoothing=0.05)
        o.zero_grad(); escala.scale(perda).backward(); escala.step(o); escala.update(); ritmo.step()
        soma += perda.item(); certas += (p.argmax(1) == y[i]).float().mean().item()
        if k % 250 == 0:
            print(f'{k}/{passos}  perda {soma / 250:.3f}  certas {certas / 250:.3f}  {k / (time.time() - inicio):.1f} passos/s', flush=True); soma = certas = 0
    torch.save(m.state_dict(), PASTA / 'moedas.pth')


if __name__ == '__main__':
    main()
