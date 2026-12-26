// ============================================================
//  LUXO (economia): bolsa de ações, bens de luxo e títulos
//
//  📈 Bolsa: empresas inventadas. O preço muda a cada 30 min (igual pra todos os grupos),
//     mexe MENOS que o cripto e paga dividendos (um pouquinho por dia, direto no banco).
//     Às vezes sai uma notícia que faz a ação subir ou cair muito.
//  🏝️ Bens de luxo: casa, carro, mansão, iate, jatinho, ilha. Cada um dá uma vantagem
//     (proteção contra roubo, salário, pesca ou renda por dia). Vender devolve só metade.
//  👑 Títulos: só pra ostentar. Aparecem junto do nome nos rankings.
//
//  Ações e bens NÃO podem ser roubados (o !roubar só pega a carteira).
// ============================================================

let api = null;
let ganhar = null;
function iniciar(funcoes, funcaoGanhar) { api = funcoes; ganhar = funcaoGanhar; }

const DIA = 24 * 3600000;
const sem = (t) => api.semAcento(String(t || '').toLowerCase());

// ---------- 📈 Bolsa de ações ----------
const MINUTOS_POR_PASSO = 30;
const TAXA = 0.005; // 0,5% em cada compra e venda
// div = quanto paga por dia (0.004 = 0,4% do valor das ações por dia)
const EMPRESAS = {
    pastel: { nome: 'Pastel S.A.', simbolo: 'PSTL3', emoji: '🥟', inicial: 40, vol: 0.006, div: 0.002, texto: 'pastelaria de feira: segura e paga bem' },
    banco: { nome: 'Banco do Godo', simbolo: 'BGOD4', emoji: '🏦', inicial: 85, vol: 0.004, div: 0.0025, texto: 'a mais estável, ótimos dividendos' },
    godocorp: { nome: 'GodoCorp', simbolo: 'GODO3', emoji: '🤖', inicial: 250, vol: 0.01, div: 0.001, texto: 'tecnologia: sobe e desce mais' },
    zappetro: { nome: 'ZapPetro', simbolo: 'ZPTR4', emoji: '🛢️', inicial: 120, vol: 0.009, div: 0.0015, texto: 'petróleo: vive de notícia' },
    memeflix: { nome: 'MemeFlix', simbolo: 'MEME3', emoji: '🎬', inicial: 15, vol: 0.018, div: 0, texto: 'arriscada e não paga dividendo' },
};
const APELIDOS_EMPRESA = {
    pastel: 'pastel', pstl: 'pastel', pstl3: 'pastel', pastelsa: 'pastel',
    banco: 'banco', bancodogodo: 'banco', bgod: 'banco', bgod4: 'banco',
    godocorp: 'godocorp', godo: 'godocorp', godo3: 'godocorp', corp: 'godocorp',
    zappetro: 'zappetro', petro: 'zappetro', zptr: 'zappetro', zptr4: 'zappetro', petroleo: 'zappetro',
    memeflix: 'memeflix', meme: 'memeflix', meme3: 'memeflix', flix: 'memeflix',
};
const NOTICIAS_BOAS = [
    '{e} fechou contrato bilionário', '{e} bateu recorde de lucro', 'Influencer famoso recomendou {e}',
    '{e} vai abrir filial em Marte', 'O governo deu isenção de imposto pra {e}',
];
const NOTICIAS_RUINS = [
    'Escândalo: diretor da {e} fugiu com o caixa', '{e} levou multa gigante', 'Vazamento de dados na {e}',
    'Clientes boicotam a {e}', 'Prédio da {e} pegou fogo (ninguém se feriu)',
];

function sino() {
    const u = 1 - Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

// Atualiza os preços até agora (calcula na hora que alguém olha, sem relógio rodando)
function bolsa() {
    const d = api.dados;
    if (!d.bolsa) {
        d.bolsa = { precos: {}, historico: {}, noticias: [], atualizado: Date.now() };
        for (const [id, e] of Object.entries(EMPRESAS)) { d.bolsa.precos[id] = e.inicial; d.bolsa.historico[id] = [e.inicial]; }
    }
    const passos = Math.min(Math.floor((Date.now() - d.bolsa.atualizado) / (MINUTOS_POR_PASSO * 60000)), 200);
    if (passos <= 0) return d.bolsa;
    for (let k = 0; k < passos; k++) {
        for (const [id, e] of Object.entries(EMPRESAS)) {
            let log = Math.log(d.bolsa.precos[id]);
            log += -0.01 * (log - Math.log(e.inicial)) + e.vol * sino(); // anda aleatório, puxando de leve pro preço justo
            if (Math.random() < 0.004) { // notícia!
                const boa = Math.random() < 0.5;
                const pct = 0.08 + Math.random() * 0.12; // 8% a 20%
                log += Math.log(boa ? 1 + pct : 1 - pct);
                const frase = (boa ? NOTICIAS_BOAS : NOTICIAS_RUINS)[Math.floor(Math.random() * 5)].replace('{e}', e.nome);
                d.bolsa.noticias.unshift(`${boa ? '🟢' : '🔴'} ${frase} (${boa ? '+' : '-'}${Math.round(pct * 100)}%)`);
                d.bolsa.noticias = d.bolsa.noticias.slice(0, 3);
            }
            d.bolsa.precos[id] = Math.max(Math.exp(log), 0.5);
            const h = d.bolsa.historico[id];
            h.push(d.bolsa.precos[id]);
            if (h.length > 100) h.shift(); // ~2 dias
        }
    }
    d.bolsa.atualizado += passos * MINUTOS_POR_PASSO * 60000;
    api.salvar();
    return d.bolsa;
}

const preco = (id) => bolsa().precos[id];
const reais = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;
function variacao(id, passosAtras) {
    const h = bolsa().historico[id];
    const antes = h[Math.max(h.length - 1 - passosAtras, 0)];
    const pct = ((h[h.length - 1] - antes) / antes) * 100;
    return `${pct >= 0 ? '🟢 +' : '🔴 '}${pct.toFixed(1).replace('.', ',')}%`;
}
function grafico(id) {
    const h = bolsa().historico[id].slice(-12);
    const min = Math.min(...h);
    const max = Math.max(...h);
    const barras = '▁▂▃▄▅▆▇█';
    return h.map((v) => barras[max === min ? 3 : Math.round(((v - min) / (max - min)) * 7)]).join('');
}
function carteira(c) {
    c.acoes = c.acoes || {};
    c.acoesCusto = c.acoesCusto || {};
    return c.acoes;
}
const valorAcoes = (c) => Object.entries(c.acoes || {}).reduce((t, [id, q]) => t + (EMPRESAS[id] ? q * preco(id) : 0), 0);

// Dividendos: rendem aos pouquinhos o tempo todo; são pagos (no banco) quando a pessoa mexe na bolsa ou olha o !saldo
function receberDividendos(c) {
    const ultimo = c.acoesDividendo || Date.now();
    const tempo = Math.min(Date.now() - ultimo, 7 * DIA) / DIA; // no máximo 7 dias acumulados
    c.acoesDividendo = Date.now();
    let valor = 0;
    for (const [id, q] of Object.entries(c.acoes || {})) if (EMPRESAS[id]) valor += q * preco(id) * EMPRESAS[id].div * tempo;
    valor = Math.floor(valor);
    if (valor > 0) c.banco = (c.banco || 0) + valor;
    return valor;
}

function verBolsa(msg, c) {
    const b = bolsa();
    const div = receberDividendos(c);
    const linhas = Object.entries(EMPRESAS).map(([id, e]) =>
        `${e.emoji} *${e.nome}* (${e.simbolo}): *${reais(b.precos[id])}*\n` +
        `   24h: ${variacao(id, 48)} · ${e.div ? `💸 ${String(+(e.div * 100).toFixed(2)).replace('.', ',')}%/dia` : 'sem dividendo'}\n   ${grafico(id)} _(${e.texto})_`);
    const minhas = Object.entries(carteira(c)).filter(([id, q]) => q > 0 && EMPRESAS[id]).map(([id, q]) => {
        const valor = q * b.precos[id];
        const lucro = valor - (c.acoesCusto[id] || 0);
        return `${EMPRESAS[id].emoji} ${q} ${EMPRESAS[id].simbolo} = *${api.dinheiro(Math.floor(valor))}* (${lucro >= 0 ? '🟢 +' : '🔴 -'}${api.dinheiro(Math.abs(Math.round(lucro)))})`;
    });
    const proximo = MINUTOS_POR_PASSO - Math.floor((Date.now() - b.atualizado) / 60000);
    return msg.reply(`📈 *BOLSA DO GODO*\n_(o preço muda a cada ${MINUTOS_POR_PASSO} min · próximo em ${Math.max(proximo, 1)} min)_\n\n${linhas.join('\n\n')}\n\n` +
        (b.noticias.length ? `📰 *Últimas notícias:*\n${b.noticias.join('\n')}\n\n` : '') +
        (minhas.length ? `💼 *Suas ações:*\n${minhas.join('\n')}\n` : '') +
        (div ? `💸 Você recebeu *${api.dinheiro(div)}* de dividendos (no banco)\n` : '') +
        (minhas.length || div ? '\n' : '') +
        '🛒 *!compraracoes pastel 10* (10 ações) · *tudo* = o máximo que der\n💰 *!venderacoes pastel tudo* (ou um número de ações)\n' +
        `🔒 _Ninguém rouba ações · taxa de ${(TAXA * 100).toFixed(1).replace('.', ',')}% · dividendos caem no banco · Leão cobra só do lucro_`);
}

const lerEmpresa = (t) => APELIDOS_EMPRESA[sem(t)];

function comprarAcoes(msg, c, resto) {
    const id = lerEmpresa(resto[0]);
    if (!id) return msg.reply('🛒 Use assim: *!compraracoes pastel 10* (empresas: pastel, banco, godocorp, zappetro, memeflix)');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    const p = preco(id);
    const qtd = /^(tudo|all|max)$/i.test(resto[1] || '') ? Math.floor(Math.max(c.saldo, 0) / (p * (1 + TAXA))) : parseInt(resto[1], 10);
    if (!qtd || qtd < 1) return msg.reply(`🛒 Diga quantas ações: *!compraracoes ${id} 10* (1 ação custa ${reais(p)})`);
    const custo = Math.ceil(qtd * p * (1 + TAXA));
    if (custo > c.saldo) return msg.reply(`💸 ${qtd} ações custam ${api.dinheiro(custo)} e você tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    receberDividendos(c); // paga o que já rendeu antes de mudar a quantidade
    c.saldo -= custo;
    carteira(c)[id] = (c.acoes[id] || 0) + qtd;
    c.acoesCusto[id] = (c.acoesCusto[id] || 0) + custo;
    api.salvar();
    const e = EMPRESAS[id];
    return msg.reply(`${e.emoji} Comprou *${qtd} ações da ${e.nome}* a ${reais(p)} cada (total ${api.dinheiro(custo)}, já com a taxa)\n` +
        `💼 Agora tem: ${c.acoes[id]} ${e.simbolo} · 👛 Carteira: ${api.dinheiro(c.saldo)}` +
        (e.div ? `\n💸 Rende uns ${api.dinheiro(Math.floor(c.acoes[id] * p * e.div))} por dia em dividendos` : ''));
}

function venderAcoes(msg, c, resto) {
    const id = lerEmpresa(resto[0]);
    if (!id) return msg.reply('💰 Use assim: *!venderacoes pastel tudo* ou *!venderacoes pastel 5*');
    const e = EMPRESAS[id];
    const tenho = carteira(c)[id] || 0;
    if (tenho <= 0) return msg.reply(`💰 Você não tem ações da ${e.nome}. Compre com *!compraracoes ${id} 10*`);
    const qtd = /^(tudo|all)$/i.test(resto[1] || '') ? tenho : Math.min(parseInt(resto[1], 10) || 0, tenho);
    if (!qtd) return msg.reply(`💰 Diga quantas vender: *!venderacoes ${id} tudo* ou *!venderacoes ${id} 5* (você tem ${tenho})`);
    const div = receberDividendos(c);
    const p = preco(id);
    const custo = Math.round((c.acoesCusto[id] || 0) * (qtd / tenho));
    const recebe = Math.floor(qtd * p * (1 - TAXA));
    c.acoes[id] = tenho - qtd;
    c.acoesCusto[id] = (c.acoesCusto[id] || 0) - custo;
    if (!c.acoes[id]) { delete c.acoes[id]; delete c.acoesCusto[id]; }
    const lucro = recebe - custo;
    let leao = '';
    if (lucro > 0) { c.saldo += recebe - lucro; leao = ganhar(c, lucro); } else c.saldo += recebe;
    api.salvar();
    return msg.reply(`${e.emoji} Vendeu *${qtd} ações da ${e.nome}* a ${reais(p)} e recebeu *${api.dinheiro(recebe)}*\n` +
        `${lucro >= 0 ? `📈 Lucro: +${api.dinheiro(lucro)}` : `📉 Prejuízo: -${api.dinheiro(-lucro)}`}${leao}` +
        (div ? `\n💸 + ${api.dinheiro(div)} de dividendos no banco` : '') + `\n👛 Carteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- 🏝️ Bens de luxo ----------
// protecao = chance a menos do ladrão (soma com o resto, máximo 20%) · renda = por dia, cai no banco
const BENS = {
    casa: { nome: 'Casa própria', emoji: '🏠', preco: 30000, protecao: 0.05, texto: 'ladrões têm -5% de chance contra você' },
    carro: { nome: 'Carro esportivo', emoji: '🏎️', preco: 80000, salario: 0.1, texto: '+10% no salário do !trabalhar' },
    mansao: { nome: 'Mansão', emoji: '🏰', preco: 200000, protecao: 0.05, renda: 1200, texto: '-5% de chance pros ladrões e R$ 1.200/hora alugando a edícula' },
    iate: { nome: 'Iate', emoji: '🛥️', preco: 350000, pesca: 0.25, renda: 2000, texto: '+25% no !pescar e R$ 2.000/hora de passeios' },
    jatinho: { nome: 'Jatinho', emoji: '✈️', preco: 600000, renda: 3500, texto: 'R$ 3.500/hora alugando pra famosos' },
    ilha: { nome: 'Ilha particular', emoji: '🏝️', preco: 1500000, renda: 9000, texto: 'R$ 9.000/hora de turismo' },
    // #298: bens novos pra quem já tem tudo
    helicoptero: { nome: 'Helicóptero', emoji: '🚁', preco: 3000000, renda: 15000, texto: 'R$ 15.000/hora de passeios panorâmicos' },
    castelo: { nome: 'Castelo medieval', emoji: '🏯', preco: 8000000, protecao: 0.05, renda: 38000, texto: '-5% de chance pros ladrões e R$ 38.000/hora de visitas' },
    arranhaceu: { nome: 'Arranha-céu', emoji: '🏙️', preco: 25000000, renda: 115000, texto: 'R$ 115.000/hora alugando escritórios' },
    estacao: { nome: 'Estação espacial', emoji: '🚀', preco: 70000000, renda: 310000, texto: 'R$ 310.000/hora de turismo espacial · o luxo máximo' },
};
const APELIDOS_BEM = {
    casa: 'casa', casapropria: 'casa', carro: 'carro', carroesportivo: 'carro', esportivo: 'carro', ferrari: 'carro',
    mansao: 'mansao', iate: 'iate', barco: 'iate', jatinho: 'jatinho', jato: 'jatinho', aviao: 'jatinho',
    ilha: 'ilha', ilhaparticular: 'ilha',
    helicoptero: 'helicoptero', heli: 'helicoptero', castelo: 'castelo', arranhaceu: 'arranhaceu', predio: 'arranhaceu', estacao: 'estacao', estacaoespacial: 'estacao', espacial: 'estacao',
};
const temBem = (c, id) => !!(c.bens && c.bens[id]);
const bonusBens = (c, campo) => Object.entries(BENS).reduce((t, [id, b]) => t + (temBem(c, id) ? b[campo] || 0 : 0), 0);
const valorBens = (c) => Object.entries(BENS).reduce((t, [id, b]) => t + (temBem(c, id) ? b.preco : 0), 0);

// Renda dos bens (por hora): acumula até 12h e cai no banco quando a pessoa olha o !saldo ou os bens
const HORA = 3600000;
const HORAS_RENDA = 12;
function receberRenda(c) {
    const porHora = bonusBens(c, 'renda');
    if (!porHora) { c.bensRenda = Date.now(); return 0; }
    const tempo = Math.min(Date.now() - (c.bensRenda || Date.now()), HORAS_RENDA * HORA) / HORA;
    c.bensRenda = Date.now();
    const valor = Math.floor(porHora * tempo);
    if (valor > 0) c.banco = (c.banco || 0) + valor;
    return valor;
}

function verBens(msg, c) {
    const renda = receberRenda(c);
    const linhas = Object.entries(BENS).map(([id, b]) =>
        `${temBem(c, id) ? '✅' : b.emoji} *${b.nome}*: ${api.dinheiro(b.preco)}${temBem(c, id) ? ' _(é seu!)_' : ` · *!comprarbem ${id}*`}\n   _${b.texto}_`);
    api.salvar();
    return msg.reply(`🏝️ *BENS DE LUXO*\n\n${linhas.join('\n')}\n\n` +
        (renda ? `💸 Seus bens renderam *${api.dinheiro(renda)}* (no banco)\n` : '') +
        `💰 Paga com o dinheiro da carteira · vender (*!venderbem nome*) devolve só *metade*\n🔒 _Ninguém rouba seus bens · a renda por hora junta até 12h e cai no banco quando você olha o *!saldo* ou *!bens*_`);
}

function comprarBem(msg, c, resto) {
    const id = APELIDOS_BEM[sem(resto.join(''))];
    if (!id) return verBens(msg, c);
    const b = BENS[id];
    if (temBem(c, id)) return msg.reply(`${b.emoji} Você já tem ${b.nome}! (é 1 de cada)`);
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    if (c.saldo < b.preco) return msg.reply(`💸 ${b.emoji} ${b.nome} custa ${api.dinheiro(b.preco)} e você tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    receberRenda(c); // fecha a conta da renda antes de mudar os bens
    c.saldo -= b.preco;
    c.bens = c.bens || {};
    c.bens[id] = Date.now();
    api.salvar();
    return msg.reply(`🎉 ${b.emoji} *${c.nome || 'Você'} comprou ${b.nome}!* (${api.dinheiro(b.preco)})\n✨ ${b.texto}\n👛 Carteira: ${api.dinheiro(c.saldo)}`);
}

function venderBem(msg, c, resto) {
    const id = APELIDOS_BEM[sem(resto.join(''))];
    if (!id || !temBem(c, id)) return msg.reply('🏷️ Use assim: *!venderbem casa* (só dá pra vender o que você tem · veja na *!bens*)');
    const b = BENS[id];
    receberRenda(c);
    const valor = Math.floor(b.preco / 2);
    delete c.bens[id];
    c.saldo += valor;
    let doCofre = '';
    if (c.cofreCasa && !capacidadeCofre(c)) { // vendeu a última casa: esvazia o cofre na carteira
        c.saldo += c.cofreCasa;
        doCofre = `\n🏠 O cofre veio junto na mudança: +${api.dinheiro(c.cofreCasa)} na carteira`;
        c.cofreCasa = 0;
    }
    api.salvar();
    return msg.reply(`🏷️ Vendeu ${b.emoji} ${b.nome} por *${api.dinheiro(valor)}* (metade do preço)${doCofre}\n👛 Carteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- 👑 Títulos (só pra ostentar) ----------
const TITULOS = {
    emergente: { nome: 'Emergente', emoji: '🤑', preco: 5000 },
    burgues: { nome: 'Burguês', emoji: '💎', preco: 25000 },
    barao: { nome: 'Barão', emoji: '🎩', preco: 100000 },
    magnata: { nome: 'Magnata', emoji: '👑', preco: 500000 },
    lenda: { nome: 'Lenda do Godo', emoji: '🌌', preco: 2000000 },
};
const APELIDOS_TITULO = { emergente: 'emergente', burgues: 'burgues', barao: 'barao', baronesa: 'barao', magnata: 'magnata', lenda: 'lenda', lendadogodo: 'lenda' };
const tituloTexto = (c) => (c.titulo && TITULOS[c.titulo] ? `${TITULOS[c.titulo].emoji} ${TITULOS[c.titulo].nome}` : '');

function titulos(msg, c, resto) {
    const pedido = sem(resto.join(''));
    c.titulos = c.titulos || [];
    if (/^(nenhum|tirar|remover|sem)$/.test(pedido)) {
        c.titulo = null;
        api.salvar();
        return msg.reply('🏷️ Pronto, você está sem título agora. (os que você comprou continuam seus)');
    }
    const id = APELIDOS_TITULO[pedido];
    if (!id) {
        const linhas = Object.entries(TITULOS).map(([tid, t]) =>
            `${t.emoji} *${t.nome}*: ${c.titulos.includes(tid) ? (c.titulo === tid ? '✅ _usando_' : `_seu · *!titulo ${tid}* pra usar_`) : `${api.dinheiro(t.preco)} · *!titulo ${tid}*`}`);
        return msg.reply(`👑 *TÍTULOS*\n_Aparecem junto do seu nome no *!saldo*, *!ricos* e *!hall*. Só pra ostentar!_\n\n${linhas.join('\n')}\n\n_Tirar o título: *!titulo nenhum*_`);
    }
    const t = TITULOS[id];
    if (!c.titulos.includes(id)) {
        if (c.saldo < t.preco) return msg.reply(`💸 O título ${t.emoji} ${t.nome} custa ${api.dinheiro(t.preco)} e você tem ${api.dinheiro(c.saldo)} na carteira.`);
        c.saldo -= t.preco;
        c.titulos.push(id);
    }
    c.titulo = id;
    api.salvar();
    return msg.reply(`👑 Agora você é *${t.emoji} ${t.nome}*! Aparece junto do seu nome nos rankings.\n👛 Carteira: ${api.dinheiro(c.saldo)}`);
}

// ---------- Ligações com o resto da economia ----------
// Ações + bens (pelo preço de compra): entram no patrimônio dos rankings
// ---------- 🧺 Lavar dinheiro: conta na Suíça ----------
// O Leão cobra pela faixa do seu dinheiro (carteira + banco). O que está na Suíça NÃO conta
// pra essa faixa, então paga menos imposto. Mas lavar tem risco: a PF pode pegar tudo.
const CHANCE_PF = 0.3;        // 30% de chance de ser pego ao lavar
const TAXA_LAVAGEM = 0.15;    // o "laranja" cobra 15%
const MINIMO_LAVAGEM = 10000;
const ESPERA_LAVAR = 3600000; // 1 lavagem por hora
function lerQuanto(texto, maximo) {
    if (/^(tudo|all|todo)$/i.test(texto || '')) return Math.max(Math.floor(maximo), 0);
    const m = String(texto || '').toLowerCase().replace(/\./g, '').match(/^(\d+(?:,\d+)?)(k|mi|m)?$/);
    if (!m) return 0;
    const n = parseFloat(m[1].replace(',', '.'));
    return Math.floor(n * (m[2] === 'k' ? 1e3 : m[2] ? 1e6 : 1));
}
function lavar(msg, c, resto) {
    if (!resto.length) {
        return msg.reply(
            `🧺 *LAVAGEM DE DINHEIRO*\n\n🇨🇭 Na Suíça: *${api.dinheiro(c.suica || 0)}*\n\n` +
            '🦁 O Leão cobra pela faixa do seu dinheiro (carteira + banco). O que está na Suíça *não conta* pra faixa, então você paga menos imposto.\n\n' +
            `✅ ${Math.round((1 - CHANCE_PF) * 100)}% de chance: o dinheiro vai pra Suíça (o laranja cobra ${TAXA_LAVAGEM * 100}%)\n` +
            `🚔 ${CHANCE_PF * 100}% de chance: a Polícia Federal pega e você *perde tudo* que tentou lavar\n\n` +
            `Mínimo ${api.dinheiro(MINIMO_LAVAGEM)} · 1 vez por hora · sai da carteira\n` +
            '🔒 _Ninguém rouba o dinheiro da Suíça (mas também não dá pra gastar direto)_\n\n' +
            '_Lavar: *!lavar 100k* ou *!lavar tudo* · Trazer de volta pro banco: *!trazer 50k*_');
    }
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    c.ultimo = c.ultimo || {};
    const falta = (c.ultimo.lavar || 0) + ESPERA_LAVAR - Date.now();
    if (falta > 0) return msg.reply(`🧺 O laranja ainda está "secando" o último dinheiro. Volta em *${Math.ceil(falta / 60000)} min*.`);
    const valor = lerQuanto(resto[0], c.saldo);
    if (valor < MINIMO_LAVAGEM) return msg.reply(`🧺 O mínimo pra lavar é ${api.dinheiro(MINIMO_LAVAGEM)}. Ex.: *!lavar 100k*`);
    if (valor > c.saldo) return msg.reply(`💸 Você só tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    c.ultimo.lavar = Date.now();
    c.saldo -= valor;
    if (Math.random() < CHANCE_PF) {
        api.salvar();
        return msg.reply(`🚔🚨 *OPERAÇÃO LAVA-GODO!* A Polícia Federal pegou o laranja e apreendeu *${api.dinheiro(valor)}*.\nO dinheiro foi perdido. 😭`);
    }
    const limpo = Math.floor(valor * (1 - TAXA_LAVAGEM));
    c.suica = (c.suica || 0) + limpo;
    api.salvar();
    return msg.reply(`🧺✨ Lavagem concluída! O laranja ficou com ${api.dinheiro(valor - limpo)} e *${api.dinheiro(limpo)}* foram pra Suíça 🇨🇭\n` +
        `Total na Suíça: *${api.dinheiro(c.suica)}* · o Leão não enxerga esse dinheiro 🦁🙈`);
}
function trazer(msg, c, resto) {
    if (!c.suica) return msg.reply('🇨🇭 Você não tem dinheiro na Suíça. Use *!lavar*.');
    const valor = lerQuanto(resto[0], c.suica);
    if (!valor) return msg.reply(`🇨🇭 Diga quanto: *!trazer 50k* ou *!trazer tudo* (você tem ${api.dinheiro(c.suica)} lá)`);
    if (valor > c.suica) return msg.reply(`🇨🇭 Você só tem ${api.dinheiro(c.suica)} na Suíça.`);
    c.suica -= valor;
    c.banco = (c.banco || 0) + valor;
    api.salvar();
    return msg.reply(`🇨🇭➡️🏦 Trouxe *${api.dinheiro(valor)}* da Suíça pro banco.\n_Lembre: no banco ele volta a contar pra faixa do Leão._`);
}


// ---------- 🇨🇭 Destino do dinheiro (#192) ----------
// "!destino suica": tudo que a pessoa GANHA vai direto pra Suíça, sem passar pelo Leão.
// Mas o laranja cobra a mesma taxa da lavagem e, a cada pagamento, a PF pode apreender tudo.
const CHANCE_PF_DESTINO = 0.2;
function ganharNaSuica(c, valor) {
    if (Math.random() < CHANCE_PF_DESTINO) {
        return `\n🚔 _A PF pegou o laranja no caminho pra Suíça e apreendeu ${api.dinheiro(valor)}!_`;
    }
    const limpo = Math.floor(valor * (1 - TAXA_LAVAGEM));
    const diabo = require('./economia-pacto').parteDoDiabo(c, limpo);
    c.suica = (c.suica || 0) + limpo - diabo;
    return `\n🇨🇭 _Foi direto pra Suíça: ${api.dinheiro(limpo - diabo)} (o laranja ficou com ${api.dinheiro(valor - limpo)}, o Leão nem viu 🙈)_` +
        (diabo > 0 ? `\n😈 _O Diabo levou ${api.dinheiro(diabo)} (Marca do Diabo)_` : '');
}
function destino(msg, c, resto) {
    const qual = sem(resto[0]);
    if (['suica', 'suiça', 'suisa'].includes(qual)) {
        c.destinoSuica = true;
        api.salvar();
        return msg.reply('🇨🇭 *Pronto!* Agora tudo que você ganhar (trabalho, crime, negócios, apostas...) vai *direto pra Suíça*.\n\n' +
            `🦁 O Leão não cobra nada\n🧺 O laranja fica com ${TAXA_LAVAGEM * 100}% de cada pagamento\n🚔 Em cada pagamento, ${CHANCE_PF_DESTINO * 100}% de chance de a PF apreender tudo\n\n` +
            '_Pra usar o dinheiro: *!trazer 50k* (vai pro banco) · Voltar ao normal: *!destino carteira*_');
    }
    if (['carteira', 'normal', 'banco'].includes(qual)) {
        delete c.destinoSuica;
        api.salvar();
        return msg.reply('👛 Pronto! O que você ganhar volta a cair na *carteira* (e o Leão volta a cobrar 🦁).');
    }
    return msg.reply(`🧭 *PRA ONDE VAI O SEU DINHEIRO?*\nAgora: *${c.destinoSuica ? '🇨🇭 direto pra Suíça' : '👛 carteira'}*\n\n` +
        `👛 *!destino carteira*: cai na carteira e o Leão cobra pela sua faixa\n` +
        `🇨🇭 *!destino suica*: vai direto pra Suíça, sem Leão, mas o laranja leva ${TAXA_LAVAGEM * 100}% e a PF pode apreender (${CHANCE_PF_DESTINO * 100}% por pagamento)`);
}

// ---------- 🏠 Cofre de casa (#193) ----------
// Quem tem casa ou mansão guarda dinheiro em casa: o Leão não conta, mas dá pra ser invadido.
const CAPACIDADE_COFRE = { casa: 300000, mansao: 3000000 };
const capacidadeCofre = (c) => Math.max(temBem(c, 'mansao') ? CAPACIDADE_COFRE.mansao : 0, temBem(c, 'casa') ? CAPACIDADE_COFRE.casa : 0);
const INVASAO = { chance: 0.4, porcentagem: [20, 40], multa: [3000, 8000], espera: 2 * HORA, mesmaVitima: 12 * HORA, minimo: 5000, muroMansao: 0.1 };
function cofre(msg, c, resto) {
    const cap = capacidadeCofre(c);
    if (!cap) return msg.reply('🏠 Pra ter um cofre em casa você precisa de uma *casa* ou *mansão* (*!bens*).');
    const sub = sem(resto[0]);
    const guardado = c.cofreCasa || 0;
    if (['guardar', 'por', 'colocar', 'depositar'].includes(sub)) {
        const valor = lerQuanto(resto[1], Math.min(c.saldo, cap - guardado));
        if (!valor) return msg.reply('🏠 Diga quanto: *!cofre guardar 50k* ou *!cofre guardar tudo*');
        if (valor > c.saldo) return msg.reply(`💸 Você só tem ${api.dinheiro(c.saldo)} na carteira.`);
        if (guardado + valor > cap) return msg.reply(`🏠 Não cabe! Seu cofre guarda até ${api.dinheiro(cap)} (tem ${api.dinheiro(guardado)}).${temBem(c, 'mansao') ? '' : ' Na mansão cabe ' + api.dinheiro(CAPACIDADE_COFRE.mansao) + '.'}`);
        c.saldo -= valor;
        c.cofreCasa = guardado + valor;
        api.salvar();
        return msg.reply(`🏠🔐 Guardou ${api.dinheiro(valor)} no cofre de casa.\nNo cofre: *${api.dinheiro(c.cofreCasa)}* · 👛 Carteira: ${api.dinheiro(c.saldo)}\n_O Leão não conta esse dinheiro, mas cuidado com o *!invadir*_ 👀`);
    }
    if (['tirar', 'pegar', 'sacar'].includes(sub)) {
        const valor = lerQuanto(resto[1], guardado);
        if (!valor) return msg.reply('🏠 Diga quanto: *!cofre tirar 50k* ou *!cofre tirar tudo*');
        if (valor > guardado) return msg.reply(`🏠 Seu cofre só tem ${api.dinheiro(guardado)}.`);
        c.cofreCasa = guardado - valor;
        c.saldo += valor;
        api.salvar();
        return msg.reply(`🏠 Tirou ${api.dinheiro(valor)} do cofre.\nNo cofre: *${api.dinheiro(c.cofreCasa)}* · 👛 Carteira: ${api.dinheiro(c.saldo)}`);
    }
    return msg.reply(`🏠 *COFRE DE CASA*\n\n🔐 Guardado: *${api.dinheiro(guardado)}* de ${api.dinheiro(cap)}\n\n` +
        '✅ O Leão *não conta* esse dinheiro pra sua faixa de imposto\n' +
        `⚠️ Mas outras pessoas podem invadir sua casa (*!invadir @pessoa*) e levar ${INVASAO.porcentagem[0]}% a ${INVASAO.porcentagem[1]}%\n` +
        `🛡️ Mansão tem muro (-${INVASAO.muroMansao * 100}% de chance pro ladrão); segurança, cachorro e Casca Grossa também ajudam\n\n` +
        '_*!cofre guardar 50k* · *!cofre tirar tudo*_');
}
function invadir(msg, c, pessoa, alvo) {
    if (!alvo) return msg.reply(`🏚️ Use assim: *!invadir @pessoa*\nVocê tenta entrar na casa da pessoa e levar parte do *cofre de casa* dela. Dá pra tentar a cada ${INVASAO.espera / HORA}h.`);
    if (alvo === pessoa) return msg.reply('🏚️ Invadir a própria casa? Usa a chave 😂');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    c.ultimo = c.ultimo || {};
    const falta = (c.ultimo.invadir || 0) + INVASAO.espera - Date.now();
    if (falta > 0) return msg.reply(`⏳ A vizinhança ainda está de olho em você! Pode invadir de novo em *${api.tempoTexto(falta)}*.`);
    const v = api.conta(msg.from, alvo);
    const nome = v.nome || 'essa pessoa';
    if (!capacidadeCofre(v)) return msg.reply(`🏚️ ${nome} nem tem casa! Mora de aluguel 😂`);
    v.invadidaEm = v.invadidaEm || 0;
    const faltaMesma = v.invadidaEm + INVASAO.mesmaVitima - Date.now();
    if (faltaMesma > 0) return msg.reply(`🚓 A casa de ${nome} foi invadida há pouco e agora tem viatura na porta. Tenta de novo em *${api.tempoTexto(faltaMesma)}*.`);
    if ((v.cofreCasa || 0) < INVASAO.minimo) return msg.reply(`🏚️ O cofre da casa de ${nome} está quase vazio. Não compensa o risco.`);
    const extras = require('./economia-extras');
    c.ultimo.invadir = Date.now();
    v.invadidaEm = Date.now();
    const [protecaoChance, protecaoValor] = extras.protecaoRoubo(v);
    const peDeCabra = extras.usarPeDeCabra(c);
    const muro = temBem(v, 'mansao') ? INVASAO.muroMansao : 0;
    const deuCerto = Math.random() < INVASAO.chance + extras.bonusChance(c, 'roubar') + peDeCabra - protecaoChance - muro;
    let texto;
    if (deuCerto) {
        const valor = Math.round(v.cofreCasa * api.entre(INVASAO.porcentagem) / 100 * (1 - protecaoValor));
        v.cofreCasa -= valor;
        c.saldo += valor;
        v.vinganca = { ladrao: pessoa, valor, ate: Date.now() + 10 * 60000 }; // a vítima pode usar o !vingar
        texto = `🏚️🦹✅ Você pulou o muro, achou o cofre de ${api.marcar(alvo)} e levou *${api.dinheiro(valor)}*!`;
    } else {
        const multa = Math.round(api.entre(INVASAO.multa) * extras.fatorMulta(c));
        api.tirar(c, multa);
        v.saldo += multa;
        texto = `🏚️🚨❌ O alarme da casa de ${api.marcar(alvo)} disparou! Você fugiu pelo telhado e ainda pagou *${api.dinheiro(multa)}* de indenização.`;
    }
    api.salvar();
    return msg.reply(texto + (peDeCabra ? '\n🔧 _Usou um pé de cabra_' : '') + (muro ? '\n🧱 _Era uma mansão: o muro alto atrapalhou_' : ''), undefined, { mentions: [alvo] });
}

const patrimonioExtra = (c) => Math.floor(valorAcoes(c) + valorBens(c) + (c.suica || 0) + (c.cofreCasa || 0));
// Linha pro !saldo (e já paga dividendos e renda)
function linhaSaldo(c) {
    const div = receberDividendos(c);
    const renda = receberRenda(c);
    const acoes = Math.floor(valorAcoes(c));
    const bens = Object.entries(BENS).filter(([id]) => temBem(c, id)).map(([, b]) => b.emoji).join('');
    const partes = [];
    if (acoes) partes.push(`📈 Ações: ${api.dinheiro(acoes)}`);
    if (bens) partes.push(`🏝️ Bens: ${bens}`);
    if (c.suica || c.destinoSuica) partes.push(`🇨🇭 Suíça: ${api.dinheiro(c.suica || 0)}${c.destinoSuica ? ' _(o que você ganha vai pra lá)_' : ''}`);
    if (c.cofreCasa) partes.push(`🏠 Cofre de casa: ${api.dinheiro(c.cofreCasa)}`);
    if (div + renda > 0) partes.push(`💸 Rendeu ${api.dinheiro(div + renda)} (no banco)`);
    return partes.length ? '\n' + partes.join('\n') : '';
}

const COMANDOS = ['!acoes', '!ações', '!bolsa', '!compraracoes', '!compraracao', '!comprarações', '!venderacoes', '!venderacao', '!venderações',
    '!bens', '!luxo', '!comprarbem', '!venderbem', '!titulo', '!título', '!titulos', '!títulos', '!lavar', '!suica', '!suíça', '!trazer', '!destino', '!cofre', '!guardar', '!invadir'];
async function executar(msg, c, comando, resto, pessoa, mencionados = []) {
    const cmd = sem(comando);
    if (['!acoes', '!bolsa'].includes(cmd)) {
        const sub = sem(resto[0]);
        if (sub === 'comprar') return comprarAcoes(msg, c, resto.slice(1));
        if (sub === 'vender') return venderAcoes(msg, c, resto.slice(1));
        return verBolsa(msg, c);
    }
    if (cmd.startsWith('!comprara')) return comprarAcoes(msg, c, resto);
    if (cmd.startsWith('!vendera')) return venderAcoes(msg, c, resto);
    if (cmd === '!bens' || cmd === '!luxo') return resto.length ? comprarBem(msg, c, resto) : verBens(msg, c);
    if (cmd === '!comprarbem') return comprarBem(msg, c, resto);
    if (cmd === '!venderbem') return venderBem(msg, c, resto);
    if (cmd.startsWith('!titulo')) return titulos(msg, c, resto);
    if (cmd === '!lavar' || cmd === '!suica') return lavar(msg, c, resto);
    if (cmd === '!trazer') return trazer(msg, c, resto);
    if (cmd === '!destino') return destino(msg, c, resto);
    if (cmd === '!cofre') return cofre(msg, c, resto);
    if (cmd === '!guardar') return cofre(msg, c, ['guardar', ...resto]);
    if (cmd === '!invadir') return invadir(msg, c, pessoa, mencionados[0]);
    return null;
}

module.exports = { iniciar, executar, COMANDOS, bonusBens, tituloTexto, patrimonioExtra, linhaSaldo, ganharNaSuica };
