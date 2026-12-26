// ============================================================
//  🧹 LIMPAR CONVERSAS (só o dono, no PRIVADO do bot)
//  Com ~100 grupos, o histórico de mensagens deixa o WhatsApp Web pesado e o bot lento.
//
//  !limparconversas            mostra quantas conversas tem e pede confirmação
//  !limparconversas confirmar  apaga o HISTÓRICO de todas as conversas, uma de cada vez
//
//  Não sai de nenhum grupo e não mexe nos dados dos jogos (pasta dados/).
//  As mensagens continuam no celular de cada pessoa; some só no WhatsApp do bot.
//  NÃO DÁ PRA DESFAZER.
// ============================================================

const { ehDonoPrincipal } = require('./dono');
const { esperar } = require('./util');

const SEGUNDOS_ENTRE_CONVERSAS = 3; // pausa entre uma conversa e outra (pra não travar o WhatsApp)
const SEGUNDOS_DEPOIS_DE_ERRO = 30; // se uma conversa demorar demais, espera mais antes da próxima
let limpando = false;

async function limparConversas(msg, client) {
    const corpo = (msg.body || '').trim().toLowerCase();
    if (!/^!limparconversas\b/.test(corpo)) return false;
    if (!ehDonoPrincipal(msg)) return false; // pros outros, o comando "não existe"
    const aqui = msg.fromMe ? msg.to : msg.from;
    if (String(aqui).endsWith('@g.us')) {
        await msg.reply('🧹 Esse comando só funciona no *privado* do bot.').catch(() => {});
        return true;
    }
    if (limpando) {
        await msg.reply('🧹 Já estou limpando as conversas! Espere terminar.').catch(() => {});
        return true;
    }
    const conversas = (await client.getChats()).filter((c) => c.id._serialized !== aqui);
    const grupos = conversas.filter((c) => c.isGroup).length;
    const minutos = Math.ceil((conversas.length * SEGUNDOS_ENTRE_CONVERSAS) / 60);
    if (!/\bconfirmar\b/.test(corpo)) {
        await msg.reply(
            `🧹 *LIMPAR CONVERSAS*\n\nTenho *${conversas.length} conversas* (${grupos} grupos e ${conversas.length - grupos} privados).\n\n` +
            '✅ Continua igual: os grupos (não saio de nenhum), os dados dos jogos e o banco de figurinhas\n' +
            '🗑️ Some: o *histórico de mensagens* no WhatsApp do bot (as pessoas continuam com as mensagens delas)\n' +
            '⚠️ *Não dá pra desfazer.*\n\n' +
            `Leva uns *${minutos} min*. Pra começar, mande: *!limparconversas confirmar*`,
        ).catch(() => {});
        return true;
    }
    limpando = true;
    await msg.reply(`🧹 Começando! Vou limpar ${conversas.length} conversas, uma a cada ${SEGUNDOS_ENTRE_CONVERSAS}s (uns ${minutos} min). Te aviso quando acabar.`).catch(() => {});
    console.log(`🧹 Limpando o histórico de ${conversas.length} conversas...`);
    let ok = 0;
    const falharam = [];
    const assaltoRolando = () => { try { return require('./economia-extras')._assaltos.size > 0; } catch { return false; } };
    const limparUma = async (c) => {
        // Tem assalto rolando? Espera ele acabar (a limpeza deixa o bot lento e o bando sai prejudicado)
        for (let i = 0; assaltoRolando() && i < 40; i++) await esperar(30000);
        try {
            await c.clearMessages();
            ok++;
            await esperar(SEGUNDOS_ENTRE_CONVERSAS * 1000);
            return true;
        } catch (erro) {
            console.error(`🧹 Não consegui limpar ${c.name || c.id._serialized} agora (${String(erro.message || erro).split('.')[0]}). Tento de novo no final.`);
            await esperar(SEGUNDOS_DEPOIS_DE_ERRO * 1000); // conversa grande: deixa o WhatsApp respirar
            return false;
        }
    };
    for (const [i, c] of conversas.entries()) {
        if (!(await limparUma(c))) falharam.push(c);
        if ((i + 1) % 20 === 0) console.log(`🧹 ${i + 1}/${conversas.length} conversas...`);
    }
    // Segunda chance pras que deram erro (geralmente conversas enormes)
    let falhou = 0;
    for (const c of falharam) if (!(await limparUma(c))) falhou++;
    limpando = false;
    console.log(`🧹 Pronto: ${ok} conversas limpas, ${falhou} falharam.`);
    await msg.reply(`🧹✅ *Pronto!* ${ok} conversas limpas${falhou ? ` · ${falhou} não deu (veja o terminal)` : ''}.\n_Se quiser, reinicie o bot (Ctrl+C e npm start) pra ele carregar tudo mais leve._`).catch(() => {});
    return true;
}

module.exports = { limparConversas };
