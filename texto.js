// ============================================================
//  Texto nas figurinhas
//  !fig texto  → escreve uma frase na figurinha (embaixo, ou: !fig cima texto,
//                !fig meio texto, !fig texto de cima | texto de baixo)
//  !txt texto  → cria uma figurinha só com o texto, letras grandes
//
//  Usa o FFmpeg (o mesmo das figurinhas animadas) com o filtro
//  "drawtext", que desenha texto em cima da imagem.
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
const MAX_LETRAS_LEGENDA = 60;  // !fig texto: tamanho máximo da frase
const MAX_LETRAS_TXT = 80;      // !txt: tamanho máximo do texto
const CORES_TXT = ['white', 'yellow', '#00E5FF', '#FF4FD8', '#7CFF4F', '#FF9F1C'];
// !pisca: as cores em sequência (uma por quadro) e a velocidade da troca
const CORES_PISCA = ['#2B2BFF', '#00E676', '#FF1744', '#FFEA00', '#00E5FF', '#FF4FD8'];
const QUADROS_POR_SEGUNDO = 12; // trocas de cor por segundo (maior = pisca mais rápido)

// Procura uma fonte "grossa" no computador (Impact é a fonte clássica de meme)
const FONTES = [
    'C:\\Windows\\Fonts\\impact.ttf',                              // Windows
    'C:\\Windows\\Fonts\\arialbd.ttf',                             // Windows (reserva)
    '/usr/share/fonts/truetype/msttcorefonts/Impact.ttf',          // Linux com fontes da Microsoft
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',        // Linux (quase sempre tem)
    '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
];
const FONTE = FONTES.find((f) => fsSync.existsSync(f));

// Fonte do !pisca: "monoespaçada" (todas as letras com a mesma largura), igual
// ao texto ```assim``` do WhatsApp. Se não achar nenhuma, usa a fonte normal.
const FONTES_MONO = [
    'C:\\Windows\\Fonts\\consolab.ttf',                            // Windows: Consolas negrito
    'C:\\Windows\\Fonts\\consola.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',    // Linux
    '/usr/share/fonts/TTF/DejaVuSansMono-Bold.ttf',
];
const FONTE_MONO = FONTES_MONO.find((f) => fsSync.existsSync(f)) || FONTE;

// Quebra o texto em linhas de até "maxLetras" letras, sem cortar palavras no meio
// (a não ser que uma palavra sozinha seja maior que a linha)
function quebrarLinhas(texto, maxLetras) {
    const linhas = [];
    let atual = '';
    for (let palavra of texto.split(/\s+/).filter(Boolean)) {
        while (palavra.length > maxLetras) { // palavra gigante: corta em pedaços
            if (atual) { linhas.push(atual); atual = ''; }
            linhas.push(palavra.slice(0, maxLetras));
            palavra = palavra.slice(maxLetras);
        }
        if (!atual) atual = palavra;
        else if ((atual + ' ' + palavra).length <= maxLetras) atual += ' ' + palavra;
        else { linhas.push(atual); atual = palavra; }
    }
    if (atual) linhas.push(atual);
    return linhas;
}

// Monta um "drawtext" por linha, cada uma centralizada.
// O texto vai em arquivos (textfile) para não precisar se preocupar com
// caracteres especiais como : ' % que confundem o FFmpeg.
// estilo "mono" = fonte monoespaçada e sem contorno preto (usado no !pisca)
async function prepararLinhas(pasta, linhas, tamanho, cor, yDaLinha, estilo = 'meme', prefixo = '') {
    const filtros = [];
    const fonte = estilo === 'mono' ? 'mono.ttf' : 'fonte.ttf';
    const contorno = estilo === 'mono' ? '' : `borderw=${Math.max(3, Math.round(tamanho / 14))}:bordercolor=black:`;
    for (const [i, linha] of linhas.entries()) {
        await fs.writeFile(path.join(pasta, `${prefixo}linha${i}.txt`), linha, 'utf8');
        filtros.push(
            `drawtext=fontfile=${fonte}:textfile=${prefixo}linha${i}.txt:expansion=none:` +
            `fontsize=${tamanho}:fontcolor=${cor}:${contorno}` +
            `x=(w-text_w)/2:y=${yDaLinha(i)}`,
        );
    }
    return filtros;
}

// Cria uma pasta temporária, roda o FFmpeg lá dentro e apaga tudo no final
async function comPastaTemporaria(trabalho) {
    if (!FONTE) throw new Error('Não achei nenhuma fonte. No Linux: sudo apt install -y fonts-dejavu-core');
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'texto-fig-'));
    try {
        await fs.copyFile(FONTE, path.join(pasta, 'fonte.ttf'));
        await fs.copyFile(FONTE_MONO, path.join(pasta, 'mono.ttf'));
        return await trabalho(pasta);
    } finally {
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
}

// ---------- !fig texto ----------
// Onde vai o texto:
//   !fig frase            → embaixo (padrão)
//   !fig cima frase       → em cima   (também: "em cima", "encima", "topo")
//   !fig meio frase       → no meio   (também: "centro")
//   !fig baixo frase      → embaixo
//   !fig frase de cima | frase de baixo → as duas, estilo meme clássico
const POSICOES = [
    { posicao: 'cima', jeito: /^(em\s+cima|encima|cima|topo|em\s+cima:|cima:)\s+/i },
    { posicao: 'meio', jeito: /^(meio|centro|no\s+meio|meio:|centro:)\s+/i },
    { posicao: 'baixo', jeito: /^(embaixo|em\s+baixo|baixo|baixo:)\s+/i },
];

function lerPosicao(legenda) {
    legenda = legenda.trim();
    if (legenda.includes('|')) {
        const [cima, ...resto] = legenda.split('|');
        return [
            { texto: cima.trim(), posicao: 'cima' },
            { texto: resto.join(' ').trim(), posicao: 'baixo' },
        ].filter((b) => b.texto);
    }
    for (const { posicao, jeito } of POSICOES) {
        if (jeito.test(legenda)) return [{ texto: legenda.replace(jeito, '').trim(), posicao }];
    }
    return [{ texto: legenda, posicao: 'baixo' }];
}

// Escolhe o jeito de quebrar as linhas que deixa a letra maior, cabendo em "alturaMax"
function melhoresLinhas(texto, alturaMax) {
    let melhor = null;
    for (let maxLetras = 12; maxLetras <= 30; maxLetras++) {
        const linhas = quebrarLinhas(texto.slice(0, MAX_LETRAS_LEGENDA), maxLetras);
        if (linhas.length === 0) return null;
        const maisLonga = Math.max(...linhas.map((l) => l.length));
        const tamanho = Math.floor(Math.min(58, 480 / (0.5 * maisLonga), alturaMax / (1.1 * linhas.length)));
        if (!melhor || tamanho > melhor.tamanho) melhor = { linhas, tamanho };
    }
    return melhor;
}

async function escreverNaFigurinha(media, legenda, caminhoFfmpeg) {
    const ehVideo = media.mimetype.startsWith('video/');
    const blocos = lerPosicao(legenda);
    if (blocos.length === 0) return media;
    // Com texto em cima E embaixo, cada um pode ocupar menos espaço
    const alturaMax = blocos.length > 1 ? 170 : 230;

    return comPastaTemporaria(async (pasta) => {
        const entrada = path.join(pasta, 'entrada');
        const saida = path.join(pasta, ehVideo ? 'saida.mp4' : 'saida.png');
        await fs.writeFile(entrada, Buffer.from(media.data, 'base64'));

        const textos = [];
        for (const [b, { texto, posicao }] of blocos.entries()) {
            const melhor = melhoresLinhas(texto, alturaMax);
            if (!melhor) continue;
            const { linhas, tamanho } = melhor;
            const alturaLinha = Math.round(tamanho * 1.1);
            const alturaTotal = linhas.length * alturaLinha;
            const topo = posicao === 'cima' ? 18
                : posicao === 'meio' ? Math.round((512 - alturaTotal) / 2)
                : 512 - 18 - alturaTotal; // embaixo
            // nomes de arquivo diferentes para cada bloco (b0linha0, b1linha0...)
            const filtros = await prepararLinhas(pasta, linhas, tamanho, 'white', (i) => topo + i * alturaLinha, 'meme', `b${b}`);
            textos.push(...filtros);
        }
        if (textos.length === 0) return media;

        // Garante 512x512 (se não estiver quadrada, completa com fundo transparente) e escreve
        const filtro = [
            ehVideo ? null : 'format=rgba',
            'scale=512:512:force_original_aspect_ratio=decrease',
            `pad=512:512:(ow-iw)/2:(oh-ih)/2:color=${ehVideo ? 'black' : 'black@0'}`,
            ...textos,
        ].filter(Boolean).join(',');

        const opcoes = ehVideo
            ? ['-y', '-i', 'entrada', '-vf', filtro, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'saida.mp4']
            : ['-y', '-i', 'entrada', '-vf', filtro, '-frames:v', '1', 'saida.png'];
        await executar(caminhoFfmpeg, opcoes, { cwd: pasta });

        return new MessageMedia(ehVideo ? 'video/mp4' : 'image/png', await fs.readFile(saida, 'base64'));
    });
}

// ---------- !txt texto  /  !pisca texto ----------
// piscar = true → figurinha animada, o texto troca de cor a cada quadro
async function figurinhaDeTexto(texto, caminhoFfmpeg, piscar = false) {
    texto = texto.slice(0, MAX_LETRAS_TXT);

    // Testa vários tamanhos de linha e escolhe o que deixa a letra MAIOR
    let melhor = null;
    for (let maxLetras = 6; maxLetras <= 24; maxLetras++) {
        const linhas = quebrarLinhas(texto, maxLetras);
        const maisLonga = Math.max(...linhas.map((l) => l.length));
        // Cada letra ocupa mais ou menos 0,55 do tamanho da fonte; cada linha, 1,15
        const tamanho = Math.floor(Math.min(150, 470 / (0.55 * maisLonga), 470 / (1.15 * linhas.length)));
        if (!melhor || tamanho > melhor.tamanho) melhor = { linhas, tamanho };
    }
    const { linhas, tamanho } = melhor;
    const cor = CORES_TXT[Math.floor(Math.random() * CORES_TXT.length)];

    return comPastaTemporaria(async (pasta) => {
        const alturaLinha = Math.round(tamanho * 1.15);
        const topo = Math.round((512 - linhas.length * alturaLinha) / 2); // centraliza na vertical
        const yDaLinha = (i) => topo + i * alturaLinha;

        if (piscar) {
            // Um conjunto de textos para cada cor; "enable=eq(n,X)" mostra cada um
            // só no quadro X (n = número do quadro). Resultado: o texto "pisca" de cor.
            const filtros = [];
            for (const [quadro, corDoQuadro] of CORES_PISCA.entries()) {
                for (const filtro of await prepararLinhas(pasta, linhas, tamanho, corDoQuadro, yDaLinha, 'mono')) {
                    filtros.push(`${filtro}:enable='eq(n,${quadro})'`);
                }
            }
            const duracao = CORES_PISCA.length / QUADROS_POR_SEGUNDO;
            await executar(caminhoFfmpeg, [
                '-y', '-f', 'lavfi', '-i', `color=c=black@0.0:s=512x512:r=${QUADROS_POR_SEGUNDO}:d=${duracao},format=rgba`,
                '-vf', filtros.join(','),
                '-c:v', 'libwebp', '-loop', '0', '-q:v', '80', 'saida.webp',
            ], { cwd: pasta });
            return new MessageMedia('image/webp', await fs.readFile(path.join(pasta, 'saida.webp'), 'base64'));
        }

        const textos = await prepararLinhas(pasta, linhas, tamanho, cor, yDaLinha);

        // Fundo transparente 512x512 ("lavfi color" cria uma imagem do nada)
        await executar(caminhoFfmpeg, [
            '-y', '-f', 'lavfi', '-i', 'color=c=black@0.0:s=512x512,format=rgba',
            '-vf', textos.join(','), '-frames:v', '1', 'saida.png',
        ], { cwd: pasta });

        return new MessageMedia('image/png', await fs.readFile(path.join(pasta, 'saida.png'), 'base64'));
    });
}

module.exports = { escreverNaFigurinha, figurinhaDeTexto };
