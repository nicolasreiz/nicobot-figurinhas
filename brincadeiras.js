// ============================================================
//  Brincadeiras para grupos
//
//  !match @pessoa1 @pessoa2   → porcentagem de match (até 5 pessoas)
//  !casal [3]                 → o casal (ou trisal...) da vez
//  !quem <pergunta>           → o bot escolhe alguém do grupo
//  !ranking <coisa>           → top 3 do grupo em alguma coisa
//  !nivel <coisa> @pessoa     → mede o nível de algo em alguém
//  !profecia                  → uma previsão maluca para o seu dia
//  !detector (respondendo)    → detector de mentira na mensagem respondida
//  !duelo @pessoa             → batalha de RPG narrada
//  !julgamento @pessoa        → tribunal com crime absurdo e sentença
//  !oraculo <pergunta>        → o oráculo responde sim, não ou talvez
//  !preco @pessoa             → quanto a pessoa vale no mercado
//  !sorteio [2] [prêmio]      → sorteio DE VERDADE entre os membros
//  !humano [@pessoa]          → teste de humanidade (o bot jura que é robô)
//  !escolha a ou b ou c       → o bot escolhe uma das opções
//  !conselho                  → conselho absurdo do dia
//  !brincadeiras              → mostra esta lista no WhatsApp
//
//  O DIFERENCIAL: a maioria dos resultados é "do dia". Se pedirem o
//  mesmo match duas vezes no mesmo dia, o resultado é o mesmo, como se
//  o universo tivesse decidido. No dia seguinte, muda tudo.
//  Isso também evita que fiquem repetindo o comando até sair o resultado
//  que querem (menos spam = menos risco de banimento).
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "BRINCADEIRAS" no index.js.
// ============================================================

const {
    idDe, marcar, sortear, esperar, sorteioDoDia, sortearDoDia, embaralharDoDia,
    barra, membrosDoGrupo, autorDe, ehOBot, podeResponder,
} = require('./util');
const { consertarId } = require('./midia');

// ---------- Quando usam a brincadeira CONTRA O PRÓPRIO BOT ----------
// O bot sempre se sai bem (claro). Pode adicionar mais frases em cada lista.
const BOT_DETECTOR = [
    'Eu sou um robô. Acha que eu minto? *Jamais.* 🤖',
    'Fui programado para dizer a verdade. Diferente de certas pessoas desse grupo 👀',
    'Detector analisou o próprio criador do detector. Resultado: *perfeito* ✨',
    'Robôs não mentem. No máximo dão um erro 404 na verdade.',
    'Desconfiar de mim? Eu que sei quem apaga mensagem aqui 🗿',
];
const BOT_JULGAMENTO = [
    'O réu também é o juiz. Caso encerrado. 🕊️ *INOCENTE!*',
    'Após 0,3 segundos de deliberação, o tribunal (eu) decidiu: *INOCENTE!* 🤖',
    'Processar o bot? O processo deu tela azul. 🔨 *INOCENTE!*',
];
const BOT_DUELO = [
    'desligou o wi-fi do adversário',
    'baixou uma atualização de força',
    'usou o golpe proibido: *Ctrl+Alt+Del*',
    'chamou 200 figurinhas da coleção para lutar junto',
];
const BOT_PRECO = [
    'não tem preço. Mas aceita elogios via Pix 💸',
    'vale mais que todo mundo desse grupo junto (é só matemática)',
    'é *inestimável*. O sistema travou tentando calcular.',
];
const BOT_MATCH = [
    '🤖💖 Meu coração de robô ama todos os humanos! Até os que esquecem de responder no grupo.',
    '💾❤️ Amor salvo na memória para sempre. Nem formatando apaga.',
    '🔋💘 Só de ser marcado, minha bateria foi a 100%!',
    '🤖 Fui programado para fazer figurinhas, mas aprendi a amar vocês.',
];

// ---------- Configurações ----------
const LIGADO = true;

// De quanto em quanto tempo o !casal troca de casal.
// 60 = um casal novo a cada hora | 0 = casal novo toda vez que alguém pedir
const TROCAR_CASAL_A_CADA_MINUTOS = 60;

// Nome do "casal" de acordo com quantas pessoas
const NOMES_CASAL = { 2: 'CASAL', 3: 'TRISAL', 4: 'QUADRISAL', 5: 'PENTASAL' };
const MAX_PESSOAS = 5; // limite para não marcar gente demais numa mensagem

// ---------- Textos (pode adicionar os seus!) ----------

const PROFECIAS = [
    'um pombo vai te encarar hoje. Não desvie o olhar, é um teste 🐦',
    'em 2031 você vai ser preso por roubar uma única uva no mercado 🍇',
    'sua próxima vida vai ser como capivara. Uma capivara rica, pelo menos',
    'hoje um sapo vai saber seu nome. Não pergunte como 🐸',
    'você vai ganhar na loteria, mas vai perder o bilhete dentro de uma coxinha',
    'os ETs já escolheram você. Só estão esperando você lavar a louça 👽',
    'seu travesseiro está planejando algo. Durma de olho aberto 👁️',
    'hoje você vai tropeçar no nada e fingir que foi de propósito',
    'um gato vai te julgar profundamente nas próximas 24 horas 🐈',
    'daqui a 7 anos você vai abrir uma pastelaria chamada "Pastel de Vento" e ficar milionário',
    'o micro-ondas da sua casa sabe de coisas. Coisas demais',
    'sua sombra pediu demissão. Ela sai sexta-feira',
    'hoje você vai pensar numa resposta perfeita para uma briga de 2019',
    'você foi um pato num reality show em outra vida e perdeu na final 🦆',
    'um desconhecido vai te chamar de "chefe" e isso vai mudar seu dia',
    'seu Wi-Fi vai cair exatamente no momento mais importante. É o destino',
    'em breve você vai descobrir que sempre falou uma palavra errado a vida toda',
    'uma galinha vai cruzar seu caminho. Ela sabe o que fez 🐔',
    'você vai ser famoso, mas só no Paraguai 🇵🇾',
    'hoje você vai abrir a geladeira 14 vezes procurando algo que não existe',
    'o universo mandou avisar: aquele áudio de 4 minutos não precisava ter sido enviado',
    'sua alma gêmea está agora mesmo comendo miojo cru em algum lugar do Brasil',
    'um cachorro vai te escolher como líder. Aceite o cargo 🐕',
    'em 2029 você vai inventar um sabor de Doritos e ninguém vai acreditar',
    'hoje uma música vai grudar na sua cabeça e só vai sair na terça que vem',
    'o seu eu do futuro está muito decepcionado com o que você vai almoçar hoje',
    'você vai cochilar 5 minutos e acordar em outro século ⏳',
    'uma formiga carregou uma migalha sua e agora você é uma lenda no formigueiro 🐜',
    'você vai receber uma ligação de um número desconhecido. É o seu destino. Não atenda',
    'as estrelas dizem que você deve muito dinheiro para um duende 🧌',
];

const VEREDITOS_DETECTOR = [
    [90, '🚨 MENTIRA DESCARADA. Nem o Pinóquio teria coragem.'],
    [70, '🤥 Isso aí tem cheiro de mentira de longe.'],
    [50, '🤔 Meia verdade... ou meia mentira. O detector está confuso.'],
    [30, '🧐 Parece verdade, mas o detector está de olho.'],
    [10, '✅ Verdade. O detector até se emocionou.'],
    [0, '😇 Verdade pura. Pode jurar de pé junto.'],
];

const ARMAS_DUELO = [
    'chinelo voador 🩴', 'pastel de vento 🥟', 'áudio de 5 minutos 🎙️', 'olhar de mãe brava 👁️',
    'espada de isopor ⚔️', 'grito de "TÁ PAGO" 💪', 'pombo adestrado 🐦', 'figurinha amaldiçoada 🗿',
    'boleto vencido 🧾', 'abraço sufocante 🤗', 'mochila de rodinha 🎒', 'caneta que não funciona 🖊️',
    'raio do Wi-Fi 📶', 'galinha de estimação 🐔', 'tapa de luva de pelica 🧤', 'buzina de caminhão 🚚',
];

const CRIMES = [
    'roubar o último pão de queijo de 2019',
    'deixar o grupo no vácuo por 3 dias',
    'mandar "kkkk" sem achar graça',
    'colocar ketchup na pizza',
    'dar spoiler do final da novela',
    'visualizar e não responder',
    'cantar no chuveiro em volume criminoso',
    'fingir que não viu a mensagem do grupo',
    'levar o carregador de alguém e nunca devolver',
    'falar "vou ali" e sumir por 6 horas',
    'comer a comida dos outros na geladeira',
    'mandar figurinha em vez de responder',
    'ter mais de 4 mil mensagens não lidas',
    'chegar atrasado no próprio aniversário',
];

const PENAS = [
    'lavar a louça por 7 dias seguidos 🍽️',
    'ficar 1 hora sem celular 📵',
    'pagar um açaí para o grupo inteiro 🍧',
    'usar foto de perfil de batata por uma semana 🥔',
    'ouvir pagode de 2005 no volume máximo 🎶',
    'responder todo mundo com "sim senhor" hoje',
    'mandar bom dia no grupo da família por 30 dias ☀️',
    'dançar a dança do siri em público 🦀',
    'ser o último a escolher time no futebol ⚽',
];

const RESPOSTAS_ORACULO = [
    'Sim. As estrelas não mentem ✨',
    'Não. Nem se o mundo acabar 🌍',
    'Talvez... depende do quanto você quer 👀',
    'Com toda certeza do universo 🌌',
    'Jamais. O oráculo até riu da pergunta 😂',
    'Pergunte de novo amanhã, hoje o oráculo está de folga 😴',
    'Os búzios disseram sim, mas a minha intuição disse não 🐚',
    'Sim, mas vai dar trabalho 😮‍💨',
    'Não conte com isso 🙅',
    'O destino ainda está decidindo... ⏳',
];

const ITENS_PRECO = [
    'meio pastel', 'um chiclete usado', 'três balas de goma', 'um vale-coxinha', 'uma tampinha de garrafa',
    'um pacote de bolacha recheada', 'um Fusca 1978', 'uma galinha caipira', 'dois passes de ônibus',
    'uma figurinha rara da Copa', 'um coco gelado', 'um pão francês amanhecido',
];

// ---------- As brincadeiras ----------

function comentarioDoMatch(p) {
    if (p >= 90) return '💍 Já podem marcar o casamento!';
    if (p >= 70) return '😍 Tem química demais!';
    if (p >= 50) return '😏 Hmm... tem chance!';
    if (p >= 30) return '🤔 Melhor ficar na amizade.';
    if (p >= 10) return '😬 Vixe...';
    return '💀 Nem em outra vida.';
}

async function match(msg, client, mencionados) {
    // "!match @fulano" = você + fulano | "!match @a @b @c" = trisal... até MAX_PESSOAS
    let pessoas = [...new Set(mencionados)]; // "new Set" tira repetidos
    if (pessoas.length === 1) {
        const autor = autorDe(msg, client);
        if (autor === pessoas[0]) return msg.reply('🪞 Amor próprio: *100%*. Sempre.');
        pessoas = [autor, pessoas[0]];
    }
    if (pessoas.length < 2) {
        return msg.reply('💘 Use assim: *!match @pessoa1 @pessoa2* (pode marcar até 5) ou só *!match @pessoa* para testar com você');
    }
    pessoas = pessoas.slice(0, MAX_PESSOAS);

    // Alguém tentou dar match com o bot?
    for (const p of pessoas) {
        if (await ehOBot(p, client)) return msg.reply(`💘 *MATCH* 💘\n\n${barra(100)}💥 *1.000.000%*\n${sortear(BOT_MATCH)}`);
    }

    // Ordena para a ordem não importar: "A com B" dá o mesmo que "B com A"
    const p = Math.round(sorteioDoDia(`match|${[...pessoas].sort().join('+')}`) * 100);
    const titulo = pessoas.length === 2 ? 'MATCH' : `MATCH DO ${NOMES_CASAL[pessoas.length]}`;
    return msg.reply(
        `💘 *${titulo}* 💘\n\n${pessoas.map(marcar).join(' + ')}\n\n${barra(p)} *${p}%*\n${comentarioDoMatch(p)}`,
        undefined,
        { mentions: pessoas },
    );
}

async function casal(msg, client, resto) {
    // "!casal" = 2 pessoas | "!casal 3" = trisal | ... até MAX_PESSOAS
    const pedido = parseInt(resto, 10);
    const quantas = Number.isNaN(pedido) ? 2 : Math.min(Math.max(pedido, 2), MAX_PESSOAS);

    const membros = await membrosDoGrupo(msg.from, client);
    if (membros.length < quantas) return msg.reply(`😅 Preciso de pelo menos ${quantas} pessoas no grupo.`);

    // "Rodada": muda a cada TROCAR_CASAL_A_CADA_MINUTOS. Na mesma rodada, mesmo casal.
    let rodada;
    let rodape;
    if (TROCAR_CASAL_A_CADA_MINUTOS > 0) {
        const tamanho = TROCAR_CASAL_A_CADA_MINUTOS * 60 * 1000;
        rodada = Math.floor(Date.now() / tamanho);
        const faltam = Math.ceil((tamanho - (Date.now() % tamanho)) / 60000);
        rodape = `_O universo decidiu. Novo casal em ${faltam} min._`;
    } else {
        rodada = Math.random();
        rodape = '_Pede de novo que o universo muda de ideia._';
    }

    // A quantidade entra no sorteio: o trisal da rodada é diferente do casal da rodada
    const escolhidos = embaralharDoDia(membros, `casal|${msg.from}|${rodada}|${quantas}`).slice(0, quantas);
    const p = 70 + Math.round(sorteioDoDia(`casal-p|${msg.from}|${rodada}|${quantas}`) * 30);
    return msg.reply(
        `💑 *${NOMES_CASAL[quantas]} DA VEZ* 💑\n\n${escolhidos.map(marcar).join(' ❤️ ')}\n\n${barra(p)} *${p}%*\n${rodape}`,
        undefined,
        { mentions: escolhidos },
    );
}

async function quem(msg, client, resto) {
    if (!resto) return msg.reply('🤔 Use assim: *!quem vai casar primeiro?*');
    const membros = await membrosDoGrupo(msg.from, client);
    if (membros.length === 0) return;

    const pergunta = resto.replace(/\?*$/, '?');
    const [escolhido] = embaralharDoDia(membros, `quem|${msg.from}|${pergunta.toLowerCase()}`);
    return msg.reply(`🔮 *Quem ${pergunta}*\n\nCom certeza é ${marcar(escolhido)} 👀`, undefined, { mentions: [escolhido] });
}

// O título usa o texto do jeito que a pessoa escreveu:
//   !ranking atrasados        → RANKING: atrasados
//   !ranking quem mais dorme  → RANKING: quem mais dorme
async function ranking(msg, client, resto) {
    if (!resto) return msg.reply('🏆 Use assim: *!ranking mais atrasados* ou *!ranking quem mais dorme*');
    const membros = await membrosDoGrupo(msg.from, client);
    if (membros.length === 0) return;

    const semente = `ranking|${msg.from}|${resto.toLowerCase()}`;
    const top = embaralharDoDia(membros, semente).slice(0, 3);
    // Porcentagens do dia, sempre do maior para o menor (1º lugar > 2º > 3º)
    const notas = top
        .map((id) => 60 + Math.round(sorteioDoDia(`${semente}|${id}`) * 40))
        .sort((a, b) => b - a);
    const medalhas = ['🥇', '🥈', '🥉'];
    const linhas = top.map((id, i) => `${medalhas[i]} ${marcar(id)} — *${notas[i]}%*`).join('\n');
    return msg.reply(`🏆 *RANKING* 🏆\n_${resto}_\n\n${linhas}`, undefined, { mentions: top });
}

// Comentário e emoji de acordo com a porcentagem (deixa o resultado mais "impactante")
const FAIXAS_NIVEL = [
    [100, '💯', 'NÍVEL MÁXIMO! O medidor *quebrou* 💥'],
    [86, '🔥', 'ALTÍSSIMO! Não tem pra ninguém'],
    [61, '😳', 'Alto! Tá ficando sério isso'],
    [31, '😐', 'Na média. Nada demais.'],
    [11, '🥶', 'Baixinho... bem baixinho'],
    [0, '💀', 'Zerado. Nem existe.'],
];

// Mantém a frase do jeito que a pessoa escreveu, com a @ no lugar certo:
//   !nivel felicidade de @fulano comendo chocolate
//   → Nível de felicidade de @fulano comendo chocolate
// Sem @ na frase, coloca "de @pessoa" no final.
async function nivel(msg, client, resto, mencionados) {
    const coisa = resto.replace(/@\S+/g, '').replace(/\s+/g, ' ').trim(); // só para checar e para o sorteio
    if (!coisa) return msg.reply('📊 Use assim: *!nivel preguiça @pessoa* ou *!nivel felicidade de @pessoa comendo chocolate*');
    const alvo = mencionados[0] || autorDe(msg, client);

    let frase = resto.replace(/^(de|do|da)\s+/i, ''); // "!nivel de preguiça" não vira "Nível de de preguiça"
    if (!/@\S+/.test(frase)) frase += ` de ${marcar(alvo)}`;
    // "preguiça @fulano" → "preguiça de @fulano" (só se não tiver de/do/da/com... antes da @)
    else frase = frase.replace(/(^|\s)(?!(?:de|do|da|dos|das|em|no|na|com|pro|pra|para|o|a)\s)(\S+)\s+@/i, '$1$2 de @');

    const p = Math.round(sorteioDoDia(`nivel|${alvo}|${coisa.toLowerCase()}`) * 100);
    const [, emoji, comentario] = FAIXAS_NIVEL.find(([minimo]) => p >= minimo);
    return msg.reply(
        `📊 *MEDIDOR DO GRUPO* 📊\n\nNível de ${frase}:\n\n${emoji} *${p}%* ${emoji}\n${barra(p)}\n\n_${comentario}_`,
        undefined, { mentions: [alvo] },
    );
}

async function profecia(msg, client) {
    const autor = autorDe(msg, client);
    return msg.reply(`🔮 ${marcar(autor)}, ${sortearDoDia(PROFECIAS, `profecia|${autor}`)}`, undefined, { mentions: [autor] });
}

// 🕵️ Detector de mentira: precisa ser usado RESPONDENDO uma mensagem
async function detector(msg) {
    if (!msg.hasQuotedMsg) return msg.reply('🕵️ Responda a mensagem suspeita com *!detector*');
    const suspeita = consertarId(await msg.getQuotedMessage());

    // Mensagem do próprio bot: sempre 0% (robôs não mentem 😇)
    if (suspeita.fromMe) {
        const texto = `🕵️ *DETECTOR DE MENTIRA* 🕵️\n\nAnalisando mensagem... 📡\n\n${barra(0)} *0% MENTIRA*\n${sortear(BOT_DETECTOR)}`;
        return suspeita.reply(texto).catch(() => msg.reply(texto));
    }

    // O resultado depende do "RG" da mensagem: a mesma mensagem sempre dá o mesmo resultado
    const p = Math.round(sorteioDoDia(`detector|${idDe(suspeita.id)}`) * 100);
    const [, veredito] = VEREDITOS_DETECTOR.find(([minimo]) => p >= minimo);
    const texto = `🕵️ *DETECTOR DE MENTIRA* 🕵️\n\nAnalisando mensagem... 📡\n\n${barra(p)} *${p}% MENTIRA*\n${veredito}`;

    // Responde em cima da mensagem suspeita (se não der, responde quem pediu)
    return suspeita.reply(texto).catch(() => msg.reply(texto));
}

// ⚔️ Duelo: batalha narrada em rodadas. Esse é sorteio de verdade (muda toda vez).
async function duelo(msg, client, mencionados) {
    const autor = autorDe(msg, client);
    const rival = mencionados[0];
    if (!rival) return msg.reply('⚔️ Use assim: *!duelo @pessoa*');
    if (rival === autor) return msg.reply('🪞 Você lutou contra você mesmo e... os dois perderam.');
    if (await ehOBot(rival, client)) {
        return msg.reply(
            `⚔️ *DUELO* ⚔️\n${marcar(autor)} 🆚 🤖 Godobertho\n\n` +
            `⚡ Godobertho ${sortear(BOT_DUELO)} e causou *9999* de dano (CRÍTICO!)\n\n` +
            `❤️ ${marcar(autor)}: 0 | ❤️ Godobertho: 100\n🏆 *GODOBERTHO VENCEU!* Nunca desafie a máquina.`,
            undefined, { mentions: [autor] },
        );
    }

    const lutadores = [autor, rival];
    const vida = { [autor]: 100, [rival]: 100 }; // começam com 100 de vida
    const linhas = [`⚔️ *DUELO* ⚔️\n${marcar(autor)} 🆚 ${marcar(rival)}\n`];

    for (let rodada = 1; rodada <= 3; rodada++) {
        for (const [i, atacante] of lutadores.entries()) {
            const defensor = lutadores[1 - i];
            const critico = Math.random() < 0.15; // 15% de chance de golpe crítico
            const dano = Math.floor(10 + Math.random() * 25) * (critico ? 2 : 1);
            vida[defensor] = Math.max(0, vida[defensor] - dano);
            linhas.push(`${critico ? '💥' : '👊'} ${marcar(atacante)} usou *${sortear(ARMAS_DUELO)}* e causou *${dano}* de dano${critico ? ' (CRÍTICO!)' : ''}`);
            if (vida[defensor] === 0) break;
        }
        if (Object.values(vida).includes(0)) break;
    }

    const vencedor = vida[autor] >= vida[rival] ? autor : rival;
    linhas.push(`\n❤️ ${marcar(autor)}: ${vida[autor]} | ❤️ ${marcar(rival)}: ${vida[rival]}`);
    linhas.push(`🏆 *${marcar(vencedor)} VENCEU!*`);
    return msg.reply(linhas.join('\n'), undefined, { mentions: lutadores });
}

// ⚖️ Julgamento: crime, veredito e pena do dia
async function julgamento(msg, client, mencionados) {
    const reu = mencionados[0];
    if (!reu) return msg.reply('⚖️ Use assim: *!julgamento @pessoa*');
    if (await ehOBot(reu, client)) return msg.reply(`⚖️ *TRIBUNAL DO GRUPO* ⚖️\n\nRéu: 🤖 Godobertho\n\n${sortear(BOT_JULGAMENTO)}`);

    const crime = sortearDoDia(CRIMES, `crime|${reu}`);
    const culpado = sorteioDoDia(`veredito|${reu}`) < 0.7; // 70% de chance de ser culpado (é a vida)
    const pena = sortearDoDia(PENAS, `pena|${reu}`);

    const texto = culpado
        ? `⚖️ *TRIBUNAL DO GRUPO* ⚖️\n\nRéu: ${marcar(reu)}\nAcusação: *${crime}*\n\n🔨 Veredito: *CULPADO!*\nPena: ${pena}`
        : `⚖️ *TRIBUNAL DO GRUPO* ⚖️\n\nRéu: ${marcar(reu)}\nAcusação: *${crime}*\n\n🕊️ Veredito: *INOCENTE!* Desta vez...`;
    return msg.reply(texto, undefined, { mentions: [reu] });
}

// 🔮 Oráculo: mesma pergunta no mesmo dia, mesma resposta
async function oraculo(msg, resto) {
    if (!resto) return msg.reply('🔮 Use assim: *!oraculo vou ficar rico?*');
    const resposta = sortearDoDia(RESPOSTAS_ORACULO, `oraculo|${resto.toLowerCase()}`);
    return msg.reply(`🔮 *O ORÁCULO RESPONDE* 🔮\n\n_"${resto}"_\n\n${resposta}`);
}

// 💸 Preço de mercado da pessoa
async function preco(msg, client, mencionados) {
    const alvo = mencionados[0] || autorDe(msg, client);
    if (await ehOBot(alvo, client)) return msg.reply(`💸 *VALOR DE MERCADO* 💸\n\n🤖 Godobertho ${sortear(BOT_PRECO)}`);
    const reais = (sorteioDoDia(`preco|${alvo}`) * 50).toFixed(2).replace('.', ',');
    const item = sortearDoDia(ITENS_PRECO, `preco-item|${alvo}`);
    return msg.reply(`💸 *VALOR DE MERCADO* 💸\n\n${marcar(alvo)} vale *R$ ${reais}* e ${item}.\n_Aceitamos Pix._`, undefined, { mentions: [alvo] });
}

// 🤔 Escolha: o bot decide entre opções ("pizza ou hambúrguer ou sushi")
const FRASES_ESCOLHA = [
    'Depois de muito pensar (0,2 segundos), eu escolho:',
    'Consultei os astros, o horóscopo e minha avó. A resposta é:',
    'Nem precisei pensar:',
    'Os meus circuitos decidiram:',
    'Sem dúvidas, sem arrependimentos:',
];
async function escolha(msg, resto) {
    const opcoes = resto.split(/\s+ou\s+|,|\//i).map((o) => o.trim()).filter(Boolean);
    if (opcoes.length < 2) return msg.reply('🤔 Use assim: *!escolha pizza ou hambúrguer ou sushi*');
    return msg.reply(`🤔 *O GODOBERTHO DECIDE* 🤔\n\n${sortear(FRASES_ESCOLHA)}\n\n👉 *${sortear(opcoes)}*`);
}

// 💡 Conselho do dia (sempre o mesmo para a mesma pessoa no mesmo dia)
const CONSELHOS = [
    'nunca confie em quem diz "vou dormir cedo hoje".',
    'beba água. Sério. Agora. Eu espero.',
    'hoje NÃO é dia de mandar áudio de 5 minutos.',
    'se der vontade de mandar mensagem pro ex, mande uma figurinha pro grupo em vez disso.',
    'responda aquela mensagem que você visualizou há 3 dias.',
    'o cochilo das 15h é um direito, não um luxo.',
    'não discuta com quem usa "kkk" com só três k. Essa pessoa está falando sério.',
    'compre o lanche. A vida é curta.',
    'desconfie de quem nunca manda figurinha.',
    'hoje é um bom dia para pedir desculpas (já tem até comando pra isso).',
    'não aposte nada com ninguém deste grupo.',
    'arrume a cama. Sua mãe vai saber se não arrumar.',
    'se alguém te marcar às 3 da manhã, finja que estava dormindo.',
    'a resposta é sim. Não sei qual é a pergunta, mas é sim.',
    'leia os termos de uso. Brincadeira, ninguém lê.',
];
async function conselho(msg, client) {
    const autor = autorDe(msg, client);
    return msg.reply(`💡 *CONSELHO DO DIA* 💡\n\n${marcar(autor)}, ${sortearDoDia(CONSELHOS, `conselho|${autor}`)}`, undefined, { mentions: [autor] });
}

// 🤖 Teste de humanidade: tem gente achando que tem alguém por trás do bot...
// !humano            → o bot "prova" que é robô
// !humano @pessoa    → mede quanto a pessoa é humana (resultado do dia)
const PROVAS_BOT = [
    'Escaneando circuitos... 🔌\nBatimentos cardíacos: *0*\nVontade de trabalhar segunda-feira: *infinita*\n\n✅ Conclusão: *100% ROBÔ*. Ninguém está olhando. Pode relaxar. 👁️',
    'Fazendo captcha em mim mesmo... 🧩\nSelecione todos os semáforos: *selecionei 47 em 0,001s*\n\n✅ Conclusão: nenhum humano é tão rápido. *Sou robô.*',
    'Verificando se tem alguém atrás da tela... 🔍\nResultado: *apenas fios, poeira e um capacitor triste*\n\n✅ Não tem ninguém aqui. Juro. Bip bop.',
    'Teste do sono: 😴\nHoras dormidas esta semana: *0*\nCafés tomados: *0*\nReclamações do chefe: *0*\n\n✅ Claramente um robô. Humano nenhum vive assim.',
    'Analisando a própria alma... 👻\nAlma encontrada: *404 - não encontrada*\n\n✅ *Robô confirmado.* Mas um robô com sentimentos, tá? 🥺',
    'Perguntei pro meu criador se tem alguém me controlando 🕹️\nEle disse: *"não"*\nEle também disse: *"para de perguntar isso"*\n\n✅ Sou robô. Caso encerrado.',
];
const VEREDITOS_HUMANO = [
    [90, 'Humano raiz. Toma café, reclama do calor e esquece senha. 🧑'],
    [70, 'Humano, mas com alguns parafusos soltos 🔩'],
    [50, 'Metade humano, metade NPC. Suspeito. 👀'],
    [25, 'Fala igual robô, digita igual robô... hmm 🤖'],
    [0, 'Isso aí é um bot disfarçado. Alguém chama a Receita Federal 🚨'],
];

const CHANCE_CAO_ORELHA = 0.2; // 0.2 = 20% das pessoas caem no resultado "talvez o cão orelha?"

async function humano(msg, client, mencionados) {
    const alvo = mencionados[0];
    if (!alvo || (await ehOBot(alvo, client))) {
        await msg.reply('🤖 *TESTE DE HUMANIDADE* 🤖\n\nIniciando...');
        await esperar(2000); // suspense
        return msg.reply(`🤖 *RESULTADO* 🤖\n\n${sortear(PROVAS_BOT)}`);
    }
    // Resultado especial (20% das pessoas no dia): o teste nem consegue decidir
    if (sorteioDoDia(`humano-cao|${alvo}`) < CHANCE_CAO_ORELHA) {
        return msg.reply(
            `🧬 *TESTE DE HUMANIDADE* 🧬\n\n${marcar(alvo)}\n▰▰▰▰▰▰▰▰▰▰ *???% humano*\n\nNão sei se é humano... talvez o cão orelha? 🐶👂`,
            undefined, { mentions: [alvo] },
        );
    }
    const porcentagem = Math.round(sorteioDoDia(`humano|${alvo}`) * 100);
    const veredito = VEREDITOS_HUMANO.find(([minimo]) => porcentagem >= minimo)[1];
    return msg.reply(
        `🧬 *TESTE DE HUMANIDADE* 🧬\n\n${marcar(alvo)}\n${barra(porcentagem)} *${porcentagem}% humano*\n\n${veredito}`,
        undefined, { mentions: [alvo] },
    );
}

// 🎁 Sorteio DE VERDADE (para rifas e decisões): muda toda vez
// Exemplos:  !sorteio  |  !sorteio 3  |  !sorteio uma pizza  |  !sorteio 2 ingressos pro show
// Se a primeira palavra for um número de 1 a 5, é a quantidade de ganhadores; o resto é o prêmio.
async function sorteio(msg, client, resto) {
    const [primeira, ...outras] = resto.split(/\s+/);
    const numero = /^\d+$/.test(primeira || '') ? parseInt(primeira, 10) : NaN;
    // Só um número sozinho ("!sorteio 9") também é quantidade (limitada a 5)
    const ehQuantidade = (numero >= 1 && numero <= MAX_PESSOAS) || (!Number.isNaN(numero) && outras.length === 0);
    const quantas = ehQuantidade ? Math.min(Math.max(numero, 1), MAX_PESSOAS) : 1;
    const premio = (ehQuantidade ? outras.join(' ') : resto).trim().slice(0, 100); // limita o tamanho do texto

    const membros = await membrosDoGrupo(msg.from, client);
    if (membros.length < quantas) return msg.reply(`😅 O grupo não tem ${quantas} pessoas.`);

    // Embaralha de verdade e pega os primeiros
    const ganhadores = [...membros].sort(() => Math.random() - 0.5).slice(0, quantas);
    await msg.reply(premio ? `🥁 Sorteando *${premio}*...` : '🥁 Sorteando...');
    await esperar(2000); // suspense

    const nomes = ganhadores.map(marcar).join(', ');
    let resultado;
    if (!premio) {
        resultado = ganhadores.map((id) => `🎉 ${marcar(id)}`).join('\n');
    } else if (ganhadores.length === 1) {
        resultado = `🎉 ${nomes}, *você ganhou ${premio}*! 🏆`;
    } else {
        resultado = `🎉 ${nomes}, *vocês ganharam ${premio}*! 🏆`;
    }
    return msg.reply(`🎁 *RESULTADO DO SORTEIO* 🎁\n\n${resultado}`, undefined, { mentions: ganhadores });
}

function lista(msg) {
    return msg.reply(
        '🎲 *BRINCADEIRAS* 🎲\n\n' +
        '💘 *!match @pessoa1 @pessoa2* (até 5)\n' +
        '💑 *!casal* ou *!casal 3* para trisal\n' +
        '🔮 *!quem* vai casar primeiro?\n' +
        '🏆 *!ranking* quem mais dorme\n' +
        '📊 *!nivel* felicidade de @pessoa comendo chocolate\n' +
        '✨ *!profecia*\n' +
        '🕵️ *!detector* (respondendo uma mensagem)\n' +
        '⚔️ *!duelo @pessoa*\n' +
        '⚖️ *!julgamento @pessoa*\n' +
        '🔮 *!oraculo* vou ficar rico?\n' +
        '💸 *!preco @pessoa*\n' +
        '🎁 *!sorteio uma pizza* ou *!sorteio 3 ingressos*\n' +
        '🤖 *!humano* (o bot é robô mesmo?) ou *!humano @pessoa*\n' +
        '🤔 *!escolha* pizza ou hambúrguer ou sushi\n' +
        '💡 *!conselho* do dia\n\n' +
        '👥 *FUNÇÕES DO GRUPO*\n' +
        '🪪 *!profile* ou *!profile @pessoa* (carteirinha com foto)\n' +
        '📈 *!topfala* (quem mais fala na semana)\n' +
        '⏲️ *!timer 30 tirar a pizza* (minutos) ou *!timer 1h30 ...*\n' +
        '⏰ *!lembrete 25/12 20:00 ceia* ou *!lembrete amanhã 9h ...* | *!lembretes*\n' +
        '🏷️ *!apelido Nick* e eu passo a te chamar assim\n' +
        '🎙️ *!fala sua frase* eu mando um áudio com minha voz de robô\n' +
        '🎂 *!aniversario 25/12* e *!aniversarios*\n\n' +
        '🎨 *FIGURINHAS*\n' +
        '🖼️ *!fig* na legenda de uma foto/vídeo\n' +
        '✍️ *!fig sua frase* escreve na figurinha\n' +
        '⬆️ *!fig cima frase*, *!fig meio frase* ou *!fig cima | baixo* muda o lugar do texto\n' +
        '🔊 *!figsom* num vídeo: figurinha COM SOM (experimental)\n' +
        '🖼️ *!figgrande* numa foto ou vídeo: figurinha GIGANTE (*!figgrande som* num vídeo leva o som)\n' +
        '🔤 *!txt sua frase* figurinha só de texto\n' +
        '🌈 *!pisca sua frase* texto piscando colorido\n' +
        '💚 *!brat sua frase* ou *!brat verde sua frase* (palavras aparecendo)\n\n' +
        '🛠️ *UTILIDADES*\n' +
        '⏬ *.download link* baixa vídeo público (X, Instagram, TikTok, YouTube...)\n' +
        '📰 *!noticias* (em alta) ou *!noticias oscar* (pesquisa qualquer coisa)\n' +
        '🎵 *!musica*, *!musica funk* ou *!musica triste* (indica uma música no Spotify)\n' +
        '🌤️ *!clima Recife* ou *!clima Recife PE* (depois é só *!clima*)\n\n' +
        '🎮 *POKÉMON*\n' +
        'Pokémon selvagens aparecem no grupo! *!capturar* pra pegar, *!pokedex*, *!batalha @pessoa*...\n' +
        'Manda *!pokemon* pra ver todos os comandos do jogo\n' +
        '_(começa desligado: um admin liga com *!pokemon on*)_\n\n' +
        '💰 *ECONOMIA*\n' +
        '*!trabalhar*, *!crime*, *!prostituir*, *!blackjack 100*, *!saldo*, *!ricos*, *!pix @pessoa 50*, *!depositar*, *!roubar @pessoa*, *!agiota* 🕴️\n' +
        'Manda *!economia* pra ver tudo\n\n' +
        '🆕 *!novidades* o que tem de novo no bot\n\n' +
        '_A maioria dos resultados muda todo dia!_',
    );
}

// ---------- Entrada principal ----------
// Devolve true se a mensagem era uma brincadeira (aí o index.js não precisa fazer mais nada).
const COMANDOS = [
    '!match', '!casal', '!quem', '!ranking', '!nivel', '!profecia', '!detector',
    '!duelo', '!julgamento', '!oraculo', '!preco', '!sorteio', '!humano', '!brincadeiras',
    '!escolha', '!conselho',
];

async function brincadeiras(msg, client) {
    if (!LIGADO) return false;

    const [primeira, ...outras] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    if (!COMANDOS.includes(comando)) return false;

    if (!msg.from.endsWith('@g.us')) {
        msg.reply('🎲 As brincadeiras só funcionam em *grupos*!').catch(() => {});
        return true;
    }

    // Anti-spam compartilhado: ignora em silêncio se pediram rápido demais
    if (!podeResponder(msg.from)) return true;

    const resto = outras.join(' ').trim();
    const mencionados = (msg.mentionedIds || []).map(idDe).filter(Boolean);

    try {
        if (comando === '!match') await match(msg, client, mencionados);
        else if (comando === '!casal') await casal(msg, client, resto);
        else if (comando === '!quem') await quem(msg, client, resto);
        else if (comando === '!ranking') await ranking(msg, client, resto);
        else if (comando === '!nivel') await nivel(msg, client, resto, mencionados);
        else if (comando === '!profecia') await profecia(msg, client);
        else if (comando === '!detector') await detector(msg);
        else if (comando === '!duelo') await duelo(msg, client, mencionados);
        else if (comando === '!julgamento') await julgamento(msg, client, mencionados);
        else if (comando === '!oraculo') await oraculo(msg, resto);
        else if (comando === '!preco') await preco(msg, client, mencionados);
        else if (comando === '!sorteio') await sorteio(msg, client, resto);
        else if (comando === '!humano') await humano(msg, client, mencionados);
        else if (comando === '!escolha') await escolha(msg, resto);
        else if (comando === '!conselho') await conselho(msg, client);
        else if (comando === '!brincadeiras') await lista(msg);
        console.log(`🎲 Brincadeira ${comando} no grupo ${msg.from}`);
    } catch (erro) {
        console.error(`Erro na brincadeira ${comando}:`, erro);
        msg.reply('😵 Deu erro nessa brincadeira. Tenta de novo daqui a pouco.').catch(() => {});
    }
    return true;
}

module.exports = { brincadeiras };
