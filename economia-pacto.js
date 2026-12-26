// ============================================================
//  PACTO COM O DIABO 😈 e BARGANHA COM A MORTE 💀
//  (pra quem está afundado em dívida)
//
//  1) !diabo  → quem deve muito pode vender a alma. O Diabo propõe um
//     enigma (o Julgamento). Acertou: a dívida some, mas ele cobra um preço
//     (fica uns dias no inferno OU fica com a Marca do Diabo).
//     Errou: o Diabo te mata (a dívida morre junto).
//  2) !morte  → quem morreu pro Diabo pode desafiar a Morte num jogo que
//     ELA escolhe. Ganhou: volta à vida. Perdeu: continua morto e só pode
//     desafiar de novo daqui a 24h (ou o dono usa o !reviver).
//
//  Os enigmas são inventados na hora pelo bot: não dá pra pesquisar a resposta.
// ============================================================

let api = null;
function iniciar(funcoes) { api = funcoes; }

const H = 3600000;
const DIVIDA_MINIMA = 10000;            // só quem deve isso ou mais pode negociar com o Diabo
const MINUTOS_PRA_RESPONDER = 10;
const HORAS_PRA_DESAFIAR_A_MORTE_DE_NOVO = 24;
const HORAS_NO_INFERNO = 48;            // castigo 1 do pacto
const DIAS_DE_MARCA = 3;                // castigo 2 do pacto
const PARTE_DO_DIABO = 0.2;             // com a Marca, o Diabo leva 20% de tudo que você ganha
const PARA_SEMPRE = 100 * 365 * 24 * H;

const agora = () => Date.now();
const sortearDe = (lista) => lista[Math.floor(Math.random() * lista.length)];
const embaralhar = (lista) => [...lista].sort(() => Math.random() - 0.5);
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

const dividaTotal = (c) => ((c.divida && c.divida.valor) || 0) + Math.max(0, -api.total(c));
const condenado = (c) => !!c.condenado;

// ---------- O JULGAMENTO (enigma de quem mente) ----------
const NOMES_ALMAS = ['Joana', 'Caio', 'Bia', 'Davi', 'Ênio', 'Lara', 'Otto', 'Rita', 'Téo', 'Vera', 'Gael', 'Nina', 'Rui', 'Iara', 'Bento', 'Duda', 'Lia', 'Hugo'];

// Uma fala e se ela é verdade, dado quem é o culpado (g) e quem mente (L)
function verdade(f, g, L) {
    if (f.tipo === 'eu') return (g === f.i) !== f.neg;
    if (f.tipo === 'foi') return (g === f.x) !== f.neg;
    if (f.tipo === 'ou') return g === f.x || g === f.y;
    if (f.tipo === 'mente') return L.has(f.x);
    return !L.has(f.x); // 'verdade'
}
function falaAleatoria(i, n) {
    const outros = [...Array(n).keys()].filter((k) => k !== i);
    const [x, y] = embaralhar(outros);
    return sortearDe([
        { tipo: 'eu', i, neg: true }, { tipo: 'eu', i, neg: false },
        { tipo: 'foi', x, neg: false }, { tipo: 'foi', x, neg: true }, { tipo: 'foi', x, neg: true },
        { tipo: 'ou', x, y }, { tipo: 'mente', x }, { tipo: 'mente', x }, { tipo: 'verdade', x },
    ]);
}
function textoFala(f, nomes) {
    if (f.tipo === 'eu') return f.neg ? 'Não fui eu.' : 'Fui eu!';
    if (f.tipo === 'foi') return f.neg ? `Não foi ${nomes[f.x]}.` : `Foi ${nomes[f.x]}.`;
    if (f.tipo === 'ou') return `Foi ${nomes[f.x]} ou ${nomes[f.y]}.`;
    if (f.tipo === 'mente') return `${nomes[f.x]} está mentindo.`;
    return `${nomes[f.x]} fala a verdade.`;
}
function combinacoes(n, k) {
    const out = [];
    const rec = (ini, atual) => {
        if (atual.length === k) { out.push(new Set(atual)); return; }
        for (let a = ini; a < n; a++) rec(a + 1, [...atual, a]);
    };
    rec(0, []);
    return out;
}
// Gera um julgamento com UMA resposta só
function gerarJulgamento(n, mentirosos) {
    const conjuntos = combinacoes(n, mentirosos);
    for (let tentativa = 0; tentativa < 5000; tentativa++) {
        const nomes = embaralhar(NOMES_ALMAS).slice(0, n);
        const culpado = Math.floor(Math.random() * n);
        const L = conjuntos[Math.floor(Math.random() * conjuntos.length)];
        const falas = [];
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 60; k++) {
                const f = falaAleatoria(i, n);
                if (verdade(f, culpado, L) === !L.has(i)) { falas.push(f); break; }
            }
        }
        if (falas.length < n) continue;
        const possiveis = new Set();
        for (let g = 0; g < n; g++) {
            if (conjuntos.some((M) => falas.every((f, i) => verdade(f, g, M) === !M.has(i)))) possiveis.add(g);
        }
        if (possiveis.size === 1 && possiveis.has(culpado)) return { nomes, falas: falas.map((f) => textoFala(f, nomes)), culpado };
    }
    return null;
}
function textoJulgamento(j, quem, mentirosos) {
    return `${j.nomes.length} almas foram trazidas. *Uma* delas roubou ${quem}. *${mentirosos} delas sempre mentem*, as outras sempre falam a verdade:\n\n` +
        j.nomes.map((nome, i) => `👻 *${nome}:* "${j.falas[i]}"`).join('\n');
}

// ---------- AS VELAS (jogo contra a Morte) ----------
// Tem N velas acesas. Cada um apaga algumas por vez (as quantidades permitidas mudam).
// Quem apagar a ÚLTIMA vela, morre.
function tabelaVelas(n, permitidas) {
    const ganha = [true]; // 0 velas na sua vez = o outro apagou a última = você ganhou
    for (let k = 1; k <= n; k++) ganha[k] = permitidas.some((p) => p <= k && !ganha[k - p]);
    return ganha;
}
function gerarVelas() {
    const opcoes = [[1, 2, 3], [1, 3, 4], [1, 2, 4], [1, 2, 5], [1, 4, 5], [1, 3, 5]];
    for (;;) {
        const permitidas = sortearDe(opcoes);
        const velas = 15 + Math.floor(Math.random() * 11);
        if (tabelaVelas(velas, permitidas)[velas]) return { velas, permitidas }; // dá pra ganhar jogando perfeito
    }
}
function jogadaDaMorte(velas, permitidas) {
    const ganha = tabelaVelas(velas, permitidas);
    const boas = permitidas.filter((p) => p <= velas && !ganha[velas - p]);
    if (boas.length) return sortearDe(boas);
    return Math.min(...permitidas.filter((p) => p <= velas));
}
const textoVelas = (v) => `🕯️ *${v.velas}* vela${v.velas > 1 ? 's' : ''} acesa${v.velas > 1 ? 's' : ''}: ${'🕯️'.repeat(Math.min(v.velas, 30))}\n` +
    `Pode apagar: *${v.permitidas.join(', ')}* · Ex.: *!morte ${v.permitidas[0]}*`;

// ---------- Castigos e efeitos ----------
// Usado pelo economia-extras (ganhar): o Diabo pega a parte dele
function parteDoDiabo(c, valor) {
    if (!c.marcaDiaboAte || agora() > c.marcaDiaboAte || valor <= 0) return 0;
    return Math.round(valor * PARTE_DO_DIABO);
}
function zerarDividas(c) {
    delete c.divida;
    if (api.total(c) < 0) { c.saldo = 0; c.banco = 0; }
    if (c.saldo < 0) { c.banco += c.saldo; c.saldo = 0; }
}
function matar(c) {
    zerarDividas(c);
    c.saldo = 0;
    c.banco = 0;
    c.bloqueadoAte = agora() + PARA_SEMPRE;
    c.motivoBloqueio = '🔥 O Diabo levou sua alma. Você está *morto*. A única saída: *!morte*';
    c.condenado = { podeDesafiarEm: agora() };
}
// O dono usou o !reviver: limpa tudo do pacto
function perdoar(c) {
    delete c.condenado;
    delete c.puzzle;
}

// ---------- Comandos ----------
const COMANDOS = ['!diabo', '!pacto', '!morte'];

async function executar(msg, c, comando, resto) {
    const arg = (resto[0] || '').toLowerCase();
    if (comando === '!morte') return morte(msg, c, resto);
    return diabo(msg, c, arg, resto);
}

function diabo(msg, c, arg, resto) {
    if (condenado(c)) return msg.reply('🔥 Sua alma já é do Diabo. Agora só a *!morte* pode te ajudar...');
    const p = c.puzzle;
    // Respondendo o enigma: "!diabo Joana"
    if (p && p.jogo === 'julgamento' && p.de === 'diabo') {
        if (agora() > p.ate) {
            delete c.puzzle;
            matar(c);
            api.salvar();
            return msg.reply('⌛ *O TEMPO ACABOU.*\n😈 "Eu não gosto de esperar." O Diabo levou sua alma.\n💀 Você morreu (a dívida morreu junto). Única saída: *!morte*');
        }
        if (!arg) return msg.reply(`😈 Diga o nome do culpado: *!diabo Nome*\n\n${textoJulgamento(p, 'a coroa do Diabo', p.mentirosos)}`);
        const escolhido = p.nomes.findIndex((n) => normalizar(n) === normalizar(resto.join(' ')));
        if (escolhido < 0) return msg.reply(`😈 Não tem ninguém com esse nome aqui. As almas são: ${p.nomes.join(', ')}`);
        delete c.puzzle;
        if (escolhido !== p.culpado) {
            matar(c);
            api.salvar();
            return msg.reply(`❌ *ERRADO.* Quem roubou foi *${p.nomes[p.culpado]}*.\n\n😈 "Uma alma a mais pra minha coleção..."\n💀 *O DIABO TE MATOU.* A dívida morreu junto com você.\n\n☠️ Sua única chance agora: desafiar a *!morte*.`);
        }
        zerarDividas(c);
        const castigo = Math.random() < 0.5 ? 'inferno' : 'marca';
        if (castigo === 'inferno') {
            c.bloqueadoAte = agora() + HORAS_NO_INFERNO * H;
            c.motivoBloqueio = '🔥 Você está *no inferno* pagando o pacto com o Diabo';
        } else {
            c.marcaDiaboAte = agora() + DIAS_DE_MARCA * 24 * H;
        }
        api.salvar();
        return msg.reply(`✅ *ACERTOU!* Foi *${p.nomes[p.culpado]}*.\n\n😈 "Hmpf... trato é trato." *Sua dívida foi perdoada!* 📜🔥\n\n` +
            (castigo === 'inferno'
                ? `Mas o preço da alma é alto: você vai passar *${HORAS_NO_INFERNO}h no inferno* (sem trabalhar, sem apostar, sem nada). 🔥`
                : `Mas agora você tem a *Marca do Diabo* 😈 por *${DIAS_DE_MARCA} dias*: ele fica com *${PARTE_DO_DIABO * 100}%* de tudo que você ganhar.`));
    }
    // Começando o pacto
    const bloqueado = api.bloqueio(c);
    if (bloqueado) return msg.reply(`😈 "Volta quando puder andar..." ${bloqueado}`);
    const deve = dividaTotal(c);
    if (deve < DIVIDA_MINIMA) {
        return msg.reply(`😈 *O Diabo riu da sua cara.*\n"Você só me procura com uma dívida de verdade. Volta quando dever pelo menos ${api.dinheiro(DIVIDA_MINIMA)}."\n_Sua dívida: ${api.dinheiro(deve)}_`);
    }
    if (!/^(sim|aceito|vender)$/.test(arg)) {
        return msg.reply(
            '😈 *PACTO COM O DIABO*\n\n' +
            `"Vejo que você está devendo ${api.dinheiro(deve)}... Eu posso sumir com isso. Em troca da sua *alma*."\n\n` +
            '⚠️ *LEIA OS RISCOS:*\n' +
            `🧩 Ele te dá um enigma e você tem *1 chance* e *${MINUTOS_PRA_RESPONDER} minutos* pra acertar.\n` +
            `✅ *Acertou:* a dívida some. Mas ele cobra um preço: *${HORAS_NO_INFERNO}h no inferno* OU a *Marca do Diabo* (${DIAS_DE_MARCA} dias perdendo ${PARTE_DO_DIABO * 100}% do que ganhar).\n` +
            '❌ *Errou ou demorou:* *VOCÊ MORRE.* Perde todo o dinheiro e fica morto até vencer a *!morte* num jogo que ela escolher.\n' +
            `☠️ Perdeu pra Morte também? Fica morto e só pode desafiar de novo em *${HORAS_PRA_DESAFIAR_A_MORTE_DE_NOVO}h*.\n\n` +
            'Quer mesmo vender a alma? Mande *!diabo sim*',
        );
    }
    const j = gerarJulgamento(5, 2);
    if (!j) return msg.reply('😈 O Diabo está ocupado agora. Tenta de novo.');
    c.puzzle = { ...j, jogo: 'julgamento', de: 'diabo', mentirosos: 2, ate: agora() + MINUTOS_PRA_RESPONDER * 60000 };
    api.salvar();
    return msg.reply(
        '😈 *O JULGAMENTO DO DIABO*\n\n' +
        `${textoJulgamento(j, 'a coroa do Diabo', 2)}\n\n` +
        `🧩 Quem roubou? Responda com *!diabo Nome*\n⏳ Você tem *${MINUTOS_PRA_RESPONDER} minutos* e *1 chance*.`,
    );
}

function morte(msg, c, resto) {
    if (!condenado(c)) return msg.reply('💀 A Morte só conversa com quem já morreu pro Diabo. Você ainda está vivo... aproveita. 😶');
    const p = c.puzzle;
    if (p && p.de === 'morte') {
        if (agora() > p.ate) return perderPraMorte(msg, c, '⌛ *O TEMPO ACABOU.* A Morte não espera ninguém.');
        if (p.jogo === 'julgamento') {
            if (!resto.length) return msg.reply(`💀 Diga o nome: *!morte Nome*\n\n${textoJulgamento(p, 'a foice da Morte', p.mentirosos)}`);
            const escolhido = p.nomes.findIndex((n) => normalizar(n) === normalizar(resto.join(' ')));
            if (escolhido < 0) return msg.reply(`💀 Não tem ninguém com esse nome. As almas são: ${p.nomes.join(', ')}`);
            if (escolhido !== p.culpado) return perderPraMorte(msg, c, `❌ *ERRADO.* Quem roubou foi *${p.nomes[p.culpado]}*.`);
            return ganharDaMorte(msg, c, `✅ *ACERTOU!* Foi *${p.nomes[p.culpado]}*.`);
        }
        // Velas
        const n = parseInt(resto[0], 10);
        if (!p.permitidas.includes(n) || n > p.velas) return msg.reply(`💀 Jogada inválida.\n${textoVelas(p)}`);
        p.velas -= n;
        if (p.velas === 0) return perderPraMorte(msg, c, `🕯️ Você apagou *${n}*... e foi a *ÚLTIMA VELA*. 🌑`);
        const dela = jogadaDaMorte(p.velas, p.permitidas);
        p.velas -= dela;
        if (p.velas === 0) return ganharDaMorte(msg, c, `🕯️ Você apagou *${n}*. A Morte apagou *${dela}*... e foi a *ÚLTIMA VELA*! 🌑 Ela perdeu!`);
        api.salvar();
        return msg.reply(`🕯️ Você apagou *${n}*. 💀 A Morte apagou *${dela}*.\n\n${textoVelas(p)}`);
    }
    if (agora() < c.condenado.podeDesafiarEm) {
        return msg.reply(`💀 A Morte não quer te ver agora. Você pode desafiar ela de novo em *${api.tempoTexto(c.condenado.podeDesafiarEm - agora())}*.`);
    }
    if (!/^(sim|desafiar|aceito)$/i.test(resto[0] || '')) {
        return msg.reply(
            '💀 *BARGANHA COM A MORTE*\n\n"Você quer sua vida de volta? Então jogue comigo. *Eu* escolho o jogo."\n\n' +
            `⚠️ Ganhou: você *volta à vida* (sem dívida nenhuma).\n⚠️ Perdeu: continua morto e só pode tentar de novo em *${HORAS_PRA_DESAFIAR_A_MORTE_DE_NOVO}h*.\n\n` +
            'Mande *!morte sim* pra desafiar.',
        );
    }
    if (Math.random() < 0.5) {
        const v = gerarVelas();
        c.puzzle = { jogo: 'velas', de: 'morte', ...v, ate: agora() + 3 * MINUTOS_PRA_RESPONDER * 60000 };
        api.salvar();
        return msg.reply('💀 *A MORTE ESCOLHEU: AS VELAS* 🕯️\n\n"Cada vela é um ano da sua vida. A gente vai apagando, um de cada vez... você começa. Quem apagar a *última* vela, *morre*."\n\n' +
            `${textoVelas(v)}\n\n⏳ Você tem *${3 * MINUTOS_PRA_RESPONDER} minutos* pra terminar o jogo.`);
    }
    const j = gerarJulgamento(6, 2);
    c.puzzle = { ...j, jogo: 'julgamento', de: 'morte', mentirosos: 2, ate: agora() + MINUTOS_PRA_RESPONDER * 60000 };
    api.salvar();
    return msg.reply('💀 *A MORTE ESCOLHEU: O JULGAMENTO DAS ALMAS* ⚖️\n\n' +
        `${textoJulgamento(j, 'a foice da Morte', 2)}\n\n🧩 Quem roubou? *!morte Nome*\n⏳ *${MINUTOS_PRA_RESPONDER} minutos* e *1 chance*.`);
}

function ganharDaMorte(msg, c, texto) {
    perdoar(c);
    c.bloqueadoAte = 0;
    api.salvar();
    return msg.reply(`${texto}\n\n💀 "...Você é mais esperto do que parece. Vai. Antes que eu mude de ideia."\n✨ *VOCÊ VOLTOU À VIDA!* Sem dívida nenhuma. Não faça besteira de novo.`);
}
function perderPraMorte(msg, c, texto) {
    delete c.puzzle;
    c.condenado.podeDesafiarEm = agora() + HORAS_PRA_DESAFIAR_A_MORTE_DE_NOVO * H;
    api.salvar();
    return msg.reply(`${texto}\n\n💀 "Mais uma alma pra mim."\n⚰️ Você continua *morto*. Pode desafiar a Morte de novo em *${HORAS_PRA_DESAFIAR_A_MORTE_DE_NOVO}h*.`);
}

module.exports = { iniciar, executar, COMANDOS, parteDoDiabo, perdoar, gerarJulgamento, gerarVelas, tabelaVelas, jogadaDaMorte };
