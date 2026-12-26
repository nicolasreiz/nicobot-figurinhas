// ============================================================
//  Download de vídeos (Twitter/X, Instagram, TikTok, YouTube...)
//
//  Uso:  .download https://x.com/fulano/status/123
//        (também funciona com !download)
//
//  Usa o programa gratuito "yt-dlp" para baixar. Só baixa vídeos
//  PÚBLICOS: o bot não faz login em nenhuma rede social (assim
//  nenhuma conta corre risco de ser bloqueada).
//
//  Instalar o yt-dlp:
//    Windows:  winget install yt-dlp.yt-dlp
//    Linux:    sudo apt install -y pipx && pipx install yt-dlp
//  Os sites mudam toda hora; se parar de funcionar, atualize:
//    Windows:  winget upgrade yt-dlp.yt-dlp     Linux: pipx upgrade yt-dlp
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "DOWNLOAD" no index.js.
// ============================================================

const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const executar = promisify(execFile);

// ---------- Configurações ----------
const LIGADO = true;
const COMANDOS = ['.download', '!download'];
const DURACAO_MAXIMA = 180;            // segundos (3 minutos)
const TAMANHO_MAXIMO_MB = 15;          // vídeo maior que isso é comprimido (o WhatsApp recusa vídeo muito pesado)
const SEGUNDOS_ENTRE_DOWNLOADS = 60;   // por conversa: evita spam (e risco de ban)
const TEMPO_LIMITE = 2 * 60 * 1000;    // desiste se o download demorar mais de 2 minutos

// Só aceita links destes sites (evita usarem o bot para baixar qualquer coisa da internet)
const SITES_PERMITIDOS = [
    'twitter.com', 'x.com', 'instagram.com', 'tiktok.com',
    'youtube.com', 'youtu.be', 'facebook.com', 'fb.watch', 'threads.net', 'reddit.com',
];

// ---------- Achar o yt-dlp ----------
// Pode estar instalado como programa (yt-dlp) ou como módulo do Python.
// No Windows, o winget instala numa pasta que o terminal só "enxerga" depois
// de reiniciar o VS Code, então procuramos lá também.
function ytdlpDoWinget() {
    if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return [];
    const pacotes = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    try {
        return require('fs').readdirSync(pacotes)
            .filter((p) => p.startsWith('yt-dlp.yt-dlp'))
            .map((p) => [path.join(pacotes, p, 'yt-dlp.exe'), []]);
    } catch {
        return [];
    }
}

let comandoYtdlp = null;
async function acharYtdlp() {
    if (comandoYtdlp) return comandoYtdlp;
    for (const opcao of [['yt-dlp', []], ...ytdlpDoWinget(), ['python', ['-m', 'yt_dlp']], ['python3', ['-m', 'yt_dlp']]]) {
        try {
            await executar(opcao[0], [...opcao[1], '--version'], { timeout: 15000 });
            comandoYtdlp = opcao;
            return opcao;
        } catch { /* tenta a próxima */ }
    }
    return null;
}

// Confere se o texto é um link de um dos sites permitidos
function linkValido(texto) {
    try {
        const url = new URL(texto);
        if (!['http:', 'https:'].includes(url.protocol)) return null;
        const site = url.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.|vm\.|vt\.)/, '');
        if (!SITES_PERMITIDOS.some((s) => site === s || site.endsWith(`.${s}`))) return null;
        return url.href;
    } catch {
        return null;
    }
}

// ---------- Baixar ----------
async function baixarVideo(link, pasta, caminhoFfmpeg) {
    const [programa, argsIniciais] = await acharYtdlp();
    const saida = path.join(pasta, 'video.%(ext)s');
    const { stdout } = await executar(programa, [
        ...argsIniciais,
        '--no-playlist',                                   // só o vídeo do link, não a playlist toda
        // "<=?" = recusa vídeo longo, mas ACEITA quando o site não informa a duração
        // (sem o "?", posts do Instagram/Twitter sem duração eram pulados à toa)
        '--match-filter', `duration <=? ${DURACAO_MAXIMA}`,
        '--max-filesize', '100M',
        // Prefere até 720p em H.264 (o formato que o WhatsApp toca em qualquer celular)
        // (o codec vem ANTES da resolução: assim pega H.264 sempre que o site tiver)
        '-S', 'vcodec:h264,res:720,acodec:aac,ext:mp4:m4a',
        '--merge-output-format', 'mp4',
        '--ffmpeg-location', caminhoFfmpeg,
        '--socket-timeout', '20',
        '-o', saida,
        '--', link,                                        // "--" = o que vem depois é o link, nunca uma opção
    ], { timeout: TEMPO_LIMITE, maxBuffer: 10 * 1024 * 1024 });

    const arquivo = (await fs.readdir(pasta)).find((f) => f.startsWith('video.'));
    if (!arquivo) {
        // O yt-dlp terminou sem baixar nada: descobre o motivo pelo que ele escreveu
        const log = String(stdout || '');
        if (/does not pass filter/i.test(log)) throw new Error('longo demais');
        if (/max-filesize|larger than max/i.test(log)) throw new Error('pesado demais (mais de 100 MB)');
        throw new Error('indisponível: ' + log.split(/\r?\n/).filter(Boolean).slice(-2).join(' | '));
    }
    return path.join(pasta, arquivo);
}

// Descobre o formato (codec) do vídeo e do áudio. O "ffmpeg -i" sem saída
// termina com erro, mas escreve as informações do arquivo no stderr.
async function codecsDo(arquivo, caminhoFfmpeg) {
    let info = '';
    try {
        await executar(caminhoFfmpeg, ['-hide_banner', '-i', arquivo], { timeout: 30000 });
    } catch (erro) {
        info = String(erro.stderr || '');
    }
    const video = (info.match(/Video:\s*([a-z0-9_]+)/i) || [])[1] || '';
    const audio = (info.match(/Audio:\s*([a-z0-9_]+)/i) || [])[1] || '';
    return { video: video.toLowerCase(), audio: audio.toLowerCase() };
}

// Garante um MP4 que o WhatsApp aceita. Se estiver pesado, comprime (480p).
// O WhatsApp só toca como VÍDEO se for H.264 + AAC. O TikTok manda em HEVC (h265)
// e o YouTube às vezes em VP9/AV1: esses o WhatsApp só aceitava como ARQUIVO.
// Nesses casos o vídeo é convertido pra H.264.
async function prepararParaWhatsApp(arquivo, pasta, caminhoFfmpeg) {
    const { size } = await fs.stat(arquivo);
    const codecs = await codecsDo(arquivo, caminhoFfmpeg);
    const formatoBom = codecs.video === 'h264' && ['aac', ''].includes(codecs.audio);
    if (!formatoBom) console.log(`🔄 Vídeo em ${codecs.video || '?'}/${codecs.audio || 'sem som'}: convertendo pra H.264 (formato do WhatsApp)`);
    if (formatoBom && size <= TAMANHO_MAXIMO_MB * 1024 * 1024 && arquivo.endsWith('.mp4')) {
        // Leve o bastante: só reorganiza o arquivo (rápido, sem perder qualidade).
        // "+faststart" põe o "índice" do vídeo (moov) no COMEÇO do arquivo. O yt-dlp deixa
        // no final, e o WhatsApp Web recusava como vídeo e só aceitava como documento.
        const organizado = path.join(pasta, 'organizado.mp4');
        try {
            await executar(caminhoFfmpeg, [
                '-y', '-i', arquivo, '-map', '0:v:0', '-map', '0:a:0?',
                '-c', 'copy', '-movflags', '+faststart', organizado,
            ], { timeout: TEMPO_LIMITE });
            return organizado;
        } catch {
            return arquivo; // se não der, manda o original mesmo
        }
    }

    // Leve: converte mantendo até 720p. Pesado (ou se ficar pesado): diminui pra 480p.
    const comprimido = path.join(pasta, 'comprimido.mp4');
    const alturas = size <= TAMANHO_MAXIMO_MB * 1024 * 1024 ? [720, 480] : [480];
    for (const altura of alturas) {
        await executar(caminhoFfmpeg, [
            '-y', '-i', arquivo,
            '-map', '0:v:0', '-map', '0:a:0?',
            '-vf', `scale=-2:'min(${altura},ih)'`,       // no máximo essa altura (sem esticar vídeo pequeno)
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart',
            comprimido,
        ], { timeout: TEMPO_LIMITE });
        const novo = await fs.stat(comprimido);
        if (novo.size <= TAMANHO_MAXIMO_MB * 1024 * 1024) return comprimido;
    }
    throw new Error('vídeo pesado demais mesmo comprimido');
}

// ---------- Enviar ----------
// Tenta como vídeo normal; se a biblioteca der erro, tenta como documento (arquivo).
async function enviarVideo(msg, media) {
    try {
        await msg.reply(media);
        return 'vídeo';
    } catch (erro) {
        console.log(`ℹ️ Vídeo normal falhou: ${String(erro.message || erro).split('\n')[0]}. Tentando como documento...`);
        // Detalhes do erro (para descobrir o motivo, se continuar acontecendo)
        console.log(`   detalhes: ${String(erro.stack || '').split('\n').slice(0, 4).join(' | ')}`);
    }
    await msg.reply(media, undefined, { sendMediaAsDocument: true });
    return 'documento';
}

// ---------- Entrada principal ----------
const ultimoDownload = new Map(); // conversa → horário
let baixandoAgora = false;        // um download por vez (não pesa o PC)

async function download(msg, caminhoFfmpeg) {
    if (!LIGADO) return false;
    const [primeira, segunda] = (msg.body || '').trim().split(/\s+/);
    if (!COMANDOS.includes((primeira || '').toLowerCase())) return false;

    const link = linkValido(segunda || '');
    if (!link) {
        msg.reply('⏬ Use assim: *.download https://x.com/...*\nFunciona com Twitter/X, Instagram, TikTok, YouTube e outros (só vídeos *públicos*).').catch(() => {});
        return true;
    }

    const agora = Date.now();
    const espera = SEGUNDOS_ENTRE_DOWNLOADS * 1000 - (agora - (ultimoDownload.get(msg.from) || 0));
    if (espera > 0) {
        msg.reply(`⏳ Calma! Próximo download em ${Math.ceil(espera / 1000)}s.`).catch(() => {});
        return true;
    }
    if (baixandoAgora) {
        msg.reply('⏳ Já estou baixando outro vídeo. Tenta de novo daqui a pouco.').catch(() => {});
        return true;
    }
    if (!(await acharYtdlp())) {
        console.error('❌ yt-dlp não instalado. Windows: winget install yt-dlp.yt-dlp');
        msg.reply('😵 O download não está disponível agora.').catch(() => {});
        return true;
    }

    ultimoDownload.set(msg.from, agora);
    baixandoAgora = true;
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'download-'));
    try {
        await msg.reply('⏬ Baixando o vídeo, só um instante...').catch(() => {});
        const baixado = await baixarVideo(link, pasta, caminhoFfmpeg);
        const final = await prepararParaWhatsApp(baixado, pasta, caminhoFfmpeg);
        const media = new MessageMedia('video/mp4', await fs.readFile(final, 'base64'), 'video.mp4');
        const jeito = await enviarVideo(msg, media);
        console.log(`⏬ Download enviado como ${jeito} para ${msg.from}`);
    } catch (erro) {
        const texto = String((erro.stderr || '') + (erro.message || erro));
        console.error(`❌ Erro no download: ${texto.split('\n').filter(Boolean).slice(-2).join(' | ')}`);
        let aviso = '😵 Não consegui baixar esse vídeo. Ele é *público*?';
        if (/does not pass filter|longo demais/i.test(texto)) aviso = `⏱️ Vídeo longo demais! Máximo de ${DURACAO_MAXIMA / 60} minutos.`;
        else if (/instagram/i.test(link) && /login|cookies|empty media|not granting/i.test(texto)) aviso = '📸 O Instagram está bloqueando downloads sem login nesse vídeo. Tenta um link de outro site (TikTok, X, YouTube).';
        else if (/login|private|privad|sign in|cookies/i.test(texto)) aviso = '🔒 Esse vídeo é privado ou pede login. Só consigo baixar vídeos *públicos*.';
        else if (/pesado/i.test(texto)) aviso = '📦 Esse vídeo é pesado demais para o WhatsApp.';
        else if (/no video|There's no video/i.test(texto)) aviso = '🖼️ Esse post não tem vídeo.';
        msg.reply(aviso).catch(() => {});
    } finally {
        baixandoAgora = false;
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
    return true;
}

// ---------- Só o áudio (!audio link) ----------
const COMANDOS_AUDIO = ['.audio', '!audio', '!mp3'];
const DURACAO_MAXIMA_AUDIO = 600;      // segundos (10 minutos): áudio é leve, dá pra ser mais longo
const TAMANHO_MAXIMO_AUDIO_MB = 15;
const SEGUNDOS_ENTRE_AUDIOS = 10;      // por conversa (o vídeo continua com 1 minuto)
const ultimoAudio = new Map();         // conversa → horário

async function baixarAudio(link, pasta, caminhoFfmpeg) {
    const [programa, argsIniciais] = await acharYtdlp();
    const { stdout } = await executar(programa, [
        ...argsIniciais,
        '--no-playlist',
        '--match-filter', `duration <=? ${DURACAO_MAXIMA_AUDIO}`,
        '--max-filesize', '200M',
        // "bestaudio/best": sites como o TikTok não têm "só áudio", aí baixa o vídeo e tira o som
        '-f', 'bestaudio/best',
        '-x', '--audio-format', 'mp3', '--audio-quality', '128K',
        '--ffmpeg-location', caminhoFfmpeg,
        '--socket-timeout', '20',
        '--encoding', 'utf-8',
        '-O', 'after_move:title',                           // escreve o título da música no fim
        '-o', path.join(pasta, 'audio.%(ext)s'),
        '--', link,
    ], { timeout: TEMPO_LIMITE, maxBuffer: 10 * 1024 * 1024 });

    const arquivo = (await fs.readdir(pasta)).find((f) => f === 'audio.mp3');
    if (!arquivo) {
        const log = String(stdout || '');
        if (/does not pass filter/i.test(log)) throw new Error('longo demais');
        throw new Error('indisponível: ' + log.split(/\r?\n/).filter(Boolean).slice(-2).join(' | '));
    }
    const titulo = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || 'audio';
    return { caminho: path.join(pasta, arquivo), titulo };
}

async function audio(msg, caminhoFfmpeg) {
    if (!LIGADO) return false;
    const [primeira, segunda] = (msg.body || '').trim().split(/\s+/);
    if (!COMANDOS_AUDIO.includes((primeira || '').toLowerCase())) return false;

    const link = linkValido(segunda || '');
    if (!link) {
        msg.reply('🎧 Use assim: *!audio https://youtu.be/...*\nEu mando só o áudio do vídeo (até 10 minutos). Funciona com YouTube, TikTok, Instagram, Twitter/X... (só vídeos *públicos*).').catch(() => {});
        return true;
    }

    const agora = Date.now();
    const espera = SEGUNDOS_ENTRE_AUDIOS * 1000 - (agora - (ultimoAudio.get(msg.from) || 0));
    if (espera > 0) {
        msg.reply(`⏳ Calma! Próximo áudio em ${Math.ceil(espera / 1000)}s.`).catch(() => {});
        return true;
    }
    if (baixandoAgora) {
        msg.reply('⏳ Já estou baixando outra coisa. Tenta de novo daqui a pouco.').catch(() => {});
        return true;
    }
    if (!(await acharYtdlp())) {
        console.error('❌ yt-dlp não instalado. Windows: winget install yt-dlp.yt-dlp');
        msg.reply('😵 O download não está disponível agora.').catch(() => {});
        return true;
    }

    ultimoAudio.set(msg.from, agora);
    baixandoAgora = true;
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'audio-'));
    try {
        await msg.reply('🎧 Baixando o áudio, só um instante...').catch(() => {});
        const { caminho, titulo } = await baixarAudio(link, pasta, caminhoFfmpeg);
        const { size } = await fs.stat(caminho);
        if (size > TAMANHO_MAXIMO_AUDIO_MB * 1024 * 1024) throw new Error('pesado demais');
        const nome = titulo.replace(/[\\/:*?"<>|]/g, '').slice(0, 60).trim() || 'audio';
        const media = new MessageMedia('audio/mpeg', await fs.readFile(caminho, 'base64'), `${nome}.mp3`);
        try {
            await msg.reply(media);
        } catch (erro) {
            console.log(`ℹ️ Áudio normal falhou: ${String(erro.message || erro).split('\n')[0]}. Tentando como documento...`);
            await msg.reply(media, undefined, { sendMediaAsDocument: true });
        }
        console.log(`🎧 Áudio enviado para ${msg.from}: ${nome}`);
    } catch (erro) {
        const texto = String((erro.stderr || '') + (erro.message || erro));
        console.error(`❌ Erro no áudio: ${texto.split('\n').filter(Boolean).slice(-2).join(' | ')}`);
        let aviso = '😵 Não consegui pegar o áudio desse link. O vídeo é *público*?';
        if (/does not pass filter|longo demais/i.test(texto)) aviso = `⏱️ Longo demais! Máximo de ${DURACAO_MAXIMA_AUDIO / 60} minutos.`;
        else if (/login|private|privad|sign in|cookies/i.test(texto)) aviso = '🔒 Esse vídeo é privado ou pede login. Só consigo vídeos *públicos*.';
        else if (/pesado/i.test(texto)) aviso = '📦 Esse áudio ficou pesado demais para o WhatsApp.';
        msg.reply(aviso).catch(() => {});
    } finally {
        baixandoAgora = false;
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
    return true;
}

module.exports = { download, audio, acharYtdlp, baixarAudio, baixarVideo, linkValido };

