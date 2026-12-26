// ============================================================
//  Figurinha estilo "brat" (palavras aparecendo uma por uma)
//
//  !brat sua frase          → fundo branco
//  !brat verde sua frase    → fundo verde brat (ou outra cor da lista)
//  !brat #ff66cc sua frase  → qualquer cor em código (hex)
//
//  Cada quadro mostra uma palavra a mais. O texto é JUSTIFICADO
//  (as palavras se espalham até as bordas) e o tamanho da letra
//  diminui conforme a frase cresce, igual ao estilo do álbum brat.
//
//  Como desenha: usa o Chrome escondido que o bot já tem aberto
//  para desenhar cada quadro (o Chrome sabe medir e justificar texto
//  com perfeição). Depois o FFmpeg junta os quadros numa figurinha
//  animada.
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "BRAT" no index.js.
// ============================================================

const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const fsSync = require('fs');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const executar = promisify(execFile);

// ---------- Configurações ----------
const MAX_LETRAS = 90;
const MAX_PALAVRAS = 20;
const SEGUNDOS_POR_PALAVRA = 0.45;   // velocidade em que as palavras aparecem
const SEGUNDOS_NO_FINAL = 1.8;       // quanto tempo a frase completa fica parada
const DURACAO_MAXIMA = 8;            // segundos (o WhatsApp não gosta de figurinha longa)

// Nome da cor → [cor do fundo, cor da letra]
const CORES = {
    branco: ['#FFFFFF', '#000000'],
    verde: ['#8ACE00', '#000000'],      // o verde do brat
    brat: ['#8ACE00', '#000000'],
    rosa: ['#F7A8CF', '#000000'],
    azul: ['#7CC4FF', '#000000'],
    amarelo: ['#FFE34D', '#000000'],
    laranja: ['#FF9A3C', '#000000'],
    roxo: ['#B79CFF', '#000000'],
    vermelho: ['#FF4D4D', '#000000'],
    cinza: ['#D9D9D9', '#000000'],
    preto: ['#000000', '#FFFFFF'],

    // Tons especiais (pode escrever com hífen ou espaço: "rosa-choque" ou "rosa choque")
    'rosa-choque': ['#FF1493', '#000000'],
    'rosa-neon': ['#FF4FD8', '#000000'],
    'rosa-coquette': ['#F8C8DC', '#000000'],
    'rosa-bebe': ['#FFD9E6', '#000000'],
    pink: ['#FF69B4', '#000000'],
    'verde-neon': ['#39FF14', '#000000'],
    'verde-menta': ['#A8F0C6', '#000000'],
    'azul-bebe': ['#BFE3FF', '#000000'],
    'azul-marinho': ['#0B1F5C', '#FFFFFF'],
    lilas: ['#D7B8F3', '#000000'],
    coral: ['#FF7F6B', '#000000'],
    dourado: ['#E0B84A', '#000000'],
    bege: ['#EEDFC8', '#000000'],
    vinho: ['#6E1A2C', '#FFFFFF'],
};
const COR_PADRAO = 'branco';

// Fonte do brat: Arial Narrow (no Linux, a "irmã gêmea" Liberation Sans Narrow)
const FONTES = [
    'C:\\Windows\\Fonts\\ARIALN.TTF',
    '/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Regular.ttf',
    '/usr/share/fonts/truetype/liberation2/LiberationSansNarrow-Regular.ttf',
];
const FONTE = FONTES.find((f) => fsSync.existsSync(f));

// ---------- Ler o pedido: "!brat verde oi gente" ----------
function lerPedido(resto) {
    const palavras = resto.trim().split(/\s+/).filter(Boolean);
    // "lilás" → "lilas", "bebê" → "bebe" (tira acentos para achar a cor)
    const semAcento = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const primeira = semAcento(palavras[0]);
    const duas = `${primeira}-${semAcento(palavras[1])}`; // "rosa choque" → "rosa-choque"
    let fundo = CORES[COR_PADRAO][0];
    let letra = CORES[COR_PADRAO][1];

    if (CORES[duas] && palavras.length > 2) {
        [fundo, letra] = CORES[duas];
        palavras.splice(0, 2);
    } else if (CORES[primeira] && palavras.length > 1) {
        [fundo, letra] = CORES[primeira];
        palavras.shift();
    } else if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(primeira) && palavras.length > 1) {
        // Código curto (#F0F) vira o longo (#FF00FF)
        fundo = primeira.length === 4 ? '#' + [...primeira.slice(1)].map((c) => c + c).join('') : primeira;
        // Fundo escuro → letra branca; fundo claro → letra preta
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(fundo.slice(i, i + 2), 16));
        letra = r * 0.299 + g * 0.587 + b * 0.114 < 110 ? '#FFFFFF' : '#000000';
        palavras.shift();
    }
    return { palavras: palavras.slice(0, MAX_PALAVRAS), fundo, letra };
}

// ---------- Desenhar os quadros no Chrome ----------
// Roda DENTRO do Chrome: devolve uma imagem PNG (em texto base64) por quadro
async function desenharNoChrome({ fonteBase64, palavras, fundo, letra }) {
    const bytes = Uint8Array.from(atob(fonteBase64), (c) => c.charCodeAt(0));
    const fonte = new FontFace('BratFonte', bytes.buffer);
    await fonte.load();
    document.fonts.add(fonte);

    const LADO = 512;
    const MARGEM = 34;
    const LARGURA = LADO - MARGEM * 2;
    const canvas = document.createElement('canvas');
    canvas.width = LADO;
    canvas.height = LADO;
    const ctx = canvas.getContext('2d');

    // Arruma as palavras em linhas que cabem na largura
    function montarLinhas(lista, tamanho) {
        ctx.font = `${tamanho}px BratFonte`;
        const espaco = ctx.measureText(' ').width;
        const linhas = [];
        let atual = [];
        let larguraAtual = 0;
        for (const palavra of lista) {
            const w = ctx.measureText(palavra).width;
            if (w > LARGURA) return null; // palavra não cabe nem sozinha: letra grande demais
            const nova = atual.length ? larguraAtual + espaco + w : w;
            if (atual.length && nova > LARGURA) {
                linhas.push(atual);
                atual = [palavra];
                larguraAtual = w;
            } else {
                atual.push(palavra);
                larguraAtual = nova;
            }
        }
        if (atual.length) linhas.push(atual);
        return linhas;
    }

    const quadros = [];
    for (let n = 1; n <= palavras.length; n++) {
        const lista = palavras.slice(0, n);

        // Procura a MAIOR letra em que o texto todo cabe no quadrado
        let tamanho = 260;
        let linhas = null;
        for (; tamanho > 20; tamanho -= 4) {
            linhas = montarLinhas(lista, tamanho);
            if (linhas && linhas.length * tamanho * 1.02 <= LADO - MARGEM * 2) break;
        }
        const alturaLinha = tamanho * 1.02;

        ctx.filter = 'none';
        ctx.fillStyle = fundo;
        ctx.fillRect(0, 0, LADO, LADO);

        ctx.filter = 'blur(1.3px)'; // o leve desfoque do estilo brat
        ctx.fillStyle = letra;
        ctx.font = `${tamanho}px BratFonte`;
        ctx.textBaseline = 'middle';

        // Centraliza o bloco de texto na altura
        const topo = (LADO - linhas.length * alturaLinha) / 2 + alturaLinha / 2;
        linhas.forEach((linha, i) => {
            const y = topo + i * alturaLinha;
            const ultima = i === linhas.length - 1;
            const larguras = linha.map((p) => ctx.measureText(p).width);
            const soma = larguras.reduce((a, b) => a + b, 0);

            if (ultima || linha.length === 1) {
                // Última linha (ou uma palavra só): alinhada à esquerda, espaço normal
                const espaco = ctx.measureText(' ').width;
                let x = MARGEM;
                linha.forEach((p, j) => { ctx.fillText(p, x, y); x += larguras[j] + espaco; });
            } else {
                // Linhas do meio: JUSTIFICADAS (espaço dividido igualmente entre as palavras)
                const espaco = (LARGURA - soma) / (linha.length - 1);
                let x = MARGEM;
                linha.forEach((p, j) => { ctx.fillText(p, x, y); x += larguras[j] + espaco; });
            }
        });

        quadros.push(canvas.toDataURL('image/png').split(',')[1]);
    }
    return quadros;
}

// ---------- Criar a figurinha ----------
async function figurinhaBrat(resto, client, caminhoFfmpeg) {
    if (!FONTE) throw new Error('fonte Arial Narrow não encontrada (no Linux: sudo apt install fonts-liberation)');
    const { palavras, fundo, letra } = lerPedido(resto.slice(0, MAX_LETRAS));
    if (!palavras.length) throw new Error('sem texto');

    // Abre uma aba em branco no Chrome do bot só para desenhar (e fecha no final)
    const aba = await client.pupBrowser.newPage();
    let quadros;
    try {
        const fonteBase64 = (await fs.readFile(FONTE)).toString('base64');
        quadros = await aba.evaluate(desenharNoChrome, { fonteBase64, palavras, fundo, letra });
    } finally {
        await aba.close().catch(() => {});
    }

    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'brat-'));
    try {
        // Quanto tempo cada quadro fica na tela
        const porPalavra = Math.min(SEGUNDOS_POR_PALAVRA, (DURACAO_MAXIMA - SEGUNDOS_NO_FINAL) / quadros.length);
        let lista = '';
        for (let i = 0; i < quadros.length; i++) {
            await fs.writeFile(path.join(pasta, `q${i}.png`), Buffer.from(quadros[i], 'base64'));
            const duracao = i === quadros.length - 1 ? SEGUNDOS_NO_FINAL : porPalavra;
            lista += `file 'q${i}.png'\nduration ${duracao.toFixed(3)}\n`;
        }
        lista += `file 'q${quadros.length - 1}.png'\n`; // o FFmpeg pede o último repetido
        await fs.writeFile(path.join(pasta, 'lista.txt'), lista);

        // Junta os quadros numa figurinha animada (webp) que fica repetindo
        await executar(caminhoFfmpeg, [
            '-y', '-f', 'concat', '-safe', '0', '-i', 'lista.txt',
            '-fps_mode', 'vfr',
            '-c:v', 'libwebp', '-lossless', '0', '-q:v', '80', '-loop', '0',
            'brat.webp',
        ], { cwd: pasta, timeout: 60000 });

        const dados = await fs.readFile(path.join(pasta, 'brat.webp'), 'base64');
        return new MessageMedia('image/webp', dados, 'brat.webp');
    } finally {
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
}

module.exports = { figurinhaBrat, desenharNoChrome, lerPedido, CORES };
