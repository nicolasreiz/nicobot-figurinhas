// ============================================================
//  JOGOS BLOQUEADOS: o dono tira os jogos de um grupo
//
//  !tirarjogos   (no grupo, só o dono) → Pokémon, Economia e
//                 Lobisomem param de funcionar ali. Ninguém consegue ligar
//                 de novo: quem tentar vê o aviso de que foi pedido pra tirar.
//  !voltarjogos  (no grupo, só o dono) → os jogos voltam.
//
//  Sem estar no grupo (no privado do bot):
//  !tirarjogos nome do grupo   → procura o grupo pelo nome e tira os jogos
//  !voltarjogos nome do grupo  → devolve
//  !tirarjogos                 → mostra os grupos que estão sem jogos
//
//  As figurinhas e o resto do bot continuam funcionando normalmente.
// ============================================================

const { lerDados, salvarDados } = require('./util');
const { ehDonoPrincipal } = require('./dono');

const dados = lerDados('jogos-bloqueados', { grupos: [] });
const salvar = () => salvarDados('jogos-bloqueados', dados);

const bloqueado = (grupo) => dados.grupos.includes(grupo);

// Comandos que "abrem" um jogo: nesses o bot mostra o aviso (nos outros fica quieto, pra não lotar o grupo)
const ENTRADAS = ['!pokemon', '!pokemons', '!economia', '!lobisomem', '!lobi', '!cassino'];
const AVISO = '🚫 *Os jogos foram removidos deste grupo.*\n' +
    'A remoção foi solicitada ao dono do bot, então Pokémon, Economia e Lobisomem não funcionam aqui (nem dá pra ligar de novo).\n\n' +
    '_As figurinhas, as brincadeiras e o resto do bot continuam funcionando normalmente._';

// ---------- Pelo privado: achar o grupo pelo nome ----------
const limpar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
let ultimaBusca = []; // pra escolher pelo número: "!tirarjogos 2"

// Lista os grupos do bot direto da memória do WhatsApp Web (rápido, não usa o getChats que demora)
async function gruposDoBot(client) {
    return client.pupPage.evaluate(() => window.require('WAWebCollections').Chat.getModelsArray()
        .filter((c) => c.id && c.id.server === 'g.us')
        .map((c) => ({ id: c.id._serialized, nome: c.name || c.formattedTitle || '(sem nome)' })));
}

async function peloPrivado(msg, client, comando, pedido) {
    const tirar = comando === '!tirarjogos';
    let grupos;
    try { grupos = await gruposDoBot(client); } catch (erro) {
        return msg.reply(`⚠️ Não consegui ler a lista de grupos: ${erro.message}`).catch(() => {});
    }
    const nomeDe = (id) => (grupos.find((g) => g.id === id) || {}).nome || id;
    if (!pedido) {
        const lista = dados.grupos.map((id, i) => `${i + 1}. ${nomeDe(id)}`);
        return msg.reply(`🚫 *Grupos sem jogos:* ${lista.length ? `\n${lista.join('\n')}` : 'nenhum'}\n\n` +
            'Pra tirar: *!tirarjogos nome do grupo*\nPra devolver: *!voltarjogos nome do grupo*').catch(() => {});
    }
    // Escolhendo pelo número da última busca
    let achados;
    if (/^\d+$/.test(pedido) && ultimaBusca[Number(pedido) - 1]) achados = [ultimaBusca[Number(pedido) - 1]];
    else {
        const procura = limpar(pedido);
        achados = grupos.filter((g) => limpar(g.nome).includes(procura));
        if (!tirar) achados = achados.filter((g) => bloqueado(g.id)).length ? achados.filter((g) => bloqueado(g.id)) : achados;
    }
    if (!achados.length) return msg.reply(`🔍 Não achei nenhum grupo com "${pedido}" no nome.`).catch(() => {});
    if (achados.length > 1) {
        ultimaBusca = achados.slice(0, 15);
        return msg.reply(`🔍 Achei ${achados.length} grupos. Qual deles?\n\n${ultimaBusca.map((g, i) => `${i + 1}. ${g.nome}${bloqueado(g.id) ? ' 🚫' : ''}`).join('\n')}\n\n` +
            `Mande *${comando} 1* (o número)${achados.length > 15 ? '\n_(mostrei só os 15 primeiros: escreva mais do nome pra achar)_' : ''}`).catch(() => {});
    }
    const g = achados[0];
    ultimaBusca = [];
    if (tirar) {
        if (!bloqueado(g.id)) { dados.grupos.push(g.id); salvar(); }
        return msg.reply(`🚫 Pronto! Tirei os jogos (Pokémon, Economia e Lobisomem) do grupo *${g.nome}*.\nQuem tentar usar lá vê o aviso. Pra devolver: *!voltarjogos ${g.nome}*`).catch(() => {});
    }
    dados.grupos = dados.grupos.filter((x) => x !== g.id);
    salvar();
    return msg.reply(`✅ Os jogos voltaram pro grupo *${g.nome}*!`).catch(() => {});
}

// Devolve true se a mensagem já foi resolvida aqui (comando do dono ou jogo bloqueado)
async function jogosBloqueados(msg, client) {
    const grupo = msg.fromMe ? msg.to : msg.from; // mandando do celular do bot, o grupo vem em "to"
    const texto = (msg.body || '').trim();
    const comando = (texto.split(/\s+/)[0] || '').toLowerCase();
    if (!grupo || !grupo.endsWith('@g.us')) {
        // No privado: o dono escolhe o grupo pelo nome
        if ((comando === '!tirarjogos' || comando === '!voltarjogos') && client && ehDonoPrincipal(msg)) {
            await peloPrivado(msg, client, comando, texto.slice(comando.length).trim());
            return true;
        }
        return false;
    }

    if (comando === '!tirarjogos' || comando === '!voltarjogos') {
        if (!ehDonoPrincipal(msg)) return false; // pros outros, o bot nem reage
        if (comando === '!tirarjogos') {
            if (!bloqueado(grupo)) { dados.grupos.push(grupo); salvar(); }
            await msg.reply('🚫 Pronto! Os jogos (Pokémon, Economia e Lobisomem) foram *removidos deste grupo*.\n' +
                'Ninguém consegue ligar de novo. Pra devolver: *!voltarjogos*').catch(() => {});
        } else {
            dados.grupos = dados.grupos.filter((g) => g !== grupo);
            salvar();
            await msg.reply('✅ Os jogos voltaram pra este grupo! (Pokémon e Economia continuam do jeito que estavam: se estavam desligados, um admin liga com *!pokemon on* / *!economia on*)').catch(() => {});
        }
        return true;
    }

    if (!bloqueado(grupo) || !texto.startsWith('!')) return false;
    if (ENTRADAS.includes(comando)) {
        await msg.reply(AVISO).catch(() => {});
        return true;
    }
    return false; // outros comandos: o index.js pula os jogos (ver "pularJogos")
}

module.exports = { jogosBloqueados, bloqueado };
