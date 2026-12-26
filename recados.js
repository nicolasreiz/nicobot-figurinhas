// ============================================================
//  Recados para o criador do bot (sugestões e erros)
//
//  Qualquer pessoa (grupo ou privado):
//    !sugestao texto  → manda uma ideia pro dono      (ou !sugestão, !sugerir, !ideia)
//    !bug texto       → avisa que algo deu errado     (ou !erro, !reportar)
//    Dá pra mandar com uma imagem (print do erro) ou respondendo
//    a uma mensagem do bot: o dono recebe junto.
//
//  Só o dono:
//    !recados              → lista os recados ainda não resolvidos
//    !recado 12            → mostra o recado nº 12 inteiro
//    !responder 12 texto   → responde a pessoa lá na conversa de onde veio
//    !feito 12             → marca como resolvido (some da lista)
//
//  Tudo fica salvo em dados/recados.json (mesmo se o bot não conseguir
//  te mandar a mensagem na hora).
// ============================================================

const { MessageMedia } = require('whatsapp-web.js');
const { baixarMidia, consertarId } = require('./midia');
const { idDe, lerDados, salvarDados } = require('./util');
const { ehDonoPrincipal: ehDono, donosDoBot } = require('./dono');

const LIGADO = true;

const COMANDOS_SUGESTAO = ['!sugestao', '!sugestão', '!sugerir', '!ideia'];
const COMANDOS_BUG = ['!bug', '!erro', '!reportar'];

const MINUTOS_ENTRE_RECADOS = 1; // cada pessoa espera isso entre um recado e outro
const RECADOS_POR_DIA = Infinity; // máximo por pessoa por dia (Infinity = sem limite; pra limitar, troque por um número, ex.: 5)
const TAMANHO_MINIMO = 5;
const TAMANHO_MAXIMO = 1000;

const dados = lerDados('recados', { proximoId: 1, lista: [] });
const ultimoRecado = new Map(); // pessoa → horário do último recado

function salvar() {
    salvarDados('recados', dados);
}

function quemMandou(msg) {
    return idDe(msg.author) || idDe(msg.from);
}

function nomeDe(msg) {
    return (msg._data && msg._data.notifyName) || 'Alguém';
}

function dataCurta(ms) {
    return new Date(ms).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });
}

function cortar(texto, n) {
    texto = String(texto || '').replace(/\s+/g, ' ').trim();
    return texto.length > n ? texto.slice(0, n - 1) + '…' : texto;
}

// Pra onde mandar os recados: o privado do dono (de preferência o RG @c.us)
function chatDoDono() {
    const donos = donosDoBot();
    return donos.find((d) => d.endsWith('@c.us')) || donos[0] || null;
}

function textoDoRecado(r) {
    const tipo = r.tipo === 'bug' ? '🐞 *ERRO REPORTADO*' : '💡 *SUGESTÃO*';
    let t = `${tipo} · nº ${r.id}\n\n` +
        `👤 ${r.nome}\n` +
        `💬 ${r.chatNome}\n` +
        `🕒 ${dataCurta(r.quando)}\n\n` +
        `📝 ${r.texto}`;
    if (r.citado) t += `\n\n↩️ Era sobre esta mensagem:\n"${r.citado}"`;
    if (r.temImagem) t += `\n\n🖼️ Veio com imagem (mandei logo abaixo).`;
    t += `\n\nResponder: *!responder ${r.id} sua resposta*\nResolvido: *!feito ${r.id}*`;
    return t;
}

async function receberRecado(msg, client, tipo, texto) {
    const pessoa = quemMandou(msg);
    const agora = Date.now();

    if (texto.length < TAMANHO_MINIMO) {
        const cmd = tipo === 'bug' ? '!bug' : '!sugestao';
        const exemplo = tipo === 'bug'
            ? '!bug o !figsom não mandou o som'
            : '!sugestao um jogo de forca';
        await msg.reply(
            `${tipo === 'bug' ? '🐞' : '💡'} Escreva o recado depois do comando. Exemplo:\n*${exemplo}*\n\n` +
            `Dá pra mandar junto uma imagem (print) ou responder a mensagem que deu problema com *${cmd} ...*`
        ).catch(() => {});
        return;
    }
    if (texto.length > TAMANHO_MAXIMO) {
        await msg.reply(`✂️ Recado muito grande. Resume em até ${TAMANHO_MAXIMO} letras, por favor.`).catch(() => {});
        return;
    }

    if (!ehDono(msg)) {
        const ultimo = ultimoRecado.get(pessoa) || 0;
        const espera = Math.ceil((ultimo + MINUTOS_ENTRE_RECADOS * 60000 - agora) / 60000);
        if (espera > 0) {
            await msg.reply(`⏳ Você acabou de mandar um recado. Espere ${espera} min pra mandar outro.`).catch(() => {});
            return;
        }
        const umDia = agora - 24 * 3600000;
        const hojeDaPessoa = dados.lista.filter((r) => r.de === pessoa && r.quando > umDia).length;
        if (hojeDaPessoa >= RECADOS_POR_DIA) {
            await msg.reply(`📪 Você já mandou ${RECADOS_POR_DIA} recados hoje. Amanhã dá pra mandar mais!`).catch(() => {});
            return;
        }
    }

    // De onde veio
    let chatNome = 'Privado';
    try {
        const chat = await msg.getChat();
        if (chat.isGroup) chatNome = `Grupo "${chat.name}"`;
    } catch {}

    // Se respondeu a uma mensagem, guarda o texto dela (ajuda a achar o erro)
    let citado = null;
    let imagem = null;
    let quoted = null;
    if (msg.hasQuotedMsg) {
        try {
            quoted = await msg.getQuotedMessage();
            citado = cortar(quoted.body || `[${quoted.type}]`, 300);
        } catch {}
    }

    // Imagem junto (print do erro): na própria mensagem ou na respondida
    for (const m of [msg, quoted]) {
        if (imagem || !m || !m.hasMedia || m.type !== 'image') continue;
        try {
            imagem = await m.downloadMedia();
        } catch {}
    }

    const recado = {
        id: dados.proximoId++,
        tipo,
        texto,
        de: pessoa,
        nome: nomeDe(msg),
        chat: msg.from,
        chatNome,
        msgId: msg.id && msg.id._serialized,
        citado,
        temImagem: !!imagem,
        quando: Date.now(),
        resolvido: false,
    };
    dados.lista.push(recado);
    // Guarda só os 300 mais recentes, pra o arquivo não crescer pra sempre
    if (dados.lista.length > 300) dados.lista = dados.lista.slice(-300);
    salvar();
    ultimoRecado.set(pessoa, agora);
    console.log(`📮 Recado nº ${recado.id} (${tipo}) de ${recado.nome} em ${chatNome}`);

    // Manda pro dono
    const dono = chatDoDono();
    if (dono) {
        try {
            await client.sendMessage(dono, textoDoRecado(recado));
            if (imagem) {
                await client.sendMessage(dono, new MessageMedia(imagem.mimetype, imagem.data, 'print.jpg'), {
                    caption: `🖼️ Imagem do recado nº ${recado.id}`,
                });
            }
        } catch (erro) {
            console.error('📮 Não consegui avisar o dono (fica salvo em dados/recados.json):', erro.message);
        }
    }

    await msg.reply(tipo === 'bug'
        ? `🐞 Valeu por avisar! O erro (nº ${recado.id}) foi enviado pro criador do bot. 🛠️`
        : `💡 Valeu pela ideia! Sua sugestão (nº ${recado.id}) foi enviada pro criador do bot. 🙌`
    ).catch(() => {});
}

// ---------- comandos do dono ----------

function acharRecado(n) {
    return dados.lista.find((r) => r.id === Number(n));
}

async function comandosDoDono(msg, client, comando, resto) {
    if (comando === '!recados') {
        const pendentes = dados.lista.filter((r) => !r.resolvido);
        if (!pendentes.length) {
            await msg.reply('📭 Nenhum recado pendente. Tudo em dia! ✅').catch(() => {});
            return true;
        }
        const linhas = pendentes.slice(-15).map((r) =>
            `${r.tipo === 'bug' ? '🐞' : '💡'} *${r.id}* · ${r.nome} · ${dataCurta(r.quando)}\n   ${cortar(r.texto, 80)}`
        );
        await msg.reply(
            `📮 *RECADOS PENDENTES* (${pendentes.length})\n\n${linhas.join('\n\n')}\n\n` +
            `Ver inteiro: *!recado nº* · Responder: *!responder nº texto* · Resolvido: *!feito nº*`
        ).catch(() => {});
        return true;
    }

    if (comando === '!recado') {
        const r = acharRecado(resto);
        if (!r) {
            await msg.reply('❓ Não achei esse recado. Veja os números com *!recados*.').catch(() => {});
            return true;
        }
        await msg.reply(textoDoRecado(r) + (r.resolvido ? '\n\n✅ Já está resolvido.' : '')).catch(() => {});
        return true;
    }

    if (comando === '!feito') {
        const r = acharRecado(resto);
        if (!r) {
            await msg.reply('❓ Não achei esse recado. Veja os números com *!recados*.').catch(() => {});
            return true;
        }
        r.resolvido = true;
        salvar();
        await msg.reply(`✅ Recado nº ${r.id} marcado como resolvido.`).catch(() => {});
        return true;
    }

    if (comando === '!responder') {
        const m = resto.match(/^(\d+)(?:\s+([\s\S]+))?$/);
        const r = m && acharRecado(m[1]);
        // Figurinha/foto/vídeo junto: mandada com o comando ou respondendo a ela
        let comMidia = null;
        if (msg.hasMedia) comMidia = msg;
        else if (msg.hasQuotedMsg) {
            const citada = await msg.getQuotedMessage().catch(() => null);
            if (citada && citada.hasMedia) comMidia = consertarId(citada);
        }
        const texto = m && m[2] ? m[2].trim() : '';
        if (!r || (!texto && !comMidia)) {
            await msg.reply('❓ Use assim: *!responder 12 sua resposta* (o número vem do *!recados*).\n🖼️ Pra responder com figurinha: responda a figurinha com *!responder 12* (pode pôr texto junto).').catch(() => {});
            return true;
        }
        try {
            // Tenta responder em cima da mensagem original; se não der, manda na conversa
            let original = null;
            if (r.msgId) original = await client.getMessageById(r.msgId).catch(() => null);
            const enviar = (conteudo, opcoes) => (original ? original.reply(conteudo, undefined, opcoes) : client.sendMessage(r.chat, conteudo, opcoes));
            if (texto) await enviar(`📬 *Resposta do criador do bot* sobre o seu ${r.tipo === 'bug' ? 'aviso de erro' : 'recado'}:\n\n${texto}`);
            else await enviar(`📬 *O criador do bot respondeu* o seu ${r.tipo === 'bug' ? 'aviso de erro' : 'recado'}:`);
            if (comMidia) {
                const media = await baixarMidia(client, comMidia);
                if (!media) throw new Error('não consegui baixar a figurinha/mídia');
                if (comMidia.type === 'sticker') await enviar(media, { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' });
                else await enviar(media);
            }
            r.respondido = true;
            salvar();
            await msg.reply(`📨 Respondido no ${r.chatNome}! Quando resolver, mande *!feito ${r.id}*.`).catch(() => {});
        } catch (erro) {
            await msg.reply(`⚠️ Não consegui mandar a resposta: ${erro.message}`).catch(() => {});
        }
        return true;
    }

    return false;
}

// Devolve true se a mensagem era um desses comandos
async function recados(msg, client) {
    if (!LIGADO) return false;
    const texto = (msg.body || '').trim();
    const [primeira] = texto.split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    const resto = texto.slice(primeira ? primeira.length : 0).trim();

    if (COMANDOS_SUGESTAO.includes(comando)) {
        await receberRecado(msg, client, 'sugestao', resto);
        return true;
    }
    if (COMANDOS_BUG.includes(comando)) {
        await receberRecado(msg, client, 'bug', resto);
        return true;
    }
    if (['!recados', '!recado', '!feito', '!responder'].includes(comando)) {
        if (!ehDono(msg)) return false; // pros outros, o bot nem reage
        return comandosDoDono(msg, client, comando, resto);
    }
    return false;
}

module.exports = { recados };
