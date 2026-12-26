// ============================================================
//  CRIPTO (economia): moedas que sobem e descem sozinhas
//  Ideia dos recados #143 (cripto que ninguém rouba) e #144 (day trade)
//
//  • O preço muda a cada 10 minutos (igual pra todos os grupos)
//  • Cripto NÃO pode ser roubada (!roubar só pega a carteira)
//  • Comprar e vender cobra 1% de taxa da corretora
//  • Vendeu com lucro? O Leão cobra imposto só do lucro
// ============================================================

let api = null;
let ganhar = null;
function iniciar(funcoes, funcaoGanhar) { api = funcoes; ganhar = funcaoGanhar; }

const MINUTOS_POR_PASSO = 10;
const TAXA = 0.01; // 1% em cada compra e venda
const MOEDAS = {
    godo: { nome: 'GodoCoin', simbolo: 'GDC', emoji: '🪙', inicial: 1000, vol: 0.006, texto: 'a mais segura, mexe pouco' },
    bitcao: { nome: 'Bitcão', simbolo: 'BTCÃO', emoji: '🐕', inicial: 5000, vol: 0.03, texto: 'sobe e desce MUITO (bom pra day trade)' },
    fogueto: { nome: 'FoguetoCoin', simbolo: 'FGT', emoji: '🚀', inicial: 10, vol: 0.045, texto: 'MUITO arriscada: pode explodir pra cima ou pra baixo' },
};
const APELIDOS = {
    godo: 'godo', godocoin: 'godo', gdc: 'godo',
    bitcao: 'bitcao', bitcão: 'bitcao', btc: 'bitcao', btcao: 'bitcao', bitcoin: 'bitcao',
    fogueto: 'fogueto', foguetocoin: 'fogueto', fgt: 'fogueto', foguete: 'fogueto',
};

// Número sorteado no formato de "sino" (a maioria perto de 0, às vezes longe)
function sino() {
    const u = 1 - Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

// Atualiza os preços até agora (o bot não precisa ficar rodando um relógio: calcula na hora que alguém olha)
function mercado() {
    const d = api.dados;
    if (!d.cripto) {
        d.cripto = { precos: {}, historico: {}, atualizado: Date.now() };
        for (const [id, m] of Object.entries(MOEDAS)) { d.cripto.precos[id] = m.inicial; d.cripto.historico[id] = [m.inicial]; }
    }
    const passos = Math.min(Math.floor((Date.now() - d.cripto.atualizado) / (MINUTOS_POR_PASSO * 60000)), 300);
    if (passos <= 0) return d.cripto;
    for (let k = 0; k < passos; k++) {
        for (const [id, m] of Object.entries(MOEDAS)) {
            let log = Math.log(d.cripto.precos[id]);
            log += -0.01 * (log - Math.log(m.inicial)) + m.vol * sino(); // anda aleatório, mas puxa de leve pro preço inicial (não some nem explode pra sempre)
            if (id === 'fogueto' && Math.random() < 0.01) log += Math.random() < 0.5 ? Math.log(2) : Math.log(0.45); // PUMP ou CRASH
            d.cripto.precos[id] = Math.max(Math.exp(log), 0.01);
            const h = d.cripto.historico[id];
            h.push(d.cripto.precos[id]);
            if (h.length > 150) h.shift(); // guarda ~1 dia
        }
    }
    d.cripto.atualizado += passos * MINUTOS_POR_PASSO * 60000;
    api.salvar();
    return d.cripto;
}

const preco = (id) => mercado().precos[id];
const textoPreco = (v) => (v >= 100 ? api.dinheiro(Math.round(v)) : `💵 R$ ${v.toFixed(2).replace('.', ',')}`);
const qtdTexto = (q) => (q >= 100 ? q.toFixed(1) : q >= 1 ? q.toFixed(3) : q.toFixed(5)).replace('.', ',');
function variacao(id, passosAtras) {
    const h = mercado().historico[id];
    const antes = h[Math.max(h.length - 1 - passosAtras, 0)];
    const pct = ((h[h.length - 1] - antes) / antes) * 100;
    return `${pct >= 0 ? '🟢 +' : '🔴 '}${pct.toFixed(1).replace('.', ',')}%`;
}
function grafico(id) {
    const h = mercado().historico[id].slice(-12);
    const min = Math.min(...h);
    const max = Math.max(...h);
    const barras = '▁▂▃▄▅▆▇█';
    return h.map((v) => barras[max === min ? 3 : Math.round(((v - min) / (max - min)) * 7)]).join('');
}

function carteira(c) {
    c.cripto = c.cripto || {};
    c.criptoCusto = c.criptoCusto || {};
    return c.cripto;
}

function verMercado(msg, c) {
    const m = mercado();
    const minha = carteira(c);
    const linhas = Object.entries(MOEDAS).map(([id, x]) =>
        `${x.emoji} *${x.nome}* (${x.simbolo}): *${textoPreco(m.precos[id])}*\n` +
        `   1h: ${variacao(id, 6)} · 24h: ${variacao(id, 144)}\n   ${grafico(id)} _(${x.texto})_`);
    const meus = Object.entries(minha).filter(([, q]) => q > 0).map(([id, q]) => {
        const valor = q * m.precos[id];
        const custo = c.criptoCusto[id] || 0;
        const lucro = valor - custo;
        return `${MOEDAS[id].emoji} ${qtdTexto(q)} ${MOEDAS[id].simbolo} = *${api.dinheiro(Math.floor(valor))}* (${lucro >= 0 ? '🟢 +' : '🔴 -'}${api.dinheiro(Math.abs(Math.round(lucro)))})`;
    });
    const proximo = MINUTOS_POR_PASSO - Math.floor((Date.now() - m.atualizado) / 60000);
    return msg.reply(`📊 *MERCADO CRIPTO*\n_(o preço muda a cada ${MINUTOS_POR_PASSO} min · próximo em ${Math.max(proximo, 1)} min)_\n\n${linhas.join('\n\n')}\n\n` +
        (meus.length ? `💼 *Sua carteira cripto:*\n${meus.join('\n')}\n\n` : '') +
        '🛒 *!comprarcripto godo 1000* (gasta R$ 1.000)\n💰 *!vendercripto godo tudo* (ou um valor em R$)\n' +
        `🔒 _Cripto ninguém rouba! · taxa de ${TAXA * 100}% em cada compra e venda · Leão cobra só do lucro_`);
}

function lerMoeda(texto) { return APELIDOS[api.semAcento(String(texto || '').toLowerCase())] ; }

function comprar(msg, c, resto) {
    const id = lerMoeda(resto[0]);
    if (!id) return msg.reply('🛒 Use assim: *!comprarcripto godo 1000* (moedas: godo, bitcao, fogueto)');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    const valor = /^(tudo|all)$/i.test(resto[1] || '') ? Math.max(c.saldo, 0) : parseInt(resto[1], 10);
    if (!valor || valor < 10) return msg.reply(`🛒 Diga quanto quer gastar: *!comprarcripto ${id} 1000* (mínimo R$ 10)`);
    if (valor > c.saldo) return msg.reply(`💸 Você só tem ${api.dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque com *!sacar*)' : ''}`);
    const p = preco(id);
    const qtd = (valor * (1 - TAXA)) / p;
    c.saldo -= valor;
    carteira(c)[id] = (c.cripto[id] || 0) + qtd;
    c.criptoCusto[id] = (c.criptoCusto[id] || 0) + valor;
    api.salvar();
    const m = MOEDAS[id];
    return msg.reply(`${m.emoji} Comprou *${qtdTexto(qtd)} ${m.simbolo}* por ${api.dinheiro(valor)} (preço ${textoPreco(p)}, taxa ${api.dinheiro(Math.round(valor * TAXA))})\n` +
        `💼 Agora tem: ${qtdTexto(c.cripto[id])} ${m.simbolo} · 👛 Carteira: ${api.dinheiro(c.saldo)}\n_Venda com *!vendercripto ${id} tudo*_`);
}

function vender(msg, c, resto) {
    const id = lerMoeda(resto[0]);
    if (!id) return msg.reply('💰 Use assim: *!vendercripto godo tudo* ou *!vendercripto godo 500* (em R$)');
    const tenho = carteira(c)[id] || 0;
    const m = MOEDAS[id];
    if (tenho <= 0) return msg.reply(`💰 Você não tem ${m.nome}. Compre com *!comprarcripto ${id} 1000*`);
    const p = preco(id);
    let qtd = tenho;
    if (!/^(tudo|all)$/i.test(resto[1] || '')) {
        const reais = parseInt(resto[1], 10);
        if (!reais) return msg.reply(`💰 Diga quanto vender: *!vendercripto ${id} tudo* ou *!vendercripto ${id} 500* (em R$)`);
        qtd = Math.min(reais / p, tenho);
    }
    const parte = qtd / tenho;
    const custo = (c.criptoCusto[id] || 0) * parte;
    const bruto = qtd * p;
    const recebe = Math.floor(bruto * (1 - TAXA));
    c.cripto[id] = tenho - qtd < 1e-9 ? 0 : tenho - qtd;
    c.criptoCusto[id] = (c.criptoCusto[id] || 0) - custo;
    if (!c.cripto[id]) { delete c.cripto[id]; delete c.criptoCusto[id]; }
    const lucro = recebe - Math.round(custo);
    let leao = '';
    if (lucro > 0) { c.saldo += recebe - lucro; leao = ganhar(c, lucro); } else c.saldo += recebe; // imposto só no lucro
    api.salvar();
    return msg.reply(`${m.emoji} Vendeu *${qtdTexto(qtd)} ${m.simbolo}* a ${textoPreco(p)} e recebeu *${api.dinheiro(recebe)}*\n` +
        `${lucro >= 0 ? `📈 Lucro: +${api.dinheiro(lucro)}` : `📉 Prejuízo: -${api.dinheiro(-lucro)}`}${leao}\n👛 Carteira: ${api.dinheiro(c.saldo)}`);
}

const COMANDOS = ['!cripto', '!criptos', '!comprarcripto', '!vendercripto'];
async function executar(msg, c, comando, resto) {
    if (comando === '!cripto' || comando === '!criptos') {
        const sub = api.semAcento((resto[0] || '').toLowerCase());
        if (sub === 'comprar') return comprar(msg, c, resto.slice(1));
        if (sub === 'vender') return vender(msg, c, resto.slice(1));
        return verMercado(msg, c);
    }
    if (comando === '!comprarcripto') return comprar(msg, c, resto);
    if (comando === '!vendercripto') return vender(msg, c, resto);
    return null;
}

module.exports = { iniciar, executar, COMANDOS, MOEDAS };
