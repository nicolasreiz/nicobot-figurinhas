// ============================================================
//  Funções úteis para grupos
//
//  Boas-vindas        → recebe quem entra no grupo
//  !topfala           → ranking de quem mais mandou mensagem na semana
//  !timer 30 texto → avisa daqui a 30 min (ou 1h30) | !lembrete 25/12 20:00 texto → data e hora | !lembretes lista
//  !aniversario 25/12 → cadastra seu aniversário (o bot dá parabéns no dia)
//  !aniversarios      → lista os próximos aniversários do grupo
//  !profile [@pessoa] → carteirinha com foto de perfil e ficha do dia (!perfil também)
//  !apagarfig         → (respondendo uma figurinha) tira ela da coleção do bot
//
//  Os dados que precisam sobreviver a um reinício (aniversários e contagem
//  de mensagens) ficam na pasta "dados", que NÃO vai para o GitHub.
//
//  Para remover: apague este arquivo e as linhas marcadas com "GRUPOS"
//  no index.js.
// ============================================================

const fs = require('fs');
const path = require('path');
const {
    idDe, marcar, sortear, esperar, autorDe, podeResponder, lerDados, salvarDados, ehOBot,
    linkDaFotoDePerfil, sorteioDoDia, sortearDoDia, barra,
} = require('./util');
const { baixarMidia, consertarId } = require('./midia');
const { removerDaColecao } = require('./interacoes');
const { MessageMedia } = require('whatsapp-web.js');

// ---------- Configurações ----------
const BOAS_VINDAS_LIGADO = true;
// ⚠️ TESTE: true = "!profile @pessoa" também pode virar figurinha da foto da OUTRA pessoa.
// Depois do teste, volte para false (figurinha se espalha fácil e pode gerar denúncia).
const PROFILE_FIGURINHA_DE_OUTROS = true;
const BOAS_VINDAS_COM_FOTO = true;     // manda a foto de perfil de quem entrou (se a pessoa tiver e deixar pública)
const ANIVERSARIOS_LIGADO = true;
const MAX_LEMBRETES_POR_GRUPO = 5;     // evita alguém encher o grupo de lembretes
const HORA_PARABENS = 9;               // a partir de que horas o bot manda parabéns

const BOAS_VINDAS = [
    'chegou chegando! Manda uma figurinha pra provar que é humano 🗿',
    'bem-vindo(a)! Aqui a gente fala muito e resolve pouco 😎',
    'entrou no grupo mais caótico do WhatsApp. Boa sorte 🍀',
    'seja bem-vindo(a)! As regras são: não tem regras (mas respeita geral) 🤝',
    'apareceu! O grupo estava sentindo sua falta (mentira, nem te conhecia) 👀',
    'bem-vindo(a)! Digita *!profecia* pra saber o seu destino 🔮',
];

// ---------- Contador de mensagens (para o !topfala) ----------

// Segunda-feira da semana atual, no formato 2026-11-02. Muda toda semana.
function inicioDaSemana() {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // volta até a segunda-feira
    return d.toLocaleDateString('sv-SE');
}

let contagem = lerDados('contagem', { semana: inicioDaSemana(), grupos: {} });
let contagemMudou = false;

// Chamado a cada mensagem: soma +1 para quem mandou (só em grupos, sem contar o bot)
function registrarMensagem(msg) {
    if (!msg.from.endsWith('@g.us') || msg.fromMe) return;
    const pessoa = idDe(msg.author);
    if (!pessoa) return;

    if (contagem.semana !== inicioDaSemana()) contagem = { semana: inicioDaSemana(), grupos: {} }; // semana nova: zera
    const grupo = (contagem.grupos[msg.from] = contagem.grupos[msg.from] || {});
    grupo[pessoa] = (grupo[pessoa] || 0) + 1;
    contagemMudou = true; // salva no arquivo depois (ver iniciarVigiasGrupos)
}

// Quantas mensagens a pessoa mandou no grupo nesta semana (usado pelo "falador" do humano.js)
function mensagensNaSemana(grupoId, pessoa) {
    if (contagem.semana !== inicioDaSemana()) return 0;
    return (contagem.grupos[grupoId] || {})[pessoa] || 0;
}

async function topfala(msg) {
    if (contagem.semana !== inicioDaSemana()) contagem = { semana: inicioDaSemana(), grupos: {} };
    const grupo = contagem.grupos[msg.from] || {};

    // Object.entries transforma { pessoa: 10 } em [[pessoa, 10]] para dar para ordenar
    const top = Object.entries(grupo).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (top.length === 0) return msg.reply('📈 Ainda não contei nenhuma mensagem nesta semana.');

    const medalhas = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    const linhas = top.map(([id, n], i) => `${medalhas[i]} ${marcar(id)} — ${n} mensagens`).join('\n');
    return msg.reply(`📈 *QUEM MAIS FALA (semana)* 📈\n\n${linhas}\n\n_Conta desde que o bot ligou. Zera toda segunda._`,
        undefined, { mentions: top.map(([id]) => id) });
}

// ---------- !profile: carteirinha do grupo ----------
// Manda a foto de perfil da pessoa com uma "ficha" engraçada embaixo.
// !profile → a sua | !profile @pessoa → a de outra pessoa
const CLASSES = ['Lenda 🏆', 'Raro 💎', 'Épico 🟣', 'Comum ⚪', 'NPC 🤖', 'Chefão final 👹', 'Easter egg 🥚',
    'Personagem secundário 🎬', 'Figurante sem fala 🧍', 'Bug no sistema 🐛', 'DLC paga 💳', 'Tutorial que ninguém pulou 📖',
    'Boss de fase fácil 🐌', 'Mascote do grupo 🐶', 'Versão pirata 🏴‍☠️', 'Edição de colecionador 📦', 'Patch de correção 🩹',
    'Main character 🌟', 'Vilão da novela 🦹', 'Modo demo ⏳', 'Lag humano 📶', 'Item lendário perdido 🗝️'];
const HUMORES = ['Pistola 😡', 'Apaixonado(a) 😍', 'Com sono 😴', 'Fofoqueiro(a) 👀', 'Plena(o) 😌', 'Faminto(a) 🍔',
    'Dramático(a) 🎭', 'Caótico(a) 🌪️', 'Carente 🥺', 'No modo econômico 🔋', 'Pensando na vida 🤔', 'Rico(a) (mentira) 💸',
    'Ansioso(a) pra nada ⏰', 'Rindo de áudio antigo 😂', 'Com 3% de bateria social 🪫', 'Fingindo que trabalha 💻',
    'Querendo sumir pra Islândia 🧊', 'Em crise existencial às 3h 🌙', 'Pagando de misterioso(a) 🕶️', 'Sobrevivendo à base de café ☕',
    'Esperando o Pix que nunca vem 💀', 'Vibe de protagonista de clipe 🎧', 'Com saudade do que nem viveu 🥲', 'Modo goblin ativado 👺',
    'Delulu (é a solução) 🦄', 'Ofendido(a) com figurinha 😤', 'Em modo avião emocional ✈️'];
const SUPERPODERES = ['ler mensagem e não responder', 'dormir em qualquer lugar', 'achar fofoca em 3 segundos',
    'sumir quando tem conta pra pagar', 'mandar áudio de 5 minutos', 'rir de qualquer coisa', 'comer sem engordar',
    'aparecer só quando tem comida', 'chegar atrasado(a) com estilo', 'mandar figurinha na hora certa',
    'digitar e apagar 14 vezes', 'ficar online sem falar nada', 'responder "kkk" pra tudo', 'perder no cassino com confiança',
    'achar meme de 2016 no rolo da câmera', 'transformar qualquer assunto em fofoca', 'prometer que vai dormir cedo',
    'cancelar plano em cima da hora', 'entender áudio com barulho de ônibus', 'virar especialista em tudo pelo TikTok'];
const RED_FLAGS = ['responde "ok." com ponto final', 'manda "oi" e some', 'curte story de 2019', 'diz "vou ver" e nunca vê',
    'grita "PRIMEIRO" em tudo', 'manda áudio de 30s pra dizer "sim"', 'deixa 300 abas abertas', 'aposta tudo no !slot',
    'chama todo mundo de "mano" até a avó', 'fala "na moral" antes de mentir', 'nunca devolve a caneta', 'escuta áudio em 2x e reclama',
    'acha que figurinha é resposta', 'tem 40 mil e-mails não lidos', 'some quando o grupo decide quem paga', 'coloca ketchup na pizza'];
const FRASES_DO_DIA = ['"Hoje eu acordei e escolhi o caos."', '"Não sou preguiçoso(a), tô em modo economia."', '"Se der errado, a culpa é do bot."',
    '"Meu signo é o grupo."', '"Tô de boa, só não tô bem."', '"Amanhã eu começo."', '"Eu não erro, eu faço lore."',
    '"Confia." (não confie)', '"Ninguém me entende, nem eu."', '"Vim pela fofoca, fiquei pelo meme."', '"Fé no pai que o Pix sai."',
    '"Eu só queria um cochilo de 4 horas."', '"Já volto." (não voltou)', '"Gastei tudo, mas foi por uma boa causa: eu."'];

const MINIMO_DESTAQUE_ECONOMIA = 10000; // com menos que isso, a economia nem aparece no perfil
// Destaques de verdade (economia e Pokémon do grupo). Se o jogo não existir/der erro, só não aparece.
function destaquesDoPerfil(alvo, grupo) {
    const linhas = [];
    try {
        const economia = require('./economia');
        const eco = economia.resumoPerfil(alvo, grupo);
        if (eco && eco.patrimonio >= MINIMO_DESTAQUE_ECONOMIA) {
            const medalha = ['🥇', '🥈', '🥉'][eco.posicao - 1] || '📊';
            linhas.push(`${medalha} ${eco.posicao}º mais rico(a) do grupo (de ${eco.jogadores}) · ${economia.dinheiro(eco.patrimonio)}`);
            linhas.push(`💼 ${eco.emprego}${eco.gangue ? ` · ⚔️ gangue *${eco.gangue}*` : ''}${eco.preso ? ' · 🚔 *preso(a) agora*' : ''}`);
        }
    } catch (erro) { /* economia desligada ou com erro: segue sem */ }
    try {
        const poke = require('./pokemon').resumoPerfil(alvo, grupo);
        if (poke) {
            linhas.push(`🔴 ${poke.quantos} Pokémon${poke.lendarios ? ` · 🌟 ${poke.lendarios} lendário(s)` : ''}${poke.shinies ? ` · ✨ ${poke.shinies} shiny` : ''}`);
            linhas.push(`💪 Mais forte: ${poke.melhor}`);
            const conquistas = [poke.vitorias && `${poke.vitorias} vitórias`, poke.insignias && `🏅 ${poke.insignias}/8 insígnias`, poke.campeao && `👑 campeão da Liga ${poke.campeao}x`].filter(Boolean);
            if (conquistas.length) linhas.push(`🏆 ${conquistas.join(' · ')}`);
        }
    } catch (erro) { /* idem */ }
    return linhas;
}

async function perfil(msg, client) {
    const mencionados = (msg.mentionedIds || []).map(idDe).filter(Boolean);
    const alvo = mencionados[0] || autorDe(msg, client);
    const semente = `perfil|${alvo}`;

    const mensagens = ((contagem.grupos[msg.from] || {})[alvo]) || 0;
    const niver = (aniversarios.grupos[msg.from] || {})[alvo];
    const humanidade = Math.round(sorteioDoDia(`humano|${alvo}`) * 100); // igual ao !humano
    const aura = Math.round(sorteioDoDia(`${semente}|aura`) * 100);
    const cringe = Math.round(sorteioDoDia(`${semente}|cringe`) * 100);
    const destaques = destaquesDoPerfil(alvo, msg.from);

    const ficha =
        `🪪 *CARTEIRINHA DO GRUPO* 🪪\n\n` +
        `👤 ${marcar(alvo)}\n` +
        `🏷️ Classe: *${sortearDoDia(CLASSES, `${semente}|classe`)}*\n` +
        `🎭 Humor de hoje: *${sortearDoDia(HUMORES, `${semente}|humor`)}*\n` +
        `🦸 Superpoder: *${sortearDoDia(SUPERPODERES, `${semente}|poder`)}*\n` +
        `🚩 Red flag: *${sortearDoDia(RED_FLAGS, `${semente}|redflag`)}*\n` +
        `💭 Frase do dia: _${sortearDoDia(FRASES_DO_DIA, `${semente}|frase`)}_\n\n` +
        `✨ Aura: ${barra(aura)} *${aura}%*\n` +
        `😬 Cringe: ${barra(cringe)} *${cringe}%*\n` +
        `🧬 Humanidade: *${humanidade}%*\n` +
        `💬 Mensagens na semana: *${mensagens}*\n` +
        (niver ? `🎂 Aniversário: *${niver}*\n` : '') +
        (destaques.length ? `\n🌟 *DESTAQUES*\n${destaques.join('\n')}\n` : '') +
        `\n_A ficha muda todo dia (os destaques são de verdade)!_`;

    // Tenta mandar com a foto; se não tiver (ou estiver escondida), vai só o texto
    const foto = await fotoDePerfil(client, alvo, true);
    // Figurinha só se for o próprio perfil (a pessoa pediu a foto dela mesma)
    const ehOProprio = alvo === autorDe(msg, client);
    const podeFigurinha = ehOProprio || PROFILE_FIGURINHA_DE_OUTROS;
    if (foto && (await mandarFotoComTexto(client, msg.from, foto, ficha, [alvo], msg, podeFigurinha))) return;
    return msg.reply(`${ficha}\n_📷 Sem foto: a pessoa não tem ou deixou escondida._`, undefined, { mentions: [alvo] });
}

// Mandar FOTO está dando um erro estranho na biblioteca ("Data passed to getter
// must include an id property"), mas FIGURINHA funciona. Então tentamos 3 jeitos,
// do mais bonito para o mais garantido, e mostramos no terminal qual funcionou.
// msg (opcional) = responder em cima dessa mensagem. Devolve true se mandou a foto.
// podeFigurinha: só true quando a própria pessoa pediu a foto DELA. Figurinha se
// espalha fácil (qualquer um salva e manda pra outros grupos), então nunca
// transformamos o rosto de alguém em figurinha sem ela mesma pedir.
async function mandarFotoComTexto(client, grupoId, foto, texto, mentions, msg = null, podeFigurinha = false) {
    const enviar = (conteudo, opcoes) => (msg ? msg.reply(conteudo, undefined, opcoes) : client.sendMessage(grupoId, conteudo, opcoes));
    const jeitos = [
        ['foto com legenda', async () => enviar(foto, { caption: texto, mentions })],
        ['foto sozinha + texto', async () => {
            await client.sendMessage(grupoId, foto);
            await enviar(texto, { mentions });
        }],
        podeFigurinha && ['figurinha + texto', async () => {
            await enviar(foto, { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' });
            await client.sendMessage(grupoId, texto, { mentions });
        }],
    ].filter(Boolean);
    for (const [nome, tentar] of jeitos) {
        try {
            await tentar();
            console.log(`📸 Foto enviada (jeito: ${nome})`);
            return true;
        } catch (erro) {
            console.log(`ℹ️ Foto falhou (jeito: ${nome}): ${String(erro.message || erro).split('\n')[0]}`);
        }
    }
    return false;
}

// ---------- Lembretes ----------
// Ficam salvos em dados/lembretes.json, então NÃO se perdem se o bot reiniciar.
// Se o bot estava desligado na hora, ele avisa assim que ligar (com um "atrasado").
//
// Jeitos de usar:
//   !lembrete 30 tirar a pizza            → daqui a 30 minutos
//   !lembrete 14:30 reunião               → hoje às 14:30 (ou amanhã, se já passou)
//   !lembrete 14h reunião  |  14h30       → igual
//   !lembrete amanhã 9h academia          → amanhã às 9:00 ("amanhã" sem hora = 9:00)
//   !lembrete 25/12 abrir os presentes    → dia 25/12 às 9:00
//   !lembrete 25/12 20:00 ceia            → dia 25/12 às 20:00 (também: 25/12/2027, "às")
// Os horários são sempre no horário de Brasília (mesmo se o bot rodar num servidor de fora).
let lembretes = lerDados('lembretes', []); // [{ id, grupo, autor, texto, quando }]

const FUSO_BRASILIA = -3;          // horas em relação ao horário mundial (UTC)
const HORA_PADRAO = 9;             // quando a pessoa só passa o dia, avisa às 9:00
const MAX_DIAS_LEMBRETE = 365;     // no máximo 1 ano pra frente

// "Agora" no horário de Brasília, com os campos getUTC* = dia/hora de Brasília
const agoraBrasilia = () => new Date(Date.now() + FUSO_BRASILIA * 3600 * 1000);
// Monta o horário real (em milissegundos) de uma data/hora de Brasília
const quandoBrasilia = (ano, mes, dia, hora, minuto) => Date.UTC(ano, mes - 1, dia, hora - FUSO_BRASILIA, minuto);

// Lê o começo do pedido e descobre QUANDO avisar.
// Devolve { quando, texto } ou { erro }.
function lerQuando(resto) {
    const palavras = resto.trim().split(/\s+/);
    const agora = agoraBrasilia();
    let ano = agora.getUTCFullYear();
    let mes = agora.getUTCMonth() + 1;
    let dia = agora.getUTCDate();
    let hora = null;
    let minuto = 0;
    let temData = false;

    // 1) Só minutos: "30" ou "30min"
    const soMinutos = (palavras[0] || '').match(/^(\d{1,4})(min|m)?$/i);
    if (soMinutos) {
        const minutos = Number(soMinutos[1]);
        if (minutos < 1) return { erro: 'minutos' };
        return { quando: Date.now() + minutos * 60 * 1000, texto: palavras.slice(1).join(' ') };
    }

    // 2) Data: "amanhã" | "hoje" | "25/12" | "25/12/2027"
    const primeira = (palavras[0] || '').toLowerCase();
    if (/^amanh[aã]$/.test(primeira)) {
        const amanha = new Date(Date.UTC(ano, mes - 1, dia + 1));
        [ano, mes, dia] = [amanha.getUTCFullYear(), amanha.getUTCMonth() + 1, amanha.getUTCDate()];
        temData = true;
        palavras.shift();
    } else if (primeira === 'hoje') {
        temData = true;
        palavras.shift();
    } else {
        const data = primeira.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
        if (data) {
            dia = Number(data[1]);
            mes = Number(data[2]);
            if (data[3]) ano = Number(data[3].length === 2 ? '20' + data[3] : data[3]);
            const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
            if (mes < 1 || mes > 12 || dia < 1 || dia > diasNoMes) return { erro: 'data' };
            temData = true;
            palavras.shift();
            // Sem ano e a data já passou este ano → é do ano que vem
            if (!data[3] && quandoBrasilia(ano, mes, dia, 23, 59) < Date.now()) ano += 1;
        }
    }

    // 3) Hora: "14:30" | "14h" | "14h30" | "14hs" (pode ter "às" antes)
    if (/^(à|a)s?$/i.test(palavras[0] || '')) palavras.shift();
    const horario = (palavras[0] || '').toLowerCase().match(/^(\d{1,2})(?::(\d{2})|h(?:s|(\d{2}))?)$/);
    if (horario) {
        hora = Number(horario[1]);
        minuto = Number(horario[2] || horario[3] || 0);
        if (hora > 23 || minuto > 59) return { erro: 'hora' };
        palavras.shift();
    }

    if (!temData && hora === null) return { erro: 'formato' };
    if (hora === null) hora = HORA_PADRAO;

    let quando = quandoBrasilia(ano, mes, dia, hora, minuto);
    // Só a hora e ela já passou hoje → amanhã nesse horário
    if (!temData && quando <= Date.now()) quando += 24 * 3600 * 1000;
    if (quando <= Date.now()) return { erro: 'passado' };
    if (quando - Date.now() > MAX_DIAS_LEMBRETE * 24 * 3600 * 1000) return { erro: 'longe' };

    return { quando, texto: palavras.join(' ') };
}

// "daqui a 30 min" | "hoje às 14:30" | "amanhã às 09:00" | "dia 25/12 às 20:00"
function descreverQuando(quando) {
    const minutos = Math.round((quando - Date.now()) / 60000);
    if (minutos < 60) return `daqui a *${Math.max(1, minutos)} min*`;
    const alvo = new Date(quando + FUSO_BRASILIA * 3600 * 1000);
    const hoje = agoraBrasilia();
    const doisDigitos = (n) => String(n).padStart(2, '0');
    const hora = `${doisDigitos(alvo.getUTCHours())}:${doisDigitos(alvo.getUTCMinutes())}`;
    const diaDe = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const diferencaDias = Math.round((diaDe(alvo) - diaDe(hoje)) / (24 * 3600 * 1000));
    if (diferencaDias === 0) return `*hoje às ${hora}*`;
    if (diferencaDias === 1) return `*amanhã às ${hora}*`;
    const outroAno = alvo.getUTCFullYear() !== hoje.getUTCFullYear() ? `/${alvo.getUTCFullYear()}` : '';
    return `*dia ${doisDigitos(alvo.getUTCDate())}/${doisDigitos(alvo.getUTCMonth() + 1)}${outroAno} às ${hora}*`;
}

async function tocarLembrete(client, lembrete) {
    const atraso = Date.now() - lembrete.quando;
    const aviso = atraso > 2 * 60 * 1000 ? '\n\n_(atrasado, eu tava desligado 😅)_' : '';
    // Tira da lista ANTES de mandar, para não repetir se der erro
    lembretes = lembretes.filter((l) => l.id !== lembrete.id);
    salvarDados('lembretes', lembretes);
    if (atraso > 24 * 60 * 60 * 1000) return; // mais de 1 dia atrasado: nem manda mais
    const titulo = lembrete.tipo === 'timer' ? '⏲️ *TIMER*' : '⏰ *LEMBRETE*';
    await client.sendMessage(lembrete.grupo, `${titulo} de ${marcar(lembrete.autor)}:\n\n${lembrete.texto}${aviso}`, { mentions: [lembrete.autor] });
}

// Chamado quando o bot liga: a cada 20 segundos confere se algum lembrete chegou na hora.
// (Um "relógio" que confere sempre funciona até para lembretes de meses pra frente.)
let relogioLembretes = null;
function retomarLembretes(client) {
    if (relogioLembretes) return;
    if (lembretes.length) console.log(`⏰ ${lembretes.length} lembrete(s) esperando`);
    const conferir = async () => {
        for (const l of lembretes.filter((x) => x.quando <= Date.now())) {
            await tocarLembrete(client, l).catch((e) => console.error('Erro ao mandar lembrete:', e.message || e));
        }
    };
    relogioLembretes = setInterval(conferir, 20 * 1000);
    conferir();
}

const AJUDA_LEMBRETE =
    '⏰ Use assim:\n' +
    '• *!lembrete 14:30 reunião* (hoje às 14:30)\n' +
    '• *!lembrete amanhã 9h academia*\n' +
    '• *!lembrete 25/12 20:00 ceia de natal*\n' +
    '• *!timer 30 tirar a pizza* (daqui a 30 min)\n' +
    '• *!lembretes* mostra os lembretes do grupo';

const AJUDA_TIMER =
    '⏲️ Use assim:\n' +
    '• *!timer 30 tirar a pizza* (30 minutos)\n' +
    '• *!timer 1h30 lavar roupa* (1 hora e meia)\n' +
    '• Pra data e hora, use *!lembrete 25/12 20:00 ceia*';
const MAX_HORAS_TIMER = 24;

// !timer: só tempo ("30", "30min", "2h", "1h30"). Devolve { quando, texto } ou { erro }.
function lerTimer(resto) {
    const [tempo, ...palavras] = resto.trim().split(/\s+/);
    const achado = (tempo || '').toLowerCase().match(/^(?:(\d{1,3})h(?:(\d{1,2})(?:min|m)?)?|(\d{1,4})(?:min|m)?)$/);
    if (!achado) return { erro: 'timer' };
    const minutos = achado[3] ? Number(achado[3]) : Number(achado[1]) * 60 + Number(achado[2] || 0);
    if (minutos < 1) return { erro: 'minutos' };
    if (minutos > MAX_HORAS_TIMER * 60) return { erro: 'timerLongo' };
    return { quando: Date.now() + minutos * 60 * 1000, texto: palavras.join(' ') };
}

// tipo = 'lembrete' (!lembrete, data e hora) ou 'timer' (!timer, minutos)
async function lembrete(msg, client, resto, tipo = 'lembrete') {
    const lido = tipo === 'timer' ? lerTimer(resto) : lerQuando(resto);
    const erros = {
        formato: AJUDA_LEMBRETE,
        minutos: '⏰ Os minutos precisam ser pelo menos 1.',
        data: '⏰ Essa data não existe! Use dia/mês, tipo *25/12*.',
        hora: '⏰ Essa hora não existe! Use tipo *14:30* ou *14h*.',
        passado: '⏰ Esse horário já passou! Eu ainda não sei voltar no tempo 🤖',
        longe: `⏰ Muito longe! Consigo lembrar até ${MAX_DIAS_LEMBRETE} dias pra frente.`,
        timer: AJUDA_TIMER,
        timerLongo: `⏲️ O timer vai até ${MAX_HORAS_TIMER}h. Pra mais tempo, use *!lembrete* com data e hora.`,
    };
    if (lido.erro) return msg.reply(erros[lido.erro]);
    const texto = lido.texto.trim();
    if (!texto) return msg.reply('⏰ Faltou dizer *o que* eu devo lembrar!\n\n' + (tipo === 'timer' ? AJUDA_TIMER : AJUDA_LEMBRETE));

    const ativos = lembretes.filter((l) => l.grupo === msg.from).length;
    if (ativos >= MAX_LEMBRETES_POR_GRUPO) return msg.reply(`⏰ Este grupo já tem ${MAX_LEMBRETES_POR_GRUPO} lembretes esperando. Espera um tocar!`);

    const novo = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        grupo: msg.from,
        autor: autorDe(msg, client),
        texto,
        quando: lido.quando,
        tipo,
    };
    lembretes.push(novo);
    salvarDados('lembretes', lembretes);

    if (tipo === 'timer') {
        // Timer fala o TEMPO ("daqui a 1h30"), não o horário
        const minutos = Math.round((novo.quando - Date.now()) / 60000);
        const horas = Math.floor(minutos / 60);
        const tempo = horas ? `${horas}h${minutos % 60 ? String(minutos % 60).padStart(2, '0') : ''}` : `${minutos} min`;
        return msg.reply(`⏲️ Timer marcado! Daqui a *${tempo}* eu aviso.`);
    }
    return msg.reply(`⏰ Combinado! ${descreverQuando(novo.quando).replace(/^(\*?)(\p{L})/u, (_, asterisco, letra) => asterisco + letra.toUpperCase())} eu aviso.`);
}

// !lembretes → lista os lembretes que estão esperando neste grupo
async function listarLembretes(msg) {
    const doGrupo = lembretes.filter((l) => l.grupo === msg.from).sort((a, b) => a.quando - b.quando);
    if (doGrupo.length === 0) return msg.reply('⏰ Nenhum lembrete esperando neste grupo.\n\n' + AJUDA_LEMBRETE);
    const linhas = doGrupo.map((l) => `• ${descreverQuando(l.quando)}: ${l.texto}`);
    return msg.reply(`⏰ *Lembretes do grupo:*\n\n${linhas.join('\n')}`);
}

// ---------- Aniversários ----------
// Formato guardado: { grupos: { grupoId: { pessoaId: "25/12" } }, parabenizados: { "grupo|pessoa": 2026 } }
let aniversarios = lerDados('aniversarios', { grupos: {}, parabenizados: {} });

async function cadastrarAniversario(msg, client, resto) {
    const encontrado = resto.match(/^(\d{1,2})\/(\d{1,2})$/); // procura algo como 25/12
    if (!encontrado) return msg.reply('🎂 Use assim: *!aniversario 25/12* (dia/mês)');

    const dia = Number(encontrado[1]);
    const mes = Number(encontrado[2]);
    const valido = mes >= 1 && mes <= 12 && dia >= 1 && dia <= new Date(2024, mes, 0).getDate(); // 2024 tem 29/02
    if (!valido) return msg.reply('🎂 Essa data não existe 🤨');

    const autor = autorDe(msg, client);
    const data = `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
    aniversarios.grupos[msg.from] = aniversarios.grupos[msg.from] || {};
    aniversarios.grupos[msg.from][autor] = data;
    salvarDados('aniversarios', aniversarios);
    return msg.reply(`🎂 Anotado! Dia *${data}* eu apareço pra dar parabéns 🎉`);
}

// A lista marca até 15 pessoas. Marcar muita gente várias vezes parece spam para o WhatsApp,
// então ela só pode ser pedida 1 vez a cada MINUTOS_ENTRE_LISTAS em cada grupo.
const MAX_NA_LISTA = 15;
const MINUTOS_ENTRE_LISTAS = 30;
const ultimaLista = new Map(); // grupo → quando a lista foi mostrada

async function listarAniversarios(msg) {
    const grupo = aniversarios.grupos[msg.from] || {};
    if (Object.keys(grupo).length === 0) return msg.reply('🎂 Ninguém cadastrou aniversário ainda. Use *!aniversario 25/12*');

    const passou = Date.now() - (ultimaLista.get(msg.from) || 0);
    if (passou < MINUTOS_ENTRE_LISTAS * 60 * 1000) {
        const faltam = Math.ceil((MINUTOS_ENTRE_LISTAS * 60 * 1000 - passou) / 60000);
        return msg.reply(`🎂 A lista já foi mostrada há pouco. Tenta de novo em ${faltam} min (ou rola a conversa pra cima 😉)`);
    }
    ultimaLista.set(msg.from, Date.now());

    // Ordena a partir de hoje: quem faz aniversário mais cedo aparece primeiro
    const agora = new Date();
    const hojeNoAno = (agora.getMonth() + 1) * 100 + agora.getDate();
    const chave = (data) => {
        const [d, m] = data.split('/').map(Number);
        const valor = m * 100 + d;
        return valor >= hojeNoAno ? valor : valor + 10000; // já passou este ano → vai para o fim
    };
    const proximos = Object.entries(grupo).sort((a, b) => chave(a[1]) - chave(b[1])).slice(0, MAX_NA_LISTA);

    // "mentions" é o que faz o @ virar o NOME da pessoa. Sem ele, aparece só um código estranho.
    const linhas = proximos.map(([id, data]) => `🎈 ${data} — ${marcar(id)}`).join('\n');
    return msg.reply(`🎂 *PRÓXIMOS ANIVERSÁRIOS* 🎂\n\n${linhas}`, undefined, { mentions: proximos.map(([id]) => id) });
}

async function conferirAniversarios(client) {
    if (!ANIVERSARIOS_LIGADO) return;
    const agora = new Date();
    if (agora.getHours() < HORA_PARABENS || agora.getHours() >= 22) return;

    const hojeTexto = `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}`;
    const ano = agora.getFullYear();

    for (const [grupoId, pessoas] of Object.entries(aniversarios.grupos)) {
        // Aniversariantes de hoje que ainda não ganharam parabéns este ano
        const aniversariantes = Object.entries(pessoas)
            .filter(([id, data]) => data === hojeTexto && aniversarios.parabenizados[`${grupoId}|${id}`] !== ano)
            .map(([id]) => id)
            .slice(0, 5);
        if (aniversariantes.length === 0) continue;

        // Marca antes de enviar, para nunca mandar duas vezes
        for (const id of aniversariantes) aniversarios.parabenizados[`${grupoId}|${id}`] = ano;
        salvarDados('aniversarios', aniversarios);

        try {
            await client.sendMessage(
                grupoId,
                `🎉🎂 *FELIZ ANIVERSÁRIO* 🎂🎉\n\n${aniversariantes.map(marcar).join(' ')}\n\nMuitos anos de vida, figurinhas e fofoca! 🥳`,
                { mentions: aniversariantes },
            );
            console.log(`🎂 Parabéns enviado no grupo ${grupoId}`);
        } catch (erro) {
            console.error('Erro ao mandar parabéns:', erro);
        }
        await esperar(5000 + Math.random() * 10000); // se forem vários grupos, não manda tudo junto
    }
}

// ---------- Tirar figurinha da coleção ----------
async function apagarFigurinha(msg, client) {
    if (!msg.hasQuotedMsg) return msg.reply('🗑️ Responda a figurinha que quer tirar da coleção com *!apagarfig*');
    const alvo = consertarId(await msg.getQuotedMessage());
    if (alvo.type !== 'sticker') return msg.reply('🗑️ Isso não é uma figurinha.');

    const media = await baixarMidia(client, alvo);
    const removeu = media && (await removerDaColecao(media.data));
    return msg.reply(removeu ? '🗑️ Pronto, essa figurinha saiu da coleção!' : '🤷 Essa figurinha não está na coleção.');
}

// ---------- Boas-vindas ----------

// Baixa a foto de perfil da pessoa. Devolve null se ela não tiver foto,
// se a foto estiver escondida na privacidade ou se der qualquer erro.
// sempre = true → ignora a opção BOAS_VINDAS_COM_FOTO (usado pelo !profile)
async function fotoDePerfil(client, pessoaId, sempre = false) {
    if (!BOAS_VINDAS_COM_FOTO && !sempre) return null;
    try {
        const endereco = await linkDaFotoDePerfil(client, pessoaId); // nossa versão (a da biblioteca falha)
        if (!endereco) return null;
        // unsafeMime: o endereço da foto nem sempre termina em ".jpg", então não dá para adivinhar o tipo pelo nome
        const foto = await MessageMedia.fromUrl(endereco, { unsafeMime: true });
        if (!foto.mimetype || !foto.mimetype.startsWith('image/')) foto.mimetype = 'image/jpeg';
        return foto;
    } catch (erro) {
        console.log('ℹ️ Não consegui pegar a foto de perfil, vou mandar só o texto:', erro.message || erro);
        return null;
    }
}
// Foto do próprio bot: um arquivo na pasta do projeto (foto-bot.jpg ou foto-bot.png).
// Usamos arquivo em vez de baixar do WhatsApp porque baixar a foto de perfil não está funcionando.
const FOTOS_DO_BOT = ['foto-bot.jpg', 'foto-bot.jpeg', 'foto-bot.png'].map((nome) => path.join(__dirname, nome));
function fotoDoBot() {
    const arquivo = FOTOS_DO_BOT.find((f) => fs.existsSync(f));
    return arquivo ? MessageMedia.fromFilePath(arquivo) : null;
}

const ultimaBoasVindas = new Map(); // grupo → horário (no máximo 1 boas-vindas por minuto por grupo)

async function boasVindas(client, aviso) {
    if (!BOAS_VINDAS_LIGADO) return;
    try {
        const grupoId = idDe(aviso.id && aviso.id.remote) || aviso.chatId;
        const chegaram = (aviso.recipientIds || []).map(idDe).filter(Boolean).slice(0, 5);
        if (!grupoId || chegaram.length === 0) return;

        const agora = Date.now();
        if (agora - (ultimaBoasVindas.get(grupoId) || 0) < 60 * 1000) return; // entrou muita gente de uma vez
        ultimaBoasVindas.set(grupoId, agora);

        await esperar(3000 + Math.random() * 3000);

        // Foi o próprio bot que entrou? Então ele se apresenta (com a foto dele).
        // ehOBot reconhece os dois "RGs" do bot (@c.us e @lid)
        let botEntrou = false;
        for (const id of chegaram) if (await ehOBot(id, client)) botEntrou = true;
        if (botEntrou) {
            const apresentacao = '🤖 Oi, eu sou o *Godobertho*! Mande *!ajuda* para ver o que eu faço e *!brincadeiras* para os jogos 🎲';
            const foto = fotoDoBot();
            if (foto) {
                try {
                    await client.sendMessage(grupoId, foto, { caption: apresentacao });
                    console.log(`🤖 Me apresentei no grupo ${grupoId} (com foto)`);
                    return;
                } catch (erro) {
                    console.log('ℹ️ Não consegui mandar minha foto, vou só de texto:', erro.message || erro);
                }
            }
            await client.sendMessage(grupoId, apresentacao);
            console.log(`🤖 Me apresentei no grupo ${grupoId}`);
            return;
        }

        const texto = `👋 ${chegaram.map(marcar).join(' ')} ${sortear(BOAS_VINDAS)}`;

        // Se entrou UMA pessoa só, tenta mandar a foto de perfil dela junto
        const foto = chegaram.length === 1 ? await fotoDePerfil(client, chegaram[0]) : null;
        const mandouFoto = foto ? await mandarFotoComTexto(client, grupoId, foto, texto, chegaram) : false;
        if (!mandouFoto) await client.sendMessage(grupoId, texto, { mentions: chegaram });
        console.log(`👋 Boas-vindas no grupo ${grupoId}${mandouFoto ? ' (com foto)' : ''}`);
    } catch (erro) {
        console.error('Erro nas boas-vindas:', erro);
    }
}

// ---------- Vigias (tarefas que rodam de tempos em tempos) ----------
let vigiasIniciados = false;

function iniciarVigiasGrupos(client) {
    if (vigiasIniciados) return; // evita criar vigias repetidos quando o bot reconecta
    vigiasIniciados = true;

    // A cada 1 minuto: salva a contagem de mensagens (se mudou)
    setInterval(() => {
        if (!contagemMudou) return;
        salvarDados('contagem', contagem);
        contagemMudou = false;
    }, 60 * 1000);

    // A cada 10 minutos: confere se alguém faz aniversário hoje
    setInterval(() => conferirAniversarios(client).catch((e) => console.error('Erro nos aniversários:', e)), 10 * 60 * 1000);
    conferirAniversarios(client).catch(() => {}); // e uma vez logo ao ligar

    // Lembretes que estavam esperando quando o bot desligou
    retomarLembretes(client);
}

// ---------- Entrada principal dos comandos ----------
const COMANDOS = ['!topfala', '!lembrete', '!lembretes', '!timer', '!aniversario', '!aniversarios', '!apagarfig', '!profile', '!perfil'];

async function comandosDeGrupo(msg, client) {
    const [primeira, ...outras] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    if (!COMANDOS.includes(comando)) return false;

    if (!msg.from.endsWith('@g.us')) {
        msg.reply('👥 Esse comando só funciona em *grupos*!').catch(() => {});
        return true;
    }
    if (!podeResponder(msg.from)) return true; // anti-spam compartilhado

    const resto = outras.join(' ').trim();
    try {
        if (comando === '!topfala') await topfala(msg);
        else if (comando === '!lembrete') await lembrete(msg, client, resto);
        else if (comando === '!lembretes') await listarLembretes(msg);
        else if (comando === '!timer') await lembrete(msg, client, resto, 'timer');
        else if (comando === '!aniversario') await cadastrarAniversario(msg, client, resto);
        else if (comando === '!aniversarios') await listarAniversarios(msg);
        else if (comando === '!profile' || comando === '!perfil') await perfil(msg, client);
        else if (comando === '!apagarfig') await apagarFigurinha(msg, client);
        console.log(`👥 Comando ${comando} no grupo ${msg.from}`);
    } catch (erro) {
        console.error(`Erro no comando ${comando}:`, erro);
        msg.reply('😵 Deu erro nesse comando. Tenta de novo daqui a pouco.').catch(() => {});
    }
    return true;
}

module.exports = { comandosDeGrupo, registrarMensagem, boasVindas, iniciarVigiasGrupos, mensagensNaSemana };
