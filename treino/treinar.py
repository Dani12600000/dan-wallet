"""Treina e guarda o melhor modelo.  python treino/treinar.py [passos] [--continuar]"""
import copy, math, multiprocessing, sys, time
import numpy as np
from avaliar import medir
from cenas import Cenas
from comum import PASTA, exemplos, modelo

LOTE = 16
PROCESSOS = 3


def preparar(fila):
    """Corre à parte e não carrega o PyTorch, que gastava a memória toda."""
    # Repetidos, porque são poucos e são os que mais se parecem com o uso a sério.
    cenas = Cenas(1, exemplos() * 4)
    while True:
        x, y = zip(*(cenas[0] for _ in range(LOTE)))
        fila.put((np.stack(x).astype(np.uint8), np.stack(y)))


def main():
    import torch
    passos = int(next((a for a in sys.argv[1:] if a.isdigit()), 9000))
    m = modelo(PASTA / 'modelo.pth' if '--continuar' in sys.argv else None).cuda().to(memory_format=torch.channels_last)
    media = copy.deepcopy(m).eval()
    com, sem = [], []
    for n, p in m.named_parameters():
        (com if p.ndim > 1 else sem).append(p)
    # A continuar, não se desfaz o que já se sabe.
    ritmo = 8e-4 if '--continuar' in sys.argv else 2e-3
    o = torch.optim.AdamW([{'params': com, 'weight_decay': 5e-4}, {'params': sem, 'weight_decay': 0}], lr=ritmo)
    escala = torch.amp.GradScaler('cuda')
    fila = multiprocessing.Queue(8)
    for _ in range(PROCESSOS):
        multiprocessing.Process(target=preparar, args=(fila,), daemon=True).start()
    melhor, inicio, soma = -1, time.time(), 0
    for k in range(1, passos + 1):
        x, y = map(torch.from_numpy, fila.get())
        for g in o.param_groups:
            g['lr'] = ritmo * min(k / 300, 0.02 + 0.98 * (1 + math.cos(math.pi * k / passos)) / 2)
        m.train(); m.head.use_l1 = k > passos * 0.85
        x, y = x.cuda().float().to(memory_format=torch.channels_last), y.cuda()
        with torch.autocast('cuda', torch.float16):
            perda = m(x, y)['total_loss']
        o.zero_grad(); escala.scale(perda).backward(); escala.unscale_(o)
        torch.nn.utils.clip_grad_norm_(m.parameters(), 10)
        escala.step(o); escala.update(); soma += perda.item()
        d = 0.9995 * (1 - math.exp(-k / 1000))
        with torch.no_grad():
            for a, b in zip(media.state_dict().values(), m.state_dict().values()):
                a.mul_(d).add_(b, alpha=1 - d) if a.is_floating_point() else a.copy_(b)
        if k % 100 == 0:
            print(f'{k}/{passos}  perda {soma / 100:.2f}  {k / (time.time() - inicio):.1f} passos/s', flush=True)
        if k % 100 == 0:
            soma = 0
        if k % 1000 == 0 or k == passos:
            with torch.no_grad():
                nota, _ = medir(lambda e: media(torch.from_numpy(e).cuda()).float().cpu().numpy())
            if nota > melhor:
                melhor = nota; torch.save(media.state_dict(), PASTA / 'modelo.pth')
            print(f'nota {nota:.4f}  melhor {melhor:.4f}', flush=True)


if __name__ == '__main__':
    main()
