// ============================================================
//  Dono do bot (comandos que só você pode usar)
//
//  !virardono → manda UMA VEZ, do seu número, e o bot guarda que
//               você é o dono. Depois disso ninguém mais consegue
//               usar esse comando (o lugar de dono já está ocupado).
//
//  Mensagens enviadas pelo próprio número do bot também contam como dono.
//
//  Fica salvo em dados/donos.json. Para trocar o dono: apague esse
//  arquivo e mande !virardono de novo.
// ============================================================

const { idDe, lerDados, salvarDados } = require('./util');

let donos = lerDados('donos', []); // lista de RGs do dono (@c.us e @lid)

// Quem mandou a mensagem? (em grupo vem em "author"; no privado, em "from")
function quemMandou(msg) {
    return idDe(msg.author) || idDe(msg.from);
}

// Cada pessoa tem dois "RGs" no WhatsApp: o do número (@c.us) e o novo (@lid).
// Guardamos os dois, senão o bot pode não reconhecer você em outro grupo.
async function todosOsRgs(client, id) {
    try {
        const outros = await client.pupPage.evaluate((pessoaId) => {
            const wid = window.require('WAWebWidFactory').createWid(pessoaId);
            const conv = window.require('WAWebLidMigrationUtils');
            const outro = pessoaId.endsWith('@lid') ? conv.toPn(wid) : conv.toLid(wid);
            return outro ? [outro._serialized || outro.$1 || String(outro)] : [];
        }, id);
        return [id, ...outros];
    } catch {
        return [id];
    }
}

// ---------- Co-donos ----------
// Amigos que ajudam a administrar. Têm os MESMOS poderes do dono nos jogos
// (!invocar, !serasa, !reviver, liberar o lobisomem...), mas NÃO podem
// colocar nem tirar co-donos e não veem os recados (!recados).
// Fica salvo em dados/codonos.json.
const codonos = lerDados('codonos', { lista: [], pedidos: [] });
// lista: [{ nome, rgs: [...] }] · pedidos: [{ n, nome, rgs, quando }]
// Sub-donos: SÓ podem usar o !invocar (chamar o Pokémon que quiserem). Mais nada.
if (!codonos.subdonos) codonos.subdonos = []; // [{ nome, rgs: [...] }]

function ehDonoPrincipal(msg) {
    if (msg.fromMe) return true; // o próprio número do bot
    return donos.includes(quemMandou(msg));
}

function ehCodono(msg) {
    const quem = quemMandou(msg);
    return codonos.lista.some((c) => c.rgs.includes(quem));
}

// Dono OU co-dono
function ehDono(msg) {
    return ehDonoPrincipal(msg) || ehCodono(msg);
}

// Pode usar o !invocar? (dono, co-dono ou sub-dono)
function podeInvocar(msg) {
    const quem = quemMandou(msg);
    return ehDono(msg) || codonos.subdonos.some((c) => c.rgs.includes(quem));
}

function nomeDe(msg) {
    return (msg._data && msg._data.notifyName) || 'Alguém';
}

async function comandosCodono(msg, client) {
    const [primeira] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    const COMANDOS = ['!pedircodono', '!codono', '!codonos', '!aprovarcodono', '!recusarcodono', '!tirarcodono', '!subdono', '!tirarsubdono'];
    if (!COMANDOS.includes(comando)) return false;
    const numero = parseInt((msg.body.match(/\s(\d+)/) || [])[1], 10);
    const mencionado = idDe((msg.mentionedIds || [])[0]);
    const responder = (t, op) => msg.reply(t, undefined, op).catch(() => {});

    // Qualquer pessoa pode PEDIR. O pedido vai pro privado do dono, que aprova ou não.
    if (comando === '!pedircodono') {
        if (ehDono(msg)) return responder('👑 Você já é dono/co-dono do Godobertho!'), true;
        const quem = quemMandou(msg);
        if (codonos.pedidos.some((p) => p.rgs.includes(quem))) return responder('⏳ Seu pedido já está com o dono. Espere ele responder!'), true;
        const n = (codonos.pedidos.reduce((m, p) => Math.max(m, p.n), 0) || 0) + 1;
        const pedido = { n, nome: nomeDe(msg), rgs: await todosOsRgs(client, quem), quando: Date.now() };
        codonos.pedidos.push(pedido);
        salvarDados('codonos', codonos);
        const chatDono = donos.find((d) => d.endsWith('@c.us')) || donos[0];
        if (chatDono) {
            await client.sendMessage(chatDono,
                `👑 *PEDIDO DE CO-DONO* · nº ${n}\n\n👤 ${pedido.nome} quer ajudar a administrar o Godobertho.\n\n` +
                `Aprovar: *!aprovarcodono ${n}*\nRecusar: *!recusarcodono ${n}*`).catch(() => {});
        }
        return responder('📨 Pedido enviado pro dono do bot! Se ele aprovar, você vira co-dono. 👑'), true;
    }

    // O resto é só do dono principal (pros outros, o bot finge que não existe)
    if (!ehDonoPrincipal(msg)) return comando === '!codonos' ? (responder('👑 Só o dono do bot vê isso.'), true) : false;

    if (comando === '!codonos') {
        const lista = codonos.lista.map((c, i) => `${i + 1}. ${c.nome}`).join('\n') || '_ninguém ainda_';
        const pedidos = codonos.pedidos.map((p) => `nº ${p.n} · ${p.nome}`).join('\n');
        const subs = codonos.subdonos.map((c, i) => `${i + 1}. ${c.nome}`).join('\n') || '_ninguém ainda_';
        return responder(`👑 *CO-DONOS*\n${lista}` + (pedidos ? `\n\n📨 *Pedidos esperando*\n${pedidos}\n_Aprovar: *!aprovarcodono nº*_` : '') +
            '\n\n_Pra tirar: *!tirarcodono @pessoa*_' +
            `\n\n🎮 *SUB-DONOS* (só podem usar o !invocar)\n${subs}\n_Colocar: *!subdono @pessoa* · Tirar: *!tirarsubdono @pessoa*_`), true;
    }

    if (comando === '!subdono') {
        if (!mencionado) return responder('🎮 Use assim: *!subdono @pessoa* (num grupo onde ela está). Ela vai poder usar só o *!invocar*.'), true;
        if (codonos.subdonos.some((c) => c.rgs.includes(mencionado))) return responder('🎮 Essa pessoa já é sub-dono!'), true;
        if (codonos.lista.some((c) => c.rgs.includes(mencionado))) return responder('👑 Essa pessoa já é co-dono (e co-dono já pode invocar).'), true;
        const contato = await client.getContactById(mencionado).catch(() => null);
        const nome = (contato && (contato.pushname || contato.name)) || 'Sub-dono';
        codonos.subdonos.push({ nome, rgs: await todosOsRgs(client, mencionado) });
        salvarDados('codonos', codonos);
        console.log(`🎮 Novo sub-dono: ${nome}`);
        return responder(`🎮 @${mencionado.split('@')[0]} agora é *sub-dono*! Pode chamar o Pokémon que quiser com *!invocar nome*. Ex.: *!invocar pikachu*`, { mentions: [mencionado] }), true;
    }

    if (comando === '!tirarsubdono') {
        const antes = codonos.subdonos.length;
        if (mencionado) codonos.subdonos = codonos.subdonos.filter((c) => !c.rgs.includes(mencionado));
        else if (numero) codonos.subdonos = codonos.subdonos.filter((_, i) => i !== numero - 1);
        if (codonos.subdonos.length === antes) return responder('❓ Use *!tirarsubdono @pessoa* ou *!tirarsubdono 2* (número da lista do *!codonos*).'), true;
        salvarDados('codonos', codonos);
        return responder('👋 Pronto, não é mais sub-dono.'), true;
    }

    if (comando === '!aprovarcodono' || comando === '!recusarcodono') {
        const pedido = codonos.pedidos.find((p) => p.n === numero);
        if (!pedido) return responder('❓ Não achei esse pedido. Veja com *!codonos*.'), true;
        codonos.pedidos = codonos.pedidos.filter((p) => p !== pedido);
        if (comando === '!aprovarcodono') codonos.lista.push({ nome: pedido.nome, rgs: pedido.rgs });
        salvarDados('codonos', codonos);
        console.log(`👑 Pedido de co-dono nº ${pedido.n} (${pedido.nome}): ${comando === '!aprovarcodono' ? 'aprovado' : 'recusado'}`);
        return responder(comando === '!aprovarcodono' ? `👑 *${pedido.nome}* agora é co-dono do Godobertho!` : `🚫 Pedido de ${pedido.nome} recusado.`), true;
    }

    if (comando === '!codono') {
        // Você mesmo marca a pessoa: "!codono @fulano" (isso já é a sua aprovação)
        if (!mencionado) return responder('👑 Use assim: *!codono @pessoa* (num grupo onde ela está)'), true;
        if (codonos.lista.some((c) => c.rgs.includes(mencionado))) return responder('👑 Essa pessoa já é co-dono!'), true;
        const contato = await client.getContactById(mencionado).catch(() => null);
        const nome = (contato && (contato.pushname || contato.name)) || 'Co-dono';
        codonos.lista.push({ nome, rgs: await todosOsRgs(client, mencionado) });
        salvarDados('codonos', codonos);
        return responder(`👑 @${mencionado.split('@')[0]} agora é *co-dono* do Godobertho!`, { mentions: [mencionado] }), true;
    }

    if (comando === '!tirarcodono') {
        const antes = codonos.lista.length;
        if (mencionado) codonos.lista = codonos.lista.filter((c) => !c.rgs.includes(mencionado));
        else if (numero) codonos.lista = codonos.lista.filter((_, i) => i !== numero - 1);
        if (codonos.lista.length === antes) return responder('❓ Use *!tirarcodono @pessoa* ou *!tirarcodono 2* (número do *!codonos*).'), true;
        salvarDados('codonos', codonos);
        return responder('👋 Pronto, não é mais co-dono.'), true;
    }
    return false;
}

async function virarDono(msg, client) {
    if (donos.length) {
        await msg.reply('👑 O Godobertho já tem dono. Quer ajudar a administrar? Mande *!pedircodono*').catch(() => {});
        return;
    }
    donos = await todosOsRgs(client, quemMandou(msg));
    salvarDados('donos', donos);
    console.log(`👑 Novo dono do bot: ${donos.join(' e ')}`);
    await msg.reply('👑 Pronto! Agora você é o dono do Godobertho.').catch(() => {});
}

// Lista dos RGs do dono (usada pra mandar os recados no privado dele)
function donosDoBot() {
    return donos.slice();
}

module.exports = { ehDono, ehDonoPrincipal, ehCodono, podeInvocar, virarDono, todosOsRgs, donosDoBot, comandosCodono };
