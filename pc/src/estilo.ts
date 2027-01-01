/** A carteira aberta, com as mesmas cores da app (app/src/tema.ts). */
import { LETRA } from './letra';

export const ESTILO = `${LETRA}
:root {
  color-scheme: dark;
  --topo: #F7C873; --tinta: #17201C; --topo-suave: #5C4714; --topo-botao: #FFE3AE;
  --fundo: #1F5E4B; --pesponto: #6FB39B; --cartao: #17493A; --contorno: #3D7F6A; --texto: #FFFFFF; --suave: #CFE6DC;
  --principal: #F7C873; --sobre: #17201C; --botao: #2D705B; --erro: #FFB9AE; --devem: #A9E3C4; --devo: #FFC98F;
  --grelha: #2D705B; --entrou: #43AC7E; --saiu: #DB7A26;
}
@media (prefers-color-scheme: dark) {
  :root {
    --topo: #2B2415; --tinta: #F7D697; --topo-suave: #CDB685; --topo-botao: #44391F;
    --fundo: #103429; --pesponto: #3F7A66; --cartao: #0B261E; --contorno: #2B5A4A; --texto: #F1F5F2; --suave: #A9C4B9;
    --principal: #E9B95F; --botao: #1D4D3E; --erro: #FFA99B; --devem: #8FD6B0; --devo: #FFBC7D; --grelha: #1F463A;
  }
}
* { box-sizing: border-box; }
html { background: var(--topo); }
/* Isolado, para as notas do início ficarem por trás do bolso e mesmo assim se poderem tocar. */
body { isolation: isolate; display: flex; flex-direction: column; min-height: 100vh; margin: 0; background: var(--topo); color: var(--texto); font: 17px/1.5 Gabarito, "Segoe UI", system-ui, sans-serif; font-variant-numeric: tabular-nums; }
header { color: var(--tinta); }
header > div { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 14px 32px 16px; }
header strong { font-size: 26px; font-weight: 800; }
header small { margin-left: auto; font-size: 15px; }
header .suave { color: var(--topo-suave); }
nav { display: flex; flex-wrap: wrap; gap: 2px; }
nav a { padding: 10px 12px; border-radius: 23px; color: var(--tinta); font-weight: 600; text-decoration: none; }
nav a:hover { background: var(--topo-botao); }
nav a[aria-current] { background: var(--tinta); color: var(--topo); }
header :focus-visible { outline-color: var(--tinta); }
/* O bolso da carteira, cosido à volta. */
main { position: relative; flex: 1; padding: 40px max(44px, calc((100% - 1060px) / 2)) 64px; background: var(--fundo); border-radius: 28px 28px 0 0; }
main::before { content: ""; position: absolute; inset: 11px 11px 0; border: 2px dashed var(--pesponto); border-bottom: 0; border-radius: 19px 19px 0 0; pointer-events: none; }
main > * { position: relative; }
h1 { font-size: 30px; font-weight: 800; line-height: 1.2; margin: 0 0 4px; }
h2 { font-size: 20px; margin: 32px 0 8px; }
h2.primeiro { margin-top: 0; }
h3 { font-size: 16px; margin: 16px 0 4px; display: flex; justify-content: space-between; }
p { margin: 8px 0; max-width: 65ch; }
a { color: var(--principal); }
.suave { color: var(--suave); }
.erro { color: var(--erro); font-weight: 600; }
.total { font-size: clamp(56px, 10vw, 112px); line-height: 1.05; font-weight: 800; letter-spacing: -0.01em; margin: 0 0 20px; max-width: none; }
.devem_me { color: var(--devem); }
.eu_devo { color: var(--devo); }
.lado { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 0 40px; align-items: start; }
.lado > * { min-width: 0; }
.ligar { display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start; margin-top: 20px; }
.ligar > div { flex: 1 1 320px; }
.qr { background: #FFFFFF; border: 1px solid var(--contorno); border-radius: 12px; padding: 12px; line-height: 0; }
.qr svg { width: 280px; height: 280px; }
.aviso { background: var(--cartao); border: 1px solid var(--contorno); border-radius: 12px; padding: 12px 16px; margin: 12px 0; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-weight: 400; color: var(--suave); }
th, td { padding: 8px 12px 8px 0; border-bottom: 1px solid var(--contorno); vertical-align: top; overflow-wrap: anywhere; }
.num { text-align: right; padding-right: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
th.num + th, td.num + td { padding-left: 24px; }
.rolar { overflow-x: auto; }
.rolar table { min-width: 620px; }
.junto { white-space: nowrap; }
summary { display: flex; gap: 12px; justify-content: space-between; padding: 10px 0; cursor: pointer; }
summary::before { content: "›"; color: var(--suave); width: 10px; }
details[open] > summary::before { content: "⌄"; }
summary > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
form { margin: 0; }
.filtros { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin: 16px 0; }
label { display: block; color: var(--suave); }
input, select, button, .botao { font: inherit; min-height: 44px; border-radius: 10px; padding: 8px 14px; }
input, select { display: block; border-radius: 14px; background: var(--cartao); color: var(--texto); border: 1px solid var(--contorno); max-width: 100%; }
.entrada { max-width: 420px; }
.entrada input:not([type=checkbox], [type=radio]) { width: 100%; }
.entrada label { margin: 16px 0; }
button, .botao { display: inline-flex; align-items: center; border: 0; border-radius: 16px; background: var(--botao); color: var(--texto); font-weight: 600; cursor: pointer; text-decoration: none; }
[hidden] { display: none; }
button.principal, a.principal { background: var(--principal); color: var(--sobre); }
.tipos { gap: 8px; margin-top: 12px; }
.tipos a { background: var(--botao); color: var(--texto); border: 0; border-radius: 24px; padding: 10px 18px; }
.tipos a[aria-current] { background: var(--principal); color: var(--sobre); }
.opcao { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0 !important; color: var(--texto); }
.opcao input { width: 20px; min-height: 20px; margin: 0; }
.botoes { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 16px; }
.acoes .botao { flex: 1 1 110px; justify-content: center; min-height: 76px; border-radius: 22px; font-size: 22px; font-weight: 700; }
.olho { width: 46px; height: 46px; justify-content: center; padding: 0; border-radius: 23px; background: var(--topo-botao); color: var(--tinta); }
@media (max-width: 1150px) {
  /* O nome e o olho ficam na primeira linha, e os separadores por baixo. */
  header strong { order: -2; padding-bottom: 6px; }
  header > div > .olho, header > div > form { order: -1; margin-left: auto; }
  header nav { width: 100%; margin: 0 -8px; }
}
.principio { display: block; width: fit-content; color: var(--texto); text-decoration: none; }
.principio h1 { font-size: 19px; font-weight: 500; color: var(--suave); }
.principio:hover h1 { color: var(--texto); }
.cartoes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.cartao { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 14px 16px; background: var(--cartao); color: var(--texto); border: 1px solid transparent; border-radius: 16px; text-decoration: none; }
.cartao:hover { border-color: var(--suave); }
.cartao span { color: var(--suave); }
.cartao .devem_me { color: var(--devem); }
.cartao .eu_devo { color: var(--devo); }
.cartao strong { font-size: 22px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.estreita { max-width: 560px; }
canvas { display: block; background: #FFFFFF; width: 390px; max-width: 100%; margin: 16px 0; border: 1px solid var(--contorno); border-radius: 4px; }
.linha { display: flex; gap: 12px; justify-content: space-between; padding: 10px 0; color: var(--texto); text-decoration: none; border-bottom: 1px solid var(--contorno); }
.linha:hover { background: var(--botao); }
.linha > span { min-width: 0; overflow-wrap: anywhere; }
.espera { color: var(--devo); font-weight: 600; white-space: nowrap; }
fieldset { border: 0; padding: 0; margin: 16px 0 0; display: flex; flex-wrap: wrap; gap: 0 24px; }
legend { color: var(--suave); padding: 0; }
.quantas { display: grid; grid-template-columns: minmax(0, 1fr) 44px 76px 44px 92px; gap: 6px; align-items: center; padding: 4px 0; }
.quantas label { color: var(--texto); margin: 0; }
.quantas button { padding: 0; justify-content: center; font-size: 20px; }
.quantas input { width: 100%; text-align: center; padding: 8px 4px; appearance: textfield; }
.quantas input::-webkit-inner-spin-button { display: none; }
button:disabled { opacity: 0.4; cursor: default; }
.perigo { background: transparent; color: var(--erro); border: 1px solid var(--erro); }
.apagar { margin-top: 32px; border-top: 1px solid var(--contorno); }
#barra { position: sticky; bottom: 0; padding: 0 44px; background: linear-gradient(transparent, var(--fundo) 40%); }
body:has(#barra) { background: linear-gradient(var(--topo) 50%, var(--fundo) 50%); }
.barra { display: flex; gap: 16px; justify-content: space-between; align-items: center; max-width: 912px; margin: 0 auto 16px; padding: 12px 16px; background: var(--cartao); border: 1px solid var(--contorno); border-radius: 12px; box-shadow: 0 4px 20px #0006; }
.barra > div { min-width: 0; overflow-wrap: anywhere; }
.registo { display: flex; gap: 12px; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--contorno); }
.registo > div { min-width: 0; overflow-wrap: anywhere; }
:focus-visible { outline: 3px solid var(--principal); outline-offset: 2px; }
/* As notas a sair do bolso, no início. */
main:has(> .notas) { margin-top: 118px; }
.notas { position: absolute; z-index: -1; left: max(44px, calc((100% - 1060px) / 2)); right: max(44px, calc((100% - 1060px) / 2)); top: -112px; display: flex; gap: 12px; }
.notas a { flex: 1; min-width: 0; height: 180px; padding: 10px 16px; border-radius: 14px; color: #FFFFFF; text-decoration: none; transform: rotate(var(--r)); transition: translate .15s; }
.notas a:hover { translate: 0 -6px; }
.notas strong { display: block; font-size: clamp(22px, 3.6vw, 42px); font-weight: 800; line-height: 1.1; letter-spacing: -0.02em; white-space: nowrap; }
.notas span { font-weight: 600; font-size: clamp(14px, 1.6vw, 18px); }
.n50000 { background: #75498F; } .n20000 { background: #E3C23C; } .n10000 { background: #3B7F49; } .n5000 { background: #E3802B; }
.n2000 { background: #2D68AD; } .n1000 { background: #BF3F36; } .n500 { background: #5F6769; }
.notas .n20000, .notas .n5000 { color: #17201C; }
.moedas { display: flex; align-items: center; gap: 16px; width: fit-content; color: var(--texto); text-decoration: none; font-size: 20px; }
.moedas strong { font-size: 24px; }
/* As contas, como cartões nas ranhuras. */
::placeholder { color: var(--suave); opacity: 0.75; }
.estreita > .ranhuras { margin-top: 20px; }
.ranhuras { border-bottom: 8px solid var(--cartao); border-radius: 0 0 4px 4px; margin: 0 -6px; padding: 0 6px; }
.ranhuras a { display: flex; gap: 12px; justify-content: space-between; padding: 13px 20px 27px; margin-top: -14px; border-radius: 16px 16px 0 0; color: #17201C; font-size: 20px; font-weight: 600; text-decoration: none; transition: translate .15s; }
.ranhuras a:hover { translate: 0 -4px; }
.ranhuras a:first-child { margin-top: 0; }
.ranhuras a:last-child { padding-bottom: 13px; }
.ranhuras a:nth-child(5n+1) { background: #F7C873; } .ranhuras a:nth-child(5n+2) { background: #BFE0F2; } .ranhuras a:nth-child(5n+3) { background: #F4F5F2; }
.ranhuras a:nth-child(5n+4) { background: #F3B9A6; } .ranhuras a:nth-child(5n) { background: #CFE3B4; }
.ranhuras .erro { color: #A3271D; } .ranhuras .espera { color: #7A3A00; }
/* Com os valores escondidos, a aba da carteira fecha-se por cima do bolso. */
main:has(> .fechada) { padding-top: 204px; }
main > .fechada { position: absolute; inset: 0 0 auto; height: 128px; display: flex; justify-content: center; padding-top: 44px; background: var(--botao); border-radius: 28px 28px 44px 44px; color: var(--texto); font-size: 20px; font-weight: 600; text-decoration: none; }
.fechada::before { content: ""; position: absolute; inset: 11px; border: 2px dashed var(--pesponto); border-radius: 19px 19px 34px 34px; }
.fechada svg { position: absolute; top: 106px; left: calc(50% - 80px); overflow: visible; }
.fechada .lingua { fill: var(--botao); }
.fechada .ponto { fill: none; stroke: var(--pesponto); stroke-width: 2; stroke-dasharray: 6 5; }
.fechada .fecho { fill: var(--principal); }
.fechada .aro, .fechada .letra { fill: none; stroke: #17201C; stroke-opacity: 0.45; stroke-width: 1.8; }
.fechada .letra { stroke-opacity: 0.75; stroke-width: 3.4; stroke-linejoin: round; }
/* Os gráficos. */
.periodo { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 12px 24px; }
.periodo h1 { display: flex; align-items: center; font-size: 19px; font-weight: 500; color: var(--suave); }
.periodo .total { margin: 0; font-size: clamp(56px, 9vw, 92px); }
.periodo .tipos { margin: 0; gap: 0; background: var(--botao); border-radius: 24px; }
.seta { display: inline-flex; padding: 8px; border-radius: 20px; color: var(--texto); }
.seta svg, .categoria { fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
a.seta:hover { background: var(--botao); }
span.seta { opacity: 0.3; }
.graficos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 20px; margin-top: 28px; }
.grafico { min-width: 0; padding: 18px 20px; background: var(--cartao); border-radius: 18px; }
.grafico h2 { margin: 0; }
.grafico > p.suave { margin: 0 0 14px; font-size: 16px; }
.grafico i { display: block; border-radius: 0 4px 4px 0; background: var(--principal); }
.fatia { display: flex; align-items: center; gap: 12px; min-height: 54px; margin: 0 -8px; padding: 0 8px; border-radius: 12px; color: var(--texto); font-weight: 600; text-decoration: none; }
.fatia:hover { background: var(--botao); }
.fatia > .categoria { flex: none; width: 38px; height: 38px; padding: 8.5px; border-radius: 12px; background: var(--botao); }
.fatia > span { flex: 1; min-width: 0; }
.fatia > span > span { display: flex; justify-content: space-between; line-height: 1.3; }
.fatia i { height: 10px; margin-top: 4px; }
.fatia .sem { background: var(--suave); opacity: 0.45; }
.deve { display: grid; grid-template-columns: 24% 1fr auto; gap: 12px; align-items: center; min-height: 38px; }
.deve > :first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.deve i { height: 14px; background: var(--entrou); }
.desenho { display: block; width: 100%; height: auto; }
.desenho line { stroke: var(--grelha); }
.desenho text { fill: var(--suave); font-size: 13px; }
.desenho .forte { fill: var(--texto); font-weight: 700; }
.desenho .entrou { fill: var(--entrou); } .desenho .saiu { fill: var(--saiu); }
.desenho .area { fill: var(--principal); opacity: 0.12; }
.desenho .saldo { fill: none; stroke: var(--principal); stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; }
.desenho .fim { fill: var(--principal); stroke: var(--cartao); stroke-width: 2; }
.desenho .zona { fill: var(--texto); fill-opacity: 0; }
.desenho .zona:hover { fill-opacity: 0.1; }
.legenda { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 10px 0 0; font-size: 16px; }
.legenda span { display: flex; align-items: center; gap: 7px; }
.legenda i { width: 12px; height: 12px; border-radius: 3px; }
.legenda .entrou { background: var(--entrou); } .legenda .saiu { background: var(--saiu); }
.categorias { gap: 8px; }
.categorias legend { margin-bottom: 6px; }
.entrada .categorias label { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; margin: 0; padding: 0 16px; border-radius: 22px; background: var(--botao); color: var(--texto); cursor: pointer; }
.categorias label:has(:checked) { background: var(--principal); color: var(--sobre); font-weight: 600; }
.categorias label:has(:focus-visible) { outline: 3px solid var(--texto); outline-offset: 2px; }
.categorias input { position: absolute; inset: 0; opacity: 0; min-height: 0; margin: 0; cursor: pointer; }
@media (max-width: 700px) {
  main { padding-inline: 28px; }
  .notas { gap: 6px; inset-inline: 24px; }
  .notas a { padding: 8px 10px; }
}
@media (prefers-reduced-motion: reduce) { .notas a, .ranhuras a { transition: none; } }
`;
