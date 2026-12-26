// ============================================================
//  ECONOMIA: parte nova (sugestões da galera)
//
//  ⭐ Nível e experiência (XP): toda atividade dá XP; cada nível dá
//     1 ponto de habilidade (!habilidades / !aprender)
//  💼 Empregos (!empregos / !emprego nome): mudam o salário do !trabalhar
//     e dão um bônus especial
//  🏦 Assalto a banco com puzzle (!assalto): sozinho ou em bando,
//     precisa de itens do !mercado assalto (máscara, C4, notebook...)
//  🎰 Cassino: roleta, campo minado, dados e foguete
//  🤠 Duelo valendo dinheiro (!x1 @pessoa 500)
//  🎯 Recompensa pela cabeça de alguém (!recompensa @pessoa 5000)
//  📈 Renda passiva: negócios (!negocios / !investir / !coletar)
//  📸 OnlyFans (!onlyfans / !postar) e 🎣 pesca (!pescar)
//  🕴️ Agiota: limite que cresce se você paga em dia, !negociar e !servico
//
//  PRA ECONOMIA NÃO QUEBRAR (todo mundo bilionário):
//   - 🦁 Imposto (o "Leão") sobre o que você GANHA trabalhando/roubando/
//     investindo: 0% até R$ 50 mil, 5% até 200 mil, 15% até 1 milhão,
//     20% acima disso também (era 35%, #295). O dono pode isentar alguém com !isentar.
//   - Itens de assalto são gastos (C4, carro, suborno) ou perdidos se a
//     polícia pegar (máscara).
//   - Cursos dos empregos, taxa do duelo (5%), taxa da recompensa (10%)
//     e a vantagem da casa no cassino tiram dinheiro do jogo.
//   - Negócios só acumulam até 12h: tem que vir coletar.
// ============================================================

let api; // funções do economia.js (conta, salvar, dinheiro...). Chega pelo iniciar().
function iniciar(funcoes) {
    api = funcoes;
    // Assaltos que estavam acontecendo quando o bot desligou: a memória se perdeu,
    // então eles viram "interrompidos" (o grupo recebe tudo de volta no próximo comando)
    const andamento = api.dados.assaltosEmAndamento || {};
    if (Object.keys(andamento).length) {
        api.dados.assaltosInterrompidos = { ...(api.dados.assaltosInterrompidos || {}), ...andamento };
        api.dados.assaltosEmAndamento = {};
        api.salvar();
    }
}

// Devolve a espera e os itens gastos de um assalto que o bot "esqueceu" ao reiniciar.
// Devolve o texto pro grupo (ou null se não tinha nada).
function devolverAssaltoInterrompido(grupo) {
    const r = (api.dados.assaltosInterrompidos || {})[grupo];
    if (!r) return null;
    delete api.dados.assaltosInterrompidos[grupo];
    for (const id of r.membros) {
        const c = api.conta(grupo, id);
        if (c.ultimo) delete c.ultimo['assalto_' + r.alvo];
    }
    const lider = api.conta(grupo, r.lider);
    for (const item of r.gastos || []) mudarItem(lider, item, 1);
    api.salvar();
    const a = ALVOS[r.alvo] || { nome: 'banco', artigo: 'ao' };
    return `🔄 O bot reiniciou no meio do assalto ${a.artigo} *${a.nome}*, então ele foi cancelado.\n` +
        `Ninguém perdeu nada: a espera foi zerada${(r.gastos || []).length ? ' e os itens gastos voltaram pro líder' : ''}. Podem tentar de novo com *!assalto*! 🎭`;
}

// Guarda (no arquivo) que tem um assalto rolando, pra conseguir devolver tudo se o bot reiniciar
function marcarAssaltoEmAndamento(e, gastos) {
    api.dados.assaltosEmAndamento = api.dados.assaltosEmAndamento || {};
    api.dados.assaltosEmAndamento[e.grupo] = { alvo: e.alvo, lider: e.lider, membros: e.membros, gastos, quando: Date.now() };
}
function desmarcarAssalto(grupo) {
    if (api.dados.assaltosEmAndamento) delete api.dados.assaltosEmAndamento[grupo];
}

const agora = () => Date.now();
const H = 3600000;
const MIN = 60000;

// ---------- Imposto (o Leão) ----------
function taxaDoLeao(c) {
    if (c.isentoLeao || tem(c, 'illuminati')) return 0; // o dono deu isenção (!isentar) ou é Illuminati 👁️
    const meia = tem(c, 'astronauta') ? 0.5 : 1; // 🚀 astronauta paga metade
    return faixaDoLeao(c) * meia;
}
function faixaDoLeao(c) {
    const t = api.total(c);
    if (t >= 1000000) return 0.2; // era 35%, baixou pra 20% (#295)
    if (t >= 200000) return 0.15; // era 20%
    if (t >= 50000) return 0.05; // era 10%
    return 0;
}

// Dá dinheiro na carteira já descontando o imposto. Devolve o texto do Leão ('' se não teve).
function ganhar(c, valor) {
    // #192: quem escolheu "!destino suica" manda o que ganha direto pra Suíça (sem Leão, mas com laranja e PF)
    if (c.destinoSuica && valor > 0) return require('./economia-luxo').ganharNaSuica(c, valor);
    const taxa = taxaDoLeao(c);
    const leao = Math.round(valor * taxa);
    const diabo = require('./economia-pacto').parteDoDiabo(c, valor - leao); // Marca do Diabo: ele leva 20%
    c.saldo += valor - leao - diabo;
    return (leao > 0 ? `\n🦁 _O Leão levou ${api.dinheiro(leao)} de imposto (${Math.round(taxa * 100)}%)_` : '') +
        (diabo > 0 ? `\n😈 _O Diabo levou ${api.dinheiro(diabo)} (Marca do Diabo)_` : '');
}

// ---------- Nível e XP ----------
// Nível n precisa de 10×(n−1)² de XP: nv 2 = 10 XP, nv 3 = 40, nv 5 = 160, nv 10 = 810
const nivelDe = (c) => 1 + Math.floor(Math.sqrt((c.xp || 0) / 10));
const xpDoNivel = (n) => 10 * (n - 1) ** 2;

const XP = { trabalhar: 2, crime: 3, contrabando: 5, prostituir: 3, mendigar: 1, reciclar: 1, cantar: 1, uber: 2, streamar: 2, freela: 3, postar: 2, pescar: 1, lojinha: 2, loterica: 6, banco: 12, carroforte: 18, suico: 30, central: 25, cassino: 40, moeda: 50, reserva: 120, espanha: 50, servico: 2 };

// Conserta contas que perderam o XP (bug do Banco da Espanha, dez/2026): o XP volta pelo
// menos pro nível que a pessoa já tinha (dá pra saber pelos pontos de habilidade que ela gastou)
function consertarXp(c) {
    if (!Number.isFinite(c.xp)) c.xp = 0;
    const gastos = Object.values(c.habilidades || {}).reduce((s, n) => s + n, 0);
    const minimo = 10 * gastos ** 2; // XP do nível (gastos + 1)
    if (c.xp < minimo) c.xp = minimo;
}

function ganharXp(c, quanto) {
    consertarXp(c);
    const antes = nivelDe(c);
    c.xp += Number(quanto) || 0; // nunca soma "nada" (isso zerava o XP)
    const depois = nivelDe(c);
    if (depois <= antes) return '';
    return `\n\n⭐ *SUBIU PRO NÍVEL ${depois}!* Ganhou ${depois - antes} ponto de habilidade: *!habilidades*`;
}

// ---------- Habilidades (árvore) ----------
const HABILIDADES = {
    trabalho: { nome: 'Workaholic', emoji: '💪', texto: '+15% de salário no !trabalhar' },
    agil: { nome: 'Agilidade', emoji: '⚡', texto: '-10% de espera em todas as atividades (trabalhar, crime, bicos, postar, pescar...)' },
    ladrao: { nome: 'Mão Leve', emoji: '🦹', texto: '+5% de chance no !crime e no !roubar' },
    blindado: { nome: 'Casca Grossa', emoji: '🛡️', texto: 'ladrões têm -5% de chance e levam 15% menos de você' },
    hacker: { nome: 'Hacker', emoji: '🧠', texto: '+1 tentativa no cofre dos assaltos' },
    carisma: { nome: 'Carisma', emoji: '💋', texto: '+15% no !prostituir, !postar, !cantar e !streamar' },
    investidor: { nome: 'Investidor', emoji: '📈', texto: '+15% na renda dos negócios' },
    atuacao: { nome: 'Atuação', emoji: '🎭', texto: '+8% de chance de passar nos testes do !atuar' },
};
const RANK_MAXIMO = 3;
const rank = (c, hab) => (c.habilidades && c.habilidades[hab]) || 0;
const pontosGastos = (c) => Object.values(c.habilidades || {}).reduce((s, n) => s + n, 0);
const pontosLivres = (c) => nivelDe(c) - 1 - pontosGastos(c);

// ---------- Empregos ----------
const EMPREGOS = {
    desempregado: { nome: 'Desempregado', emoji: '🛋️', nivel: 1, curso: 0, salario: [100, 250], bonus: 'nenhum (arranja um emprego!)' },
    entregador: { nome: 'Entregador', emoji: '🛵', nivel: 2, curso: 750, salario: [220, 420], bonus: '-15% de espera no !trabalhar' },
    seguranca: { nome: 'Segurança', emoji: '💂', nivel: 4, curso: 3000, salario: [300, 540], bonus: 'ladrões têm -10% de chance contra você' },
    ator: { nome: 'Ator/Atriz', emoji: '🎬', nivel: 5, curso: 4500, salario: [360, 660], bonus: '+10% nos testes do !atuar e libera novela, filme e Hollywood' },
    mecanico: { nome: 'Mecânico', emoji: '🔧', nivel: 6, curso: 6000, salario: [420, 720], bonus: 'C4 e carro de fuga 30% mais baratos' },
    programador: { nome: 'Programador', emoji: '💻', nivel: 8, curso: 11000, salario: [540, 960], bonus: '+1 tentativa no cofre dos assaltos' },
    advogado: { nome: 'Advogado', emoji: '⚖️', nivel: 10, curso: 19000, salario: [720, 1200], bonus: 'multas e tempo preso pela metade' },
    medico: { nome: 'Médico', emoji: '🩺', nivel: 12, curso: 26000, salario: [840, 1440], bonus: 'tempo no hospital/cemitério pela metade' },
    empresario: { nome: 'Empresário', emoji: '💼', nivel: 15, curso: 45000, salario: [1080, 1800], bonus: '+25% na renda dos negócios' },
    // #291: empregos de nível alto
    piloto: { nome: 'Piloto de avião', emoji: '✈️', nivel: 18, curso: 70000, salario: [1350, 2250], bonus: '-30% de espera no !trabalhar' },
    juiz: { nome: 'Juiz(a)', emoji: '👨‍⚖️', nivel: 20, curso: 100000, salario: [1500, 2600], bonus: 'multas e tempo preso pela metade e ladrões têm -10% contra você' },
    banqueiro: { nome: 'Banqueiro(a)', emoji: '🏦', nivel: 23, curso: 160000, salario: [1800, 3100], bonus: '+40% na renda dos negócios' },
    ceo: { nome: 'CEO de multinacional', emoji: '🦈', nivel: 26, curso: 280000, salario: [2300, 4000], bonus: '+60% na renda dos negócios' },
    magnata: { nome: 'Magnata do petróleo', emoji: '🛢️', nivel: 30, curso: 500000, salario: [3000, 5200], bonus: '+80% na renda dos negócios' },
    astronauta: { nome: 'Astronauta bilionário', emoji: '🚀', nivel: 35, curso: 900000, salario: [3800, 6500], bonus: 'paga só metade do imposto pro Leão' },
    illuminati: { nome: 'Membro dos Illuminati', emoji: '👁️', nivel: 40, curso: 2000000, salario: [5000, 9000], bonus: 'não paga imposto e ladrões têm -15% contra você' },
};
// Carreira de ator (!atuar) desligada por enquanto. Pra ligar de novo, troque false por true.
const ATUAR_LIGADO = true;
const escondido = (id) => !ATUAR_LIGADO && (id === 'ator' || id === 'atuacao');

const empregoDe = (c) => EMPREGOS[c.emprego] || EMPREGOS.desempregado;

// ---------- Cargos: quanto mais você trabalha NO MESMO emprego, mais sobe ----------
// A experiência de cada emprego fica guardada: se trocar e voltar, continua de onde parou.
const CARGOS = [
    { nome: 'Júnior', emoji: '🌱', trabalhos: 0, mult: 1 },
    { nome: 'Pleno', emoji: '📈', trabalhos: 15, mult: 1.35 },
    { nome: 'Sênior', emoji: '🎖️', trabalhos: 40, mult: 1.75 },
    { nome: 'Chefe', emoji: '👑', trabalhos: 80, mult: 2.2 },
];
const experienciaNoEmprego = (c) => ((c.experiencia || {})[c.emprego] || 0);
function cargoNoEmprego(c) {
    if (!EMPREGOS[c.emprego] || c.emprego === 'desempregado') return null;
    const n = experienciaNoEmprego(c);
    return [...CARGOS].reverse().find((k) => n >= k.trabalhos);
}
// Conta 1 trabalho no emprego atual; devolve o aviso de promoção (ou '')
function contarTrabalho(c) {
    if (!cargoNoEmprego(c)) return '';
    const antes = cargoNoEmprego(c);
    c.experiencia = c.experiencia || {};
    c.experiencia[c.emprego] = experienciaNoEmprego(c) + 1;
    const depois = cargoNoEmprego(c);
    if (depois === antes) return '';
    return `\n\n🎉 *PROMOÇÃO!* Agora você é ${empregoDe(c).emoji} *${empregoDe(c).nome} ${depois.nome}* ${depois.emoji}\n💰 Salário ×${String(depois.mult).replace('.', ',')}!`;
}
function textoCargo(c) {
    const k = cargoNoEmprego(c);
    if (!k) return '';
    const proximo = CARGOS[CARGOS.indexOf(k) + 1];
    return ` ${k.nome} ${k.emoji}` + (proximo ? ` _(${experienciaNoEmprego(c)}/${proximo.trabalhos} pra ${proximo.nome})_` : ' _(cargo máximo!)_');
}
// O bico (segundo emprego) dá só o BÔNUS do emprego, não o salário
const tem = (c, emprego) => c.emprego === emprego || c.bico === emprego;
const PRECO_BICO = 2; // o bico custa 2x o curso
const textoBico = (c) => (EMPREGOS[c.bico] ? ` + bico ${EMPREGOS[c.bico].emoji} ${EMPREGOS[c.bico].nome}` : '');

// ---------- Bônus usados pelo economia.js ----------
// Multiplica a espera (cooldown) de uma atividade
function fatorEspera(c, tipo) {
    let f = 1 - 0.1 * rank(c, 'agil');
    if (tipo === 'trabalhar' && tem(c, 'entregador')) f -= 0.15;
    if (tipo === 'trabalhar' && tem(c, 'piloto')) f -= 0.3;
    return Math.max(f, 0.4);
}
function bonusChance(c, tipo) {
    return ['crime', 'roubar', 'contrabando'].includes(tipo) ? 0.05 * rank(c, 'ladrao') : 0;
}
function salario(c) {
    const [min, max] = empregoDe(c).salario;
    const f = (1 + 0.15 * rank(c, 'trabalho')) * ((cargoNoEmprego(c) || { mult: 1 }).mult);
    return [Math.round(min * f), Math.round(max * f)];
}
const luxo = require('./economia-luxo'); // bens de luxo dão bônus (carro, casa, iate...)
function multGanho(c, tipo) {
    if (tipo === 'trabalhar') return 1 + luxo.bonusBens(c, 'salario'); // 🏎️ carro esportivo
    return ['prostituir', 'postar', 'cantar', 'streamar'].includes(tipo) ? 1 + 0.15 * rank(c, 'carisma') : 1;
}
// Multas pela metade pro advogado
const fatorMulta = (c) => (tem(c, 'advogado') || tem(c, 'juiz') ? 0.5 : 1);
// Proteção da vítima contra roubo: [chance a menos, fração a menos do que é levado]
const PROTECAO_MAXIMA = 0.2; // somando tudo (Blindado + Segurança + Cão de guarda), a vítima tira no máximo 20% da chance do ladrão
function protecaoRoubo(v) {
    return [Math.min(0.05 * rank(v, 'blindado') + (tem(v, 'seguranca') ? 0.1 : 0) + (tem(v, 'juiz') ? 0.1 : 0) + (tem(v, 'illuminati') ? 0.15 : 0) + (qtd(v, 'cachorro') ? 0.1 : 0) + luxo.bonusBens(v, 'protecao'), PROTECAO_MAXIMA), 0.15 * rank(v, 'blindado')];
}
// Pé de cabra: +15% no !roubar, gasta 1 por tentativa (devolve o bônus, ou 0 se não tinha)
const BONUS_PE_DE_CABRA = 0.15;
function usarPeDeCabra(c) {
    if (!qtd(c, 'pedecabra')) return 0;
    mudarItem(c, 'pedecabra', -1);
    return BONUS_PE_DE_CABRA;
}
// Hospital/cemitério pela metade pro médico
const fatorHospital = (c) => (tem(c, 'medico') ? 0.5 : 1);

function bloquear(c, horas, motivo) {
    c.bloqueadoAte = agora() + horas * H;
    c.motivoBloqueio = motivo;
}

// Linha extra no !saldo
function linhaPerfil(c) {
    consertarXp(c);
    const e = empregoDe(c);
    const n = nivelDe(c);
    const livres = pontosLivres(c);
    return `⭐ Nível *${n}* (${c.xp || 0}/${xpDoNivel(n + 1)} XP)${livres > 0 ? ` · *${livres} ponto(s)* pra gastar no *!habilidades*` : ''}\n` +
        `${e.emoji} Emprego: *${e.nome}*${textoCargo(c)}${textoBico(c)}` + (c.fama ? `\n⭐ Fama: *${c.fama}* (${tituloFama(c.fama)})` : '');
}

// ---------- Itens do mercado ----------
const ITENS = {
    mascara: { nome: 'Máscara', emoji: '🎭', preco: 500, texto: 'obrigatória em qualquer assalto (a polícia toma se te pegar)' },
    c4: { nome: 'C4', emoji: '💣', preco: 6000, texto: 'pra explodir o cofre do Banco Central (1) e do Banco da Espanha (2). Gasta', mecanico: true },
    notebook: { nome: 'Notebook hacker', emoji: '💻', preco: 20000, texto: 'mostra 1 número da senha do cofre; obrigatório no Banco Central e no da Espanha (não gasta)' },
    carro: { nome: 'Carro de fuga', emoji: '🚗', preco: 10000, texto: '+25% de chance de fugir da polícia; obrigatório no Banco da Espanha (gasta 1)', mecanico: true }, // #289: mais caro e mais forte
    vara: { nome: 'Vara de pesca', emoji: '🎣', preco: 300, texto: 'pra usar o !pescar (não gasta)' },
    varapro: { nome: 'Vara profissional', emoji: '🎏', preco: 8000, texto: 'pesca melhor: escolhe o melhor de 2 peixes e vende 50% mais caro (não gasta)' },
    suborno: { nome: 'Maleta de suborno', emoji: '💼', preco: 30000, texto: 'se a polícia pegar o bando, 60% de chance de ela "não ver nada" (gasta 1)' },
    // Úteis no dia a dia (*!usar nome*)
    kit: { nome: 'Kit médico', emoji: '🩹', preco: 2500, texto: '*!usar kit* sai do hospital ou do cemitério na hora' },
    habeas: { nome: 'Habeas corpus', emoji: '🗝️', preco: 5000, texto: '*!usar habeas* sai da cadeia na hora' },
    energetico: { nome: 'Energético', emoji: '⚡', preco: 600, texto: '*!usar energetico* zera a espera de trabalhar, crime, prostituir e dos bicos. Só 1 por dia (mais que isso = infarto 🫀)' },
    cachorro: { nome: 'Cão de guarda', emoji: '🐕', preco: 6000, texto: 'ladrões têm -10% de chance contra você (não gasta)' },
    pedecabra: { nome: 'Pé de cabra', emoji: '🔧', preco: 1200, texto: '+15% de chance no *!roubar* (gasta 1 por tentativa, sozinho)' },
};
const MAXIMO_ITEM = { notebook: 1, vara: 1, varapro: 1, cachorro: 1 };
const ITENS_ASSALTO = ['mascara', 'c4', 'notebook', 'carro', 'suborno'];
const ITENS_DIA_A_DIA = ['kit', 'habeas', 'energetico', 'cachorro', 'pedecabra', 'vara', 'varapro'];

// Itens que saíram do jogo: quem tinha recebe o dinheiro de volta no banco
const ITENS_REMOVIDOS = { furadeira: 2000, planta: 2500, estetoscopio: 5000, bloqueador: 4000, luvas: 800 };
function reembolsarItens(c) {
    if (!c.itens) return;
    let valor = 0;
    for (const [id, preco] of Object.entries(ITENS_REMOVIDOS)) {
        if (c.itens[id] === undefined) continue;
        valor += (c.itens[id] || 0) * preco;
        delete c.itens[id];
    }
    if (valor > 0) c.banco = (c.banco || 0) + valor;
}
const qtd = (c, item) => (c.itens && c.itens[item]) || 0;
function mudarItem(c, item, n) {
    c.itens = c.itens || {};
    c.itens[item] = Math.max(qtd(c, item) + n, 0);
}
const precoItem = (c, id) => Math.round(ITENS[id].preco * (ITENS[id].mecanico && tem(c, 'mecanico') ? 0.7 : 1));

function linhaItem(c, id) {
    return `${ITENS[id].emoji} *${ITENS[id].nome}*: ${api.dinheiro(precoItem(c, id))} · *!mercado ${id}*\n   _${ITENS[id].texto}_`;
}
// Mercado normal: só os itens do dia a dia (os de assalto ficam no *!mercado assalto*)
function textoMercado(c) {
    return '\n\n*🎒 Itens do dia a dia*\n' + ITENS_DIA_A_DIA.map((id) => linhaItem(c, id)).join('\n') +
        '\n\n🔫 Itens de assalto: *!mercado assalto*' +
        `\n\n🎒 Seus itens: ${textoItens(c)} _(*!itens*)_`;
}
function textoMercadoAssalto(c) {
    return '🔫 *MERCADO DO ASSALTO*\n\n' + ITENS_ASSALTO.map((id) => linhaItem(c, id)).join('\n') +
        '\n\n*O que cada assalto precisa:*\n' +
        Object.values(ALVOS).map((a) => `${a.emoji} ${a.nome}: ${Object.entries(a.itens).map(([i, n]) => `${ITENS[i].emoji} ${ITENS[i].nome}${n > 1 ? ` ×${n}` : ''}`).join(' + ')}`).join('\n') +
        '\n\n_🚗 Carro e 💼 suborno ajudam em qualquer assalto e valem de QUALQUER um do bando._' +
        `\n\n🎒 Seus itens: ${textoItens(c)}\n👛 Carteira: ${api.dinheiro(c.saldo)}`;
}
function textoItens(c) {
    const tem = Object.entries(ITENS).filter(([id]) => qtd(c, id) > 0).map(([id, it]) => `${it.emoji}${it.nome} ×${qtd(c, id)}`);
    return tem.length ? tem.join(', ') : 'nenhum';
}

function usarItem(msg, c, nome) {
    const id = { kit: 'kit', kitmedico: 'kit', habeas: 'habeas', habeascorpus: 'habeas', energetico: 'energetico', energia: 'energetico' }[nome];
    if (!id) return msg.reply('🎒 Dá pra usar: *!usar kit* (sai do hospital), *!usar habeas* (sai da cadeia), *!usar energetico* (zera as esperas)');
    const it = ITENS[id];
    if (!qtd(c, id)) return msg.reply(`${it.emoji} Você não tem ${it.nome}. Compre com *!mercado ${id}* (${api.dinheiro(precoItem(c, id))})`);
    const bloqueado = c.bloqueadoAte && agora() < c.bloqueadoAte;
    const motivo = c.motivoBloqueio || '';
    if (id === 'kit') {
        if (!bloqueado || !/hospital|morto/i.test(motivo)) return msg.reply('🩹 Você não está no hospital nem no cemitério!');
        delete c.bloqueadoAte;
    } else if (id === 'habeas') {
        if (!bloqueado || !/preso/i.test(motivo)) return msg.reply('🗝️ Você não está preso!');
        delete c.bloqueadoAte;
    } else {
        if (bloqueado) return msg.reply(`⚡ Não dá pra tomar energético agora. ${motivo}!`);
        // Só 1 energético a cada 24h. Tomou outro antes disso? O coração não aguenta 💔
        const HORAS_ENTRE_ENERGETICOS = 24;
        if (c.ultimoEnergetico && agora() - c.ultimoEnergetico < HORAS_ENTRE_ENERGETICOS * H) {
            mudarItem(c, id, -1);
            bloquear(c, 2, '🫀 Você está no *hospital* depois de um INFARTO de energético');
            api.salvar();
            return msg.reply('🫀💥 *INFARTO!* Você tomou energético demais e o coração pediu arrego.\n' +
                '🚑 Foi parar no hospital por *2h* e perdeu o energético.\n' +
                `_Só dá pra tomar 1 energético a cada ${HORAS_ENTRE_ENERGETICOS}h._`);
        }
        c.ultimoEnergetico = agora();
        c.ultimo = c.ultimo || {};
        for (const tipo of Object.keys(api.TRABALHOS)) delete c.ultimo[tipo];
    }
    mudarItem(c, id, -1);
    api.salvar();
    return msg.reply({
        kit: '🩹 Fez um curativo caprichado e saiu andando! Você está livre. 💪',
        habeas: '🗝️ O advogado chegou com o habeas corpus e você saiu pela porta da frente! 😎',
        energetico: '⚡ Tomou um energético e ficou ELÉTRICO! Trabalhar, crime, prostituir e os bicos estão liberados agora.\n_⚠️ Outro antes de 24h = infarto 🫀_',
    }[id]);
}

function comprarItem(msg, c, id) {
    const it = ITENS[id];
    const max = MAXIMO_ITEM[id] || 10;
    if (qtd(c, id) >= max) return msg.reply(`${it.emoji} Você já tem ${max === 1 ? 'um(a)' : max} ${it.nome}, não precisa de mais!`);
    const preco = precoItem(c, id);
    if (c.saldo < preco) return msg.reply(`💸 Custa ${api.dinheiro(preco)} e você tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    c.saldo -= preco;
    mudarItem(c, id, 1);
    api.salvar();
    return msg.reply(`${it.emoji} Comprou *${it.nome}*! (agora tem ${qtd(c, id)})\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- Empregos e habilidades (comandos) ----------
function verEmpregos(msg, c) {
    const atual = empregoDe(c);
    const linhas = Object.entries(EMPREGOS).filter(([id]) => id !== 'desempregado' && !escondido(id)).map(([id, e]) =>
        `${e.emoji} *${e.nome}*${c.emprego === id ? ' ✅' : ''}${c.bico === id ? ' 🔧bico' : ''} · nível ${e.nivel} · curso ${api.dinheiro(e.curso)}\n` +
        `   salário ${api.dinheiro(e.salario[0])}–${e.salario[1].toLocaleString('pt-BR')} · _${e.bonus}_`);
    return msg.reply(
        `💼 *EMPREGOS*\nSeu emprego: ${atual.emoji} *${atual.nome}*${textoCargo(c)}${textoBico(c)} · você está no nível *${nivelDe(c)}*\n\n${linhas.join('\n')}\n\n` +
        '📈 *Cargos:* trabalhando no mesmo emprego você é promovido: Júnior → Pleno (15 trabalhos, salário ×1,35) → Sênior (40, ×1,75) → Chefe (80, ×2,2). Se trocar e voltar, a experiência continua guardada.\n\n' +
        '_Pra mudar: *!emprego programador* (paga o curso; o emprego muda o salário do *!trabalhar*)_\n' +
        '_🔧 Segundo emprego: *!bico ator* (custa 2x o curso; dá só o bônus, o salário continua do principal)_',
    );
}

function pegarEmprego(msg, c, nome) {
    const id = Object.keys(EMPREGOS).filter((k) => !escondido(k)).find((k) => k === nome || api.semAcento(EMPREGOS[k].nome.toLowerCase()) === nome);
    if (!id) return verEmpregos(msg, c);
    const e = EMPREGOS[id];
    if (c.emprego === id) return msg.reply(`${e.emoji} Você já é ${e.nome}!`);
    if (nivelDe(c) < e.nivel) return msg.reply(`${e.emoji} Precisa estar no *nível ${e.nivel}* pra ser ${e.nome}. Você está no ${nivelDe(c)}. Trabalhe mais! 💪`);
    if (c.saldo < e.curso) return msg.reply(`📚 O curso de ${e.nome} custa ${api.dinheiro(e.curso)} e você tem ${api.dinheiro(c.saldo)} na carteira.`);
    c.saldo -= e.curso;
    c.emprego = id;
    if (c.bico === id) delete c.bico; // virou o principal: não precisa mais do bico
    api.salvar();
    return msg.reply(`🎓 Pagou o curso (${api.dinheiro(e.curso)}) e agora é *${e.emoji} ${e.nome}*${textoCargo(c)}!\nSalário: ${api.dinheiro(e.salario[0])}–${e.salario[1].toLocaleString('pt-BR')} por *!trabalhar*\nBônus: _${e.bonus}_`);
}

function bico(msg, c, nome) {
    if (nome === 'sair' || nome === 'largar') {
        if (!c.bico) return msg.reply('🔧 Você não tem bico.');
        const e = EMPREGOS[c.bico];
        delete c.bico;
        api.salvar();
        return msg.reply(`🔧 Você largou o bico de ${e.emoji} ${e.nome}.`);
    }
    const id = Object.keys(EMPREGOS).filter((k) => k !== 'desempregado' && !escondido(k))
        .find((k) => k === nome || api.semAcento(EMPREGOS[k].nome.toLowerCase()) === nome);
    if (!id) {
        return msg.reply(
            `🔧 *BICO (segundo emprego)*\n\nSeu bico: ${EMPREGOS[c.bico] ? `${EMPREGOS[c.bico].emoji} *${EMPREGOS[c.bico].nome}*` : 'nenhum'}\n\n` +
            'O bico dá o *bônus* de um segundo emprego (ex.: ser 💼 Empresário e fazer bico de 🎬 Ator pra liberar Hollywood).\n' +
            'O *salário* continua vindo só do emprego principal, e o cargo também.\n\n' +
            `Custa *${PRECO_BICO}x o curso* do emprego e precisa do mesmo nível. Veja os empregos no *!empregos*.\n\n` +
            '_Pegar: *!bico ator* · Largar: *!bico sair*_');
    }
    const e = EMPREGOS[id];
    if (c.emprego === id) return msg.reply(`${e.emoji} ${e.nome} já é o seu emprego principal! Escolha outro pro bico.`);
    if (c.bico === id) return msg.reply(`${e.emoji} Você já faz bico de ${e.nome}!`);
    if (nivelDe(c) < e.nivel) return msg.reply(`${e.emoji} Precisa estar no *nível ${e.nivel}* pra fazer bico de ${e.nome}. Você está no ${nivelDe(c)}.`);
    const preco = e.curso * PRECO_BICO;
    if (c.saldo < preco) return msg.reply(`📚 O bico de ${e.nome} custa ${api.dinheiro(preco)} (2x o curso) e você tem ${api.dinheiro(c.saldo)} na carteira. Junta mais grana! 💪`);
    const antes = EMPREGOS[c.bico];
    c.saldo -= preco;
    c.bico = id;
    api.salvar();
    return msg.reply(`🔧 Pagou ${api.dinheiro(preco)} e agora faz bico de *${e.emoji} ${e.nome}*!\nBônus: _${e.bonus}_` +
        (antes ? `\n_(largou o bico de ${antes.emoji} ${antes.nome})_` : ''));
}

function verHabilidades(msg, c) {
    const linhas = Object.entries(HABILIDADES).filter(([id]) => !escondido(id)).map(([id, h]) => {
        const r = rank(c, id);
        return `${h.emoji} *${h.nome}* ${'🟢'.repeat(r)}${'⚪'.repeat(RANK_MAXIMO - r)} · *!aprender ${id}*\n   _${h.texto} (por nível)_`;
    });
    return msg.reply(
        `🌳 *ÁRVORE DE HABILIDADES*\n⭐ Nível ${nivelDe(c)} · pontos pra gastar: *${pontosLivres(c)}*\n\n${linhas.join('\n')}\n\n` +
        '_Cada nível que você sobe dá 1 ponto. Cada habilidade vai até 3._',
    );
}

function aprender(msg, c, nome) {
    const id = Object.keys(HABILIDADES).filter((k) => !escondido(k)).find((k) => k === nome || api.semAcento(HABILIDADES[k].nome.toLowerCase()).replace(/\s/g, '') === nome);
    if (!id) return verHabilidades(msg, c);
    const h = HABILIDADES[id];
    if (pontosLivres(c) <= 0) return msg.reply('🌳 Você não tem pontos de habilidade. Suba de nível trabalhando, roubando, assaltando...');
    if (rank(c, id) >= RANK_MAXIMO) return msg.reply(`${h.emoji} ${h.nome} já está no máximo!`);
    c.habilidades = c.habilidades || {};
    c.habilidades[id] = rank(c, id) + 1;
    api.salvar();
    return msg.reply(`${h.emoji} *${h.nome}* subiu pro nível ${c.habilidades[id]}/${RANK_MAXIMO}! (_${h.texto}_)\nPontos restantes: ${pontosLivres(c)}`);
}

// ---------- Esperas (cooldown) das atividades novas ----------
function esperaDe(c, tipo, minutos) {
    const falta = minutos * fatorEspera(c, tipo) * MIN - (agora() - ((c.ultimo || {})[tipo] || 0));
    return falta > 0 ? falta : 0;
}

// ---------- OnlyFans ----------
const FRASES_POST = {
    certo: [
        'Postou foto de pé com meia de time de futebol. Os fãs piraram',
        'Fez live comendo miojo de madrugada. Sucesso absoluto',
        'Postou vídeo dançando funk de pijama do Bob Esponja',
        'Fez ensaio sensual... com uma melancia. Não pergunte',
        'Postou foto "acordei assim" (demorou 2h pra produzir)',
        'Vendeu áudio dizendo "bom dia" com voz rouca',
        'Fez cosplay de Pokémon. O Pikachu nunca mais foi o mesmo',
        'Acordou às 4 da manhã pra fazer cabelo, unha e skincare de 14 passos antes de postar. Valeu a pena',
        'Postou um vídeo chorando no espelho com a legenda "tô bem". Os fãs ficaram preocupados e assinaram',
        'Fez uma "rotina matinal de quem tem a vida resolvida" (você não tem)',
        'Postou fotos na banheira de espuma com 40 velas acesas. Quase pegou fogo, mas ficou linda',
        'Fez um vídeo "arrume-se comigo pra ir na padaria" que durou 47 minutos',
        'Vendeu a água do seu banho em garrafinha. O mundo é estranho',
        'Fez uma live respondendo "você me namoraria?" pra 300 pessoas',
        'Postou foto de costas na praia com legenda de música triste',
        'Fez dancinha no meio do supermercado. A tia do caixa gravou e bombou',
        'Cobrou R$ 50 pra mandar "parabéns" no aniversário de um fã',
        'Postou foto comendo salada sorrindo. Ninguém come salada sorrindo',
    ],
    vazou: [
        'Seu conteúdo VAZOU num grupo de WhatsApp. Ninguém paga pelo que é de graça',
        'Sua mãe descobriu o perfil e comentou "que roupa é essa?". Os fãs fugiram',
        'Um hater fez um vídeo te expondo e muita gente cancelou a assinatura',
        'Seu ex postou print das suas mensagens. Foi um escândalo no bairro',
        'Você postou sem querer uma foto com a pia cheia de louça no fundo. Perdeu o glamour',
        'Seu pai comentou "parabéns filha(o), muito bonita(o)" no post. Constrangimento nacional',
        'Brigou com outra influencer nos stories e o povo escolheu o lado dela',
    ],
    viral: [
        'Seu vídeo VIRALIZOU no TikTok! Chuva de assinantes',
        'Um famoso repostou seu conteúdo! Você está bombando',
        'Seu vídeo chorando no carro virou meme nacional. Todo mundo quer saber quem é você',
        'Você apareceu no "Hoje em Dia" como "a nova sensação da internet"',
    ],
    famoso: [
        'Um jogador da Seleção começou a te seguir e curtiu 30 fotos antigas às 3 da manhã',
        'Um cantor de sertanejo famoso te chamou na DM pra "conversar sobre um clipe"',
        'Você foi convidada(o) pra uma festa na mansão de um ex-BBB e saiu em todos os sites de fofoca',
        'Um ator de novela te levou pra jantar e os paparazzi fotografaram tudo',
        'Uma cantora pop gringa comentou "omg 😍" na sua foto',
        'Você foi vista(o) saindo de um restaurante com um apresentador da TV. O Brasil parou',
    ],
};

// Fama: cresce com os fãs e com os papéis. Dá títulos e ajuda nos testes de ator.
const TITULOS_FAMA = [[0, '🙂 Anônimo(a)'], [50, '🌱 Promessa'], [200, '🌟 Influencer'], [600, '💎 Celebridade'], [1500, '👑 Ícone nacional'], [4000, '🌍 Estrela mundial']];
const tituloFama = (fama) => [...TITULOS_FAMA].reverse().find(([min]) => (fama || 0) >= min)[1];
function ganharFama(c, quanto) {
    const antes = tituloFama(c.fama);
    c.fama = (c.fama || 0) + quanto;
    const depois = tituloFama(c.fama);
    return antes !== depois ? `\n\n🎉 *VOCÊ FICOU MAIS FAMOSO(A)!* Agora é: *${depois}*` : '';
}

function onlyfans(msg, c, resto) {
    if (!c.onlyfans) {
        if (/^(criar|abrir|começar|comecar)$/i.test(resto[0] || '')) {
            if (c.saldo < 1000) return msg.reply(`📸 Abrir o perfil custa ${api.dinheiro(1000)} (ring light e celular bom). Você tem ${api.dinheiro(c.saldo)}.`);
            c.saldo -= 1000;
            c.onlyfans = { fas: 5, ganhoTotal: 0 };
            api.salvar();
            return msg.reply('📸 *PERFIL CRIADO!* Você tem 5 fãs (sua mãe, sua tia e 3 bots).\nPoste conteúdo com *!postar* (a cada 2h). Quanto mais fãs, mais dinheiro! 💸');
        }
        return msg.reply('📸 *ONLYFANS*\nVocê ainda não tem perfil. Criar custa R$ 1.000: *!onlyfans criar*\n\nDepois é só *!postar* a cada 2h: os fãs crescem e pagam cada vez mais. Mas cuidado com vazamentos! 👀');
    }
    const o = c.onlyfans;
    const falta = esperaDe(c, 'postar', 120);
    return msg.reply(
        `📸 *SEU ONLYFANS*\n👥 Fãs: *${o.fas.toLocaleString('pt-BR')}*\n⭐ Fama: *${c.fama || 0}* (${tituloFama(c.fama)})\n💰 Já ganhou: ${api.dinheiro(o.ganhoTotal)}\n` +
        `⏳ Próximo post: ${falta ? api.tempoTexto(falta) : '✅ liberado (*!postar*)'}`,
    );
}

function postar(msg, c) {
    if (!c.onlyfans) return msg.reply('📸 Você não tem perfil. Crie com *!onlyfans criar* (R$ 1.000)');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    const falta = esperaDe(c, 'postar', 120);
    if (falta) return msg.reply(`⏳ Seus fãs ainda estão vendo o último post. Próximo em *${api.tempoTexto(falta)}*.`);
    c.ultimo.postar = agora();
    const o = c.onlyfans;
    const sorte = Math.random();
    let texto;
    let extra = '';
    if (sorte < 0.15) {
        const perdidos = Math.ceil(o.fas * api.entre([10, 25]) / 100);
        o.fas = Math.max(o.fas - perdidos, 1);
        texto = `💀 ${api.sortear(FRASES_POST.vazou)}.\nPerdeu *${perdidos} fãs* e não ganhou nada.`;
    } else {
        const famoso = sorte > 0.96;               // 4%: encontro com famoso
        const viral = !famoso && sorte > 0.91;     // 5%: viralizou
        const turbo = famoso ? 8 : viral ? 6 : 1;
        // Os fãs crescem cada vez mais devagar (no máximo uns 2.000)
        const novos = Math.max(1, Math.round(api.entre([3, 12]) * (1 - o.fas / 2000) * turbo));
        o.fas += novos;
        // A fama aumenta o quanto cada fã paga (até +50%)
        const bonusFama = 1 + Math.min((c.fama || 0) / 1000, 0.5);
        const valor = Math.round((80 + o.fas * api.entre([2, 5])) * multGanho(c, 'postar') * bonusFama * (famoso ? 4 : viral ? 3 : 1));
        o.ganhoTotal += valor;
        extra = ganhar(c, valor);
        extra += ganharFama(c, Math.ceil(novos / 5) + (famoso ? 30 : viral ? 15 : 0));
        const lista = famoso ? FRASES_POST.famoso : viral ? FRASES_POST.viral : FRASES_POST.certo;
        texto = `${famoso ? '🤩 *ENCONTRO COM FAMOSO!*\n' : viral ? '🚀 ' : '✅ '}${api.sortear(lista)}!\n` +
            `👥 +${novos} fãs (total: ${o.fas.toLocaleString('pt-BR')}) · 💰 Ganhou ${api.dinheiro(valor)}`;
    }
    const subiu = ganharXp(c, XP.postar);
    api.salvar();
    return msg.reply(`📸 ${texto}${extra}\nCarteira: ${api.dinheiro(c.saldo)}${subiu}`);
}


// ---------- Carreira de ator ----------
// Escolhe onde quer atuar. Papel maior = paga mais, dá mais fama, mas é mais difícil passar no teste.
// A chance sobe com: 🎭 Atuação e 💋 Carisma (árvore), o emprego 🎬 Ator/Atriz e a sua fama.
const PAPEIS = {
    comercial: { nome: 'Comercial de TV', emoji: '📢', chance: 0.8, ganho: [300, 800], fama: 3, horas: 1 },
    teatro: { nome: 'Peça de teatro', emoji: '🎭', chance: 0.7, ganho: [500, 1200], fama: 5, horas: 1.5 },
    webserie: { nome: 'Websérie no YouTube', emoji: '📱', chance: 0.6, ganho: [800, 2000], fama: 8, horas: 2 },
    dublagem: { nome: 'Dublagem de desenho', emoji: '🎙️', chance: 0.65, ganho: [600, 1500], fama: 6, horas: 1.5 }, // #291
    reality: { nome: 'Reality show', emoji: '🏝️', chance: 0.5, ganho: [1500, 4000], fama: 15, horas: 3 }, // #291
    novela: { nome: 'Novela das 9', emoji: '📺', chance: 0.4, ganho: [3000, 8000], fama: 20, horas: 4, ator: true, famaMin: 50 },
    serie: { nome: 'Série de streaming', emoji: '🍿', chance: 0.35, ganho: [5000, 12000], fama: 30, horas: 6, ator: true, famaMin: 120 }, // #291
    filme: { nome: 'Filme nacional', emoji: '🎬', chance: 0.3, ganho: [8000, 20000], fama: 40, horas: 8, ator: true, famaMin: 200 },
    hollywood: { nome: 'Filme em Hollywood', emoji: '🌟', chance: 0.12, ganho: [30000, 80000], fama: 100, horas: 12, ator: true, famaMin: 600 },
    oscar: { nome: 'Disputar o Oscar', emoji: '🏆', chance: 0.06, ganho: [150000, 400000], fama: 300, horas: 24, ator: true, famaMin: 1500 }, // #291: o topo da carreira
};
// (as frases de cada papel agora ficam nas obras: atuacao-obras.js)
const FRASES_TESTE_RUIM = [
    'Esqueceu a fala e disse "é... é isso aí"',
    'Chorou na cena de comédia e riu na cena de velório',
    'O diretor disse que "procurava alguém com mais... talento"',
    'Chegou atrasado(a) no teste porque o ônibus quebrou',
    'Ficou com o papel... de figurante nº 47, sem cachê',
    'Deram o papel pra sobrinha do diretor',
];
const FRASES_FAMOSO_SET = [
    'No set, um galã de novela te chamou pra tomar um café e todo mundo viu',
    'Você foi fotografado(a) no tapete vermelho do lado de uma cantora famosa',
    'Um diretor famoso disse que você "tem o brilho de uma estrela"',
    'Você virou capa de revista de fofoca: "Quem é a nova queridinha do Brasil?"',
];

function chanceDoPapel(c, p) {
    const bonus = 0.08 * rank(c, 'atuacao') + 0.03 * rank(c, 'carisma') + (tem(c, 'ator') ? 0.1 : 0) + Math.min((c.fama || 0) / 2000, 0.15);
    return Math.min(p.chance + bonus, 0.95);
}

const { OBRAS, DIFICULDADE, acharObra, dificuldadeDe, FRASES_PERDEU_OSCAR } = require('./atuacao-obras'); // marcas, peças, filmes...

function verCarreira(msg, c) {
    const linhas = Object.entries(PAPEIS).map(([id, p]) => {
        const falta = ((c.ultimo || {})['atuar_' + id] || 0) + p.horas * H - agora();
        const trava = p.ator && !tem(c, 'ator') ? ' 🔒 _precisa ser 🎬 Ator/Atriz (*!empregos*)_'
            : (c.fama || 0) < (p.famaMin || 0) ? ` 🔒 _precisa de ${p.famaMin} de fama_` : '';
        return `${p.emoji} *${p.nome}* · *!atuar ${id}*\n   chance ${Math.round(chanceDoPapel(c, p) * 100)}% · ${api.dinheiro(p.ganho[0])}–${p.ganho[1].toLocaleString('pt-BR')} · +${p.fama} fama` +
            (falta > 0 ? ` · ⏳ ${api.tempoTexto(falta)}` : '') + trava;
    });
    return msg.reply(
        `🎬 *CARREIRA DE ATOR/ATRIZ*\n⭐ Fama: *${c.fama || 0}* (${tituloFama(c.fama)})\n\n${linhas.join('\n')}\n\n` +
        '🎞️ *Escolha a obra:* *!atuar hollywood duna* · sem escolher, eu sorteio · ver as opções: *!atuar hollywood lista*\n' +
        '_🟢 fácil (paga menos) · 🟡 normal · 🔴 difícil (paga e dá mais fama)_\n\n' +
        '_Sua chance sobe com 🎭 Atuação e 💋 Carisma (*!habilidades*), com o emprego 🎬 Ator/Atriz e com a fama (o !postar do OnlyFans também dá fama)._',
    );
}

function listaDeObras(msg, c, nome, p) {
    const base = chanceDoPapel(c, p);
    const linhas = OBRAS[nome].map(([titulo, , d]) => {
        const dif = DIFICULDADE[d || 'normal'];
        return `${dif.rotulo.split(' ')[0]} *${titulo}* · chance ${Math.round(Math.min(Math.max(base + dif.chance, 0.03), 0.95) * 100)}%`;
    });
    return msg.reply(`${p.emoji} *${p.nome.toUpperCase()}: OPÇÕES*\n\n${linhas.join('\n')}\n\n` +
        `Pra escolher: *!atuar ${nome} ${OBRAS[nome][0][0].split(' ')[0].toLowerCase()}* · sem escolher, eu sorteio uma\n` +
        '_🟢 fácil (paga menos) · 🟡 normal · 🔴 difícil (paga 50% a mais e dá mais fama)_');
}

function atuar(msg, c, nome, escolha = '') {
    const p = PAPEIS[nome];
    if (!p) return verCarreira(msg, c);
    if (/^(lista|opcoes|opções|obras|\?)$/i.test(escolha.trim())) return listaDeObras(msg, c, nome, p);
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    if (p.ator && !tem(c, 'ator')) return msg.reply(`🔒 Pra fazer ${p.nome} você precisa ser *🎬 Ator/Atriz* (nível 5, curso de R$ 6.000): *!emprego ator*`);
    if ((c.fama || 0) < (p.famaMin || 0)) return msg.reply(`🔒 Ninguém te conhece ainda! ${p.nome} pede pelo menos *${p.famaMin} de fama* (você tem ${c.fama || 0}). Comece por papéis menores ou poste no OnlyFans.`);
    // Qual obra: a que a pessoa escolheu, ou uma sorteada
    const lista = OBRAS[nome];
    let i = escolha.trim() ? acharObra(nome, escolha) : Math.floor(Math.random() * lista.length);
    if (i < 0) return msg.reply(`🎞️ Não achei "${escolha.trim()}" em ${p.nome}. Veja as opções: *!atuar ${nome} lista*`);
    const obra = lista[i];
    const dif = dificuldadeDe(obra);
    const falta = ((c.ultimo || {})['atuar_' + nome] || 0) + p.horas * H - agora();
    if (falta > 0) return msg.reply(`🎬 Você ainda está gravando! Pode fazer outro teste de ${p.nome} em *${api.tempoTexto(falta)}*.`);
    c.ultimo['atuar_' + nome] = agora();
    const chance = Math.min(Math.max(chanceDoPapel(c, p) + dif.chance, 0.03), 0.95);
    const titulo = `${p.emoji} *${p.nome.toUpperCase()}: ${obra[0]}* (${dif.rotulo})`;
    if (Math.random() >= chance) {
        const custo = Math.round(p.ganho[0] * 0.1);
        api.tirar(c, custo);
        const subiu = ganharXp(c, 1);
        api.salvar();
        return msg.reply(`🎬 *TESTE* · ${titulo}\n\n❌ ${nome === 'oscar' ? `Não levou. ${api.sortear(FRASES_PERDEU_OSCAR)}` : `Não passou. ${api.sortear(FRASES_TESTE_RUIM)}`}.\nGastou ${api.dinheiro(custo)} de transporte e figurino.\n_(sua chance era ${Math.round(chance * 100)}%)_${subiu}`);
    }
    const famoso = Math.random() < 0.08;
    const valor = Math.round(api.entre(p.ganho) * dif.ganho * (famoso ? 1.2 : 1));
    const pontos = Math.round(p.fama * dif.fama) + (famoso ? 25 : 0);
    const leao = ganhar(c, valor);
    const fama = ganharFama(c, pontos);
    const subiu = ganharXp(c, Math.max(2, Math.round(p.fama / 5)));
    api.salvar();
    return msg.reply(`🎬 ${titulo}\n\n✅ *PASSOU NO TESTE!* ${obra[1]}.\n💰 Cachê: ${api.dinheiro(valor)} · ⭐ +${pontos} de fama` +
        (famoso ? `\n\n🤩 *ENCONTRO COM FAMOSO!* ${api.sortear(FRASES_FAMOSO_SET)}.` : '') + leao + fama + subiu);
}

// ---------- Pesca ----------
const PEIXES = [
    // [chance, texto, valor]
    [0.15, '🥾 Pescou uma bota velha. Nada feito', [0, 0]],
    [0.1, '🛍️ Pescou uma sacola do mercado. O mar agradece', [0, 0]],
    [0.3, '🐟 Pescou uma sardinha', [20, 60]],
    [0.2, '🐠 Pescou um peixe colorido', [60, 150]],
    [0.13, '🐡 Pescou um baiacu (cuidado com o veneno)', [150, 300]],
    [0.07, '🦈 PESCOU UM TUBARÃO!', [500, 1200]],
    [0.04, '🧰 Pescou um BAÚ DO TESOURO!', [1500, 4000]],
    [0.01, '🧜 Pescou uma SEREIA! Ela te deu uma pérola mágica', [5000, 10000]],
];

function pescar(msg, c) {
    const pro = qtd(c, 'varapro') > 0;
    if (!qtd(c, 'vara') && !pro) return msg.reply('🎣 Você precisa de uma vara de pesca: *!mercado vara* (R$ 300)');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    const falta = esperaDe(c, 'pescar', 20);
    if (falta) return msg.reply(`🎣 Os peixes fugiram com o barulho. Tenta de novo em *${api.tempoTexto(falta)}*.`);
    c.ultimo.pescar = agora();
    const sortearPeixe = () => { let r = Math.random(); return PEIXES.find((p) => (r -= p[0]) < 0) || PEIXES[2]; };
    let peixe = sortearPeixe();
    if (pro) { const outro = sortearPeixe(); if (outro[2][1] > peixe[2][1]) peixe = outro; } // vara pro: fica com o melhor de 2
    const valor = Math.round(api.entre(peixe[2]) * (pro ? 1.5 : 1) * (1 + luxo.bonusBens(c, 'pesca'))); // 🛥️ iate: +25%
    const extra = valor > 0 ? ganhar(c, valor) : '';
    const subiu = ganharXp(c, XP.pescar);
    api.salvar();
    return msg.reply(`${pro ? '🎏 ' : ''}${peixe[1]}${valor ? ` e vendeu por ${api.dinheiro(valor)}` : ''}!${extra}\nCarteira: ${api.dinheiro(c.saldo)}${subiu}`);
}

// ---------- Aplicações: dinheiro preso com risco ----------
// ⚡ Rápida: 2 horas, pode perder quase tudo ou multiplicar (na média, empata)
// 🏛️ Longa: 7 dias presa, rende +30% (mas 10% de chance da empresa quebrar e devolver só 60%)
const APLICACOES = {
    rapida: { nome: 'Aplicação rápida', emoji: '⚡', horas: 2, minimo: 100, maximo: 200000 },
    longa: { nome: 'Aplicação longa', emoji: '🏛️', horas: 24 * 7, minimo: 1000, maximo: 1000000 },
};
const APELIDOS_APLICACAO = { rapida: 'rapida', rapido: 'rapida', curta: 'rapida', longa: 'longa', longo: 'longa', semana: 'longa', semanal: 'longa' };
function resultadoAplicacao(tipo) {
    const r = Math.random();
    if (tipo === 'longa') {
        if (r < 0.1) return { mult: 0.6, texto: '📉 A empresa QUEBROU! Você só recuperou 60%...' };
        return { mult: 1.3, texto: '📈 A aplicação rendeu +30%!' };
    }
    if (r < 0.55) { const m = Math.random() * 0.4; return { mult: m, texto: m < 0.1 ? '💀 Virou pó! Quase tudo perdido...' : '📉 Deu ruim! Perdeu a maior parte...' }; }
    if (r < 0.85) return { mult: 1.3 + Math.random() * 0.4, texto: '📈 Deu bom! Lucrou!' };
    if (r < 0.98) return { mult: 2 + Math.random(), texto: '🚀 FOI PRA LUA! Mais que dobrou!' };
    return { mult: 5, texto: '💎💎 JACKPOT! Multiplicou por 5!' };
}
function aplicar(msg, c, resto) {
    c.aplicacoes = c.aplicacoes || {};
    const tipo = APELIDOS_APLICACAO[api.semAcento((resto[0] || '').toLowerCase())];
    if (!tipo) {
        const linhas = Object.entries(APLICACOES).map(([id, a]) => {
            const minha = c.aplicacoes[id];
            return minha ? `${a.emoji} *${a.nome}*: ${api.dinheiro(minha.valor)} aplicado · ${minha.ate <= agora() ? '✅ *pronta! use !resgatar*' : `libera em ${api.tempoTexto(minha.ate - agora())}`}` : null;
        }).filter(Boolean);
        return msg.reply('💹 *APLICAÇÕES* (o dinheiro fica preso)\n\n' +
            '⚡ *!aplicar rapida 1000*: 2 horas. 55% de chance de perder quase tudo, 45% de lucrar (pode até 5x). _Na média, empata._\n' +
            '🏛️ *!aplicar longa 50000*: 7 dias presa. Rende *+30%*, mas 10% de chance da empresa quebrar (volta só 60%).\n\n' +
            '💰 *!resgatar* pega as que já liberaram · 1 de cada tipo por vez' +
            (linhas.length ? `\n\n*Suas aplicações:*\n${linhas.join('\n')}` : ''));
    }
    const a = APLICACOES[tipo];
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    if (c.aplicacoes[tipo]) return msg.reply(`${a.emoji} Você já tem uma ${a.nome.toLowerCase()} rolando (${c.aplicacoes[tipo].ate <= agora() ? 'já liberou: *!resgatar*' : `libera em ${api.tempoTexto(c.aplicacoes[tipo].ate - agora())}`}).`);
    const valor = /^(tudo|all)$/i.test(resto[1] || '') ? Math.min(c.saldo, a.maximo) : parseInt(resto[1], 10);
    if (!valor) return msg.reply(`${a.emoji} Use assim: *!aplicar ${tipo} 1000*`);
    if (valor < a.minimo || valor > a.maximo) return msg.reply(`${a.emoji} Na ${a.nome.toLowerCase()} dá pra aplicar de ${api.dinheiro(a.minimo)} até ${api.dinheiro(a.maximo)}.`);
    if (valor > c.saldo) return msg.reply(`💸 Você só tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    c.saldo -= valor;
    c.aplicacoes[tipo] = { valor, ate: agora() + a.horas * H };
    api.salvar();
    return msg.reply(`${a.emoji} Aplicou *${api.dinheiro(valor)}* na ${a.nome.toLowerCase()}!\n⏳ Libera em *${api.tempoTexto(a.horas * H)}*. Depois mande *!resgatar* pra ver se deu bom 🤞`);
}
function resgatar(msg, c) {
    c.aplicacoes = c.aplicacoes || {};
    const prontas = Object.keys(c.aplicacoes).filter((t) => c.aplicacoes[t].ate <= agora());
    if (!prontas.length) {
        const rolando = Object.entries(c.aplicacoes).map(([t, x]) => `${APLICACOES[t].emoji} ${api.dinheiro(x.valor)} · libera em ${api.tempoTexto(x.ate - agora())}`);
        return msg.reply(rolando.length ? `⏳ Nenhuma aplicação liberou ainda:\n${rolando.join('\n')}` : '💹 Você não tem aplicações. Veja como funciona: *!aplicar*');
    }
    const linhas = [];
    for (const t of prontas) {
        const { valor } = c.aplicacoes[t];
        delete c.aplicacoes[t];
        const res = resultadoAplicacao(t);
        const volta = Math.floor(valor * res.mult);
        let leao = '';
        if (volta > valor) { c.saldo += valor; leao = ganhar(c, volta - valor); } else c.saldo += volta; // imposto só no lucro
        linhas.push(`${APLICACOES[t].emoji} *${APLICACOES[t].nome}* de ${api.dinheiro(valor)}\n${res.texto} Voltou *${api.dinheiro(volta)}* (${volta >= valor ? '+' : '-'}${api.dinheiro(Math.abs(volta - valor))})${leao}`);
    }
    api.salvar();
    return msg.reply(`💹 *RESGATE*\n\n${linhas.join('\n\n')}\n\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- Transferir itens pra outra pessoa ----------
function transferirItem(msg, pessoa, c, resto, mencionados) {
    const alvo = mencionados[0];
    const id = Object.keys(ITENS).find((i) => i === api.semAcento((resto[0] || '').toLowerCase()).replace(/[^a-z0-9]/g, ''));
    if (!id || !alvo) return msg.reply('🎁 Use assim: *!transferir c4 @pessoa* (ou *!transferir mascara @pessoa 3*)\nVeja seus itens no *!itens*');
    if (alvo === pessoa) return msg.reply('🎁 Transferir pra você mesmo? 🤔');
    const n = Math.max(parseInt(resto.find((r, i) => i > 0 && /^\d+$/.test(r)), 10) || 1, 1);
    if (qtd(c, id) < n) return msg.reply(`🎁 Você só tem ${qtd(c, id)}x ${ITENS[id].emoji} ${ITENS[id].nome}.`);
    const outro = api.conta(msg.from, alvo);
    if (MAXIMO_ITEM[id] && qtd(outro, id) + n > MAXIMO_ITEM[id]) return msg.reply(`🎁 Essa pessoa já tem ${ITENS[id].emoji} ${ITENS[id].nome} (máximo ${MAXIMO_ITEM[id]}).`);
    mudarItem(c, id, -n);
    mudarItem(outro, id, n);
    api.salvar();
    return msg.reply(`🎁 Você deu *${n}x ${ITENS[id].emoji} ${ITENS[id].nome}* pra ${api.marcar(alvo)}!`, undefined, { mentions: [alvo] });
}

// ---------- Negócios (renda passiva) ----------
const NEGOCIOS = {
    limonada: { nome: 'Barraca de limonada', emoji: '🍋', preco: 5000, porHora: 80 },
    foodtruck: { nome: 'Food truck', emoji: '🚚', preco: 25000, porHora: 350 },
    lanchonete: { nome: 'Lanchonete', emoji: '🍔', preco: 80000, porHora: 1000 },
    posto: { nome: 'Posto de gasolina', emoji: '⛽', preco: 250000, porHora: 2800 },
    hotel: { nome: 'Hotel', emoji: '🏨', preco: 800000, porHora: 8000 },
    shopping: { nome: 'Shopping', emoji: '🏬', preco: 2000000, porHora: 18000 },
    espacial: { nome: 'Empresa espacial', emoji: '🛰️', preco: 5000000, porHora: 42000 },
    startup: { nome: 'Startup', emoji: '🦄', preco: 20000000, porHora: 160000 },
    // #298: negócios novos pra quem já tem startup
    cassino: { nome: 'Rede de cassinos', emoji: '🎰', preco: 60000000, porHora: 450000 },
    bigtech: { nome: 'Big Tech', emoji: '📱', preco: 150000000, porHora: 1050000 },
    clube: { nome: 'Clube de futebol', emoji: '⚽', preco: 400000000, porHora: 2600000 },
};
const HORAS_ACUMULO = 12;
const fatorRenda = (c) => 1 + 0.15 * rank(c, 'investidor') + (tem(c, 'empresario') ? 0.25 : 0) + (tem(c, 'banqueiro') ? 0.4 : 0) + (tem(c, 'ceo') ? 0.6 : 0) + (tem(c, 'magnata') ? 0.8 : 0);

function acumulado(c, id) {
    const desde = c.negocios[id];
    const horas = Math.min((agora() - desde) / H, HORAS_ACUMULO);
    const extra = id === 'startup' ? funcionariosDe(c).length * LUCRO_POR_FUNCIONARIO : 0;
    return Math.floor((NEGOCIOS[id].porHora * fatorRenda(c) + extra) * horas);
}

// ---------- 🦄 Startup: o dono contrata gente do grupo ----------
// Cada funcionário ganha um salário por hora (sem fazer nada) e ainda dá lucro extra pro dono.
const MAX_FUNCIONARIOS = 5;
const SALARIO_FUNCIONARIO = 8000;   // por hora, pro funcionário
const LUCRO_POR_FUNCIONARIO = 8000; // por hora, a mais pro dono (o funcionário rende 16 mil e custa 8 mil)
const funcionariosDe = (c) => (c.funcionarios || []);
function salarioAcumulado(c) {
    if (!c.trabalhaPara) return 0;
    const horas = Math.min((agora() - (c.salarioDesde || agora())) / H, HORAS_ACUMULO);
    return Math.floor(SALARIO_FUNCIONARIO * horas);
}
// Se o chefe não tem mais a startup ou não tem mais a pessoa na lista, ela volta a ser livre
function conferirVinculo(grupo, c, pessoa) {
    if (!c.trabalhaPara) return;
    const chefe = api.dados.grupos[grupo] && api.dados.grupos[grupo][c.trabalhaPara];
    if (!chefe || !chefe.negocios || !chefe.negocios.startup || !funcionariosDe(chefe).includes(pessoa)) {
        delete c.trabalhaPara; delete c.salarioDesde;
    }
}
// Muda o time sem mexer no que já rendeu (senão contratar antes de coletar dava 12h de lucro extra)
function mudarTime(chefe, novoTime) {
    if (!chefe.negocios || !chefe.negocios.startup) { chefe.funcionarios = novoTime; return; }
    const ja = acumulado(chefe, 'startup');
    chefe.funcionarios = novoTime;
    const porHora = NEGOCIOS.startup.porHora * fatorRenda(chefe) + novoTime.length * LUCRO_POR_FUNCIONARIO;
    chefe.negocios.startup = agora() - (ja / porHora) * H;
}
const ofertasStartup = new Map(); // "grupo|pessoa" -> { dono, ate }

function contratar(msg, c, pessoa, alvo) {
    if (!c.negocios || !c.negocios.startup) return msg.reply('🦄 Só quem tem uma *Startup* pode contratar. Ela custa ' + api.dinheiro(NEGOCIOS.startup.preco) + ' (*!investir startup*).');
    if (!alvo) return verFuncionarios(msg, c);
    if (alvo === pessoa) return msg.reply('🦄 Você já é o CEO, não dá pra se contratar 😂');
    if (funcionariosDe(c).includes(alvo)) return msg.reply('🦄 Essa pessoa já trabalha pra você!');
    if (funcionariosDe(c).length >= MAX_FUNCIONARIOS) return msg.reply(`🦄 Sua startup já tem ${MAX_FUNCIONARIOS} funcionários (o máximo). Demita alguém com *!demitir @pessoa*.`);
    const v = api.conta(msg.from, alvo);
    conferirVinculo(msg.from, v, alvo);
    if (v.trabalhaPara) return msg.reply(`🦄 ${api.marcar(alvo)} já trabalha em outra startup.`, undefined, { mentions: [alvo] });
    ofertasStartup.set(`${msg.from}|${alvo}`, { dono: pessoa, ate: agora() + 10 * MIN });
    return msg.reply(`🦄💼 *${c.nome || 'Alguém'}* quer contratar ${api.marcar(alvo)} pra trabalhar na Startup!\n\n` +
        `Salário: *${api.dinheiro(SALARIO_FUNCIONARIO)} por hora* (junta até ${HORAS_ACUMULO}h, pega no *!coletar*), sem precisar fazer nada.\n\n` +
        `${api.marcar(alvo)}, manda *!aceitarvaga* pra topar (10 min).`, undefined, { mentions: [alvo] });
}

function aceitarVaga(msg, c, pessoa) {
    const chave = `${msg.from}|${pessoa}`;
    const oferta = ofertasStartup.get(chave);
    if (!oferta || oferta.ate < agora()) return msg.reply('🦄 Ninguém te ofereceu vaga (ou a oferta expirou).');
    ofertasStartup.delete(chave);
    const chefe = api.conta(msg.from, oferta.dono);
    if (!chefe.negocios || !chefe.negocios.startup) return msg.reply('🦄 Essa startup não existe mais.');
    if (funcionariosDe(chefe).length >= MAX_FUNCIONARIOS) return msg.reply('🦄 A startup lotou antes de você aceitar.');
    conferirVinculo(msg.from, c, pessoa);
    if (c.trabalhaPara) return msg.reply('🦄 Você já trabalha em outra startup. Saia com *!pedirdemissao*.');
    mudarTime(chefe, [...funcionariosDe(chefe), pessoa]);
    c.trabalhaPara = oferta.dono;
    c.salarioDesde = agora();
    api.salvar();
    return msg.reply(`🎉🦄 *${c.nome || 'Você'}* agora trabalha na Startup de *${chefe.nome || 'alguém'}*!\nSalário: ${api.dinheiro(SALARIO_FUNCIONARIO)}/h · pegue no *!coletar*`);
}

function demitir(msg, c, pessoa, alvo) {
    if (!alvo || !funcionariosDe(c).includes(alvo)) return msg.reply('🦄 Use assim: *!demitir @pessoa* (ela precisa trabalhar na sua startup). Veja o time com *!funcionarios*.');
    mudarTime(c, funcionariosDe(c).filter((x) => x !== alvo));
    const v = api.conta(msg.from, alvo);
    const salario = salarioAcumulado(v); // paga o que já trabalhou
    if (salario > 0) v.saldo += salario;
    delete v.trabalhaPara; delete v.salarioDesde;
    api.salvar();
    return msg.reply(`📦 ${api.marcar(alvo)} foi demitido(a) da Startup.${salario > 0 ? ` Recebeu ${api.dinheiro(salario)} das horas trabalhadas.` : ''}`, undefined, { mentions: [alvo] });
}

function pedirDemissao(msg, c, pessoa) {
    conferirVinculo(msg.from, c, pessoa);
    if (!c.trabalhaPara) return msg.reply('🦄 Você não trabalha em nenhuma startup.');
    const chefe = api.conta(msg.from, c.trabalhaPara);
    mudarTime(chefe, funcionariosDe(chefe).filter((x) => x !== pessoa));
    const salario = salarioAcumulado(c);
    if (salario > 0) c.saldo += salario;
    delete c.trabalhaPara; delete c.salarioDesde;
    api.salvar();
    return msg.reply(`👋 Você pediu demissão da Startup de ${chefe.nome || 'alguém'}.${salario > 0 ? ` Recebeu ${api.dinheiro(salario)} das horas trabalhadas.` : ''}`);
}

// ---------- 🎯 Missões da empresa (#211) ----------
// Toda semana a startup recebe uma meta de EQUIPE. Bateu a meta: todo mundo do time ganha um bônus.
const PREMIO_MISSAO = 40000;
const MISSOES = {
    trabalhar: { nome: 'Bater ponto', emoji: '⏰', texto: (m) => `o time faz ${m} *!trabalhar*`, porPessoa: 12 },
    qualquer: { nome: 'Hora extra', emoji: '💪', texto: (m) => `o time faz ${m} atividades (trabalhar, crime, uber, freela...)`, porPessoa: 25 },
    crime: { nome: 'Serviço sujo', emoji: '🦹', texto: (m) => `o time faz ${m} *!crime* que deem certo`, porPessoa: 6 },
    dinheiro: { nome: 'Faturamento', emoji: '📈', texto: (m) => `o time ganha ${api.dinheiro(m)} nas atividades`, porPessoa: 15000 },
};
const semanaMissao = () => Math.floor((Math.floor((agora() - 3 * H) / (24 * H)) + 3) / 7);
// Quem é o chefe do time dessa pessoa (ela mesma, se for dona da startup)
function chefeDoTime(grupo, pessoa) {
    const c = api.conta(grupo, pessoa);
    if (c.negocios && c.negocios.startup) return pessoa;
    conferirVinculo(grupo, c, pessoa);
    return c.trabalhaPara || null;
}
function missaoDe(chefe) {
    const s = semanaMissao();
    if (!chefe.missao || chefe.missao.semana !== s) {
        const tipo = api.sortear(Object.keys(MISSOES));
        const tamanho = 1 + funcionariosDe(chefe).length;
        chefe.missao = { semana: s, tipo, meta: MISSOES[tipo].porPessoa * tamanho, feito: 0, pago: false };
    }
    return chefe.missao;
}
// Chamado pelo !trabalhar, !crime, !uber...: soma na missão e paga se bateu a meta
function anotarMissao(grupo, pessoa, tipo, deuCerto, valor) {
    const idChefe = chefeDoTime(grupo, pessoa);
    if (!idChefe) return '';
    const chefe = api.conta(grupo, idChefe);
    if (!funcionariosDe(chefe).length) return ''; // missão é coisa de equipe: precisa de pelo menos 1 funcionário
    const m = missaoDe(chefe);
    if (m.pago) return '';
    if (m.tipo === 'trabalhar' && tipo === 'trabalhar') m.feito += 1;
    else if (m.tipo === 'qualquer') m.feito += 1;
    else if (m.tipo === 'crime' && tipo === 'crime' && deuCerto) m.feito += 1;
    else if (m.tipo === 'dinheiro' && deuCerto) m.feito += valor;
    else return '';
    if (m.feito < m.meta) return '';
    m.pago = true;
    const time = [idChefe, ...funcionariosDe(chefe)];
    for (const id of time) ganhar(api.conta(grupo, id), PREMIO_MISSAO);
    return `\n\n🎯🎉 *PROJETO DA STARTUP ENTREGUE!* (${MISSOES[m.tipo].emoji} ${MISSOES[m.tipo].nome})\nCada um dos ${time.length} do time ganhou *${api.dinheiro(PREMIO_MISSAO)}*! Semana que vem tem outra.`;
}
function verMissao(msg, pessoa) {
    const idChefe = chefeDoTime(msg.from, pessoa);
    if (!idChefe) return msg.reply('🎯 Projetos são para o time de uma *Startup*: o dono e os funcionários. Compre uma (*!investir startup*) ou peça pra alguém te contratar.');
    const chefe = api.conta(msg.from, idChefe);
    if (!funcionariosDe(chefe).length) return msg.reply('🎯 A startup precisa de pelo menos *1 funcionário* pra receber projetos. Contrate com *!contratar @pessoa*.');
    const m = missaoDe(chefe);
    api.salvar();
    const x = MISSOES[m.tipo];
    const pct = Math.min(1, m.feito / m.meta);
    const barra = '🟩'.repeat(Math.round(pct * 10)) + '⬜'.repeat(10 - Math.round(pct * 10));
    const feito = m.tipo === 'dinheiro' ? `${api.dinheiro(m.feito)} de ${api.dinheiro(m.meta)}` : `${m.feito}/${m.meta}`;
    return msg.reply(`🎯 *PROJETO DA SEMANA* · ${x.emoji} ${x.nome}\nMeta: ${x.texto(m.meta)}\n\n${barra} ${feito}\n` +
        (m.pago ? '✅ *Cumprida!* Semana que vem tem outra (vira na segunda).' : `🎁 Prêmio: *${api.dinheiro(PREMIO_MISSAO)} pra cada um* do time (${1 + funcionariosDe(chefe).length} pessoas)`));
}

function verFuncionarios(msg, c, pessoa) {
    if (c.negocios && c.negocios.startup) {
        const f = funcionariosDe(c);
        return msg.reply(`🦄 *SUA STARTUP* (${f.length}/${MAX_FUNCIONARIOS} funcionários)\n\n` +
            (f.length ? f.map((id, i) => `${i + 1}. ${api.conta(msg.from, id).nome || 'alguém'}`).join('\n') : '_Ninguém ainda._') +
            `\n\n💰 Rende ${api.dinheiro(NEGOCIOS.startup.porHora)}/h + *${api.dinheiro(LUCRO_POR_FUNCIONARIO)}/h por funcionário*\n` +
            `💵 Cada funcionário ganha ${api.dinheiro(SALARIO_FUNCIONARIO)}/h (a startup paga)\n\n` +
            '_Contratar: *!contratar @pessoa* · Demitir: *!demitir @pessoa*_');
    }
    if (c.trabalhaPara) {
        return msg.reply(`💼 Você trabalha na Startup de *${api.conta(msg.from, c.trabalhaPara).nome || 'alguém'}*\n💵 Salário acumulado: ${api.dinheiro(salarioAcumulado(c))} (pegue no *!coletar*)\n_Sair: *!pedirdemissao*_`);
    }
    return msg.reply(`🦄 A *Startup* custa ${api.dinheiro(NEGOCIOS.startup.preco)} e rende ${api.dinheiro(NEGOCIOS.startup.porHora)}/h. O dono pode contratar até ${MAX_FUNCIONARIOS} pessoas do grupo, que ganham ${api.dinheiro(SALARIO_FUNCIONARIO)}/h cada.`);
}

function verNegocios(msg, c) {
    c.negocios = c.negocios || {};
    const linhas = Object.entries(NEGOCIOS).map(([id, n]) => {
        const meu = c.negocios[id];
        return `${n.emoji} *${n.nome}*: ${api.dinheiro(n.preco)} · rende ${api.dinheiro(n.porHora)}/h` +
            (meu ? `\n   ✅ seu · acumulado: ${api.dinheiro(acumulado(c, id))}` : ` · *!investir ${id}*`);
    });
    return msg.reply(
        `📈 *NEGÓCIOS* (renda passiva)\n\n${linhas.join('\n')}\n\n` +
        `💰 *!coletar* pega o dinheiro de todos os seus negócios.\n_Cada um junta no máximo ${HORAS_ACUMULO}h de renda: não esquece de coletar!_` +
        (fatorRenda(c) > 1 ? `\n📈 Seu bônus de renda: +${Math.round((fatorRenda(c) - 1) * 100)}%` : ''),
    );
}

function investir(msg, c, nome) {
    c.negocios = c.negocios || {};
    const n = NEGOCIOS[nome];
    if (!n) return verNegocios(msg, c);
    if (c.negocios[nome]) return msg.reply(`${n.emoji} Você já tem ${n.nome}!`);
    if (c.saldo < n.preco) return msg.reply(`💸 ${n.nome} custa ${api.dinheiro(n.preco)} e você tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    c.saldo -= n.preco;
    c.negocios[nome] = agora();
    api.salvar();
    return msg.reply(`${n.emoji} Você agora é dono(a) de: *${n.nome}*! Rende ${api.dinheiro(n.porHora)} por hora.\nColete com *!coletar* (junta até ${HORAS_ACUMULO}h).`);
}

function coletar(msg, c, pessoa) {
    c.negocios = c.negocios || {};
    conferirVinculo(msg.from, c, pessoa);
    const salario = salarioAcumulado(c);
    if (c.trabalhaPara) c.salarioDesde = agora();
    const meus = Object.keys(c.negocios).filter((id) => NEGOCIOS[id]);
    if (!meus.length && !c.trabalhaPara) return msg.reply('📈 Você não tem nenhum negócio. Veja com *!negocios*');
    let soma = 0;
    for (const id of meus) {
        soma += acumulado(c, id);
        c.negocios[id] = agora();
    }
    if (soma < 1 && salario < 1) return msg.reply('📈 Ainda não deu tempo de render nada. Volta daqui a pouco!');
    let evento = '';
    if (Math.random() < 0.08) {
        const perda = Math.floor(soma / 2);
        soma -= perda;
        evento = `\n🧾 _O fiscal da prefeitura apareceu e levou ${api.dinheiro(perda)} de "taxa"._`;
    }
    const extra = ganhar(c, soma + salario);
    api.salvar();
    return msg.reply((soma > 0 ? `💰 Coletou ${api.dinheiro(soma)} dos seus negócios!${evento}` : '') +
        (salario > 0 ? `${soma > 0 ? '\n' : ''}💼 Salário da Startup: ${api.dinheiro(salario)}` : '') + `${extra}\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- Cassino ----------
const CASSINO =
    '🎰 *CASSINO DO GODOBERTHO*\n\n' +
    '🎡 *!roleta 100 vermelho* (ou preto, par, impar, baixo, alto, ou um número de 0 a 36)\n' +
    '💣 *!minado 100* campo minado (*!minado 100 5* = 5 bombas) · *!abrir 7* · *!levar*\n' +
    '🎲 *!dados 100* seus dados contra os da banca\n' +
    '🚀 *!foguete 100 2.5* o foguete precisa passar de 2.5x pra você ganhar 2.5x a aposta\n\n' +
    '🃏 *CARTAS*\n' +
    '🎴 *!videopoker 100* pôquer contra a máquina (*!descartar 2 4* / *!ficar*)\n' +
    '👑 *!bacara 100 banca* (ou *jogador*, ou *empate*)\n' +
    '🔼 *!hilo 100* maior ou menor (*!maior* / *!menor* / *!levar*)\n' +
    '🃏 *!blackjack 100* 21 contra a banca\n\n' +
    '🎰 *!slot 100* caça-níquel · 🪙 *!cara 100* / *!coroa 100*\n\n' +
    '_A casa sempre leva uma vantagem pequena. Aposte com moderação! 😅_';

const VERMELHOS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function jogoPermitido(msg, c) {
    const preso = api.bloqueio(c);
    if (preso) { msg.reply(preso); return false; }
    return true;
}

function roleta(msg, c, resto) {
    if (!jogoPermitido(msg, c)) return;
    const palavras = resto.map((r) => api.semAcento(r.toLowerCase()));
    // O primeiro número (ou "tudo") é o valor; a outra palavra é onde apostar
    const iValor = palavras.findIndex((r) => /^(\d+|tudo|all|allin)$/.test(r));
    const valorTexto = palavras[iValor];
    const aposta = palavras.find((r, i) => i !== iValor && /^(vermelho|preto|par|impar|baixo|alto|\d{1,2})$/.test(r));
    if (!aposta || (/^\d+$/.test(aposta) && Number(aposta) > 36)) {
        return msg.reply('🎡 Use assim: *!roleta 100 vermelho*\nOpções: vermelho, preto, par, impar, baixo (1-18), alto (19-36): paga 2x\nOu um número de 0 a 36: paga *36x*!');
    }
    const lido = api.lerAposta(c, valorTexto, '*!roleta 100 vermelho*');
    if (lido.erro) return msg.reply(`🎡 ${lido.erro}`);
    const n = Math.floor(Math.random() * 37);
    const cor = n === 0 ? '🟢' : VERMELHOS.has(n) ? '🔴' : '⚫';
    let ganhou = false;
    let paga = 2;
    if (/^\d+$/.test(aposta)) { ganhou = Number(aposta) === n; paga = 36; }
    else if (n !== 0) {
        ganhou = { vermelho: VERMELHOS.has(n), preto: !VERMELHOS.has(n), par: n % 2 === 0, impar: n % 2 === 1, baixo: n <= 18, alto: n >= 19 }[aposta];
    }
    c.saldo += ganhou ? lido.aposta * (paga - 1) : -lido.aposta;
    api.salvar();
    return msg.reply(`🎡 A roleta girou... e parou no *${cor} ${n}*!\nVocê apostou em *${aposta}*.\n\n` +
        (ganhou ? `🎉 Ganhou ${api.dinheiro(lido.aposta * paga)} (${paga}x)!` : `💸 Perdeu ${api.dinheiro(lido.aposta)}...`) +
        `\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// Campo minado: 16 casas (4×4), algumas são bombas. Cada casa boa aumenta o prêmio.
const CASAS = 16;
const NUMEROS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯'];
// Jogos em andamento ficam SALVOS no arquivo (antes ficavam só na memória e sumiam se o bot reiniciasse, #279)
function jogosSalvos(nome) {
    return {
        lista: () => (api.dados[nome] = api.dados[nome] || {}),
        get(k) { return this.lista()[k]; },
        has(k) { return !!this.lista()[k]; },
        set(k, v) { this.lista()[k] = v; },
        delete(k) { delete this.lista()[k]; },
    };
}
const minados = jogosSalvos('minadosEmAndamento'); // "grupo|pessoa" → { aposta, bombas: [], abertas: [], ate }

function multiplicadorMinado(bombas, abertas) {
    let m = 0.97;
    for (let i = 0; i < abertas; i++) m *= (CASAS - i) / (CASAS - bombas - i);
    return m;
}

function tabuleiro(j, mostrarTudo) {
    const linhas = [];
    for (let l = 0; l < 4; l++) {
        const linha = [];
        for (let col = 0; col < 4; col++) {
            const i = l * 4 + col;
            if (j.abertas.includes(i)) linha.push(j.bombas.includes(i) ? '💥' : '💎');
            else if (mostrarTudo && j.bombas.includes(i)) linha.push('💣');
            else linha.push(NUMEROS[i]);
        }
        linhas.push(linha.join(' '));
    }
    return linhas.join('\n');
}

function minado(msg, c, chave, resto) {
    if (!jogoPermitido(msg, c)) return;
    const atual = minados.get(chave);
    if (atual) return msg.reply(`💣 Você já tem um campo minado aberto!\n\n${tabuleiro(atual)}\n\n*!abrir 5* abre uma casa · *!levar* leva o prêmio`);
    const lido = api.lerAposta(c, resto[0], '*!minado 100* (ou *!minado 100 5* pra jogar com 5 bombas)');
    if (lido.erro) return msg.reply(`💣 ${lido.erro}`);
    const bombas = Math.min(Math.max(parseInt(resto[1], 10) || 3, 1), 10);
    const casas = [...Array(CASAS).keys()].sort(() => Math.random() - 0.5);
    const j = { aposta: lido.aposta, bombas: casas.slice(0, bombas), abertas: [], ate: agora() + 5 * MIN };
    c.saldo -= lido.aposta;
    minados.set(chave, j);
    api.salvar();
    return msg.reply(`💣 *CAMPO MINADO* · aposta ${api.dinheiro(lido.aposta)} · ${bombas} bomba(s)\n\n${tabuleiro(j)}\n\n` +
        `Abra uma casa: *!abrir 7*. Cada 💎 aumenta o prêmio. Achou uma 💣? Perdeu tudo.\nQuer parar? *!levar*\n_Próxima casa vale: ${multiplicadorMinado(bombas, 1).toFixed(2)}x_\n_(o jogo some em 5 min sem jogar, e a aposta junto)_`);
}

function abrir(msg, c, chave, numero) {
    const j = minados.get(chave);
    if (!j) return msg.reply(avisoJogo(c) || '💣 Você não tem campo minado aberto. Comece com *!minado 100*');
    const i = numero - 1;
    if (!(i >= 0 && i < CASAS)) return msg.reply('💣 Escolha uma casa de 1 a 16: *!abrir 7*');
    if (j.abertas.includes(i)) return msg.reply('💣 Essa casa já foi aberta! Escolha outra.');
    j.abertas.push(i);
    j.ate = agora() + 5 * MIN;
    if (j.bombas.includes(i)) {
        minados.delete(chave);
        api.salvar();
        return msg.reply(`💥 *BUM!* A casa ${numero} era bomba!\n\n${tabuleiro(j, true)}\n\nPerdeu ${api.dinheiro(j.aposta)}. Carteira: ${api.dinheiro(c.saldo)}`);
    }
    const boas = j.abertas.length;
    const mult = multiplicadorMinado(j.bombas.length, boas);
    api.salvar();
    if (boas === CASAS - j.bombas.length) return levar(msg, c, chave, '🏆 *LIMPOU O CAMPO TODO!*\n');
    return msg.reply(`💎 Casa ${numero} tá limpa!\n\n${tabuleiro(j)}\n\n💰 Prêmio agora: ${api.dinheiro(j.aposta * mult)} (${mult.toFixed(2)}x)\n` +
        `Próxima casa: ${multiplicadorMinado(j.bombas.length, boas + 1).toFixed(2)}x · *!abrir nº* ou *!levar*`);
}

function levar(msg, c, chave, titulo = '') {
    const j = minados.get(chave);
    if (!j) return msg.reply(avisoJogo(c) || '💣 Você não tem campo minado aberto.');
    if (!j.abertas.length) return msg.reply('💣 Abra pelo menos uma casa antes de levar! *!abrir 5*');
    minados.delete(chave);
    const premio = Math.floor(j.aposta * multiplicadorMinado(j.bombas.length, j.abertas.length));
    c.saldo += premio;
    api.salvar();
    return msg.reply(`${titulo}💰 Levou ${api.dinheiro(premio)}!\n\n${tabuleiro(j, true)}\n\nCarteira: ${api.dinheiro(c.saldo)}`);
}

const DADO = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
function dados(msg, c, resto) {
    if (!jogoPermitido(msg, c)) return;
    const lido = api.lerAposta(c, resto[0], '*!dados 100*');
    if (lido.erro) return msg.reply(`🎲 ${lido.erro}`);
    const rolar = () => [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    const eu = rolar();
    const banca = rolar();
    const s1 = eu[0] + eu[1];
    const s2 = banca[0] + banca[1];
    let texto;
    if (s1 > s2) { c.saldo += lido.aposta; texto = `🎉 Você ganhou ${api.dinheiro(lido.aposta)}!`; }
    else if (s1 < s2) { c.saldo -= lido.aposta; texto = `💸 A banca ganhou. Perdeu ${api.dinheiro(lido.aposta)}.`; }
    else { const meia = Math.floor(lido.aposta / 2); c.saldo -= meia; texto = `🤝 Empate! A banca fica com metade: perdeu ${api.dinheiro(meia)}.`; }
    api.salvar();
    return msg.reply(`🎲 *DADOS*\nVocê: ${DADO[eu[0]]} ${DADO[eu[1]]} = *${s1}*\nBanca: ${DADO[banca[0]]} ${DADO[banca[1]]} = *${s2}*\n\n${texto}\nCarteira: ${api.dinheiro(c.saldo)}`);
}

function foguete(msg, c, resto) {
    if (!jogoPermitido(msg, c)) return;
    const alvoTexto = resto.find((r, i) => i > 0 && /^\d+([.,]\d+)?x?$/i.test(r));
    const alvo = parseFloat(String(alvoTexto || '').replace(',', '.'));
    if (!alvo || alvo < 1.1 || alvo > 1000) {
        return msg.reply('🚀 Use assim: *!foguete 100 2.5*\nO foguete sobe e explode num ponto surpresa. Se ele passar do seu número (de 1.1 a 1000), você ganha a aposta vezes esse número!\n_Acima de 100x, a aposta máxima é R$ 1.000._');
    }
    const lido = api.lerAposta(c, resto[0], '*!foguete 100 2.5*');
    if (lido.erro) return msg.reply(`🚀 ${lido.erro}`);
    if (alvo > 100 && lido.aposta > 1000) return msg.reply('🚀 Pra mirar acima de *100x*, a aposta máxima é *R$ 1.000* (senão alguém vira bilionário num clique 😅).');
    // Ponto da explosão: 3% das vezes explode logo; quanto mais alto, mais raro
    const explodiu = Math.max(1, Math.floor((97 / (1 - Math.random())) ) / 100);
    const ganhou = explodiu >= alvo;
    const premio = Math.floor(lido.aposta * alvo);
    c.saldo += ganhou ? premio - lido.aposta : -lido.aposta;
    api.salvar();
    return msg.reply(`🚀 O foguete subiu... 1x... ${Math.min(explodiu, alvo).toFixed(2)}x... ${ganhou ? '' : '💥 '}e explodiu em *${explodiu.toFixed(2)}x*!\nSeu alvo: *${alvo}x*\n\n` +
        (ganhou ? `🎉 Ganhou ${api.dinheiro(premio)}!` : `💸 Perdeu ${api.dinheiro(lido.aposta)}...`) + `\nCarteira: ${api.dinheiro(c.saldo)}`);
}


// ---------- Jogos de carta do cassino ----------
const NAIPES = ['♠️', '♥️', '♦️', '♣️'];
const NOMES_VALOR = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function baralho() {
    const b = [];
    for (let v = 1; v <= 13; v++) for (const n of NAIPES) b.push({ v, n });
    return b.sort(() => Math.random() - 0.5);
}
const carta = (c) => `${NOMES_VALOR[c.v]}${c.n}`;

// ---- Video pôquer (Jacks or Better): 5 cartas, troca as que quiser, paga pela mão ----
const TABELA_POKER = [
    ['royal', '👑 ROYAL FLUSH', 250], ['straightflush', '🌈 STRAIGHT FLUSH', 50], ['quadra', '🍀 QUADRA', 25],
    ['full', '🏠 FULL HOUSE', 8], ['flush', '♦️ FLUSH (5 do mesmo naipe)', 5], ['sequencia', '📈 SEQUÊNCIA', 4],
    ['trinca', '🎯 TRINCA', 3], ['doispares', '✌️ DOIS PARES', 2], ['valetes', '🤵 PAR DE J, Q, K OU A', 1],
];
function avaliarMao(cartas) {
    const vals = cartas.map((c) => c.v).sort((a, b) => a - b);
    const cont = {};
    for (const v of vals) cont[v] = (cont[v] || 0) + 1;
    const grupos = Object.values(cont).sort((a, b) => b - a);
    const flush = cartas.every((c) => c.n === cartas[0].n);
    const distintos = Object.keys(cont).length === 5;
    const royalSeq = distintos && vals.join() === '1,10,11,12,13';
    const seq = distintos && (vals[4] - vals[0] === 4 || royalSeq);
    if (flush && royalSeq) return 'royal';
    if (flush && seq) return 'straightflush';
    if (grupos[0] === 4) return 'quadra';
    if (grupos[0] === 3 && grupos[1] === 2) return 'full';
    if (flush) return 'flush';
    if (seq) return 'sequencia';
    if (grupos[0] === 3) return 'trinca';
    if (grupos[0] === 2 && grupos[1] === 2) return 'doispares';
    if (Object.entries(cont).some(([v, n]) => n === 2 && (Number(v) >= 11 || Number(v) === 1))) return 'valetes';
    return null;
}
const pokers = new Map(); // "grupo|pessoa" → { aposta, mao, baralho, ate }
const maoTexto = (mao) => mao.map((c, i) => `${i + 1}️⃣ ${carta(c)}`).join('   ');

function videopoker(msg, c, chave, resto) {
    if (!jogoPermitido(msg, c)) return;
    const atual = pokers.get(chave);
    if (atual && atual.ate > agora()) return msg.reply(`🎴 Você já tem uma mão aberta:\n\n${maoTexto(atual.mao)}\n\n*!descartar 2 4* troca essas cartas · *!ficar* fica com todas`);
    const lido = api.lerAposta(c, resto[0], '*!videopoker 100*');
    if (lido.erro) return msg.reply(`🎴 ${lido.erro}`);
    const b = baralho();
    const j = { aposta: lido.aposta, mao: b.splice(0, 5), baralho: b, ate: agora() + 5 * MIN };
    c.saldo -= lido.aposta;
    pokers.set(chave, j);
    api.salvar();
    const agoraTem = avaliarMao(j.mao);
    return msg.reply(`🎴 *VIDEO PÔQUER* · aposta ${api.dinheiro(lido.aposta)}\n\n${maoTexto(j.mao)}\n\n` +
        (agoraTem ? `_Você já tem: ${TABELA_POKER.find((t) => t[0] === agoraTem)[1]}_\n` : '') +
        'Escolha as cartas pra *trocar*: *!descartar 2 4* (ou *!ficar* pra manter todas)\n' +
        '_Paga: par de J/Q/K/A 1x · dois pares 2x · trinca 3x · sequência 4x · flush 5x · full 8x · quadra 25x · straight flush 50x · royal 250x_');
}

function descartar(msg, c, chave, resto, ficar) {
    const j = pokers.get(chave);
    if (!j || j.ate < agora()) { pokers.delete(chave); return msg.reply('🎴 Você não tem mão de pôquer aberta. Comece com *!videopoker 100*'); }
    const posicoes = ficar ? [] : [...new Set(resto.join(' ').match(/[1-5]/g) || [])].map(Number);
    if (!ficar && !posicoes.length) return msg.reply('🎴 Diga quais cartas trocar: *!descartar 2 4* (ou *!ficar* pra manter todas)');
    for (const p of posicoes) j.mao[p - 1] = j.baralho.pop();
    pokers.delete(chave);
    const resultado = avaliarMao(j.mao);
    const linha = TABELA_POKER.find((t) => t[0] === resultado);
    const premio = linha ? j.aposta * linha[2] : 0;
    c.saldo += premio;
    api.salvar();
    return msg.reply(`🎴 *VIDEO PÔQUER*${posicoes.length ? ` (trocou ${posicoes.length})` : ''}\n\n${maoTexto(j.mao)}\n\n` +
        (linha ? `${linha[1]}! ${premio > j.aposta ? `Ganhou ${api.dinheiro(premio)} (${linha[2]}x)` : 'Recebeu a aposta de volta'} 🎉` : `😕 Nada... perdeu ${api.dinheiro(j.aposta)}`) +
        `\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// ---- Bacará: aposta em jogador, banca ou empate ----
const pontoBacara = (cartas) => cartas.reduce((s, c) => s + (c.v >= 10 ? 0 : c.v), 0) % 10;
function bacara(msg, c, resto) {
    if (!jogoPermitido(msg, c)) return;
    const palavras = resto.map((r) => api.semAcento(r.toLowerCase()));
    const lado = palavras.map((r) => ({ jogador: 'jogador', player: 'jogador', banca: 'banca', banker: 'banca', empate: 'empate', tie: 'empate' }[r])).find(Boolean);
    if (!lado) return msg.reply('👑 *BACARÁ*: Use assim: *!bacara 100 banca* (ou *jogador*, ou *empate*)\nQuem chegar mais perto de 9 ganha. Jogador paga 2x, banca paga 1,95x, empate paga 9x!');
    const lido = api.lerAposta(c, palavras.find((r) => /^(\d+|tudo|all|allin)$/.test(r)), '*!bacara 100 banca*');
    if (lido.erro) return msg.reply(`👑 ${lido.erro}`);
    const b = baralho();
    const jog = [b.pop(), b.pop()];
    const ban = [b.pop(), b.pop()];
    // Regras oficiais da terceira carta
    if (pontoBacara(jog) < 8 && pontoBacara(ban) < 8) {
        let terceira = null;
        if (pontoBacara(jog) <= 5) { terceira = b.pop(); jog.push(terceira); }
        const pb = pontoBacara(ban);
        const t = terceira ? (terceira.v >= 10 ? 0 : terceira.v) : null;
        const bancaCompra = terceira === null ? pb <= 5
            : pb <= 2 || (pb === 3 && t !== 8) || (pb === 4 && t >= 2 && t <= 7) || (pb === 5 && t >= 4 && t <= 7) || (pb === 6 && (t === 6 || t === 7));
        if (bancaCompra) ban.push(b.pop());
    }
    const pj = pontoBacara(jog);
    const pb = pontoBacara(ban);
    const venceu = pj > pb ? 'jogador' : pb > pj ? 'banca' : 'empate';
    let premio = 0;
    if (lado === venceu) premio = Math.floor(lido.aposta * { jogador: 2, banca: 1.95, empate: 9 }[lado]);
    else if (venceu === 'empate') premio = lido.aposta; // empate devolve quem apostou em jogador/banca
    c.saldo += premio - lido.aposta;
    api.salvar();
    return msg.reply(`👑 *BACARÁ* · você apostou em *${lado}*\n\n🙋 Jogador: ${jog.map(carta).join(' ')} = *${pj}*\n🏦 Banca: ${ban.map(carta).join(' ')} = *${pb}*\n\n` +
        (venceu === 'empate' ? '🤝 *EMPATE!* ' : `🏆 *${venceu === 'jogador' ? 'JOGADOR' : 'BANCA'} VENCEU!* `) +
        (premio > lido.aposta ? `Ganhou ${api.dinheiro(premio)} 🎉` : premio === lido.aposta ? 'Sua aposta voltou.' : `Perdeu ${api.dinheiro(lido.aposta)}...`) +
        `\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// Jogo parado por mais de 5 min (ou bot reiniciou e passou do tempo): NINGUÉM perde à toa (#286).
// Se já tinha aberto casa / acertado carta, o bot leva o prêmio pra pessoa; se não, devolve a aposta.
function vencerJogos() {
    let mudou = false;
    for (const [nome, jogos] of [['minado', minados], ['hilo', hilos]]) {
        for (const [chave, j] of Object.entries(jogos.lista())) {
            if (j.ate > agora()) continue;
            const [grupo, pessoa] = chave.split('|');
            const c = api.conta(grupo, pessoa);
            const andou = nome === 'minado' ? j.abertas.length : j.acertos;
            const mult = nome === 'minado' ? multiplicadorMinado(j.bombas.length, j.abertas.length) : j.mult;
            const valor = andou ? Math.floor(j.aposta * mult) : j.aposta;
            c.saldo += valor;
            c.avisoJogo = (nome === 'minado' ? '💣 Seu campo minado' : '🃏 Seu maior ou menor') + ' ficou parado e acabou. ' +
                (andou ? `Levei o prêmio pra você: *${api.dinheiro(valor)}* 💰` : `Devolvi a aposta: *${api.dinheiro(valor)}*`);
            jogos.delete(chave);
            mudou = true;
        }
    }
    if (mudou) api.salvar();
}
function avisoJogo(c) {
    const t = c.avisoJogo;
    if (!t) return '';
    delete c.avisoJogo;
    api.salvar();
    return t;
}

// ---- Maior ou menor: adivinha se a próxima carta é maior ou menor, e vai dobrando ----
const hilos = jogosSalvos('hilosEmAndamento'); // "grupo|pessoa" → { aposta, mult, atual, ate, acertos }
const novaCartaHilo = () => ({ v: 1 + Math.floor(Math.random() * 13), n: NAIPES[Math.floor(Math.random() * 4)] });
// Quanto paga acertar: igual dá derrota, então a casa tem uma vantagem pequena
const pagaMaior = (v) => (v >= 13 ? 0 : 0.97 * 13 / (13 - v));
const pagaMenor = (v) => (v <= 1 ? 0 : 0.97 * 13 / (v - 1));
function textoHilo(j) {
    const ma = pagaMaior(j.atual.v);
    const me = pagaMenor(j.atual.v);
    return `🃏 Carta: *${carta(j.atual)}*\n💰 Prêmio agora: ${api.dinheiro(j.aposta * j.mult)}\n\n` +
        `${ma ? `🔼 *!maior* (paga ${ma.toFixed(2)}x)` : '🔼 _não tem carta maior que K_'}\n${me ? `🔽 *!menor* (paga ${me.toFixed(2)}x)` : '🔽 _não tem carta menor que A_'}\n` +
        `${j.acertos ? '💼 *!levar* leva o prêmio\n' : ''}_(A é a menor, K é a maior. Se vier igual, perdeu!)_`;
}

function hilo(msg, c, chave, resto) {
    if (!jogoPermitido(msg, c)) return;
    const atual = hilos.get(chave);
    if (atual) return msg.reply(textoHilo(atual));
    const lido = api.lerAposta(c, resto[0], '*!hilo 100*');
    if (lido.erro) return msg.reply(`🃏 ${lido.erro}`);
    c.saldo -= lido.aposta;
    const j = { aposta: lido.aposta, mult: 1, atual: novaCartaHilo(), ate: agora() + 5 * MIN, acertos: 0 };
    hilos.set(chave, j);
    api.salvar();
    return msg.reply(`🃏 *MAIOR OU MENOR* · aposta ${api.dinheiro(lido.aposta)}\n\n${textoHilo(j)}`);
}

function palpiteHilo(msg, c, chave, maior) {
    const j = hilos.get(chave);
    if (!j) return msg.reply(avisoJogo(c) || '🃏 Você não tem jogo de maior ou menor aberto. Comece com *!hilo 100*');
    const paga = maior ? pagaMaior(j.atual.v) : pagaMenor(j.atual.v);
    if (!paga) return msg.reply(`🃏 Não tem carta ${maior ? 'maior que K' : 'menor que A'}! Escolha o outro.`);
    const antes = j.atual;
    const nova = novaCartaHilo();
    const acertou = maior ? nova.v > antes.v : nova.v < antes.v;
    if (!acertou) {
        hilos.delete(chave);
        api.salvar();
        return msg.reply(`🃏 ${carta(antes)} → *${carta(nova)}*\n\n💥 Errou! Perdeu ${api.dinheiro(j.aposta)}.\nCarteira: ${api.dinheiro(c.saldo)}`);
    }
    j.mult = Math.min(j.mult * paga, 1000);
    j.atual = nova;
    j.acertos += 1;
    j.ate = agora() + 5 * MIN;
    api.salvar();
    return msg.reply(`🃏 ${carta(antes)} → *${carta(nova)}* ✅ Acertou!\n\n${textoHilo(j)}`);
}

function levarHilo(msg, c, chave) {
    const j = hilos.get(chave);
    if (!j.acertos) return msg.reply('🃏 Acerte pelo menos uma antes de levar!');
    hilos.delete(chave);
    const premio = Math.floor(j.aposta * j.mult);
    c.saldo += premio;
    api.salvar();
    return msg.reply(`🃏 💰 Levou ${api.dinheiro(premio)} (${j.mult.toFixed(2)}x, ${j.acertos} acerto(s))!\nCarteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- Recompensa pela cabeça ----------
// O dinheiro sai da sua conta na hora (+10% de taxa). Quem ROUBAR a pessoa com sucesso
// ou ganhar dela num !x1 leva tudo. Se ninguém pegar em 48h, volta metade pra quem pagou.
const HORAS_RECOMPENSA = 48;

function recompensasDo(grupo) {
    api.dados.recompensas = api.dados.recompensas || {};
    api.dados.recompensas[grupo] = api.dados.recompensas[grupo] || {};
    const g = api.dados.recompensas[grupo];
    // Vencidas: devolve metade pra quem pagou
    for (const [alvo, lista] of Object.entries(g)) {
        g[alvo] = lista.filter((r) => {
            if (r.ate > agora()) return true;
            api.conta(grupo, r.quem).banco += Math.floor(r.valor / 2);
            return false;
        });
        if (!g[alvo].length) delete g[alvo];
    }
    return g;
}

function colocarRecompensa(msg, c, pessoa, alvo, valorTexto) {
    const valor = parseInt(valorTexto, 10);
    if (!alvo || !valor) return msg.reply('🎯 Use assim: *!recompensa @pessoa 5000*\nQuem roubar essa pessoa (ou ganhar dela no *!x1*) leva o prêmio! Veja as recompensas com *!recompensas*');
    if (alvo === pessoa) return msg.reply('🎯 Recompensa pela própria cabeça? Kkkkk não');
    if (valor < 500) return msg.reply(`🎯 A recompensa mínima é ${api.dinheiro(500)}.`);
    const custo = Math.round(valor * 1.1);
    if (api.total(c) < custo) return msg.reply(`🎯 Custa ${api.dinheiro(custo)} (o prêmio + 10% de taxa) e você tem ${api.dinheiro(api.total(c))}.`);
    api.tirar(c, custo);
    const g = recompensasDo(msg.from);
    g[alvo] = g[alvo] || [];
    g[alvo].push({ quem: pessoa, valor, ate: agora() + HORAS_RECOMPENSA * H });
    api.salvar();
    const totalCabeca = g[alvo].reduce((s, r) => s + r.valor, 0);
    return msg.reply(
        `🎯 *PROCURA-SE!* 🤠\n${api.marcar(alvo)} agora vale *${api.dinheiro(totalCabeca)}*!\n\n` +
        `Quem roubar essa pessoa com sucesso (*!roubar*) ou ganhar dela no *!x1* leva tudo.\n_Vale por ${HORAS_RECOMPENSA}h. Se ninguém pegar, metade volta pra quem pagou._`,
        undefined, { mentions: [alvo] },
    );
}

function verRecompensas(msg) {
    const g = recompensasDo(msg.from);
    api.salvar();
    const lista = Object.entries(g).map(([alvo, rs]) => [alvo, rs.reduce((s, r) => s + r.valor, 0)]).sort((a, b) => b[1] - a[1]);
    if (!lista.length) return msg.reply('🎯 Ninguém está sendo procurado... por enquanto. Coloque com *!recompensa @pessoa 5000*');
    return msg.reply(`🎯 *PROCURADOS DO GRUPO* 🤠\n\n${lista.map(([a, v], i) => `${i + 1}. ${api.marcar(a)}: ${api.dinheiro(v)}`).join('\n')}\n\n_Pega roubando (*!roubar*) ou no *!x1*_`,
        undefined, { mentions: lista.map(([a]) => a) });
}

// Chamado quando alguém roubou/venceu o alvo. Dá a recompensa e devolve o texto ('' se não tinha).
function pegarRecompensa(grupo, alvo, quem) {
    const g = recompensasDo(grupo);
    const lista = g[alvo];
    if (!lista || !lista.length) return '';
    const valor = lista.reduce((s, r) => s + r.valor, 0);
    delete g[alvo];
    const c = api.conta(grupo, quem);
    const extra = ganhar(c, valor);
    return `\n\n🎯 *RECOMPENSA COLETADA!* Você levou ${api.dinheiro(valor)} pela cabeça de ${api.marcar(alvo)}! 🤠${extra}`;
}

// ---------- Duelo (x1) ----------
const duelos = new Map(); // grupo → { a, b, valor, fase, ate, timer }

function x1(msg, c, pessoa, alvo, valorTexto, client) {
    const valor = parseInt(valorTexto, 10);
    if (!alvo || !valor || valor < 10) return msg.reply('🤠 Use assim: *!x1 @pessoa 500*\nA pessoa responde *!topar* ou *!arregar*. Depois o bot grita *ATIRA!* e quem escrever *pow* primeiro leva o dinheiro dos dois!');
    if (alvo === pessoa) return msg.reply('🤠 Duelo contra você mesmo? Vai atirar no espelho?');
    if (!jogoPermitido(msg, c)) return;
    const atual = duelos.get(msg.from);
    if (atual && atual.ate > agora()) return msg.reply('🤠 Já tem um duelo rolando neste grupo. Espera acabar!');
    if (c.saldo < valor) return msg.reply(`🤠 Você só tem ${api.dinheiro(c.saldo)} na carteira.`);
    const v = api.conta(msg.from, alvo);
    if (v.saldo < valor) return msg.reply(`🤠 ${api.marcar(alvo)} só tem ${api.dinheiro(Math.max(v.saldo, 0))} na carteira. Não dá pra apostar isso.`, undefined, { mentions: [alvo] });
    duelos.set(msg.from, { a: pessoa, b: alvo, valor, fase: 'convite', ate: agora() + 2 * MIN, client });
    return msg.reply(`🤠 *DUELO!* ${c.nome || 'Alguém'} desafiou ${api.marcar(alvo)} pra um *x1* valendo ${api.dinheiro(valor)}!\n\n` +
        `${api.marcar(alvo)}, manda *!topar* ou *!arregar* (2 min).\n_Quando eu gritar ATIRA, quem escrever *pow* primeiro ganha. Quem atirar antes da hora perde!_`,
        undefined, { mentions: [alvo] });
}

function responderDuelo(msg, pessoa, topou) {
    const d = duelos.get(msg.from);
    if (!d || d.ate < agora() || d.fase !== 'convite' || d.b !== pessoa) return msg.reply('🤠 Não tem nenhum duelo esperando por você.');
    if (!topou) {
        duelos.delete(msg.from);
        return msg.reply(`🐔 ${api.marcar(pessoa)} *ARREGOU!* Có có có...`, undefined, { mentions: [pessoa] });
    }
    const ca = api.conta(msg.from, d.a);
    const cb = api.conta(msg.from, d.b);
    if (ca.saldo < d.valor || cb.saldo < d.valor) { duelos.delete(msg.from); return msg.reply('🤠 Alguém gastou o dinheiro antes do duelo. Cancelado!'); }
    ca.saldo -= d.valor;
    cb.saldo -= d.valor;
    api.salvar();
    d.fase = 'preparar';
    d.ate = agora() + 2 * MIN;
    const grupo = msg.from;
    d.timer = setTimeout(() => {
        if (duelos.get(grupo) !== d) return;
        d.fase = 'atira';
        d.client.sendMessage(grupo, '🔥🔫 *ATIRA!!!* 🔫🔥 (escreve *pow*)').catch(() => {});
        // Ninguém atirou em 30s: devolve o dinheiro
        d.timer = setTimeout(() => {
            if (duelos.get(grupo) !== d) return;
            duelos.delete(grupo);
            ca.saldo += d.valor;
            cb.saldo += d.valor;
            api.salvar();
            d.client.sendMessage(grupo, '🌵 Ninguém atirou... os dois fugiram de medo. Dinheiro devolvido.').catch(() => {});
        }, 30000);
    }, 3000 + Math.random() * 6000);
    return msg.reply(`🤠 ${api.marcar(d.a)} e ${api.marcar(d.b)} ficam de costas... dão 10 passos...\n\n⏳ *Preparar...* (NÃO atira ainda!)`, undefined, { mentions: [d.a, d.b] });
}

// Escreveram "pow" durante um duelo? Devolve true se era um tiro.
// ---------- 🔫 Matador de aluguel (#199) ----------
// Caro, mas costuma dar certo: a vítima pode morrer (cemitério) ou sobreviver no hospital.
// Se o matador for pego, ele entrega quem pagou e quem contratou vai preso.
const MATADOR = { preco: 50000, morre: 0.55, hospital: 0.3, horasMorto: 4, horasHospital: 2, horasPreso: 3, porDia: 2, protecao: 24 * H };
function matador(msg, c, pessoa, alvo) {
    if (!alvo) {
        return msg.reply(`🔫 *MATADOR DE ALUGUEL*\nUse: *!matador @pessoa* · custa ${api.dinheiro(MATADOR.preco)}\n\n` +
            `⚰️ ${MATADOR.morre * 100}%: a pessoa morre e fica ${MATADOR.horasMorto}h no cemitério\n` +
            `🏥 ${MATADOR.hospital * 100}%: ela sobrevive, mas fica ${MATADOR.horasHospital}h no hospital\n` +
            `🚔 ${Math.round((1 - MATADOR.morre - MATADOR.hospital) * 100)}%: o matador é pego, entrega você e você fica ${MATADOR.horasPreso}h preso\n\n` +
            `🦺 Colete salva a vítima · 🩹 Kit médico tira do hospital/cemitério\n_${MATADOR.porDia} contratos por dia, e quem foi alvo fica protegido por 24h_`);
    }
    if (alvo === pessoa) return msg.reply('🔫 Contratar um matador contra você mesmo? Vai procurar ajuda, amigo 🫂');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    c.contratosMatador = (c.contratosMatador || []).filter((t) => agora() - t < 24 * H);
    if (c.contratosMatador.length >= MATADOR.porDia) {
        const falta = c.contratosMatador[0] + 24 * H - agora();
        return msg.reply(`🔫 Você já contratou ${MATADOR.porDia} serviços hoje. O matador volta a atender em *${api.tempoTexto(falta)}*.`);
    }
    const v = api.conta(msg.from, alvo);
    const nome = v.nome || 'essa pessoa';
    if (api.bloqueio(v)) return msg.reply(`🔫 ${nome} já está fora de combate (hospital, cadeia ou cemitério). Deixa a pessoa em paz um pouco 😅`);
    const protegido = (v.alvoMatadorEm || 0) + MATADOR.protecao - agora();
    if (protegido > 0) return msg.reply(`🔫 ${nome} já foi alvo de um matador hoje e está com segurança reforçada. Tenta em *${api.tempoTexto(protegido)}*.`);
    if (api.total(c) < MATADOR.preco) return msg.reply(`🔫 O matador cobra ${api.dinheiro(MATADOR.preco)} adiantado. Você tem ${api.dinheiro(Math.max(api.total(c), 0))}.`);
    api.tirar(c, MATADOR.preco);
    c.contratosMatador.push(agora());
    v.alvoMatadorEm = agora();
    const mencoes = { mentions: [alvo] };
    if (v.coleteBala) { // #297: só o colete à prova de bala (R$ 100 mil) segura matador
        delete v.coleteBala;
        api.salvar();
        return msg.reply(`🔫💥 O matador atirou em ${api.marcar(alvo)}... mas a bala parou no *COLETE À PROVA DE BALA* 🛡️! Ela saiu só com o susto.\n_(o colete quebrou; você perdeu os ${api.dinheiro(MATADOR.preco)})_`, undefined, mencoes);
    }
    const sorte = Math.random();
    let texto;
    if (sorte < MATADOR.morre) {
        const horas = MATADOR.horasMorto * fatorHospital(v);
        bloquear(v, horas, '💀 Você está *morto* (um matador de aluguel te pegou)');
        texto = `🔫⚰️ *SERVIÇO FEITO.* Um matador misterioso pegou ${api.marcar(alvo)}, que vai passar *${horas}h no cemitério*.\n_Só um 🩹 kit médico traz de volta antes._`;
    } else if (sorte < MATADOR.morre + MATADOR.hospital) {
        const horas = MATADOR.horasHospital * fatorHospital(v);
        bloquear(v, horas, '🏥 Você está no *hospital* (sobreviveu a um matador de aluguel)');
        texto = `🔫🏥 O matador acertou ${api.marcar(alvo)}, mas a pessoa é dura na queda e *sobreviveu*! Vai ficar *${horas}h no hospital*.`;
    } else {
        bloquear(c, MATADOR.horasPreso, '🚔 Você está *preso* (o matador que você contratou te entregou)');
        texto = `🔫🚔 *DEU RUIM!* A polícia pegou o matador antes do serviço, e ele abriu o bico: quem pagou foi *${c.nome || 'você'}*!\n` +
            `Você vai ficar *${MATADOR.horasPreso}h preso* e perdeu os ${api.dinheiro(MATADOR.preco)}. ${api.marcar(alvo)} agradece 😎`;
    }
    api.salvar();
    return msg.reply(texto, undefined, mencoes);
}

function talvezTiro(msg, pessoa) {
    const d = duelos.get(msg.from);
    if (!d || !['preparar', 'atira'].includes(d.fase) || ![d.a, d.b].includes(pessoa)) return false;
    if (!/^!?(pow+|pou+|bang+|pew+)!*$/i.test((msg.body || '').trim())) return false;
    clearTimeout(d.timer);
    duelos.delete(msg.from);
    const outro = pessoa === d.a ? d.b : d.a;
    const queimou = d.fase === 'preparar';
    const vencedor = queimou ? outro : pessoa;
    const perdedor = queimou ? pessoa : outro;
    const premio = Math.floor(d.valor * 2 * 0.95); // 5% fica com o "juiz"
    const cv = api.conta(msg.from, vencedor);
    cv.saldo += premio;
    const recompensa = pegarRecompensa(msg.from, perdedor, vencedor);
    api.salvar();
    msg.reply(
        (queimou ? `🤦 ${api.marcar(pessoa)} atirou *ANTES DA HORA* e acertou o próprio pé!\n\n` : `💥 *POW!* ${api.marcar(vencedor)} foi mais rápido!\n\n`) +
        `🏆 ${api.marcar(vencedor)} venceu o duelo e levou ${api.dinheiro(premio)}! ⚰️ ${api.marcar(perdedor)} já era.` + recompensa,
        undefined, { mentions: [vencedor, perdedor] },
    ).catch(() => {});
    return true;
}

// ---------- Assalto a banco (com puzzle) ----------
const ALVOS = {
    lojinha: { // #163: assalto pequeno pra quem tá começando
        nome: 'Lojinha de conveniência', artigo: 'à', emoji: '🏪', premio: [800, 2000], digitos: 2, tentativas: 6, horas: 1, minimo: 1,
        fuga: 0.9, preso: 1, itens: { mascara: 1 }, gasta: [],
    },
    loterica: {
        nome: 'Lotérica', artigo: 'à', emoji: '🎟️', premio: [3000, 7000], digitos: 3, tentativas: 7, horas: 2, minimo: 1,
        fuga: 0.85, preso: 1, itens: { mascara: 1 }, gasta: [],
    },
    banco: {
        nome: 'Banco', artigo: 'ao', emoji: '🏦', premio: [12000, 30000], digitos: 4, tentativas: 8, horas: 6, minimo: 1,
        fuga: 0.7, preso: 3, itens: { mascara: 1 }, gasta: [],
    },
    carroforte: { // #208: assalto bom pra bando pequeno (2 pessoas)
        nome: 'Carro-forte', artigo: 'ao', emoji: '🚚', premio: [35000, 80000], digitos: 4, tentativas: 8, horas: 12, minimo: 2,
        fuga: 0.65, preso: 4, itens: { mascara: 1, c4: 1 }, gasta: ['c4'],
    },
    suico: { // enigma dos guardas mentirosos
        nome: 'Banco Suíço', artigo: 'ao', emoji: '🇨🇭', premio: [90000, 200000], digitos: 4, tentativas: 8, horas: 24, minimo: 2,
        fuga: 0.6, preso: 6, itens: { mascara: 1, notebook: 1 }, gasta: [], etapas: ['guardas', 'cofre'], guardas: [4, 1],
    },
    central: {
        nome: 'Banco Central', artigo: 'ao', emoji: '🏛️', premio: [60000, 150000], digitos: 4, tentativas: 7, horas: 24, minimo: 3,
        fuga: 0.6, preso: 6, itens: { mascara: 1, c4: 1, notebook: 1 }, gasta: ['c4'], hack: true,
    },
    espanha: {
        nome: 'Banco da Espanha', artigo: 'ao', emoji: '🇪🇸', premio: [250000, 600000], digitos: 5, tentativas: 10, horas: 48, minimo: 4,
        fuga: 0.5, preso: 12, itens: { mascara: 1, c4: 2, notebook: 1, carro: 1 }, gasta: ['c4', 'c4'], hack: true, // o carro é gasto na fuga
    },
    cassino: { // jogo das fichas contra o sistema de segurança
        nome: 'Cassino', artigo: 'ao', emoji: '🎰', premio: [150000, 320000], digitos: 4, tentativas: 7, horas: 24, minimo: 3,
        fuga: 0.55, preso: 8, itens: { mascara: 1, c4: 1 }, gasta: ['c4'], etapas: ['fichas', 'enigma', 'cofre'],
    },
    moeda: { // hack + sequência de números + cofre de 5
        nome: 'Casa da Moeda', artigo: 'à', emoji: '🪙', premio: [200000, 450000], digitos: 5, tentativas: 10, horas: 36, minimo: 3,
        fuga: 0.5, preso: 10, itens: { mascara: 1, c4: 1, notebook: 1 }, gasta: ['c4'], etapas: ['hack', 'enigma', 'sequencia', 'cofre'],
    },
    noel: { // 🎄 só existe no Natal (24 a 26/12): enigma + cofre
        nome: 'Trenó do Papai Noel', artigo: 'ao', emoji: '🎅', premio: [80000, 200000], digitos: 4, tentativas: 8, horas: 12, minimo: 2,
        fuga: 0.6, preso: 4, itens: { mascara: 1 }, gasta: [], etapas: ['enigma', 'cofre'], natal: true,
    },
    reserva: { // 💰 GRANDE GOLPE (#211): todas as etapas, cofre de 6 números, 4+ pessoas
        nome: 'Reserva Federal', artigo: 'à', emoji: '💰', premio: [500000, 1000000], digitos: 6, tentativas: 10, horas: 72, minimo: 4,
        fuga: 0.6, preso: 24, itens: { mascara: 1, c4: 2, notebook: 1, carro: 1 }, gasta: ['c4', 'c4'],
        etapas: ['hack', 'guardas', 'enigma', 'fichas', 'sequencia', 'cofre'], guardas: [5, 2], grandeGolpe: true,
    },
};
const NOMES_ETAPA = { hack: '💻 hack', guardas: '💂 guardas mentirosos', fichas: '🎲 fichas', sequencia: '🔢 sequência', enigma: '🧩 enigma', cofre: '🔐 cofre' };
const etapasDe = (a) => a.etapas || (a.hack ? ['hack', 'cofre'] : ['cofre']);
const alvoExiste = (a) => a && (!a.natal || require('./util').ehNatal()); // o Noel só aparece no Natal
const APELIDOS_ALVO = { papainoel: 'noel', papai: 'noel', treno: 'noel', 'trenó': 'noel', natal: 'noel', santa: 'noel', bancosuico: 'suico', suica: 'suico', suiço: 'suico', casino: 'cassino', casadamoeda: 'moeda', casamoeda: 'moeda', grandegolpe: 'reserva', golpe: 'reserva', reservafederal: 'reserva', carro: 'carroforte', carroforte: 'carroforte', forte: 'carroforte', blindado: 'carroforte', loja: 'lojinha', conveniencia: 'lojinha', lojadeconveniencia: 'lojinha', mercadinho: 'lojinha', bancocentral: 'central', bc: 'central', bancodaespanha: 'espanha', bancoespanha: 'espanha', lotérica: 'loterica' };
const MAXIMO_BANDO = 5;
const PALAVRAS_HACK = ['DINHEIRO', 'SEGURANCA', 'COFRE', 'ALARME', 'POLICIA', 'DIAMANTE', 'TESOURO', 'GERENTE', 'PROPINA', 'VIATURA', 'CAMERA', 'BARRAS', 'SENHA', 'FIREWALL'];
const assaltos = new Map(); // grupo → estado do assalto

function textoAlvos(c) {
    return '🏦 *ASSALTOS*\n\n' + Object.entries(ALVOS).filter(([, a]) => alvoExiste(a)).map(([id, a]) => {
        const falta = ((c.ultimo || {})['assalto_' + id] || 0) + a.horas * H - agora();
        return `${a.emoji} *${a.nome}*: ${api.dinheiro(a.premio[0])} a ${a.premio[1].toLocaleString('pt-BR')} · *!assalto ${id}*\n` +
            `   precisa: ${Object.entries(a.itens).map(([i, n]) => `${ITENS[i].emoji} ${ITENS[i].nome}${n > 1 ? ` ×${n}` : ''}`).join(' + ')}` +
            `${a.minimo > 1 ? ` · mínimo ${a.minimo} pessoas` : ''}${falta > 0 ? ` · ⏳ ${api.tempoTexto(falta)}` : ''}` +
            (etapasDe(a).length > 1 ? `\n   etapas: ${etapasDe(a).map((t) => NOMES_ETAPA[t]).join(' → ')}` : '');
    }).join('\n') +
        '\n\n*Como funciona:*\n1️⃣ Quem chama é o líder (os itens saem dele). Os outros entram com *!bando* (cada um precisa de 🎭 máscara).\n' +
        '2️⃣ O líder manda *!partiu* (ou espera 1 minuto).\n' +
        '3️⃣ Descubram a senha do cofre: *!senha 123*. Cada número ganha uma cor: 🟢 certo no lugar certo, 🟡 existe mas em outro lugar, ⬛ não existe. Os números não se repetem!\n' +
        '4️⃣ Abriu o cofre? Ainda tem que fugir da polícia 🚔 (🚗 carro de fuga ajuda).\n' +
        '🧩 Os bancos grandes têm *etapas* antes do cofre: cada uma tem 5 minutos e um enigma diferente (que muda toda vez).\n\n' +
        '_Mais gente = prêmio maior (dividido). Se a polícia pegar: multa, cadeia e perde a máscara._\n' +
        '_Itens no *!mercado assalto*. 🚗 Carro de fuga e 💼 maleta de suborno ajudam em qualquer assalto e valem de QUALQUER um do bando._\n' +
        '_💻 Programador e 🧠 Hacker também dão mais tentativas._';
}

function faltaItens(c, alvo, lider) {
    const precisa = lider ? ALVOS[alvo].itens : { mascara: 1 };
    return Object.entries(precisa).filter(([i, n]) => qtd(c, i) < n).map(([i]) => `${ITENS[i].emoji} ${ITENS[i].nome}`);
}

function assalto(msg, c, pessoa, resto, client) {
    const digitado = api.semAcento(resto.join('').toLowerCase());
    const alvo = APELIDOS_ALVO[digitado] || digitado;
    if (!alvoExiste(ALVOS[alvo])) return msg.reply(textoAlvos(c));
    const a = ALVOS[alvo];
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    if (assaltos.has(msg.from)) return msg.reply('🏦 Já tem um assalto acontecendo neste grupo! Entre com *!bando* (se ainda estiver juntando gente).');
    const falta = ((c.ultimo || {})['assalto_' + alvo] || 0) + a.horas * H - agora();
    if (falta > 0) return msg.reply(`🚔 A polícia ainda está de olho em você nesse alvo. Pode assaltar ${a.nome} de novo em *${api.tempoTexto(falta)}*.`);
    const faltam = faltaItens(c, alvo, true);
    if (faltam.length) return msg.reply(`🧰 Pra assaltar ${a.emoji} ${a.nome} você precisa de: ${faltam.join(', ')}.\nCompre no *!mercado*.`);
    const grupo = msg.from;
    const estado = { alvo, lider: pessoa, membros: [pessoa], fase: 'bando', client, grupo };
    estado.timer = setTimeout(() => comecarAssalto(estado).catch(() => {}), 60000);
    assaltos.set(grupo, estado);
    return msg.reply(`${a.emoji} *ASSALTO ${a.artigo.toUpperCase()} ${a.nome.toUpperCase()}!* 🎭\n${c.nome || 'Alguém'} está montando um bando!\n\n` +
        `Quer entrar? Mande *!bando* (precisa de 🎭 máscara). Máximo ${MAXIMO_BANDO} pessoas.\n` +
        `${a.minimo > 1 ? `⚠️ Precisa de pelo menos *${a.minimo} pessoas*.\n` : ''}O líder começa com *!partiu* (ou começa sozinho em 1 minuto) e pode desistir com *!cancelarassalto*.`);
}

function entrarNoBando(msg, c, pessoa) {
    const e = assaltos.get(msg.from);
    if (!e || e.fase !== 'bando') return msg.reply('🎭 Não tem nenhum bando sendo montado agora. Comece um com *!assalto*');
    if (e.membros.includes(pessoa)) return msg.reply('🎭 Você já está no bando!');
    if (e.membros.length >= MAXIMO_BANDO) return msg.reply('🎭 O bando já está cheio!');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    const falta = ((c.ultimo || {})['assalto_' + e.alvo] || 0) + ALVOS[e.alvo].horas * H - agora();
    if (falta > 0) return msg.reply(`🚔 A polícia ainda está de olho em você. Pode participar desse assalto de novo em *${api.tempoTexto(falta)}*.`);
    if (faltaItens(c, e.alvo, false).length) return msg.reply('🎭 Você precisa de uma *máscara* pra entrar no bando: *!mercado mascara* (R$ 500)');
    e.membros.push(pessoa);
    return msg.reply(`🎭 ${c.nome || 'Alguém'} entrou no bando! (${e.membros.length}/${MAXIMO_BANDO})`);
}

function sortearCodigo(n) {
    const d = [...'0123456789'].sort(() => Math.random() - 0.5);
    return d.slice(0, n).join('');
}

async function comecarAssalto(e, msg) {
    if (assaltos.get(e.grupo) !== e || e.fase !== 'bando') return;
    clearTimeout(e.timer);
    const a = ALVOS[e.alvo];
    const enviar = (t, op) => e.client.sendMessage(e.grupo, t, op).catch(() => {});
    if (e.membros.length < a.minimo) {
        assaltos.delete(e.grupo);
        return enviar(`🏦 O assalto ${a.artigo} ${a.nome} foi cancelado: precisava de pelo menos ${a.minimo} pessoas e só tinha ${e.membros.length}.`);
    }
    // Itens: confere de novo (alguém pode ter gastado) e gasta os do líder
    const lider = api.conta(e.grupo, e.lider);
    if (faltaItens(lider, e.alvo, true).length) {
        assaltos.delete(e.grupo);
        return enviar('🏦 Assalto cancelado: o líder não tem mais os itens necessários.');
    }
    for (const item of a.gasta) mudarItem(lider, item, -1);
    for (const id of e.membros) api.conta(e.grupo, id).ultimo['assalto_' + e.alvo] = agora();
    marcarAssaltoEmAndamento(e, [...a.gasta]);
    const membrosContas = e.membros.map((id) => api.conta(e.grupo, id));
    // Itens opcionais: usa o de quem tiver no bando (os que gastam, saem da conta dessa pessoa)
    const deAlguem = (item) => membrosContas.find((c) => qtd(c, item) > 0);
    e.equipamento = {
        notebook: !!deAlguem('notebook'),
        programador: membrosContas.some((c) => tem(c, 'programador')),
        hacker: Math.max(...membrosContas.map((c) => rank(c, 'hacker'))),
    };
    e.codigo = sortearCodigo(a.digitos);
    // #289: PLANO PERFEITO = o bando tem carro de fuga + maleta de suborno + notebook → +1 tentativa no cofre e +10% de fuga
    e.planoPerfeito = !!(deAlguem('carro') && deAlguem('suborno') && e.equipamento.notebook);
    e.tentativasMax = a.tentativas +
        (e.equipamento.programador ? 1 : 0) +
        e.equipamento.hacker +
        (e.planoPerfeito ? 1 : 0);
    e.tentativas = 0;
    e.historico = [];
    const dica = e.equipamento.notebook ? Math.floor(Math.random() * a.digitos) : -1;
    e.dica = dica >= 0 ? `💻 O notebook descobriu: o ${dica + 1}º número é *${e.codigo[dica]}*` : '';
    const fugaBonus = (deAlguem('carro') ? 0.25 : 0) + (e.planoPerfeito ? 0.1 : 0);
    const extras = [
        e.equipamento.notebook && '💻 notebook (dica)', e.equipamento.programador && '💻 programador (+1)', e.equipamento.hacker && `🧠 hacker (+${e.equipamento.hacker})`,
        deAlguem('carro') && '🚗 carro de fuga', deAlguem('suborno') && '💼 suborno',
    ].filter(Boolean);
    e.textoEquipamento = `🧰 Equipamento: ${extras.length ? extras.join(' · ') : '_só o básico_'}\n` +
        (e.planoPerfeito ? '⭐ *PLANO PERFEITO!* Carro + suborno + notebook: +1 tentativa no cofre e +10% de fuga\n' : '_💡 Carro de fuga + maleta de suborno + notebook = ⭐ plano perfeito (+1 tentativa, +10% de fuga)_\n') +
        `🚔 Chance de fugir se abrirem o cofre: *${Math.round(Math.min(a.fuga + fugaBonus, 0.98) * 100)}%*`;
    e.ate = agora() + 5 * MIN;
    e.timer = setTimeout(() => fimDoTempo(e).catch(() => {}), 5 * MIN);
    api.salvar();
    e.etapas = etapasDe(a);
    e.etapa = 0;
    const entrada = a.gasta.includes('c4')
        ? `💣 *BOOM!* O C4 explodiu a porta ${a.artigo === 'à' ? 'da' : 'do'} ${a.nome}! O bando entrou!`
        : `${a.emoji} *O BANDO ENTROU ${a.artigo === 'à' ? 'NA' : 'NO'} ${a.nome.toUpperCase()}!* 🎭 (${e.membros.length} pessoa(s))`;
    const roteiro = e.etapas.length > 1 ? `\n🧩 Etapas: ${e.etapas.map((t) => NOMES_ETAPA[t]).join(' → ')}` : '';
    return enviar(`${a.grandeGolpe ? '💰💰💰 *O GRANDE GOLPE COMEÇOU!* 💰💰💰\n' : ''}${entrada}\n${e.textoEquipamento}${roteiro}\n\n${prepararEtapa(e)}`);
}

// ---------- Etapas do assalto (cada uma com 5 minutos) ----------
const pacto = () => require('./economia-pacto');
function prepararEtapa(e) {
    const a = ALVOS[e.alvo];
    e.fase = e.etapas[e.etapa];
    ligarRelogio(e);
    const passo = e.etapas.length > 1 ? `*PASSO ${e.etapa + 1}/${e.etapas.length}: ` : '*';
    if (e.fase === 'hack') {
        e.palavra = api.sortear(PALAVRAS_HACK);
        let embaralhada;
        do { embaralhada = [...e.palavra].sort(() => Math.random() - 0.5).join(''); } while (embaralhada === e.palavra);
        e.hackTentativas = 3;
        return `💻 ${passo}HACKEAR O SISTEMA*\nA senha do sistema está embaralhada: *${embaralhada}*\n` +
            `Descubram a palavra: *!hack PALAVRA* (3 tentativas, senão o alarme toca!) · ⏳ ${tempoRestante(e)}`;
    }
    if (e.fase === 'guardas') {
        const [n, mentirosos] = a.guardas || [4, 1];
        e.guardas = pacto().gerarJulgamento(n, mentirosos) || pacto().gerarJulgamento(4, 1);
        e.respTentativas = 1;
        return `💂 ${passo}OS GUARDAS*\nUm dos guardas pegou a *chave mestra* do cofre. *${mentirosos === 1 ? '1 deles sempre mente' : mentirosos + ' deles sempre mentem'}*, os outros sempre falam a verdade.\nVocês perguntaram: "quem pegou a chave?"\n\n` +
            e.guardas.nomes.map((nome, i) => `💂 *${nome}:* "${e.guardas.falas[i]}"`).join('\n') +
            `\n\nQuem está com a chave? *!resposta NOME* (só 1 chance!) · ⏳ ${tempoRestante(e)}`;
    }
    if (e.fase === 'fichas') {
        e.fichas = gerarFichas();
        return `🎲 ${passo}AS FICHAS DO SISTEMA*\nO sistema de segurança propôs um jogo. Na mesa tem fichas; vocês e o sistema tiram fichas *um de cada vez* (vocês começam).\n` +
            `⚠️ Quem tirar a *ÚLTIMA* ficha dispara o alarme!\n\n${textoFichas(e.fichas)}\n` +
            '💡 _Dica do hacker: quem deixa o outro com *1 ficha* ganha. E o número mágico é o *4*: 1, 5, 9, 13..._\n' +
            `⏳ ${tempoRestante(e)}`;
    }
    if (e.fase === 'enigma') {
        const noel = e.alvo === 'noel';
        e.enigma = gerarEnigma(noel ? PALAVRAS_NATAL : PALAVRAS_ENIGMA);
        e.respTentativas = 2;
        return (noel
            ? `🎅 ${passo}O CADEADO DO TRENÓ*\nO trenó pede uma palavra de Natal de *${e.enigma.palavra.length} letras*. Um duende fofoqueiro deixou pistas:\n\n`
            : `🧩 ${passo}O ENIGMA DA PORTA*\nA porta pede uma palavra de *${e.enigma.palavra.length} letras*. O gerente deixou pistas:\n\n`) +
            e.enigma.pistas.map((p, i) => `${i + 1}ª letra: ${p}`).join('\n') +
            `\n\nResponda: *!resposta PALAVRA* (2 chances) · ⏳ ${tempoRestante(e)}`;
    }
    if (e.fase === 'sequencia') {
        e.seq = gerarSequencia();
        e.respTentativas = 2;
        return `🔢 ${passo}O PAINEL DE NÚMEROS*\nA porta do cofre mostra uma sequência. Qual é o próximo número?\n\n*${e.seq.mostra.join(' , ')} , ?*\n\n` +
            `Responda: *!resposta 123* (2 chances) · ⏳ ${tempoRestante(e)}`;
    }
    return textoCofre(e);
}
const textoFichas = (v) => `🎲 *${v.velas}* ficha${v.velas > 1 ? 's' : ''}: ${'🪙'.repeat(Math.min(v.velas, 30))}\nPode tirar: *${v.permitidas.join(', ')}* · Ex.: *!fichas ${v.permitidas[0]}*`;

// Sequências geradas na hora (não dá pra pesquisar): sempre uma regra que dá pra descobrir
function gerarSequencia() {
    const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const tipos = [
        () => { const a = r(2, 20), d = r(2, 7), k = r(1, 4); const t = [a]; for (let i = 1; i < 6; i++) t.push(t[i - 1] + d + k * (i - 1)); return t; },          // diferença que cresce
        () => { const a = r(1, 9), m = r(2, 3), s = r(1, 6); const t = [a]; for (let i = 1; i < 6; i++) t.push(i % 2 ? t[i - 1] * m : t[i - 1] + s); return t; }, // ×m, +s alternando
        () => { const a = r(1, 9), b = r(1, 9); const t = [a, b]; for (let i = 2; i < 6; i++) t.push(t[i - 1] + t[i - 2]); return t; },                            // soma dos dois anteriores
        () => { const c = r(-5, 9), ini = r(1, 4); return [...Array(6).keys()].map((i) => (i + ini) ** 2 + c); },                                                // quadrados + c
        () => { const a = r(3, 9), c = r(1, 5); const t = [a]; for (let i = 1; i < 6; i++) t.push(t[i - 1] * 2 - c); return t; },                                  // dobra e tira c
        () => { const a = r(1, 20), b = r(30, 60), da = r(2, 6), db = r(2, 6); return [...Array(6).keys()].map((i) => (i % 2 ? b - db * ((i - 1) / 2) : a + da * (i / 2))); }, // duas sequências intercaladas
    ];
    const t = api.sortear(tipos)();
    return { mostra: t.slice(0, 5), resposta: t[5] };
}

// Enigma de palavra: cada letra vem com uma pista sobre o alfabeto (gerada na hora, não dá pra pesquisar)
const PALAVRAS_ENIGMA = ['OURO', 'PRATA', 'JOIA', 'COFRE', 'CHAVE', 'NOTAS', 'MOEDA', 'LUCRO', 'FUGA', 'MAPA', 'PLANO', 'BANDO', 'GOLPE', 'RUBI', 'TIARA', 'BARRA', 'SAQUE', 'TROCO', 'ALVO', 'RISCO', 'DOLAR', 'GRANA', 'PISTA', 'TUNEL'];
// 🎄 Palavras do enigma do trenó do Papai Noel
const PALAVRAS_NATAL = ['NOEL', 'RENA', 'TRENO', 'PERU', 'CEIA', 'GORRO', 'NEVE', 'SINO', 'DUENDE', 'PRESENTE', 'ESTRELA', 'PANETONE', 'MEIA', 'RUDOLPH', 'PINHEIRO', 'CHAMINE'];
function gerarEnigma(palavras = PALAVRAS_ENIGMA) {
    const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const palavra = api.sortear(palavras);
    const pistas = [...palavra].map((letra) => {
        const i = AZ.indexOf(letra);
        const tipos = [() => `é a *${i + 1}ª* letra do alfabeto`];
        if (i >= 2) { const k = r(2, Math.min(5, i)); tipos.push(() => `vem *${k}* letras depois do *${AZ[i - k]}*`); }
        if (i <= 23) { const k = r(2, Math.min(5, 25 - i)); tipos.push(() => `vem *${k}* letras antes do *${AZ[i + k]}*`); }
        if (i >= 1 && i <= 24) tipos.push(() => `fica entre o *${AZ[i - 1]}* e o *${AZ[i + 1]}*`);
        tipos.push(() => `é a *${26 - i}ª* letra contando do *Z* pra trás`);
        return api.sortear(tipos)();
    });
    return { palavra, pistas };
}

// Passou numa etapa: vai pra próxima (ou abre o cofre, se era a última)
function passarEtapa(e, msg, textoOk) {
    e.etapa += 1;
    if (e.etapa >= e.etapas.length) return terminarAssalto(e, 'abriu');
    const texto = `${textoOk}\n\n${prepararEtapa(e)}`;
    return msg.reply(texto).then((r) => { if (assaltos.get(e.grupo) === e) ligarRelogio(e); return r; });
}

function resposta(msg, pessoa, resto) {
    const e = assaltos.get(msg.from);
    if (!e || !['guardas', 'sequencia', 'enigma'].includes(e.fase) || !e.membros.includes(pessoa)) return msg.reply('🧩 Não tem nenhum enigma pra responder agora (ou você não está no bando).');
    compensarAtraso(e, msg);
    if (e.fase === 'guardas') {
        const chute = api.semAcento(resto.join('').toLowerCase()).replace(/[^a-z]/g, '');
        const i = e.guardas.nomes.findIndex((n) => api.semAcento(n.toLowerCase()) === chute);
        if (i < 0) return msg.reply(`💂 Diga o nome de um dos guardas: ${e.guardas.nomes.join(', ')}`);
        if (i === e.guardas.culpado) return passarEtapa(e, msg, `✅ *ACHARAM!* ${e.guardas.nomes[i]} estava com a chave mestra 🗝️`);
        e.motivoFalha = `💂 Quem estava com a chave era *${e.guardas.nomes[e.guardas.culpado]}*`;
        return terminarAssalto(e, 'alarme');
    }
    if (e.fase === 'enigma') {
        const chute = api.semAcento(resto.join('').toUpperCase()).replace(/[^A-Z]/g, '');
        if (!chute) return msg.reply('🧩 Mande a palavra. Ex.: *!resposta OURO*');
        if (chute === e.enigma.palavra) return passarEtapa(e, msg, `✅ *${e.enigma.palavra}!* A porta reconheceu a palavra e abriu.`);
        e.respTentativas -= 1;
        if (e.respTentativas <= 0) { e.motivoFalha = `🧩 A palavra era *${e.enigma.palavra}*`; return terminarAssalto(e, 'alarme'); }
        return msg.reply(`❌ Não é ${chute}! Resta *${e.respTentativas}* chance · ⏳ *${tempoRestante(e)}*`);
    }
    const n = parseInt(String(resto[0] || '').replace(/[^\d-]/g, ''), 10);
    if (!Number.isFinite(n)) return msg.reply('🔢 Mande só o número. Ex.: *!resposta 42*');
    if (n === e.seq.resposta) return passarEtapa(e, msg, `✅ *ISSO!* O próximo era *${n}*. A porta destravou!`);
    e.respTentativas -= 1;
    if (e.respTentativas <= 0) { e.motivoFalha = `🔢 O número era *${e.seq.resposta}*`; return terminarAssalto(e, 'alarme'); }
    return msg.reply(`❌ Não é ${n}! Resta *${e.respTentativas}* chance · ⏳ *${tempoRestante(e)}*`);
}

// #267: fichas mais justas: menos fichas (9 a 14), sempre pode tirar 1, 2 ou 3, e o sistema às vezes erra
const FICHAS_ERRO_DO_SISTEMA = 0.3;
function gerarFichas() {
    for (;;) {
        const velas = 9 + Math.floor(Math.random() * 6);
        if (pacto().tabelaVelas(velas, [1, 2, 3])[velas]) return { velas, permitidas: [1, 2, 3] }; // dá pra ganhar jogando certo
    }
}
function fichas(msg, pessoa, resto) {
    const e = assaltos.get(msg.from);
    if (!e || e.fase !== 'fichas' || !e.membros.includes(pessoa)) return msg.reply('🎲 Não tem nenhum jogo de fichas agora (ou você não está no bando).');
    compensarAtraso(e, msg);
    const v = e.fichas;
    const n = parseInt(resto[0], 10);
    if (!v.permitidas.includes(n) || n > v.velas) return msg.reply(`🎲 Vocês podem tirar: *${v.permitidas.filter((p) => p <= v.velas).join(', ')}*. Ex.: *!fichas ${v.permitidas[0]}*`);
    v.velas -= n;
    if (v.velas === 0) { e.motivoFalha = '🎲 Vocês tiraram a última ficha'; return terminarAssalto(e, 'alarme'); }
    // #267: o sistema não é perfeito: 30% das vezes ele se atrapalha e tira um número qualquer
    const jogada = Math.random() < FICHAS_ERRO_DO_SISTEMA
        ? api.sortear(v.permitidas.filter((p) => p <= v.velas))
        : pacto().jogadaDaMorte(v.velas, v.permitidas);
    v.velas -= jogada;
    if (v.velas === 0) return passarEtapa(e, msg, `🤖 O sistema tirou ${jogada} e ficou com a *última ficha*! 💥 Ele travou sozinho. ✅`);
    return msg.reply(`Vocês tiraram ${n}. 🤖 O sistema tirou *${jogada}*.\n\n${textoFichas(v)}\n⏳ ${tempoRestante(e)}`);
}

// Quanto tempo falta (ex.: "3:42")
function tempoRestante(e) {
    const ms = Math.max(0, (e.ate || 0) - agora());
    const seg = Math.ceil(ms / 1000);
    return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
}

// Liga (ou religa) o relógio da fase: o cofre sempre ganha os 5 minutos inteiros
function ligarRelogio(e) {
    e.ate = agora() + 5 * MIN;
    e.adiamentos = 0;
    armarRelogio(e);
}
// (Re)arma o timer pra disparar quando chegar em e.ate
function armarRelogio(e) {
    clearTimeout(e.timer);
    e.timer = setTimeout(() => fimDoTempo(e).catch(() => {}), Math.max(e.ate - agora(), 1000));
}
// ⏰ Acabou o tempo? Se o bot/WhatsApp estiver atrasando mensagens agora, NÃO pune o bando:
// dá mais 1 minuto (até 5 vezes) pras mensagens que estão na fila chegarem.
async function fimDoTempo(e) {
    if (assaltos.get(e.grupo) !== e) return;
    const atrasado = global.atrasoBot && agora() - global.atrasoBot.em < 90 * 1000 && global.atrasoBot.segundos >= 8;
    if (atrasado && (e.adiamentos || 0) < 5) {
        e.adiamentos = (e.adiamentos || 0) + 1;
        e.ate = agora() + MIN;
        armarRelogio(e);
        console.log(`⏰ Assalto em ${e.grupo}: o bot está atrasando (${global.atrasoBot.segundos}s), dei +1 min (${e.adiamentos}/5)`);
        return;
    }
    return terminarAssalto(e, 'tempo');
}
// A mensagem do jogador ficou presa na fila do bot? Devolve esse tempo pro relógio do bando.
function compensarAtraso(e, msg) {
    if (!msg || !msg.timestamp) return;
    const atraso = agora() - msg.timestamp * 1000;
    if (atraso < 3000) return;
    e.ate += Math.min(atraso, 2 * MIN);
    armarRelogio(e);
}

function textoCofre(e) {
    const a = ALVOS[e.alvo];
    return `🔐 *ABRAM O COFRE!* A senha tem *${a.digitos} números diferentes* (de 0 a 9).\n` +
        `Chutem com *!senha ${'12345'.slice(0, a.digitos)}* · 🟢 certo no lugar · 🟡 existe em outro lugar · ⬛ não existe\n` +
        `Tentativas: *${e.tentativasMax}* · ⏳ tempo: *${tempoRestante(e)}*${e.dica ? `\n${e.dica}` : ''}`;
}

function hack(msg, pessoa, palavra) {
    const e = assaltos.get(msg.from);
    if (!e || e.fase !== 'hack' || !e.membros.includes(pessoa)) return msg.reply('💻 Não tem nenhum sistema pra hackear agora.');
    compensarAtraso(e, msg);
    if (api.semAcento((palavra || '').toUpperCase()).replace(/[^A-Z]/g, '') === e.palavra) {
        return passarEtapa(e, msg, '✅ *SISTEMA HACKEADO!* As câmeras foram desligadas.');
    }
    e.hackTentativas -= 1;
    if (e.hackTentativas <= 0) return terminarAssalto(e, 'alarme');
    return msg.reply(`❌ Senha errada! Restam *${e.hackTentativas}* tentativa(s) · ⏳ *${tempoRestante(e)}*`);
}

function chute(msg, pessoa, palpite) {
    const e = assaltos.get(msg.from);
    if (!e || e.fase !== 'cofre' || !e.membros.includes(pessoa)) return msg.reply('🔐 Não tem nenhum cofre pra abrir agora (ou você não está no bando).');
    compensarAtraso(e, msg);
    const a = ALVOS[e.alvo];
    const p = String(palpite || '');
    if (!new RegExp(`^\\d{${a.digitos}}$`).test(p) || new Set(p).size !== a.digitos) return msg.reply(`🔐 Mande *${a.digitos} números diferentes*. Ex.: *!senha ${'12345'.slice(0, a.digitos)}*`);
    e.tentativas += 1;
    if (p === e.codigo) return passarEtapa(e, msg, '🔓 O cofre fez *CLIQUE*!');
    // #294: cada número ganha a sua cor, na posição dele (estilo Wordle), em vez de só contar
    const cores = [...p].map((d, i) => (d === e.codigo[i] ? '🟢' : e.codigo.includes(d) ? '🟡' : '⬛'));
    const verdes = cores.filter((x) => x === '🟢').length;
    const amarelos = cores.filter((x) => x === '🟡').length;
    const numeros = [...p].map((d) => `${d}️⃣`).join('');
    e.historico.push(`${numeros}\n${cores.join('')}`);
    const restam = e.tentativasMax - e.tentativas;
    if (restam <= 0) return terminarAssalto(e, 'alarme');
    return msg.reply(`🔐 Seu chute:\n${numeros}\n${cores.join('')}\n${verdes} certo(s) no lugar · ${amarelos} no lugar errado\nRestam *${restam}* tentativa(s) · ⏳ *${tempoRestante(e)}*\n\n_Chutes:_\n${e.historico.join('\n')}`);
}

async function terminarAssalto(e, motivo) {
    if (assaltos.get(e.grupo) !== e) return;
    assaltos.delete(e.grupo);
    desmarcarAssalto(e.grupo);
    clearTimeout(e.timer);
    const a = ALVOS[e.alvo];
    // Se mandar marcando todo mundo falhar, manda de novo sem marcar (pro grupo não ficar sem saber o resultado)
    const enviar = (t) => e.client.sendMessage(e.grupo, t, { mentions: e.membros })
        .catch(() => e.client.sendMessage(e.grupo, t).catch((erro) => console.error('❌ Não consegui mandar o fim do assalto:', erro.message || erro)));
    const contas = e.membros.map((id) => api.conta(e.grupo, id));
    const gastar = (item) => { const c = contas.find((x) => qtd(x, item) > 0); if (c) mudarItem(c, item, -1); return !!c; };
    const temCarro = gastar('carro');
    const abriu = motivo === 'abriu';
    // Fugir da polícia: com o cofre aberto é mais fácil (a polícia chega depois)
    const chanceFuga = Math.min((abriu ? a.fuga : a.fuga - 0.35) + (temCarro ? 0.25 : 0) + (temCarro && e.planoPerfeito ? 0.1 : 0), 0.98);
    let fugiu = Math.random() < chanceFuga;
    // Pegos? A maleta de suborno pode resolver...
    let subornou = false;
    if (!fugiu && contas.some((x) => qtd(x, 'suborno') > 0)) {
        gastar('suborno');
        if (Math.random() < 0.6) { fugiu = true; subornou = true; }
    }
    const nomes = e.membros.map((id) => api.marcar(id)).join(', ');
    const senha = e.fase === 'cofre' ? ` (a senha era *${e.codigo}*)` : e.motivoFalha ? `\n${e.motivoFalha}` : '';
    let texto = abriu
        ? `💰 *O COFRE ABRIU!* A senha era *${e.codigo}*!\n`
        : motivo === 'tempo' ? `⏰ *O TEMPO ACABOU!* A polícia chegou!${senha}\n` : `🚨 *O ALARME TOCOU!* 🚨${senha}\n`;
    texto += temCarro ? '🚗 O bando pulou no carro de fuga...\n' : '🏃 O bando saiu correndo...\n';
    if (subornou) texto += '💼 A polícia cercou o bando... mas aceitou a maleta e "não viu nada" 🙈\n';

    if (fugiu && abriu) {
        const totalPremio = Math.round(api.entre(a.premio) * (1 + 0.35 * (e.membros.length - 1)));
        const parte = Math.floor(totalPremio / e.membros.length);
        let leoes = '';
        for (const id of e.membros) {
            const c = api.conta(e.grupo, id);
            leoes = ganhar(c, parte) || leoes;
            ganharXp(c, XP[e.alvo]);
        }
        texto += `\n✅ *FUGIRAM!* O bando levou ${api.dinheiro(totalPremio)}!\nCada um (${nomes}) ficou com *${api.dinheiro(parte)}* 💸${leoes ? '\n🦁 _O Leão cobrou imposto de quem já é rico_' : ''}`;
    } else if (fugiu) {
        for (const id of e.membros) ganharXp(api.conta(e.grupo, id), 1);
        texto += '\n😮‍💨 Conseguiram fugir... mas de mãos vazias.';
    } else {
        const linhas = [];
        for (const id of e.membros) {
            const c = api.conta(e.grupo, id);
            const multa = Math.round(Math.min(api.total(c) * 0.15, a.premio[1] * 0.5) * fatorMulta(c));
            if (multa > 0) api.tirar(c, multa);
            mudarItem(c, 'mascara', -1);
            const horas = a.preso * fatorMulta(c);
            bloquear(c, horas, '🚔 Você está *preso*');
            linhas.push(`• ${api.marcar(id)}: multa de ${api.dinheiro(multa)} · ${horas}h de cadeia`);
        }
        texto += `\n🚔 *A POLÍCIA PEGOU O BANDO!*\n${linhas.join('\n')}\n_E todo mundo perdeu a máscara 🎭 (🗝️ *!usar habeas* tira da cadeia)_`;
    }
    api.salvar();
    return enviar(`${a.emoji} *ASSALTO ${a.artigo.toUpperCase()} ${a.nome.toUpperCase()}*\n\n${texto}`);
}

// "!cancelarassalto": o líder desiste (o dono do bot pode cancelar qualquer um, devolvendo tudo)
async function cancelarAssalto(msg, pessoa) {
    const e = assaltos.get(msg.from);
    if (!e) return msg.reply('🏦 Não tem nenhum assalto acontecendo neste grupo.');
    const dono = require('./dono').ehDonoPrincipal(msg);
    if (e.lider !== pessoa && !dono) return msg.reply('🏦 Só o *líder do bando* pode cancelar o assalto.');
    const a = ALVOS[e.alvo];
    assaltos.delete(e.grupo);
    clearTimeout(e.timer);
    const mencoes = { mentions: e.membros };
    if (e.fase === 'bando') {
        return msg.reply(`🏦 O assalto ${a.artigo} ${a.nome} foi *cancelado* antes de começar. Ninguém gastou nada. 🎭`);
    }
    desmarcarAssalto(e.grupo);
    if (dono && e.lider !== pessoa) {
        // Dono cancelou: devolve tudo, como se nunca tivesse acontecido
        for (const id of e.membros) { const c = api.conta(e.grupo, id); if (c.ultimo) delete c.ultimo['assalto_' + e.alvo]; }
        const lider = api.conta(e.grupo, e.lider);
        for (const item of a.gasta) mudarItem(lider, item, 1);
        api.salvar();
        return msg.reply(`🛑 O dono do bot cancelou o assalto ${a.artigo} *${a.nome}*.\nNinguém perdeu nada: a espera foi zerada e os itens voltaram pro líder. 🎭`, undefined, mencoes);
    }
    // Líder desistiu no meio: o bando foge de mãos vazias (sem cadeia, mas os itens e a espera já foram)
    api.salvar();
    return msg.reply(`🏃 *O BANDO DESISTIU!* O líder mandou todo mundo vazar ${a.artigo === 'à' ? 'da' : 'do'} ${a.nome} antes da polícia chegar.\n` +
        '_Ninguém foi preso, mas também ninguém levou nada. Os itens usados e o tempo de espera não voltam._', undefined, mencoes);
}

function partiu(msg, pessoa) {
    const e = assaltos.get(msg.from);
    if (!e || e.fase !== 'bando') return msg.reply('🏦 Não tem bando esperando. Comece com *!assalto*');
    if (e.lider !== pessoa) return msg.reply('🏦 Só o líder do bando pode mandar *!partiu*.');
    return comecarAssalto(e);
}

// ---------- Agiota: limite, negociar e serviço ----------
const CREDITO_INICIAL = 5000;
const CREDITO_MAXIMO = 50000;
const limiteDe = (c) => c.credito || CREDITO_INICIAL;
// Pagou tudo dentro do prazo: o agiota passa a confiar mais
function pagouEmDia(c) {
    c.credito = Math.min(limiteDe(c) + 2500, CREDITO_MAXIMO);
    return `\n📈 _Seu limite com o agiota subiu pra ${api.dinheiro(c.credito)}_`;
}
function caloteou(c) {
    c.credito = CREDITO_INICIAL;
}

function negociar(msg, c) {
    if (!c.divida) return msg.reply('🕴️ "Negociar o quê? Você não me deve nada."');
    if (c.divida.negociou) return msg.reply('🕴️ "Já te dei mais prazo uma vez. Agora é pagar ou... 🔪"');
    const antes = c.divida.valor;
    c.divida.valor = Math.round(antes * 1.2);
    c.divida.vence += 12 * H;
    c.divida.negociou = true;
    api.salvar();
    return msg.reply(`🕴️ "Tá bom, te dou mais *12 horas*. Mas a dívida sobe 20%."\n📒 Dívida: ${api.dinheiro(antes)} → *${api.dinheiro(c.divida.valor)}*\n⏳ Novo prazo: *${api.tempoTexto(c.divida.vence - agora())}*`);
}

const SERVICOS = [
    'Você entregou um "pacote misterioso" do outro lado da cidade sem fazer perguntas',
    'Você foi cobrar um devedor do agiota (e era o seu primo)',
    'Você vigiou a porta do escritório dele a noite toda',
    'Você lavou os 7 carros pretos do agiota',
    'Você levou o pitbull dele pra passear (ele te mordeu 3 vezes)',
];
function servico(msg, c) {
    if (!c.divida) return msg.reply('🕴️ "Não tenho serviço pra quem não me deve nada. Mas se quiser um empréstimo... *!emprestimo*" 😏');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    const falta = esperaDe(c, 'servico', 120);
    if (falta) return msg.reply(`🕴️ "Calma, ainda não tenho serviço pra você. Volta em *${api.tempoTexto(falta)}*."`);
    c.ultimo.servico = agora();
    const subiu = ganharXp(c, XP.servico);
    if (Math.random() < 0.25) {
        const horas = 1 * fatorHospital(c);
        bloquear(c, horas, '🏥 Você está no *hospital*');
        api.salvar();
        return msg.reply(`🕴️ Você foi fazer um serviço pro agiota... e deu ruim! Levou uma surra e foi pro hospital por *${horas}h*. A dívida continua a mesma. 🤕${subiu}`);
    }
    const abate = Math.min(c.divida.valor, Math.max(300, Math.round(c.divida.valor * api.entre([15, 30]) / 100)));
    c.divida.valor -= abate;
    const quitou = c.divida.valor <= 0;
    if (quitou) delete c.divida;
    api.salvar();
    return msg.reply(`🕴️ ${api.sortear(SERVICOS)}.\n"Bom trabalho. Vou tirar ${api.dinheiro(abate)} da sua dívida."\n` +
        (quitou ? '🤝 *Dívida quitada!*' : `📒 Ainda deve: ${api.dinheiro(c.divida.valor)}`) + subiu);
}

// ---------- Ajuda ----------
const AJUDA_EXTRA =
    '\n\n🆕 *NOVIDADES*\n' +
    '⭐ Toda atividade dá XP. Subiu de nível? *!habilidades* / *!aprender*\n' +
    '💼 *!empregos* mudam o salário do *!trabalhar* e dão bônus\n' +
    '🎯 *!projeto* projeto semanal do time da startup (todo mundo ganha bônus)\n' +
    '🔫 *!matador @pessoa* contrata um matador de aluguel (R$ 50 mil): cemitério, hospital ou você vai preso\n' +
    '🦄 *!startup* quem tem Startup contrata gente do grupo (*!contratar @pessoa*)\n' +
    '🔧 *!bico ator* segundo emprego (só o bônus, custa 2x o curso)\n' +
    '🏦 *!assalto* lotérica, banco, Banco Central e Banco da Espanha (com puzzle e em bando!)\n' +
    '🎰 *!cassino* roleta, campo minado, dados, foguete, vídeo pôquer, bacará e maior ou menor\n' +
    '🤠 *!x1 @pessoa 500* duelo valendo dinheiro\n' +
    '🎯 *!recompensa @pessoa 5000* coloca um preço na cabeça de alguém (*!recompensas*)\n' +
    '📈 *!negocios* renda passiva (*!investir* / *!coletar*)\n' +
    '💹 *!aplicar* aplicações com risco: rápida (2h) ou longa (7 dias) · *!resgatar*\n' +
    '🎁 *!transferir c4 @pessoa* dá um item seu pra outra pessoa\n' +
    '📸 *!onlyfans* e *!postar* (dá fama ⭐) · 🎣 *!pescar*\n' +
    (ATUAR_LIGADO ? '🎬 *!atuar* carreira de ator: do comercial de margarina até Hollywood!\n' : '') +
    '🎒 *!itens* seus itens · *!usar kit* (sai do hospital), *!usar habeas* (sai da cadeia), *!usar energetico*\n' +
    '🕴️ Agiota: *!negociar* (mais prazo) e *!servico* (trabalha pra abater a dívida)\n' +
    '🦁 _Quem fica muito rico paga imposto pro Leão sobre o que ganha._';

// ---------- Comandos ----------
const COMANDOS = ['!empregos', '!emprego', '!bico', '!habilidades', '!aprender', '!onlyfans', '!postar', '!pescar',
    '!negocios', '!negócios', '!investir', '!coletar', '!contratar', '!aceitarvaga', '!demitir', '!pedirdemissao', '!pedirdemissão', '!funcionarios', '!funcionários', '!startup', '!projeto', '!projetos', '!aplicar', '!aplicacoes', '!aplicações', '!resgatar', '!transferir', '!cassino', '!roleta', '!minado', '!abrir', '!levar', '!dados',
    '!foguete', '!recompensa', '!recompensas', '!x1', '!topar', '!arregar', '!assalto', '!bando', '!partiu', '!cancelarassalto', '!resposta', '!fichas',
    '!senha', '!hack', '!negociar', '!servico', '!serviço',
    '!atuar', '!carreira', '!videopoker', '!vp', '!descartar', '!ficar', '!bacara', '!bacará', '!hilo', '!maior', '!menor', '!usar', '!itens', '!matador'];

async function executar(msg, client, pessoa, comando, resto, mencionados) {
    if (!COMANDOS.includes(comando)) return false;
    vencerJogos(); // acerta jogos de cassino que ficaram parados
    const c = api.conta(msg.from, pessoa, msg);
    c.ultimo = c.ultimo || {};
    consertarXp(c);
    const primeiro = api.semAcento((resto[0] || '').toLowerCase());
    const chave = `${msg.from}|${pessoa}`;
    if (comando === '!empregos') await verEmpregos(msg, c);
    else if (comando === '!emprego') await pegarEmprego(msg, c, primeiro);
    else if (comando === '!bico') await bico(msg, c, primeiro);
    else if (comando === '!habilidades') await verHabilidades(msg, c);
    else if (comando === '!aprender') await aprender(msg, c, primeiro);
    else if (comando === '!onlyfans') await onlyfans(msg, c, resto);
    else if (comando === '!postar') await postar(msg, c);
    else if (comando === '!pescar') await pescar(msg, c);
    else if (comando === '!aplicar' || comando === '!aplicacoes' || comando === '!aplicações') await aplicar(msg, c, resto);
    else if (comando === '!resgatar') await resgatar(msg, c);
    else if (comando === '!transferir') await transferirItem(msg, pessoa, c, resto, mencionados);
    else if (comando === '!negocios' || comando === '!negócios') await verNegocios(msg, c);
    else if (comando === '!investir') await investir(msg, c, primeiro);
    else if (comando === '!coletar') await coletar(msg, c, pessoa);
    else if (comando === '!contratar') await contratar(msg, c, pessoa, mencionados[0]);
    else if (comando === '!aceitarvaga') await aceitarVaga(msg, c, pessoa);
    else if (comando === '!demitir') await demitir(msg, c, pessoa, mencionados[0]);
    else if (comando === '!pedirdemissao' || comando === '!pedirdemissão') await pedirDemissao(msg, c, pessoa);
    else if (comando === '!funcionarios' || comando === '!funcionários' || comando === '!startup') await verFuncionarios(msg, c, pessoa);
    else if (comando === '!cassino') await msg.reply(CASSINO);
    else if (comando === '!roleta') await roleta(msg, c, resto);
    else if (comando === '!minado') await minado(msg, c, chave, resto);
    else if (comando === '!abrir') await abrir(msg, c, chave, parseInt(resto[0], 10));
    else if (comando === '!levar') await (hilos.has(chave) ? levarHilo(msg, c, chave) : levar(msg, c, chave));
    else if (comando === '!atuar' && ATUAR_LIGADO) await atuar(msg, c, primeiro, resto.slice(1).join(' '));
    else if (comando === '!carreira' && ATUAR_LIGADO) await verCarreira(msg, c);
    else if (comando === '!usar') await usarItem(msg, c, primeiro.replace(/[^a-z]/g, ''));
    else if (comando === '!itens') await msg.reply(`🎒 *SEUS ITENS*\n${textoItens(c)}\n\n_Compre no *!mercado* · use com *!usar kit*, *!usar habeas*, *!usar energetico*_`);
    else if (comando === '!videopoker' || comando === '!vp') await videopoker(msg, c, chave, resto);
    else if (comando === '!descartar') await descartar(msg, c, chave, resto, false);
    else if (comando === '!ficar') await descartar(msg, c, chave, resto, true);
    else if (comando === '!bacara' || comando === '!bacará') await bacara(msg, c, resto);
    else if (comando === '!hilo') await hilo(msg, c, chave, resto);
    else if (comando === '!maior') await palpiteHilo(msg, c, chave, true);
    else if (comando === '!menor') await palpiteHilo(msg, c, chave, false);
    else if (comando === '!dados') await dados(msg, c, resto);
    else if (comando === '!foguete') await foguete(msg, c, resto);
    else if (comando === '!recompensa') await colocarRecompensa(msg, c, pessoa, mencionados[0], resto.find((r) => /^\d+$/.test(r)));
    else if (comando === '!recompensas') await verRecompensas(msg);
    else if (comando === '!x1') await x1(msg, c, pessoa, mencionados[0], resto.find((r) => /^\d+$/.test(r)), client);
    else if (comando === '!topar') await responderDuelo(msg, pessoa, true);
    else if (comando === '!arregar') await responderDuelo(msg, pessoa, false);
    else if (comando === '!assalto') await assalto(msg, c, pessoa, resto, client);
    else if (comando === '!matador') await matador(msg, c, pessoa, mencionados[0]);
    else if (['!projeto', '!projetos'].includes(comando)) await verMissao(msg, pessoa);
    else if (comando === '!bando') await entrarNoBando(msg, c, pessoa);
    else if (comando === '!partiu') await partiu(msg, pessoa);
    else if (comando === '!cancelarassalto') await cancelarAssalto(msg, pessoa);
    else if (comando === '!senha') await chute(msg, pessoa, resto[0]);
    else if (comando === '!hack') await hack(msg, pessoa, resto.join(''));
    else if (comando === '!resposta') await resposta(msg, pessoa, resto);
    else if (comando === '!fichas') await fichas(msg, pessoa, resto);
    else if (comando === '!negociar') await negociar(msg, c);
    else if (comando === '!servico' || comando === '!serviço') await servico(msg, c);
    return true;
}

module.exports = {
    linhaAssaltos,
    avaliarMao, pontoBacara, pagaMaior, pagaMenor, TABELA_POKER,
    iniciar, executar, COMANDOS, AJUDA_EXTRA, talvezTiro,
    ganhar, ganharXp, XP, fatorEspera, bonusChance, usarPeDeCabra, salario, contarTrabalho, multGanho, fatorMulta, fatorHospital, protecaoRoubo,
    empregoDe, _assaltos: assaltos, anotarMissao, assaltoAtivo: (grupo) => assaltos.has(grupo), // _assaltos só pros testes
    linhaPerfil, devolverAssaltoInterrompido, ITENS, textoMercado, textoMercadoAssalto, reembolsarItens, comprarItem, pegarRecompensa, limiteDe, pagouEmDia, caloteou,
};

// #245: tempo pra assaltar de novo, em destaque no !saldo
function linhaAssaltos(c) {
    const esperando = [];
    for (const [id, a] of Object.entries(ALVOS)) {
        if (!alvoExiste(a)) continue;
        const falta = ((c.ultimo || {})['assalto_' + id] || 0) + a.horas * H - agora();
        if (falta > 0) esperando.push(`${a.emoji} ${a.nome}: *${api.tempoTexto(falta)}*`);
    }
    if (!esperando.length) return '\n🔫 *Assaltos: todos liberados!*';
    return '\n🔫 *PRA ASSALTAR DE NOVO:*\n' + esperando.join('\n');
}
