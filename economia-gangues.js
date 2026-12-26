// ⚔️ GANGUES: grupos dentro do grupo, com caixa da gangue e guerra entre gangues
// Cada grupo do WhatsApp tem as suas gangues (a economia é separada por grupo).
//
// !gangue                       mostra a sua gangue (ou como criar)
// !gangue criar Nome            cria uma gangue (R$ 50 mil)
// !gangue convidar @pessoa      o líder convida · a pessoa aceita com !gangue entrar
// !gangue sair / expulsar @p    sai da gangue / o líder expulsa
// !gangue depositar 10k         põe dinheiro no caixa da gangue
// !gangue dividir               o líder divide o caixa igualmente entre todos
// !gangue atacar Nome           guerra contra outra gangue (até de OUTRO grupo): quem ganha leva parte do caixa
// !gangue comprar pistola 2     o líder compra armas/coletes com o caixa (arsenal da gangue)
// !gangue atacar morro          tenta tomar um bairro do mapa (rende dinheiro por hora pro caixa) · !gangue mapa
// Todo ataque abre 2 min de convocação: só luta quem mandar !reforço. A gangue com mais vitórias na semana ganha prêmio e coroa.
// !gangues                      ranking das gangues do grupo · !gangues geral: de todos os grupos (só o nome)
// O grupo atacado NÃO recebe mensagem sozinha (evita spam/ban): a notícia aparece no próximo !gangue deles.

let api;
function iniciar(funcoes) { api = funcoes; }

const H = 3600000;
const agora = () => Date.now();
const sem = (t) => api.semAcento(String(t || '').toLowerCase()).replace(/[^a-z0-9]/g, '');

const GANGUE = {
    preco: 50000,
    maxMembros: 6,
    esperaAtaque: 12 * H,     // a gangue só ataca a cada 12h
    protecao: 6 * H,          // e quem foi atacada fica 6h protegida
    leva: 0.15,               // quem ganha a guerra leva 15% do caixa da outra
    multaDerrota: 0.1,        // quem ataca e perde paga 10% do próprio caixa pra outra
    minimoAtacar: 2,          // precisa de pelo menos 2 membros pra atacar
};
const nivelDe = (c) => 1 + Math.floor(Math.sqrt((c.xp || 0) / 10));

function gangsDo(grupo) {
    api.dados.gangues = api.dados.gangues || {};
    return (api.dados.gangues[grupo] = api.dados.gangues[grupo] || {});
}
// A gangue da pessoa (e limpa se a gangue não existe mais)
function gangueDe(grupo, pessoa) {
    const c = api.conta(grupo, pessoa);
    const g = c.gangue && gangsDo(grupo)[c.gangue];
    if (c.gangue && (!g || !g.membros.includes(pessoa))) delete c.gangue;
    return c.gangue ? gangsDo(grupo)[c.gangue] : null;
}
// ---------- 🔫 Arsenal ----------
const ARSENAL = {
    faca: { nome: 'Faca', emoji: '🔪', preco: 5000, forca: 2 },
    pistola: { nome: 'Pistola', emoji: '🔫', preco: 20000, forca: 6 },
    fuzil: { nome: 'Fuzil', emoji: '💥', preco: 80000, forca: 20 },
    colete: { nome: 'Colete', emoji: '🪖', preco: 15000, texto: 'cada um diminui 10% do que vocês perdem numa derrota (até 50%)' },
};
const ARMAS = ['fuzil', 'pistola', 'faca'];
const APELIDOS_ARSENAL = { faca: 'faca', facas: 'faca', pistola: 'pistola', pistolas: 'pistola', arma: 'pistola', fuzil: 'fuzil', fuzis: 'fuzil', colete: 'colete', coletes: 'colete' };
// Cada membro carrega no máximo 2 armas e 1 colete: dinheiro sozinho não ganha guerra, precisa de gente
const limiteArmas = (g) => g.membros.length * 2;
const limiteColetes = (g) => g.membros.length;
const qtdArsenal = (g, item) => (g.arsenal && g.arsenal[item]) || 0;
const totalArmas = (g) => ARMAS.reduce((s, a) => s + qtdArsenal(g, a), 0);
function forcaArmas(g) {
    let vagas = limiteArmas(g);
    let forca = 0;
    for (const a of ARMAS) { const n = Math.min(qtdArsenal(g, a), vagas); forca += n * ARSENAL[a].forca; vagas -= n; }
    return forca;
}
const textoArsenal = (g) => Object.entries(ARSENAL).filter(([id]) => qtdArsenal(g, id)).map(([id, a]) => `${a.emoji}×${qtdArsenal(g, id)}`).join(' ') || '_vazio_';
// Quebra parte do arsenal depois da guerra (cada item tem "chance" de quebrar); devolve o texto do que quebrou
function quebrar(g, chance, itens) {
    const perdas = [];
    for (const id of itens) {
        let n = 0;
        for (let k = 0; k < qtdArsenal(g, id); k++) if (Math.random() < chance) n++;
        if (n) { g.arsenal[id] -= n; perdas.push(`${ARSENAL[id].emoji}×${n}`); }
    }
    return perdas.join(' ');
}

// Força na guerra: cada membro conta 10 + o nível dele, mais as armas do arsenal
const poderGangue = (grupo, g) => g.membros.reduce((s, id) => s + 10 + nivelDe(api.conta(grupo, id)), 0) + forcaArmas(g);

// Todas as gangues de todos os grupos (menos dos grupos com jogos removidos ou economia desligada)
function grupoFora(grupo) {
    try { if (require('./jogosbloqueados').bloqueado(grupo)) return true; } catch { /* sem o módulo */ }
    return (api.dados.gruposDesligados || []).includes(grupo);
}
function todasGangues() {
    const lista = [];
    for (const [grupo, gs] of Object.entries(api.dados.gangues || {})) {
        if (grupoFora(grupo)) continue;
        for (const [id, g] of Object.entries(gs)) lista.push({ grupo, id, g });
    }
    return lista;
}
const convites = new Map(); // grupo|pessoa → { id da gangue, até }

function ver(msg, pessoa) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) {
        return msg.reply(`⚔️ *GANGUES*\nVocê não está em nenhuma gangue.\n\n` +
            `➕ *!gangue criar Nome* cria uma (custa ${api.dinheiro(GANGUE.preco)})\n` +
            `📨 Ou peça pro líder de uma gangue te convidar (*!gangue convidar @você*) e mande *!gangue entrar*\n\n` +
            `_Gangues têm um caixa conjunto e podem guerrear entre si (*!gangue atacar Nome*). Veja as do grupo em *!gangues*._`);
    }
    const membros = g.membros.map((id) => `${id === g.lider ? '👑' : '•'} ${api.conta(msg.from, id).nome || 'Alguém'} (nv ${nivelDe(api.conta(msg.from, id))})`);
    const faltaAtaque = (g.ultimoAtaque || 0) + GANGUE.esperaAtaque - agora();
    return msg.reply(`⚔️ *GANGUE ${g.nome.toUpperCase()}*\n\n👥 Membros (${g.membros.length}/${GANGUE.maxMembros}):\n${membros.join('\n')}\n\n` +
        `💰 Caixa: *${api.dinheiro(g.caixa)}*\n💪 Força: *${poderGangue(msg.from, g)}*\n🔫 Arsenal: ${textoArsenal(g)} _(armas ${Math.min(totalArmas(g), limiteArmas(g))}/${limiteArmas(g)} contam)_\n🏆 Guerras: ${g.vitorias || 0} vitória(s) · ${g.derrotas || 0} derrota(s)\n` +
        `🗓️ Vitórias nesta semana: *${vitoriasNaSemana(g)}*${ehCampea(msg.from, idDaGangue(msg.from, g)) ? ' · 👑 *Gangue da semana passada!*' : ''}${g.titulos ? ` · 🏅 ${g.titulos} temporada(s) ganha(s)` : ''}\n` +
        `🗺️ Bairros: ${bairrosDe(msg.from, idDaGangue(msg.from, g)).map((b) => BAIRROS[b].emoji + ' ' + BAIRROS[b].nome).join(', ') || '_nenhum_ (*!gangue mapa*)'}\n` +
        `⚔️ Ataque: ${faltaAtaque > 0 ? `⏳ ${api.tempoTexto(faltaAtaque)}` : '✅ liberado (*!gangue atacar Nome* ou *!gangue atacar morro*)'}\n\n` +
        '_*!gangue depositar 10k* · *!gangue arsenal* · *!gangue convidar @pessoa* · *!gangue dividir* (líder) · *!gangue sair*_');
}

function criar(msg, c, pessoa, nomeTexto) {
    if (gangueDe(msg.from, pessoa)) return msg.reply('⚔️ Você já está numa gangue! Saia primeiro com *!gangue sair*.');
    const nome = String(nomeTexto || '').replace(/[*_~`@]/g, '').trim().slice(0, 24);
    if (nome.length < 3) return msg.reply('⚔️ Dê um nome com pelo menos 3 letras: *!gangue criar Os Brabos*');
    if (APELIDOS_BAIRRO[sem(nome)]) return msg.reply('⚔️ Esse é o nome de um bairro do mapa! Escolha outro nome pra gangue.');
    const gangs = gangsDo(msg.from);
    if (Object.values(api.dados.gangues || {}).some((gs) => Object.values(gs).some((g) => sem(g.nome) === sem(nome)))) return msg.reply('⚔️ Já existe uma gangue com esse nome (neste ou em outro grupo). Escolha outro!');
    const preso = api.bloqueio(c);
    if (preso) return msg.reply(preso);
    if (api.total(c) < GANGUE.preco) return msg.reply(`⚔️ Criar uma gangue custa ${api.dinheiro(GANGUE.preco)}. Você tem ${api.dinheiro(Math.max(api.total(c), 0))}.`);
    api.tirar(c, GANGUE.preco);
    const id = 'g' + agora().toString(36);
    gangs[id] = { nome, lider: pessoa, membros: [pessoa], caixa: 0, vitorias: 0, derrotas: 0, criada: agora() };
    c.gangue = id;
    api.salvar();
    return msg.reply(`⚔️🎉 *GANGUE ${nome.toUpperCase()} FUNDADA!* Você é o líder 👑\nConvide gente com *!gangue convidar @pessoa* (até ${GANGUE.maxMembros}).`);
}

function convidar(msg, pessoa, alvo) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) return msg.reply('⚔️ Você não tem gangue. Crie com *!gangue criar Nome*.');
    if (g.lider !== pessoa) return msg.reply('⚔️ Só o líder 👑 pode convidar.');
    if (!alvo) return msg.reply('⚔️ Marque quem você quer convidar: *!gangue convidar @pessoa*');
    if (g.membros.length >= GANGUE.maxMembros) return msg.reply(`⚔️ A gangue está cheia (${GANGUE.maxMembros} membros).`);
    if (gangueDe(msg.from, alvo)) return msg.reply('⚔️ Essa pessoa já está numa gangue.');
    convites.set(msg.from + '|' + alvo, { id: Object.keys(gangsDo(msg.from)).find((k) => gangsDo(msg.from)[k] === g), ate: agora() + 10 * 60000 });
    return msg.reply(`⚔️📨 ${api.marcar(alvo)}, você foi convidado(a) pra gangue *${g.nome}*!\nPra aceitar, mande *!gangue entrar* (vale por 10 min).`, undefined, { mentions: [alvo] });
}

function entrar(msg, pessoa) {
    const chave = msg.from + '|' + pessoa;
    const cv = convites.get(chave);
    if (!cv || cv.ate < agora()) return msg.reply('⚔️ Você não tem convite (ou ele expirou). Peça pro líder: *!gangue convidar @você*');
    if (gangueDe(msg.from, pessoa)) return msg.reply('⚔️ Você já está numa gangue.');
    const g = gangsDo(msg.from)[cv.id];
    convites.delete(chave);
    if (!g) return msg.reply('⚔️ Essa gangue não existe mais.');
    if (g.membros.length >= GANGUE.maxMembros) return msg.reply('⚔️ A gangue lotou antes de você entrar.');
    g.membros.push(pessoa);
    api.conta(msg.from, pessoa).gangue = cv.id;
    api.salvar();
    return msg.reply(`⚔️ *${api.conta(msg.from, pessoa).nome || 'Alguém'}* entrou na gangue *${g.nome}*! (${g.membros.length}/${GANGUE.maxMembros})`);
}

function sair(msg, pessoa, alvo, expulsando) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) return msg.reply('⚔️ Você não está em nenhuma gangue.');
    const quem = expulsando ? alvo : pessoa;
    if (expulsando) {
        if (g.lider !== pessoa) return msg.reply('⚔️ Só o líder 👑 pode expulsar.');
        if (!alvo || !g.membros.includes(alvo) || alvo === pessoa) return msg.reply('⚔️ Marque um membro da gangue: *!gangue expulsar @pessoa*');
    }
    g.membros = g.membros.filter((id) => id !== quem);
    delete api.conta(msg.from, quem).gangue;
    const gangs = gangsDo(msg.from);
    const id = Object.keys(gangs).find((k) => gangs[k] === g);
    let fim = '';
    if (!g.membros.length) {
        // último a sair: leva o caixa e a gangue acaba
        api.conta(msg.from, quem).saldo += g.caixa;
        fim = `\n🏚️ Era o último membro: a gangue acabou${g.caixa ? ` e o caixa (${api.dinheiro(g.caixa)}) foi pra sua carteira` : ''}.`;
        delete gangs[id];
    } else if (g.lider === quem) {
        g.lider = g.membros[0];
        fim = `\n👑 O novo líder é *${api.conta(msg.from, g.lider).nome || 'alguém'}*.`;
    }
    api.salvar();
    return msg.reply(expulsando ? `⚔️ ${api.marcar(alvo)} foi expulso(a) da gangue *${g.nome}*.${fim}` : `⚔️ Você saiu da gangue *${g.nome}*.${fim}`,
        undefined, expulsando ? { mentions: [alvo] } : undefined);
}

function lerValor(texto, maximo) {
    if (/^(tudo|all)$/i.test(texto || '')) return Math.max(Math.floor(maximo), 0);
    const m = String(texto || '').toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)(k|mil|mi|m)?$/);
    if (!m) return 0;
    const mult = { k: 1e3, mil: 1e3, mi: 1e6, m: 1e6 }[m[2]] || 1;
    return Math.floor(parseFloat(m[1]) * mult);
}

function depositar(msg, c, pessoa, valorTexto) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) return msg.reply('⚔️ Você não está em nenhuma gangue.');
    const valor = lerValor(valorTexto, c.saldo);
    if (!valor) return msg.reply('⚔️ Diga quanto: *!gangue depositar 10k* (sai da carteira)');
    if (valor > c.saldo) return msg.reply(`💸 Você só tem ${api.dinheiro(c.saldo)} na carteira.`);
    c.saldo -= valor;
    g.caixa += valor;
    api.salvar();
    return msg.reply(`⚔️💰 Você pôs ${api.dinheiro(valor)} no caixa da *${g.nome}*.\nCaixa: *${api.dinheiro(g.caixa)}*\n_Cuidado: numa guerra perdida, outra gangue leva parte do caixa._`);
}

function dividir(msg, pessoa) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) return msg.reply('⚔️ Você não está em nenhuma gangue.');
    if (g.lider !== pessoa) return msg.reply('⚔️ Só o líder 👑 pode dividir o caixa.');
    if (g.caixa < g.membros.length) return msg.reply('⚔️ O caixa está vazio.');
    const parte = Math.floor(g.caixa / g.membros.length);
    for (const id of g.membros) api.conta(msg.from, id).saldo += parte;
    g.caixa -= parte * g.membros.length;
    api.salvar();
    return msg.reply(`⚔️💸 O líder dividiu o caixa: cada um dos ${g.membros.length} membros ganhou *${api.dinheiro(parte)}* na carteira!`);
}

// ---------- 🗺️ Territórios: um mapa da cidade só, disputado por gangues de TODOS os grupos ----------
const BAIRROS = {
    centro: { nome: 'Centro', emoji: '🏙️', renda: 3000 },
    porto: { nome: 'Porto', emoji: '⚓', renda: 4000 },
    morro: { nome: 'Morro', emoji: '⛰️', renda: 5000 },
    industrial: { nome: 'Zona Industrial', emoji: '🏭', renda: 6000 },
    shopping: { nome: 'Shopping', emoji: '🛍️', renda: 8000 },
};
const APELIDOS_BAIRRO = { centro: 'centro', porto: 'porto', morro: 'morro', industrial: 'industrial', zonaindustrial: 'industrial', zona: 'industrial', fabrica: 'industrial', shopping: 'shopping' };
const MILICIA = 45;              // força de quem guarda um bairro sem dono
const PROTECAO_BAIRRO = 3 * H;   // bairro recém-tomado fica 3h protegido
const BONUS_CASA = 1.2;          // quem defende o próprio bairro luta 20% mais forte
const HORAS_RENDA = 24;          // a renda junta no máximo 24h
const mapa = () => (api.dados.territorios = api.dados.territorios || {});
function donoDoBairro(b) {
    const t = mapa()[b];
    if (!t || !t.dono) return null;
    const g = ((api.dados.gangues || {})[t.dono.grupo] || {})[t.dono.id];
    if (!g || grupoFora(t.dono.grupo)) return null;
    return { grupo: t.dono.grupo, id: t.dono.id, g };
}
const bairrosDe = (grupo, id) => Object.keys(BAIRROS).filter((b) => { const d = donoDoBairro(b); return d && d.grupo === grupo && d.id === id; });
// Paga a renda dos bairros pro caixa de quem manda neles (é chamado em todo comando de gangue)
function pagarBairros() {
    for (const [b, info] of Object.entries(BAIRROS)) {
        const t = mapa()[b];
        if (!t) continue;
        const d = donoDoBairro(b);
        if (!d) { delete t.dono; t.rendaDesde = agora(); continue; }
        const horas = (agora() - (t.rendaDesde || agora())) / H;
        if (horas >= HORAS_RENDA) { d.g.caixa += HORAS_RENDA * info.renda; t.rendaDesde = agora(); continue; }
        const valor = Math.floor(horas * info.renda);
        if (valor > 0) { d.g.caixa += valor; t.rendaDesde += (valor / info.renda) * H; }
    }
}

// ---------- 🏆 Temporada semanal: a gangue com mais vitórias na semana ganha prêmio e coroa ----------
const PREMIO_TEMPORADA = 3000000; // #265: 3 milhões pra gangue da semana (paga o arsenal sem desequilibrar)
const semanaAtual = () => Math.floor((Math.floor((agora() - 3 * H) / (24 * H)) + 3) / 7); // vira na segunda
const vitoriasNaSemana = (g, s = semanaAtual()) => (g.temporada && g.temporada.semana === s ? g.temporada.vitorias : 0);
function anotarVitoria(g) {
    const s = semanaAtual();
    if (!g.temporada || g.temporada.semana !== s) g.temporada = { semana: s, vitorias: 0 };
    g.temporada.vitorias += 1;
}
function fecharTemporada() {
    const s = semanaAtual();
    const t = api.dados.temporadaGangues || (api.dados.temporadaGangues = { semana: s });
    if (t.semana === s) return;
    const passada = t.semana;
    t.semana = s;
    const lista = todasGangues().map((x) => ({ ...x, v: vitoriasNaSemana(x.g, passada) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    if (!lista.length) { delete t.campeao; return; }
    const c = lista[0];
    c.g.caixa += PREMIO_TEMPORADA;
    c.g.titulos = (c.g.titulos || 0) + 1;
    t.campeao = { grupo: c.grupo, id: c.id, nome: c.g.nome, vitorias: c.v };
    c.g.noticias = [...(c.g.noticias || []), `👑 *VOCÊS FORAM A GANGUE DA SEMANA!* (${c.v} vitórias) Ganharam ${api.dinheiro(PREMIO_TEMPORADA)} no caixa e a coroa até a próxima segunda!`].slice(-5);
}
const ehCampea = (grupo, id) => { const c = (api.dados.temporadaGangues || {}).campeao; return !!c && c.grupo === grupo && c.id === id; };
const idDaGangue = (grupo, g) => Object.keys(gangsDo(grupo)).find((k) => gangsDo(grupo)[k] === g);
const hora = () => new Date(agora() - 3 * H).toISOString().slice(11, 16);

// ---------- 📣 Ataque com convocação ----------
// O ataque não é na hora: abre 2 minutos de convocação e só luta quem mandar !reforço
const CONVOCACAO_MS = 2 * 60000;
const convocacoes = new Map(); // id da gangue → estado do ataque
function forcaDosPresentes(grupo, g, presentes) {
    let vagas = presentes.length * 2; // cada um leva 2 armas do arsenal
    let armas = 0;
    for (const a of ARMAS) { const n = Math.min(qtdArsenal(g, a), vagas); armas += n * ARSENAL[a].forca; vagas -= n; }
    return presentes.reduce((s, id) => s + 10 + nivelDe(api.conta(grupo, id)), 0) + armas;
}

function atacar(msg, pessoa, resto, mencionados) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) return msg.reply('⚔️ Você não está em nenhuma gangue.');
    const preso = api.bloqueio(api.conta(msg.from, pessoa));
    if (preso) return msg.reply(preso);
    const idG = idDaGangue(msg.from, g);
    if (convocacoes.has(idG)) return msg.reply('📣 Sua gangue já está convocando um ataque! Mande *!reforço* pra ir junto.');
    // Alvo: um bairro do mapa, alguém marcado (deste grupo) ou o nome de uma gangue (de qualquer grupo)
    const bairro = APELIDOS_BAIRRO[sem(resto.join(''))];
    let alvo = null;
    let grupoAlvo = msg.from;
    if (bairro) {
        const d = donoDoBairro(bairro);
        if (d && d.g === g) return msg.reply(`🗺️ O ${BAIRROS[bairro].nome} já é de vocês!`);
        const t = mapa()[bairro];
        const protegido = t && t.dono ? (t.tomadoEm || 0) + PROTECAO_BAIRRO - agora() : 0;
        if (protegido > 0) return msg.reply(`🗺️ O ${BAIRROS[bairro].nome} acabou de mudar de dono e está cheio de vigia. Tenta em *${api.tempoTexto(protegido)}*.`);
        if (d) { alvo = d.g; grupoAlvo = d.grupo; }
    } else {
        if (mencionados[0]) alvo = gangueDe(msg.from, mencionados[0]);
        if (!alvo) {
            const n = sem(resto.join(' '));
            const todas = n ? todasGangues().filter((x) => x.g !== g) : [];
            let achadas = todas.filter((x) => sem(x.g.nome) === n);
            if (!achadas.length) achadas = todas.filter((x) => sem(x.g.nome).startsWith(n));
            if (achadas.length > 1) return msg.reply(`⚔️ Mais de uma gangue começa assim: ${achadas.slice(0, 5).map((x) => '*' + x.g.nome + '*').join(', ')}. Escreva o nome inteiro.`);
            if (achadas.length) { alvo = achadas[0].g; grupoAlvo = achadas[0].grupo; }
        }
        if (!alvo) return msg.reply('⚔️ Diga o alvo: *!gangue atacar Nome* (uma gangue), *!gangue atacar morro* (um bairro) ou marque alguém. Veja *!gangue mapa* e *!gangues geral*.');
        if (alvo === g) return msg.reply('⚔️ Atacar a própria gangue? Briga de família não 😂');
    }
    if (g.membros.length < GANGUE.minimoAtacar) return msg.reply(`⚔️ Sua gangue precisa de pelo menos ${GANGUE.minimoAtacar} membros pra guerrear.`);
    const falta = (g.ultimoAtaque || 0) + GANGUE.esperaAtaque - agora();
    if (falta > 0) return msg.reply(`⚔️ Sua gangue ainda está se recuperando da última guerra. Pode atacar em *${api.tempoTexto(falta)}*.`);
    if (alvo && !bairro) {
        const protegida = (alvo.atacadaEm || 0) + GANGUE.protecao - agora();
        if (protegida > 0) return msg.reply(`⚔️ A *${alvo.nome}* acabou de sair de uma guerra e está entrincheirada. Tenta em *${api.tempoTexto(protegida)}*.`);
    }
    const e = {
        grupo: msg.from, idG, g, alvo, grupoAlvo, bairro, presentes: [pessoa], msg,
        antes: { ataque: g.ultimoAtaque, atacada: alvo && alvo.atacadaEm },
    };
    g.ultimoAtaque = agora();
    if (alvo) alvo.atacadaEm = agora();
    e.timer = setTimeout(() => resolverAtaque(e).catch((erro) => console.error('Erro na guerra de gangues:', erro.message)), CONVOCACAO_MS);
    convocacoes.set(idG, e);
    api.salvar();
    const alvoTexto = bairro
        ? `${BAIRROS[bairro].emoji} *${BAIRROS[bairro].nome}*${alvo ? ` (da gangue *${alvo.nome}*${grupoAlvo !== msg.from ? ', de outro grupo' : ''})` : ' (sem dono, guardado pela milícia)'}`
        : `a gangue *${alvo.nome}*${grupoAlvo !== msg.from ? ' 🌎 (de outro grupo)' : ''}`;
    const outros = g.membros.filter((id) => id !== pessoa);
    return msg.reply(`📣🔥 *CONVOCAÇÃO DA ${g.nome.toUpperCase()}!*\n${api.conta(msg.from, pessoa).nome || 'Alguém'} quer atacar ${alvoTexto}!\n\n` +
        `${outros.map((id) => api.marcar(id)).join(' ')} mandem *!reforço* em até *2 minutos*. Só luta quem aparecer! (1/${g.membros.length})`,
    undefined, { mentions: outros });
}

function reforco(msg, pessoa) {
    const g = gangueDe(msg.from, pessoa);
    const e = g && convocacoes.get(idDaGangue(msg.from, g));
    if (!e) return msg.reply('📣 Sua gangue não está convocando nenhum ataque agora.');
    if (e.presentes.includes(pessoa)) return msg.reply('💪 Você já está no ataque!');
    const preso = api.bloqueio(api.conta(msg.from, pessoa));
    if (preso) return msg.reply(preso);
    e.presentes.push(pessoa);
    if (e.presentes.length >= g.membros.length) return resolverAtaque(e); // todo mundo chegou: vai na hora
    return msg.reply(`💪 *${api.conta(msg.from, pessoa).nome || 'Alguém'}* chegou pro ataque! (${e.presentes.length}/${g.membros.length})`);
}

async function resolverAtaque(e) {
    if (convocacoes.get(e.idG) !== e) return;
    convocacoes.delete(e.idG);
    clearTimeout(e.timer);
    const { g, alvo, bairro } = e;
    pagarBairros();
    if (e.presentes.length < GANGUE.minimoAtacar) {
        g.ultimoAtaque = e.antes.ataque; // ninguém veio: não gasta o ataque
        if (alvo) alvo.atacadaEm = e.antes.atacada;
        api.salvar();
        return e.msg.reply(`📣😴 Ninguém da *${g.nome}* apareceu pro reforço. Ataque cancelado (precisa de pelo menos ${GANGUE.minimoAtacar}).`);
    }
    const outroGrupo = alvo && e.grupoAlvo !== e.grupo;
    const pa = forcaDosPresentes(e.grupo, g, e.presentes);
    const pd = Math.round(alvo ? poderGangue(e.grupoAlvo, alvo) * (bairro ? BONUS_CASA : 1) : MILICIA);
    const venceu = Math.random() < pa / (pa + pd);
    const nomeAlvo = alvo ? alvo.nome : 'Milícia';
    const linhas = [`⚔️🔥 *GUERRA!* ${bairro ? `${BAIRROS[bairro].emoji} ${BAIRROS[bairro].nome}` : ''}`.trim(),
        `*${g.nome}* (${e.presentes.length} no ataque · força ${pa}) ${venceu ? 'invadiu' : 'tentou invadir'}${bairro ? ` o *${BAIRROS[bairro].nome}*, defendido por` : ''} *${nomeAlvo}*${outroGrupo ? ' 🌎 _(de outro grupo)_' : ''} (força ${pd})...`, ''];
    let valor = 0;
    let quebrouAlvo = '';
    g.arsenal = g.arsenal || {};
    if (alvo) {
        alvo.arsenal = alvo.arsenal || {};
        const [ganhou, perdeu] = venceu ? [g, alvo] : [alvo, g];
        const reducao = Math.min(0.5, 0.1 * Math.min(qtdArsenal(perdeu, 'colete'), limiteColetes(perdeu)));
        valor = Math.floor(perdeu.caixa * (venceu ? GANGUE.leva : GANGUE.multaDerrota) * (1 - reducao));
        perdeu.caixa -= valor;
        ganhou.caixa += valor;
        ganhou.vitorias = (ganhou.vitorias || 0) + 1;
        perdeu.derrotas = (perdeu.derrotas || 0) + 1;
        anotarVitoria(ganhou);
        const qg = quebrar(ganhou, 0.1, ARMAS);
        const qp = quebrar(perdeu, 0.3, [...ARMAS, 'colete']);
        quebrouAlvo = venceu ? qp : qg;
        linhas.push(venceu
            ? `🏆 *${g.nome.toUpperCase()} VENCEU!*${valor ? ` Levou *${api.dinheiro(valor)}* do caixa da ${alvo.nome} 💰` : ''}`
            : `🛡️ *${alvo.nome.toUpperCase()} SEGUROU!*${valor ? ` A ${g.nome} fugiu e deixou *${api.dinheiro(valor)}* pra trás 💸` : ''}`);
        if (reducao && valor) linhas.push(`🪖 _Os coletes da ${perdeu.nome} seguraram ${Math.round(reducao * 100)}% do prejuízo_`);
        if (qg || qp) linhas.push(`🔧 Quebrou na briga: ${[qg && `${ganhou.nome} ${qg}`, qp && `${perdeu.nome} ${qp}`].filter(Boolean).join(' · ')}`);
    } else {
        if (venceu) { g.vitorias = (g.vitorias || 0) + 1; anotarVitoria(g); } else g.derrotas = (g.derrotas || 0) + 1;
        const q = quebrar(g, venceu ? 0.1 : 0.3, ARMAS);
        linhas.push(venceu ? `🏆 *${g.nome.toUpperCase()} EXPULSOU A MILÍCIA!*` : '🚓 *A milícia segurou o bairro!* A gangue saiu correndo.');
        if (q) linhas.push(`🔧 Quebrou na briga: ${q}`);
    }
    if (bairro && venceu) {
        mapa()[bairro] = { dono: { grupo: e.grupo, id: e.idG }, tomadoEm: agora(), rendaDesde: agora() };
        const n = bairrosDe(e.grupo, e.idG).length;
        linhas.push(`🗺️ Agora o *${BAIRROS[bairro].nome}* é da *${g.nome}*: rende ${api.dinheiro(BAIRROS[bairro].renda)}/h pro caixa!${n >= 3 ? `\n👑 A ${g.nome} manda em *${n} bairros*: é a *DONA DA CIDADE*!` : ''}`);
    }
    linhas.push(`\n🏆 Vitórias na semana: *${vitoriasNaSemana(g)}* · ranking em *!gangues geral*`);
    // A gangue atacada fica sabendo no próximo !gangue dela (o bot não manda mensagem sozinho em outro grupo)
    if (alvo) {
        alvo.noticias = [...(alvo.noticias || []), `${venceu ? '🔥' : '🛡️'} ${hora()} · A *${g.nome}*${outroGrupo ? ' (de outro grupo)' : ''} atacou ${bairro ? `o seu ${BAIRROS[bairro].nome}` : 'vocês'} e ${venceu ? `*venceu*${valor ? `: levou ${api.dinheiro(valor)}` : ''}${bairro ? ' e tomou o bairro' : ''}` : `*perdeu*${valor ? `: vocês ganharam ${api.dinheiro(valor)}` : ''}`}${quebrouAlvo ? ` · quebrou do arsenal de vocês: ${quebrouAlvo}` : ''}`].slice(-5);
    }
    api.salvar();
    const marcar = outroGrupo || !alvo ? e.presentes : [...e.presentes, ...alvo.membros];
    return e.msg.reply(linhas.join('\n'), undefined, { mentions: marcar.slice(0, 12) });
}

function verMapa(msg) {
    pagarBairros();
    const linhas = Object.entries(BAIRROS).map(([b, info]) => {
        const d = donoDoBairro(b);
        const t = mapa()[b];
        const prot = d && t ? (t.tomadoEm || 0) + PROTECAO_BAIRRO - agora() : 0;
        return `${info.emoji} *${info.nome}* · ${api.dinheiro(info.renda)}/h\n   ${d ? `dono: *${d.g.nome}*${d.grupo === msg.from ? ' 📍' : ''}${prot > 0 ? ` · 🛡️ ${api.tempoTexto(prot)}` : ''}` : 'sem dono (milícia, força ' + MILICIA + ')'}`;
    });
    return msg.reply(`🗺️ *MAPA DA CIDADE* (vale pra todos os grupos)\n\n${linhas.join('\n')}\n\n` +
        `_Tome um bairro com *!gangue atacar morro*. A renda cai sozinha no caixa (junta até ${HORAS_RENDA}h). Quem tiver 3+ bairros é a 👑 Dona da Cidade. 📍 = gangue deste grupo._`);
}

function comprar(msg, pessoa, resto) {
    const g = gangueDe(msg.from, pessoa);
    if (!g) return msg.reply('⚔️ Você não está em nenhuma gangue.');
    const id = APELIDOS_ARSENAL[sem(resto[0])];
    if (!id) return verArsenal(msg, g);
    if (g.lider !== pessoa) return msg.reply('⚔️ Só o líder 👑 compra com o caixa da gangue.');
    const n = Math.max(1, Math.min(parseInt(resto[1], 10) || 1, 50));
    const a = ARSENAL[id];
    const ehColete = id === 'colete';
    const cabe = ehColete ? limiteColetes(g) - qtdArsenal(g, 'colete') : limiteArmas(g) - totalArmas(g);
    if (cabe <= 0) return msg.reply(`⚔️ Não cabe mais! Cada membro carrega ${ehColete ? '1 colete' : '2 armas'} (${ehColete ? limiteColetes(g) : limiteArmas(g)} no total). Chame mais gente pra gangue${ehColete ? '' : ' ou troque por armas melhores quando quebrarem'}.`);
    if (n > cabe) return msg.reply(`⚔️ Só cabem mais *${cabe}*. Ex.: *!gangue comprar ${id} ${cabe}*`);
    const custo = a.preco * n;
    if (g.caixa < custo) return msg.reply(`⚔️ ${n}× ${a.emoji} ${a.nome} custa ${api.dinheiro(custo)}. O caixa tem ${api.dinheiro(g.caixa)} (*!gangue depositar 10k*).`);
    g.caixa -= custo;
    g.arsenal = g.arsenal || {};
    g.arsenal[id] = qtdArsenal(g, id) + n;
    api.salvar();
    return msg.reply(`⚔️🛒 A *${g.nome}* comprou ${n}× ${a.emoji} *${a.nome}* por ${api.dinheiro(custo)}!\n🔫 Arsenal: ${textoArsenal(g)} · 💪 Força: *${poderGangue(msg.from, g)}*\n💰 Caixa: ${api.dinheiro(g.caixa)}`);
}
function verArsenal(msg, g) {
    return msg.reply(`🔫 *ARSENAL · ${g.nome.toUpperCase()}*: ${textoArsenal(g)}\n💪 Força: *${poderGangue(msg.from, g)}* · 💰 Caixa: ${api.dinheiro(g.caixa)}\n\n` +
        Object.entries(ARSENAL).map(([id, a]) => `${a.emoji} *${a.nome}*: ${api.dinheiro(a.preco)} · ${a.forca ? `+${a.forca} de força` : a.texto} · *!gangue comprar ${id}*`).join('\n') +
        `\n\n_Cada membro carrega até 2 armas e 1 colete (vocês: ${limiteArmas(g)} armas, ${limiteColetes(g)} coletes). Em cada guerra parte do arsenal quebra (bem mais de quem perde). Só o líder compra, com o caixa._`);
}
function rankingGeral(msg) {
    const lista = todasGangues()
        .sort((a, b) => vitoriasNaSemana(b.g) - vitoriasNaSemana(a.g) || poderGangue(b.grupo, b.g) - poderGangue(a.grupo, a.g)).slice(0, 10);
    if (!lista.length) return msg.reply('⚔️ Ainda não tem gangue em nenhum grupo.');
    const medalhas = ['🥇', '🥈', '🥉'];
    const camp = (api.dados.temporadaGangues || {}).campeao;
    return msg.reply(`🌎 *GANGUES DE TODOS OS GRUPOS* · temporada da semana\n\n${lista.map((x, i) => {
        const nb = bairrosDe(x.grupo, x.id).length;
        return `${medalhas[i] || `${i + 1}.`} *${x.g.nome}*${ehCampea(x.grupo, x.id) ? ' 👑' : ''}${x.grupo === msg.from ? ' 📍' : ''} · 🗓️ ${vitoriasNaSemana(x.g)} vitória(s) · 💪 ${poderGangue(x.grupo, x.g)} · 👥 ${x.g.membros.length}${nb ? ` · 🗺️ ${nb}` : ''}`;
    }).join('\n')}\n\n` +
        (camp ? `👑 Gangue da semana passada: *${camp.nome}* (${camp.vitorias} vitórias)\n` : '') +
        `🏆 Quem tiver mais vitórias até domingo ganha ${api.dinheiro(PREMIO_TEMPORADA)} e a coroa.\n_📍 = deste grupo · *!gangue atacar Nome* · *!gangue mapa*_`);
}

function ranking(msg) {
    const lista = Object.values(gangsDo(msg.from)).sort((a, b) => (b.vitorias || 0) - (a.vitorias || 0) || b.caixa - a.caixa).slice(0, 10);
    if (!lista.length) return msg.reply('⚔️ Ainda não tem nenhuma gangue neste grupo. Crie a primeira: *!gangue criar Nome*');
    const medalhas = ['🥇', '🥈', '🥉'];
    return msg.reply(`⚔️ *GANGUES DO GRUPO*\n\n${lista.map((g, i) => `${medalhas[i] || `${i + 1}.`} *${g.nome}* · 👥 ${g.membros.length} · 💪 ${poderGangue(msg.from, g)} · 🏆 ${g.vitorias || 0}V/${g.derrotas || 0}D · 💰 ${api.dinheiro(g.caixa)}`).join('\n')}`);
}

const COMANDOS = ['!gangue', '!gangues', '!gang', '!reforco', '!reforço'];
async function executar(msg, c, comando, resto, pessoa, mencionados = []) {
    pagarBairros();
    fecharTemporada();
    if (comando === '!reforco' || comando === '!reforço') return reforco(msg, pessoa);
    // Notícias de guerra que aconteceram enquanto ninguém olhava
    const minha = gangueDe(msg.from, pessoa);
    if (minha && minha.noticias && minha.noticias.length) {
        await msg.reply(`📰 *NOTÍCIAS DA GANGUE ${minha.nome.toUpperCase()}*\n${minha.noticias.join('\n')}`).catch(() => {});
        minha.noticias = [];
        api.salvar();
    }
    const sub = sem(resto[0]);
    if (comando === '!gangues') return ['geral', 'todos', 'mundo'].includes(sub) ? rankingGeral(msg) : ranking(msg);
    const r = resto.slice(1);
    if (sub === 'criar') return criar(msg, c, pessoa, r.join(' '));
    if (sub === 'convidar') return convidar(msg, pessoa, mencionados[0]);
    if (sub === 'entrar' || sub === 'aceitar') return entrar(msg, pessoa);
    if (sub === 'sair') return sair(msg, pessoa);
    if (sub === 'expulsar') return sair(msg, pessoa, mencionados[0], true);
    if (sub === 'depositar' || sub === 'dep') return depositar(msg, c, pessoa, r[0]);
    if (sub === 'dividir') return dividir(msg, pessoa);
    if (sub === 'comprar' || sub === 'loja') return comprar(msg, pessoa, r);
    if (sub === 'arsenal' || sub === 'armas') { const g = gangueDe(msg.from, pessoa); return g ? verArsenal(msg, g) : msg.reply('⚔️ Você não está em nenhuma gangue.'); }
    if (sub === 'geral') return rankingGeral(msg);
    if (sub === 'mapa' || sub === 'bairros' || sub === 'territorios') return verMapa(msg);
    if (sub === 'reforco') return reforco(msg, pessoa);
    if (sub === 'atacar' || sub === 'guerra') return atacar(msg, pessoa, r, mencionados);
    if (sub === 'ranking' || sub === 'lista') return ranking(msg);
    return ver(msg, pessoa);
}

module.exports = { iniciar, executar, COMANDOS };
