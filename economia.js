// ============================================================
//  Jogo de ECONOMIA (dinheiro de mentira, só pra zoeira)
//  !trabalhar  → sempre ganha, mas pouco (a cada 1h)
//  !crime      → ganha bem ou perde dinheiro (a cada 2h)
//  !prostituir → ganha muito ou perde dinheiro (a cada 4h)
//  !blackjack  → aposta o dinheiro no 21 contra a banca
//  !saldo, !ricos, !pix
//  !depositar / !sacar → guarda o dinheiro no banco (lá ninguém rouba)
//  !roubar @pessoa     → tenta roubar a carteira de alguém (a cada 2h)
//  !agiota, !emprestimo, !pagar
//  Cada grupo tem a sua própria economia (o dinheiro de um grupo não vale no outro).
//  Fica salvo em dados/economia.json.
// ============================================================

const { idDe, marcar, sortear, lerDados, salvarDados, ehAdminDoGrupo, comoMensagemDeGrupo } = require('./util');
const { primeiroNome } = require('./humano');
const { ehDono, ehDonoPrincipal } = require('./dono');
const extras = require('./economia-extras');
const cripto = require('./economia-cripto'); // CRIPTO: !cripto, !comprarcripto, !vendercripto (pode apagar)
const gangues = require('./economia-gangues'); // GANGUES: !gangue, !gangues
const luxo = require('./economia-luxo'); // LUXO: !acoes (bolsa), !bens (casa, iate...), !titulo
const pacto = require('./economia-pacto'); // !diabo e !morte: sair da dívida vendendo a alma (pode apagar) // empregos, assaltos, cassino, duelos... (sugestões da galera)

// ---------- Ajustes ----------
const TRABALHOS = {
    // (o salário do !trabalhar depende do EMPREGO: veja economia-extras.js)
    trabalhar: { minutos: 30, chanceDarCerto: 1, ganho: [100, 250], perda: [0, 0] },
    crime: { minutos: 60, chanceDarCerto: 0.6, ganho: [300, 800], perda: [150, 400] },
    prostituir: { minutos: 120, chanceDarCerto: 0.5, ganho: [600, 1500], perda: [250, 600] },
    // #292/#293: contrabando (no lugar de "vender drogas"): arriscado, ganha bem, perde a carga se a Receita pegar
    contrabando: { minutos: 180, chanceDarCerto: 0.45, ganho: [2500, 7000], perda: [1200, 3500] },
    // Bicos: dinheiro pequeno, mais rápido
    mendigar: { minutos: 60, chanceDarCerto: 0.9, ganho: [20, 120], perda: [20, 60] },
    reciclar: { minutos: 90, chanceDarCerto: 0.9, ganho: [40, 160], perda: [30, 80] },
    cantar: { minutos: 90, chanceDarCerto: 0.85, ganho: [80, 350], perda: [20, 80] },
    uber: { minutos: 120, chanceDarCerto: 0.85, ganho: [200, 450], perda: [80, 200] },
    streamar: { minutos: 180, chanceDarCerto: 0.75, ganho: [200, 900], perda: [50, 150] },
    freela: { minutos: 240, chanceDarCerto: 0.8, ganho: [600, 1200], perda: [50, 150] },
};
const APOSTA_MINIMA = 10;
const MINUTOS_BLACKJACK = 3; // depois disso a mão é abandonada (e a aposta, perdida)
const ROUBO = {
    minutos: 0,             // 0 = sem espera (roubo ilimitado)
    chanceDarCerto: 0.5,
    porcentagem: [20, 50],  // leva de 20% a 50% da carteira da vítima
    minimoNaCarteira: 100,  // vítima com menos que isso na carteira não vale a pena
    multa: [150, 400],      // se der errado, paga essa multa PRA VÍTIMA
    madrugada: 0.1,         // 🌙 da meia-noite às 6h: +10% (todo mundo dormindo)
    minutosMesmaVitima: 60, // depois de roubar alguém, espera 1h pra roubar a MESMA pessoa de novo
    minutosVinganca: 10,    // 😡 quem foi roubado tem 10 min pra mandar !vingar
    chanceVinganca: 0.2,    // #274/#276: vingança dá certo só 20% das vezes (de dia ou de madrugada)
};
const ehMadrugada = () => new Date().getHours() < 6;

// ---------- Frases ({v} vira o valor) ----------
const FRASES = {
    trabalhar: {
        certo: [
            'Trabalhou de entregador de iFood debaixo de chuva e ganhou {v} 🛵',
            'Ajudou a vizinha a montar um guarda-roupa e ganhou {v} (e um pedaço de bolo) 🍰',
            'Lavou carros no posto o dia inteiro e faturou {v} 🚗',
            'Vendeu brigadeiro na escola e ganhou {v} 🍫',
            'Foi garçom num casamento e saiu com {v} e o bolso cheio de salgadinho 🥟',
            'Passeou com os cachorros do bairro e ganhou {v} 🐕',
            'Fez um freela de design pro tio e ele pagou {v} (só demorou 3 meses) 🎨',
            'Trabalhou de Papai Noel no shopping e ganhou {v} 🎅',
            'Formatou o PC da tia e ganhou {v} ☕',
            'Deu aula particular de matemática e ganhou {v} 📐',
            'Fez bico de pedreiro no fim de semana e ganhou {v} 🧱',
            'Segurou placa de "COMPRO OURO" no sol e ganhou {v} 🪧',
        ],
    },
    contrabando: {
        certo: [
            'Atravessou a fronteira com 200 relógios "Rolex" falsificados escondidos no estepe. Lucro: {v} ⌚',
            'Trouxe uma carga de videogames sem nota e revendeu tudo na feira. Faturou {v} 🎮',
            'Contrabandeou 500 capinhas de celular do Paraguai e vendeu no centro. Lucro: {v} 📱',
            'Escondeu caixas de perfume importado no fundo falso do caminhão. A Receita nem desconfiou: {v} 🧴',
            'Trouxe tênis "originais" de uma marca que ninguém conhece e vendeu como edição limitada. Faturou {v} 👟',
            'Desembarcou um container de eletrônicos no porto de madrugada. Lucro: {v} 📦',
            'Vendeu caixas de som "da marca" que tocavam só uma música. Ninguém reclamou: {v} 🔊',
        ],
        errado: [
            'A Receita Federal abriu o porta-malas e achou os relógios falsos. Perdeu a carga e pagou {v} de multa 🚨',
            'O cachorro farejador da alfândega latiu pro seu estepe. Prejuízo: {v} 🐕',
            'O caminhão quebrou no meio da estrada e a polícia rodoviária parou pra "ajudar". Perdeu {v} 🚓',
            'Seu fornecedor te passou a perna e mandou caixas cheias de pedra. Prejuízo: {v} 🪨',
            'Postou foto com a carga no story e a Receita viu antes dos seus clientes. Multa de {v} 📸',
        ],
    },
    crime: {
        certo: [
            'Trouxe 300 perfumes do Paraguai sem passar na alfândega. Lucro: {v} 🧴',
            'Vendeu iPhone "da China" como original. Faturou {v} 📱',
            'Hackeou a conta do vizinho e transferiu {v} pra você 💻',
            'Roubou o cofrinho da sua avó e achou {v}. Que feio 🐷',
            'Vendeu uma "Ferrari" que era um Uno pintado de vermelho. Lucro: {v} 🏎️',
            'Fez rifa de um iPhone que não existe e arrecadou {v} 📱',
            'Contrabandeou figurinhas da Copa e lucrou {v} ⚽',
            'Clonou o cartão do Godobertho. Ele nem percebeu: {v} 💳',
            'Assaltou a cantina e revendeu as coxinhas. Lucro: {v} 🥟',
            'Vendeu curso de "como ficar rico" e ganhou {v} dos trouxas 📚',
        ],
        errado: [
            'A Receita Federal pegou sua carga do Paraguai. Prejuízo de {v} 🛃',
            'Tentou roubar um banco mas esqueceu a máscara. Fiança: {v} 🚔',
            'A polícia te pegou pulando o muro. Multa de {v} 👮',
            'Tentou dar golpe numa velhinha, mas ela era faixa preta. Hospital: {v} 🥋',
            'Seu comparsa te dedurou e fugiu com {v} seu 🐀',
            'Tentou hackear a NASA e quem foi hackeado foi você. Perdeu {v} 🛰️',
            'Assaltou uma loja de R$ 1,99 e gastou {v} de gasolina na fuga ⛽',
            'Caiu no próprio golpe do pix. Perdeu {v} 🤡',
            'O cachorro do vizinho te pegou. Calça nova e vacina: {v} 🐶',
        ],
    },
    prostituir: {
        certo: [
            'Ficou na esquina fazendo charme e um coroa do Corolla pagou {v} só pra desabafar sobre a ex 🚗',
            'Vendeu foto do pé na internet e faturou {v} 🦶',
            'Fez striptease na festa da firma e jogaram {v} em notas de 2 💃',
            'Um cliente misterioso pagou {v} só pra você ouvir ele reclamar do chefe por 3 horas 🎧',
            'Fez dancinha no TikTok e um gringo mandou {v} de pix 🕺',
            'Foi acompanhante de luxo num casamento de rico e ainda levou docinho pra casa. Ganhou {v} 💍',
            'Fingiu ser namorado(a) de alguém no almoço de família. Cachê: {v} 🍗',
            'Fez live de madrugada e os fãs mandaram {v} 📹',
        ],
        errado: [
            'O cliente era fiscal da prefeitura. Multa de {v} 📋',
            'Gastou {v} em roupa nova e maquiagem e ninguém apareceu 💄',
            'Levou calote: o cliente disse que ia fazer o pix e sumiu. Prejuízo de {v} 🏃',
            'O cliente era seu tio. Pagou {v} pra ele não contar pra família 😳',
            'Caiu do salto, torceu o pé e gastou {v} no hospital 👠',
            'A polícia chegou e você pagou {v} de fiança 🚓',
            'Te pagaram com nota de 3 reais falsa. Prejuízo de {v} 💸',
            'Pegou chuva na esquina, ficou gripado(a) e gastou {v} na farmácia 🤧',
        ],
    },
    // ---------- Bicos (dinheiro pequeno, mais rápido) ----------
    mendigar: {
        certo: [
            'Ficou no semáforo com uma plaquinha "AJUDA PRO PS5" e juntou {v} 🪧',
            'Uma senhora ficou com dó e te deu {v} e um pão de queijo 🧀',
            'Tocou pandeiro na porta da igreja e ganhou {v} 🥁',
            'Pediu "um real pra inteirar a passagem" o dia todo e juntou {v} 🚌',
            'Um gringo achou que você era artista de rua e deu {v} 📸',
            'Achou {v} no chão do shopping. Deus é bom 🙏',
        ],
        errado: [
            'O rapa da prefeitura levou sua plaquinha e seu banquinho. Prejuízo de {v} 🚐',
            'Um mendigo mais forte disse que aquele ponto era dele. Você pagou {v} de "aluguel" 🥊',
            'Um pombo roubou seu sanduíche e você teve que comprar outro: {v} 🐦',
        ],
    },
    reciclar: {
        certo: [
            'Catou latinha depois do show e vendeu por {v} 🥫',
            'Juntou papelão do mercado inteiro e faturou {v} 📦',
            'Desmontou um micro-ondas do lixo e vendeu o cobre por {v} 🔌',
            'Achou um carrinho de supermercado cheio de garrafas. Lucro: {v} 🛒',
            'Reciclou os boletos que nunca vai pagar e ainda ganhou {v} ♻️',
        ],
        errado: [
            'Cortou a mão numa lata e gastou {v} na farmácia 🩹',
            'O ferro-velho te pagou com nota falsa. Prejuízo de {v} 💸',
            'O carrinho de supermercado tinha dono. Pagou {v} pro segurança te soltar 👮',
        ],
    },
    cantar: {
        certo: [
            'Cantou Marília Mendonça no metrô e o vagão inteiro chorou. Ganhou {v} 🎤',
            'Fez cover de sertanejo no bar e o dono pagou {v} 🤠',
            'Cantou parabéns num aniversário de desconhecido e ganhou {v} 🎂',
            'Fez um pagode na praça e choveu moeda: {v} 🪘',
            'Cantou no karaokê e um produtor te deu {v} (diz que vai te ligar) 📞',
        ],
        errado: [
            'Desafinou tanto que jogaram tomate. Lavanderia: {v} 🍅',
            'O vizinho chamou a polícia pelo barulho. Multa de {v} 🚓',
            'Quebrou a corda do violão no meio do show. Conserto: {v} 🎸',
        ],
    },
    uber: {
        certo: [
            'Fez corrida até o aeroporto e o passageiro deu gorjeta. Faturou {v} ✈️',
            'Levou uma noiva atrasada pro casamento e ganhou {v} 💒',
            'Fez 12 corridas no dia de chuva com tarifa dinâmica: {v} 🌧️',
            'Levou um famoso que pagou {v} pra você não contar pra ninguém 🤫',
            'Rodou a madrugada inteira e fez {v} 🌙',
        ],
        errado: [
            'O passageiro vomitou no banco. Limpeza: {v} 🤮',
            'Tomou multa por parar em fila dupla: {v} 🚨',
            'Furou o pneu num buraco da prefeitura. Borracharia: {v} 🛞',
        ],
    },
    freela: {
        certo: [
            'Fez um site pra padaria do bairro e cobrou {v} 💻',
            'Editou o vídeo de casamento da prima e recebeu {v} 🎬',
            'Fez a logo de uma hamburgueria e ganhou {v} 🍔',
            'Consertou a planilha do escritório do tio e ganhou {v} 📊',
            'Traduziu um manual de geladeira do coreano e ganhou {v} 🇰🇷',
        ],
        errado: [
            'O cliente pediu "só mais uma alteração" 47 vezes e sumiu sem pagar. Você ainda gastou {v} de internet 📶',
            'Seu PC queimou no meio do projeto. Conserto: {v} 🔥',
            'O cliente pagou com "divulgação". Você gastou {v} de café ☕',
        ],
    },
    streamar: {
        certo: [
            'Fez live de 8 horas jogando Minecraft e os subs renderam {v} 🎮',
            'Um viewer mandou {v} de doação pra você falar o nome dele com voz de pato 🦆',
            'Seu clipe chorando no jogo de terror viralizou. Ganhou {v} 😭',
            'Fez maratona de Pokémon e a chat mandou {v} ⚡',
            'Recebeu uma raid gigante e ganhou {v} em subs 🚀',
        ],
        errado: [
            'Ficou 5 horas ao vivo pra 2 pessoas (sua mãe e um bot). Gastou {v} de luz 💡',
            'Tomou ban da plataforma por música com direito autoral. Recurso: {v} 🚫',
            'O microfone queimou ao vivo. Novo microfone: {v} 🎙️',
        ],
    },
};

// ---------- Dados ----------
const dados = lerDados('economia', { grupos: {} });
const salvar = () => salvarDados('economia', dados);

function conta(grupoId, pessoa, msg) {
    if (!dados.grupos[grupoId]) dados.grupos[grupoId] = {};
    const g = dados.grupos[grupoId];
    if (!g[pessoa]) g[pessoa] = { nome: null, saldo: 0, ultimo: {} };
    if (g[pessoa].banco === undefined) g[pessoa].banco = 0; // contas antigas não tinham banco
    if (msg) g[pessoa].nome = primeiroNome(msg) || g[pessoa].nome;
    extras.reembolsarItens(g[pessoa]); // itens que saíram do jogo viram dinheiro de volta
    return g[pessoa];
}

// "saldo" = carteira (dá pra roubar) · "banco" = guardado (ninguém rouba)
const total = (c) => c.saldo + (c.banco || 0);

// Tira dinheiro: primeiro da carteira, depois do banco. Se não der, a carteira fica negativa (dívida).
function tirar(c, valor) {
    const daCarteira = Math.min(Math.max(c.saldo, 0), valor);
    c.saldo -= daCarteira;
    let falta = valor - daCarteira;
    const doBanco = Math.min(c.banco || 0, falta);
    c.banco -= doBanco;
    falta -= doBanco;
    c.saldo -= falta;
}

const dinheiro = (v) => `💵 ${v < 0 ? '-' : ''}R$ ${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`;
const entre = ([min, max]) => min + Math.floor(Math.random() * (max - min + 1));

function tempoTexto(ms) {
    const min = Math.ceil(ms / 60000);
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const resto = min % 60;
    return resto ? `${h}h${String(resto).padStart(2, '0')}` : `${h}h`;
}

// ---------- Agiota ----------
// Empresta na hora, mas cobra 50% de juros e dá 24h pra pagar.
// Se não pagar a tempo, ele vem cobrar... e aí é sorteio: ou te mata, ou quebra suas pernas, ou leva tudo.
const AGIOTA = { maximo: 5000, minimo: 100, juros: 0.5, horasParaPagar: 24 };

const CASTIGOS = [
    {
        chance: 0.3,
        aplicar: (c, divida) => {
            c.saldo = 0;
            c.banco = 0;
            c.bloqueadoAte = Date.now() + 6 * 3600000 * extras.fatorHospital(c);
            c.motivoBloqueio = '💀 Você está *morto*';
            return `💀 *O AGIOTA TE MATOU.*\nVocê não pagou os ${dinheiro(divida)} e ele resolveu do jeito dele.\n` +
                'Perdeu *todo o dinheiro* (até o do banco) e fica no cemitério por *6 horas* (sem trabalhar, sem crime, sem apostar).\n_Pelo menos a dívida morreu junto._ ⚰️';
        },
    },
    {
        chance: 0.4,
        aplicar: (c, divida) => {
            const cobrado = Math.round(divida * 1.5);
            tirar(c, cobrado); // o agiota pega até do banco
            c.bloqueadoAte = Date.now() + 3 * 3600000 * extras.fatorHospital(c);
            c.motivoBloqueio = '🦽 Você está no *hospital* com as pernas quebradas';
            return `🦵💥 *O AGIOTA QUEBROU SUAS PERNAS!*\nE ainda arrancou ${dinheiro(cobrado)} da sua conta (a dívida + 50% de "taxa de visita").\n` +
                'Fica *3 horas* no hospital sem poder trabalhar. 🏥';
        },
    },
    {
        chance: 0.3,
        aplicar: (c, divida) => {
            const cobrado = divida * 2;
            tirar(c, cobrado);
            return `🚚 *O AGIOTA LEVOU TUDO!*\nSeu sofá, sua TV, seu videogame e até a sua cueca.\nCobrou o *DOBRO*: ${dinheiro(cobrado)} 😭`;
        },
    },
];

// Confere se a dívida venceu. Se venceu, aplica o castigo e devolve o texto (senão, null).
function cobrarSeVenceu(c) {
    if (!c.divida || Date.now() < c.divida.vence) return null;
    const divida = c.divida.valor;
    delete c.divida;
    if (c.seguro) {
        delete c.seguro;
        tirar(c, divida);
        salvar();
        return `🛡️ *O SEGURO TE SALVOU!*\nO agiota veio com tudo, mas a seguradora negociou: você só pagou os ${dinheiro(divida)} que devia, sem castigo.\n_(o seguro acabou; compre outro no *!mercado*)_`;
    }
    extras.caloteou(c); // calote: o limite com o agiota volta pro início
    let sorteio = Math.random();
    const castigo = CASTIGOS.find((x) => (sorteio -= x.chance) < 0) || CASTIGOS[CASTIGOS.length - 1];
    const texto = castigo.aplicar(c, divida);
    salvar();
    return texto;
}

// Morto ou no hospital? Devolve o aviso (ou null se está livre)
function bloqueio(c) {
    if (!c.bloqueadoAte || Date.now() >= c.bloqueadoAte) return null;
    if (c.condenado) return c.motivoBloqueio; // morto pro Diabo: não tem "volta daqui a..."
    return `${c.motivoBloqueio}. Volta daqui a *${tempoTexto(c.bloqueadoAte - Date.now())}*.`;
}

function agiota(msg, pessoa) {
    const c = conta(msg.from, pessoa, msg);
    const situacao = c.divida
        ? `📒 Você me deve ${dinheiro(c.divida.valor)}. Prazo: *${tempoTexto(c.divida.vence - Date.now())}*. Paga com *!pagar*`
        : '📒 Você não me deve nada... ainda. 😏';
    return msg.reply(
        '🕴️ *AGIOTA DO GRUPO*\n\n' +
        `"Precisa de dinheiro? Eu empresto até ${dinheiro(extras.limiteDe(c))}. Juros de *${AGIOTA.juros * 100}%* e você tem *${AGIOTA.horasParaPagar}h* pra pagar.\n` +
        'Se não pagar... a gente conversa. Do meu jeito." 🔪\n\n' +
        '💰 *!emprestimo 1000* pega dinheiro\n💸 *!pagar* paga tudo (ou *!pagar 500* paga uma parte)\n' +
        '🤝 *!negociar* +12h de prazo (a dívida sobe 20%, só 1 vez)\n🔨 *!servico* trabalha pro agiota e abate a dívida (a cada 2h)\n' +
        '📈 _Pagando em dia, seu limite aumenta (até R$ 50 mil)!_\n\n' +
        '⚠️ _Se o prazo acabar: ele pode te MATAR, quebrar suas pernas ou levar o dobro!_\n\n' +
        situacao,
    );
}

function emprestimo(msg, pessoa, valorTexto) {
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    if (c.divida) return msg.reply(`🕴️ "Tá de brincadeira? Você ainda me deve ${dinheiro(c.divida.valor)}! Paga primeiro." 🔪\nPrazo: *${tempoTexto(c.divida.vence - Date.now())}*`);
    const valor = parseInt(valorTexto, 10);
    const limite = extras.limiteDe(c);
    if (!valor) return msg.reply(`🕴️ Quanto você quer? Ex.: *!emprestimo 1000* (de ${dinheiro(AGIOTA.minimo)} até ${dinheiro(limite)})`);
    if (valor < AGIOTA.minimo || valor > limite) return msg.reply(`🕴️ "Pra você eu só empresto de ${dinheiro(AGIOTA.minimo)} até ${dinheiro(limite)}, parceiro. Paga em dia que eu confio mais."`);
    const devolver = Math.round(valor * (1 + AGIOTA.juros));
    c.saldo += valor;
    c.divida = { valor: devolver, vence: Date.now() + AGIOTA.horasParaPagar * 3600000 };
    salvar();
    return msg.reply(
        `🕴️ "Tá aqui ${dinheiro(valor)}. Você me devolve *${dinheiro(devolver)}* em *${AGIOTA.horasParaPagar}h*.\n` +
        'Sei onde você mora." 🔪\n\n' +
        `Saldo: ${dinheiro(c.saldo)}\n_Paga com *!pagar*_`,
    );
}

function pagar(msg, pessoa, valorTexto) {
    const c = conta(msg.from, pessoa, msg);
    if (!c.divida) return msg.reply('🕴️ "Você não me deve nada. Mas se precisar... *!emprestimo*" 😏');
    const quer = parseInt(valorTexto, 10) || c.divida.valor;
    const valor = Math.min(quer, c.divida.valor);
    if (total(c) < valor) return msg.reply(`💸 Você só tem ${dinheiro(Math.max(total(c), 0))} (carteira + banco). Paga uma parte com *!pagar ${Math.max(total(c), 0)}* ou vai trabalhar!\nDívida: ${dinheiro(c.divida.valor)} · prazo *${tempoTexto(c.divida.vence - Date.now())}*`);
    tirar(c, valor); // carteira primeiro, depois banco
    c.divida.valor -= valor;
    const quitou = c.divida.valor <= 0;
    const emDia = quitou && Date.now() < c.divida.vence;
    if (quitou) delete c.divida;
    const credito = emDia ? extras.pagouEmDia(c) : '';
    salvar();
    return msg.reply(quitou
        ? `🤝 "Pagou tudo. Gosto de gente honesta." 🕴️\nSaldo: ${dinheiro(c.saldo)}${credito}`
        : `🕴️ "Pagou ${dinheiro(valor)}. Ainda falta *${dinheiro(c.divida.valor)}*, e o relógio tá correndo..." ⏳\nSaldo: ${dinheiro(c.saldo)}`);
}

// ---------- Trabalhar / crime / prostituir ----------
function trabalho(msg, pessoa, tipo) {
    const t = TRABALHOS[tipo];
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const falta = t.minutos * extras.fatorEspera(c, tipo) * 60000 - (Date.now() - (c.ultimo[tipo] || 0));
    if (falta > 0) {
        return msg.reply(`⏳ Calma! Você só pode usar *!${tipo}* de novo daqui a *${tempoTexto(falta)}*.`);
    }
    c.ultimo[tipo] = Date.now();
    const deuCerto = Math.random() < t.chanceDarCerto + extras.bonusChance(c, tipo);
    const faixa = tipo === 'trabalhar' ? extras.salario(c) : t.ganho;
    const valor = deuCerto ? Math.round(entre(faixa) * extras.multGanho(c, tipo)) : Math.round(entre(t.perda) * extras.fatorMulta(c));
    let leao = '';
    if (deuCerto) leao = extras.ganhar(c, valor); // já desconta o imposto de quem é rico
    else tirar(c, valor); // carteira primeiro, depois banco; se não tiver, fica devendo
    const subiu = extras.ganharXp(c, extras.XP[tipo] || 1);
    const promocao = tipo === 'trabalhar' && deuCerto ? extras.contarTrabalho(c) : '';
    const missao = extras.anotarMissao(msg.from, pessoa, tipo, deuCerto, valor);
    salvar();
    const frase = sortear(FRASES[tipo][deuCerto ? 'certo' : 'errado']).replace('{v}', dinheiro(valor));
    return msg.reply(
        `${deuCerto ? '✅' : '❌'} ${frase}${leao}\n\n` +
        `Carteira: ${dinheiro(c.saldo)}${c.saldo < 0 ? ' _(tá devendo!)_' : ''}` +
        (deuCerto && c.saldo >= 500 ? '\n_Dica: *!depositar tudo* pra ninguém te roubar_ 🏦' : '') + subiu + promocao + missao,
    );
}

// #242: "!trabalhartudo" faz todos os trabalhos liberados de uma vez, numa mensagem só
// ("!trabalhartudo seguro" pula os arriscados: crime, prostituir e contrabando)
const ARRISCADOS = ['crime', 'prostituir', 'contrabando'];
// 🎄 !presente: 1 por dia por pessoa (vale em um grupo só por dia), de 24 a 26/12. No dia 25 vem em dobro.
function presenteDeNatal(msg, pessoa) {
    if (!require('./util').ehNatal()) return msg.reply('🎄 O *!presente* só existe no Natal (24 a 26 de dezembro). Volta ano que vem! 🎅');
    const hojeBr = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    dados.natalPresentes = dados.natalPresentes || {};
    if (dados.natalPresentes[pessoa] === hojeBr) return msg.reply('🎁 Você já abriu seu presente de hoje! Volta amanhã que o Noel deixa outro. 🎅');
    const c = conta(msg.from, pessoa, msg);
    dados.natalPresentes[pessoa] = hojeBr;
    const dia25 = hojeBr.endsWith('-12-25');
    const mult = dia25 ? 2 : 1;
    const r = Math.random();
    let texto;
    if (r < 0.1) {
        const v = 300 * mult; c.saldo += v;
        texto = `🪨 *CARVÃO!* O Noel achou que você não se comportou esse ano kkkkk\n_(mas ele ficou com dó e deixou ${dinheiro(v)} junto)_`;
    } else if (r < 0.3) {
        const itens = [['energetico', '⚡ Energético'], ['kit', '🩹 Kit médico'], ['habeas', '🗝️ Habeas corpus'], ['mascara', '🎭 Máscara']];
        const [id, nome] = itens[Math.floor(Math.random() * itens.length)];
        c.itens = c.itens || {}; c.itens[id] = (c.itens[id] || 0) + mult;
        const v = 1000 * mult; c.saldo += v;
        texto = `🎁 ${mult}x *${nome}* + ${dinheiro(v)}`;
    } else if (r < 0.97) {
        const v = (20000 + Math.floor(Math.random() * 20001)) * mult; c.saldo += v; // 20 a 40 mil
        texto = `🎁 ${dinheiro(v)} na carteira!`;
    } else {
        const v = 200000 * mult; c.saldo += v; // presentão raro (3%)
        texto = `🎅🎅🎅 *PRESENTÃO DO NOEL!* ${dinheiro(v)}!!!`;
    }
    let poke = '';
    try { const t = require('./pokemon').presentePokemon(pessoa, msg); if (t) poke = `\n🎮 No Pokémon: ${t}`; } catch (e) { console.error('Presente Pokémon:', e.message); }
    salvar();
    return msg.reply(`🎄 *PRESENTE DE NATAL${dia25 ? ' (DIA 25: EM DOBRO!)' : ''}* 🎄\n\n${texto}${poke}\n\n_Amanhã tem outro: *!presente*_`);
}

function trabalharTudo(msg, pessoa, opcao) {
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const seguro = /^(seguro|safe|sem\s*risco)$/i.test(opcao || '');
    const feitos = [];
    const esperando = [];
    let saldoDoDia = 0;
    let extrasTexto = '';
    for (const [tipo, t] of Object.entries(TRABALHOS)) {
        if (seguro && ARRISCADOS.includes(tipo)) continue;
        const falta = t.minutos * extras.fatorEspera(c, tipo) * 60000 - (Date.now() - (c.ultimo[tipo] || 0));
        if (falta > 0) { esperando.push(`!${tipo} (${tempoTexto(falta)})`); continue; }
        c.ultimo[tipo] = Date.now();
        const deuCerto = Math.random() < t.chanceDarCerto + extras.bonusChance(c, tipo);
        const faixa = tipo === 'trabalhar' ? extras.salario(c) : t.ganho;
        const valor = deuCerto ? Math.round(entre(faixa) * extras.multGanho(c, tipo)) : Math.round(entre(t.perda) * extras.fatorMulta(c));
        const antes = c.saldo;
        if (deuCerto) extras.ganhar(c, valor); // Leão/Diabo já descontados aqui
        else tirar(c, valor);
        const mudou = deuCerto ? c.saldo - antes : -valor;
        saldoDoDia += mudou;
        feitos.push(`${deuCerto ? '✅' : '❌'} !${tipo}: ${mudou >= 0 ? '+' : '-'}${dinheiro(Math.abs(mudou))}`);
        extrasTexto += extras.ganharXp(c, extras.XP[tipo] || 1);
        if (tipo === 'trabalhar' && deuCerto) extrasTexto += extras.contarTrabalho(c);
        extrasTexto += extras.anotarMissao(msg.from, pessoa, tipo, deuCerto, valor);
    }
    if (!feitos.length) {
        return msg.reply(`⏳ Nada liberado ainda!\n${esperando.map((e) => '• ' + e).join('\n')}`);
    }
    salvar();
    return msg.reply(
        `💼 *TRABALHOU EM TUDO!*${seguro ? ' _(modo seguro)_' : ''}\n\n${feitos.join('\n')}\n\n` +
        `${saldoDoDia >= 0 ? '📈' : '📉'} Total: *${saldoDoDia >= 0 ? '+' : '-'}${dinheiro(Math.abs(saldoDoDia))}*\n` +
        `👛 Carteira: ${dinheiro(c.saldo)}${c.saldo < 0 ? ' _(tá devendo!)_' : ''}` +
        (esperando.length ? `\n\n⏳ Ainda esperando: ${esperando.join(', ')}` : '') +
        (!seguro ? '\n_Quer pular crime, prostituir e contrabando? *!trabalhartudo seguro*_' : '') +
        (c.saldo >= 500 ? '\n_Dica: *!depositar tudo* pra ninguém te roubar_ 🏦' : '') + extrasTexto,
    );
}

// ---------- Saldo, ranking e pix ----------
function saldo(msg, pessoa, outro) {
    const alvo = outro || pessoa;
    const c = conta(msg.from, alvo, outro ? null : msg);
    const linhaLuxo = luxo.linhaSaldo(c); // antes de tudo: já paga dividendos e renda dos bens no banco
    const lista = Object.entries(dados.grupos[msg.from]).sort((a, b) => patrimonio(b[1]) - patrimonio(a[1]));
    const posicao = lista.findIndex(([id]) => id === alvo) + 1;
    const quem = outro ? marcar(alvo) : (c.nome || 'você');
    const esperas = ROUBO.minutos > 0 ? { ...TRABALHOS, roubar: ROUBO } : { ...TRABALHOS };
    if (c.onlyfans) esperas.postar = { minutos: 120 }; // OnlyFans: só aparece pra quem já tem perfil
    const liberados = [];
    const esperando = [];
    for (const [tipo, t] of Object.entries(esperas)) {
        const falta = t.minutos * extras.fatorEspera(c, tipo) * 60000 - (Date.now() - (c.ultimo[tipo] || 0));
        if (falta > 0) esperando.push(`!${tipo} (${tempoTexto(falta)})`);
        else liberados.push(`!${tipo}`);
    }
    // #198: quanto falta pro próximo energético (1 a cada 24h; antes disso = infarto)
    const faltaEnergetico = (c.ultimoEnergetico || 0) + 24 * 3600000 - Date.now();
    if (faltaEnergetico > 0) esperando.push(`⚡energético (${tempoTexto(faltaEnergetico)})`);
    else if ((c.itens || {}).energetico) liberados.push('⚡energético');
    const espera = [];
    if (liberados.length) espera.push(`✅ Liberado: ${liberados.join(', ')}`);
    if (esperando.length) espera.push(`⏳ Esperando: ${esperando.join(', ')}`);
    return msg.reply(
        `🏦 *Conta de ${quem}*${cargoDe(c) ? ` · ${cargoDe(c).emoji} ${cargoDe(c).nome}` : ''}${luxo.tituloTexto(c) ? ` · ${luxo.tituloTexto(c)}` : ''}\n\n` +
        `👛 Carteira: ${dinheiro(c.saldo)}\n` +
        `🏦 Banco: ${dinheiro(c.banco)}\n` +
        `💰 Total: ${dinheiro(total(c))}${linhaLuxo}\n` +
        `🏆 Posição no grupo: *${posicao}º* de ${lista.length}\n` +
        (outro ? '' : extras.linhaAssaltos(c).slice(1) + '\n') +
        extras.linhaPerfil(c) +
        (c.divida ? `\n🕴️ Deve ao agiota: ${dinheiro(c.divida.valor)} (prazo: *${tempoTexto(c.divida.vence - Date.now())}*)` : '') +
        (bloqueio(c) ? `\n${bloqueio(c)}` : '') +
        (c.colete || c.seguro ? `\n${c.colete ? `🦺 Coletes: ${c.colete}  ` : ''}${c.seguro ? '🛡️ Com seguro de vida' : ''}` : '') +
        (outro ? '' : `\n\n${espera.join('\n')}`),
        undefined, outro ? { mentions: [alvo] } : undefined,
    );
}

const patrimonio = (c) => total(c) + luxo.patrimonioExtra(c); // dinheiro + ações + bens
function ricos(msg) {
    const lista = Object.values(dados.grupos[msg.from] || {}).sort((a, b) => patrimonio(b) - patrimonio(a)).slice(0, 10);
    if (lista.length === 0) return msg.reply('🏦 Ninguém tem dinheiro aqui ainda! Comecem com *!trabalhar*');
    const medalhas = ['🥇', '🥈', '🥉'];
    const linhas = lista.map((c, i) => `${medalhas[i] || `${i + 1}.`} ${comCargo(c, c.nome || 'Alguém')}: ${dinheiro(patrimonio(c))}`);
    return msg.reply(`💰 *MAIS RICOS DO GRUPO*\n\n${linhas.join('\n')}`);
}

// ---------- Banco ----------
// Quanto a pessoa quer: um número, ou "tudo"
function lerValor(texto, maximo) {
    if (/^(tudo|all|todo)$/i.test(texto || '')) return Math.max(maximo, 0);
    return parseInt(texto, 10) || 0;
}

function depositar(msg, pessoa, valorTexto) {
    const c = conta(msg.from, pessoa, msg);
    const valor = lerValor(valorTexto, c.saldo);
    if (!valorTexto) return msg.reply('🏦 Use assim: *!depositar 500* ou *!depositar tudo*\n_No banco ninguém consegue te roubar!_');
    if (valor <= 0) return msg.reply('🏦 Sua carteira está vazia!');
    if (valor > c.saldo) return msg.reply(`🏦 Você só tem ${dinheiro(c.saldo)} na carteira.`);
    c.saldo -= valor;
    c.banco += valor;
    salvar();
    return msg.reply(`🏦 Depositou ${dinheiro(valor)}! Agora tá seguro 🔒\n👛 Carteira: ${dinheiro(c.saldo)}\n🏦 Banco: ${dinheiro(c.banco)}`);
}

function sacar(msg, pessoa, valorTexto) {
    const c = conta(msg.from, pessoa, msg);
    const valor = lerValor(valorTexto, c.banco);
    if (!valorTexto) return msg.reply('🏦 Use assim: *!sacar 500* ou *!sacar tudo*');
    if (valor <= 0) return msg.reply('🏦 Você não tem nada no banco!');
    if (valor > c.banco) return msg.reply(`🏦 Você só tem ${dinheiro(c.banco)} no banco.`);
    c.banco -= valor;
    c.saldo += valor;
    salvar();
    return msg.reply(`🏧 Sacou ${dinheiro(valor)}! Cuidado com os ladrões 👀\n👛 Carteira: ${dinheiro(c.saldo)}\n🏦 Banco: ${dinheiro(c.banco)}`);
}

// ---------- Roubar ----------
const FRASES_ROUBO = {
    certo: [
        'Você bateu a carteira de {alvo} no ônibus e levou {v}! 🚌',
        'Enquanto {alvo} dormia, você pegou {v} do bolso da calça 😴',
        'Você distraiu {alvo} com um "olha um avião!" e levou {v} ✈️',
        'Você trocou a carteira de {alvo} por uma de papelão. Lucro: {v} 📦',
        'Você hackeou o celular de {alvo} e fez um pix de {v} pra você 📱',
    ],
    errado: [
        '{alvo} te pegou no flagra! Você teve que pagar {v} pra não apanhar 🥊',
        'Você tropeçou na hora da fuga e {alvo} te alcançou. Pagou {v} de indenização 🤕',
        'A carteira de {alvo} tinha alarme! Você pagou {v} de multa pra ele(a) 🚨',
        '{alvo} sabia jiu-jitsu. Você pagou {v} de "taxa de sobrevivência" 🥋',
        'Você tentou roubar {alvo}, mas era uma pegadinha do Godobertho. Pagou {v} 🤡',
    ],
};

function roubar(msg, pessoa, alvo) {
    if (!alvo) return msg.reply('🦹 Use assim: *!roubar @pessoa*\n_Só dá pra roubar o que está na CARTEIRA (o banco é seguro)._');
    if (alvo === pessoa) return msg.reply('🦹 Roubar você mesmo? Kkkkk');
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const falta = ROUBO.minutos * 60000 - (Date.now() - (c.ultimo.roubar || 0));
    if (ROUBO.minutos > 0 && falta > 0) return msg.reply(`⏳ A polícia tá de olho em você! Pode roubar de novo daqui a *${tempoTexto(falta)}*.`);
    const v = conta(msg.from, alvo);
    const nomeAlvo = v.nome || marcar(alvo);
    c.roubados = c.roubados || {};
    for (const [id, t] of Object.entries(c.roubados)) if (Date.now() - t > ROUBO.minutosMesmaVitima * 60000) delete c.roubados[id]; // limpa os antigos
    const faltaMesma = ROUBO.minutosMesmaVitima * 60000 - (Date.now() - (c.roubados[alvo] || 0));
    if (faltaMesma > 0) return msg.reply(`🦹 Você acabou de roubar ${nomeAlvo}! Deixa a pessoa respirar 😅 Pode roubar ela de novo em *${tempoTexto(faltaMesma)}*.`);
    if (v.saldo < ROUBO.minimoNaCarteira) {
        return msg.reply(`🦹 ${nomeAlvo} tá com a carteira vazia (${dinheiro(Math.max(v.saldo, 0))})! Deve ter guardado tudo no banco 🏦`);
    }
    c.ultimo.roubar = Date.now();
    const [protecaoChance, protecaoValor] = extras.protecaoRoubo(v);
    const peDeCabra = extras.usarPeDeCabra(c); // 🔧 +15% (gasta 1)
    const madrugada = ehMadrugada() ? ROUBO.madrugada : 0;
    c.roubados[alvo] = Date.now(); // conta a tentativa (dando certo ou não)
    const deuCerto = Math.random() < ROUBO.chanceDarCerto + extras.bonusChance(c, 'roubar') + peDeCabra + madrugada - protecaoChance;
    if (deuCerto && (v.colete || 0) > 0) {
        v.colete -= 1;
        salvar();
        return msg.reply(`🦺 Você tentou roubar ${marcar(alvo)}, mas ele(a) estava de *COLETE*! Não levou nada 😂\n_(o colete quebrou; sobraram ${v.colete})_`, undefined, { mentions: [alvo] });
    }
    let valor;
    if (deuCerto) {
        valor = Math.round(v.saldo * entre(ROUBO.porcentagem) / 100 * (1 - protecaoValor));
        v.saldo -= valor;
        c.saldo += valor;
        v.vinganca = { ladrao: pessoa, valor, ate: Date.now() + ROUBO.minutosVinganca * 60000 }; // a vítima pode se vingar
    } else {
        valor = Math.round(entre(ROUBO.multa) * extras.fatorMulta(c));
        tirar(c, valor);
        v.saldo += valor; // a multa vai pra vítima
    }
    const recompensa = deuCerto ? extras.pegarRecompensa(msg.from, alvo, pessoa) : '';
    salvar();
    const frase = sortear(FRASES_ROUBO[deuCerto ? 'certo' : 'errado']).replace('{alvo}', marcar(alvo)).replace('{v}', dinheiro(valor));
    return msg.reply(`${deuCerto ? '🦹✅' : '🚔❌'} ${frase}${madrugada ? '\n🌙 _Roubo de madrugada: +10% de chance_' : ''}${peDeCabra ? `\n🔧 _Usou um pé de cabra (sobraram ${(c.itens || {}).pedecabra || 0})_` : ''}${deuCerto ? `\n\n😡 ${nomeAlvo}, você tem *${ROUBO.minutosVinganca} min* pra mandar *!vingar* e tentar pegar de volta!` : ''}\n\nSua carteira: ${dinheiro(c.saldo)}${recompensa}`, undefined, { mentions: [alvo] });
}

// 😡 Vingança: quem foi roubado tem alguns minutos pra tentar recuperar o que levaram (só 20% de chance)
function vingar(msg, pessoa) {
    const c = conta(msg.from, pessoa, msg);
    const vg = c.vinganca;
    if (!vg || vg.ate < Date.now()) {
        delete c.vinganca;
        return msg.reply(`😡 Ninguém te roubou nos últimos ${ROUBO.minutosVinganca} minutos. A vingança só vale logo depois do roubo!`);
    }
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    delete c.vinganca; // só 1 tentativa
    const l = conta(msg.from, vg.ladrao);
    const [protecaoChance] = extras.protecaoRoubo(l);
    const deuCerto = Math.random() < ROUBO.chanceVinganca - protecaoChance;
    let texto;
    if (deuCerto) {
        // Pega de volta o que foi levado: primeiro da carteira, e se ele correu pro banco, do banco (só o valor roubado)
        const daCarteira = Math.min(Math.max(l.saldo, 0), vg.valor);
        const doBanco = Math.min(Math.max(l.banco, 0), vg.valor - daCarteira);
        l.saldo -= daCarteira;
        l.banco -= doBanco;
        c.saldo += daCarteira + doBanco;
        texto = `😡✅ *VINGANÇA!* Você foi atrás de ${marcar(vg.ladrao)} e pegou de volta ${dinheiro(daCarteira + doBanco)}!${doBanco ? '\n_(ele tinha escondido no banco, mas você achou 🏦)_' : ''}`;
    } else {
        const multa = Math.round(entre(ROUBO.multa) * extras.fatorMulta(c));
        tirar(c, multa);
        l.saldo += multa;
        texto = `😡❌ Você foi atrás de ${marcar(vg.ladrao)}, mas ele(a) se safou e ainda riu da sua cara. Pagou ${dinheiro(multa)} 🤡`;
    }
    salvar();
    return msg.reply(`${texto}\n\nSua carteira: ${dinheiro(c.saldo)}`, undefined, { mentions: [vg.ladrao] });
}

// 🏆 Hall da fama: os mais ricos de TODOS os grupos (só o nome, sem marcar ninguém nem dizer o grupo)
function hall(msg) {
    const bloqueados = (() => { try { return require('./jogosbloqueados').bloqueado; } catch { return () => false; } })();
    const melhor = new Map(); // pessoa → conta mais rica dela (cada grupo tem uma economia separada)
    for (const [grupo, contas] of Object.entries(dados.grupos)) {
        if (bloqueados(grupo)) continue;
        for (const [id, c] of Object.entries(contas)) {
            if (patrimonio(c) <= 0) continue;
            if (!melhor.has(id) || patrimonio(c) > patrimonio(melhor.get(id))) melhor.set(id, c);
        }
    }
    const lista = [...melhor.values()].sort((a, b) => patrimonio(b) - patrimonio(a)).slice(0, 10);
    if (!lista.length) return msg.reply('🏆 Ninguém tem dinheiro ainda!');
    const medalhas = ['🥇', '🥈', '🥉'];
    const linhas = lista.map((c, i) => `${medalhas[i] || `${i + 1}.`} ${comCargo(c, c.nome || 'Alguém')}: ${dinheiro(patrimonio(c))}`);
    return msg.reply(`🏆 *HALL DA FAMA: MAIS RICOS DE TODOS OS GRUPOS* 🌎\n\n${linhas.join('\n')}\n\n_Cada grupo tem a sua economia; aqui conta a conta mais rica de cada pessoa._`);
}

function pix(msg, pessoa, alvo, valorTexto) {
    const valor = parseInt(valorTexto, 10);
    if (!alvo || !valor || valor <= 0) return msg.reply('💸 Use assim: *!pix @pessoa 100*');
    if (alvo === pessoa) return msg.reply('💸 Fazer pix pra você mesmo? Kkkkk não');
    const eu = conta(msg.from, pessoa, msg);
    const preso = bloqueio(eu);
    if (preso) return msg.reply(preso);
    if (eu.divida) return msg.reply('🕴️ "Fazendo pix pros amigos com o MEU dinheiro? Paga o que me deve primeiro." 🔪');
    if (total(eu) < valor) return msg.reply(`💸 Saldo insuficiente! Você tem ${dinheiro(Math.max(total(eu), 0))} (carteira + banco).`);
    const outro = conta(msg.from, alvo);
    tirar(eu, valor); // sai da carteira e, se faltar, do banco (não precisa sacar)
    outro.saldo += valor;
    salvar();
    return msg.reply(`💸 Pix de ${dinheiro(valor)} enviado pra ${marcar(alvo)}!\n👛 Carteira: ${dinheiro(eu.saldo)} · 🏦 Banco: ${dinheiro(eu.banco)}`, undefined, { mentions: [alvo] });
}

// ---------- Blackjack (21) ----------
// Regras: chegar o mais perto de 21 sem passar. A banca compra até ter 17 ou mais.
// Ganhou: recebe o dobro da aposta. Blackjack de cara (Ás + 10): recebe 2,5x. Empate: devolve.
const NAIPES = ['♠️', '♥️', '♦️', '♣️'];
const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const maos = new Map(); // "grupo|pessoa" → { aposta, jogador: [...], banca: [...], ate }

const novaCarta = () => ({ v: sortear(VALORES), n: sortear(NAIPES) });
const cartasTexto = (cartas) => cartas.map((c) => `${c.v}${c.n}`).join(' ');

function pontos(cartas) {
    let total = 0;
    let ases = 0;
    for (const c of cartas) {
        if (c.v === 'A') { total += 11; ases += 1; } else if (['J', 'Q', 'K'].includes(c.v)) total += 10;
        else total += Number(c.v);
    }
    while (total > 21 && ases > 0) { total -= 10; ases -= 1; } // Ás vale 1 se 11 estourar
    return total;
}

function mesa(m, mostrarBanca) {
    const banca = mostrarBanca
        ? `${cartasTexto(m.banca)} (*${pontos(m.banca)}*)`
        : `${cartasTexto([m.banca[0]])} 🂠`;
    return `🃏 Você: ${cartasTexto(m.jogador)} (*${pontos(m.jogador)}*)\n🏦 Banca: ${banca}`;
}

function blackjack(msg, pessoa, valorTexto) {
    const chave = `${msg.from}|${pessoa}`;
    const atual = maos.get(chave);
    if (atual && atual.ate > Date.now()) {
        return msg.reply(`🃏 Você já tem uma mão aberta!\n\n${mesa(atual, false)}\n\n*!pedir* mais uma carta ou *!parar*`);
    }
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    if (c.saldo < APOSTA_MINIMA) return msg.reply(`🃏 Você precisa de pelo menos ${dinheiro(APOSTA_MINIMA)} pra jogar. Tenta um *!trabalhar*!`);
    const aposta = /^(tudo|all|allin)$/i.test(valorTexto || '') ? c.saldo : parseInt(valorTexto, 10);
    if (!aposta) return msg.reply(`🃏 Use assim: *!blackjack 100* (ou *!blackjack tudo*)\nAposta mínima: ${dinheiro(APOSTA_MINIMA)}`);
    if (aposta < APOSTA_MINIMA) return msg.reply(`🃏 A aposta mínima é ${dinheiro(APOSTA_MINIMA)}.`);
    if (aposta > c.saldo) return msg.reply(`🃏 Você só tem ${dinheiro(c.saldo)}!`);

    c.saldo -= aposta; // a aposta sai da conta na hora
    salvar();
    const m = { aposta, jogador: [novaCarta(), novaCarta()], banca: [novaCarta(), novaCarta()], ate: Date.now() + MINUTOS_BLACKJACK * 60000 };

    // Blackjack de cara (21 com 2 cartas)
    if (pontos(m.jogador) === 21) {
        const empate = pontos(m.banca) === 21;
        const premio = empate ? aposta : Math.floor(aposta * 2.5);
        c.saldo += premio;
        salvar();
        return msg.reply(
            `🃏 *BLACKJACK* · aposta ${dinheiro(aposta)}\n\n${mesa(m, true)}\n\n` +
            (empate ? '🤝 A banca também fez 21! Empate, aposta devolvida.' : `🤑 *BLACKJACK DE CARA!* Ganhou ${dinheiro(premio - aposta)}!`) +
            `\nSaldo: ${dinheiro(c.saldo)}`,
        );
    }
    maos.set(chave, m);
    return msg.reply(
        `🃏 *BLACKJACK* · aposta ${dinheiro(aposta)}\n\n${mesa(m, false)}\n\n` +
        `*!pedir* mais uma carta · *!parar* fica com essa\n_Você tem ${MINUTOS_BLACKJACK} minutos pra jogar._`,
    );
}

function pedir(msg, pessoa) {
    const chave = `${msg.from}|${pessoa}`;
    const m = maos.get(chave);
    if (!m || m.ate < Date.now()) { maos.delete(chave); return msg.reply('🃏 Você não tem mão aberta. Comece com *!blackjack 100*'); }
    m.jogador.push(novaCarta());
    m.ate = Date.now() + MINUTOS_BLACKJACK * 60000;
    const p = pontos(m.jogador);
    if (p > 21) {
        maos.delete(chave);
        const c = conta(msg.from, pessoa, msg);
        return msg.reply(`${mesa(m, true)}\n\n💥 *Estourou!* Passou de 21 e perdeu ${dinheiro(m.aposta)}.\nSaldo: ${dinheiro(c.saldo)}`);
    }
    if (p === 21) return parar(msg, pessoa); // 21 certinho: para sozinho
    return msg.reply(`${mesa(m, false)}\n\n*!pedir* mais uma · *!parar*`);
}

function parar(msg, pessoa) {
    const chave = `${msg.from}|${pessoa}`;
    const m = maos.get(chave);
    if (!m || m.ate < Date.now()) { maos.delete(chave); return msg.reply('🃏 Você não tem mão aberta. Comece com *!blackjack 100*'); }
    maos.delete(chave);
    while (pontos(m.banca) < 17) m.banca.push(novaCarta()); // a banca compra até 17
    const eu = pontos(m.jogador);
    const banca = pontos(m.banca);
    const c = conta(msg.from, pessoa, msg);
    let resultado;
    if (banca > 21 || eu > banca) {
        c.saldo += m.aposta * 2;
        resultado = `🎉 *Você ganhou!* +${dinheiro(m.aposta)}${banca > 21 ? ' (a banca estourou!)' : ''}`;
    } else if (eu === banca) {
        c.saldo += m.aposta;
        resultado = '🤝 Empate! Aposta devolvida.';
    } else {
        resultado = `😭 A banca ganhou. Perdeu ${dinheiro(m.aposta)}.`;
    }
    salvar();
    return msg.reply(`${mesa(m, true)}\n\n${resultado}\nSaldo: ${dinheiro(c.saldo)}`);
}

// ---------- Ajuda ----------
const AJUDA =
    '💰 *ECONOMIA DO GRUPO*\n_(dinheiro de mentira, só pela zoeira)_\n\n' +
    '👷 *!trabalhar* sempre ganha (a cada 30 min; o emprego muda o salário)\n' +
    (require('./util').ehNatal() ? '🎄 *!presente* abre seu presente de Natal do dia (24 a 26/12) · *!assalto noel* assalta o trenó do Papai Noel\n' : '') +
    '💼 *!trabalhartudo* faz todos os trabalhos liberados de uma vez (*!trabalhartudo seguro* pula crime, prostituir e contrabando)\n' +
    '🦹 *!crime* ganha bem ou perde (a cada 1h)\n' +
    '📦 *!contrabando* bem arriscado, mas paga muito (a cada 3h)\n' +
    '🏁 *!temporada* corrida de 2 semanas: quem mais lucrar ganha prêmio\n' +
    '💋 *!prostituir* ganha muito ou perde (a cada 2h)\n' +
    '🪙 *BICOS* (grana pequena, mais rápido):\n' +
    '   🙏 *!mendigar* (1h) · ♻️ *!reciclar* (1h30) · 🎤 *!cantar* (1h30) · 🚗 *!uber* (2h)\n' +
    '   🎮 *!streamar* (3h) · 💻 *!freela* (4h)\n' +
    '🃏 *!blackjack 100* aposta no 21 (*!pedir* / *!parar*)\n' +
    '🏦 *!saldo* seu dinheiro e quando pode trabalhar de novo\n' +
    '🏆 *!ricos* os mais ricos do grupo\n' +
    '💸 *!pix @pessoa 100* manda dinheiro pra alguém\n' +
    '🏦 *!depositar 500* / *!sacar 500* guarda no banco (aceita *tudo*)\n' +
    '🦹 *!roubar @pessoa* rouba a CARTEIRA de alguém (o banco é seguro · 🌙 de madrugada é mais fácil · 1h pra roubar a mesma pessoa de novo)\n' +
    '😡 *!vingar* foi roubado? Tem 10 min pra ir atrás do ladrão e pegar de volta (só 20% de chance)\n' +
    '🏆 *!hall* os mais ricos de TODOS os grupos\n' +
    '🎰 *!slot 100* caça-níquel · 🪙 *!cara 100* ou *!coroa 100* cara ou coroa\n' +
    '💸 *!cashback* pega de volta 5% do que você perdeu nas apostas na semana passada (até R$ 50 mil)\n' +
    '🏪 *!mercado* colete contra roubo, seguro contra o agiota e cargos (*!mercado assalto* pros itens de assalto)\n' +
    '🎟️ *!loteria* / *!bilhete* loteria do grupo (sorteio todo dia às 20h)\n' +
    '🎫 *!miniloteria* / *!minibilhete* loteria barata (R$ 20, sorteio a cada 3h)\n' +
    '📊 *!cripto* moedas que sobem e descem (day trade!) · ninguém rouba cripto\n' +
    '📈 *!acoes* bolsa de valores: compre ações e ganhe dividendos todo dia\n' +
    '🏝️ *!bens* casa, carro, mansão, iate, jatinho, ilha (com vantagens) · 👑 *!titulo* títulos pra ostentar\n' +
    '🧺 *!lavar* manda dinheiro pra Suíça (o Leão não vê, mas a PF pode pegar) · *!trazer* traz de volta\n' +
    '🇨🇭 *!destino suica* tudo que você ganhar vai direto pra Suíça (sem Leão) · *!destino carteira* volta ao normal\n' +
    '⚔️ *!gangue* cria ou entra numa gangue · *!gangue atacar Nome/bairro* abre convocação (*!reforço*) · *!gangue mapa* · *!gangues geral* temporada\n' +
    '🏠 *!cofre* guarda dinheiro em casa (o Leão não conta) · *!invadir @pessoa* tenta roubar o cofre da casa dela\n' +
    '💱 *!cambio 500* troca dinheiro por moedas do Pokémon\n' +
    '🕴️ *!agiota* pega dinheiro emprestado (*!emprestimo 1000* / *!pagar*)... se não pagar, ele te pega 🔪\n' +
    '😈 *!diabo* afundado em dívida? Venda a alma... se perder, só a *!morte* te salva 💀\n' +
    '🚫 *!economia off* / *!economia on* desliga ou liga o jogo no grupo (só admins)' +
    extras.AJUDA_EXTRA;

// ---------- Caça-níquel ----------
// Chance de cada símbolo em cada rolo (somam 100). Paga quando os 3 são iguais; 2 iguais devolve a aposta.
const SIMBOLOS = [['🍒', 30, 5], ['🍋', 25, 8], ['🍇', 20, 12], ['🔔', 12, 25], ['💎', 8, 60], ['7️⃣', 5, 150]]; // [símbolo, chance, paga Nx]
function girarRolo() {
    let r = Math.random() * 100;
    for (const s of SIMBOLOS) { r -= s[1]; if (r < 0) return s; }
    return SIMBOLOS[0];
}

// Valida a aposta (igual ao blackjack). Devolve o valor ou uma mensagem de erro.
// ---------- 💸 Cashback de apostas (#189) ----------
// Soma o resultado das apostas da semana (perdas menos ganhos). Na semana seguinte dá pra pegar
// 5% do que a pessoa perdeu no total, até R$ 50 mil, com !cashback. Vai pro banco, sem imposto.
const CASHBACK = { porcentagem: 0.05, maximo: 50000 };
const COMANDOS_APOSTA = ['!blackjack', '!bj', '!pedir', '!hit', '!parar', '!stand', '!slot', '!slots', '!cacaniquel', '!coinflip', '!moeda', '!cara', '!coroa',
    '!roleta', '!minado', '!abrir', '!levar', '!dados', '!foguete', '!videopoker', '!vp', '!descartar', '!ficar', '!bacara', '!bacará', '!hilo', '!maior', '!menor'];
// Semana que começa na segunda-feira (horário de Brasília)
const semanaAtual = () => Math.floor((Math.floor((Date.now() - 3 * 3600000) / 86400000) + 3) / 7);
function cashbackDe(c) {
    const s = semanaAtual();
    const cb = c.cashback || (c.cashback = { semana: s, resultado: 0 });
    if (cb.semana !== s) {
        // virou a semana: o resultado da semana passada fica guardado pra ser pego
        cb.passada = cb.semana === s - 1 ? cb.resultado : 0;
        cb.pegou = false;
        cb.semana = s;
        cb.resultado = 0;
    }
    return cb;
}
function anotarAposta(c, antes) {
    const diferenca = total(c) - antes;
    if (diferenca) cashbackDe(c).resultado += diferenca;
}
function cashback(msg, pessoa) {
    const c = conta(msg.from, pessoa, msg);
    const cb = cashbackDe(c);
    const perdaPassada = Math.max(-(cb.passada || 0), 0);
    const valor = Math.min(Math.floor(perdaPassada * CASHBACK.porcentagem), CASHBACK.maximo);
    const estaSemana = cb.resultado < 0 ? `perdeu ${dinheiro(-cb.resultado)}` : cb.resultado > 0 ? `ganhou ${dinheiro(cb.resultado)}` : 'ainda não apostou';
    const rodape = `\n\n📅 Esta semana você ${estaSemana}${cb.resultado ? ' nas apostas' : ''}.\n_O cashback é ${CASHBACK.porcentagem * 100}% do que você perdeu na semana passada (até ${dinheiro(CASHBACK.maximo)}). A semana vira na segunda-feira._`;
    if (cb.pegou) return msg.reply('💸 Você já pegou o cashback desta semana!' + rodape);
    if (!valor) return msg.reply('💸 *CASHBACK*\nVocê não tem cashback pra pegar: na semana passada você não perdeu nas apostas (ou nem apostou).' + rodape);
    cb.pegou = true;
    c.banco += valor;
    salvar();
    return msg.reply(`💸✅ *CASHBACK!* Você perdeu ${dinheiro(perdaPassada)} nas apostas semana passada e recebeu *${dinheiro(valor)}* de volta no banco 🏦` + rodape);
}

function lerAposta(c, valorTexto, comoUsar) {
    if (c.saldo < APOSTA_MINIMA) return { erro: `Você precisa de pelo menos ${dinheiro(APOSTA_MINIMA)} na carteira. Tenta um *!trabalhar*!` };
    const aposta = /^(tudo|all|allin)$/i.test(valorTexto || '') ? c.saldo : parseInt(valorTexto, 10);
    if (!aposta) return { erro: `Use assim: ${comoUsar}\nAposta mínima: ${dinheiro(APOSTA_MINIMA)}` };
    if (aposta < APOSTA_MINIMA) return { erro: `A aposta mínima é ${dinheiro(APOSTA_MINIMA)}.` };
    if (aposta > c.saldo) return { erro: `Você só tem ${dinheiro(c.saldo)} na carteira!` };
    return { aposta };
}

function slot(msg, pessoa, valorTexto) {
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const { aposta, erro } = lerAposta(c, valorTexto, '*!slot 100* (ou *!slot tudo*)');
    if (erro) return msg.reply(`🎰 ${erro}`);
    const rolos = [girarRolo(), girarRolo(), girarRolo()];
    const [a, b, d] = rolos.map((s) => s[0]);
    let ganho = 0;
    let frase;
    if (a === b && b === d) {
        ganho = aposta * rolos[0][2];
        frase = rolos[0][0] === '7️⃣' ? `🚨🚨 *JACKPOT!!!* 🚨🚨 Ganhou ${dinheiro(ganho)}!` : `🎉 *TRÊS IGUAIS!* Ganhou ${dinheiro(ganho)} (${rolos[0][2]}x)!`;
    } else if (a === b || b === d || a === d) {
        ganho = aposta;
        frase = '😮 Quase! Dois iguais: você recebeu a aposta de volta.';
    } else {
        frase = `💸 Perdeu ${dinheiro(aposta)}...`;
    }
    c.saldo += ganho - aposta;
    salvar();
    return msg.reply(`🎰 *CAÇA-NÍQUEL* 🎰\n\n┃ ${a} ┃ ${b} ┃ ${d} ┃\n\n${frase}\nCarteira: ${dinheiro(c.saldo)}`);
}

// ---------- Cara ou coroa ----------
function coinflip(msg, pessoa, resto) {
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const escolha = resto.map((r) => r.toLowerCase()).find((r) => r === 'cara' || r === 'coroa');
    if (!escolha) return msg.reply('🪙 Escolha o lado! *!coinflip 100 cara* ou *!coinflip 100 coroa*\n_(ou mais curto: *!cara 100* / *!coroa 100*)_');
    const { aposta, erro } = lerAposta(c, resto.find((r) => /^(\d+|tudo|all|allin)$/i.test(r)), '*!coinflip 100 cara* (ou *coroa*)');
    if (erro) return msg.reply(`🪙 ${erro}`);
    const caiu = Math.random() < 0.5 ? 'cara' : 'coroa';
    const ganhou = caiu === escolha;
    c.saldo += ganhou ? aposta : -aposta;
    salvar();
    return msg.reply(`🪙 Você escolheu *${escolha}*... a moeda girou, girou... e deu *${caiu.toUpperCase()}*!\n\n` +
        (ganhou ? `🎉 Ganhou ${dinheiro(aposta)}!` : `💸 Perdeu ${dinheiro(aposta)}...`) + `\nCarteira: ${dinheiro(c.saldo)}`);
}

// ---------- Mercado: proteção e cargos ----------
const MERCADO = {
    colete: { nome: 'Colete à prova de roubo', emoji: '🦺', preco: 800, texto: 'bloqueia 1 roubo que ia dar certo (até 3)' },
    blindado: { nome: 'Colete à prova de bala', emoji: '🛡️', preco: 100000, texto: 'para a bala de 1 matador de aluguel (só 1 por vez)' }, // #297: o de 800 não segura mais matador
    seguro: { nome: 'Seguro de vida', emoji: '🛡️', preco: 1500, texto: 'se o agiota vier cobrar, você só paga a dívida, sem castigo (1 vez)' },
};
// Cargo: só enfeite, aparece no !saldo e no !ricos. Cada um precisa ser comprado na ordem.
const CARGOS = [
    { id: 'trabalhador', nome: 'Trabalhador', emoji: '👷', preco: 2000 },
    { id: 'empresario', nome: 'Empresário', emoji: '💼', preco: 10000 },
    { id: 'magnata', nome: 'Magnata', emoji: '👑', preco: 50000 },
    { id: 'lenda', nome: 'Lenda', emoji: '🐐', preco: 200000 },
];
const cargoDe = (c) => CARGOS.find((x) => x.id === c.cargo);
const comCargo = (c, nome) => {
    const t = luxo.tituloTexto(c);
    const comTitulo = t ? `${nome} «${t}»` : nome;
    return cargoDe(c) ? `${cargoDe(c).emoji} ${comTitulo}` : comTitulo;
};

function mercado(msg, pessoa, item) {
    const c = conta(msg.from, pessoa, msg);
    const nome = (item || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (nome === 'assalto' || nome === 'assaltos') return msg.reply(extras.textoMercadoAssalto(c));
    if (!nome) {
        const atual = cargoDe(c);
        const proximo = CARGOS[atual ? CARGOS.indexOf(atual) + 1 : 0];
        return msg.reply(
            '🏪 *MERCADO*\n\n' +
            Object.entries(MERCADO).map(([id, m]) => `${m.emoji} *${m.nome}*: ${dinheiro(m.preco)}\n   _${m.texto}_ · *!mercado ${id}*`).join('\n') +
            '\n\n🎖️ *Cargos* (aparecem no *!saldo* e no *!ricos*)\n' +
            CARGOS.map((x) => `${x.emoji} ${x.nome}: ${dinheiro(x.preco)}${atual && CARGOS.indexOf(x) <= CARGOS.indexOf(atual) ? ' ✅' : ''}`).join('\n') +
            (proximo ? `\n_Próximo cargo: *!mercado cargo*_` : '\n_Você já é uma LENDA! 🐐_') +
            extras.textoMercado(c) +
            `\n\n🦺 Coletes: ${c.colete || 0} · 🛡️ À prova de bala: ${c.coleteBala ? 'sim' : 'não'} · Seguro: ${c.seguro ? 'sim' : 'não'}\n👛 Carteira: ${dinheiro(c.saldo)}`,
        );
    }
    let preco;
    let feito;
    if (MERCADO[nome]) {
        const m = MERCADO[nome];
        if (nome === 'colete' && (c.colete || 0) >= 3) return msg.reply('🦺 Você já tem 3 coletes, não cabe mais!');
        if (nome === 'seguro' && c.seguro) return msg.reply('🛡️ Você já tem seguro de vida!');
        if (nome === 'blindado' && c.coleteBala) return msg.reply('🛡️ Você já está com um colete à prova de bala!');
        preco = m.preco;
        feito = () => {
            if (nome === 'colete') c.colete = (c.colete || 0) + 1;
            else if (nome === 'blindado') c.coleteBala = true;
            else c.seguro = true;
            return `${m.emoji} Comprou *${m.nome}*! (${m.texto})`;
        };
    } else if (nome === 'cargo') {
        const atual = cargoDe(c);
        const proximo = CARGOS[atual ? CARGOS.indexOf(atual) + 1 : 0];
        if (!proximo) return msg.reply('🐐 Você já tem o cargo máximo: *LENDA*!');
        preco = proximo.preco;
        feito = () => { c.cargo = proximo.id; return `🎖️ Parabéns, agora você é *${proximo.emoji} ${proximo.nome}*!`; };
    } else if (extras.ITENS[nome]) {
        return extras.comprarItem(msg, c, nome);
    } else {
        return msg.reply('🏪 Não tem isso no mercado. Veja com *!mercado*');
    }
    if (c.saldo < preco) return msg.reply(`💸 Custa ${dinheiro(preco)} e você tem ${dinheiro(c.saldo)} na carteira.${c.banco > 0 ? ' (saque do banco com *!sacar*)' : ''}`);
    c.saldo -= preco;
    const texto = feito();
    salvar();
    return msg.reply(`${texto}\nCarteira: ${dinheiro(c.saldo)}`);
}

// ---------- Loteria do grupo ----------
// Bilhete custa R$ 100. Todo dia às 20h (Brasília) sorteia: quanto mais bilhetes, mais chance.
// O sorteio acontece na primeira vez que alguém usar a economia depois das 20h (o bot não manda nada sozinho).
const PRECO_BILHETE = 100;
const MAX_BILHETES = 20;
const BONUS_LOTERIA = 1000; // a "casa" põe isso no pote
function proximoSorteio() {
    const b = new Date(Date.now() - 3 * 3600000);
    b.setUTCHours(20, 0, 0, 0);
    let t = b.getTime() + 3 * 3600000;
    if (t <= Date.now()) t += 86400000;
    return t;
}
function loteriaDo(grupo) {
    dados.loterias = dados.loterias || {};
    if (!dados.loterias[grupo]) dados.loterias[grupo] = { bilhetes: {}, sorteio: proximoSorteio() };
    return dados.loterias[grupo];
}
const totalBilhetes = (l) => Object.values(l.bilhetes).reduce((a, b) => a + b, 0);
const pote = (l) => totalBilhetes(l) * PRECO_BILHETE + BONUS_LOTERIA;

// Se já passou da hora, sorteia. Devolve { texto, mentions } ou null.
function talvezSortear(grupo) {
    const l = loteriaDo(grupo);
    if (Date.now() < l.sorteio) return null;
    const total = totalBilhetes(l);
    const premio = pote(l);
    const bilhetes = l.bilhetes;
    l.bilhetes = {};
    l.sorteio = proximoSorteio();
    salvar();
    if (!total) return null;
    let r = Math.random() * total;
    const [ganhador, n] = Object.entries(bilhetes).find(([, qtd]) => (r -= qtd) < 0) || Object.entries(bilhetes)[0];
    const c = conta(grupo, ganhador);
    c.saldo += premio;
    salvar();
    return {
        texto: `🎟️🎉 *SORTEIO DA LOTERIA!* 🎉🎟️\n\n${marcar(ganhador)} ganhou *${dinheiro(premio)}* com ${n} de ${total} bilhetes! 🤑\n_Próximo sorteio: amanhã às 20h. Compre com *!bilhete*_`,
        mentions: [ganhador],
    };
}

function loteria(msg, pessoa) {
    const l = loteriaDo(msg.from);
    const meus = l.bilhetes[pessoa] || 0;
    return msg.reply(`🎟️ *LOTERIA DO GRUPO*\n\n💰 Pote: *${dinheiro(pote(l))}*\n🎫 Bilhetes vendidos: ${totalBilhetes(l)} · seus: ${meus}\n` +
        `⏰ Sorteio em *${tempoTexto(l.sorteio - Date.now())}* (todo dia às 20h)\n\n` +
        `_Compre com *!bilhete* (${dinheiro(PRECO_BILHETE)} cada) ou *!bilhete 5*. Máximo ${MAX_BILHETES} por pessoa._`);
}

// ---------- Mini Loteria: bilhete barato, sorteio a cada 3 horas ----------
// Também só sorteia quando alguém usa a economia depois do horário (o bot não manda nada sozinho).
const MINI = { preco: 20, max: 10, bonus: 300, horas: 3 };
function proximoMini() {
    const bloco = MINI.horas * 3600000;
    const brasilia = Date.now() - 3 * 3600000;
    return Math.floor(brasilia / bloco) * bloco + bloco + 3 * 3600000; // 0h, 3h, 6h, 9h... (Brasília)
}
function miniDo(grupo) {
    dados.minis = dados.minis || {};
    if (!dados.minis[grupo]) dados.minis[grupo] = { bilhetes: {}, sorteio: proximoMini() };
    return dados.minis[grupo];
}
const poteMini = (l) => totalBilhetes(l) * MINI.preco + MINI.bonus;
function talvezSortearMini(grupo) {
    const l = miniDo(grupo);
    if (Date.now() < l.sorteio) return null;
    const total = totalBilhetes(l);
    const premio = poteMini(l);
    const bilhetes = l.bilhetes;
    l.bilhetes = {};
    l.sorteio = proximoMini();
    salvar();
    if (!total) return null;
    let r = Math.random() * total;
    const [ganhador, n] = Object.entries(bilhetes).find(([, qtd]) => (r -= qtd) < 0) || Object.entries(bilhetes)[0];
    conta(grupo, ganhador).saldo += premio;
    salvar();
    return {
        texto: `🎫✨ *MINI LOTERIA!* ✨🎫\n\n${marcar(ganhador)} ganhou *${dinheiro(premio)}* com ${n} de ${total} bilhetes! 🍀\n_Próxima em 3 horas. Compre com *!minibilhete*_`,
        mentions: [ganhador],
    };
}
function miniLoteria(msg, pessoa) {
    const l = miniDo(msg.from);
    return msg.reply(`🎫 *MINI LOTERIA* (sorteio a cada 3 horas)\n\n💰 Pote: *${dinheiro(poteMini(l))}*\n🎟️ Bilhetes vendidos: ${totalBilhetes(l)} · seus: ${l.bilhetes[pessoa] || 0}\n` +
        `⏰ Sorteio em *${tempoTexto(l.sorteio - Date.now())}*\n\n_Compre com *!minibilhete* (${dinheiro(MINI.preco)} cada) ou *!minibilhete 5*. Máximo ${MINI.max} por pessoa._`);
}
function comprarMini(msg, pessoa, qtdTexto) {
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const l = miniDo(msg.from);
    const tenho = l.bilhetes[pessoa] || 0;
    const qtd = Math.min(Math.max(parseInt(qtdTexto, 10) || 1, 1), MINI.max - tenho);
    if (qtd <= 0) return msg.reply(`🎫 Você já tem ${MINI.max} bilhetes da mini loteria, o máximo!`);
    const preco = qtd * MINI.preco;
    if (c.saldo < preco) return msg.reply(`💸 ${qtd} bilhete${qtd > 1 ? 's' : ''} custa${qtd > 1 ? 'm' : ''} ${dinheiro(preco)} e você tem ${dinheiro(c.saldo)} na carteira.`);
    c.saldo -= preco;
    l.bilhetes[pessoa] = tenho + qtd;
    salvar();
    return msg.reply(`🎫 Comprou ${qtd} bilhete${qtd > 1 ? 's' : ''} da mini loteria! Você tem *${l.bilhetes[pessoa]}*.\n💰 Pote: ${dinheiro(poteMini(l))} · sorteio em ${tempoTexto(l.sorteio - Date.now())}`);
}

function comprarBilhete(msg, pessoa, qtdTexto) {
    const c = conta(msg.from, pessoa, msg);
    const preso = bloqueio(c);
    if (preso) return msg.reply(preso);
    const l = loteriaDo(msg.from);
    const tenho = l.bilhetes[pessoa] || 0;
    const qtd = Math.min(Math.max(parseInt(qtdTexto, 10) || 1, 1), MAX_BILHETES - tenho);
    if (qtd <= 0) return msg.reply(`🎟️ Você já tem ${MAX_BILHETES} bilhetes, o máximo! Agora é torcer 🤞`);
    const preco = qtd * PRECO_BILHETE;
    if (c.saldo < preco) return msg.reply(`💸 ${qtd} bilhete${qtd > 1 ? 's' : ''} custa${qtd > 1 ? 'm' : ''} ${dinheiro(preco)} e você tem ${dinheiro(c.saldo)} na carteira.`);
    c.saldo -= preco;
    l.bilhetes[pessoa] = tenho + qtd;
    salvar();
    return msg.reply(`🎟️ Comprou ${qtd} bilhete${qtd > 1 ? 's' : ''}! Você tem *${l.bilhetes[pessoa]}*.\n💰 Pote: ${dinheiro(pote(l))} · sorteio em ${tempoTexto(l.sorteio - Date.now())}`);
}

// ---------- Câmbio: dinheiro da economia → moedas do Pokémon ----------
const REAIS_POR_MOEDA = 10;
function cambio(msg, pessoa, valorTexto) {
    const c = conta(msg.from, pessoa, msg);
    const valor = /^(tudo|all)$/i.test(valorTexto || '') ? Math.max(c.saldo, 0) : parseInt(valorTexto, 10);
    if (!valor) return msg.reply(`💱 *CÂMBIO*: troca dinheiro por moedas do Pokémon (pra comprar bolas na *!loja*)\n${dinheiro(REAIS_POR_MOEDA)} = 1 moeda\n\nUse: *!cambio 500* (vira 50 moedas)`);
    if (valor < REAIS_POR_MOEDA * 10) return msg.reply(`💱 O mínimo é ${dinheiro(REAIS_POR_MOEDA * 10)}.`);
    if (valor > c.saldo) return msg.reply(`💱 Você só tem ${dinheiro(c.saldo)} na carteira.`);
    const moedas = Math.floor(valor / REAIS_POR_MOEDA);
    const gasto = moedas * REAIS_POR_MOEDA;
    c.saldo -= gasto;
    salvar();
    const totalMoedas = require('./pokemon').darMoedas(pessoa, moedas, msg);
    return msg.reply(`💱 Trocou ${dinheiro(gasto)} por *${moedas} moedas* do Pokémon!\n💰 Moedas: ${totalMoedas} · 👛 Carteira: ${dinheiro(c.saldo)}\n_Use na *!loja* do Pokémon_`);
}

// ---------- Poderes do dono (segredo: pra outras pessoas o bot fica quieto) ----------
const COMANDOS_DO_DONO = ['!serasa', '!reviver', '!ressuscitar', '!adiantar', '!darmoney', '!dardinheiro', '!isentar', '!desisentar'];

// ---------- !isentar: o dono deixa alguém sem pagar o Leão (neste grupo) ----------
function isentar(msg, alvo, isento) {
    if (!alvo) return msg.reply('🦁 Use: *!isentar @pessoa* (não paga mais imposto neste grupo) · *!desisentar @pessoa* (volta a pagar)\nTambém dá pra responder a mensagem da pessoa com *!isentar*.');
    const c = conta(msg.from, alvo);
    if (isento) c.isentoLeao = true; else delete c.isentoLeao;
    salvar();
    return msg.reply(isento
        ? `🦁📜 *ISENÇÃO CONCEDIDA!* O dono assinou um decreto e ${marcar(alvo)} não paga mais imposto pro Leão neste grupo.`
        : `🦁 Acabou a mamata: ${marcar(alvo)} voltou a pagar imposto pro Leão.`, undefined, { mentions: [alvo] });
}

// ---------- !darmoney: o dono dá dinheiro pra alguém ----------
const FRASES_PRESENTE = [
    '💸 *CHUVA DE DINHEIRO!* 💸\nO dono do bot abriu a carteira e mandou um presente pra {alvo}!',
    '🎁 *MIMO DO CHEFE!* 🎁\n{alvo} foi abençoado(a) pelo criador do Godobertho!',
    '🤑 *PIX CAIU!* 🤑\nPlim plim! {alvo} recebeu um pix misterioso do dono...',
    '👑 *O REI FOI GENEROSO!* 👑\nO dono jogou umas notas pro alto e {alvo} pegou todas!',
    '🍀 *DIA DE SORTE!* 🍀\n{alvo} achou uma maleta de dinheiro com um bilhete: "de: o dono 💝"',
];
function darMoney(msg, alvo, valorTexto) {
    const valor = parseInt(String(valorTexto || '').replace(/\./g, ''), 10);
    if (!alvo || !(valor > 0)) return msg.reply('💸 Use: *!darmoney @pessoa 5000* (ou responda a mensagem da pessoa com *!darmoney 5000*)');
    const c = conta(msg.from, alvo);
    c.saldo += valor;
    salvar();
    const frase = sortear(FRASES_PRESENTE).replace('{alvo}', marcar(alvo));
    return msg.reply(`${frase}\n\n💰 *+${dinheiro(valor)}* na carteira\n👛 Agora tem: ${dinheiro(c.saldo)}`, undefined, { mentions: [alvo] });
}

const FRASES_SERASA = [
    '📞 *SERASA LIMPA NOME* 📞\nO Feirão Limpa Nome passou aqui e deu um desconto pra {alvo}! 🎉',
    '📞 Alô, {alvo}? Aqui é da Serasa. Temos uma *proposta imperdível* pra você... 🤑',
    '🙏 O Godobertho ficou com pena de {alvo} e pagou um pedaço da conta.',
    '🕴️ O agiota recebeu uma ligação misteriosa e ficou mais bonzinho com {alvo}... 👀',
    '🎰 {alvo} ganhou na raspadinha do Serasa! 🍀',
];
const FRASES_REVIVER = {
    morto: [
        '⚡ *DESFIBRILADOR!* {alvo} levou um choque e voltou dos mortos! 🧟',
        '🙏 O Godobertho rezou um terço e {alvo} *ressuscitou*! ✨',
        '⚰️ {alvo} empurrou a tampa do caixão e saiu andando. O coveiro desmaiou 😵',
    ],
    hospital: [
        '🏥 O Godobertho pagou um convênio top e {alvo} saiu do hospital andando! 🦵✨',
        '🩼 Deram umas muletas pra {alvo} e ele(a) já tá liberado(a)!',
        '💉 Uma injeção milagrosa e as pernas de {alvo} estão novas em folha!',
    ],
    preso: [
        '🗝️ O Godobertho pagou a fiança e {alvo} saiu da cadeia! 🚔💨',
        '⚖️ O advogado do Godobertho achou um erro no processo e {alvo} foi *solto(a)*!',
        '🎂 Chegou um bolo com uma lima dentro na cela de {alvo}... e ele(a) fugiu! 🏃',
    ],
};

// "!serasa @pessoa 500" alivia a dívida · "!serasa @pessoa tudo" limpa o nome
function serasa(msg, alvo, valorTexto) {
    if (!alvo) return msg.reply('📞 Use: *!serasa @pessoa 500* (alivia R$ 500) ou *!serasa @pessoa tudo* (limpa o nome)');
    const c = conta(msg.from, alvo);
    const temDivida = !!c.divida;
    const negativo = c.saldo < 0 ? -c.saldo : 0;
    if (!temDivida && !negativo) return msg.reply(`📞 ${marcar(alvo)} está com o nome limpo, não deve nada! ✅`, undefined, { mentions: [alvo] });
    const tudo = /^(tudo|all|limpar)$/i.test(valorTexto || '');
    let sobra = tudo ? Infinity : parseInt(valorTexto, 10);
    if (!tudo && !(sobra > 0)) return msg.reply('📞 Diga quanto aliviar: *!serasa @pessoa 500* ou *!serasa @pessoa tudo*');
    const linhas = [];
    if (temDivida) { // primeiro a dívida com o agiota
        const tira = Math.min(sobra, c.divida.valor);
        c.divida.valor -= tira;
        sobra -= tira;
        if (c.divida.valor <= 0) { delete c.divida; linhas.push(`🕴️ Dívida com o agiota: *QUITADA* (-${dinheiro(tira)})`); }
        else linhas.push(`🕴️ Dívida com o agiota: -${dinheiro(tira)} → falta *${dinheiro(c.divida.valor)}*`);
    }
    if (negativo && sobra > 0) { // depois o saldo negativo
        const tira = Math.min(sobra, negativo);
        c.saldo += tira;
        linhas.push(c.saldo >= 0 ? `👛 Saldo negativo: *zerado* (+${dinheiro(tira)})` : `👛 Saldo negativo: +${dinheiro(tira)} → agora ${dinheiro(c.saldo)}`);
    }
    salvar();
    const frase = sortear(FRASES_SERASA).replace('{alvo}', marcar(alvo));
    const limpo = !c.divida && c.saldo >= 0;
    return msg.reply(`${frase}\n\n${linhas.join('\n')}${limpo ? '\n\n✅ *NOME LIMPO!*' : ''}`, undefined, { mentions: [alvo] });
}

// "!reviver @pessoa" tira do cemitério/hospital · "!reviver @pessoa 60" só diminui 60 min
function reviver(msg, alvo, minutosTexto) {
    if (!alvo) return msg.reply('⚡ Use: *!reviver @pessoa* (tira do hospital, cemitério ou cadeia na hora) ou *!reviver @pessoa 60* (tira 60 min da espera)');
    const c = conta(msg.from, alvo);
    if (!bloqueio(c)) return msg.reply(`⚡ ${marcar(alvo)} não está preso(a), nem no hospital, nem no cemitério *neste grupo*. Já está livre! 😇`, undefined, { mentions: [alvo] });
    const motivo = c.motivoBloqueio || '';
    const tipo = motivo.includes('morto') ? 'morto' : /preso|cadeia/i.test(motivo) ? 'preso' : 'hospital';
    const minutos = parseInt(minutosTexto, 10);
    if (minutos > 0) {
        c.bloqueadoAte -= minutos * 60000;
        salvar();
        const resta = bloqueio(c);
        if (resta) return msg.reply(`✨ O Godobertho deu uma ajudinha pra ${marcar(alvo)}: -*${minutos} min* de espera.\n${resta}`, undefined, { mentions: [alvo] });
    } else {
        c.bloqueadoAte = 0;
        pacto.perdoar(c); // se tinha morrido pro Diabo, volta de vez
        salvar();
    }
    const frase = sortear(FRASES_REVIVER[tipo]).replace('{alvo}', marcar(alvo));
    return msg.reply(`${frase}\n\nJá pode trabalhar, apostar e roubar de novo! 💪`, undefined, { mentions: [alvo] });
}

// "!adiantar @pessoa" libera trabalhar/crime/prostituir · "!adiantar @pessoa 30" tira 30 min de cada
function adiantar(msg, alvo, minutosTexto) {
    if (!alvo) return msg.reply('⏩ Use: *!adiantar @pessoa* (libera tudo) ou *!adiantar @pessoa 30* (tira 30 min de cada espera)');
    const c = conta(msg.from, alvo);
    const minutos = parseInt(minutosTexto, 10);
    for (const tipo of Object.keys(TRABALHOS)) {
        if (!c.ultimo[tipo]) continue;
        if (minutos > 0) c.ultimo[tipo] -= minutos * 60000;
        else delete c.ultimo[tipo];
    }
    salvar();
    const lista = Object.entries(TRABALHOS).map(([tipo, t]) => {
        const falta = t.minutos * 60000 - (Date.now() - (c.ultimo[tipo] || 0));
        return `• !${tipo}: ${falta > 0 ? `⏳ ${tempoTexto(falta)}` : '✅ liberado'}`;
    });
    return msg.reply(`⏩ O Godobertho mexeu no relógio de ${marcar(alvo)}! 🕰️${minutos > 0 ? ` (-${minutos} min)` : ''}\n\n${lista.join('\n')}`, undefined, { mentions: [alvo] });
}

// ---------- 🏁 Temporada da economia (#290) ----------
// Dura 2 semanas. Ganha quem mais AUMENTAR o patrimônio no período (o dinheiro NÃO zera).
// No fim, os 3 primeiros de cada grupo ganham prêmio no banco. O resultado aparece no grupo
// como resposta ao próximo comando da economia (o bot nunca manda sozinho).
const DIAS_TEMPORADA = 14;
const PREMIOS_TEMPORADA = [2000000, 1000000, 500000];
function temporadaAtual() {
    if (!dados.temporadaEco) dados.temporadaEco = { n: 1, inicio: Date.now(), fim: Date.now() + DIAS_TEMPORADA * 86400000 };
    return dados.temporadaEco;
}
// Ponto de partida da pessoa nesta temporada (quem chega no meio começa a contar dali)
function baseTemporada(c) {
    const t = temporadaAtual();
    if (!c.temporada || c.temporada.n !== t.n) c.temporada = { n: t.n, base: patrimonio(c) };
    return c.temporada.base;
}
const lucroTemporada = (c) => patrimonio(c) - baseTemporada(c);
// Fecha a temporada que venceu: paga os 3 primeiros de cada grupo e começa a próxima
function fecharTemporadaSeVenceu() {
    const t = temporadaAtual();
    if (Date.now() < t.fim) return;
    dados.avisosTemporada = dados.avisosTemporada || {};
    for (const [grupo, contas] of Object.entries(dados.grupos)) {
        const lista = Object.entries(contas)
            .filter(([, c]) => c.temporada && c.temporada.n === t.n)
            .map(([id, c]) => ({ id, c, lucro: patrimonio(c) - c.temporada.base }))
            .filter((x) => x.lucro > 0)
            .sort((a, b) => b.lucro - a.lucro)
            .slice(0, 3);
        if (!lista.length) continue;
        const medalhas = ['🥇', '🥈', '🥉'];
        const linhas = lista.map((x, i) => {
            x.c.banco = (x.c.banco || 0) + PREMIOS_TEMPORADA[i];
            if (i === 0) x.c.titulosTemporada = (x.c.titulosTemporada || 0) + 1;
            return `${medalhas[i]} ${x.c.nome || 'Alguém'}: +${dinheiro(x.lucro)} → prêmio *${dinheiro(PREMIOS_TEMPORADA[i])}* no banco`;
        });
        dados.avisosTemporada[grupo] = `🏁 *FIM DA TEMPORADA ${t.n} DA ECONOMIA!*\nQuem mais lucrou nessas 2 semanas:\n\n${linhas.join('\n')}\n\n` +
            `🆕 A *Temporada ${t.n + 1}* já começou! Veja com *!temporada*`;
    }
    dados.temporadaEco = { n: t.n + 1, inicio: Date.now(), fim: Date.now() + DIAS_TEMPORADA * 86400000 };
    salvar();
}
function verTemporada(msg, pessoa) {
    const t = temporadaAtual();
    const contas = dados.grupos[msg.from] || {};
    conta(msg.from, pessoa, msg);
    for (const c of Object.values(contas)) baseTemporada(c); // garante que todo mundo tem ponto de partida
    const lista = Object.entries(contas).map(([id, c]) => ({ id, c, lucro: lucroTemporada(c) }))
        .sort((a, b) => b.lucro - a.lucro).slice(0, 10);
    const medalhas = ['🥇', '🥈', '🥉'];
    const linhas = lista.map((x, i) => `${medalhas[i] || `${i + 1}.`} ${x.c.nome || 'Alguém'}${x.c.titulosTemporada ? ` 👑${x.c.titulosTemporada > 1 ? x.c.titulosTemporada : ''}` : ''}: ${x.lucro >= 0 ? '+' : '-'}${dinheiro(Math.abs(x.lucro))}`);
    const eu = contas[pessoa];
    salvar();
    return msg.reply(`🏁 *TEMPORADA ${t.n} DA ECONOMIA*\n⏳ Acaba em *${tempoTexto(t.fim - Date.now())}*\n` +
        `Ganha quem mais *aumentar o patrimônio* (dinheiro, banco, ações, bens...). Ninguém perde o que tem quando acaba!\n\n` +
        `${linhas.join('\n')}\n\n🏆 Prêmios no banco: 🥇 ${dinheiro(PREMIOS_TEMPORADA[0])} · 🥈 ${dinheiro(PREMIOS_TEMPORADA[1])} · 🥉 ${dinheiro(PREMIOS_TEMPORADA[2])}` +
        (eu ? `\n\n📊 Você: ${lucroTemporada(eu) >= 0 ? '+' : '-'}${dinheiro(Math.abs(lucroTemporada(eu)))} nesta temporada` : ''));
}

// ---------- Entrada dos comandos ----------
const APELIDOS = {
    '!trabalhar': 'trabalhar', '!work': 'trabalhar',
    '!crime': 'crime',
    '!contrabando': 'contrabando', '!contrabandear': 'contrabando',
    '!prostituir': 'prostituir', '!slut': 'prostituir',
    '!mendigar': 'mendigar', '!reciclar': 'reciclar', '!cantar': 'cantar', '!uber': 'uber',
    '!streamar': 'streamar', '!live': 'streamar', '!freela': 'freela',
};
const COMANDOS = [...Object.keys(APELIDOS), '!temporada', '!season', '!presente', '!presentes', '!trabalhartudo', '!trampotudo', '!farmar', '!economia', '!saldo', '!carteira', '!money', '!ricos',
    '!pix', '!blackjack', '!bj', '!pedir', '!hit', '!parar', '!stand',
    '!agiota', '!emprestimo', '!empréstimo', '!pagar',
    '!depositar', '!dep', '!sacar', '!saque', '!roubar', '!rob', '!vingar', '!vinganca', '!vingança', '!hall', '!ricosgeral', '!rankgeral',
    '!cashback', '!slot', '!slots', '!cacaniquel', '!coinflip', '!moeda', '!cara', '!coroa', ...extras.COMANDOS, ...pacto.COMANDOS, ...cripto.COMANDOS, ...luxo.COMANDOS, ...gangues.COMANDOS, '!mercado', '!loteria', '!bilhete', '!bilhetes', '!miniloteria', '!minibilhete', '!minibilhetes', '!cambio', '!câmbio',
    ...COMANDOS_DO_DONO];

// Devolve true se a mensagem era um comando da economia
async function comandosEconomia(msg, client) {
    const [primeira, ...resto] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    // "pow" no meio de um duelo (não é comando, é o tiro!)
    if (!msg.fromMe && msg.from.endsWith('@g.us') && extras.talvezTiro(msg, idDe(msg.author))) return true;
    if (!COMANDOS.includes(comando)) return false;
    // Mensagens do próprio número do bot: só os poderes do dono (!serasa, !reviver...) funcionam
    if (msg.fromMe && !COMANDOS_DO_DONO.includes(comando) && comando !== '!cancelarassalto') return true;
    msg = comoMensagemDeGrupo(msg); // do celular do bot: o grupo vem em "to"
    if (!msg.from.endsWith('@g.us')) {
        await msg.reply(`${AJUDA}\n\n_A economia funciona só nos grupos!_`).catch(() => {});
        return true;
    }
    const pessoa = idDe(msg.author);
    const mencionados = (msg.mentionedIds || []).map(idDe).filter(Boolean);
    dados.gruposDesligados = dados.gruposDesligados || [];
    const desligado = dados.gruposDesligados.includes(msg.from);
    // Poderes do dono: pra qualquer outra pessoa, finge que o comando não existe
    if (COMANDOS_DO_DONO.includes(comando) && !ehDono(msg)) return true;
    if ((comando === '!darmoney' || comando === '!dardinheiro') && !ehDonoPrincipal(msg)) return true; // dar dinheiro: só o dono principal (codono não)
    try {
        // Ligar/desligar: "!economia off" / "!economia on" (só admins do grupo ou o dono do bot)
        if (comando === '!economia' && /^(off|desligar|desativar|on|ligar|ativar)$/i.test(resto[0] || '')) {
            if (!ehDono(msg) && !(await ehAdminDoGrupo(msg.from, pessoa, client))) {
                await msg.reply('💰 Só os *administradores do grupo* podem ligar ou desligar a economia.');
                return true;
            }
            const desligar = /^(off|desligar|desativar)$/i.test(resto[0]);
            dados.gruposDesligados = dados.gruposDesligados.filter((g) => g !== msg.from);
            if (desligar) dados.gruposDesligados.push(msg.from);
            salvar();
            await msg.reply(desligar
                ? '🚫 Pronto, o jogo de economia foi desligado neste grupo.\n_(o dinheiro de todo mundo fica guardado; pra voltar: *!economia on*)_'
                : '💰 *Jogo de economia ligado!* Manda *!economia* pra ver os comandos.');
            return true;
        }
        // Grupo com a economia desligada: só o !economia responde (avisando como ligar)
        if (desligado) {
            if (comando === '!economia') await msg.reply('🚫 O jogo de economia está desligado neste grupo. Um admin pode ligar com *!economia on*');
            return true;
        }

        // 🏁 Temporada: fecha a que venceu, marca o ponto de partida de quem joga e mostra o resultado (uma vez por grupo)
        fecharTemporadaSeVenceu();
        baseTemporada(conta(msg.from, pessoa, msg));
        if (dados.avisosTemporada && dados.avisosTemporada[msg.from]) {
            const aviso = dados.avisosTemporada[msg.from];
            delete dados.avisosTemporada[msg.from];
            salvar();
            await msg.reply(aviso).catch(() => {});
        }

        // Alguém deste grupo passou do prazo com o agiota? Ele aparece pra cobrar.
        for (const [id, c] of Object.entries(dados.grupos[msg.from] || {})) {
            const castigo = cobrarSeVenceu(c);
            if (castigo) await msg.reply(`🕴️ ${marcar(id)}, o prazo acabou...\n\n${castigo}`, undefined, { mentions: [id] });
        }
        // O bot reiniciou no meio de um assalto deste grupo? Devolve tudo.
        const interrompido = extras.devolverAssaltoInterrompido(msg.from);
        if (interrompido) await msg.reply(interrompido);
        // Passou das 20h? Sorteia a loteria do grupo.
        const sorteio = talvezSortear(msg.from);
        if (sorteio) await msg.reply(sorteio.texto, undefined, { mentions: sorteio.mentions });
        const sorteioMini = talvezSortearMini(msg.from);
        if (sorteioMini) await msg.reply(sorteioMini.texto, undefined, { mentions: sorteioMini.mentions });

        const ehAposta = COMANDOS_APOSTA.includes(comando);
        const totalAntes = ehAposta ? total(conta(msg.from, pessoa, msg)) : 0;
        if (comando === '!cashback') await cashback(msg, pessoa);
        else if (cripto.COMANDOS.includes(comando)) await cripto.executar(msg, conta(msg.from, pessoa, msg), comando, resto);
        else if (gangues.COMANDOS.includes(comando)) await gangues.executar(msg, conta(msg.from, pessoa, msg), comando, resto, pessoa, mencionados);
        else if (luxo.COMANDOS.includes(comando)) await luxo.executar(msg, conta(msg.from, pessoa, msg), comando, resto, pessoa, mencionados);
        else if (pacto.COMANDOS.includes(comando)) await pacto.executar(msg, conta(msg.from, pessoa, msg), comando, resto);
        else if (APELIDOS[comando]) await trabalho(msg, pessoa, APELIDOS[comando]);
        else if (comando === '!presente' || comando === '!presentes') await presenteDeNatal(msg, pessoa);
        else if (['!trabalhartudo', '!trampotudo', '!farmar'].includes(comando)) await trabalharTudo(msg, pessoa, resto.join(' '));
        else if (['!saldo', '!carteira', '!money'].includes(comando)) await saldo(msg, pessoa, mencionados[0]);
        else if (comando === '!ricos') await ricos(msg);
        else if (comando === '!pix') await pix(msg, pessoa, mencionados[0], resto.find((r) => /^\d+$/.test(r)));
        else if (comando === '!blackjack' || comando === '!bj') await blackjack(msg, pessoa, resto[0]);
        else if (comando === '!pedir' || comando === '!hit') await pedir(msg, pessoa);
        else if (comando === '!parar' || comando === '!stand') await parar(msg, pessoa);
        else if (comando === '!agiota') await agiota(msg, pessoa);
        else if (comando === '!emprestimo' || comando === '!empréstimo') await emprestimo(msg, pessoa, resto[0]);
        else if (comando === '!pagar') await pagar(msg, pessoa, resto[0]);
        else if (comando === '!depositar' || comando === '!dep') await depositar(msg, pessoa, resto[0]);
        else if (comando === '!sacar' || comando === '!saque') await sacar(msg, pessoa, resto[0]);
        else if (comando === '!roubar' || comando === '!rob') await roubar(msg, pessoa, mencionados[0]);
        else if (['!vingar', '!vinganca', '!vingança'].includes(comando)) await vingar(msg, pessoa);
        else if (['!hall', '!ricosgeral', '!rankgeral'].includes(comando)) await hall(msg);
        else if (comando === '!temporada' || comando === '!season') await verTemporada(msg, pessoa);
        else if (['!slot', '!slots', '!cacaniquel'].includes(comando)) await slot(msg, pessoa, resto[0]);
        else if (comando === '!coinflip' || comando === '!moeda') await coinflip(msg, pessoa, resto);
        else if (comando === '!cara' || comando === '!coroa') await coinflip(msg, pessoa, [comando.slice(1), ...resto]);
        else if (comando === '!mercado') await mercado(msg, pessoa, resto[0]);
        else if (comando === '!loteria') await loteria(msg, pessoa);
        else if (comando === '!miniloteria') await miniLoteria(msg, pessoa);
        else if (comando === '!minibilhete' || comando === '!minibilhetes') await comprarMini(msg, pessoa, resto[0]);
        else if (comando === '!bilhete' || comando === '!bilhetes') await comprarBilhete(msg, pessoa, resto[0]);
        else if (comando === '!cambio' || comando === '!câmbio') await cambio(msg, pessoa, resto[0]);
        else if (comando === '!serasa') await serasa(msg, mencionados[0], resto.find((r) => /^(\d+|tudo|all|limpar)$/i.test(r)));
        else if (comando === '!reviver' || comando === '!ressuscitar') await reviver(msg, mencionados[0], resto.find((r) => /^\d+$/.test(r)));
        else if (comando === '!darmoney' || comando === '!dardinheiro') {
            let alvo = mencionados[0];
            if (!alvo && msg.hasQuotedMsg) { const citada = await msg.getQuotedMessage().catch(() => null); alvo = citada && idDe(citada.author || citada.from); }
            await darMoney(msg, alvo, resto.find((r) => /^[\d.]+$/.test(r)));
        }
        else if (comando === '!isentar' || comando === '!desisentar') {
            let alvo = mencionados[0];
            if (!alvo && msg.hasQuotedMsg) { const citada = await msg.getQuotedMessage().catch(() => null); alvo = citada && idDe(citada.author || citada.from); }
            await isentar(msg, alvo, comando === '!isentar');
        }
        else if (comando === '!adiantar') await adiantar(msg, mencionados[0], resto.find((r) => /^\d+$/.test(r)));
        else if (await extras.executar(msg, client, pessoa, comando, resto, mencionados)) { /* comandos novos */ }
        else await msg.reply(AJUDA);
        if (ehAposta) { anotarAposta(conta(msg.from, pessoa, msg), totalAntes); salvar(); }
    } catch (erro) {
        console.error(`❌ Erro na economia (${comando}): ${erro.message || erro}`);
    }
    return true;
}

// Usado pelo Lobisomem: dá dinheiro pro vencedor (usa a conta que a pessoa já tem, se tiver).
// Devolve false se a economia estiver desligada no grupo.
function darDinheiro(grupoId, ids, valor, nome) {
    if ((dados.gruposDesligados || []).includes(grupoId)) return false;
    const g = dados.grupos[grupoId] || {};
    const id = ids.find((x) => g[x]) || ids[0];
    if (!id) return false;
    const c = conta(grupoId, id);
    if (!c.nome && nome) c.nome = nome;
    c.saldo += valor;
    salvar();
    return true;
}

// Passa as funções daqui pro arquivo dos comandos novos
const API = {
    TRABALHOS, dados, salvar, conta, tirar, total, dinheiro, entre, tempoTexto, bloqueio, lerAposta, marcar, sortear,
    semAcento: (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
};
extras.iniciar(API);
pacto.iniciar(API);
cripto.iniciar(API, extras.ganhar);
luxo.iniciar(API, extras.ganhar);
gangues.iniciar(API);

// Resumo pro !perfil (não cria conta: quem nunca jogou devolve null)
function resumoPerfil(pessoa, grupo) {
    const contas = (dados.grupos || {})[grupo] || {};
    const c = contas[pessoa];
    if (!c) return null;
    const ranking = Object.entries(contas).map(([id, x]) => [id, patrimonio(x)]).sort((a, b) => b[1] - a[1]);
    const gangue = c.gangue && ((dados.gangues || {})[grupo] || {})[c.gangue];
    const emprego = extras.empregoDe(c);
    return {
        patrimonio: patrimonio(c),
        posicao: ranking.findIndex(([id]) => id === pessoa) + 1,
        jogadores: ranking.length,
        emprego: `${emprego.emoji} ${emprego.nome}`,
        gangue: gangue ? gangue.nome : null,
        preso: !!(c.bloqueadoAte && c.bloqueadoAte > Date.now()),
    };
}

module.exports = { comandosEconomia, pontos, darDinheiro, resumoPerfil, dinheiro };
