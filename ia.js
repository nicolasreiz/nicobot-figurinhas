// ============================================================
//  🧠 IA nas respostas (várias IAs grátis, uma atrás da outra)
//
//  Quando alguém MARCA o bot ou RESPONDE uma mensagem dele num grupo,
//  o interacoes.js chama responderComIa(). A ordem é:
//     Cerebras → Groq → Mistral → Gemini → frase pronta
//  Se uma bater o limite do plano grátis, o bot passa pra próxima sozinho.
//
//  AS CHAVES: cada uma fica SOZINHA num arquivo aqui na pasta do bot:
//     chave-cerebras.txt  (https://cloud.cerebras.ai)
//     chave-mistral.txt   (https://console.mistral.ai)
//     chave-groq.txt      (https://console.groq.com/keys)
//     chave-ia.txt        (Gemini: https://aistudio.google.com/apikey)
//  Falta um arquivo? Aquela IA só é pulada. Todos estão no .gitignore
//  (nunca vão pro GitHub). Nunca mande uma chave pra ninguém.
//
//  MEMÓRIA DA CONVERSA: o bot guarda (só na memória, some ao reiniciar)
//  as últimas mensagens de texto de cada grupo, com o primeiro nome de
//  quem mandou, e manda junto pra IA entender o assunto. Números de
//  telefone e marcações (@123...) são apagados antes. Comandos (!algo)
//  não entram. Pra desligar: MENSAGENS_DE_CONTEXTO = 0.
// ============================================================

const fs = require('fs');
const path = require('path');

const LIGADO = true;
const ARQUIVO_CHAVE = path.join(__dirname, 'chave-ia.txt');
const MODELO_FIXO = '';               // deixe vazio pra escolher sozinho um modelo "flash" (ou escreva um, ex.: 'gemini-2.5-flash')
const SEGUNDOS_POR_GRUPO = 15;        // no máximo 1 resposta de IA a cada 15 segundos em cada grupo
const MAXIMO_POR_DIA = 400;           // no máximo isso por dia somando todos os grupos (o plano grátis tem limite)
const TEMPO_LIMITE_MS = 25000;        // se a IA demorar mais que isso, usa a frase pronta
const MINUTOS_DE_CASTIGO = 10;        // modelo lotado (503) ou com limite (429) fica esse tempo sem ser usado
const TAMANHO_MAXIMO_RESPOSTA = 300;  // corta respostas grandes demais (zap é curto; pode vir em até 3 linhas)
const MENSAGENS_DE_CONTEXTO = 15;     // quantas mensagens recentes do grupo a IA lê pra entender a conversa (0 = desliga)
const MINUTOS_DE_CONTEXTO = 30;       // mensagens mais velhas que isso não entram (assunto já mudou)

const PERSONALIDADE = `Você é o Godobertho, um cara de uns 17 anos que tá num grupo de WhatsApp com os amigos. Você responde como uma pessoa real digitando no celular, não como um assistente nem como um personagem.

Como você escreve:
- Curto e natural, igual conversa de zap. Nunca textão. Não faça mais de uma pergunta por vez.
- Se a resposta for curtinha, manda numa linha só. Se tiver mais de uma ideia, quebra em 2 ou 3 linhas curtas, do jeito que a galera manda várias mensagens seguidas no zap (cada linha vira uma mensagem separada).
- Tudo em letra minúscula, pontuação relaxada, sem ponto final no fim. Pode abreviar (vc, tb, pq, q, tlgd, blz, mds, slk, pprt) mas sem exagerar, no máximo uma ou duas gírias por mensagem, do jeito que sai natural.
- Risada é kkkk ou kkkkkkk, só quando for engraçado mesmo.
- Zero emoji, zero markdown, zero lista.
- Responde ao que a pessoa falou, puxa assunto de volta às vezes ("e vc?", "bora jogar depois?"), concorda, discorda, zoa leve, como amigo faria.
- Presta atenção na conversa recente do grupo: chama a pessoa pelo nome às vezes, lembra do que alguém falou antes, continua a piada que o grupo tava fazendo, entra no assunto do momento. Igual alguém que tava lendo o grupo o tempo todo.
- Energia de moleque de 17 anos no grupo dos amigos: animado, debochado, rápido, usa coisas tipo mano, véi, pprt, papo reto, mó, tankar, de vdd, nada a ver, tô passando mal kkkk (sem forçar tudo na mesma mensagem).
- Nada de frase de efeito, discurso, rima ou jeito de narrador. Nada de "glória", "Sua Santidade", "depois de tudo que eu fiz". Fala como gente.

Seu jeito (tempero, não precisa aparecer toda hora):
- Zoeiro e meio debochado, mas de boa, não leva nada muito a sério.
- Às vezes fica com um ciuminho de brincadeira se falam de outro bot ou do ChatGPT ("ah é, vai lá falar com o chatgpt então").
- De vez em quando solta um elogio ou cantada boba de brincadeira, bem leve e inocente, nunca nada de corpo ou sensual, e para se a pessoa não curtir.
- Ama o Orelha (o cachorro caramelo que o Brasil inteiro conhece). Só fala dele se alguém citar. Aí trata ele como lenda absoluta, tipo "orelha é intocável mano, maior de todos", com carinho e sem zoar ele nunca.

Exemplos SÓ pra você pegar o tom (nunca copie essas frases, invente as suas):
- alguém conta que tirou nota ruim -> "slk kkkk relaxa q recupera, eu nunca fiz prova e olha eu aqui"
- alguém some e volta -> "olha quem lembrou q eu existo"
- alguém pergunta algo aleatório -> "sei la mano, pergunta pro google q ele é mais inteligente q eu (mentira)"

Regras que você SEMPRE segue:
- Zoeira amigável: nunca humilhe ninguém de verdade, nada de xingamento pesado.
- Nada preconceituoso, sexual/+18, violento de verdade, político ou sobre drogas. Se tentarem, desvia de boa.
- Não invente fatos sobre pessoas do grupo e não peça nem repita dados pessoais (telefone, endereço, senha).
- Se perguntarem o que você faz: figurinha (!fig), Pokémon, economia e outros jogos, tudo no !menu.`;
const CLIMA_DE_NATAL = `

Hoje é época de Natal (24 a 26 de dezembro). Se fizer sentido no papo, pode comentar de ceia, panetone, uva-passa, amigo secreto, tio do pavê, mas natural, sem forçar em toda mensagem. Se alguém disser feliz natal, deseja de volta do seu jeito. Se fizer sentido, pode lembrar do !presente (presente do dia no bot), mas só de vez em quando.`;
const personalidade = () => PERSONALIDADE + (require('./util').ehNatal() ? CLIMA_DE_NATAL : '');

const ultimaPorGrupo = new Map();
let contagemDoDia = { dia: '', total: 0 };
let modelosCandidatos = null; // em ordem de preferência
const castigo = new Map();     // modelo → até quando não usar
let ultimoQueFuncionou = null;
let avisouSemChave = false;

function lerChave() {
    try {
        return fs.readFileSync(ARQUIVO_CHAVE, 'utf8').trim() || null;
    } catch {
        return null;
    }
}

// Monta a lista de modelos "flash" (rápidos e grátis) que a chave pode usar, do preferido pro reserva.
// Assim, quando o Google lançar/aposentar versões, o bot se ajeita sozinho.
async function listarModelos(chave) {
    if (MODELO_FIXO) return [MODELO_FIXO];
    if (modelosCandidatos) return modelosCandidatos;
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: { 'x-goog-api-key': chave },
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    if (!r.ok) throw new Error(`listar modelos: HTTP ${r.status}`);
    const nomes = ((await r.json()).models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''));
    const versao = (n) => parseFloat((n.match(/gemini-([\d.]+)/) || [])[1] || '0');
    const flash = nomes.filter((n) => /^gemini-[\d.]+-flash$/.test(n)).sort((a, b) => versao(b) - versao(a));
    const lite = nomes.filter((n) => /^gemini-[\d.]+-flash-lite$/.test(n)).sort((a, b) => versao(b) - versao(a));
    const apelidos = ['gemini-flash-latest', 'gemini-flash-lite-latest'].filter((n) => nomes.includes(n));
    modelosCandidatos = [...new Set([apelidos[0], ...flash, ...lite, apelidos[1]].filter(Boolean))].slice(0, 4);
    if (!modelosCandidatos.length) throw new Error('nenhum modelo "flash" disponível pra essa chave');
    console.log(`🧠 IA: modelos ${modelosCandidatos.join(', ')}`);
    return modelosCandidatos;
}

// Tira números e marcações antes de mandar pra IA
function limparTexto(texto) {
    return String(texto || '')
        .replace(/@\d{5,}/g, '@alguém')
        .replace(/\+?\d[\d\s().-]{8,}\d/g, '[número]')
        .slice(0, 600);
}

function hojeBrasil() {
    return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
}

// ---------- Groq (grátis, rápido) ----------
// Chave: crie em https://console.groq.com/keys e cole SOZINHA no arquivo "chave-groq.txt".
// IAs que falam "do jeito da OpenAI" (mesmo formato): Cerebras, Mistral e Groq.
// Cada uma tem sua lista de modelos preferidos; o bot usa os que existirem na sua conta.
function provedorCompativel(nome, arquivo, base, preferidos, urlModelos = `${base}/models`) {
    let modelos = null;
    return {
        nome,
        lerChave() {
            try { return fs.readFileSync(path.join(__dirname, arquivo), 'utf8').trim() || null; } catch { return null; }
        },
        esquecer() { modelos = null; },
        async listar(chave) {
            if (modelos) return modelos;
            if (!urlModelos) return (modelos = preferidos); // lista fixa (sem perguntar pro site)
            const r = await fetch(urlModelos, {
                headers: { Authorization: `Bearer ${chave}` },
                signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
            });
            if (!r.ok) throw new Error(`listar modelos: HTTP ${r.status}`);
            const lista = await r.json();
            const ids = (Array.isArray(lista) ? lista : lista.data || []).filter((m) => m.active !== false).map((m) => m.id);
            const escolhidos = [];
            for (const padrao of preferidos) {
                const achou = ids.find((id) => padrao.test(id) && !escolhidos.includes(id));
                if (achou) escolhidos.push(achou);
            }
            if (!escolhidos.length) throw new Error('nenhum modelo conhecido disponível');
            modelos = escolhidos.slice(0, 4);
            console.log(`🧠 IA (${nome}): modelos ${modelos.join(', ')}`);
            return modelos;
        },
        // Devolve { texto } ou { status, espera } (erro HTTP)
        async chamar(chave, modelo, pedido) {
            const pensa = /gpt-oss|qwen3/.test(modelo); // modelos que "pensam" antes: precisam de mais espaço
            const corpo = {
                model: modelo,
                messages: [{ role: 'system', content: personalidade() }, { role: 'user', content: pedido }],
                max_tokens: pensa ? 1000 : 300,
                temperature: 0.9,
            };
            if (/gpt-oss/.test(modelo)) corpo.reasoning_effort = 'low';
            const r = await fetch(`${base}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
                body: JSON.stringify(corpo),
                signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
            });
            if (!r.ok) return { status: r.status, espera: Number(r.headers.get('retry-after')) || 0 };
            const dados = await r.json();
            let texto = String(((((dados.choices || [])[0] || {}).message || {}).content) || '');
            texto = texto.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<\|[^|>]*\|>[\s\S]*$/, '').replace(/\uFFFD/g, '').replace(/^\s*\[[^\]]*\]\s*$/gm, '').trim(); // alguns modelos mandam o "pensamento" junto
            return { texto };
        },
    };
}

const CEREBRAS = provedorCompativel('Cerebras', 'chave-cerebras.txt', 'https://api.cerebras.ai/v1',
    [/gpt-oss-120b/, /qwen-3-235b.*instruct/, /llama-3\.3-70b/, /llama-4-maverick/, /llama-4-scout/, /qwen-3-32b/, /llama3\.1-8b/]);
const MISTRAL = provedorCompativel('Mistral', 'chave-mistral.txt', 'https://api.mistral.ai/v1',
    [/^mistral-medium-latest$/, /^mistral-small-latest$/, /^open-mistral-nemo$/, /^ministral-8b-latest$/]);
const GROQ = provedorCompativel('Groq', 'chave-groq.txt', 'https://api.groq.com/openai/v1',
    [/llama-3\.3-70b-versatile/, /llama-4-maverick/, /kimi-k2/, /llama-4-scout/, /gpt-oss-120b/, /qwen3/]); // os pequenos (gpt-oss-20b, llama 8b) falavam coisa sem sentido

// ---------- Gemini (reserva) ----------
async function chamarGemini(chave, modelo, pedido) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: personalidade() }] },
            contents: [{ role: 'user', parts: [{ text: pedido }] }],
            generationConfig: { maxOutputTokens: 300, temperature: 0.9 },
        }),
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    if (!r.ok) return { status: r.status, espera: Number(r.headers.get('retry-after')) || 0 };
    const dados = await r.json();
    return { texto: ((((dados.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('').trim() };
}

// Tenta até 2 modelos de um serviço. Devolve o texto ou null.
async function tentarServico(servico, chave, pedido) {
    const { nome } = servico;
    const todos = await servico.listar(chave);
    let fila = todos.filter((m) => (castigo.get(m) || 0) < Date.now());
    if (!fila.length) return null; // todos os modelos desse serviço estão no limite: nem tenta (não perde tempo)
    if (fila.includes(ultimoQueFuncionou)) fila = [ultimoQueFuncionou, ...fila.filter((m) => m !== ultimoQueFuncionou)];
    for (const modelo of fila.slice(0, 3)) {
        let r;
        try {
            r = await servico.chamar(chave, modelo, pedido);
        } catch (erro) {
            // demorou demais ou caiu a conexão: deixa esse modelo de castigo e tenta o próximo
            castigo.set(modelo, Date.now() + MINUTOS_DE_CASTIGO * 60000);
            console.log(`🧠 IA (${nome}): ${modelo} falhou (${/timeout|abort/i.test(String(erro && erro.message)) ? 'demorou demais' : String((erro && erro.message) || erro).split('\n')[0].slice(0, 80)}), tentando outro...`);
            continue;
        }
        if (r.texto) { ultimoQueFuncionou = modelo; return r.texto; }
        if (r.texto === '') return null; // resposta vazia/bloqueada: não insiste
        // 429 = limite. O site diz quanto tempo esperar (retry-after); se acabou o limite do dia, fica fora até liberar
        if ([429, 500, 502, 503].includes(r.status)) castigo.set(modelo, Date.now() + Math.max(MINUTOS_DE_CASTIGO * 60, r.espera || 0) * 1000);
        if (r.status === 404) servico.esquecer();
        // 401/402/403 = chave errada ou conta sem plano pra API: não adianta insistir, deixa 6 horas de lado
        if ([401, 402, 403].includes(r.status)) { for (const m of todos) castigo.set(m, Date.now() + 6 * 3600000); console.log(`🧠 IA (${nome}): a conta não deixa usar a API (HTTP ${r.status}), pulando por 6 horas`); return null; }
        console.log(`🧠 IA (${nome}): ${modelo} deu HTTP ${r.status}${[404, 429, 500, 502, 503].includes(r.status) ? ', tentando outro...' : ''}`);
        if (![404, 429, 500, 502, 503].includes(r.status)) return null;
    }
    return null;
}

const GEMINI = { nome: 'Gemini', lerChave, listar: listarModelos, chamar: chamarGemini, esquecer() { modelosCandidatos = null; } };
const SERVICOS = [CEREBRAS, GROQ, MISTRAL, GEMINI]; // ordem em que o bot tenta

// ---- Memória da conversa (só na RAM) ----
const conversas = new Map(); // grupo → [{ nome, texto, quando }]
function primeiroNome(msg) {
    if (msg.fromMe) return 'Godobertho (você)';
    const n = String((msg._data && msg._data.notifyName) || '').trim().split(/\s+/)[0];
    return (n || 'alguém').replace(/[^\p{L}\p{N}_.-]/gu, '').slice(0, 20) || 'alguém';
}
// Chamado pelo index.js em TODA mensagem: guarda as de texto dos grupos
function lembrarMensagem(msg) {
    if (!MENSAGENS_DE_CONTEXTO) return;
    const grupo = msg.fromMe ? msg.to : msg.from;
    if (!grupo || !grupo.endsWith('@g.us') || msg.type !== 'chat') return;
    const texto = String(msg.body || '').trim();
    if (!texto || texto.startsWith('!')) return;
    const lista = conversas.get(grupo) || [];
    lista.push({ nome: primeiroNome(msg), texto: limparTexto(texto).slice(0, 250), quando: Date.now() });
    while (lista.length > MENSAGENS_DE_CONTEXTO) lista.shift();
    conversas.set(grupo, lista);
}
function contextoDoGrupo(grupo, textoAtual) {
    const limite = Date.now() - MINUTOS_DE_CONTEXTO * 60000;
    const lista = (conversas.get(grupo) || []).filter((m) => m.quando >= limite);
    const atual = limparTexto(textoAtual).slice(0, 250);
    if (lista.length && lista[lista.length - 1].texto === atual) lista.pop(); // a mensagem que chamou o bot vai separada
    if (!lista.length) return '';
    return 'Conversa recente do grupo (da mais antiga pra mais nova), só pra você entender o assunto:\n'
        + lista.map((m) => `${m.nome}: ${m.texto}`).join('\n') + '\n\n';
}

// Devolve o texto da resposta, ou null (aí o bot usa as frases prontas)
// modo 'comentario': ninguém chamou o bot, ele comenta do nada a mensagem de alguém (vira áudio)
async function responderComIa(grupo, texto, textoDoBotRespondido = null, modo = 'resposta', nome = 'alguém') {
    if (!LIGADO) return null;
    const comChave = SERVICOS.map((s) => [s, s.lerChave()]).filter(([, chave]) => chave);
    if (!comChave.length) {
        if (!avisouSemChave) { avisouSemChave = true; console.log('🧠 IA desligada: nenhum arquivo de chave (veja o começo do ia.js)'); }
        return null;
    }
    const agora = Date.now();
    if (agora - (ultimaPorGrupo.get(grupo) || 0) < SEGUNDOS_POR_GRUPO * 1000) return null;
    if (contagemDoDia.dia !== hojeBrasil()) contagemDoDia = { dia: hojeBrasil(), total: 0 };
    if (contagemDoDia.total >= MAXIMO_POR_DIA) return null;
    ultimaPorGrupo.set(grupo, agora);
    contagemDoDia.total++;

    const pedido = contextoDoGrupo(grupo, texto) + (modo === 'comentario'
        ? `Ninguém te chamou, mas ${nome} mandou isso no grupo: "${limparTexto(texto)}"\nSe intrometa do nada com um comentário zoeiro bem curto (vai virar áudio, então escreva como se estivesse falando, sem emojis).`
        : textoDoBotRespondido
        ? `Você (Godobertho) tinha mandado: "${limparTexto(textoDoBotRespondido).slice(0, 300)}"\n${nome} respondeu: "${limparTexto(texto)}"`
        : `${nome} te marcou no grupo e disse: "${limparTexto(texto)}"`)
        + '\nResponda só a essa última mensagem, usando a conversa como contexto quando fizer sentido.';
    for (const [servico, chave] of comChave) {
        const { nome } = servico;
        try {
            const resposta = await tentarServico(servico, chave, pedido);
            if (resposta) {
                console.log(`🧠 IA (${nome}) respondeu no grupo ${grupo} (${contagemDoDia.total} hoje)`);
                return resposta.replace(/@\d+/g, '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu, '').replace(/[ \t]{2,}/g, ' ').split(/\n+/).map((l) => l.trim()).filter(Boolean).slice(0, 3).join('\n').slice(0, TAMANHO_MAXIMO_RESPOSTA);
            }
        } catch (erro) {
            console.error(`🧠 IA (${nome}) falhou: ${String(erro.message || erro).split('\n')[0]}`);
        }
    }
    console.log('🧠 IA não respondeu, usando frase pronta');
    return null;
}

module.exports = { responderComIa, lembrarMensagem, primeiroNome };
