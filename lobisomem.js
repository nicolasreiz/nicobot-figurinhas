// ============================================================
//  Lobisomem 🐺 (jogo de grupo com papéis secretos)
//
//  SÓ FUNCIONA NOS GRUPOS LIBERADOS PELO DONO: mande "!lobisomem liberar" no grupo
//  ("!lobisomem bloquear" desliga). Nos outros grupos, o bot ignora tudo como se o jogo não existisse.
//  Não aparece no !ajuda de propósito.
//
//  No GRUPO:
//    !lobisomem [modos]  → abre uma partida. Modos (dá pra juntar): caos, classico, misterio, secreto, rapido
//    !iniciar / !cancelar → começa / cancela (quem abriu, um admin ou o dono)
//    !votar 3             → de dia, vota pra linchar o nº 3 (!votar 0 = ninguém)
//    !votos               → como está a votação
//    !revelar             → o Prefeito se revela (voto vale 2)
//    !disparar 3          → o Pistoleiro atira (de dia, na frente de todo mundo)
//    !jogadores           → quem está vivo e quem morreu
//    !papeis [nome]       → explica os papéis
//    !rankinglobo / !perfillobo → ranking do grupo / suas estatísticas e conquistas
//
//  No PRIVADO do bot:
//    !entrar / !sair, !papel, !lista, !testamento texto, !votar 3
//    Ações da noite: cada papel recebe as instruções no privado
//    !lobos msg (matilha) · !amor msg (apaixonados) · !mortos msg (mortos e Médium)
//
//  Só 1 partida por vez no bot todo (pra não mandar mensagem demais no privado das pessoas).
//  Pra participar, a pessoa manda !entrar no PRIVADO do bot: assim é ela quem começa a conversa.
// ============================================================

const { idDe, sortear, esperar, lerDados, salvarDados, ehAdminDoGrupo } = require('./util');
const { ehDono, todosOsRgs } = require('./dono');
const { primeiroNome } = require('./humano');

// ---------- Configurações ----------
const MIN_JOGADORES = 5;
const MAX_JOGADORES = 20;
const ESCALA = Number(process.env.LOBISOMEM_ESCALA) || 1; // (só pra testes: deixa os tempos mais curtos)
const TEMPOS = {
    normal: { lobby: 300, noite: 90, bruxa: 40, dia: 180, cacador: 60 },
    rapido: { lobby: 180, noite: 60, bruxa: 30, dia: 120, cacador: 40 },
};
const PREMIO_VITORIA = 300;   // R$ na economia do grupo pra cada vencedor
const CICLOS_SEM_MORTE_PRA_EMPATE = 3;
const FALTAS_PRA_SAIR = 2;    // quem não vota 2 dias seguidos "vai embora da vila"
const CHANCE_ALFA_CONVERTER = 0.25;
const CHANCE_DETETIVE_SER_VISTO = 0.4;

// ---------- Papéis ----------
// time: vila / lobos / bobo / assassino / incendiario
const PAPEIS = {
    // Lobos
    lobo: { nome: 'Lobisomem', emoji: '🐺', time: 'lobos', desc: 'Toda noite, a matilha escolhe alguém pra devorar: *!matar 3*.\nConverse em segredo com a matilha: *!lobos mensagem*.\nVocês vencem quando forem tantos quanto os aldeões.' },
    alfa: { nome: 'Lobo Alfa', emoji: '🐺👑', time: 'lobos', desc: 'Você é o líder da matilha (*!matar 3*, *!lobos msg*).\nEnquanto você estiver vivo, cada ataque tem 25% de chance de TRANSFORMAR a vítima em lobo em vez de matar.' },
    filhote: { nome: 'Filhote de Lobo', emoji: '🐺🍼', time: 'lobos', desc: 'Você é um lobo (*!matar 3*, *!lobos msg*).\nSe você morrer, a matilha fica FURIOSA e na noite seguinte mata DUAS pessoas.' },
    loboVidente: { nome: 'Lobo Vidente', emoji: '🐺🔮', time: 'lobos', desc: 'Você é do time dos lobos, mas não ataca: toda noite vê o papel de alguém (*!ver 3*) e conta pra matilha (*!lobos msg*).\nSe todos os lobos morrerem, você vira lobo.' },
    traidor: { nome: 'Traidor', emoji: '🗡️', time: 'lobos', desc: 'Você parece um aldeão, mas torce pelos lobos (e eles nem sabem quem você é!).\nSe todos os lobos morrerem, você VIRA LOBO.' },
    // Vila
    vidente: { nome: 'Vidente', emoji: '🔮', time: 'vila', desc: 'Toda noite, descubra o papel de alguém: *!ver 3*.\nGuie a vila... sem os lobos perceberem que é você!' },
    medico: { nome: 'Médico', emoji: '💉', time: 'vila', desc: 'Toda noite, proteja alguém dos ataques: *!proteger 3*.\nPode ser você mesmo, mas não a mesma pessoa duas noites seguidas.' },
    bruxa: { nome: 'Bruxa', emoji: '🧙‍♀️', time: 'vila', desc: 'Você tem 2 poções (1 vez cada):\n🧪 VIDA: salva quem os lobos atacaram (*!salvar*)\n☠️ MORTE: mata alguém (*!envenenar 3*)\nToda noite eu te conto quem foi atacado. *!nada* pra não usar.' },
    cacador: { nome: 'Caçador', emoji: '🏹', time: 'vila', desc: 'Se você morrer, leva alguém junto: eu te aviso e você manda *!atirar 3*.' },
    cupido: { nome: 'Cupido', emoji: '💘', time: 'vila', desc: 'Na 1ª noite, flecha duas pessoas: *!flechar 2 5*.\nSe uma morrer, a outra morre de tristeza. Se só sobrarem os dois, eles vencem juntos!' },
    prefeito: { nome: 'Prefeito', emoji: '🎩', time: 'vila', desc: 'Seu voto vale *2* depois que você se revelar no grupo com *!revelar*.\n(mas aí os lobos vão saber quem você é...)' },
    amaldicoado: { nome: 'Amaldiçoado', emoji: '😈', time: 'vila', desc: 'Você é aldeão... mas se os lobos te atacarem, você não morre: VIRA LOBO!' },
    festeira: { nome: 'Festeira', emoji: '🎉', time: 'vila', desc: 'Toda noite você vai pra casa de alguém: *!visitar 3*.\nSe os lobos te atacarem, você não está em casa e escapa! Mas se visitar um lobo (ou a casa que os lobos atacarem), você morre.\nE você descobre se a pessoa visitada é um lobo.' },
    bebado: { nome: 'Bêbado', emoji: '🍺', time: 'vila', desc: 'Você não tem poder... mas se os lobos te comerem, eles ficam de RESSACA e não atacam ninguém na noite seguinte! 🥴' },
    raposa: { nome: 'Raposa', emoji: '🦊', time: 'vila', desc: 'Toda noite, fareja alguém: *!farejar 3*. Eu te digo se tem lobo entre essa pessoa e os vizinhos dela na lista (o de cima e o de baixo).\nSe não tiver lobo nenhum, você perde o faro pra sempre!' },
    detetive: { nome: 'Detetive', emoji: '🕵️', time: 'vila', desc: 'De DIA, no meu privado, investigue alguém: *!investigar 3* (1 vez por dia).\nMas cuidado: às vezes os lobos percebem quem é o detetive...' },
    anciao: { nome: 'Ancião', emoji: '👴', time: 'vila', desc: 'Você é duro na queda: sobrevive ao PRIMEIRO ataque dos lobos.' },
    pistoleiro: { nome: 'Pistoleiro', emoji: '🔫', time: 'vila', desc: 'Você tem 2 balas. De DIA, no grupo, atire em alguém: *!disparar 3*.\nTodo mundo vai saber que você é o Pistoleiro...' },
    juiz: { nome: 'Juiz', emoji: '⚖️', time: 'vila', desc: 'Uma vez por jogo, de DIA, mande *!perdoar* no meu privado: ninguém será linchado naquele dia.' },
    corvo: { nome: 'Corvo', emoji: '🐦‍⬛', time: 'vila', desc: 'Toda noite, pouse na casa de alguém: *!amaldicoar 3*.\nNa votação do dia seguinte, essa pessoa já começa com +2 votos contra.' },
    vovo: { nome: 'Vovó Brava', emoji: '👵', time: 'vila', desc: 'Toda noite, dê uma bronca em alguém: *!silenciar 3*.\nA pessoa fica de castigo e NÃO VOTA no dia seguinte.' },
    medium: { nome: 'Médium', emoji: '👻', time: 'vila', desc: 'Você fala com os mortos! Mande *!medium mensagem* e todos os mortos recebem. Eles te respondem com *!mortos mensagem*.' },
    necromante: { nome: 'Necromante', emoji: '⚰️', time: 'vila', desc: 'Uma vez por jogo, de noite, traga de volta um morto da vila: *!reviver 3*.\n(*!nada* pra esperar outra noite)' },
    crianca: { nome: 'Criança Selvagem', emoji: '🧒', time: 'vila', desc: 'Na 1ª noite, escolha um modelo: *!modelo 3*.\nVocê é da vila... mas se o seu modelo morrer, você VIRA LOBO!' },
    ladrao: { nome: 'Ladrão', emoji: '🦹', time: 'vila', desc: 'Na 1ª noite, roube o papel de alguém: *!roubar 3*.\nVocê fica com o papel dele, e ele vira Aldeão. (se roubar um lobo, vira lobo!)' },
    observador: { nome: 'Observador', emoji: '👁️', time: 'vila', desc: 'Você sabe quem é a Vidente! Proteja ela... ou use isso a favor da vila.' },
    aldeao: { nome: 'Aldeão', emoji: '👨‍🌾', time: 'vila', desc: 'Você não tem poder... só a sua lábia! Descubra os lobos e vote neles de dia: *!votar 3*.' },
    // Sozinhos
    bobo: { nome: 'Bobo da Corte', emoji: '🤡', time: 'bobo', desc: 'Você VENCE SOZINHO se a vila te linchar na votação!\nFaça todo mundo desconfiar de você 😈' },
    assassino: { nome: 'Assassino', emoji: '🔪', time: 'assassino', desc: 'Você joga SOZINHO: toda noite mata alguém (*!matar 3*). Os lobos não conseguem te matar.\nVence se sobrar só você (ou você e mais 1).' },
    incendiario: { nome: 'Incendiário', emoji: '🔥', time: 'incendiario', desc: 'Você joga SOZINHO. Toda noite, encharque alguém de gasolina (*!encharcar 3*)... e quando quiser, *!queimar*: TODOS os encharcados morrem de uma vez!\nVence se sobrar só você (ou você e mais 1).' },
};
const MATADORES = ['lobo', 'alfa', 'filhote'];
const ehLobo = (j) => MATADORES.includes(j.papel);            // quem ataca à noite
const ehMatilha = (j) => ehLobo(j) || j.papel === 'loboVidente'; // quem conversa no !lobos
const timeDe = (j) => PAPEIS[j.papel].time;
const papelTexto = (j) => `${PAPEIS[j.papel].emoji} *${PAPEIS[j.papel].nome}*${j.virouLobo && j.papelOriginal ? ` (era ${PAPEIS[j.papelOriginal].nome})` : ''}`;
const papelMorte = (j) => (jogo.misterio ? '❓ _(papel secreto: modo mistério)_' : papelTexto(j));

// ---------- Montar os papéis ----------
const ESPECIAIS_VILA = ['medico', 'cacador', 'bruxa', 'cupido', 'prefeito', 'amaldicoado', 'festeira', 'bebado', 'raposa',
    'detetive', 'anciao', 'pistoleiro', 'juiz', 'corvo', 'vovo', 'medium', 'necromante', 'crianca', 'ladrao', 'observador'];

function embaralhar(lista) {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) {
        const k = Math.floor(Math.random() * (i + 1));
        [l[i], l[k]] = [l[k], l[i]];
    }
    return l;
}

function montarPapeis(n, modo = 'normal') {
    const qtdLobos = n >= 17 ? 5 : n >= 14 ? 4 : n >= 10 ? 3 : n >= 7 ? 2 : 1;
    const lobos = Array(qtdLobos).fill('lobo');
    if (modo !== 'classico') {
        if (n >= 8 && Math.random() < 0.6) lobos[0] = 'alfa';
        if (n >= 10) lobos[lobos.length - 1] = 'filhote';
    }
    const lista = [...lobos, 'vidente'];
    if (modo === 'classico') {
        const base = ['medico', 'cacador', 'bruxa', 'cupido'];
        while (lista.length < n) lista.push(base.shift() || 'aldeao');
        return embaralhar(lista);
    }
    // Lado dos lobos sem ataque e os "sozinhos"
    const extras = [];
    if (n >= 9) extras.push(sortear(['loboVidente', 'traidor']));
    if (n >= 7) extras.push('bobo');
    if (n >= 11) extras.push(sortear(['assassino', 'incendiario']));
    // Na vila: quase todo mundo com poder (sobra 1 aldeão a cada 6 pessoas)
    const aldeoes = modo === 'caos' ? 0 : Math.floor(n / 6);
    const especiais = embaralhar(ESPECIAIS_VILA);
    for (const e of extras) if (lista.length < n - aldeoes) lista.push(e);
    while (lista.length < n - aldeoes && especiais.length) lista.push(especiais.shift());
    while (lista.length < n) lista.push('aldeao');
    if (modo === 'caos') { // no caos, qualquer papel pode vir repetido (menos os sozinhos)
        for (let i = qtdLobos + 1; i < lista.length; i++) if (Math.random() < 0.3) lista[i] = sortear(ESPECIAIS_VILA);
    }
    return embaralhar(lista);
}

// ---------- Frases ----------
const FRASES_MORTE = {
    lobos: ['{n} foi encontrado(a) todo(a) mordido(a) perto do rio 🩸', 'Só sobraram os chinelos de {n} na porta de casa 🩴🐺', 'Os uivos da noite levaram {n} embora 🌕', 'Acharam pelos de lobo espalhados pelo quarto de {n}... e nada mais 🐺'],
    furia: ['A matilha FURIOSA também pegou {n} 😡🐺'],
    assassino: ['{n} foi achado(a) com uma faca nas costas 🔪', 'Alguém deixou um bilhete no corpo de {n}: "nada pessoal" 🔪'],
    veneno: ['{n} tomou um chá estranho e não acordou mais ☠️🍵'],
    fogo: ['A casa de {n} pegou fogo do nada! 🔥🏠', '{n} virou churrasco 🔥🍖'],
    coracao: ['{n} morreu de coração partido 💔'],
    tiro: ['🏹 O Caçador atirou em {n}! 💥'],
    pistola: ['🔫 *BANG!* O Pistoleiro acertou {n}!'],
    festa: ['{n} foi visitar a pessoa errada na hora errada 🎉💀'],
    linchado: ['A vila decidiu: {n} foi enforcado(a) na praça ⚖️', 'A multidão levou {n} pra fogueira 🔥'],
    preguica: ['{n} não votou 2 dias seguidos e foi expulso(a) da vila por preguiça 😴'],
};
const fraseMorte = (causa, j) => sortear(FRASES_MORTE[causa]).replace('{n}', `*${j.nome}*`);
const FRASES_NOITE = ['A lua cheia aparece... 🌕', 'Um uivo corta o silêncio... 🐺', 'As portas se trancam, as velas se apagam... 🕯️', 'Os grilos param de cantar... 🦗', 'Ninguém dorme tranquilo hoje... 👀'];

// ---------- Estado da partida (só 1 por vez) ----------
let jogo = null;
let filaPv = Promise.resolve();
let clientAtual = null;

const vivos = () => jogo.jogadores.filter((j) => j.vivo);
const mortos = () => jogo.jogadores.filter((j) => !j.vivo);
const porNumero = (n) => jogo.jogadores.find((j) => j.n === Number(n));
const listaVivos = (filtro = () => true) => vivos().filter(filtro).map((j) => `${j.n}. ${j.nome}${j.revelado ? ` ${PAPEIS[j.papel].emoji}` : ''}`).join('\n');
const autor = (msg) => idDe(msg.author) || idDe(msg.from);
const tempo = (fase) => jogo.tempos[fase];

// Acha o jogador pelo "RG" do WhatsApp (no grupo pode vir um RG diferente do privado)
function jogadorPorId(id) {
    if (!jogo || !id) return null;
    return jogo.jogadores.find((j) => j.ids.includes(id)) || null;
}

// Manda no privado (com um intervalinho entre uma mensagem e outra, como uma pessoa)
function pv(j, texto) {
    filaPv = filaPv
        .then(() => clientAtual.sendMessage(j.pv, texto))
        .catch((e) => console.error(`⚠️ Lobisomem: não consegui mandar no privado de ${j.nome}: ${e.message || e}`))
        .then(() => esperar(700 * ESCALA));
    return filaPv;
}
const noGrupo = (texto) => (jogo ? clientAtual.sendMessage(jogo.grupo, texto).catch((e) => console.error('⚠️ Lobisomem (grupo):', e.message || e)) : null);

// Espera o tempo acabar OU todo mundo agir (quem age chama cutucar())
function aguardar(segundos, pronto) {
    return new Promise((ok) => {
        let feito = false;
        const fim = () => {
            if (feito) return;
            feito = true;
            clearTimeout(timer);
            if (jogo) { jogo.cutucar = null; jogo.encerrarEspera = null; }
            ok();
        };
        const timer = setTimeout(fim, segundos * 1000 * ESCALA);
        jogo.cutucar = () => { if (pronto()) fim(); };
        jogo.encerrarEspera = fim;
        if (pronto()) fim();
    });
}
const cutucar = () => jogo && jogo.cutucar && jogo.cutucar();

// ---------- Ranking e estatísticas (dados/lobisomem.json) ----------
const ranking = lerDados('lobisomem', { grupos: {} });
ranking.liberados = ranking.liberados || []; // grupos onde o dono liberou o jogo
const liberado = (grupo) => ranking.liberados.includes(grupo);

function anotarPartida(vencedores) {
    const g = ranking.grupos[jogo.grupo] = ranking.grupos[jogo.grupo] || {};
    for (const j of jogo.jogadores) {
        const r = g[j.pv] = g[j.pv] || { nome: j.nome, jogos: 0, vitorias: 0 };
        r.nome = j.nome;
        r.jogos += 1;
        r.papeis = r.papeis || {};
        const papel = j.papelOriginal || j.papel;
        r.papeis[papel] = (r.papeis[papel] || 0) + 1;
        r.vitoriasPor = r.vitoriasPor || {};
        r.sobreviveu = (r.sobreviveu || 0) + (j.vivo ? 1 : 0);
        r.mortes = (r.mortes || 0) + (j.vivo ? 0 : 1);
        r.abates = (r.abates || 0) + (j.abates || 0);
        if (vencedores.includes(j)) {
            r.vitorias += 1;
            r.vitoriasPor[timeDe(j)] = (r.vitoriasPor[timeDe(j)] || 0) + 1;
        }
    }
    salvarDados('lobisomem', ranking);
}

// Conquistas (calculadas a partir das estatísticas)
const CONQUISTAS = [
    { emoji: '🐣', nome: 'Primeira Lua', se: (r) => r.jogos >= 1 },
    { emoji: '🏅', nome: 'Veterano (20 jogos)', se: (r) => r.jogos >= 20 },
    { emoji: '🏆', nome: 'Vencedor (10 vitórias)', se: (r) => r.vitorias >= 10 },
    { emoji: '🐺', nome: 'Lobo Mau (5 vitórias como lobo)', se: (r) => (r.vitoriasPor || {}).lobos >= 5 },
    { emoji: '🛡️', nome: 'Herói da Vila (5 vitórias pela vila)', se: (r) => (r.vitoriasPor || {}).vila >= 5 },
    { emoji: '🤡', nome: 'Palhaço Profissional (venceu de Bobo)', se: (r) => (r.vitoriasPor || {}).bobo >= 1 },
    { emoji: '🔪', nome: 'Psicopata (venceu sozinho)', se: (r) => (r.vitoriasPor || {}).assassino >= 1 || (r.vitoriasPor || {}).incendiario >= 1 },
    { emoji: '💘', nome: 'Amor Eterno (venceu apaixonado)', se: (r) => (r.vitoriasPor || {}).amantes >= 1 },
    { emoji: '🧟', nome: 'Imortal (sobreviveu 10 jogos)', se: (r) => (r.sobreviveu || 0) >= 10 },
    { emoji: '💀', nome: 'Ímã de Lobo (morreu 10 vezes)', se: (r) => (r.mortes || 0) >= 10 },
    { emoji: '🎯', nome: 'Matador (10 abates)', se: (r) => (r.abates || 0) >= 10 },
    { emoji: '🎭', nome: 'Mil Faces (jogou com 10 papéis diferentes)', se: (r) => Object.keys(r.papeis || {}).length >= 10 },
];

// ============================================================
//  Lobby
// ============================================================
function lerModos(palavras) {
    const p = palavras.map((x) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
    return {
        modo: p.includes('caos') ? 'caos' : p.includes('classico') ? 'classico' : 'normal',
        misterio: p.includes('misterio'),
        secreto: p.includes('secreto'),
        rapido: p.includes('rapido'),
    };
}
const nomeModos = (m) => [m.modo !== 'normal' && (m.modo === 'caos' ? '🌀 Caos' : '📜 Clássico'), m.misterio && '❓ Mistério', m.secreto && '🤫 Voto secreto', m.rapido && '⚡ Rápido'].filter(Boolean).join(' · ') || '🐺 Normal';

async function abrirLobby(msg, client, palavras) {
    if (jogo) {
        if (jogo.grupo !== msg.from) return msg.reply('🐺 Já tem uma partida de Lobisomem rolando em outro grupo. Só dá pra ter uma por vez!');
        return msg.reply(statusTexto());
    }
    clientAtual = client;
    const modos = lerModos(palavras);
    const numeroBot = (client.info && client.info.wid && client.info.wid.user) || '';
    jogo = { grupo: msg.from, criador: autor(msg), fase: 'lobby', jogadores: [], dia: 0, ciclosSemMorte: 0, mortesNoCiclo: 0, filaCacador: [],
        ...modos, tempos: modos.rapido ? TEMPOS.rapido : TEMPOS.normal };
    jogo.timerLobby = setTimeout(() => iniciar(null, client, true).catch((e) => console.error('Lobisomem:', e)), tempo('lobby') * 1000 * ESCALA);
    console.log(`🐺 Partida de Lobisomem aberta no grupo ${msg.from}`);
    return msg.reply(
        '🐺🌕 *PARTIDA DE LOBISOMEM!* 🌕🐺\n' +
        `Modo: ${nomeModos(modos)}\n\n` +
        'Pra entrar, mande *!entrar* no MEU PRIVADO' + (numeroBot ? `:\n👉 wa.me/${numeroBot}?text=!entrar` : '.') + '\n' +
        '_(é lá que eu conto o seu papel secreto e você faz as ações da noite)_\n\n' +
        `👥 De ${MIN_JOGADORES} a ${MAX_JOGADORES} jogadores\n` +
        `▶️ Quem abriu manda *!iniciar* (começa sozinho em ${Math.round(tempo('lobby') / 60)} min)\n` +
        '📜 *!papeis* explica os papéis\n\n' +
        '_Modos (na hora de abrir): *!lobisomem caos*, *classico*, *misterio* (papéis não aparecem quando morre), *secreto* (voto no privado), *rapido*_',
    );
}

async function entrar(msg, client) {
    if (!jogo) return msg.reply('🐺 Não tem partida aberta agora. Peça pra alguém mandar *!lobisomem* no grupo!');
    if (jogo.fase !== 'lobby') return msg.reply('🐺 A partida já começou! Espera a próxima 😉');
    const id = idDe(msg.from);
    if (jogadorPorId(id)) return msg.reply('🐺 Você já está na partida! Agora é esperar começar.');
    if (jogo.jogadores.length >= MAX_JOGADORES) return msg.reply(`🐺 A partida está cheia (${MAX_JOGADORES}). Fica pra próxima!`);
    const ids = await todosOsRgs(client, id);
    if (!jogo || jogo.fase !== 'lobby') return null;
    const nomeBase = (primeiroNome(msg) || `Jogador ${jogo.jogadores.length + 1}`).replace(/[*_~@]/g, '').slice(0, 20);
    const repetidos = jogo.jogadores.filter((j) => j.nome === nomeBase || j.nome.startsWith(`${nomeBase} `)).length;
    const nome = repetidos ? `${nomeBase} ${repetidos + 1}` : nomeBase;
    jogo.jogadores.push({ n: jogo.jogadores.length + 1, nome, pv: id, ids: [...new Set([id, ...ids])], vivo: true, faltas: 0, abates: 0 });
    await msg.reply(`✅ Você entrou como *${nome}*! Quando começar, eu te conto aqui o seu papel. 🤫\n_Dica: deixe um *!testamento sua mensagem*: ela aparece pra todo mundo quando você morrer._`);
    await noGrupo(`👤 *${nome}* entrou na partida (${jogo.jogadores.length}/${MAX_JOGADORES})` +
        (jogo.jogadores.length >= MIN_JOGADORES ? '\n_Já dá pra começar: *!iniciar*_' : `\n_Faltam ${MIN_JOGADORES - jogo.jogadores.length} pra começar_`));
}

async function sair(msg) {
    const j = jogadorPorId(autor(msg));
    if (!jogo || jogo.fase !== 'lobby' || !j) return msg.reply('🐺 Você não está numa partida esperando pra começar.');
    jogo.jogadores = jogo.jogadores.filter((x) => x !== j);
    jogo.jogadores.forEach((x, i) => { x.n = i + 1; });
    await msg.reply('👋 Você saiu da partida.');
    await noGrupo(`👋 *${j.nome}* saiu da partida (${jogo.jogadores.length}/${MAX_JOGADORES})`);
}

async function podeMandar(msg, client) {
    return autor(msg) === jogo.criador || ehDono(msg) || (await ehAdminDoGrupo(msg.from, autor(msg), client));
}

async function iniciar(msg, client, automatico) {
    if (!jogo || jogo.fase !== 'lobby') return msg && msg.reply('🐺 Não tem partida esperando pra começar. Abra uma com *!lobisomem*');
    if (msg && !(await podeMandar(msg, client))) return msg.reply('🐺 Só quem abriu a partida (ou um admin) pode iniciar.');
    if (jogo.jogadores.length < MIN_JOGADORES) {
        if (automatico) {
            await noGrupo(`🐺 O tempo acabou e só ${jogo.jogadores.length} entraram (precisa de ${MIN_JOGADORES}). Partida cancelada.`);
            jogo = null;
            return null;
        }
        return msg.reply(`🐺 Precisa de pelo menos *${MIN_JOGADORES}* jogadores (tem ${jogo.jogadores.length}).`);
    }
    clearTimeout(jogo.timerLobby);
    const papeis = montarPapeis(jogo.jogadores.length, jogo.modo);
    jogo.jogadores.forEach((j, i) => {
        j.papel = papeis[i];
        if (j.papel === 'bruxa') { j.pocaoVida = true; j.pocaoMorte = true; }
        if (j.papel === 'pistoleiro') j.balas = 2;
        if (j.papel === 'anciao') j.vidaExtra = true;
    });
    jogo.fase = 'comecando';
    jogo.encharcados = new Set();
    const contagem = {};
    papeis.forEach((p) => { contagem[p] = (contagem[p] || 0) + 1; });
    await noGrupo(
        `🌕 *A PARTIDA COMEÇOU!* 🌕\nModo: ${nomeModos(jogo)}\n\n` +
        `Jogadores:\n${jogo.jogadores.map((j) => `${j.n}. ${j.nome}`).join('\n')}\n\n` +
        (jogo.modo === 'caos' ? '🌀 *Modo caos:* os papéis são surpresa!\n\n'
            : `Nesta vila tem: ${Object.entries(contagem).map(([p, n]) => `${PAPEIS[p].emoji} ${n > 1 ? `${n}x ` : ''}${PAPEIS[p].nome}`).join(', ')}\n\n`) +
        '📩 Cada um recebeu o papel secreto no privado. *Não conte pra ninguém!* 🤫',
    );
    const vidente = jogo.jogadores.find((j) => j.papel === 'vidente');
    for (const j of jogo.jogadores) {
        let extra = '';
        const matilha = jogo.jogadores.filter((x) => ehMatilha(x) && x !== j);
        if (ehMatilha(j) && matilha.length) extra = `\n\n🐺 Sua matilha: ${matilha.map((x) => `${x.n}. ${x.nome} (${PAPEIS[x.papel].nome})`).join(', ')}`;
        if (j.papel === 'observador' && vidente) extra = `\n\n👁️ A Vidente é: *${vidente.n}. ${vidente.nome}*`;
        await pv(j, `🤫 *SEU PAPEL:* ${papelTexto(j)}\n\n${PAPEIS[j.papel].desc}${extra}\n\n_*!papel* repete isto · *!lista* quem está vivo · *!testamento msg* sua última mensagem_`);
    }
    rodarJogo().catch((e) => {
        console.error('❌ Erro no Lobisomem:', e);
        if (jogo) noGrupo('❌ Deu um erro no jogo e a partida foi encerrada. Desculpa! 🙏');
        jogo = null;
    });
    return null;
}

async function cancelar(msg, client) {
    if (!jogo || jogo.grupo !== msg.from) return msg.reply('🐺 Não tem partida neste grupo.');
    if (!(await podeMandar(msg, client))) return msg.reply('🐺 Só quem abriu a partida (ou um admin) pode cancelar.');
    clearTimeout(jogo.timerLobby);
    jogo.cancelado = true;
    if (jogo.encerrarEspera) jogo.encerrarEspera();
    const tinhaComecado = jogo.fase !== 'lobby';
    const papeis = tinhaComecado ? `\n\nOs papéis eram:\n${jogo.jogadores.map((j) => `${j.n}. ${j.nome}: ${papelTexto(j)}`).join('\n')}` : '';
    jogo = null;
    return msg.reply(`🛑 Partida de Lobisomem cancelada.${papeis}`);
}

// ============================================================
//  O jogo: noite → dia → noite → ...
// ============================================================
async function rodarJogo() {
    const meuJogo = jogo;
    const acabou = () => jogo !== meuJogo || meuJogo.cancelado;
    await esperar(3000 * ESCALA);
    while (!acabou()) {
        await noite();
        if (acabou() || (await talvezTerminar())) return;
        await dia();
        if (acabou()) return;
        meuJogo.ciclosSemMorte = meuJogo.mortesNoCiclo ? 0 : meuJogo.ciclosSemMorte + 1;
        meuJogo.mortesNoCiclo = 0;
        if (await talvezTerminar()) return;
    }
}

// Quem precisa agir esta noite
function ageNoite(j) {
    if (!j.vivo) return false;
    switch (j.papel) {
        case 'lobo': case 'alfa': case 'filhote': return !jogo.ressacaAgora;
        case 'loboVidente': case 'vidente': case 'medico': case 'festeira': case 'assassino': case 'incendiario': case 'corvo': case 'vovo': return true;
        case 'raposa': return !j.semFaro;
        case 'necromante': return !j.usouReviver && mortos().some((x) => timeDe(x) === 'vila');
        case 'cupido': case 'ladrao': case 'crianca': return jogo.dia === 1;
        default: return false;
    }
}

function instrucaoNoite(j) {
    const n = jogo.dia;
    const cab = `🌙 *Noite ${n}* · `;
    const todos = listaVivos((x) => x !== j);
    switch (j.papel) {
        case 'lobo': case 'alfa': case 'filhote':
            return `${cab}Quem a matilha vai devorar? 🐺\n\n${listaVivos((x) => !ehMatilha(x))}\n\n👉 *!matar N*` + (jogo.furiaAgora ? '\n😡 _Furiosos: hoje morre mais alguém além do escolhido!_' : '');
        case 'loboVidente': return `${cab}De quem você quer ver o papel? 🐺🔮\n\n${listaVivos((x) => !ehMatilha(x))}\n\n👉 *!ver N*`;
        case 'vidente': return `${cab}De quem você quer ver o papel? 🔮\n\n${todos}\n\n👉 *!ver N*`;
        case 'medico': return `${cab}Quem você protege hoje? 💉\n\n${listaVivos((x) => x.n !== j.ultimoProtegido)}\n\n👉 *!proteger N*` + (j.ultimoProtegido ? `\n_(não pode repetir o nº ${j.ultimoProtegido})_` : '');
        case 'festeira': return `${cab}Na casa de quem vai ser a festa? 🎉\n\n${todos}\n\n👉 *!visitar N*`;
        case 'assassino': return `${cab}Quem será sua vítima? 🔪\n\n${todos}\n\n👉 *!matar N*`;
        case 'incendiario': return `${cab}Quem você vai encharcar de gasolina? 🔥\n\n${listaVivos((x) => x !== j && !jogo.encharcados.has(x.n))}\n\n👉 *!encharcar N*` +
            (jogo.encharcados.size ? `\n🔥 Ou *!queimar* pra incendiar os ${[...jogo.encharcados].filter((k) => porNumero(k).vivo).length} encharcados!` : '');
        case 'corvo': return `${cab}Em qual casa você vai pousar? 🐦‍⬛ (ela começa a votação com +2 votos)\n\n${todos}\n\n👉 *!amaldicoar N*`;
        case 'vovo': return `${cab}Quem vai ficar de castigo sem votar amanhã? 👵\n\n${todos}\n\n👉 *!silenciar N*`;
        case 'raposa': return `${cab}Quem você vai farejar? 🦊 (eu olho ele e os vizinhos na lista)\n\n${listaVivos()}\n\n👉 *!farejar N*`;
        case 'necromante': return `${cab}Quer trazer alguém de volta? ⚰️ (1 vez por jogo)\n\n${mortos().filter((x) => timeDe(x) === 'vila').map((x) => `${x.n}. ${x.nome}`).join('\n')}\n\n👉 *!reviver N* ou *!nada*`;
        case 'cupido': return `${cab}Flecha duas pessoas pra ficarem apaixonadas 💘\n\n${listaVivos()}\n\n👉 *!flechar N N*`;
        case 'ladrao': return `${cab}De quem você vai roubar o papel? 🦹\n\n${todos}\n\n👉 *!roubar N* (ou *!nada* pra continuar Ladrão sem poder)`;
        case 'crianca': return `${cab}Quem vai ser o seu modelo? 🧒 (se ele morrer, você vira lobo)\n\n${todos}\n\n👉 *!modelo N*`;
        default: return null;
    }
}

// ---------- Noite ----------
async function noite() {
    jogo.dia += 1;
    jogo.fase = 'noite';
    jogo.acoes = { lobos: {}, prontos: new Set(), bruxa: null };
    jogo.furiaAgora = jogo.furia;
    jogo.furia = false;
    jogo.ressacaAgora = jogo.ressaca;
    jogo.ressaca = false;
    await noGrupo(`🌙 *NOITE ${jogo.dia}*\n${sortear(FRASES_NOITE)}\nA vila dorme... Quem tem poder: olhe o meu privado! (${tempo('noite')} s)` +
        (jogo.furiaAgora ? '\n\n🐺😡 _A matilha está FURIOSA pela morte do filhote..._' : '') +
        (jogo.ressacaAgora ? '\n\n🥴 _Os lobos estão de ressaca e não vão sair de casa hoje..._' : ''));
    for (const j of vivos()) {
        if (!ageNoite(j)) continue;
        const texto = instrucaoNoite(j);
        if (texto) await pv(j, texto);
    }
    if (jogo.ressacaAgora) for (const l of vivos().filter(ehLobo)) await pv(l, '🥴 Vocês comeram o Bêbado ontem e estão de RESSACA: hoje não dá pra atacar ninguém.');
    await aguardar(tempo('noite'), () => vivos().filter(ageNoite).every((j) => jogo.acoes.prontos.has(j.n)));
    if (!jogo || jogo.cancelado) return;

    // A Bruxa decide depois de saber quem foi atacado
    const alvoLobos = escolhaDosLobos();
    jogo.acoes.alvoLobos = alvoLobos;
    const bruxa = vivos().find((j) => j.papel === 'bruxa' && (j.pocaoVida || j.pocaoMorte));
    if (bruxa) {
        jogo.fase = 'bruxa';
        await pv(bruxa,
            `🧙‍♀️ *Noite ${jogo.dia}* · ${alvoLobos ? `Os lobos atacaram *${alvoLobos.n}. ${alvoLobos.nome}*!` : 'Os lobos não atacaram ninguém hoje.'}\n\n` +
            (bruxa.pocaoVida && alvoLobos ? '🧪 *!salvar* usa a poção da VIDA nele(a)\n' : '') +
            (bruxa.pocaoMorte ? `☠️ *!envenenar N* usa a poção da MORTE\n${listaVivos((x) => x !== bruxa)}\n` : '') +
            `😴 *!nada* não usa nada (${tempo('bruxa')} s)`);
        await aguardar(tempo('bruxa'), () => jogo.acoes.bruxa !== null);
        if (!jogo || jogo.cancelado) return;
    }
    await amanhecer();
}

// O alvo mais votado pelos lobos (empate = sorteio entre os mais votados)
function escolhaDosLobos() {
    if (jogo.ressacaAgora) return null;
    const contagem = {};
    for (const alvo of Object.values(jogo.acoes.lobos)) contagem[alvo] = (contagem[alvo] || 0) + 1;
    const max = Math.max(0, ...Object.values(contagem));
    if (!max) return null;
    const alvo = porNumero(sortear(Object.keys(contagem).filter((k) => contagem[k] === max)));
    return alvo && alvo.vivo ? alvo : null;
}

// Vira lobo (Amaldiçoado mordido, Criança cujo modelo morreu, Traidor quando os lobos acabam...)
function virarLobo(j, motivo) {
    if (!j.vivo || ehLobo(j)) return;
    j.papelOriginal = j.papelOriginal || j.papel;
    j.papel = 'lobo';
    j.virouLobo = true;
    const matilha = vivos().filter((x) => ehMatilha(x) && x !== j);
    pv(j, `${motivo}\n\n🐺 *AGORA VOCÊ É LOBISOMEM!* Toda noite: *!matar N*. Fale com a matilha: *!lobos mensagem*\n🐺 Matilha: ${matilha.map((x) => `${x.n}. ${x.nome}`).join(', ') || 'só você...'}`);
    for (const l of matilha) pv(l, `🐺 *${j.nome}* agora faz parte da matilha!`);
}

// Mata alguém e escreve o anúncio (apaixonado morre junto; Caçador entra na fila; Criança pode virar lobo...)
function morrer(j, causa, linhas, matador) {
    if (!j || !j.vivo) return;
    j.vivo = false;
    jogo.mortesNoCiclo += 1;
    if (matador) matador.abates = (matador.abates || 0) + 1;
    linhas.push(`💀 ${fraseMorte(causa, j)}\nEra ${papelMorte(j)}.` + (j.testamento ? `\n📜 _Testamento:_ "${j.testamento}"` : ''));
    if (j.papel === 'filhote') jogo.furia = true;
    if (j.papel === 'cacador') jogo.filaCacador.push(j);
    for (const c of vivos()) if (c.papel === 'crianca' && c.modelo === j.n) virarLobo(c, `🧒 Seu modelo (*${j.nome}*) morreu... e a fera dentro de você ACORDOU!`);
    if (j.amante) morrer(porNumero(j.amante), 'coracao', linhas);
}

async function amanhecer() {
    const a = jogo.acoes;
    const linhas = [];
    const avisos = [];
    const protegido = a.protegido && porNumero(a.protegido);
    const festeira = vivos().find((j) => j.papel === 'festeira' && a.visita);
    const casaDaFesta = festeira && porNumero(a.visita);
    const lobos = vivos().filter(ehLobo);

    // Festeira que visitou um lobo (ou o assassino) não volta pra casa
    if (festeira && casaDaFesta && (ehLobo(casaDaFesta) || casaDaFesta.papel === 'assassino')) morrer(festeira, 'festa', linhas, casaDaFesta);

    // Ataque dos lobos
    const alvo = a.alvoLobos;
    if (alvo && alvo.vivo) {
        const alfaVivo = vivos().some((x) => x.papel === 'alfa');
        if (protegido === alvo) avisos.push('💉 O Médico chegou a tempo e salvou alguém dos lobos!');
        else if (a.salvou) avisos.push('🧪 Uma poção misteriosa salvou alguém dos lobos!');
        else if (alvo.papel === 'festeira' && casaDaFesta && casaDaFesta !== alvo) avisos.push('🎉 Os lobos invadiram uma casa vazia: a dona tinha saído pra festa!');
        else if (alvo.papel === 'assassino') avisos.push('🔪 Os lobos atacaram alguém... e voltaram correndo, assustados! 😨');
        else if (alvo.papel === 'anciao' && alvo.vidaExtra) { alvo.vidaExtra = false; avisos.push('👴 Os lobos atacaram alguém muito duro na queda... e ele sobreviveu!'); }
        else if (alvo.papel === 'amaldicoado' || (alfaVivo && Math.random() < CHANCE_ALFA_CONVERTER && timeDe(alvo) === 'vila')) {
            virarLobo(alvo, alvo.papel === 'amaldicoado' ? '😈 Os lobos te morderam... e a maldição despertou!' : '🐺👑 O Lobo Alfa te mordeu... e você não morreu.');
            avisos.push('🌕 Os lobos atacaram alguém... mas ninguém morreu. Estranho... 🤔');
        } else {
            if (alvo.papel === 'bebado') jogo.ressaca = true;
            morrer(alvo, 'lobos', linhas, sortear(lobos));
            if (festeira && casaDaFesta === alvo && festeira.vivo) morrer(festeira, 'festa', linhas);
        }
        if (jogo.furiaAgora) {
            const extra = sortear(vivos().filter((x) => !ehMatilha(x) && x !== protegido && x.papel !== 'assassino'));
            if (extra) morrer(extra, 'furia', linhas, sortear(lobos));
        }
    }
    // Assassino
    if (a.assassino) {
        const v = porNumero(a.assassino);
        const quem = vivos().find((x) => x.papel === 'assassino') || null;
        if (v === protegido) avisos.push('💉 O Médico também impediu um ataque de faca! 🔪');
        else if (v.papel === 'festeira' && casaDaFesta && casaDaFesta !== v) avisos.push('🔪 Alguém tentou esfaquear uma pessoa que não estava em casa!');
        else morrer(v, 'assassino', linhas, quem);
    }
    // Incendiário
    const incendiario = jogo.jogadores.find((x) => x.papel === 'incendiario');
    if (a.queimar) {
        for (const k of jogo.encharcados) morrer(porNumero(k), 'fogo', linhas, incendiario);
        jogo.encharcados.clear();
    } else if (a.encharcar) jogo.encharcados.add(a.encharcar);
    // Veneno da Bruxa
    if (a.veneno) morrer(porNumero(a.veneno), 'veneno', linhas, vivos().find((x) => x.papel === 'bruxa'));
    // Necromante
    if (a.reviver) {
        const r = porNumero(a.reviver);
        if (r && !r.vivo) {
            r.vivo = true;
            avisos.push(`⚰️✨ *${r.nome}* saiu do túmulo! O Necromante trouxe ele(a) de volta!`);
            pv(r, '⚰️✨ *VOCÊ VOLTOU DOS MORTOS!* O Necromante te reviveu. Seu papel continua o mesmo: *!papel*');
        }
    }
    // Ladrão (1ª noite)
    if (a.roubo) {
        const ladrao = jogo.jogadores.find((x) => x.papel === 'ladrao' && x.vivo);
        const v = porNumero(a.roubo);
        if (ladrao && v && v.vivo) {
            const papel = v.papel;
            ladrao.papelOriginal = 'ladrao';
            ladrao.papel = papel;
            for (const campo of ['pocaoVida', 'pocaoMorte', 'balas', 'vidaExtra']) if (v[campo] !== undefined) { ladrao[campo] = v[campo]; delete v[campo]; }
            v.papelOriginal = papel;
            v.papel = 'aldeao';
            pv(ladrao, `🦹 Você roubou o papel de *${v.nome}*! Agora você é ${papelTexto(ladrao)}\n\n${PAPEIS[papel].desc}`);
            pv(v, `🦹 *Um ladrão roubou o seu papel durante a noite!* Agora você é ${PAPEIS.aldeao.emoji} *Aldeão*.`);
            if (ehMatilha(ladrao)) for (const l of vivos().filter((x) => ehMatilha(x) && x !== ladrao)) pv(l, `🐺 *${v.nome}* foi roubado(a)! Agora o lobo da matilha é *${ladrao.n}. ${ladrao.nome}*.`);
        }
    }
    // Criança sem modelo ganha um aleatório
    for (const c of vivos().filter((x) => x.papel === 'crianca' && !x.modelo && jogo.dia === 1)) {
        const m = sortear(vivos().filter((x) => x !== c));
        if (m) { c.modelo = m.n; pv(c, `🧒 Você não escolheu, então seu modelo é *${m.n}. ${m.nome}*.`); }
    }
    // Corvo e Vovó: avisos do dia
    jogo.marcadoCorvo = a.corvo && porNumero(a.corvo).vivo ? a.corvo : null;
    jogo.silenciado = a.silenciar && porNumero(a.silenciar).vivo ? a.silenciar : null;
    if (jogo.marcadoCorvo) avisos.push(`🐦‍⬛ Um corvo pousou na janela de *${porNumero(jogo.marcadoCorvo).nome}*... (+2 votos contra na votação)`);
    if (jogo.silenciado) avisos.push(`👵 A Vovó Brava deixou *${porNumero(jogo.silenciado).nome}* de castigo: hoje não vota!`);

    await noGrupo(`☀️ *DIA ${jogo.dia}* · A vila acorda...\n\n` +
        (linhas.length ? linhas.join('\n\n') : '😮 *Ninguém morreu esta noite!*') +
        (avisos.length ? `\n\n${avisos.join('\n')}` : ''));
    await vezDoCacador();
}

// Caçadores que morreram atiram em alguém (pode virar uma reação em cadeia)
async function vezDoCacador() {
    while (jogo && jogo.filaCacador.length && !jogo.cancelado) {
        const c = jogo.filaCacador.shift();
        if (!vivos().length) return;
        const faseAntes = jogo.fase;
        jogo.fase = 'cacador';
        jogo.cacador = c;
        c.tiro = null;
        await noGrupo(`🏹 *${c.nome}* era o CAÇADOR! Antes de cair, ele mira em alguém... (${tempo('cacador')} s)`);
        await pv(c, `🏹 Você morreu, mas ainda dá tempo de levar alguém junto!\n\n${listaVivos()}\n\n👉 *!atirar N*`);
        await aguardar(tempo('cacador'), () => c.tiro !== null);
        if (!jogo || jogo.cancelado) return;
        const alvo = (c.tiro && porNumero(c.tiro)) || sortear(vivos());
        const linhas = [];
        if (!c.tiro) linhas.push('_(ele demorou e atirou sem mirar...)_');
        morrer(alvo, 'tiro', linhas, c);
        jogo.fase = faseAntes;
        jogo.cacador = null;
        await noGrupo(linhas.join('\n'));
    }
}

// ---------- Dia (votação) ----------
function contarVotos() {
    const contagem = {};
    for (const [quem, alvo] of Object.entries(jogo.votos)) {
        const eleitor = porNumero(quem);
        if (!eleitor || !eleitor.vivo) continue;
        if (alvo !== '0' && !porNumero(alvo).vivo) continue;
        contagem[alvo] = (contagem[alvo] || 0) + (eleitor.revelado && eleitor.papel === 'prefeito' ? 2 : 1);
    }
    if (jogo.marcadoCorvo && porNumero(jogo.marcadoCorvo).vivo) contagem[jogo.marcadoCorvo] = (contagem[jogo.marcadoCorvo] || 0) + 2;
    return contagem;
}
const resumoVotos = (contagem) => Object.entries(contagem).sort((a, b) => b[1] - a[1])
    .map(([alvo, v]) => `${alvo === '0' ? '🚫 Ninguém' : porNumero(alvo).nome}: ${v} voto${v > 1 ? 's' : ''}`).join('\n') || 'Ninguém votou...';
const podeVotar = (j) => j.vivo && j.n !== jogo.silenciado;

async function dia() {
    jogo.fase = 'dia';
    jogo.votos = {};
    jogo.perdao = false;
    for (const j of vivos()) j.investigouHoje = false;
    await noGrupo(
        `🗳️ *VOTAÇÃO DO DIA ${jogo.dia}* (${Math.round(tempo('dia') / 60)} min)\n` +
        'Conversem, acusem, se defendam... e votem em quem acham que é lobo!\n\n' +
        `${listaVivos()}\n\n` +
        (jogo.secreto ? '🤫 *Voto secreto:* vote no MEU PRIVADO com *!votar N*' : '👉 *!votar N* (aqui ou no meu privado) · *!votar 0* = ninguém · *!votos* mostra a contagem') +
        `\n_Pode mudar o voto até o tempo acabar. Quem não votar ${FALTAS_PRA_SAIR} dias seguidos é expulso!_`,
    );
    await aguardar(tempo('dia'), () => vivos().filter(podeVotar).every((j) => jogo.votos[j.n] !== undefined));
    if (!jogo || jogo.cancelado) return;

    // Quem não votou ganha uma falta; quem chegou no limite vai embora
    const linhas = [];
    for (const j of vivos()) {
        if (!podeVotar(j)) continue;
        j.faltas = jogo.votos[j.n] === undefined ? j.faltas + 1 : 0;
    }
    const contagem = contarVotos();
    const resumo = resumoVotos(contagem);
    const max = Math.max(0, ...Object.values(contagem));
    const lideres = Object.keys(contagem).filter((k) => contagem[k] === max);
    let resultado;
    if (!max || lideres.length > 1 || lideres[0] === '0') {
        resultado = `${lideres.length > 1 ? '🤝 Empate!' : '🙅'} Ninguém foi linchado hoje.`;
    } else if (jogo.perdao) {
        resultado = `⚖️ *O JUIZ BATEU O MARTELO!* ${porNumero(lideres[0]).nome} foi perdoado(a). Ninguém será linchado hoje!`;
    } else {
        const condenado = porNumero(lideres[0]);
        if (condenado.papel === 'bobo') {
            condenado.vivo = false;
            jogo.vitoriaBobo = condenado;
            await noGrupo(`⚖️ *Resultado:*\n${resumo}\n\n🤡 A vila linchou *${condenado.nome}*... que era o *BOBO DA CORTE*! Era exatamente o que ele queria! 😂`);
            return;
        }
        morrer(condenado, 'linchado', linhas);
        resultado = linhas.splice(0).join('\n\n');
    }
    for (const j of vivos()) if (j.faltas >= FALTAS_PRA_SAIR) morrer(j, 'preguica', linhas);
    await noGrupo(`⚖️ *Resultado:*\n${resumo}\n\n${resultado}${linhas.length ? `\n\n${linhas.join('\n\n')}` : ''}`);
    await vezDoCacador();
}

// ---------- Fim de jogo ----------
function quemVenceu() {
    if (jogo.vitoriaBobo) return { time: 'bobo', vencedores: [jogo.vitoriaBobo], texto: `🤡 *O BOBO DA CORTE VENCEU!* ${jogo.vitoriaBobo.nome} enganou todo mundo!` };
    let v = vivos();
    // Acabaram os lobos que atacam? O Traidor (ou o Lobo Vidente) assume
    if (!v.some(ehLobo)) {
        const herdeiro = v.find((j) => j.papel === 'traidor') || v.find((j) => j.papel === 'loboVidente');
        if (herdeiro) {
            virarLobo(herdeiro, herdeiro.papel === 'traidor' ? '🗡️ Todos os lobos morreram... chegou a sua hora, Traidor!' : '🐺🔮 Você é o último da matilha... e agora vai ter que atacar!');
            noGrupo('🌕 Um uivo solitário ecoa pela vila... _a matilha ainda não acabou._ 🐺');
            v = vivos();
        }
    }
    const lobos = v.filter(ehLobo);
    const sozinho = v.find((j) => j.papel === 'assassino' || j.papel === 'incendiario');
    if (v.length === 2 && v[0].amante && v[0].amante === v[1].n) {
        return { time: 'amantes', vencedores: v, texto: `💘 *OS APAIXONADOS VENCERAM!* ${v[0].nome} e ${v[1].nome} viveram felizes pra sempre 💕` };
    }
    if (!v.length) return { time: 'ninguem', vencedores: [], texto: '☠️ *Todo mundo morreu!* Ninguém venceu...' };
    if (sozinho && v.length <= 2) return { time: timeDe(sozinho), vencedores: [sozinho], texto: `${PAPEIS[sozinho.papel].emoji} *${PAPEIS[sozinho.papel].nome.toUpperCase()} VENCEU!* ${sozinho.nome} acabou com a vila sozinho!` };
    if (!lobos.length && !sozinho) return { time: 'vila', vencedores: jogo.jogadores.filter((j) => timeDe(j) === 'vila'), texto: '🏡 *A VILA VENCEU!* Todos os lobos foram eliminados! 🎉' };
    if (!sozinho && lobos.length >= v.length - lobos.length) return { time: 'lobos', vencedores: jogo.jogadores.filter((j) => timeDe(j) === 'lobos'), texto: '🐺 *OS LOBOS VENCERAM!* Eles dominaram a vila! 🌕' };
    if (jogo.ciclosSemMorte >= CICLOS_SEM_MORTE_PRA_EMPATE) return { time: 'empate', vencedores: [], texto: `😴 ${CICLOS_SEM_MORTE_PRA_EMPATE} dias sem ninguém morrer... a vila desistiu. *EMPATE!*` };
    return null;
}

async function talvezTerminar() {
    if (!jogo) return true;
    const r = quemVenceu();
    if (!r) return false;
    jogo.fase = 'fim';
    if (jogo.encerrarEspera) jogo.encerrarEspera();
    const tabela = jogo.jogadores.map((j) => `${j.vivo ? '🙂' : '💀'} ${j.n}. ${j.nome}: ${papelTexto(j)}${j.amante ? ' 💘' : ''}${j.abates ? ` 🎯${j.abates}` : ''}${r.vencedores.includes(j) ? ' 🏆' : ''}`).join('\n');
    // MVP: quem mais matou (ou o vencedor que sobreviveu)
    const mvp = [...jogo.jogadores].sort((a, b) => (b.abates || 0) - (a.abates || 0))[0];
    let premio = '';
    if (r.vencedores.length) {
        try {
            const economia = require('./economia');
            let pagos = 0;
            for (const j of r.vencedores) if (economia.darDinheiro(jogo.grupo, [j.idGrupo, ...j.ids].filter(Boolean), PREMIO_VITORIA, j.nome)) pagos++;
            if (pagos) premio = `\n\n💰 Cada vencedor ganhou 💵 R$ ${PREMIO_VITORIA} na economia do grupo!`;
        } catch (e) {
            console.error('Lobisomem (prêmio):', e.message || e);
        }
    }
    anotarPartida(r.vencedores);
    await noGrupo(`🏁 *FIM DE JOGO!* (${jogo.dia} ${jogo.dia === 1 ? 'dia' : 'dias'})\n\n${r.texto}\n\n*Quem era quem:*\n${tabela}` +
        (mvp && mvp.abates ? `\n\n🎯 *MVP:* ${mvp.nome} (${mvp.abates} abate${mvp.abates > 1 ? 's' : ''})` : '') +
        `${premio}\n\n_Mais uma? *!lobisomem* · Suas conquistas: *!perfillobo*_`);
    console.log(`🐺 Partida de Lobisomem terminou no grupo ${jogo.grupo}: ${r.time}`);
    jogo = null;
    return true;
}

// ============================================================
//  Ações
// ============================================================
function alvoValido(numero, j, { naoEuMesmo = false, naoMatilha = false } = {}) {
    const alvo = porNumero(numero);
    if (!alvo || !alvo.vivo) return { erro: `Número inválido. Quem está vivo:\n${listaVivos()}` };
    if (naoEuMesmo && alvo === j) return { erro: 'Não pode ser você mesmo!' };
    if (naoMatilha && ehMatilha(alvo)) return { erro: 'Esse(a) é da matilha! 🐺' };
    return { alvo };
}

// Comando → papéis que podem usar (de noite, no privado)
const ACOES_NOITE = {
    '!matar': ['lobo', 'alfa', 'filhote', 'assassino'], '!ver': ['vidente', 'loboVidente'], '!proteger': ['medico'],
    '!flechar': ['cupido'], '!visitar': ['festeira'], '!farejar': ['raposa'], '!encharcar': ['incendiario'], '!queimar': ['incendiario'],
    '!amaldicoar': ['corvo'], '!silenciar': ['vovo'], '!reviver': ['necromante'], '!roubar': ['ladrao'], '!modelo': ['crianca'],
    '!salvar': ['bruxa'], '!envenenar': ['bruxa'],
};

async function acaoNoturna(msg, j, comando, resto) {
    const a = jogo.acoes;
    const n = parseInt(resto[0], 10);
    const ehBruxaNaVez = jogo.fase === 'bruxa' && j.papel === 'bruxa';
    if (jogo.fase !== 'noite' && !ehBruxaNaVez) return msg.reply('🌞 Agora não é hora disso! As ações são de noite.');
    if (comando === '!nada') {
        if (ehBruxaNaVez) { a.bruxa = 'nada'; await msg.reply('😴 Você não usou nenhuma poção.'); } else if (ageNoite(j)) { a.prontos.add(j.n); await msg.reply('😴 Você vai dormir sem fazer nada hoje.'); } else await msg.reply('😴 Você não tem nada pra fazer de noite mesmo.');
        cutucar();
        return null;
    }
    if (!(ACOES_NOITE[comando] || []).includes(j.papel)) return msg.reply(`🤔 Esse comando não é pro seu papel (${papelTexto(j)}).\n${PAPEIS[j.papel].desc}`);
    if (j.papel !== 'bruxa' && !ageNoite(j)) return msg.reply('😴 Você não pode agir esta noite.');
    if (j.papel === 'bruxa' && !ehBruxaNaVez) return msg.reply('🧙‍♀️ Espere: eu te aviso quem os lobos atacaram e aí você decide.');
    let resposta;

    if (comando === '!matar' && ehLobo(j)) {
        const { alvo, erro } = alvoValido(n, j, { naoMatilha: true });
        if (erro) return msg.reply(erro);
        a.lobos[j.n] = alvo.n;
        resposta = `🐺 Você escolheu devorar *${alvo.nome}*.${vivos().filter(ehLobo).length > 1 ? ' (vence o mais votado pela matilha)' : ''}`;
        for (const l of vivos().filter((x) => ehMatilha(x) && x !== j)) pv(l, `🐺 *${j.nome}* quer devorar *${alvo.n}. ${alvo.nome}*`);
    } else if (comando === '!matar') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        a.assassino = alvo.n;
        resposta = `🔪 Sua vítima esta noite: *${alvo.nome}*.`;
    } else if (comando === '!ver') {
        if (a.prontos.has(j.n)) return msg.reply('🔮 Você já usou sua visão esta noite.');
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        resposta = `🔮 Sua bola de cristal mostra: *${alvo.nome}* é ${papelTexto(alvo)}!`;
        if (j.papel === 'loboVidente') for (const l of vivos().filter((x) => ehMatilha(x) && x !== j)) pv(l, `🐺🔮 O Lobo Vidente descobriu: *${alvo.nome}* é ${papelTexto(alvo)}`);
    } else if (comando === '!proteger') {
        const { alvo, erro } = alvoValido(n, j);
        if (erro) return msg.reply(erro);
        if (alvo.n === j.ultimoProtegido) return msg.reply('💉 Não pode proteger a mesma pessoa duas noites seguidas!');
        a.protegido = alvo.n;
        j.ultimoProtegido = alvo.n;
        resposta = `💉 Você vai proteger *${alvo.nome}* esta noite.`;
    } else if (comando === '!visitar') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        a.visita = alvo.n;
        resposta = `🎉 Você vai passar a noite na casa de *${alvo.nome}*... ` + (ehLobo(alvo) ? '\n😱 *Era a casa de um LOBO!*' : '\n😌 Parece uma pessoa normal.');
    } else if (comando === '!farejar') {
        const { alvo, erro } = alvoValido(n, j);
        if (erro) return msg.reply(erro);
        const lista = vivos();
        const i = lista.indexOf(alvo);
        const grupo = [lista[i - 1], alvo, lista[i + 1]].filter(Boolean);
        const achou = grupo.some(ehLobo);
        if (!achou) j.semFaro = true;
        resposta = `🦊 Você farejou ${grupo.map((x) => x.nome).join(', ')}...\n` + (achou ? '🐺 *TEM LOBO AÍ NO MEIO!*' : '🌸 Nenhum cheiro de lobo... e você perdeu o faro pra sempre. 😢');
    } else if (comando === '!encharcar') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        a.encharcar = alvo.n;
        a.queimar = false;
        resposta = `⛽ Você encharcou a casa de *${alvo.nome}* de gasolina...`;
    } else if (comando === '!queimar') {
        const alvos = [...jogo.encharcados].map(porNumero).filter((x) => x && x.vivo);
        if (!alvos.length) return msg.reply('🔥 Ninguém está encharcado ainda! Use *!encharcar N* primeiro.');
        a.queimar = true;
        a.encharcar = null;
        resposta = `🔥 Hoje a vila vai arder! (${alvos.map((x) => x.nome).join(', ')})`;
    } else if (comando === '!amaldicoar') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        a.corvo = alvo.n;
        resposta = `🐦‍⬛ Você vai pousar na janela de *${alvo.nome}*.`;
    } else if (comando === '!silenciar') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        a.silenciar = alvo.n;
        resposta = `👵 *${alvo.nome}* vai ficar de castigo amanhã!`;
    } else if (comando === '!reviver') {
        const alvo = porNumero(n);
        if (!alvo || alvo.vivo || timeDe(alvo) !== 'vila') return msg.reply('⚰️ Escolha um MORTO da vila da lista.');
        a.reviver = alvo.n;
        j.usouReviver = true;
        resposta = `⚰️ Você começou o ritual pra trazer *${alvo.nome}* de volta...`;
    } else if (comando === '!flechar') {
        if (a.flechas) return msg.reply('💘 Você já flechou!');
        const [x, y] = resto.map((r) => porNumero(r));
        if (!x || !y || x === y || !x.vivo || !y.vivo) return msg.reply(`💘 Use assim: *!flechar 2 5* (duas pessoas diferentes)\n\n${listaVivos()}`);
        a.flechas = true;
        x.amante = y.n;
        y.amante = x.n;
        resposta = `💘 *${x.nome}* e *${y.nome}* agora estão apaixonados!`;
        for (const [p, q] of [[x, y], [y, x]]) pv(p, `💘 *O CUPIDO TE FLECHOU!* Você está apaixonado(a) por *${q.n}. ${q.nome}* (${papelTexto(q)}).\nSe um morrer, o outro morre de tristeza. Se só sobrarem vocês dois, vocês vencem juntos!\nConversem em segredo: *!amor mensagem*`);
    } else if (comando === '!roubar') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        a.roubo = alvo.n;
        resposta = `🦹 Quando amanhecer, o papel de *${alvo.nome}* vai ser seu...`;
    } else if (comando === '!modelo') {
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        j.modelo = alvo.n;
        resposta = `🧒 *${alvo.nome}* é o seu modelo. Torça pra ele(a) não morrer...`;
    } else if (comando === '!salvar') {
        if (a.bruxa !== null) return msg.reply('🧙‍♀️ Você já decidiu esta noite.');
        if (!j.pocaoVida) return msg.reply('🧪 Você já usou a poção da vida!');
        if (!a.alvoLobos) return msg.reply('🧪 Ninguém foi atacado hoje.');
        j.pocaoVida = false;
        a.salvou = true;
        a.bruxa = 'salvar';
        resposta = `🧪 Você salvou *${a.alvoLobos.nome}*!`;
    } else if (comando === '!envenenar') {
        if (a.bruxa !== null) return msg.reply('🧙‍♀️ Você já decidiu esta noite.');
        if (!j.pocaoMorte) return msg.reply('☠️ Você já usou a poção da morte!');
        const { alvo, erro } = alvoValido(n, j, { naoEuMesmo: true });
        if (erro) return msg.reply(erro);
        j.pocaoMorte = false;
        a.veneno = alvo.n;
        a.bruxa = 'veneno';
        resposta = `☠️ Você envenenou *${alvo.nome}*...`;
    }
    if (j.papel !== 'bruxa') a.prontos.add(j.n);
    await msg.reply(resposta);
    cutucar();
    return null;
}

async function votar(msg, j, numeroTexto, noPrivado) {
    if (jogo.fase !== 'dia') return msg.reply('🌙 A votação é de dia!');
    if (!j.vivo) return msg.reply('💀 Mortos não votam!');
    if (j.n === jogo.silenciado) return msg.reply('👵 Você está de castigo hoje: a Vovó Brava não deixou você votar!');
    if (jogo.secreto && !noPrivado) return msg.reply('🤫 Esta partida é de *voto secreto*: vote no meu PRIVADO com *!votar N*.');
    const n = parseInt(numeroTexto, 10);
    if (Number.isNaN(n)) return msg.reply(`🗳️ Use assim: *!votar 3* (ou *!votar 0* pra ninguém)\n\n${listaVivos()}`);
    let alvoNome = 'ninguém';
    if (n !== 0) {
        const alvo = porNumero(n);
        if (!alvo || !alvo.vivo) return msg.reply(`🗳️ Número inválido. Quem está vivo:\n${listaVivos()}`);
        alvoNome = alvo.nome;
    }
    const mudou = jogo.votos[j.n] !== undefined;
    jogo.votos[j.n] = String(n);
    const votaram = vivos().filter((x) => jogo.votos[x.n] !== undefined).length;
    const total = vivos().filter(podeVotar).length;
    if (jogo.secreto) {
        await msg.reply(`🤫 Voto secreto registrado em *${alvoNome}*.`);
        await noGrupo(`🗳️ Alguém ${mudou ? 'mudou o voto' : 'votou'}... (${votaram}/${total})`);
    } else {
        const texto = `🗳️ *${j.nome}* ${mudou ? 'mudou o voto pra' : 'votou em'} *${alvoNome}*${j.revelado && j.papel === 'prefeito' ? ' (🎩 vale 2)' : ''} · ${votaram}/${total} votaram`;
        if (noPrivado) { await msg.reply('🗳️ Voto registrado!'); await noGrupo(texto); } else await msg.reply(texto);
    }
    cutucar();
    return null;
}

// Pistoleiro: atira de dia, no grupo
async function disparar(msg, j, numeroTexto) {
    if (j.papel !== 'pistoleiro' || !j.vivo) return msg.reply('🔫 Você não tem arma! 😅');
    if (jogo.fase !== 'dia') return msg.reply('🔫 Só dá pra atirar de dia!');
    if (!j.balas) return msg.reply('🔫 *Click*... acabaram as balas!');
    const { alvo, erro } = alvoValido(parseInt(numeroTexto, 10), j, { naoEuMesmo: true });
    if (erro) return msg.reply(`🔫 ${erro}`);
    j.balas -= 1;
    j.revelado = true;
    const linhas = [];
    morrer(alvo, 'pistola', linhas, j);
    await msg.reply(`🔫 *${j.nome} É O PISTOLEIRO!*\n\n${linhas.join('\n\n')}\n\n_(sobrou ${j.balas} bala${j.balas === 1 ? '' : 's'})_`);
    if (await talvezTerminar()) return null;
    cutucar();
    return null;
}

// Detetive: investiga de dia, no privado
async function investigar(msg, j, numeroTexto) {
    if (j.papel !== 'detetive') return msg.reply('🕵️ Você não é detetive!');
    if (jogo.fase !== 'dia') return msg.reply('🕵️ Detetive trabalha de dia! Espere amanhecer.');
    if (j.investigouHoje) return msg.reply('🕵️ Você já investigou alguém hoje.');
    const { alvo, erro } = alvoValido(parseInt(numeroTexto, 10), j, { naoEuMesmo: true });
    if (erro) return msg.reply(erro);
    j.investigouHoje = true;
    await msg.reply(`🕵️ Investigação concluída: *${alvo.nome}* é ${papelTexto(alvo)}!`);
    if (Math.random() < CHANCE_DETETIVE_SER_VISTO) {
        for (const l of vivos().filter(ehMatilha)) pv(l, `👀 Vocês viram *${j.n}. ${j.nome}* bisbilhotando por aí... é o DETETIVE! 🕵️`);
        await msg.reply('⚠️ _Cuidado: acho que os lobos te viram investigando..._');
    }
    return null;
}

function statusTexto() {
    if (jogo.fase === 'lobby') {
        return `🐺 *Partida aberta!* (${nomeModos(jogo)}) ${jogo.jogadores.length}/${MAX_JOGADORES}\n${jogo.jogadores.map((j) => `${j.n}. ${j.nome}`).join('\n') || '_ninguém ainda_'}\n\n` +
            `Pra entrar: *!entrar* no meu privado · Pra começar: *!iniciar* (mínimo ${MIN_JOGADORES})`;
    }
    const fases = { noite: '🌙 Noite', bruxa: '🌙 Noite', dia: '☀️ Dia', cacador: '🏹 Caçador mirando', comecando: '🌕 Começando', fim: '🏁 Fim' };
    return `🐺 *LOBISOMEM* · ${fases[jogo.fase] || jogo.fase} ${jogo.dia} · ${nomeModos(jogo)}\n\n` +
        jogo.jogadores.map((j) => (j.vivo ? `🙂 ${j.n}. ${j.nome}${j.revelado ? ` ${PAPEIS[j.papel].emoji}` : ''}${j.n === jogo.silenciado ? ' 🤐' : ''}` : `💀 ${j.n}. ${j.nome} (${jogo.misterio ? '❓' : `${PAPEIS[j.papel].emoji} ${PAPEIS[j.papel].nome}`})`)).join('\n');
}

function textoPapeis(nome) {
    const limpar = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
    if (nome) {
        const p = Object.values(PAPEIS).find((x) => limpar(x.nome).includes(limpar(nome)));
        if (p) return `${p.emoji} *${p.nome}* (${{ vila: '🏡 Vila', lobos: '🐺 Lobos', bobo: '🤡 Sozinho', assassino: '🔪 Sozinho', incendiario: '🔥 Sozinho' }[p.time]})\n\n${p.desc}`;
    }
    const grupos = [['🐺 *LOBOS*', 'lobos'], ['🏡 *VILA*', 'vila'], ['🎭 *SOZINHOS*', null]];
    return '📜 *PAPÉIS DO LOBISOMEM*\n\n' + grupos.map(([titulo, time]) => `${titulo}\n` +
        Object.values(PAPEIS).filter((p) => (time ? p.time === time : !['vila', 'lobos'].includes(p.time))).map((p) => `${p.emoji} ${p.nome}`).join(' · ')).join('\n\n') +
        '\n\n_Detalhes de um papel: *!papeis bruxa*_';
}

function perfil(msg) {
    const id = autor(msg);
    const g = ranking.grupos[msg.from] || {};
    // A pessoa pode estar salva com o RG do privado: procura pelos dois
    const r = g[id] || Object.entries(g).find(([k]) => (jogo && jogadorPorId(id) && jogadorPorId(id).pv === k))?.[1] ||
        Object.values(g).find((x) => x.nome === primeiroNome(msg));
    if (!r) return msg.reply('🐺 Você ainda não jogou Lobisomem neste grupo!');
    const papelFavorito = Object.entries(r.papeis || {}).sort((a, b) => b[1] - a[1])[0];
    const conquistas = CONQUISTAS.filter((c) => c.se(r));
    const vp = r.vitoriasPor || {};
    return msg.reply(
        `🐺 *PERFIL DE ${r.nome.toUpperCase()}*\n\n` +
        `🎮 Jogos: ${r.jogos} · 🏆 Vitórias: ${r.vitorias} (${Math.round((r.vitorias / r.jogos) * 100)}%)\n` +
        `🏡 Pela vila: ${vp.vila || 0} · 🐺 Pelos lobos: ${vp.lobos || 0} · 🎭 Sozinho: ${(vp.bobo || 0) + (vp.assassino || 0) + (vp.incendiario || 0)} · 💘 Amor: ${vp.amantes || 0}\n` +
        `🎯 Abates: ${r.abates || 0} · 🙂 Sobreviveu: ${r.sobreviveu || 0} · 💀 Morreu: ${r.mortes || 0}\n` +
        (papelFavorito ? `🎭 Papel que mais caiu: ${PAPEIS[papelFavorito[0]].emoji} ${PAPEIS[papelFavorito[0]].nome} (${papelFavorito[1]}x)\n` : '') +
        `\n🏅 *Conquistas (${conquistas.length}/${CONQUISTAS.length}):*\n${conquistas.map((c) => `${c.emoji} ${c.nome}`).join('\n') || '_nenhuma ainda_'}`,
    );
}

const AJUDA = '🐺🌕 *LOBISOMEM* 🌕🐺\n\n' +
    'Uma vila, uns lobos disfarçados... e ninguém sabe quem é quem!\n\n' +
    '*No grupo:*\n▶️ *!lobisomem* abre · *!iniciar* começa · 🛑 *!cancelar*\n🗳️ *!votar 3* · *!votos* · *!jogadores*\n' +
    '🎩 *!revelar* (Prefeito) · 🔫 *!disparar 3* (Pistoleiro)\n📜 *!papeis* · 🏆 *!rankinglobo* · 🏅 *!perfillobo*\n\n' +
    '*No meu privado:*\n✋ *!entrar* / *!sair* · 🤫 *!papel* · 📋 *!lista* · 📜 *!testamento msg*\n🌙 Ações da noite (cada papel recebe as instruções)\n' +
    '🕵️ *!investigar 3* (Detetive, de dia) · ⚖️ *!perdoar* (Juiz, de dia)\n' +
    '🐺 *!lobos msg* · 💘 *!amor msg* · 👻 *!mortos msg* / *!medium msg*\n\n' +
    '*Modos:* *!lobisomem caos* · *classico* · *misterio* · *secreto* · *rapido* (dá pra juntar!)';

// ============================================================
//  Entrada dos comandos
// ============================================================
const NO_GRUPO = ['!iniciar', '!votar', '!votos', '!revelar', '!disparar', '!jogadores', '!cancelar'];
const NO_PRIVADO = ['!entrar', '!sair', '!papel', '!lista', '!votar', '!nada', '!atirar', '!lobos', '!amor', '!mortos', '!medium',
    '!testamento', '!investigar', '!perdoar', ...Object.keys(ACOES_NOITE)];

// Devolve true se a mensagem era do Lobisomem
async function comandosLobisomem(msg, client) {
    const texto = (msg.body || '').trim();
    if (!texto.startsWith('!') || msg.fromMe) return false;
    const [primeira, ...resto] = texto.split(/\s+/);
    const comando = primeira.toLowerCase();
    const ehGrupo = msg.from.endsWith('@g.us');
    const ehComandoDoJogo = ['!lobisomem', '!lobi', '!werewolf', '!papeis', '!papéis', '!rankinglobo', '!perfillobo', '!entrar', ...NO_GRUPO, ...NO_PRIVADO].includes(comando);
    if (!ehComandoDoJogo) return false;
    clientAtual = client;

    // O dono libera ou bloqueia o jogo no grupo
    if (ehGrupo && comando === '!lobisomem' && /^(liberar|bloquear)$/i.test(resto[0] || '')) {
        if (!ehDono(msg)) return false; // pros outros, o jogo "não existe"
        const bloquear = /^bloquear$/i.test(resto[0]);
        ranking.liberados = ranking.liberados.filter((g) => g !== msg.from);
        if (!bloquear) ranking.liberados.push(msg.from);
        salvarDados('lobisomem', ranking);
        await msg.reply(bloquear ? '🔒 Lobisomem bloqueado neste grupo.' : '🐺 Lobisomem *liberado* neste grupo! Mande *!lobisomem* pra abrir uma partida.').catch(() => {});
        return true;
    }
    // Grupo não liberado: finge que o jogo não existe
    if (ehGrupo && !liberado(msg.from)) return false;
    // No privado: só responde quem tem partida aberta/rolando (senão, finge que não existe)
    if (!ehGrupo && !(jogo && (comando === '!entrar' ? jogo.fase === 'lobby' : jogadorPorId(autor(msg))))) return false;

    try {
        if (['!lobisomem', '!lobi', '!werewolf'].includes(comando)) {
            if (!ehGrupo || /^(ajuda|help|regras|comandos)$/i.test(resto[0] || '')) await msg.reply(AJUDA);
            else await abrirLobby(msg, client, resto);
            return true;
        }
        if (comando === '!papeis' || comando === '!papéis') { await msg.reply(textoPapeis(resto.join(' '))); return true; }
        if (comando === '!perfillobo' && ehGrupo) { await perfil(msg); return true; }
        if (comando === '!rankinglobo') {
            if (!ehGrupo) return false;
            const lista = Object.values(ranking.grupos[msg.from] || {}).sort((a, b) => b.vitorias - a.vitorias || a.jogos - b.jogos).slice(0, 10);
            const medalhas = ['🥇', '🥈', '🥉'];
            await msg.reply(lista.length
                ? `🏆 *RANKING DO LOBISOMEM*\n\n${lista.map((r, i) => `${medalhas[i] || `${i + 1}.`} ${r.nome}: ${r.vitorias} vitória${r.vitorias === 1 ? '' : 's'} em ${r.jogos} jogo${r.jogos === 1 ? '' : 's'}${r.abates ? ` · 🎯${r.abates}` : ''}`).join('\n')}`
                : '🏆 Ninguém jogou Lobisomem neste grupo ainda! *!lobisomem*');
            return true;
        }

        if (ehGrupo) {
            if (comando === '!entrar') {
                if (!jogo || jogo.grupo !== msg.from || jogo.fase !== 'lobby') return false;
                const numeroBot = (client.info && client.info.wid && client.info.wid.user) || '';
                await msg.reply(`🐺 Pra entrar, mande *!entrar* no meu PRIVADO${numeroBot ? `:\n👉 wa.me/${numeroBot}?text=!entrar` : ''}`);
                return true;
            }
            if (!NO_GRUPO.includes(comando) || !jogo || jogo.grupo !== msg.from) return false;
            if (comando === '!iniciar') await iniciar(msg, client, false);
            else if (comando === '!cancelar') await cancelar(msg, client);
            else if (comando === '!jogadores') await msg.reply(statusTexto());
            else if (comando === '!votos') {
                if (jogo.fase !== 'dia') await msg.reply('🌙 Agora não tem votação.');
                else if (jogo.secreto) await msg.reply('🤫 Voto secreto: a contagem só aparece no fim do dia!');
                else await msg.reply(`🗳️ *Votação até agora:*\n${resumoVotos(contarVotos())}`);
            } else {
                const j = jogadorPorId(autor(msg));
                if (!j || jogo.fase === 'lobby') { await msg.reply('🐺 Você não está jogando esta partida.'); return true; }
                j.idGrupo = autor(msg);
                if (comando === '!votar') await votar(msg, j, resto[0], false);
                else if (comando === '!disparar') await disparar(msg, j, resto[0]);
                else if (comando === '!revelar') {
                    if (!j.vivo) await msg.reply('💀 Mortos não se revelam!');
                    else if (j.papel !== 'prefeito') await msg.reply('🤨 Você não é o Prefeito! Mentir assim é coisa de lobo... 🐺');
                    else if (j.revelado) await msg.reply('🎩 Todo mundo já sabe que você é o Prefeito!');
                    else { j.revelado = true; await msg.reply(`🎩 *${j.nome} É O PREFEITO!* A partir de agora, o voto dele vale 2!`); }
                }
            }
            return true;
        }

        // No privado
        if (comando === '!entrar') { await entrar(msg, client); return true; }
        const j = jogadorPorId(autor(msg));
        if (comando === '!sair') await sair(msg);
        else if (jogo.fase === 'lobby') {
            if (comando === '!testamento') { j.testamento = resto.join(' ').replace(/[*_~@]/g, '').slice(0, 200); await msg.reply(j.testamento ? '📜 Testamento guardado!' : '📜 Testamento apagado.'); } else await msg.reply('⏳ A partida ainda não começou. Espera um pouquinho!');
        } else if (comando === '!papel') {
            await msg.reply(`🤫 Seu papel: ${papelTexto(j)}\n\n${PAPEIS[j.papel].desc}` +
                (j.amante ? `\n\n💘 Você ama *${porNumero(j.amante).nome}*` : '') +
                (j.papel === 'bruxa' ? `\n\n🧪 Vida: ${j.pocaoVida ? 'tem' : 'usada'} · ☠️ Morte: ${j.pocaoMorte ? 'tem' : 'usada'}` : '') +
                (j.papel === 'pistoleiro' ? `\n\n🔫 Balas: ${j.balas}` : '') +
                (j.papel === 'crianca' && j.modelo ? `\n\n🧒 Seu modelo: ${porNumero(j.modelo).nome}` : '') +
                (j.vivo ? '' : '\n\n💀 _Você está morto(a). Fale com os outros mortos: *!mortos msg*_'));
        } else if (comando === '!lista') {
            await msg.reply(`📋 *Vivos:*\n${listaVivos()}\n\n💀 *Mortos:*\n${mortos().map((x) => `${x.n}. ${x.nome} (${jogo.misterio ? '❓' : PAPEIS[x.papel].nome})`).join('\n') || 'ninguém'}`);
        } else if (comando === '!testamento') {
            if (!j.vivo) await msg.reply('💀 Tarde demais pra testamento...');
            else { j.testamento = resto.join(' ').replace(/[*_~@]/g, '').slice(0, 200); await msg.reply(j.testamento ? '📜 Testamento guardado! Todo mundo vai ler quando você morrer.' : '📜 Testamento apagado.'); }
        } else if (comando === '!votar') await votar(msg, j, resto[0], true);
        else if (comando === '!lobos') {
            if (!ehMatilha(j) || !j.vivo) await msg.reply('🤫 Só a matilha (viva) usa isso!');
            else {
                const outros = vivos().filter((x) => ehMatilha(x) && x !== j);
                if (!outros.length) await msg.reply('🐺 Você está sozinho na matilha...');
                else { for (const l of outros) await pv(l, `🐺 *${j.nome}:* ${resto.join(' ')}`); await msg.reply('🐺 Mensagem enviada pra matilha.'); }
            }
        } else if (comando === '!amor') {
            const amor = j.amante && porNumero(j.amante);
            if (!amor || !j.vivo || !amor.vivo) await msg.reply('💔 Você não tem ninguém pra mandar mensagem...');
            else { await pv(amor, `💘 *${j.nome}:* ${resto.join(' ')}`); await msg.reply('💘 Mensagem enviada.'); }
        } else if (comando === '!mortos' || comando === '!medium') {
            const medium = vivos().find((x) => x.papel === 'medium');
            const podeFalar = !j.vivo || (j.vivo && j.papel === 'medium');
            if (!podeFalar) await msg.reply('👻 Só os mortos (e o Médium) falam com o além!');
            else {
                const ouvintes = [...mortos(), medium].filter((x) => x && x !== j);
                if (!ouvintes.length) await msg.reply('👻 Não tem ninguém do outro lado pra te ouvir...');
                else { for (const o of ouvintes) await pv(o, `👻 *${j.nome}${j.vivo ? ' (Médium)' : ' (morto)'}:* ${resto.join(' ')}`); await msg.reply('👻 Mensagem enviada pro além.'); }
            }
        } else if (comando === '!atirar') {
            if (jogo.fase !== 'cacador' || jogo.cacador !== j) await msg.reply('🏹 Agora não é hora de atirar.');
            else {
                const { alvo, erro } = alvoValido(parseInt(resto[0], 10), j);
                if (erro) await msg.reply(erro);
                else { j.tiro = alvo.n; await msg.reply(`🏹 Você mirou em *${alvo.nome}*... 💥`); cutucar(); }
            }
        } else if (!j.vivo) await msg.reply('💀 Você está morto(a)... só dá pra assistir! 👻 (*!mortos msg* fala com os outros mortos)');
        else if (comando === '!investigar') await investigar(msg, j, resto[0]);
        else if (comando === '!perdoar') {
            if (j.papel !== 'juiz') await msg.reply('⚖️ Você não é o Juiz!');
            else if (jogo.fase !== 'dia') await msg.reply('⚖️ O perdão é de dia, durante a votação.');
            else if (j.usouPerdao) await msg.reply('⚖️ Você já usou seu perdão neste jogo.');
            else { j.usouPerdao = true; jogo.perdao = true; await msg.reply('⚖️ Decidido: hoje ninguém será linchado. (só vão descobrir no fim da votação 😏)'); }
        } else await acaoNoturna(msg, j, comando, resto);
    } catch (erro) {
        console.error(`❌ Erro no Lobisomem (${comando}):`, erro);
    }
    return true;
}

module.exports = { comandosLobisomem, montarPapeis };
