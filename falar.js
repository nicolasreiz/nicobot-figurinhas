// ============================================================
//  Voz do Godobertho
//
//  !fala sua frase → o bot manda um ÁUDIO (mensagem de voz) falando a frase
//  E de vez em quando ele responde por áudio em vez de escrever
//  (a chance fica em CHANCE_AUDIO, no interacoes.js).
//
//  Voz principal: PIPER (voz natural, feita com inteligência artificial, grátis
//  e roda no próprio computador). Fica na pasta "vozes/" (fora do GitHub, é pesada):
//    vozes/piper/piper.exe              → o programa (Linux: vozes/piper/piper)
//    vozes/pt_BR-jeff-medium.onnx       → a voz (+ o arquivo .onnx.json)
//  Baixar: github.com/rhasspy/piper/releases  e  huggingface.co/rhasspy/piper-voices
//
//  Reserva: se o Piper não estiver lá, usa o eSpeak NG (voz de robô antigona).
//    Windows: winget install eSpeak-NG.eSpeak-NG  |  Linux: sudo apt install -y espeak-ng
// ============================================================

const { execFile, execSync, spawn } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const fsSync = require('fs');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const executar = promisify(execFile);

// ---------- Configurações ----------
// Voz do Piper: troque pelo nome de outro arquivo .onnx da pasta vozes/
const VOZ_PIPER = 'pt_BR-jeff-medium';
const VELOCIDADE_PIPER = 1.0;    // 1.0 = normal | 1.2 = mais devagar | 0.85 = mais rápido
// Voz do eSpeak (reserva): m3 = homem | robosoft = robô | UniRobot = robô mais metálico
const VOZ_ESPEAK = 'pt-br+m3';
const MAX_LETRAS = 200;          // !fala: tamanho máximo da frase
const SEGUNDOS_ENTRE_FALAS = 20; // !fala: espera mínima por conversa (evita spam de áudio)

// Palavras que a voz fala errado → como escrever para ela falar certo.
// Escreva as formas separadas por | (ex.: 'vc|vcs'). Só troca a palavra INTEIRA
// ("vc" vira "você", mas "vcard" não muda). Maiúscula ou minúscula tanto faz.
const PALAVRAS_PRONUNCIA = {
    'godobert+h?o': 'Godobérto',
    'godo': 'Gódo',
    'bot': 'bóti',
    'bots': 'bótis',
    // cumprimentos
    'eai|eae|eaí|eaii+|iai|iae|eaew|e ai': 'e aí',
    'salve': 'sálve',
    'oie+|oii+': 'oi',
    'opa+': 'ópa',
    // abreviações do dia a dia
    'vc': 'você', 'vcs': 'vocês',
    'tbm|tb|tmb': 'também',
    'q': 'que', 'oq': 'o que',
    'pq|pq\\?': 'porque',
    'pfv|pfvr|pf|plmds': 'por favor',
    'mds': 'meu Deus',
    'slk': 'cê louco',
    'tmj': 'tamo junto',
    'blz': 'beleza',
    'vlw|vlww+': 'valeu',
    'obg|obgd': 'obrigado',
    'sla|sei la': 'sei lá',
    'tlgd|tlg': 'tá ligado',
    'pprt': 'papo reto',
    'mn': 'mano',
    'tmnc|pqp': 'nossa',
    'kkk': 'rá rá rá',
    'pdc': 'pode crer',
    'fds': 'fim de semana',
    'msm': 'mesmo',
    'nd': 'nada',
    'td': 'tudo', 'tds': 'todos',
    'hj': 'hoje',
    'agr': 'agora',
    'dps|dpss': 'depois',
    'cmg': 'comigo', 'ctg': 'contigo',
    'vdd': 'verdade',
    'mt|mto|mtt': 'muito', 'mts': 'muitos',
    'qnd|qdo': 'quando',
    'qm': 'quem',
    'nn|ñ': 'não',
    'bjs|bjss|bjo': 'beijos',
    'aff+|afs': 'afe',
    'vish|vixe|vixi': 'víxi',
    'oxe|oxi': 'óxe',
    'ksks(ks)*|kakaka(ka)*': 'rá rá rá',
    'pprt': 'papo reto',
    'tlvz': 'talvez',
    'ngm': 'ninguém',
    'cm': 'com',
    'p': 'pra',
};
const PRONUNCIA = Object.entries(PALAVRAS_PRONUNCIA).map(([formas, certo]) => [
    new RegExp(`(?<![\\p{L}\\p{N}])(?:${formas})(?![\\p{L}\\p{N}])`, 'giu'),
    certo,
]);

// ---------- Procurar os programas ----------
const PASTA_VOZES = path.join(__dirname, 'vozes');
// No Windows usa o piper.exe; no Linux (hospedagem) usa o "piper" sem .exe
const PIPER = [
    path.join(PASTA_VOZES, 'piper', process.platform === 'win32' ? 'piper.exe' : 'piper'),
].find((c) => fsSync.existsSync(c)) || null;
const MODELO_PIPER = path.join(PASTA_VOZES, `${VOZ_PIPER}.onnx`);
const TEM_PIPER = Boolean(PIPER && fsSync.existsSync(MODELO_PIPER));

function acharEspeak() {
    const candidatos = [
        'C:\\Program Files\\eSpeak NG\\espeak-ng.exe',
        'C:\\Program Files (x86)\\eSpeak NG\\espeak-ng.exe',
    ];
    const achado = candidatos.find((c) => fsSync.existsSync(c));
    if (achado) return achado;
    try {
        const comando = process.platform === 'win32' ? 'where espeak-ng' : 'which espeak-ng';
        return execSync(comando, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split(/\r?\n/)[0].trim() || null;
    } catch {
        return null;
    }
}
const ESPEAK = acharEspeak();

// Deixa o texto "falável": tira emojis, links, negrito, transforma risada em risada
// e conserta a pronúncia de algumas palavras
function limparParaFala(texto) {
    let limpo = String(texto)
        .normalize('NFC')                                // junta acentos "soltos" (o + ^ vira ô)
        .replace(/https?:\/\/\S+|www\.\S+/gi, ' link ')
        .replace(/\bk{3,}\b/gi, ' rá rá rá ')            // kkkkk
        .replace(/\b(rs){2,}\b/gi, ' rá rá ')            // rsrsrs
        .replace(/\b(ha|he|hu){2,}\b/gi, ' rá rá rá ')   // hahaha
        .replace(/[*_~`]/g, '')                          // negrito, itálico...
        .replace(/@\S+/g, ' ')                           // marcações viram nada
        .replace(/[^A-Za-zÀ-ÖØ-öø-ÿºª0-9\s.,!?;:'"()$%-]/g, ' ') // só letras normais: símbolos estranhos (ˆ, ʼ, letras de outros alfabetos) a voz lia como código
        .replace(/\s+/g, ' ')
        .trim();
    for (const [jeito, certo] of PRONUNCIA) limpo = limpo.replace(jeito, certo);
    // Frase TODA EM MAIÚSCULA: passa pra minúscula (algumas palavras gritadas eram soletradas)
    if (limpo === limpo.toUpperCase()) limpo = limpo.toLowerCase();
    // Sem pontuação no final, a voz termina "cortada": coloca um ponto
    if (limpo && !/[.!?]$/.test(limpo)) limpo += '.';
    return limpo;
}

// Piper: o texto entra pelo "teclado" do programa (stdin) e sai um .wav
function falarComPiper(texto, wav) {
    return new Promise((resolve, reject) => {
        const programa = spawn(PIPER, ['-m', MODELO_PIPER, '-f', wav, '--length_scale', String(VELOCIDADE_PIPER)], {
            cwd: path.dirname(PIPER), // o Piper procura os arquivos dele na própria pasta
            stdio: ['pipe', 'ignore', 'pipe'],
        });
        let erros = '';
        programa.stderr.on('data', (d) => { erros += d; });
        const limite = setTimeout(() => { programa.kill(); reject(new Error('Piper demorou demais')); }, 60000);
        programa.on('error', (e) => { clearTimeout(limite); reject(e); });
        programa.on('close', (codigo) => {
            clearTimeout(limite);
            if (codigo === 0 && fsSync.existsSync(wav)) resolve();
            else reject(new Error(`Piper falhou: ${erros.split(/\r?\n/).filter((l) => /error/i.test(l)).pop() || codigo}`));
        });
        programa.stdin.end(texto.replace(/\r?\n/g, ' ') + '\n', 'utf8');
    });
}

// Transforma o texto em uma mensagem de voz (ogg/opus, o formato dos áudios do WhatsApp)
// estilo 'grito': voz mais aguda, rápida e alta (pra quando escrevem EM CAPSLOCK)
const FILTRO_GRITO = 'asetrate=22050*1.15,aresample=48000,atempo=1.08,volume=8dB,alimiter=limit=0.95';

async function textoParaAudio(texto, caminhoFfmpeg, estilo = 'normal') {
    if (!TEM_PIPER && !ESPEAK) throw new Error('Nenhuma voz instalada (veja o começo do falar.js)');
    const falavel = limparParaFala(texto).slice(0, MAX_LETRAS);
    if (!falavel) return null;

    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'fala-'));
    try {
        const wav = path.join(pasta, 'fala.wav');
        const ogg = path.join(pasta, 'fala.ogg');
        if (TEM_PIPER) {
            await falarComPiper(falavel, wav);
        } else {
            // eSpeak: o texto vai num arquivo (-f), assim nenhum caractere vira "opção" do programa
            const arquivoTexto = path.join(pasta, 'texto.txt');
            await fs.writeFile(arquivoTexto, falavel, 'utf8');
            await executar(ESPEAK, ['-v', VOZ_ESPEAK, '-s', '150', '-w', wav, '-f', arquivoTexto], { timeout: 30000 });
        }
        const efeito = estilo === 'grito' && TEM_PIPER ? ['-af', FILTRO_GRITO] : [];
        await executar(caminhoFfmpeg, ['-y', '-i', wav, ...efeito, '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', ogg], { timeout: 30000 });
        return new MessageMedia('audio/ogg; codecs=opus', await fs.readFile(ogg, 'base64'), 'fala.ogg');
    } finally {
        await fs.rm(pasta, { recursive: true, force: true }).catch(() => {});
    }
}

// Mostra "gravando áudio..." por um tempinho e manda o áudio respondendo a mensagem
async function responderComAudio(msg, texto, caminhoFfmpeg = 'ffmpeg', estilo = 'normal') {
    const audio = await textoParaAudio(texto, caminhoFfmpeg, estilo);
    if (!audio) return false;
    try {
        const chat = await msg.getChat();
        await chat.sendStateRecording(); // "gravando áudio..."
        await new Promise((resolve) => setTimeout(resolve, 1500 + Math.random() * 1500));
    } catch { /* se não der pra mostrar "gravando...", manda mesmo assim */ }
    await msg.reply(audio, undefined, { sendAudioAsVoice: true });
    return true;
}

// ---------- !fala ----------
const ultimaFala = new Map(); // conversa → quando falou pela última vez

// Devolve true se a mensagem era o comando !fala
async function comandoFala(msg, caminhoFfmpeg) {
    const texto = (msg.body || '').trim();
    const [comando, ...resto] = texto.split(/\s+/);
    if ((comando || '').toLowerCase() !== '!fala') return false;

    const frase = resto.join(' ').trim();
    if (!frase) {
        await msg.reply('🎙️ Use assim: *!fala bom dia grupo* e eu mando um áudio falando 🤖').catch(() => {});
        return true;
    }
    if (frase.length > MAX_LETRAS) {
        await msg.reply(`🎙️ Frase muito grande! Máximo de ${MAX_LETRAS} letras.`).catch(() => {});
        return true;
    }
    const espera = SEGUNDOS_ENTRE_FALAS * 1000 - (Date.now() - (ultimaFala.get(msg.from) || 0));
    if (espera > 0) {
        await msg.reply(`🎙️ Calma, minha garganta de robô precisa descansar! Mais ${Math.ceil(espera / 1000)}s.`).catch(() => {});
        return true;
    }
    ultimaFala.set(msg.from, Date.now());

    try {
        const mandou = await responderComAudio(msg, frase, caminhoFfmpeg);
        if (!mandou) await msg.reply('🎙️ Não tem nada pra falar aí (só emoji?).').catch(() => {});
        else console.log(`🎙️ Áudio !fala enviado para ${msg.from}`);
    } catch (erro) {
        console.error(`❌ Erro no !fala: ${String(erro.message || erro).split('\n')[0]}`);
        await msg.reply('😵 Deu ruim na minha voz. Tenta de novo depois.').catch(() => {});
    }
    return true;
}

module.exports = { comandoFala, responderComAudio, textoParaAudio, limparParaFala, TEM_PIPER, ESPEAK };
