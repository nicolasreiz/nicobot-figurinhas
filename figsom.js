// ============================================================
//  Figurinha COM SOM  (!figsom)
//
//  Uso: mande um vídeo com a legenda !figsom (ou responda um vídeo com !figsom)
//
//  ⚠️ EXPERIMENTAL. Em nov/2026 o WhatsApp ainda não lançou oficialmente a
//  figurinha com som, mas o código dela JÁ EXISTE dentro do WhatsApp Web, só
//  que desligado por uma "chave" (WAWebSoundStickerGating). Aqui nós:
//    1. tiramos o som do vídeo (até 10 s, no formato dos áudios de voz: ogg/opus);
//    2. enviamos o áudio ao servidor com a MESMA função que o WhatsApp Web usa;
//    3. ligamos a chave da figurinha com som só no navegador do bot;
//    4. mandamos a figurinha com o campo "stickerAudio" apontando para o áudio,
//       e o próprio WhatsApp Web monta a mensagem certinha (audioStickerMessage).
//  Se algo falhar, o bot manda a figurinha normal, sem som.
//
//  Para remover: apague este arquivo e as linhas marcadas com "FIGSOM" no index.js.
// ============================================================

const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const executar = promisify(execFile);

const SEGUNDOS_DE_SOM = 10;          // o WhatsApp aceita até ~10 s de som na figurinha
const MIMETYPE_SOM = 'audio/ogg; codecs=opus';

// ---------- 1) Tirar o som do vídeo ----------
// Devolve { dados (base64), segundos, tamanho } ou null se o vídeo não tiver som.
async function extrairSom(videoMedia, caminhoFfmpeg) {
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'figsom-'));
    try {
        const entrada = path.join(pasta, 'video');
        const saida = path.join(pasta, 'som.ogg');
        await fs.writeFile(entrada, Buffer.from(videoMedia.data, 'base64'));
        try {
            await executar(caminhoFfmpeg, [
                '-y', '-i', entrada,
                '-t', String(SEGUNDOS_DE_SOM),
                '-vn',                                  // só o som, sem imagem
                '-ac', '1', '-ar', '48000',             // mono, 48 kHz (padrão dos áudios de voz)
                '-c:a', 'libopus', '-b:a', '48k',
                saida,
            ], { timeout: 60000 });
        } catch (erro) {
            // "does not contain any stream" / "Output file is empty" = vídeo sem som
            if (/does not contain any stream|Output file .* is empty|matches no streams/i.test(String(erro.stderr || erro.message))) return null;
            throw erro;
        }
        const dados = await fs.readFile(saida);
        if (dados.length < 200) return null; // praticamente vazio = sem som

        // Descobre a duração do áudio gerado
        let segundos = SEGUNDOS_DE_SOM;
        try {
            await executar(caminhoFfmpeg, ['-i', saida], { timeout: 15000 });
        } catch (erro) {
            const m = String(erro.stderr || '').match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
            if (m) segundos = Math.max(1, Math.round(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])));
        }
        return { dados: dados.toString('base64'), segundos, tamanho: dados.length };
    } finally {
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
}

// ---------- 2 e 3) Enviar o áudio e ligar a chave (roda DENTRO do WhatsApp Web) ----------
// Guarda o áudio original (ogg) de cada som preparado, pro banco de figurinhas poder salvar
const somOriginal = new WeakMap(); // stickerAudio → { dados (base64), segundos }
const somOriginalDe = (stickerAudio) => (stickerAudio && somOriginal.get(stickerAudio)) || null;

async function prepararSomNoWhatsApp(client, som) {
    const resultado = await prepararNoNavegador(client, som);
    somOriginal.set(resultado, { dados: som.dados, segundos: som.segundos });
    return resultado;
}

async function prepararNoNavegador(client, som) {
    return client.pupPage.evaluate(async ({ dados, segundos, mimetype }) => {
        // Liga a chave da figurinha com som (só neste navegador)
        const chave = window.require('WAWebSoundStickerGating');
        chave.isSoundStickerConsumptionEnabled = () => true;

        const arquivo = window.WWebJS.mediaInfoToFile({ data: dados, mimetype, filename: 'som.ogg' });
        const filehash = await window.WWebJS.getFileHash(arquivo);
        // A chave de criptografia do áudio: 32 bytes aleatórios em base64 (o WhatsApp confere o tamanho)
        const mediaKey = btoa(String.fromCharCode(...window.crypto.getRandomValues(new Uint8Array(32))));

        const enviado = await window.require('WAWebUploadManager').encryptAndUpload({
            blob: arquivo,
            type: 'audio',
            signal: new AbortController().signal,
            mediaKey,
            uploadQpl: window.require('WAWebStartMediaUploadQpl').startMediaUploadQpl({ entryPoint: 'MediaUpload' }),
        });

        return {
            deprecatedMms3Url: enviado.url,
            directPath: enviado.directPath,
            mediaKey: enviado.mediaKey || mediaKey,
            mediaKeyTimestamp: enviado.mediaKeyTimestamp || Math.floor(Date.now() / 1000),
            filehash,
            encFilehash: enviado.encFilehash,
            size: arquivo.size,
            duration: segundos,
            mimetype,
        };
    }, { dados: som.dados, segundos: som.segundos, mimetype: MIMETYPE_SOM });
}

// ---------- Baixar o som de uma figurinha com som que JÁ EXISTE ----------
// A mensagem da figurinha com som guarda o "endereço" do áudio (stickerAudio).
// Aqui o bot baixa e abre esse áudio, igual o WhatsApp faz pra tocar.
// Devolve { dados (base64), segundos } ou null se a figurinha não tem som.
async function baixarSomDaFigurinha(client, idMensagem) {
    return client.pupPage.evaluate(async (id) => {
        const { Msg } = window.require('WAWebCollections');
        const m = Msg.get(id) || (await Msg.getMessagesById([id]))?.messages?.[0];
        const sa = m && m.stickerAudio;
        if (!sa || !sa.directPath) return null;
        const { startMediaDownloadQpl } = window.require('WAWebStartMediaDownloadQpl');
        const buf = await window.require('WAWebDownloadManager').downloadManager.downloadAndMaybeDecrypt({
            directPath: sa.directPath,
            encFilehash: sa.encFilehash,
            filehash: sa.filehash,
            mediaKey: sa.mediaKey,
            mimetype: sa.mimetype,
            type: 'audio',
            signal: new AbortController().signal,
            downloadQpl: startMediaDownloadQpl({ entryPoint: 'MediaDownload' }),
        });
        return { dados: await window.WWebJS.arrayBufferToBase64Async(buf), segundos: Math.max(1, Math.round(sa.duration || 5)) };
    }, idMensagem);
}

// ---------- Tudo junto ----------
// Devolve o objeto "stickerAudio" para mandar junto da figurinha, ou null se não deu.
async function somParaFigurinha(client, videoMedia, caminhoFfmpeg) {
    const som = await extrairSom(videoMedia, caminhoFfmpeg);
    if (!som) return null;
    return prepararSomNoWhatsApp(client, som);
}

// ---------- Imagem parada → figurinha animada ----------
// As figurinhas com som que salvam COM o som (as do !bratsong) são animadas.
// As feitas de foto parada salvavam sem som (ou viravam a figurinha original).
// Então, quando vai ter som, a imagem vira uma figurinha "animada" de 1 segundo
// (parece igual, mas para o WhatsApp é uma figurinha nova e animada).
async function imagemParaAnimada(media, caminhoFfmpeg) {
    const bytes = Buffer.from(media.data, 'base64');
    // Já é animada (webp com "ANIM")? Deixa como está.
    if (media.mimetype.includes('webp') && bytes.includes(Buffer.from('ANIM'))) return media;
    const { MessageMedia } = require('whatsapp-web.js');
    const fsp = require('fs/promises');
    const pasta = await fsp.mkdtemp(require('path').join(require('os').tmpdir(), 'figsom-anim-'));
    try {
        const ext = (media.mimetype.split('/')[1] || 'png').split(';')[0];
        const entrada = require('path').join(pasta, `entrada.${ext}`);
        const saida = require('path').join(pasta, 'animada.webp');
        await fsp.writeFile(entrada, bytes);
        await executar(caminhoFfmpeg, [
            '-y', '-loop', '1', '-t', '1', '-i', entrada,
            '-vf', 'fps=4,scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0',
            '-an', '-c:v', 'libwebp', '-loop', '0', '-q:v', '80', '-compression_level', '6',
            saida,
        ], { timeout: 60000 });
        return new MessageMedia('image/webp', (await fsp.readFile(saida)).toString('base64'), 'figsom.webp');
    } finally {
        await fsp.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
}

module.exports = { somParaFigurinha, extrairSom, prepararSomNoWhatsApp, imagemParaAnimada, somOriginalDe, baixarSomDaFigurinha };
