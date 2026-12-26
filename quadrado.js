// ============================================================
//  Corta imagens e vídeos em QUADRADO (pegando o centro)
//
//  Sem isso, a biblioteca encolhe a foto e preenche o que sobra com
//  fundo transparente, deixando a figurinha com "bordas" vazias.
//  Aqui usamos o FFmpeg (o mesmo das figurinhas animadas) para cortar
//  antes de transformar em figurinha.
// ============================================================

const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const executar = promisify(execFile);

// Filtro do FFmpeg, lido em português:
//   crop=  → corta um quadrado do tamanho do MENOR lado (largura ou altura).
//            Sem posição informada, o FFmpeg corta bem do centro.
//   scale= → redimensiona para 512x512, o tamanho padrão de figurinha.
const FILTRO_QUADRADO = "crop='min(iw,ih)':'min(iw,ih)',scale=512:512";

async function deixarQuadrado(media, caminhoFfmpeg) {
    const ehImagem = media.mimetype.startsWith('image/');
    const ehVideo = media.mimetype.startsWith('video/');

    // Figurinhas (webp) já são quadradas; outros tipos não mexemos
    if ((!ehImagem && !ehVideo) || media.mimetype.includes('webp')) return media;

    // O FFmpeg trabalha com arquivos, então salvamos numa pasta temporária do Windows
    const nome = `figurinha-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entrada = path.join(os.tmpdir(), `${nome}-entrada`);
    const saida = path.join(os.tmpdir(), `${nome}-saida.${ehImagem ? 'png' : 'mp4'}`);

    try {
        await fs.writeFile(entrada, Buffer.from(media.data, 'base64'));

        const opcoes = ehImagem
            ? ['-y', '-i', entrada, '-vf', FILTRO_QUADRADO, '-frames:v', '1', saida]
            : ['-y', '-i', entrada, '-vf', FILTRO_QUADRADO, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', saida];

        await executar(caminhoFfmpeg, opcoes);

        const dados = await fs.readFile(saida, 'base64');
        return new MessageMedia(ehImagem ? 'image/png' : 'video/mp4', dados, media.filename);
    } finally {
        // "finally" roda sempre, dando certo ou errado: apaga os arquivos temporários
        await fs.unlink(entrada).catch(() => {});
        await fs.unlink(saida).catch(() => {});
    }
}

// ---------- Vídeo → figurinha animada (webp) ----------
// A biblioteca whatsapp-web.js faz essa conversão sozinha, mas usa a opção
// "-vsync", que foi REMOVIDA nas versões novas do FFmpeg (dá erro
// "Unrecognized option 'vsync'"). Então convertemos nós mesmos. Quando a mídia
// já chega como webp, a biblioteca só coloca o nome/autor e envia.
const LIMITE_TAMANHO = 1000 * 1024; // figurinha animada acima de ~1 MB costuma falhar no WhatsApp

// Tentativas da melhor para a mais leve: se ficar pesada demais, tenta de novo mais leve
// (as últimas encurtam o vídeo e diminuem o desenho dentro do quadrado, para vídeos muito "pesados")
const TENTATIVAS = [
    { fps: 15, qualidade: 60, lado: 512, segundos: 10 },
    { fps: 12, qualidade: 40, lado: 512, segundos: 10 },
    { fps: 10, qualidade: 25, lado: 512, segundos: 10 },
    { fps: 10, qualidade: 15, lado: 448, segundos: 7 },
    { fps: 8, qualidade: 10, lado: 384, segundos: 5 },
];

async function videoParaWebp(media, caminhoFfmpeg, duracaoMaxima) {
    const nome = `animada-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entrada = path.join(os.tmpdir(), `${nome}-entrada`);
    const saida = path.join(os.tmpdir(), `${nome}-saida.webp`);

    try {
        await fs.writeFile(entrada, Buffer.from(media.data, 'base64'));
        let dados = null;

        for (const { fps, qualidade, lado, segundos } of TENTATIVAS) {
            await executar(caminhoFfmpeg, [
                '-y', '-i', entrada,
                '-t', String(Math.min(duracaoMaxima, segundos)),
                // cabe em "lado"x"lado" sem esticar, completa até 512x512 com transparente e define os quadros por segundo
                '-vf', `fps=${fps},scale=${lado}:${lado}:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0`,
                '-an', '-c:v', 'libwebp', '-loop', '0', '-q:v', String(qualidade), '-compression_level', '6',
                saida,
            ]);
            dados = await fs.readFile(saida);
            if (dados.length <= LIMITE_TAMANHO) break; // ficou leve o bastante
        }
        const kb = Math.round(dados.length / 1024);
        if (dados.length > LIMITE_TAMANHO) console.log(`⚠️ Figurinha animada ficou pesada mesmo assim (${kb} KB), pode falhar no envio`);

        return new MessageMedia('image/webp', dados.toString('base64'), media.filename);
    } finally {
        await fs.unlink(entrada).catch(() => {});
        await fs.unlink(saida).catch(() => {});
    }
}

// ---------- !figgrande: figurinha GIGANTE (experimento) ----------
// Figurinha normal é 512x512. Aqui mantemos a foto inteira (sem cortar em
// quadrado) e com o lado maior em até 1024 pixels. Alguns WhatsApps novos
// mostram figurinhas assim bem maiores. Se ficar pesada, tenta mais leve.
const TENTATIVAS_GRANDE = [
    { lado: 1024, qualidade: 85 },
    { lado: 1024, qualidade: 65 },
    { lado: 896, qualidade: 55 },
    { lado: 768, qualidade: 50 },
];
const LIMITE_GRANDE = 500 * 1024;

async function figuraGrande(media, caminhoFfmpeg) {
    const nome = `grande-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entrada = path.join(os.tmpdir(), `${nome}-entrada`);
    const saida = path.join(os.tmpdir(), `${nome}-saida.webp`);
    try {
        await fs.writeFile(entrada, Buffer.from(media.data, 'base64'));
        let dados = null;
        for (const t of TENTATIVAS_GRANDE) {
            // aumenta ou diminui até o lado maior ficar com t.lado pixels, sem distorcer
            const filtro = `scale='if(gte(iw,ih),${t.lado},-2)':'if(gte(iw,ih),-2,${t.lado})'`;
            await executar(caminhoFfmpeg, ['-y', '-i', entrada, '-vf', filtro, '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(t.qualidade), saida]);
            dados = await fs.readFile(saida);
            if (dados.length <= LIMITE_GRANDE) break;
        }
        return new MessageMedia('image/webp', dados.toString('base64'), 'grande.webp');
    } finally {
        await fs.unlink(entrada).catch(() => {});
        await fs.unlink(saida).catch(() => {});
    }
}

// Vídeo → figurinha animada GRANDE (sem cortar, lado maior de até 768 px)
const TENTATIVAS_GRANDE_VIDEO = [
    { lado: 768, fps: 15, qualidade: 55, segundos: 10 },
    { lado: 768, fps: 12, qualidade: 35, segundos: 10 },
    { lado: 640, fps: 10, qualidade: 30, segundos: 8 },
    { lado: 576, fps: 10, qualidade: 20, segundos: 6 },
    { lado: 512, fps: 8, qualidade: 15, segundos: 5 },
];

async function videoGrande(media, caminhoFfmpeg, duracaoMaxima) {
    const nome = `grandev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const entrada = path.join(os.tmpdir(), `${nome}-entrada`);
    const saida = path.join(os.tmpdir(), `${nome}-saida.webp`);
    try {
        await fs.writeFile(entrada, Buffer.from(media.data, 'base64'));
        let dados = null;
        for (const t of TENTATIVAS_GRANDE_VIDEO) {
            const escala = `scale='if(gte(iw,ih),${t.lado},-2)':'if(gte(iw,ih),-2,${t.lado})'`;
            await executar(caminhoFfmpeg, [
                '-y', '-i', entrada, '-t', String(Math.min(duracaoMaxima, t.segundos)),
                '-vf', `fps=${t.fps},${escala},format=rgba`,
                '-an', '-c:v', 'libwebp', '-loop', '0', '-q:v', String(t.qualidade), '-compression_level', '6',
                saida,
            ]);
            dados = await fs.readFile(saida);
            if (dados.length <= LIMITE_TAMANHO) break;
        }
        if (dados.length > LIMITE_TAMANHO) console.log(`⚠️ Figurinha grande animada ficou pesada (${Math.round(dados.length / 1024)} KB), pode falhar`);
        return new MessageMedia('image/webp', dados.toString('base64'), 'grande.webp');
    } finally {
        await fs.unlink(entrada).catch(() => {});
        await fs.unlink(saida).catch(() => {});
    }
}

module.exports = { videoGrande, figuraGrande, deixarQuadrado, videoParaWebp };
