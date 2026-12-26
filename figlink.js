// ============================================================
//  FIGURINHA POR LINK: "!fig https://..." e "!figsom https://..."
//
//  • Link de vídeo (TikTok, YouTube, X, Instagram...): baixa com o yt-dlp
//    (o mesmo do .download) e vira figurinha animada (com som no !figsom).
//  • Link direto de imagem (.png, .jpg, .gif, .webp): baixa e vira figurinha.
//
//  Para desligar: apague as linhas marcadas com "FIGLINK" no index.js.
// ============================================================

const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const { MessageMedia } = require('whatsapp-web.js');
const { baixarVideo, linkValido, acharYtdlp } = require('./download');

const TAMANHO_MAXIMO_IMAGEM = 15 * 1024 * 1024; // 15 MB
const SEGUNDOS_ENTRE_LINKS = 20;                  // por conversa (evita spam)
const ultimoLink = new Map();

// Acha o primeiro link do texto: "!fig https://... bom dia" → "https://..."
function acharLink(texto) {
    return ((texto || '').match(/https?:\/\/\S+/i) || [])[0] || null;
}

// Não deixa baixar de endereços da rede de casa (roteador, o próprio PC...)
function ipPrivado(ip) {
    if (net.isIPv6(ip)) return ip === '::1' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith('::ffff:') && ipPrivado(ip.slice(7));
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}
async function enderecoPublico(link) {
    const { hostname, protocol } = new URL(link);
    if (!['http:', 'https:'].includes(protocol)) return false;
    if (/^localhost$/i.test(hostname)) return false;
    const enderecos = net.isIP(hostname) ? [{ address: hostname }] : await dns.lookup(hostname, { all: true });
    return enderecos.length > 0 && enderecos.every((e) => !ipPrivado(e.address));
}

// Devolve { media, tipo: 'image' | 'video' } ou { erro: 'mensagem pra pessoa' }
async function midiaDoLink(link, chat, caminhoFfmpeg) {
    const espera = SEGUNDOS_ENTRE_LINKS * 1000 - (Date.now() - (ultimoLink.get(chat) || 0));
    if (espera > 0) return { erro: `⏳ Calma! Próxima figurinha de link em ${Math.ceil(espera / 1000)}s.` };
    ultimoLink.set(chat, Date.now());

    // 1) Sites de vídeo: yt-dlp
    const linkDeVideo = linkValido(link);
    if (linkDeVideo) {
        if (!(await acharYtdlp())) return { erro: '😵 Baixar vídeo de link não está disponível agora.' };
        const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'figlink-'));
        try {
            const arquivo = await baixarVideo(linkDeVideo, pasta, caminhoFfmpeg);
            const media = new MessageMedia('video/mp4', await fs.readFile(arquivo, 'base64'), 'video.mp4');
            return { media, tipo: 'video' };
        } catch (erro) {
            const texto = String(erro.stderr || '') + String(erro.message || erro);
            console.error(`❌ Figurinha de link (vídeo) falhou: ${texto.split('\n').filter(Boolean).slice(-1)[0]}`);
            if (/instagram/i.test(link) && /login|cookies|empty media/i.test(texto)) return { erro: '📸 O Instagram bloqueou esse vídeo (pede login). Tenta um link do TikTok, X ou YouTube.' };
            if (/longo demais/i.test(texto)) return { erro: '⏱️ Vídeo longo demais! Manda um de até 3 minutos (eu uso os primeiros 10 segundos).' };
            return { erro: '😵 Não consegui baixar esse vídeo. Ele é *público*?' };
        } finally {
            fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
        }
    }

    // 2) Link direto de imagem
    try {
        if (!(await enderecoPublico(link))) return { erro: '🚫 Não consigo abrir esse link.' };
        const resposta = await fetch(link, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!resposta.ok) return { erro: '😵 Não consegui abrir esse link.' };
        if (!(await enderecoPublico(resposta.url))) return { erro: '🚫 Não consigo abrir esse link.' };
        const tipo = (resposta.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!/^(image|video)\//.test(tipo)) {
            return { erro: '🔗 Esse link não é de uma imagem nem de um vídeo.\nFunciona com link *direto* de imagem (.png, .jpg, .gif) ou com link do TikTok, YouTube, X...' };
        }
        if (Number(resposta.headers.get('content-length') || 0) > TAMANHO_MAXIMO_IMAGEM) return { erro: '📦 Esse arquivo é pesado demais.' };
        const dados = Buffer.from(await resposta.arrayBuffer());
        if (dados.length > TAMANHO_MAXIMO_IMAGEM) return { erro: '📦 Esse arquivo é pesado demais.' };
        // GIF e vídeo viram figurinha animada
        const ehAnimado = tipo === 'image/gif' || tipo.startsWith('video/');
        const media = new MessageMedia(tipo === 'image/gif' ? 'video/gif' : tipo, dados.toString('base64'), 'arquivo');
        return { media, tipo: ehAnimado ? 'video' : 'image' };
    } catch (erro) {
        console.error(`❌ Figurinha de link (imagem) falhou: ${String(erro.message || erro).split('\n')[0]}`);
        return { erro: '😵 Não consegui baixar desse link.' };
    }
}

module.exports = { acharLink, midiaDoLink };
