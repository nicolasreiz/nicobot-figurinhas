// ============================================================
//  Figurinha brat COM MÚSICA  (!bratsong)
//
//  Uso:
//    !bratsong sua frase | nome da música
//    !bratsong sua frase | nome da música 0:08
//    !bratsong sua frase | nome da música 0:08-0:15
//    !bratsong verde sua frase | link do YouTube 1:02
//    !bratsong sua frase | link do TikTok
//
//  Como funciona:
//    1. Procura a música no YouTube pelo nome (ou usa o link).
//    2. Se a pessoa não disse o tempo, pega o trecho "mais repetido"
//       do vídeo (o gráfico que o YouTube mostra na barra), que
//       quase sempre é o refrão.
//    3. Baixa SÓ aquele pedaço do áudio (até 10 s) com o yt-dlp.
//    4. Faz a figurinha brat normal e manda com o som junto,
//       igual ao !figsom.
//
//  Precisa do yt-dlp (o mesmo do !download) e do FFmpeg.
//  Para remover: apague este arquivo e as linhas marcadas com
//  "BRATSONG" no index.js.
// ============================================================

const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { acharYtdlp } = require('./download');
const { prepararSomNoWhatsApp } = require('./figsom');
const { figurinhaBrat } = require('./brat');

const executar = promisify(execFile);

// ---------- Configurações ----------
const SEGUNDOS_PADRAO = 10;          // duração do som quando a pessoa não diz o fim
const SEGUNDOS_MAXIMO = 10;          // o WhatsApp aceita até ~10 s de som na figurinha
const DURACAO_MAXIMA_VIDEO = 20 * 60; // ignora vídeos com mais de 20 min (compilados, lives...)
const SEGUNDOS_ENTRE_USOS = 30;      // por conversa: evita spam
const TEMPO_LIMITE = 90 * 1000;      // desiste se o YouTube demorar mais que isso

const ultimoUso = new Map(); // conversa → horário

// "1:05" → 65   ·   "1:02:30" → 3750
function paraSegundos(texto) {
    return texto.split(':').reduce((total, parte) => total * 60 + Number(parte), 0);
}

// 65 → "1:05"
function paraRelogio(segundos) {
    const s = Math.floor(segundos);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- Ler o pedido ----------
// "oi gente | why do birds 0:08-0:15" → { frase, musica, inicio, fim }
function lerPedidoSom(texto, { fraseOpcional = false } = {}) {
    const divisao = texto.indexOf('|');
    if (divisao < 0) return null;
    const frase = texto.slice(0, divisao).trim();
    let musica = texto.slice(divisao + 1).trim();
    let inicio = null;
    let fim = null;

    // Tempo no final: "0:08" ou "0:08-0:15" (aceita "a" ou "até" no lugar do traço)
    const tempo = musica.match(/\s*(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*(?:-|a|até|ate)\s*(\d{1,2}:\d{2}(?::\d{2})?))?\s*$/i);
    if (tempo) {
        inicio = paraSegundos(tempo[1]);
        if (tempo[2]) fim = paraSegundos(tempo[2]);
        musica = musica.slice(0, tempo.index).trim();
    }
    if ((!frase && !fraseOpcional) || !musica) return null;
    return { frase, musica, inicio, fim };
}

// Aceita link do YouTube ou do TikTok; qualquer outro texto vira uma busca pelo nome no YouTube
const SITES_ACEITOS = ['youtube.com', 'youtu.be', 'tiktok.com'];
function alvoDaBusca(musica) {
    try {
        const url = new URL(musica);
        const site = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.|vm\.|vt\.)/, '');
        if (SITES_ACEITOS.includes(site)) return url.href;
    } catch { /* não é link */ }
    return `ytsearch1:${musica}`;
}

// ---------- 1) Achar a música ----------
async function procurarMusica(musica) {
    const [programa, argsIniciais] = await acharYtdlp();
    const { stdout } = await executar(programa, [
        ...argsIniciais, '--dump-single-json', '--no-playlist', '--no-warnings', '--socket-timeout', '20',
        '--', alvoDaBusca(musica),
    ], { timeout: TEMPO_LIMITE, maxBuffer: 20 * 1024 * 1024 });
    const resultado = JSON.parse(stdout);
    const video = resultado.entries ? resultado.entries[0] : resultado;
    if (!video) throw new Error('não achei');
    return {
        link: video.webpage_url || `https://www.youtube.com/watch?v=${video.id}`,
        titulo: video.track ? `${video.track}${video.artist ? ' - ' + video.artist : ''}` : (video.title || musica).slice(0, 80),
        duracao: video.duration || 0,
        mapaDeCalor: video.heatmap || [],
    };
}

// Trecho mais repetido (pula o comecinho, que sempre tem um pico de quem acabou de abrir o vídeo)
function trechoMaisRepetido(video) {
    const pontos = video.mapaDeCalor.filter((p) => p.start_time >= video.duracao * 0.08);
    if (!pontos.length) {
        // Sem o gráfico (TikTok nunca tem): vídeo curto começa do início; música longa, em 0:30
        return video.duracao && video.duracao <= 60 ? 0 : Math.min(30, Math.max(0, video.duracao - SEGUNDOS_PADRAO));
    }
    const melhor = pontos.reduce((a, b) => (b.value > a.value ? b : a));
    return Math.floor(melhor.start_time);
}

// ---------- 2) Baixar só o pedaço do áudio e converter ----------
// No YouTube baixa SÓ o pedaço (a música inteira seria pesada).
// No TikTok o corte direto falha, mas o vídeo é curto: baixa inteiro e o FFmpeg corta.
async function baixarTrecho(link, inicio, fim, caminhoFfmpeg) {
    const [programa, argsIniciais] = await acharYtdlp();
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'bratsong-'));
    let soOPedaco = /youtube\.com|youtu\.be/i.test(link);
    const baixar = () => executar(programa, [
        ...argsIniciais, '-f', 'bestaudio/best', '--no-playlist', '--no-warnings', '-q',
        ...(soOPedaco
            ? ['--download-sections', `*${inicio}-${fim}`, '--force-keyframes-at-cuts'] // corta no segundo exato
            : ['--max-filesize', '60M']),
        '--ffmpeg-location', caminhoFfmpeg,
        '--socket-timeout', '20',
        '-o', path.join(pasta, 'trecho.%(ext)s'),
        '--', link,
    ], { timeout: TEMPO_LIMITE });
    try {
        try {
            await baixar();
        } catch (erro) {
            if (!soOPedaco) throw erro;
            // Baixar só o pedaço às vezes falha (o FFmpeg trava no corte).
            // Plano B: baixa o áudio inteiro e corta aqui no computador.
            console.log(`ℹ️ Trecho direto falhou (${String(erro.stderr || erro.message).trim().split('\n').pop()}). Baixando a música inteira...`);
            for (const f of await fs.readdir(pasta)) await fs.rm(path.join(pasta, f), { force: true }).catch(() => {});
            soOPedaco = false;
            await baixar();
        }

        const arquivo = (await fs.readdir(pasta)).find((f) => f.startsWith('trecho.') && !f.endsWith('.part'));
        if (!arquivo) throw new Error('o site não deixou baixar');

        // Converte para o formato dos áudios de voz (ogg/opus mono), igual ao !figsom
        const saida = path.join(pasta, 'som.ogg');
        await executar(caminhoFfmpeg, [
            '-y',
            ...(soOPedaco ? [] : ['-ss', String(inicio)]), // vídeo inteiro: pula até o início pedido
            '-i', path.join(pasta, arquivo),
            '-t', String(fim - inicio), '-vn',
            '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k',
            saida,
        ], { timeout: 60000 });
        return (await fs.readFile(saida)).toString('base64');
    } finally {
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
}

// ---------- Tudo junto ----------
// Devolve { erro } (texto pra responder) ou { figurinha, stickerAudio, titulo, inicio, fim }
async function bratComMusica(texto, msg, client, caminhoFfmpeg) {
    const pedido = lerPedidoSom(texto);
    if (!pedido) return { erro: 'uso' };
    // Faz a figurinha e baixa o som ao mesmo tempo (fica mais rápido)
    const figurinhaPronta = figurinhaBrat(pedido.frase, client, caminhoFfmpeg);
    figurinhaPronta.catch(() => {}); // se o som der erro antes, não deixa esse erro "solto"
    const som = await somDaMusica(pedido, msg, client, caminhoFfmpeg, '!bratsong');
    if (som.erro) return som;
    return { figurinha: await figurinhaPronta, ...som };
}

// Procura a música, corta o trecho e prepara o som pra ir junto de uma figurinha.
// Usado pelo !bratsong e pelo !figsom com música.
// Devolve { erro } ou { stickerAudio, titulo, inicio, fim }
async function somDaMusica(pedido, msg, client, caminhoFfmpeg, nomeComando) {
    const agora = Date.now();
    const espera = SEGUNDOS_ENTRE_USOS * 1000 - (agora - (ultimoUso.get(msg.from) || 0));
    if (espera > 0) return { erro: `⏳ Calma! Espere ${Math.ceil(espera / 1000)} s pra fazer outra figurinha com música.` };

    if (!(await acharYtdlp())) return { erro: `❌ O *${nomeComando}* com música precisa do yt-dlp instalado no computador do bot.` };
    ultimoUso.set(msg.from, agora);

    let video;
    try {
        video = await procurarMusica(pedido.musica);
    } catch {
        return { erro: `🔎 Não achei nenhuma música com "${pedido.musica}". Tenta escrever com o nome do cantor.` };
    }
    if (video.duracao > DURACAO_MAXIMA_VIDEO) {
        return { erro: `🎵 Achei "${video.titulo}", mas o vídeo é longo demais (mais de 20 min). Tenta outro nome ou manda o link.` };
    }

    // Decide o trecho
    let inicio = pedido.inicio ?? trechoMaisRepetido(video);
    if (video.duracao && inicio >= video.duracao) {
        return { erro: `⏱️ "${video.titulo}" só tem ${paraRelogio(video.duracao)}, e você pediu a partir de ${paraRelogio(inicio)}.` };
    }
    let fim = pedido.fim ?? inicio + SEGUNDOS_PADRAO;
    if (fim <= inicio) fim = inicio + SEGUNDOS_PADRAO;
    fim = Math.min(fim, inicio + SEGUNDOS_MAXIMO);
    if (video.duracao) fim = Math.min(fim, video.duracao);

    const dadosSom = await baixarTrecho(video.link, inicio, fim, caminhoFfmpeg);
    const stickerAudio = await prepararSomNoWhatsApp(client, { dados: dadosSom, segundos: Math.max(1, Math.round(fim - inicio)) });

    return { stickerAudio, titulo: video.titulo, inicio: paraRelogio(inicio), fim: paraRelogio(fim) };
}

module.exports = { bratComMusica, somDaMusica, lerPedidoSom, procurarMusica, trechoMaisRepetido, baixarTrecho };
