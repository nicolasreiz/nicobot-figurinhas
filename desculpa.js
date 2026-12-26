// ============================================================
//  ⚠️ FUNÇÃO TEMPORÁRIA: pedido de desculpas para a Letícia
//
//  Uso:  !medesculpaleh            → pede desculpas para a Letícia
//        !medesculpaleh @pessoa    → pede desculpas e marca a pessoa
//
//  Cada vez que usar, vai a PRÓXIMA mensagem da lista (não repete
//  até passar por todas).
//
//  Para remover: apague este arquivo e a linha marcada com
//  "DESCULPA" no index.js.
// ============================================================

const { idDe, marcar, podeResponder } = require('./util');

const COMANDO = '!medesculpaleh';

// {nome} vira "@pessoa" (se marcaram alguém) ou "Letícia"
const PEDIDOS = [
    '🥺 *PEDIDO OFICIAL DE DESCULPAS* 🥺\n\n{nome}, me desculpa? Prometo ser uma pessoa melhor (ou pelo menos tentar muito). 💐',
    '🌹 {nome}, vim aqui de joelhos (virtualmente) pedir perdão. Errei, admito, assino embaixo. Me desculpa? 🙏',
    '📜 *COMUNICADO* 📜\n\nEu, abaixo assinado, declaro para todos os fins que {nome} estava certa e eu estava errado. Me desculpa? 🥹',
    '🍫 {nome}, aceita um pedido de desculpas acompanhado de um chocolate imaginário? Se aceitar, o chocolate vira de verdade (talvez). 💝',
    '🤖 Oi {nome}, aqui é o Godobertho. Meu criador está envergonhado demais pra falar, então ele me mandou dizer: *desculpa*! 😔',
    '🤝 {nome}, me desculpa? E não sou só eu: *o Godobertho apoia essas desculpas*. 🫡',
    '🎻 *toca um violino triste ao fundo*\n\n{nome}, cada minuto sem o seu perdão é uma eternidade. Me desculpa? 🥺',
    '🧸 {nome}, eu sei que pisei na bola, no campo e na arquibancada. Mas prometo melhorar. Me perdoa? 🫶',
    '📢 Atenção, grupo! Quero que todos saibam que eu peço desculpas para {nome}. Publicamente. Sem vergonha nenhuma. 🙇',
    '🌈 {nome}, já pedi desculpas tantas vezes que o bot até criou um comando só pra isso. Isso tem que valer alguma coisa, né? 🥹',
    '💐 Última tentativa (mentira, tem mais): {nome}, me desculpa de coração? ❤️',
];

let proximo = 0; // qual mensagem vai na próxima vez

async function desculpa(msg) {
    const [primeira] = (msg.body || '').trim().split(/\s+/);
    if ((primeira || '').toLowerCase() !== COMANDO) return false;

    if (!podeResponder(msg.from)) return true; // anti-spam

    const mencionados = (msg.mentionedIds || []).map(idDe).filter(Boolean);
    const nome = mencionados.length ? mencionados.map(marcar).join(' ') : 'Letícia';
    const texto = PEDIDOS[proximo].replace(/\{nome\}/g, nome);
    proximo = (proximo + 1) % PEDIDOS.length;

    await msg.reply(texto, undefined, { mentions: mencionados }).catch((erro) => console.error('Erro no !medesculpaleh:', erro));
    console.log(`🥺 Pedido de desculpas enviado em ${msg.from}`);
    return true;
}

module.exports = { desculpa };
