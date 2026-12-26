// =====================================================================
//  Livros em EPUB (!epub nome do livro)
//
//  Procura no Projeto Gutenberg (gutenberg.org), uma biblioteca com mais
//  de 70 mil livros em DOMÍNIO PÚBLICO: livros antigos, cujo direito
//  autoral já acabou (Machado de Assis, Eça de Queirós, Shakespeare...).
//  Por isso é grátis e legal. Livros novos/protegidos NÃO estão lá.
//
//  A busca usa o catálogo OFICIAL do Gutenberg (um arquivo com a lista de
//  todos os livros). O bot baixa esse arquivo 1 vez por semana (~20 MB)
//  e procura nele direto no computador: rápido e sem depender de site lento.
// =====================================================================

const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const LIGADO = true;
const COMANDOS_EPUB = ['!epub'];
const COMANDOS_PDF = ['!pdf', '!livro'];
const COMANDOS = [...COMANDOS_EPUB, ...COMANDOS_PDF];
const SEGUNDOS_ENTRE_PEDIDOS = 30;      // por conversa: evita spam
const TEMPO_LIMITE = 90 * 1000;
const URL_CATALOGO = 'https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv';
const ARQUIVO_CATALOGO = path.join(os.tmpdir(), 'bot-gutenberg-catalogo.csv');
const DIAS_PRA_ATUALIZAR = 7;
const TAMANHO_MAXIMO_MB = 30;

const ultimoPedido = new Map(); // conversa → horário
let buscandoAgora = false;

const IDIOMAS = { pt: '🇧🇷', en: '🇺🇸', es: '🇪🇸', fr: '🇫🇷', it: '🇮🇹', de: '🇩🇪' };

// ---------- Catálogo ----------
// Lê um CSV respeitando aspas (os títulos têm vírgula e até quebra de linha)
function lerCsv(texto) {
    const linhas = [];
    let campo = '', linha = [], aspas = false;
    for (let i = 0; i < texto.length; i++) {
        const c = texto[i];
        if (aspas) {
            if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c;
        } else if (c === '"') aspas = true;
        else if (c === ',') { linha.push(campo); campo = ''; } else if (c === '\n') { linha.push(campo); linhas.push(linha); linha = []; campo = ''; } else if (c !== '\r') campo += c;
    }
    if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
    return linhas;
}

// "Machado de Assis" e "machado de assís" viram a mesma coisa
const normalizar = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');

let catalogo = null; // lista de livros na memória
let carregando = null;

async function carregarCatalogo() {
    if (catalogo) return catalogo;
    if (carregando) return carregando;
    carregando = (async () => {
        let texto = null;
        try {
            const { mtimeMs } = await fs.stat(ARQUIVO_CATALOGO);
            if (Date.now() - mtimeMs < DIAS_PRA_ATUALIZAR * 86400000) texto = await fs.readFile(ARQUIVO_CATALOGO, 'utf8');
        } catch { /* ainda não baixou */ }
        if (!texto) {
            console.log('📚 Baixando o catálogo de livros do Gutenberg (1 vez por semana)...');
            try {
                const resposta = await fetch(URL_CATALOGO, { signal: AbortSignal.timeout(TEMPO_LIMITE) });
                if (!resposta.ok) throw new Error(`catálogo respondeu ${resposta.status}`);
                texto = await resposta.text();
                await fs.writeFile(ARQUIVO_CATALOGO, texto);
            } catch (erro) {
                // Sem internet? Usa o catálogo velho, se tiver
                texto = await fs.readFile(ARQUIVO_CATALOGO, 'utf8').catch(() => { throw erro; });
            }
        }
        const [, ...linhas] = lerCsv(texto);
        catalogo = linhas
            .filter((l) => l[1] === 'Text' && /^\d+$/.test(l[0]))
            .map((l) => ({
                id: Number(l[0]),
                title: l[3].replace(/\s*\n\s*/g, ': '),
                languages: l[4].split(/;\s*/),
                authors: l[5].split(/;\s*/).filter(Boolean).map((a) => ({ name: a.replace(/,\s*(active )?\d.*$|,\s*-?\d.*$/, '').replace(/\s*\[.*?\]/g, '') })),
                busca: normalizar(`${l[3]} ${l[5]}`),
                buscaTitulo: normalizar(l[3]),
                // só autores de verdade (sem ilustrador, tradutor... que vêm marcados com [ ])
                buscaAutores: l[5].split(/;\s*/).filter((a) => !a.includes('[')).map(normalizar),
            }));
        console.log(`📚 Catálogo pronto: ${catalogo.length} livros`);
        return catalogo;
    })().finally(() => { carregando = null; });
    return carregando;
}

function linkEpub(livro) {
    return `https://www.gutenberg.org/ebooks/${livro.id}.epub3.images`;
}

function autorDe(livro) {
    const a = (livro.authors || [])[0];
    if (!a) return 'Autor desconhecido';
    // O Gutenberg guarda "Assis, Machado de": vira "Machado de Assis"
    const [sobrenome, nome] = a.name.split(', ');
    return nome ? `${nome} ${sobrenome}` : sobrenome;
}

function descrever(livro) {
    const bandeira = (livro.languages || []).map((l) => IDIOMAS[l] || l).join(' ');
    return `*${livro.title.slice(0, 80)}* · ${autorDe(livro)} ${bandeira}`;
}

async function buscar(termo) {
    const livros = await carregarCatalogo();
    if (/^#?\d+$/.test(termo)) return livros.filter((l) => l.id === Number(termo.replace('#', '')));

    const palavras = normalizar(termo).split(/\s+/).filter((p) => p.length > 1 || /\d/.test(p));
    if (!palavras.length) return [];
    const frase = palavras.join(' ');
    const achados = [];
    for (const l of livros) {
        const campos = ` ${l.busca} `;
        if (!palavras.every((p) => campos.includes(` ${p}`))) continue; // todas as palavras têm que aparecer
        const tem = (texto, p) => ` ${texto} `.includes(` ${p}`);
        const ehDoAutor = l.buscaAutores.some((a) => palavras.every((p) => tem(a, p)));
        // As palavras não podem estar espalhadas por autores diferentes: ou é o autor, ou tem algo no título
        if (!ehDoAutor && !palavras.some((p) => tem(l.buscaTitulo, p))) continue;
        let pontos = 0;
        if (ehDoAutor && palavras.length >= 2) pontos += 25;          // buscou pelo nome do autor
        else {
            if (l.buscaTitulo.trim() === frase) pontos += 50;          // título exatamente igual
            else if (tem(l.buscaTitulo, frase + ' ')) pontos += 20;    // título contém a frase
            pontos += palavras.filter((p) => tem(l.buscaTitulo, p)).length * 3;
        }
        if (l.languages.includes('pt')) pontos += 10;                // português primeiro
        achados.push({ l, pontos });
    }
    // Empate: o livro mais antigo no Gutenberg costuma ser a edição mais conhecida
    return achados.sort((a, b) => b.pontos - a.pontos || a.l.id - b.l.id).map((x) => x.l);
}

async function baixar(livro) {
    const resposta = await fetch(linkEpub(livro), { signal: AbortSignal.timeout(TEMPO_LIMITE) });
    if (!resposta.ok) throw new Error(`download respondeu ${resposta.status}`);
    const bytes = Buffer.from(await resposta.arrayBuffer());
    if (bytes.length > TAMANHO_MAXIMO_MB * 1024 * 1024) throw new Error('pesado demais');
    if (bytes.slice(0, 2).toString() !== 'PK') throw new Error('o arquivo não veio como EPUB');
    return bytes;
}

// ---------- PDF ----------
// O Gutenberg não tem PDF pronto. Mas tem cada livro como página da web:
// o bot abre essa página num Chrome escondido e "imprime em PDF".
const CSS_PDF = `
  body { font-family: Georgia, 'Times New Roman', serif; font-size: 12pt; line-height: 1.5; max-width: none; margin: 0; }
  img { max-width: 100%; height: auto; }
  h1, h2, h3 { page-break-after: avoid; }
  h2 { page-break-before: always; }
  a { color: inherit; text-decoration: none; }
`;

async function gerarPdf(livro, caminhoChrome) {
    const puppeteer = require('puppeteer');
    const navegador = await puppeteer.launch({ headless: true, executablePath: caminhoChrome || undefined });
    try {
        const pagina = await navegador.newPage();
        await pagina.goto(`https://www.gutenberg.org/ebooks/${livro.id}.html.images`, { waitUntil: 'networkidle2', timeout: TEMPO_LIMITE });
        await pagina.addStyleTag({ content: CSS_PDF });
        const pdf = Buffer.from(await pagina.pdf({
            format: 'A5',                                   // tamanho de livro de bolso: bom de ler no celular
            margin: { top: '15mm', bottom: '15mm', left: '12mm', right: '12mm' },
            printBackground: false,
            displayHeaderFooter: true,
            headerTemplate: '<span></span>',
            footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#888"><span class="pageNumber"></span></div>',
            timeout: TEMPO_LIMITE,
        }));
        if (pdf.length > TAMANHO_MAXIMO_MB * 1024 * 1024) throw new Error('pesado demais');
        return pdf;
    } finally {
        await navegador.close().catch(() => {});
    }
}

async function comandoEpub(msg, caminhoChrome) {
    if (!LIGADO) return false;
    const texto = (msg.body || '').trim();
    const [primeira, ...resto] = texto.split(/\s+/);
    if (!COMANDOS.includes((primeira || '').toLowerCase())) return false;

    const termo = resto.join(' ').trim().slice(0, 100);
    if (!termo) {
        msg.reply(
            '📚 Use assim: *!pdf dom casmurro* (ou *!epub dom casmurro*)\n\n' +
            'Eu procuro o livro e mando em PDF ou EPUB.\n' +
            '• Pode buscar pelo nome ou pelo autor: *!epub machado de assis*\n' +
            '• Se vier o livro errado, escolha outro da lista: *!epub #55752*\n\n' +
            '_Só tenho livros em domínio público (antigos, que já são livres), da biblioteca do Projeto Gutenberg. Livros novos não estão lá._',
        ).catch(() => {});
        return true;
    }

    const agora = Date.now();
    const espera = SEGUNDOS_ENTRE_PEDIDOS * 1000 - (agora - (ultimoPedido.get(msg.from) || 0));
    if (espera > 0) {
        msg.reply(`⏳ Calma! Próximo livro em ${Math.ceil(espera / 1000)}s.`).catch(() => {});
        return true;
    }
    if (buscandoAgora) {
        msg.reply('⏳ Já estou procurando outro livro. Tenta de novo daqui a pouco.').catch(() => {});
        return true;
    }

    ultimoPedido.set(msg.from, agora);
    buscandoAgora = true;
    try {
        await msg.reply('📚 Procurando na biblioteca... (pode levar uns segundos)').catch(() => {});
        const livros = await buscar(termo);
        if (!livros.length) {
            await msg.reply(
                `📭 Não achei "${termo.replace(/[*_~]/g, '')}" na biblioteca.\n\n` +
                '_Lembrando: só tenho livros em domínio público (antigos). Tenta o nome do autor, ou o título em inglês._',
            );
            return true;
        }

        const livro = livros[0];
        const emPdf = COMANDOS_PDF.includes(primeira.toLowerCase());
        const nomeArquivo = `${livro.title} - ${autorDe(livro)}`.replace(/[\\/:*?"<>|\r\n]/g, '').slice(0, 90).trim();
        const media = emPdf
            ? new MessageMedia('application/pdf', (await gerarPdf(livro, caminhoChrome)).toString('base64'), `${nomeArquivo}.pdf`)
            : new MessageMedia('application/epub+zip', (await baixar(livro)).toString('base64'), `${nomeArquivo}.epub`);

        const outros = livros.slice(1, 5);
        const legenda = `📖 ${descrever(livro)}` +
            (outros.length ? `\n\n🔎 *Não era esse?* Tenta:\n${outros.map((l) => `• ${descrever(l)}\n   👉 *${primeira.toLowerCase()} #${l.id}*`).join('\n')}` : '');
        await msg.reply(media, undefined, { sendMediaAsDocument: true, caption: legenda });
        console.log(`📚 ${emPdf ? 'PDF' : 'EPUB'} enviado para ${msg.from}: ${livro.title} (#${livro.id})`);
    } catch (erro) {
        console.error(`❌ Erro no !epub: ${String(erro.message || erro).split('\n')[0]}`);
        const lento = /timeout|abort/i.test(String(erro.name) + String(erro.message));
        msg.reply(lento
            ? '🐢 A biblioteca está demorando demais pra responder. Tenta de novo daqui a pouco.'
            : '😵 Não consegui pegar esse livro agora. Tenta de novo daqui a pouco.').catch(() => {});
    } finally {
        buscandoAgora = false;
    }
    return true;
}

module.exports = { comandoEpub, buscar, baixar, gerarPdf };
