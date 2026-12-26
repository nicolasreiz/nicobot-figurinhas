// ============================================================
//  Novidades do bot
//
//  !novidades → mostra o que tem de novo
//
//  AVISO AUTOMÁTICO: depois de uma atualização, o bot avisa cada grupo
//  UMA VEZ SÓ, quando alguém conversar lá (nunca em grupo parado, e
//  nunca vários grupos ao mesmo tempo: isso pareceria spam e aumentaria
//  o risco de banimento).
//
//  QUANDO ADICIONAR FUNÇÕES NOVAS:
//    1. Troque a VERSAO (pode ser a data de hoje)
//    2. Atualize a lista NOVIDADES
//  Pronto: cada grupo recebe o aviso novo uma vez.
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "NOVIDADES" no index.js.
// ============================================================

const { esperar, lerDados, salvarDados } = require('./util');

// ---------- Configurações ----------
const VERSAO = '2026-11-18';

// Mensagem CURTA para quem já recebeu a lista completa antes.
// (Grupo que nunca recebeu nada recebe a lista completa, com tudo.)
const AVISO_CURTO = '💚 *Nova função do Godobertho: !brat*\n\n' +
    'Figurinha estilo brat, com as palavras aparecendo uma por uma!\n' +
    'Teste: *!brat verde eu amo esse grupo*\n\n' +
    '_Cores: verde, rosa, azul, amarelo, roxo, preto, rosa-choque, rosa-neon, rosa-coquette, lilás, verde-neon..._\n\n' +
    '🎨 Ou qualquer cor pelo código (hex):\n' +
    '*!brat #FF66CC eu sou rosa choque*\n' +
    '*!brat #000080 azul marinho*';
const AVISAR_SOZINHO = false;           // false = só mostra quando pedirem !novidades
const MINUTOS_DEPOIS_DE_LIGAR = 3;      // espera o bot "pôr em dia" as mensagens antigas antes de avisar
const MINUTOS_ENTRE_AVISOS = 5;         // no máximo 1 aviso a cada 5 min (somando todos os grupos)

const NOVIDADES = [
    '⏬ *.download link* baixa vídeo público do X, Instagram, TikTok, YouTube...',
    '📰 *!noticias* as notícias mais em alta do dia, ou pesquise qualquer coisa: *!noticias oscar*',
    '💚 *!brat sua frase* figurinha estilo brat, com as palavras aparecendo (cores: *!brat verde*, *rosa*, *azul*... ou código: *!brat #FF66CC oi*)',
    '🎵 *!musica* indica uma música no Spotify (por gênero: *!musica sertanejo*, ou humor: *!musica triste*, *natal*...)',
    '🌈 *!pisca sua frase* figurinha de texto piscando colorido',
    '🔤 *!txt sua frase* figurinha só de texto',
    '🪪 *!profile* sua carteirinha com foto',
    '🤖 *!humano* o bot é robô mesmo?',
    '🤔 *!escolha pizza ou hambúrguer* o bot decide por você',
    '💡 *!conselho* um conselho (duvidoso) do dia',
];

function textoNovidades() {
    return '🆕 *NOVIDADES DO GODOBERTHO* 🆕\n\n' +
        NOVIDADES.join('\n') +
        '\n\n_Mande *!brincadeiras* para ver tudo que eu faço._';
}

// ---------- Aviso automático ----------
const ligouEm = Date.now();
let ultimoAviso = 0;
const avisados = lerDados('novidades', {}); // grupo → última versão avisada

async function avisarSePrecisar(msg, client) {
    if (!AVISAR_SOZINHO || msg.fromMe || !msg.from.endsWith('@g.us')) return;
    if (avisados[msg.from] === VERSAO) return;

    const agora = Date.now();
    if (agora - ligouEm < MINUTOS_DEPOIS_DE_LIGAR * 60 * 1000) return;
    if (agora - ultimoAviso < MINUTOS_ENTRE_AVISOS * 60 * 1000) return;

    // Já recebeu a lista completa antes? Então só a mensagem curta da novidade
    const texto = avisados[msg.from] ? AVISO_CURTO : textoNovidades();

    // Marca ANTES de mandar, para não avisar duas vezes se chegarem várias mensagens juntas
    ultimoAviso = agora;
    avisados[msg.from] = VERSAO;
    salvarDados('novidades', avisados);

    await esperar(5000 + Math.random() * 10000); // espera uns segundos, como uma pessoa
    try {
        await client.sendMessage(msg.from, texto);
        console.log(`🆕 Novidades anunciadas no grupo ${msg.from}`);
    } catch (erro) {
        console.error('Erro ao anunciar novidades:', erro.message);
    }
}

// ---------- Entrada principal ----------
async function novidades(msg, client) {
    const texto = (msg.body || '').trim().toLowerCase();
    if (texto === '!novidades' || texto === '!novidade') {
        if (msg.from.endsWith('@g.us')) {
            avisados[msg.from] = VERSAO; // quem pediu já viu: não precisa avisar sozinho depois
            salvarDados('novidades', avisados);
        }
        await msg.reply(textoNovidades()).catch(() => {});
        return true;
    }
    avisarSePrecisar(msg, client); // sem await: não atrasa o resto do bot
    return false;
}

module.exports = { novidades };
