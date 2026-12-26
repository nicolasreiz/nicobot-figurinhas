// ============================================================
//  Notícias do dia (as mais em alta, com link)
//
//  !noticias              → principais manchetes do Brasil
//  !noticias esportes     → só de um assunto (veja ASSUNTOS abaixo)
//  !noticias oscar        → pesquisa notícias sobre QUALQUER coisa
//                           (também funciona "!noticias sobre o oscar")
//
//  Como funciona:
//    1. O Google Notícias diz QUAIS são as manchetes mais em alta.
//    2. O Bing Notícias acha o LINK de verdade de cada uma (o link do
//       Google é enorme e feio). Notícia sem link não entra na lista.
//  Os dois são feeds públicos: de graça, sem cadastro e sem chave.
//  As notícias ficam guardadas por 30 minutos, assim o bot não
//  pergunta toda hora (mais rápido e sem abuso).
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "NOTÍCIAS" no index.js.
// ============================================================

const { podeResponder } = require('./util');

// ---------- Configurações ----------
const COMANDOS = ['!noticias', '!notícias', '!noticia', '!notícia'];
const QUANTIDADE = 5;                   // quantas notícias mostrar
const MINUTOS_GUARDADAS = 30;           // quanto tempo reaproveitar as mesmas notícias

const GOOGLE = 'https://news.google.com/rss';
const IDIOMA = 'hl=pt-BR&gl=BR&ceid=BR:pt-419';
const BING = 'https://www.bing.com/news/search?format=rss&mkt=pt-BR&setlang=pt-BR&q=';

const NUMEROS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
const LINHA = '━━━━━━━━━━━━━━━━';

// Palavra que a pessoa digita → assunto do Google Notícias
const ASSUNTOS = {
    brasil: { codigo: 'NATION', titulo: '🇧🇷 Brasil' },
    mundo: { codigo: 'WORLD', titulo: '🌎 Mundo' },
    esportes: { codigo: 'SPORTS', titulo: '⚽ Esportes' },
    futebol: { codigo: 'SPORTS', titulo: '⚽ Esportes' },
    famosos: { codigo: 'ENTERTAINMENT', titulo: '🌟 Famosos' },
    entretenimento: { codigo: 'ENTERTAINMENT', titulo: '🌟 Famosos' },
    tecnologia: { codigo: 'TECHNOLOGY', titulo: '💻 Tecnologia' },
    tech: { codigo: 'TECHNOLOGY', titulo: '💻 Tecnologia' },
    economia: { codigo: 'BUSINESS', titulo: '💰 Economia' },
    ciencia: { codigo: 'SCIENCE', titulo: '🔬 Ciência' },
    saude: { codigo: 'HEALTH', titulo: '🩺 Saúde' },
};

// ---------- Ferramentas de texto ----------
// Troca os códigos do HTML (&amp; &#233; ...) pelos caracteres de verdade
function limparTexto(texto) {
    return texto
        .replace(/<!\[CDATA\[|\]\]>/g, '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
        .trim();
}

// "Lula se Reúne, com..." → "lula se reune com" (para comparar títulos)
const simplificar = (texto) => texto.toLowerCase().normalize('NFD')
    .replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

async function baixarTexto(endereco) {
    const resposta = await fetch(endereco, { signal: AbortSignal.timeout(15000) });
    if (!resposta.ok) throw new Error(`o site respondeu ${resposta.status}`);
    return resposta.text();
}

// ---------- 1) Manchetes em alta (Google Notícias) ----------
async function manchetesEmAlta(assunto) {
    let endereco = `${GOOGLE}?${IDIOMA}`; // principais do Brasil
    if (assunto && assunto.busca) endereco = `${GOOGLE}/search?q=${encodeURIComponent(assunto.busca)}&${IDIOMA}`;
    else if (assunto) endereco = `${GOOGLE}/headlines/section/topic/${assunto.codigo}?${IDIOMA}`;
    const xml = await baixarTexto(endereco);

    // Cada notícia vem dentro de <item>, com o título no formato "Manchete - Jornal"
    return [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map((m) => {
        const titulo = limparTexto(m[1]);
        const separador = titulo.lastIndexOf(' - ');
        return separador > 0
            ? { texto: titulo.slice(0, separador), fonte: titulo.slice(separador + 3) }
            : { texto: titulo, fonte: '' };
    });
}

// ---------- 2) Link de verdade (Bing Notícias) ----------
// Pesquisa no Bing e devolve os resultados já com o link de verdade
async function pesquisarNoBing(texto) {
    const xml = await baixarTexto(BING + encodeURIComponent(texto));
    return [...xml.matchAll(/<item>[\s\S]*?<title>(.*?)<\/title><link>(.*?)<\/link>[\s\S]*?<News:Source>(.*?)<\/News:Source>/g)]
        .map((m) => {
            // Às vezes o Bing "embrulha" o link: bing.com/...&url=LINK_DE_VERDADE
            const link = new URL(limparTexto(m[2]));
            return {
                texto: limparTexto(m[1]),
                link: link.hostname.endsWith('bing.com') ? link.searchParams.get('url') : link.href,
                fonte: limparTexto(m[3]),
            };
        });
}

// Busca o título exato no Bing e pega o link da notícia com o mesmo título.
async function acharLink(noticia) {
    try {
        const resultados = await pesquisarNoBing(noticia.texto);

        // Mesmo título = as 6 primeiras palavras batem
        const inicio = simplificar(noticia.texto).split(' ').slice(0, 6).join(' ');
        const iguais = resultados.filter((r) => simplificar(r.texto).includes(inicio));
        // Prefere o link do MESMO jornal que o Google mostrou
        const escolhido = iguais.find((r) => simplificar(r.fonte) === simplificar(noticia.fonte)) || iguais[0];
        // Devolve também o nome do site do link (pode ser outro jornal que publicou a mesma notícia)
        return escolhido ? { link: escolhido.link, fonte: escolhido.fonte } : null;
    } catch {
        return null;
    }
}

// ---------- Juntando tudo ----------
const guardadas = new Map(); // assunto ou pesquisa → { quando, noticias }

async function buscarNoticias(assunto) {
    let chave = 'PRINCIPAIS';
    if (assunto && assunto.busca) chave = `busca|${simplificar(assunto.busca)}`;
    else if (assunto) chave = assunto.codigo;
    const guardada = guardadas.get(chave);
    if (guardada && Date.now() - guardada.quando < MINUTOS_GUARDADAS * 60 * 1000) return guardada.noticias;

    // Procura o link das 10 primeiras ao mesmo tempo e fica com as 5 primeiras que têm link
    const manchetes = (await manchetesEmAlta(assunto)).slice(0, 10);
    const links = await Promise.all(manchetes.map(acharLink)); // { link, fonte } ou null
    const noticias = manchetes
        .filter((n, i) => links[i])
        .map((n) => ({ texto: n.texto, ...links[manchetes.indexOf(n)] }))
        .slice(0, QUANTIDADE);

    // Pesquisa em que o Google não ajudou: usa direto os resultados do Bing
    if (!noticias.length && assunto && assunto.busca) {
        const doBing = await pesquisarNoBing(assunto.busca).catch(() => []);
        noticias.push(...doBing.slice(0, QUANTIDADE));
    }
    if (!noticias.length) throw new Error('nenhuma notícia com link encontrada');
    guardadas.set(chave, { quando: Date.now(), noticias });
    return noticias;
}

function montarMensagem(noticias, assunto) {
    const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const lista = noticias.map((n, i) =>
        `${NUMEROS[i]} *${n.texto}*\n` +
        (n.fonte ? `🏷️ _${n.fonte}_\n` : '') +
        `🔗 ${n.link}`,
    ).join('\n\n');

    const titulo = assunto && assunto.busca ? '📰 *NOTÍCIAS* 📰' : '📰 *NOTÍCIAS DO DIA* 📰';
    return `${titulo}\n` +
        (assunto ? `${assunto.titulo}\n` : '') +
        `🗓️ _${data}_\n${LINHA}\n\n` +
        `${lista}\n\n${LINHA}\n` +
        '💡 _Assuntos:_ *!noticias esportes* · *famosos* · *tecnologia*\n' +
        '🔎 _Ou pesquise qualquer coisa:_ *!noticias oscar*';
}

// ---------- Entrada principal ----------
async function noticias(msg) {
    const [primeira, ...resto] = (msg.body || '').trim().split(/\s+/);
    if (!COMANDOS.includes((primeira || '').toLowerCase())) return false;
    if (!podeResponder(msg.from)) return true; // anti-spam

    // "!noticias sobre o oscar" → "oscar" (tira "sobre", "do", "o"... do começo)
    const pesquisa = resto.join(' ')
        .replace(/^(sobre|de|do|da|dos|das)\s+/i, '')
        .replace(/^(o|a|os|as)\s+/i, '')
        .slice(0, 80)
        .trim();

    // Tira acentos: "saúde" → "saude", "ciência" → "ciencia"
    const palavra = pesquisa.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    let assunto = null;                                                        // sem nada = principais
    if (ASSUNTOS[palavra]) assunto = ASSUNTOS[palavra];                        // um dos assuntos prontos
    else if (pesquisa) assunto = { busca: pesquisa, titulo: `🔎 Sobre: *${pesquisa}*` }; // pesquisa livre

    try {
        const lista = await buscarNoticias(assunto);
        await msg.reply(montarMensagem(lista, assunto));
        console.log(`📰 Notícias${pesquisa ? ` sobre "${pesquisa}"` : ''} enviadas para ${msg.from}`);
    } catch (erro) {
        console.error('Erro ao buscar notícias:', erro.message);
        const aviso = assunto && assunto.busca
            ? `🔎 Não achei notícias sobre *${pesquisa}*. Tenta com outras palavras.`
            : '😵 Não consegui buscar as notícias agora. Tenta daqui a pouco.';
        msg.reply(aviso).catch(() => {});
    }
    return true;
}

module.exports = { noticias };
