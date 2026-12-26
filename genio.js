// 🧞 GODO DA LÂMPADA: o bot adivinha o que você está pensando (pessoa, personagem, bicho, objeto, comida...)
//
// Como funciona:
//   - Cada coisa que ele conhece tem "etiquetas" (ex.: Neymar = real, homem, brasileiro, futebol...)
//   - A cada resposta, ele dá pontos pra quem combina e tira de quem não combina (não elimina de vez,
//     então uma resposta errada não estraga o jogo)
//   - Ele sempre faz a pergunta que mais divide quem sobrou
//   - Quando erra, pergunta quem era e aprende (fica salvo em dados/genio.json)
//
// De onde vêm as coisas que ele sabe:
//   - genio-base.txt: lista feita à mão (personagens, bichos, objetos, comidas, memes, famosos da internet)
//   - genio-wikidata.json: ~3.900 famosos tirados do Wikidata (o banco aberto da Wikipédia)
//   - dados/genio.json: o que a galera ensinou
//
// Comandos: !godo (ou !lampada) começa · !godo parar · respostas: s, n, ns, ps, pn
// Só pro dono: !godo apagar Nome · !godo perguntas · !godo apagarpergunta u3

const fs = require('fs');
const path = require('path');
const { lerDados, salvarDados } = require('./util');
const { ehDono } = require('./dono');

const MINUTOS_PARADO = 5;       // sem resposta por 5 min, o jogo acaba (sem mandar mensagem)
const MAX_PERGUNTAS = 30;
const MAX_CHUTES = 3;
const PESO_LISTA = 150;         // "fama" de quem está na lista feita à mão (no Wikidata vai de ~20 a ~350)

const PERGUNTAS = {
    real: 'É uma pessoa real?', personagem: 'É um personagem de ficção?', animal: 'É um animal de verdade?',
    objeto: 'É um objeto?', comida: 'É comida ou bebida?',
    homem: 'É homem (ou um personagem masculino)?', mulher: 'É mulher (ou uma personagem feminina)?',
    morto: 'Já morreu?', velho: 'Nasceu antes de 1950?', antes1900: 'Nasceu antes de 1900?',
    depois1980: 'Nasceu depois de 1980?', novo: 'Nasceu depois de 1995?',
    brasileiro: 'É do Brasil?', americano: 'É dos Estados Unidos?', europeu: 'É da Europa?',
    latino: 'É da América Latina (fora o Brasil)?', asiatico: 'É da Ásia?', africano: 'É da África?',
    britanico: 'É do Reino Unido (Inglaterra, Escócia...)?', frances: 'É da França?', italiano: 'É da Itália?',
    espanhol: 'É da Espanha?', alemao: 'É da Alemanha?', argentino: 'É da Argentina?', portugues: 'É de Portugal?',
    japones: 'É do Japão (ou japonês)?', coreano: 'É da Coreia do Sul?', russo: 'É da Rússia?',
    futebol: 'Tem a ver com futebol?', tecnico: 'É técnico de futebol?', esporte: 'É do esporte (atleta)?',
    basquete: 'Joga basquete?', tenis: 'Joga tênis?', automobilismo: 'É piloto de corrida?', luta: 'É lutador(a)?',
    musica: 'Trabalha com música?', cantor: 'Canta (é cantor/a)?', rapper: 'É rapper?', funk: 'Canta funk?',
    sertanejo: 'Canta sertanejo?', ator: 'É ator ou atriz?', cinema: 'Dirige ou produz filmes?',
    apresentador: 'Apresenta programa de TV?', comediante: 'É humorista/comediante?', youtuber: 'É youtuber ou streamer?',
    influencer: 'É influenciador(a) digital?', bbb: 'Já participou do BBB?', modelo: 'É modelo?',
    politico: 'É ou foi político(a)?', presidente: 'Já foi presidente de algum país?', escritor: 'É escritor(a)?',
    jornalista: 'É jornalista?', ciencia: 'É cientista ou inventor(a)?', filosofo: 'É filósofo(a)?',
    artista: 'É artista plástico (pintor, escultor, desenhista)?', empresario: 'É empresário(a)?',
    religioso: 'É uma figura religiosa?', militar: 'É militar?', direito: 'Trabalha com Direito (juiz, advogado)?',
    rei: 'É ou foi da realeza (rei, rainha, príncipe...)?', meme: 'É um meme da internet?',
    desenho: 'É de desenho animado?', anime: 'É de anime?', game: 'Tem a ver com videogame?', filme: 'Aparece em filme?',
    serie: 'É de série?', novela: 'É de novela?', quadrinhos: 'Veio dos quadrinhos (HQ/gibi)?', super_heroi: 'É super-herói?',
    vilao: 'É vilão (ou malvado)?', terror: 'É de terror?', disney: 'É da Disney ou da Pixar?', pokemon: 'É um Pokémon?',
    folclore: 'É do folclore?', poderes: 'Tem poderes ou magia?', crianca: 'É criança?', robo: 'É robô ou máquina?',
    princesa: 'É princesa?', boneca: 'É um boneco(a)?', parece_animal: 'Tem forma de bicho?', voa: 'Voa?',
    grande: 'É maior que uma pessoa?', pequeno: 'É pequeno (cabe na mão)?',
    amarelo: 'É amarelo(a)?', vermelho: 'É vermelho(a)?', azul: 'É azul?', verde: 'É verde?', preto: 'É preto(a)?',
    branco: 'É branco(a)?', rosa: 'É rosa?', roxo: 'É roxo(a)?', laranja: 'É laranja?', marrom: 'É marrom?', cinza: 'É cinza?',
    mamifero: 'É mamífero?', ave: 'É uma ave?', peixe: 'É um peixe?', reptil: 'É réptil?', inseto: 'É inseto (ou aranha, escorpião...)?',
    aquatico: 'Vive na água (ou tem a ver com água)?', domestico: 'É bicho de estimação?', fazenda: 'É bicho de fazenda?',
    perigoso: 'É perigoso?', pintado: 'Tem listras ou manchas?', quatro_patas: 'Tem 4 patas?',
    eletronico: 'É eletrônico?', cozinha: 'Fica na cozinha?', casa: 'Fica dentro de casa?', veiculo: 'É meio de transporte?',
    escola: 'Se usa na escola?', roupa: 'É roupa ou acessório?', brinquedo: 'É brinquedo?',
    doce: 'É doce?', salgado: 'É salgado?', fruta: 'É fruta?', bebida: 'É bebida?', fastfood: 'É fast food?',
    quente: 'Se come quente?', alcool: 'Tem álcool?',
};
// Etiquetas que o Wikidata sabe dizer. As outras, pra quem veio de lá, ficam como "não sei".
const DO_WIKIDATA = new Set(['real', 'personagem', 'animal', 'objeto', 'comida', 'homem', 'mulher', 'morto', 'velho', 'antes1900',
    'depois1980', 'novo', 'brasileiro', 'americano', 'europeu', 'latino', 'asiatico', 'africano', 'britanico', 'frances', 'italiano',
    'espanhol', 'alemao', 'argentino', 'portugues', 'japones', 'coreano', 'russo', 'futebol', 'tecnico', 'esporte', 'basquete',
    'tenis', 'automobilismo', 'luta', 'musica', 'cantor', 'rapper', 'ator', 'cinema', 'apresentador', 'comediante', 'youtuber',
    'modelo', 'politico', 'escritor', 'jornalista', 'ciencia', 'filosofo', 'artista', 'empresario', 'religioso', 'militar',
    'direito', 'rei']);

const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const semParenteses = (t) => normal(String(t || '').replace(/\(.*?\)/g, ''));

// ---------- Dados aprendidos ----------
let aprendido = { itens: {}, votos: {}, perguntas: {}, proximo: 1, jogos: 0, acertos: 0 };
aprendido = { ...aprendido, ...lerDados('genio', {}) };
const salvar = () => salvarDados('genio', aprendido);

// ---------- Monta a lista de tudo que ele conhece ----------
let ITENS = [];
const PORNOME = new Map();
function carregar() {
    ITENS = [];
    PORNOME.clear();
    const juntar = (nome, tags, peso, wd) => {
        const chave = normal(nome);
        if (!chave) return;
        let it = PORNOME.get(chave);
        if (!it) {
            it = { nome, chave, tags: new Set(), peso: 0, wd };
            PORNOME.set(chave, it);
            const curto = semParenteses(nome);
            if (curto && curto !== chave && !PORNOME.has(curto)) PORNOME.set(curto, it);
            ITENS.push(it);
        }
        for (const t of tags) if (t) it.tags.add(t);
        it.peso = Math.max(it.peso, peso);
        if (!wd) it.wd = false;
    };
    try {
        for (const [nome, tags, peso] of JSON.parse(fs.readFileSync(path.join(__dirname, 'genio-wikidata.json'), 'utf8'))) {
            juntar(nome, tags.split(' '), peso * (tags.includes('brasileiro') ? 1.5 : 1), true);
        }
    } catch (e) { console.error('Gênio: não achei o genio-wikidata.json'); }
    try {
        for (const linha of fs.readFileSync(path.join(__dirname, 'genio-base.txt'), 'utf8').split(/\r?\n/)) {
            if (!linha.trim() || linha.trim().startsWith('#') || !linha.includes('|')) continue;
            const [nome, tags] = linha.split('|');
            juntar(nome.trim(), tags.trim().split(/\s+/), PESO_LISTA, false);
        }
    } catch (e) { console.error('Gênio: não achei o genio-base.txt'); }
    for (const [nome, it] of Object.entries(aprendido.itens)) juntar(nome, it.tags || [], it.peso || 60, false);
}
carregar();

const textoPergunta = (tag) => PERGUNTAS[tag] || (aprendido.perguntas[tag] && aprendido.perguntas[tag].texto);
const todasEtiquetas = () => [...Object.keys(PERGUNTAS), ...Object.keys(aprendido.perguntas)];

// 1 = tem, 0 = não tem, null = não sei
function etiqueta(it, tag) {
    const v = (aprendido.votos[it.chave] || {})[tag] || 0;
    const naBase = it.tags.has(tag);
    const desconhecido = (it.wd && !DO_WIKIDATA.has(tag) && !naBase) || (aprendido.perguntas[tag] && !naBase);
    if (naBase) return v <= -2 ? 0 : 1;
    if (desconhecido) return v >= 1 ? 1 : v <= -1 ? 0 : null;
    return v >= 2 ? 1 : 0;
}

// Quanto cada resposta "combina" com quem tem / não tem a etiqueta
const FATOR = { s: [0.12, 1], n: [1, 0.12], ps: [0.35, 0.85], pn: [0.85, 0.35] };
function pesos(jogo) {
    return ITENS.map((it) => {
        if (jogo.errados.has(it.chave)) return 0;
        let w = it.peso;
        for (const [tag, r] of jogo.respostas) {
            if (!FATOR[r]) continue;
            const e = etiqueta(it, tag);
            w *= e === null ? 0.5 : FATOR[r][e];
        }
        return w;
    });
}

// Primeiro descobre o TIPO da coisa, nessa ordem (até ouvir um "sim")
const CATEGORIAS = ['real', 'personagem', 'animal', 'objeto', 'comida'];
// Perguntas que não fazem sentido depois de certas respostas
const PULAR_SE = [['homem', 's', 'mulher'], ['mulher', 's', 'homem'], ['velho', 'n', 'antes1900'], ['depois1980', 'n', 'novo'],
    ['novo', 's', 'velho'], ['depois1980', 's', 'velho'], ['velho', 's', 'depois1980'], ['cantor', 'n', 'rapper'], ['cantor', 'n', 'funk'],
    ['cantor', 'n', 'sertanejo'], ['futebol', 'n', 'tecnico'], ['brasileiro', 's', 'latino'], ['brasileiro', 's', 'europeu'],
    ['brasileiro', 's', 'americano'], ['brasileiro', 's', 'asiatico'], ['brasileiro', 's', 'africano'], ['europeu', 'n', 'britanico'],
    ['europeu', 'n', 'frances'], ['europeu', 'n', 'italiano'], ['europeu', 'n', 'espanhol'], ['europeu', 'n', 'alemao'], ['europeu', 'n', 'portugues'],
    ['asiatico', 'n', 'japones'], ['asiatico', 'n', 'coreano'], ['latino', 'n', 'argentino'], ['politico', 'n', 'presidente']];
function proximaPergunta(jogo, w) {
    const feitas = new Set(jogo.respostas.map(([t]) => t));
    const resp = Object.fromEntries(jogo.respostas);
    for (const [t, r, pular] of PULAR_SE) if (resp[t] === r || (r === 'n' && resp[t] === 'pn') || (r === 's' && resp[t] === 'ps')) feitas.add(pular);
    if (!CATEGORIAS.some((c) => resp[c] === 's' || resp[c] === 'ps')) {
        const prox = CATEGORIAS.find((c) => !feitas.has(c));
        if (prox) return prox;
    } else for (const c of CATEGORIAS) feitas.add(c);
    // Olha só os 400 mais prováveis (rápido e é onde importa)
    const top = w.map((p, i) => [p, i]).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0]).slice(0, 400);
    let melhor = null;
    let nota = -1;
    for (const tag of todasEtiquetas()) {
        if (feitas.has(tag)) continue;
        let sim = 0, nao = 0;
        for (const [p, i] of top) {
            const e = etiqueta(ITENS[i], tag);
            if (e === 1) sim += p; else if (e === 0) nao += p;
        }
        const n = Math.min(sim, nao);
        if (n > nota) { nota = n; melhor = tag; }
    }
    return nota > 0 ? melhor : null;
}

// ---------- Jogo ----------
const jogos = new Map(); // chat -> jogo
const AJUDA_RESPOSTAS = '_s = sim · n = não · ns = não sei · ps = provavelmente sim · pn = provavelmente não_';

function lerResposta(t) {
    t = normal(t);
    if (['s', 'sim', 'ss', 'yes', 'si'].includes(t)) return 's';
    if (['n', 'nao', 'no', 'nn'].includes(t)) return 'n';
    if (['ns', 'nao sei', 'sei la', 'talvez', 'nsei', 'nao sei dizer'].includes(t)) return 'ns';
    if (['ps', 'provavelmente sim', 'acho que sim', 'acho q sim'].includes(t)) return 'ps';
    if (['pn', 'provavelmente nao', 'acho que nao', 'acho q nao'].includes(t)) return 'pn';
    return null;
}

async function avancar(msg, jogo) {
    const w = pesos(jogo);
    let total = 0, iTop = -1;
    for (let i = 0; i < w.length; i++) { total += w[i]; if (iTop < 0 || w[i] > w[iTop]) iTop = i; }
    const certeza = total > 0 ? w[iTop] / total : 0;
    const n = jogo.respostas.length;
    const pergunta = n >= MAX_PERGUNTAS ? null : proximaPergunta(jogo, w);
    const chutar = iTop >= 0 && total > 0 && (certeza >= 0.8 || (n >= 18 && certeza >= 0.35) || n >= 25 || !pergunta);
    if (chutar && jogo.chutes < MAX_CHUTES) {
        jogo.fase = 'chute';
        jogo.chute = ITENS[iTop].chave;
        jogo.chutes += 1;
        return msg.reply(`🧞✨ Hmm... já sei! Você está pensando em: *${ITENS[iTop].nome}*!\nAcertei? (*s* ou *n*)`);
    }
    if (!pergunta || jogo.chutes >= MAX_CHUTES) return desistir(msg, jogo);
    jogo.fase = 'pergunta';
    jogo.atual = pergunta;
    return msg.reply(`🧞 *Pergunta ${n + 1}:* ${textoPergunta(pergunta)}` + (n === 0 ? `\n${AJUDA_RESPOSTAS}` : ''));
}

function desistir(msg, jogo) {
    jogo.fase = 'quemera';
    return msg.reply('🧞😵 Você me venceu! Desisto...\n\n*Quem era?* Me fala o nome que eu aprendo pra próxima 📝\n_(ou *!godo parar*)_');
}

function votar(chave, respostas) {
    const v = aprendido.votos[chave] = aprendido.votos[chave] || {};
    for (const [tag, r] of respostas) {
        if (r === 's' || r === 'ps') v[tag] = (v[tag] || 0) + 1;
        else if (r === 'n' || r === 'pn') v[tag] = (v[tag] || 0) - 1;
    }
}

async function aprenderNome(msg, jogo, texto) {
    const nome = texto.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (normal(nome).length < 2) return msg.reply('🧞 Me fala o nome direitinho (ou *!godo parar*).');
    const chave = normal(nome);
    let it = PORNOME.get(chave) || PORNOME.get(semParenteses(nome));
    if (it) {
        votar(it.chave, jogo.respostas);
        jogo.ensinarPara = it;
        salvar();
    } else {
        const tags = jogo.respostas.filter(([, r]) => r === 's').map(([t]) => t);
        aprendido.itens[nome] = { tags, peso: 60, por: jogo.pessoa, quando: Date.now() };
        salvar();
        carregar();
        it = PORNOME.get(chave);
        jogo.ensinarPara = it;
    }
    jogo.fase = 'ensinar';
    const outro = jogo.ultimoChute && PORNOME.get(jogo.ultimoChute);
    return msg.reply(`🧞📝 Ahh, *${it.nome}*! Anotado.\n\n` +
        `Agora me ensina uma pergunta de *sim ou não* em que a resposta pra *${it.nome}* seja *SIM*` +
        (outro && outro !== it ? ` (e pra *${outro.nome}* seja não)` : '') + '.\nEx.: _Ele usa óculos?_\n_(ou manda *pular*)_');
}

function aprenderPergunta(msg, jogo, texto) {
    const it = jogo.ensinarPara;
    jogos.delete(jogo.chat);
    if (/^(pular|nao|n|skip)$/i.test(normal(texto))) return msg.reply('🧞 Beleza! Valeu por jogar. Manda *!godo* pra jogar de novo 🪔');
    let p = texto.replace(/\s+/g, ' ').trim().slice(0, 100);
    if (p.length < 6) return msg.reply('🧞 Pergunta muito curta, deixa pra próxima. Valeu por jogar! 🪔');
    if (!p.endsWith('?')) p += '?';
    p = p[0].toUpperCase() + p.slice(1);
    // Se já existe uma pergunta igual, só marca
    const igual = todasEtiquetas().find((t) => normal(textoPergunta(t)) === normal(p));
    const tag = igual || `u${aprendido.proximo++}`;
    if (!igual) aprendido.perguntas[tag] = { texto: p, por: jogo.pessoa, quando: Date.now() };
    const v = aprendido.votos[it.chave] = aprendido.votos[it.chave] || {};
    v[tag] = (v[tag] || 0) + 2;
    if (jogo.ultimoChute && jogo.ultimoChute !== it.chave) {
        const o = aprendido.votos[jogo.ultimoChute] = aprendido.votos[jogo.ultimoChute] || {};
        o[tag] = (o[tag] || 0) - 2;
    }
    salvar();
    return msg.reply(`🧞✨ Aprendi! Agora eu sei que pra *${it.nome}* a resposta de _"${p}"_ é sim.\nFico mais esperto a cada jogo 😎 Manda *!godo* pra jogar de novo!`);
}

function comandosDono(msg, partes) {
    if (!ehDono(msg)) return msg.reply('🧞 Só o dono do bot pode fazer isso.');
    const sub = normal(partes[0]);
    const resto = partes.slice(1).join(' ');
    if (sub === 'apagar') {
        const chave = normal(resto);
        const nomeAprendido = Object.keys(aprendido.itens).find((n) => normal(n) === chave);
        const tinhaVotos = !!aprendido.votos[chave];
        if (!nomeAprendido && !tinhaVotos) return msg.reply('🧞 Não achei nada ensinado com esse nome.');
        if (nomeAprendido) delete aprendido.itens[nomeAprendido];
        delete aprendido.votos[chave];
        salvar(); carregar();
        return msg.reply(`🧞🗑️ Apaguei o que a galera ensinou sobre *${resto}*.`);
    }
    if (sub === 'perguntas') {
        const l = Object.entries(aprendido.perguntas).map(([t, p]) => `*${t}*: ${p.texto}`);
        return msg.reply(l.length ? `🧞 *Perguntas ensinadas pela galera:*\n\n${l.slice(-40).join('\n')}\n\n_Apagar: *!godo apagarpergunta u3*_` : '🧞 Ninguém ensinou pergunta ainda.');
    }
    if (sub === 'apagarpergunta') {
        const tag = normal(resto).replace(/ /g, '');
        if (!aprendido.perguntas[tag]) return msg.reply('🧞 Não achei essa pergunta. Veja com *!godo perguntas*.');
        const texto = aprendido.perguntas[tag].texto;
        delete aprendido.perguntas[tag];
        for (const v of Object.values(aprendido.votos)) delete v[tag];
        salvar();
        return msg.reply(`🧞🗑️ Apaguei a pergunta: _${texto}_`);
    }
    if (sub === 'ensinados') {
        const l = Object.keys(aprendido.itens);
        return msg.reply(l.length ? `🧞 *Coisas ensinadas pela galera (${l.length}):*\n${l.slice(-60).join(', ')}` : '🧞 Ninguém ensinou nada ainda.');
    }
    return null;
}

async function genio(msg) {
    if (msg.fromMe) return false; // as respostas do próprio bot não contam
    const texto = (msg.body || '').trim();
    const chat = msg.from;
    const pessoa = msg.author || msg.from;
    const partes = texto.split(/\s+/);
    const cmd = normal(partes[0]);

    if (texto.startsWith('!') && (cmd === 'godo' || cmd === 'lampada' || cmd === 'genio')) {
        const sub = normal(partes[1]);
        if (['apagar', 'perguntas', 'apagarpergunta', 'ensinados'].includes(sub)) { await comandosDono(msg, partes.slice(1)); return true; }
        if (sub === 'parar' || sub === 'sair') {
            const j = jogos.get(chat);
            if (!j) { await msg.reply('🧞 Não tem jogo rolando.'); return true; }
            if (j.pessoa !== pessoa && !ehDono(msg)) { await msg.reply('🧞 Só quem começou pode parar.'); return true; }
            jogos.delete(chat);
            await msg.reply('🧞💨 O Godo voltou pra lâmpada. Até a próxima!');
            return true;
        }
        const atual = jogos.get(chat);
        if (atual && Date.now() - atual.ultimo < MINUTOS_PARADO * 60000) {
            await msg.reply('🧞 Já tem um jogo rolando aqui. Espera acabar (ou quem começou manda *!godo parar*).');
            return true;
        }
        const jogo = { chat, pessoa, respostas: [], errados: new Set(), chutes: 0, fase: 'pergunta', ultimo: Date.now() };
        jogos.set(chat, jogo);
        aprendido.jogos = (aprendido.jogos || 0) + 1;
        salvar();
        await msg.reply(`🧞🪔 *GODO DA LÂMPADA* 🪔🧞\n\nPensa em qualquer coisa: uma pessoa, um personagem, um bicho, um objeto, uma comida...\n` +
            `Eu vou adivinhar com perguntas de sim ou não! (eu conheço ${ITENS.length.toLocaleString('pt-BR')} coisas e aprendo quando erro)\n` +
            `_Só ${msg.author ? 'quem começou' : 'você'} responde · *!godo parar* pra sair_`);
        await avancar(msg, jogo);
        return true;
    }

    const jogo = jogos.get(chat);
    if (!jogo || jogo.pessoa !== pessoa || texto.startsWith('!')) return false;
    if (Date.now() - jogo.ultimo > MINUTOS_PARADO * 60000) { jogos.delete(chat); return false; }

    if (jogo.fase === 'quemera') { jogo.ultimo = Date.now(); await aprenderNome(msg, jogo, texto); return true; }
    if (jogo.fase === 'ensinar') { await aprenderPergunta(msg, jogo, texto); return true; }

    const r = lerResposta(texto);
    if (!r) return false;
    jogo.ultimo = Date.now();
    if (jogo.fase === 'chute') {
        if (r === 's' || r === 'ps') {
            const it = PORNOME.get(jogo.chute);
            votar(jogo.chute, jogo.respostas); // reforça o que ele já sabia
            aprendido.acertos = (aprendido.acertos || 0) + 1;
            salvar();
            jogos.delete(chat);
            await msg.reply(`🧞🎉 *ACERTEI!* Era *${it.nome}*, em ${jogo.respostas.length} perguntas! O Godo sabe tudo 😎\nManda *!godo* pra jogar de novo.`);
            return true;
        }
        jogo.errados.add(jogo.chute);
        jogo.ultimoChute = jogo.chute;
        if (jogo.chutes >= MAX_CHUTES) { await desistir(msg, jogo); return true; }
        await msg.reply('🧞😤 Errei?! Então vou perguntar mais...');
        await avancar(msg, jogo);
        return true;
    }
    jogo.respostas.push([jogo.atual, r]);
    await avancar(msg, jogo);
    return true;
}

module.exports = { genio };
