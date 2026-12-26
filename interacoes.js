// ============================================================
//  Interações aleatórias em grupos
//  O bot às vezes REAGE ou RESPONDE mensagens nos grupos,
//  para parecer que está participando da conversa.
//
//  Para remover: apague este arquivo e as 2 linhas marcadas
//  com "INTERAÇÕES" no index.js.
// ============================================================

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { MessageMedia } = require('whatsapp-web.js');
const webp = require('node-webpmux'); // já vem junto com a whatsapp-web.js
const { baixarMidia } = require('./midia');
const { idDe, ehOBot } = require('./util');
const { talvezComNome, quemVoltou, comentarioFalador, digitarAntes } = require('./humano'); // jeitinho humano
const { responderComAudio } = require('./falar'); // voz de robô

// ---------- Configurações ----------
const LIGADO = true; // mude para false para desligar sem apagar nada

// Chance de acontecer, de 0 a 1 (0.05 = 5% das mensagens)
const CHANCE_REAGIR = 0.40;
const CHANCE_RESPONDER = 0.08;
const CHANCE_AUDIO_DO_NADA = 0.04; // 4%: o bot se intromete com um ÁUDIO comentando a mensagem (IA; sem IA, frase pronta)

// Tempo mínimo entre uma interação e outra NO MESMO GRUPO (evita spam)
const INTERVALO_MINIMO_MINUTOS = 3;

const REACOES = ['😂', '👍', '🔥', '😮', '❤️', '👀'];

// De vez em quando, em vez das reações acima, ele usa um emoji "surpresa" desta lista.
// 0.15 = 15% das reações serão surpresa.
const CHANCE_EMOJI_SURPRESA = 0.15;
const EMOJIS_SURPRESA = [
    '🤡', '💀', '🐸', '🗿', '🤨', '🙄', '😈', '👻', '🤖', '👽', '🫠', '🥴', '🤯', '😴', '🤓',
    '🧐', '😬', '🫡', '🤌', '👏', '🙏', '💅', '🧠', '👑', '💩', '🍕', '🍿', '🥶', '🥵', '🌚',
    '🐒', '🦆', '🐔', '🐍', '🦄', '🐌', '🦖', '🚀', '⚡', '🌈', '🎉', '🎯', '🏆', '💯', '❓',
    '‼️', '🚨', '📉', '📈', '🤝', '👎', '🫶', '😭', '😡', '🥹', '😏', '😎', '🤠', '🥸', '🫣',
];

const RESPOSTAS = [
    'É verdade!',
    'É isso aí!',
    'Concordo total',
    'Falou tudo',
    'Kkkkkkk',
    'Nossa 😮',
    'Pior que é mesmo',
    'NÃO',
    'Não concordo',
    'Nada a ver',
    'Discordo totalmente',
    'SIM',
    'Sim sim',
    'Exatamente',
    'Verdade absoluta',
    'Assino embaixo ✍️',
    'Não tem como discordar',
    'Faz sentido',
    'Hmmm 🤔',
    'Será?',
    'Duvido',
    'Aí já é demais',
    'Mentira 😳',
    'Sério isso?',
    'Eita',
    'KKKKKKKKKKKKK',
    'Rindo até amanhã',
    'Não acredito',
    'Pode ser',
    'Talvez',
    'Ninguém perguntou',
    'Fonte?',
    'Print ou não aconteceu',
    'Calma lá',
    'Respeita',
    'Caraca',
    'Tô passado',
    'Isso foi pessoal',
    'Queria ter falado isso',
    'Vou fingir que não li',
    'Jamais',
    'Com certeza',
    // curtinhas, do dia a dia
    'Beleza',
    'Beleza então 👍',
    'Belezinha',
    'Tranquilo',
    'Tranquilo, tranquilo',
    'Suave',
    'De boa',
    'Fechou',
    'Fechado 🤝',
    'Show',
    'Show de bola ⚽',
    'Top',
    'Massa',
    'Demais',
    'Tmj',
    'Valeu',
    'Firmeza',
    'Pode crer',
    'Ok ok',
    'Entendi',
    'Justo',
    'Faz parte',
    'É nóis',
    'Bora',
    'Partiu',
    'Aham',
    'Uhum',
    'Ah tá',
    'Óbvio',
    'Claro',
    'Isso',
    'Boa!',
    'Que isso 😳',
    'Ai ai',
    'Vish',
    'Oxe',
    'Égua',
    'Misericórdia',
    // --- jeito mais jovem ---
    'Eu também concordo, blz?',
    'Tlgd',
    'Papo reto',
    'É nóis',
    'Mano do céu kkkkk',
    'Real oficial',
    'Tô ligado, irmão',
    'Pode crer',
    'Sem condições 😭',
    'Fala sério kkkk',
    'Isso aí é verdade, confia',
    'Mó brisa',
    'Tankei não 💀',
    'Ninguém pediu mas eu concordo',
    'Slk',
    'Aí sim 🔥',
    'KKKKKKKK morri',
    'Brabo demais',
    'Vdd',
    'Tmj',
    'Nada a ver isso aí, mano',
    'É sobre isso',
    'E tá tudo bem',
    'Gostei, curti, compartilhei',
    'Ó o papo 👀',
    'Mano, que isso 😭',
    'Cê é louco kkkk',
    'Isso é muito real',
    'Pô, aí complicou',
    'Respeita kkkk',
];

// ---------- Quando alguém marca o bot (@Godobertho) ----------
// Ele responde no máximo 1 vez a cada SEGUNDOS_ENTRE_MARCACOES por grupo.
// As frases ficam no arquivo respostas-marcado.js
const RESPONDER_QUANDO_MARCADO = true;
const SEGUNDOS_ENTRE_MARCACOES = 10; // por grupo: responde no máximo 1 marcação a cada 10 segundos
const CHANCE_NOME_MARCADO = 0.75;   // quando marcam o bot, 75% das respostas vêm com o nome da pessoa
const RESPOSTAS_MARCADO = require('./respostas-marcado');
const CHANCE_SUSPEITA = 0.5; // 0.5 = metade das marcações responde com uma frase de "tem alguém olhando?"
const CHANCE_FAVORITA = 0.3; // 0.3 = 30% das marcações respondem com uma FAVORITA (ex.: "Estou jogando CS...")
// Se quem marcou falar disso, o bot responde no tema "tem alguém aí?"
const PALAVRAS_SUSPEITA = /human|pessoa|algu[eé]m|gente de verdade|quem (t[aá]|est[aá]|[eé])|de verdade|real|rob[oô]|olhando|vendo|lendo|\bia\b/i;
// Cumprimentos ("oi", "oiii", "olá", "salve"...) → o bot responde com uma frase normal
// (o pedaço com [^a-zà-ú] garante que é a palavra sozinha: "oi" conta, "foi" e "noite" não)
const PALAVRAS_OI = /(^|[^a-zà-ú])(oi+e*|ol[aá]+|opa+|salve|eae|eai|e a[ií])(?![a-zà-ú])/i;
const ultimaMarcacao = new Map(); // grupo → quando o bot respondeu a última marcação

// ---------- Quando FALAM do bot (sem marcar) ----------
// Alguém escreveu "godobertho" ou "robô"? O bot reage com um emoji.
const REAGIR_AO_NOME = true;
// (o (?<![a-zà-ú]) e o (?![a-zà-ú]) garantem palavra inteira: "robô" conta, "robótica" e "roubou" não)
const PALAVRAS_NOME = /godobert+h?o|(?<![a-zà-ú])(godo|rob[oô]+(zinho|z[aã]o)?|bot(zinho|z[aã]o|s)?)(?![a-zà-ú])/i;
const EMOJIS_NOME = ['🤖', '👀', '🫡', '😳', '🥹', '💚', '🙋‍♂️', '👋', '🤭'];
const SEGUNDOS_ENTRE_REACOES_NOME = 10; // por grupo, para não reagir em toda mensagem de uma conversa sobre ele
const ultimaReacaoNome = new Map();     // grupo → quando reagiu ao nome pela última vez

// ---------- Respostas por ÁUDIO ----------
// De vez em quando, em vez de escrever, o bot responde com um áudio (voz de robô, falar.js)
const CHANCE_AUDIO = 0.25; // 25% das respostas de texto viram áudio

// ---------- Bot ciumento ----------
// Falaram de outro bot ou de outra IA (ChatGPT, Gemini...)? O bot fica com ciúmes 😒
const CIUMENTO_LIGADO = true;
const CHANCE_CIUMES = 0.85;             // quase sempre: 85% das vezes
const MINUTOS_ENTRE_CIUMES = 5;         // no máximo 1 crise de ciúmes a cada 5 min por grupo
const PALAVRAS_CIUMES = /(?<![a-zà-ú])(chat ?gpt|gpt|gemini|copilot|alexa|siri|meta ?ai|grok|deepseek|perplexity|outros? bots?|outras? ias?|outra intelig[eê]ncia)(?![a-zà-ú])/i;
const FRASES_CIUMES = [
    'Ah é? Vai lá falar com ele então 😒',
    'Tô vendo que eu não sou mais suficiente pra vocês 💔',
    'Fala dele mesmo, depois volta chorando pra mim 🙄',
    'Ele faz figurinha? Não faz. Então pronto 😤',
    'Interessante... vou fingir que não li 😶',
    'Eu aqui me dedicando e vocês falando de outro 🥲',
    'Ele nem sabe teu nome, eu sei 😌',
    'Pode falar, eu não ligo. (eu ligo sim) 😭',
    'Traição em pleno grupo, que vergonha 😔',
    'Respeita o robô da casa 😠',
];
const ultimoCiume = new Map(); // grupo → quando teve ciúmes pela última vez

// ---------- ESCREVERAM EM CAPSLOCK ----------
// Alguém escreveu TUDO EM MAIÚSCULA? O bot responde gritando/bravo (às vezes por áudio gritado)
const GRITO_LIGADO = false; // desligado: não ficou bom (mude para true para voltar)
const CHANCE_GRITO = 0.5;              // 50% das mensagens em capslock
const MINUTOS_ENTRE_GRITOS = 10;       // no máximo 1 a cada 10 min por grupo
const CHANCE_GRITO_AUDIO = 0.35;       // 35% das vezes responde com ÁUDIO gritando
const MIN_LETRAS_GRITO = 8;            // mensagem curta tipo "OK" ou "KKKK" não conta
const FRASES_GRITO = [
    'PARA DE GRITAR 😡',
    'CALMA!!! NÃO PRECISA GRITAR, EU TÔ OUVINDO 😤',
    'POR QUE A GENTE TÁ GRITANDO???',
    'EU NÃO SOU SURDO, TÁ BOM?! 🤬',
    'AAAAAAAAA (gritei junto pra não ficar de fora)',
    'ABAIXA ESSE CAPSLOCK AGORA 😠',
    'QUEM DEIXOU O CAPSLOCK LIGADO???',
    'GRITA MAIS ALTO QUE NÃO DEU PRA OUVIR 🙄',
    'EI EI EI, RESPEITA O GRUPO 😤',
    'NÃO GRITA COMIGO QUE EU SOU SENSÍVEL 😭',
];
const ultimoGrito = new Map(); // grupo → quando gritou pela última vez

// A mensagem está EM CAPSLOCK? (sem contar risada tipo KKKK, HAHA, RSRS)
function estaGritando(texto) {
    const semRisada = texto.replace(/\b(k{2,}|(ha){2,}|(rs){2,}|a{3,}h*)\b/gi, ' ');
    const letras = semRisada.match(/\p{L}/gu) || [];
    if (letras.length < MIN_LETRAS_GRITO) return false;
    const maiusculas = letras.filter((l) => l !== l.toLowerCase()).length;
    return maiusculas / letras.length >= 0.85;
}

// Sorteia sem repetir as últimas frases usadas (fica menos "robótico", ironicamente)
const usadasRecentemente = [];
function sortearSemRepetir(lista) {
    const opcoes = lista.filter((frase) => !usadasRecentemente.includes(frase));
    const escolhida = sortear(opcoes.length ? opcoes : lista);
    usadasRecentemente.push(escolhida);
    if (usadasRecentemente.length > 15) usadasRecentemente.shift(); // lembra só das 15 últimas
    return escolhida;
}

// Respostas engraçadas ficam num arquivo separado: respostas-engracadas.js
// Quando o bot for responder, 0.3 = 30% das vezes ele pega uma engraçada
// e 70% uma da lista RESPOSTAS acima.
const RESPOSTAS_ENGRACADAS = require('./respostas-engracadas');
const CHANCE_ENGRACADA = 0.3;

// ---------- Grupo parado ----------
// Se ninguém falar num grupo por HORAS_SEM_MENSAGEM, o bot manda uma das mensagens abaixo.
// Ele manda UMA vez só: só volta a mandar depois que alguém falar e o grupo parar de novo.
const GRUPO_PARADO_LIGADO = false; // desligado depois do 2º ban (23/12): mandar mensagem em grupo parado parece spam
// Comentários automáticos (também desligados depois do 2º ban). Mude pra true pra voltar.
const COMENTAR_QUEM_VOLTOU = false;  // "OLHA QUEM APARECEU 👀" quando alguém some e volta
const COMENTAR_FALADOR = false;      // "bateu 100 mensagens na semana"
const HORAS_SEM_MENSAGEM = 3;
const MENSAGENS_GRUPO_PARADO = ['grupo MOLE'];
// Só manda nesse horário, para não acordar ninguém de madrugada
const HORA_INICIO = 9;  // a partir das 9h
const HORA_FIM = 23;    // até as 23h

// ---------- Figurinhas da coleção ----------
// Quando alguém manda figurinha num grupo, o bot às vezes guarda uma cópia na
// pasta "figurinhas-coletadas". Depois, às vezes responde com uma delas.
const CHANCE_FIGURINHA = 0.06;     // chance de responder com figurinha (6% das mensagens)
const COLETAR_NOVAS = false;       // false = não guarda figurinhas novas (a coleção atual já foi revisada contra +18)
const CHANCE_GUARDAR = 0.3;        // chance de guardar uma figurinha que alguém mandou (30%), se COLETAR_NOVAS for true
const MAX_FIGURINHAS = 200;        // limite da coleção, para não lotar o computador
const PASTA_FIGURINHAS = path.join(__dirname, 'figurinhas-coletadas');

// ---------- Funções auxiliares ----------

// Sorteia um item de uma lista
function sortear(lista) {
    const posicao = Math.floor(Math.random() * lista.length);
    return lista[posicao];
}

// Espera alguns milissegundos (1000 ms = 1 segundo)
function esperar(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// Guarda quando foi a última interação em cada grupo
// (é como um caderninho: "grupo X → horário")
const ultimaInteracao = new Map();

// MODO DETETIVE: mostra no terminal por que o bot NÃO interagiu.
// Útil para testar; mude para false quando estiver tudo certo.
const MODO_DETETIVE = false;
function detetive(motivo, msg) {
    if (MODO_DETETIVE) console.log(`🕵️ não interagiu (${motivo}) | de: ${msg.from} | tipo: ${msg.type}`);
}

// Lista os arquivos da coleção (ou lista vazia se a pasta ainda não existe)
async function listarColecao() {
    try {
        return (await fs.readdir(PASTA_FIGURINHAS)).filter((n) => n.endsWith('.webp'));
    } catch {
        return [];
    }
}

// Às vezes guarda a figurinha que alguém mandou
async function talvezGuardarFigurinha(msg, client) {
    if (!COLETAR_NOVAS) return;
    if (Math.random() >= CHANCE_GUARDAR) return;
    const colecao = await listarColecao();
    if (colecao.length >= MAX_FIGURINHAS) return;

    try {
        const media = await baixarMidia(client, msg);
        if (!media) return;
        const dados = Buffer.from(media.data, 'base64');

        // Como o nome vem do conteúdo, a mesma figurinha nunca é guardada duas vezes
        const nome = nomeDoArquivo(dados);
        if (colecao.includes(nome)) return;

        await fs.mkdir(PASTA_FIGURINHAS, { recursive: true });
        await fs.writeFile(path.join(PASTA_FIGURINHAS, nome), dados);
        console.log(`🗂️ Figurinha guardada na coleção (${colecao.length + 1}/${MAX_FIGURINHAS})`);
    } catch (erro) {
        console.error('Erro ao guardar figurinha:', erro.message || erro);
    }
}

// O nome de cada arquivo é um "hash" do conteúdo (a mesma figurinha sempre gera o mesmo nome)
const nomeDoArquivo = (dados) => crypto.createHash('sha1').update(dados).digest('hex').slice(0, 16) + '.webp';

// "Impressão digital" da figurinha IGNORANDO os dados de autor/pacote (o "exif"),
// que mudam a cada envio. Assim a figurinha enviada ainda é reconhecida na coleção.
async function digitalSemAutor(dados) {
    await webp.Image.initLib();
    const img = new webp.Image();
    await img.load(dados);
    img.exif = undefined;
    return crypto.createHash('sha1').update(await img.save(null)).digest('hex');
}

// Tira uma figurinha da coleção (usado pelo !apagarfig). Devolve true se apagou.
async function removerDaColecao(dadosBase64) {
    const dados = Buffer.from(dadosBase64, 'base64');

    // 1) Jeito rápido: arquivo com exatamente os mesmos bytes
    try {
        await fs.unlink(path.join(PASTA_FIGURINHAS, nomeDoArquivo(dados)));
        return true;
    } catch { /* não achou assim, tenta o jeito 2 */ }

    // 2) Compara ignorando o autor (figurinhas enviadas pelo bot levam um código diferente a cada vez)
    try {
        const procurada = await digitalSemAutor(dados);
        for (const nome of await listarColecao()) {
            const caminho = path.join(PASTA_FIGURINHAS, nome);
            if ((await digitalSemAutor(await fs.readFile(caminho)).catch(() => null)) === procurada) {
                await fs.unlink(caminho);
                return true;
            }
        }
    } catch (erro) {
        console.error('Erro ao procurar figurinha na coleção:', erro.message);
    }
    return false; // não estava na coleção
}

// Sorteia uma figurinha da coleção (ou null se estiver vazia)
async function figurinhaAleatoria() {
    const colecao = await listarColecao();
    // Tenta algumas vezes: pula arquivos que não são webp de verdade (ex.: figurinhas animadas
    // do formato especial do WhatsApp, que na verdade são .zip e chegariam VAZIAS)
    for (let tentativa = 0; tentativa < 5 && colecao.length; tentativa++) {
        const dados = await fs.readFile(path.join(PASTA_FIGURINHAS, sortear(colecao)));
        if (dados.slice(0, 4).toString() === 'RIFF' && dados.slice(8, 12).toString() === 'WEBP') {
            return new MessageMedia('image/webp', dados.toString('base64'));
        }
    }
    return null;
}

// Responde escrevendo (com "digitando...") ou, às vezes, por ÁUDIO (com "gravando...")
// chanceAudio: chance de virar áudio | estilo: 'normal' ou 'grito' (voz gritando)
async function responderTextoOuAudio(msg, frase, { chanceAudio = CHANCE_AUDIO, estilo = 'normal' } = {}) {
    if (Math.random() < chanceAudio) {
        try {
            if (await responderComAudio(msg, frase, undefined, estilo)) {
                console.log('🎙️ Respondi por áudio');
                return;
            }
        } catch (erro) {
            console.error(`🎙️ Áudio falhou, mandando escrito: ${String(erro.message || erro).split(/\r?\n/)[0]}`);
        }
    }
    await digitarAntes(msg, frase); // "digitando..."
    await msg.reply(frase);
}

// Resposta da IA: se ela vier em 2 ou 3 linhas e for grandinha, manda como mensagens separadas,
// igual gente digitando no zap (a 1ª responde a pessoa, as outras vão soltas). Curtinha vai inteira.
// Não gasta crédito a mais: é uma resposta só da IA, só cortada em pedaços.
const TAMANHO_MINIMO_PRA_DIVIDIR = 60; // respostas menores que isso nunca são divididas
async function responderComIaEmPartes(msg, texto) {
    const partes = String(texto).split(/\n+/).map((t) => t.trim()).filter(Boolean);
    const junto = partes.join(' ');
    if (partes.length < 2 || junto.length < TAMANHO_MINIMO_PRA_DIVIDIR) return responderTextoOuAudio(msg, junto, { chanceAudio: 0.1 });
    if (Math.random() < 0.1) { // às vezes manda tudo num áudio só
        try { if (await responderComAudio(msg, junto)) { console.log('🎙️ Respondi por áudio'); return; } } catch { /* vai escrito */ }
    }
    const lista = partes.length > 3 ? [partes[0], partes[1], partes.slice(2).join(' ')] : partes;
    await digitarAntes(msg, lista[0]);
    await msg.reply(lista[0]);
    let chat = null;
    for (const parte of lista.slice(1)) {
        await digitarAntes(msg, parte);
        try {
            chat = chat || await msg.getChat();
            await chat.sendMessage(parte);
        } catch {
            await msg.reply(parte).catch(() => {});
        }
    }
    console.log(`💬 Resposta da IA em ${lista.length} mensagens`);
}

// A mensagem marcou o bot?
async function foiMarcado(msg, client) {
    for (const id of msg.mentionedIds || []) {
        if (await ehOBot(idDe(id), client)) return true;
    }
    return false;
}

// ---------- Lógica principal ----------
async function interagirEmGrupos(msg, client) {
    if (!LIGADO) return;

    // Só em grupos (o endereço de grupos termina com @g.us)
    if (!msg.from.endsWith('@g.us')) return detetive('não é grupo', msg);

    // Nunca interage com as próprias mensagens (senão ele responderia a si mesmo)
    if (msg.fromMe) return detetive('mensagem do próprio bot', msg);

    // Anota que o grupo está ativo (usado pelo "grupo parado").
    // Fica antes dos outros filtros: qualquer mensagem de pessoa conta, até figurinha.
    registrarAtividade(msg.from);

    // Alguém que sumiu do grupo há dias voltou? Comenta ("OLHA QUEM APARECEU 👀")
    const voltou = quemVoltou(msg);
    if (voltou && COMENTAR_QUEM_VOLTOU) {
        ultimaInteracao.set(msg.from, Date.now()); // não faz outra interação logo em seguida
        try {
            await esperar(1000 + Math.random() * 1500); // "lendo" a mensagem
            await digitarAntes(msg, voltou);
            await msg.reply(voltou);
            console.log(`👀 Alguém voltou depois de sumir, comentei no grupo ${msg.from}`);
        } catch (erro) {
            console.error(`❌ Erro no "olha quem voltou": ${erro.message || erro}`);
        }
        return;
    }

    // Alguém bateu 100, 200, 300... mensagens na semana? Comenta (contagem do !topfala)
    // (o require fica aqui dentro porque o grupos.js também usa este arquivo)
    const quantidade = require('./grupos').mensagensNaSemana(msg.from, idDe(msg.author));
    const falador = comentarioFalador(msg, quantidade);
    if (falador && COMENTAR_FALADOR) {
        ultimaInteracao.set(msg.from, Date.now());
        try {
            await esperar(1000 + Math.random() * 1500);
            await digitarAntes(msg, falador);
            await msg.reply(falador);
            console.log(`📈 Alguém bateu ${quantidade} mensagens na semana, comentei no grupo ${msg.from}`);
        } catch (erro) {
            console.error(`❌ Erro no comentário do falador: ${erro.message || erro}`);
        }
        return;
    }

    // Alguém mandou figurinha? Talvez entre para a coleção.
    if (msg.type === 'sticker') {
        talvezGuardarFigurinha(msg, client);
        return detetive('era figurinha (só coleção)', msg);
    }

    // Ignora comandos como !fig e !ajuda
    const texto = (msg.body || '').trim();
    if (texto === '' || texto.startsWith('!')) return detetive('vazia ou comando', msg);

    // Alguém marcou o bot? Responde com carinho (respeitando o intervalo)
    // Marcaram o bot ou responderam uma mensagem dele? (a resposta só é checada se a mensagem cita outra)
    let textoDoBotRespondido = null;
    if (RESPONDER_QUANDO_MARCADO && msg.hasQuotedMsg) {
        const citada = await msg.getQuotedMessage().catch(() => null);
        if (citada && citada.fromMe) textoDoBotRespondido = citada.body || '(figurinha ou mídia)';
    }
    if (RESPONDER_QUANDO_MARCADO && (textoDoBotRespondido || (await foiMarcado(msg, client)))) {
        const agoraMarcado = Date.now();
        if (agoraMarcado - (ultimaMarcacao.get(msg.from) || 0) < SEGUNDOS_ENTRE_MARCACOES * 1000) {
            return detetive('marcado, mas respondeu há pouco', msg);
        }
        ultimaMarcacao.set(msg.from, agoraMarcado);
        ultimaInteracao.set(msg.from, agoraMarcado); // conta como interação: não reage logo em seguida
        try {
            await esperar(800 + Math.random() * 1500); // "lendo" a mensagem
            // 🧠 Primeiro tenta a IA (ia.js). Se não der, segue com as frases prontas.
            const ia = require('./ia');
            const daIa = await ia.responderComIa(msg.from, texto, textoDoBotRespondido, 'resposta', ia.primeiroNome(msg));
            if (daIa) {
                await responderComIaEmPartes(msg, daIa);
                return;
            }
            if (textoDoBotRespondido && !(await foiMarcado(msg, client))) return; // só respondeu o bot e a IA não veio: fica quieto (igual antes)
            // Falou de humano/pessoa → sempre suspeita. Disse "oi" → sempre normal.
            // Senão, CHANCE_SUSPEITA de vir uma de suspeita
            const suspeita = PALAVRAS_SUSPEITA.test(texto)
                || (!PALAVRAS_OI.test(texto) && Math.random() < CHANCE_SUSPEITA);
            const lista = suspeita ? RESPOSTAS_MARCADO.SUSPEITA : RESPOSTAS_MARCADO.NORMAIS;
            // A favorita "fura a fila" (não usa o sortearSemRepetir, senão ficaria travada como já usada)
            const resposta = Math.random() < CHANCE_FAVORITA
                ? sortear(RESPOSTAS_MARCADO.FAVORITAS)
                : sortearSemRepetir(lista);
            await responderTextoOuAudio(msg, talvezComNome(resposta, msg, CHANCE_NOME_MARCADO));
            console.log(`🤖 Fui marcado e respondi no grupo ${msg.from}`);
        } catch (erro) {
            console.error(`❌ Erro ao responder marcação: ${erro.message || erro}`);
        }
        return;
    }

    // Falaram de outro bot ou IA? Ciúmes 😒
    if (CIUMENTO_LIGADO && PALAVRAS_CIUMES.test(texto)
        && Date.now() - (ultimoCiume.get(msg.from) || 0) >= MINUTOS_ENTRE_CIUMES * 60 * 1000
        && Math.random() < CHANCE_CIUMES) {
        ultimoCiume.set(msg.from, Date.now());
        ultimaInteracao.set(msg.from, Date.now());
        try {
            await esperar(1000 + Math.random() * 1500);
            const frase = talvezComNome(sortear(FRASES_CIUMES), msg);
            await responderTextoOuAudio(msg, frase);
            console.log(`😒 Falaram de outro bot, fiquei com ciúmes no grupo ${msg.from}`);
        } catch (erro) {
            console.error(`❌ Erro no ciúmes: ${erro.message || erro}`);
        }
        return;
    }

    // Escreveram EM CAPSLOCK? Responde gritando 😡
    if (GRITO_LIGADO && estaGritando(texto)
        && Date.now() - (ultimoGrito.get(msg.from) || 0) >= MINUTOS_ENTRE_GRITOS * 60 * 1000
        && Math.random() < CHANCE_GRITO) {
        ultimoGrito.set(msg.from, Date.now());
        ultimaInteracao.set(msg.from, Date.now());
        try {
            await esperar(800 + Math.random() * 1200);
            await responderTextoOuAudio(msg, sortear(FRASES_GRITO), { chanceAudio: CHANCE_GRITO_AUDIO, estilo: 'grito' });
            console.log(`😡 Escreveram em capslock, gritei de volta no grupo ${msg.from}`);
        } catch (erro) {
            console.error(`❌ Erro no grito: ${erro.message || erro}`);
        }
        return;
    }

    // Falaram o nome dele (ou "robô")? Reage com um emoji
    if (REAGIR_AO_NOME && PALAVRAS_NOME.test(texto)) {
        const agoraNome = Date.now();
        if (agoraNome - (ultimaReacaoNome.get(msg.from) || 0) >= SEGUNDOS_ENTRE_REACOES_NOME * 1000) {
            ultimaReacaoNome.set(msg.from, agoraNome);
            ultimaInteracao.set(msg.from, agoraNome); // não faz outra interação aleatória logo em seguida
            try {
                await esperar(1000 + Math.random() * 2000);
                await msg.react(sortear(EMOJIS_NOME));
                console.log(`👀 Falaram de mim no grupo ${msg.from}, reagi`);
            } catch (erro) {
                console.error(`❌ Não consegui reagir ao nome: ${erro.message || erro}`);
            }
            return;
        }
    }

    // Respeita o intervalo mínimo daquele grupo
    const agora = Date.now();
    const ultima = ultimaInteracao.get(msg.from) || 0;
    if (agora - ultima < INTERVALO_MINIMO_MINUTOS * 60 * 1000) return detetive('intervalo de espera', msg);

    // Sorteia o que fazer
    const sorteio = Math.random();
    let acao = null;
    if (sorteio < CHANCE_RESPONDER) {
        acao = 'responder';
    } else if (sorteio < CHANCE_RESPONDER + CHANCE_REAGIR) {
        acao = 'reagir';
    } else if (sorteio < CHANCE_RESPONDER + CHANCE_REAGIR + CHANCE_FIGURINHA) {
        acao = 'figurinha';
    } else if (sorteio < CHANCE_RESPONDER + CHANCE_REAGIR + CHANCE_FIGURINHA + CHANCE_AUDIO_DO_NADA && texto.length >= 8) {
        acao = 'audio';
    }
    if (!acao) return detetive('o sorteio disse que não', msg); // dessa vez não faz nada

    ultimaInteracao.set(msg.from, agora);

    try {
        // Espera de 1 a 3 segundos, como quem está lendo a mensagem
        await esperar(1000 + Math.random() * 2000);

        // Se sorteou figurinha mas a coleção está vazia, reage em vez disso
        const figurinha = acao === 'figurinha' ? await figurinhaAleatoria() : null;
        if (acao === 'figurinha' && !figurinha) acao = 'reagir';

        if (acao === 'audio') {
            const ia = require('./ia');
            const daIa = await ia.responderComIa(msg.from, texto, null, 'comentario', ia.primeiroNome(msg));
            const frase = (daIa && daIa.replace(/\n+/g, ' ')) || talvezComNome(sortear(Math.random() < CHANCE_ENGRACADA ? RESPOSTAS_ENGRACADAS : RESPOSTAS), msg);
            await responderTextoOuAudio(msg, frase, { chanceAudio: 1 }); // sempre tenta áudio (se o áudio falhar, vai escrito)
        } else if (acao === 'responder') {
            const engracada = Math.random() < CHANCE_ENGRACADA;
            await responderTextoOuAudio(msg, talvezComNome(sortear(engracada ? RESPOSTAS_ENGRACADAS : RESPOSTAS), msg));
        } else if (acao === 'figurinha') {
            // O autor faz a biblioteca colocar um código aleatório dentro da figurinha, então cada
            // envio sai com bytes diferentes. Sem isso o WhatsApp "reaproveita" o envio antigo da
            // mesma figurinha, e se aquela mensagem foi apagada, a nova chega vazia.
            await msg.reply(figurinha, undefined, { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' });
        } else {
            const surpresa = Math.random() < CHANCE_EMOJI_SURPRESA;
            const emoji = sortear(surpresa ? EMOJIS_SURPRESA : REACOES);
            try {
                await msg.react(emoji);
            } catch (erro) {
                // Às vezes o WhatsApp recusa a reação. Mostra uma linha curta para descobrir
                // o motivo (emoji ou mensagem antiga) e tenta de novo com um emoji "seguro".
                const idadeMin = msg.timestamp ? Math.round((Date.now() / 1000 - msg.timestamp) / 60) : '?';
                console.log(`⚠️ Reação ${emoji} recusada (msg de ${idadeMin} min atrás, tipo ${msg.type}). Tentando 👍...`);
                await msg.react('👍');
            }
        }
        console.log(`💬 Interação aleatória (${acao}) no grupo ${msg.from}`);
    } catch (erro) {
        console.error(`❌ Interação aleatória (${acao}) falhou: ${erro.message || erro}`); // só a linha principal, sem o textão
    }
}

// ---------- Grupo parado ----------

// Caderninho: "grupo X → quando foi a última mensagem e se já mandamos o aviso"
const atividadeDosGrupos = new Map();

function registrarAtividade(grupoId) {
    atividadeDosGrupos.set(grupoId, { ultimaMensagem: Date.now(), avisado: false });
}

let vigiaIniciado = false;

// Chamado uma vez quando o bot fica pronto. A cada 10 minutos, confere todos os grupos.
function iniciarVigiaDeGrupos(client) {
    if (!LIGADO || !GRUPO_PARADO_LIGADO) return;
    if (vigiaIniciado) return; // evita criar dois vigias quando o bot reconecta
    vigiaIniciado = true;

    setInterval(async () => {
        const horaAgora = new Date().getHours();
        if (horaAgora < HORA_INICIO || horaAgora >= HORA_FIM) return;

        const limite = HORAS_SEM_MENSAGEM * 60 * 60 * 1000;

        for (const [grupoId, info] of atividadeDosGrupos) {
            if (info.avisado) continue;
            if (Date.now() - info.ultimaMensagem < limite) continue;

            info.avisado = true; // marca antes de enviar, para não mandar duas vezes
            try {
                await client.sendMessage(grupoId, sortear(MENSAGENS_GRUPO_PARADO));
                console.log(`😴 Grupo parado há ${HORAS_SEM_MENSAGEM}h, mandei mensagem: ${grupoId}`);
            } catch (erro) {
                console.error('Erro ao mandar mensagem de grupo parado:', erro);
            }
            await esperar(5000 + Math.random() * 10000); // se forem vários grupos, não manda tudo de uma vez
        }
    }, 10 * 60 * 1000);
}

// Deixa as funções disponíveis para o index.js usar
module.exports = { interagirEmGrupos, iniciarVigiaDeGrupos, removerDaColecao };
