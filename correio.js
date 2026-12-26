// ============================================================
//  📮 CORREIO ANÔNIMO (sugestão 55 do Matheus Forte)
//
//  Manda uma mensagem anônima pra OUTRO grupo em que o bot está.
//
//  !correio                    → lista os grupos que participam
//  !correio 2 sua mensagem     → manda pro grupo 2 (sem dizer quem nem de onde)
//  !correio 2 fig              → manda uma figurinha aleatória do banco (!correio 2 fig risada = pelo nome)
//  !correio 2 (respondendo uma figurinha) → manda ESSA figurinha (com som, se tiver)
//  !correio de volta texto     → RESPONDENDO (marcando) uma mensagem anônima: a resposta vai pra quem mandou ELA
//                                (sem marcar nada: responde a última que chegou no grupo)
//  !correio on / !correio off  → qualquer um do grupo liga/desliga o correio
//
//  Só do dono do bot (o principal):
//  !correio quem 12            → (no privado) mostra quem mandou a mensagem nº 12
//  !correio bloquear @pessoa   → a pessoa não pode mais usar o correio (ou !correio bloquear 12)
//  !correio desbloquear @pessoa
//
//  Cuidados (pra não dar ban nem virar bagunça):
//   - Vem DESLIGADO: só grupos que ligaram mandam e recebem.
//   - Anônimo pros grupos, mas o bot guarda quem mandou (o dono vê se alguém abusar).
//   - Só texto, até 300 letras, sem links e sem marcar ninguém.
//   - Cada pessoa: 1 mensagem nova por minuto, respostas a cada 10 s (grupo recebe quantas quiser).
//
//  Os dados ficam em dados/correio.json (não vai pro GitHub).
//  Pra tirar: apague este arquivo e a linha marcada com "CORREIO" no index.js.
// ============================================================

const { idDe, lerDados, salvarDados, ehAdminDoGrupo } = require('./util');
const { ehDono, ehDonoPrincipal } = require('./dono');
const { baixarMidia, consertarId } = require('./midia');

const LIGADO = true;
const MAXIMO_LETRAS = 300;
const MINUTOS_ENTRE_ENVIOS = 1;       // por pessoa, pra mandar uma mensagem nova
const SEGUNDOS_ENTRE_RESPOSTAS = 10;  // por pessoa, no !correio de volta (conversa fluir rápido)
const RECEBIDAS_POR_HORA = Infinity;  // por grupo (Infinity = sem limite; pra limitar, troque por um número, ex.: 5)
const GUARDAR_ULTIMAS = 500;          // quantas mensagens o bot lembra (pro !correio quem)

// grupos: { idDoGrupo: { nome } } · mensagens: [{ n, de, origem, para, texto, quando }]
const correio = lerDados('correio', { proximo: 1, grupos: {}, mensagens: [], bloqueados: [] });
correio.entregues = correio.entregues || {}; // id da mensagem que o bot entregou → nº do correio
const salvar = () => salvarDados('correio', correio);
const ultimoEnvio = new Map();        // pessoa → quando mandou a última
const recebidas = new Map();          // grupo → [quando recebeu cada uma]
const ultimaRecebida = new Map();     // grupo → nº da última mensagem anônima que chegou nele

const quem = (msg) => (msg.fromMe ? 'bot' : idDe(msg.author) || idDe(msg.from));
const ehGrupo = (msg) => String(msg.from || '').endsWith('@g.us');
const participantes = () => Object.keys(correio.grupos);

const TEM_LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|br|io|gg|ly|me|app|xyz|site|link)\b|chat\.whatsapp)/i;

// Tira marcações (@número) pra ninguém ser marcado sem saber de onde veio
const limpar = (texto) => String(texto || '').replace(/@\d+/g, '').replace(/\s+/g, ' ').trim();

async function nomeDoGrupo(client, id) {
    try {
        const chat = await client.getChatById(id);
        if (chat && chat.name) {
            correio.grupos[id].nome = chat.name;
            return chat.name;
        }
    } catch { /* usa o nome guardado */ }
    return correio.grupos[id].nome || 'Grupo sem nome';
}

async function listar(msg, client) {
    const ids = participantes();
    if (!ids.length) return msg.reply('📮 Nenhum grupo está no *Correio Anônimo* ainda. Ligue com *!correio on*');
    const nomes = [];
    for (const [i, id] of ids.entries()) nomes.push(`${i + 1}. ${await nomeDoGrupo(client, id)}${id === msg.from ? ' _(este)_' : ''}`);
    salvar();
    return msg.reply(
        '📮 *CORREIO ANÔNIMO*\nMande uma mensagem pra outro grupo sem ninguém saber quem foi nem de onde veio!\n\n' +
        `*Grupos participando:*\n${nomes.join('\n')}\n\n` +
        '✉️ *!correio 2 sua mensagem* manda pro grupo 2\n' +
        '🖼️ *!correio 2 fig* manda uma figurinha aleatória do banco (*!correio 2 fig risada* = pelo nome)\n' +
        '   _ou responda uma figurinha com *!correio 2* pra mandar ela_\n' +
        '↩️ *Marque* a mensagem anônima que chegou e mande *!correio de volta texto* pra responder ela\n' +
        (ehGrupo(msg) && !correio.grupos[msg.from] ? '🔛 Este grupo não participa. Ligue com *!correio on*\n' : '🔴 Pra sair: *!correio off*\n') +
        `\n_Só texto, até ${MAXIMO_LETRAS} letras, sem links. 1 mensagem nova por minuto (respostas: a cada ${SEGUNDOS_ENTRE_RESPOSTAS} s)._\n` +
        '_⚠️ É anônimo pros grupos, mas o dono do bot consegue ver quem mandou se alguém abusar._',
    );
}

// Confere tudo e entrega. "para" = id do grupo (ou do privado, no !correio de volta)
async function entregar(msg, client, para, texto, ehResposta, original) {
    const pessoa = quem(msg);
    if (correio.bloqueados.includes(pessoa)) return msg.reply('🚫 Você não pode mais usar o correio.');
    // Figurinha? (do banco ou a que a pessoa respondeu). Se for, "figurinha" = função que manda ela.
    const figurinha = await qualFigurinha(msg, client, texto, !ehResposta);
    if (figurinha && figurinha.erro) return msg.reply(figurinha.erro);
    texto = figurinha ? '[figurinha]' : limpar(texto);
    if (!figurinha) {
        if (texto.length < 2) return msg.reply('✉️ Escreve a mensagem! Ex.: *!correio 2 bom dia, grupo!*\nOu mande figurinha: *!correio 2 fig*');
        if (texto.length > MAXIMO_LETRAS) return msg.reply(`✉️ Muito grande! Máximo de ${MAXIMO_LETRAS} letras (a sua tem ${texto.length}).`);
        if (TEM_LINK.test(texto)) return msg.reply('🔗 O correio não aceita links.');
    }
    if (!ehDono(msg)) {
        const intervalo = ehResposta ? SEGUNDOS_ENTRE_RESPOSTAS * 1000 : MINUTOS_ENTRE_ENVIOS * 60000;
        const espera = intervalo - (Date.now() - (ultimoEnvio.get(pessoa) || 0));
        if (espera > 0) return msg.reply(`⏳ Calma, carteiro! Espere mais *${Math.ceil(espera / 1000)} segundos* pra mandar outra.`);
    }
    const agora = Date.now();
    const doGrupo = (recebidas.get(para) || []).filter((t) => agora - t < 3600000);
    if (doGrupo.length >= RECEBIDAS_POR_HORA) return msg.reply('📪 A caixa de correio desse grupo está cheia. Tenta de novo daqui a pouco!');

    const n = correio.proximo++;
    const cabecalho = ehResposta ? `📮 *RESPOSTA ANÔNIMA* (nº ${n})\nResponderam a sua mensagem anônima:` : `📮 *CORREIO ANÔNIMO* (nº ${n})\nAlguém de outro grupo mandou:`;
    const rodape = para.endsWith('@g.us') ? '\n\n_Pra responder: *marque esta mensagem* e mande *!correio de volta sua resposta*_' : '';
    // Resposta: chega marcando a mensagem original de quem mandou (pra pessoa saber do que é)
    const marcando = ehResposta && original && original.msgId ? { quotedMessageId: original.msgId } : {};
    const mandarTexto = async (t) => {
        try { return await client.sendMessage(para, t, marcando); } catch (erro) {
            if (!marcando.quotedMessageId) throw erro;
            return client.sendMessage(para, t); // a original sumiu? manda sem marcar
        }
    };
    const enviadas = [];
    try {
        if (figurinha) {
            enviadas.push(await mandarTexto(`${ehResposta ? `📮 *RESPOSTA ANÔNIMA* (nº ${n})\nResponderam com uma figurinha 👇` : `📮 *CORREIO ANÔNIMO* (nº ${n})\nAlguém de outro grupo mandou uma figurinha 👇`}${rodape}`));
            enviadas.push(await figurinha.enviar(para));
        } else {
            enviadas.push(await mandarTexto(`${cabecalho}\n\n"${texto}"${rodape}`));
        }
    } catch (erro) {
        console.error('📮 Correio não conseguiu entregar:', erro.message || erro);
        return msg.reply('😵 Não consegui entregar. Tenta de novo daqui a pouco.');
    }
    ultimoEnvio.set(pessoa, agora);
    recebidas.set(para, [...doGrupo, agora]);
    if (para.endsWith('@g.us')) ultimaRecebida.set(para, n);
    // Lembra quais mensagens do bot são desse correio (marcando qualquer uma delas, dá pra responder)
    for (const e of enviadas) {
        const id = e && e.id && (consertarId(e), e.id._serialized);
        if (id) correio.entregues[id] = n;
    }
    const ids = Object.keys(correio.entregues);
    if (ids.length > GUARDAR_ULTIMAS * 2) for (const id of ids.slice(0, ids.length - GUARDAR_ULTIMAS * 2)) delete correio.entregues[id];
    const nome = (msg._data && msg._data.notifyName) || null;
    const msgId = (msg.id && (msg.id._serialized || msg.id.$1)) || null; // o comando de quem mandou (a resposta volta marcando ele)
    correio.mensagens.push({ n, de: pessoa, nome, origem: msg.from, para, texto, quando: agora, msgId });
    if (correio.mensagens.length > GUARDAR_ULTIMAS) correio.mensagens.splice(0, correio.mensagens.length - GUARDAR_ULTIMAS);
    salvar();
    console.log(`📮 Correio nº ${n} entregue`);
    return msg.reply(`📮 Entregue! Ninguém vai saber que foi você 🤫 _(nº ${n})_`);
}

// Descobre se o pedido é de figurinha. Devolve null (é texto), { erro } ou { enviar(para) }.
async function qualFigurinha(msg, client, texto, usarMarcada = true) {
    const pedido = String(texto || '').trim().match(/^(fig|figurinha|sticker)\b\s*(.*)$/i);
    // 1) Respondendo uma figurinha, sem texto (ou com "fig"): manda ESSA figurinha
    if (usarMarcada && (!String(texto || '').trim() || (pedido && !pedido[2])) && msg.hasQuotedMsg) {
        const alvo = consertarId(await msg.getQuotedMessage());
        if (alvo && alvo.type === 'sticker') {
            const media = await baixarMidia(client, alvo);
            if (!media || !media.data) return { erro: '😵 Não consegui pegar essa figurinha. Tenta de novo.' };
            let som = null;
            try { som = await require('./figsom').baixarSomDaFigurinha(client, alvo.id._serialized); } catch { /* vai sem som */ }
            return {
                enviar: async (para) => {
                    const comoFigurinha = { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' };
                    if (som) {
                        try {
                            const stickerAudio = await require('./figsom').prepararSomNoWhatsApp(client, som);
                            return await client.sendMessage(para, media, { ...comoFigurinha, extra: { stickerAudio } });
                        } catch { /* manda sem som */ }
                    }
                    return client.sendMessage(para, media, comoFigurinha);
                },
            };
        }
    }
    // 2) "fig" / "fig risada" / "fig 12": uma do banco de figurinhas
    if (!pedido) return null;
    const banco = require('./bancofig');
    const fig = banco.escolherFig(pedido[2].trim());
    if (!fig) return { erro: pedido[2] ? `🔍 Não achei figurinha "${pedido[2].trim()}" no banco. Veja com *!bancofig*` : '📚 O banco de figurinhas está vazio! Salve umas com *!salvarfig*' };
    return { enviar: (para) => banco.enviarFig(client, para, fig) };
}

async function mandar(msg, client, numero, texto) {
    const ids = participantes();
    const destino = ids[numero - 1];
    if (!destino) return msg.reply(`📮 Não tem grupo nº ${numero}. Veja a lista com *!correio*`);
    if (ehGrupo(msg) && !correio.grupos[msg.from]) return msg.reply('📮 Este grupo não participa do correio. Ligue com *!correio on*');
    if (destino === msg.from) return msg.reply('📮 Mandar pro próprio grupo não tem graça, né? Escolhe outro!');
    return entregar(msg, client, destino, texto, false);
}

async function deVolta(msg, client, texto) {
    if (!ehGrupo(msg)) return msg.reply('↩️ O *!correio de volta* funciona no grupo que recebeu a mensagem.');
    let n = null;
    // 1) Marcou uma mensagem do correio? Responde ELA.
    if (msg.hasQuotedMsg) {
        const marcada = consertarId(await msg.getQuotedMessage());
        n = marcada && marcada.id && correio.entregues[marcada.id._serialized];
        if (!n) return msg.reply('↩️ Essa mensagem que você marcou não é do correio anônimo. Marque a mensagem *📮 CORREIO ANÔNIMO* que chegou.');
    }
    // 2) Sem marcar nada: a última que chegou aqui
    if (!n) n = ultimaRecebida.get(msg.from) || [...correio.mensagens].reverse().find((m) => m.para === msg.from)?.n;
    const original = n && correio.mensagens.find((m) => m.n === n);
    if (!original) return msg.reply('↩️ Não chegou nenhuma mensagem anônima aqui pra responder.');
    if (original.para !== msg.from) return msg.reply('↩️ Essa mensagem anônima não foi pra este grupo.');
    // A resposta volta pra onde a mensagem saiu (o grupo, ou o privado de quem mandou)
    if (original.origem.endsWith('@g.us') && !correio.grupos[original.origem]) return msg.reply('↩️ O grupo que mandou saiu do correio. Não dá pra responder.');
    return entregar(msg, client, original.origem, texto, true, original);
}

async function ligarDesligar(msg, client, ligar) {
    if (!ehGrupo(msg)) return msg.reply('📮 Use *!correio on* dentro do grupo.');
    // Qualquer pessoa do grupo pode ligar/desligar (não precisa ser admin).
    // Pra voltar a exigir admin, troque false por true:
    const SO_ADMIN = false;
    if (SO_ADMIN && !ehDono(msg) && !(await ehAdminDoGrupo(msg.from, quem(msg), client))) return msg.reply('🔒 Só admin do grupo liga ou desliga o correio.');
    if (ligar) {
        correio.grupos[msg.from] = { nome: null, desde: Date.now() };
        await nomeDoGrupo(client, msg.from);
        salvar();
        return msg.reply('📮 *Correio Anônimo ligado!* Agora este grupo pode mandar e receber mensagens anônimas de outros grupos.\nVeja os grupos com *!correio*');
    }
    delete correio.grupos[msg.from];
    salvar();
    return msg.reply('📪 Correio Anônimo desligado neste grupo. Não manda nem recebe mais.');
}

async function coisasDoDono(msg, acao, resto) {
    if (!ehDonoPrincipal(msg)) return; // só o dono principal (nem co-dono) vê quem mandou
    if (acao === 'quem') {
        const m = correio.mensagens.find((x) => x.n === Number(resto[0]));
        // Só no privado: se o dono mandasse no grupo, todo mundo veria quem foi
        if (ehGrupo(msg)) return msg.reply('🕵️ Por segurança, o *!correio quem* só funciona no meu privado.');
        if (!m) return msg.reply('📮 Não achei essa mensagem (o bot guarda as últimas 500).');
        const lugar = (id) => (correio.grupos[id] && correio.grupos[id].nome) || (id.endsWith('@g.us') ? 'um grupo que saiu do correio' : 'privado do bot');
        return msg.reply(`🕵️ *Correio nº ${m.n}*\n👤 Mandou: *${m.nome || 'sem nome'}* (${m.de.split('@')[0]})\n📤 De: ${lugar(m.origem)}\n📥 Para: ${lugar(m.para)}\n🕒 ${new Date(m.quando).toLocaleString('pt-BR')}\n💬 "${m.texto}"\n\n_Bloquear essa pessoa: *!correio bloquear ${m.n}*_`);
    }
    // Alvo: @pessoa marcada, ou o nº de uma mensagem do correio (bloqueia quem mandou ela)
    const daMensagem = /^\d{1,6}$/.test(resto[0] || '') && correio.mensagens.find((x) => x.n === Number(resto[0]));
    const alvo = idDe((msg.mentionedIds || [])[0]) || (daMensagem && daMensagem.de) || null;
    if (!alvo) return msg.reply('📮 Use *!correio bloquear @pessoa* ou *!correio bloquear 12* (o nº da mensagem)');
    if (acao === 'bloquear') {
        if (!correio.bloqueados.includes(alvo)) correio.bloqueados.push(alvo);
        salvar();
        return msg.reply('🚫 Pronto, essa pessoa não usa mais o correio.');
    }
    correio.bloqueados = correio.bloqueados.filter((x) => x !== alvo);
    salvar();
    return msg.reply('✅ Desbloqueado no correio.');
}

async function correioAnonimo(mensagem, client) {
    if (!LIGADO) return false;
    // Mensagem mandada PELO NÚMERO DO BOT: o WhatsApp põe o bot em "from" e a conversa em "to".
    // Aqui a gente troca, pra "from" ser sempre a conversa (o grupo), igual nas mensagens dos outros.
    const msg = mensagem.fromMe && mensagem.to ? Object.assign(Object.create(mensagem), { from: mensagem.to }) : mensagem;
    const partes = (msg.body || '').trim().split(/\s+/);
    if ((partes[0] || '').toLowerCase() !== '!correio') return false;
    // Mensagem do próprio número do bot (o dono mandando por ele) também vale.
    // Não tem risco de o bot responder a si mesmo: as respostas dele nunca começam com "!correio".
    const acao = (partes[1] || '').toLowerCase();
    try {
        if (!acao) await listar(msg, client);
        else if (/^(on|ligar|ativar)$/.test(acao)) await ligarDesligar(msg, client, true);
        else if (/^(off|desligar|desativar)$/.test(acao)) await ligarDesligar(msg, client, false);
        else if (acao === 'de' && (partes[2] || '').toLowerCase() === 'volta') await deVolta(msg, client, partes.slice(3).join(' '));
        else if (['quem', 'bloquear', 'desbloquear'].includes(acao)) await coisasDoDono(msg, acao, partes.slice(2));
        else if (/^\d+$/.test(acao)) await mandar(msg, client, Number(acao), partes.slice(2).join(' '));
        else await listar(msg, client);
    } catch (erro) {
        console.error('❌ Erro no correio:', erro.message || erro);
        msg.reply('😵 Deu erro no correio. Tenta de novo daqui a pouco.').catch(() => {});
    }
    return true;
}

module.exports = { correioAnonimo };
