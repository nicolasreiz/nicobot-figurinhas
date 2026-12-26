// ============================================================
//  Jeitinho humano do Godobertho
//
//  1) CHAMAR PELO NOME: às vezes a resposta vem com o nome da pessoa
//     ("Ah Nicolas, para né kkk"). O nome é o que a pessoa colocou
//     no perfil do WhatsApp (só o primeiro nome).
//
//  2) OLHA QUEM VOLTOU: se alguém que sumiu do grupo há DIAS_SUMIDO dias
//     manda mensagem, o bot comenta ("OLHA QUEM APARECEU 👀").
//     O tempo que o BOT ficou desligado não conta como "sumiço".
//
//  3) APELIDOS: "!apelido Nick" → o bot passa a chamar a pessoa de Nick
//     (vale em todos os grupos). "!apelido" sozinho mostra o atual,
//     "!apelido apagar" volta a usar o nome do perfil.
//
//  4) FALADOR: quando alguém chega em 100, 200, 300... mensagens na semana
//     (a mesma contagem do !topfala), o bot comenta.
//
//  5) DIGITANDO...: antes de responder, aparece "digitando..." por pouco tempo.
//
//  Os horários ficam salvos em dados/vistos.json e os apelidos em
//  dados/apelidos.json (não se perdem ao reiniciar).
// ============================================================

const { idDe, lerDados, salvarDados } = require('./util');

// ---------- Configurações ----------
const CHANCE_NOME = 0.35;            // 35% das respostas vêm com o nome da pessoa
const DIAS_SUMIDO = 3;               // sumiu por 3 dias ou mais = "voltou"
const MINUTOS_ENTRE_VOLTAS = 30;     // no máximo 1 "olha quem voltou" a cada 30 min por grupo
const MAX_LETRAS_APELIDO = 20;
const MARCOS_FALADOR = [100, 200, 300, 500, 750, 1000]; // mensagens na semana que fazem o bot comentar
// "Digitando...": tempo total máximo (em segundos), para não ficar longo demais
const SEGUNDOS_MAX_DIGITANDO = 3;

// Frases do falador ({nome} e {n} = quantas mensagens)
const FRASES_FALADOR = [
    '{nome}, você já mandou {n} mensagens essa semana, tá tudo bem? 😳',
    '{n} mensagens essa semana, {nome}. Você tem emprego? 👀',
    'Parabéns {nome}, {n} mensagens na semana! O prêmio é: nenhum 🏆',
    '{nome} batendo {n} mensagens na semana, o grupo agradece (ou não) 😅',
    'Alguém esconde o café de {nome}, {n} mensagens já ☕',
    '{nome}, {n} mensagens?? Eu sou um robô e cansei só de contar 🤖💦',
];
// Sem nome (perfil esquisito e sem apelido)
const FRASES_FALADOR_SEM_NOME = [
    '{n} mensagens essa semana, tá tudo bem? 😳',
    'Você já mandou {n} mensagens essa semana. Respira 😮‍💨',
];

// Jeitos de colocar o nome ({nome} = nome da pessoa, {frase} = a resposta sorteada)
const JEITOS_COM_NOME = [
    '{nome}, {frase}',
    'Ah {nome}, {frase}',
    'Ô {nome}, {frase}',
    '{nome}... {frase}',
    'Olha, {nome}: {frase}',
    '{Frase}, {nome}',
];

// "Olha quem voltou" ({nome} pode faltar se a pessoa não tiver nome no perfil; {dias} = dias sumido)
const FRASES_VOLTOU_COM_NOME = [
    'OLHA QUEM APARECEU 👀 {nome}!!!',
    '{nome}?? Achei que os ETs tinham te levado 👽',
    'Gente, {nome} deu sinal de vida 😳',
    '{nome} voltou depois de {dias} dias, alguém avisa a família 📢',
    'Ué, {nome}? Pensei que tinha mudado de país ✈️',
    'Sumiu {dias} dias e volta assim do nada, {nome}? Explica-se 🤨',
    'A LENDA VOLTOU 🙌 Que bom te ver, {nome}',
    '{nome}!!! Tava com saudade, mentira, mas é bom te ver 😌',
];
const FRASES_VOLTOU_SEM_NOME = [
    'OLHA QUEM APARECEU 👀',
    'Gente, olha quem tá vivo 😳',
    'Sumiu {dias} dias e volta assim do nada? Explica-se 🤨',
    'A LENDA VOLTOU 🙌',
];

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

// ---------- 1) Nome da pessoa ----------
let apelidos = lerDados('apelidos', {}); // pessoa → apelido

// Quem mandou a mensagem (no grupo é o "author"; no privado, a própria conversa)
const pessoaDe = (msg) => idDe(msg.author) || idDe(msg.from);

// Se a pessoa tem apelido, usa ele. Senão, pega o primeiro nome do perfil,
// só com letras ("~✨Nicolas Reis✨" → "Nicolas").
// Devolve null se o nome for esquisito (só emoji, número, muito longo...).
function primeiroNome(msg) {
    const apelido = apelidos[pessoaDe(msg)];
    if (apelido) return apelido;
    const bruto = (msg._data && msg._data.notifyName) || '';
    const palavra = bruto
        .replace(/[^\p{L}\s]/gu, ' ') // tira emojis, números e símbolos
        .trim()
        .split(/\s+/)[0] || '';
    if (palavra.length < 2 || palavra.length > 15) return null;
    return palavra.charAt(0).toUpperCase() + palavra.slice(1).toLowerCase();
}

// Às vezes coloca o nome na frase. Ex.: "Para né kkk" → "Ah Nicolas, para né kkk"
function talvezComNome(frase, msg, chance = CHANCE_NOME) {
    const nome = primeiroNome(msg);
    if (!nome || Math.random() >= chance) return frase;

    // Primeira letra minúscula quando a frase vai pro meio ("Ah Nicolas, para né"),
    // mas frase toda gritada (KKKK, NÃO) fica como está
    const gritada = frase === frase.toUpperCase();
    const minuscula = gritada ? frase : frase.charAt(0).toLowerCase() + frase.slice(1);
    if (/\p{Extended_Pictographic}\s*$/u.test(frase)) {
        // termina com emoji: não dá pra colocar o nome depois, usa um jeito com o nome na frente
        return sortear(JEITOS_COM_NOME.slice(0, 5)).replace('{nome}', nome).replace('{frase}', minuscula);
    }
    const jeito = sortear(JEITOS_COM_NOME);
    if (jeito === '{Frase}, {nome}') {
        // O nome entra antes da pontuação: "Fonte?" → "Fonte, Nicolas?" | "Beleza." → "Beleza, Nicolas"
        const [, inicio, pontuacao] = frase.match(/^(.*?)([.!?…]*)$/s);
        return `${inicio}, ${nome}${pontuacao === '.' ? '' : pontuacao}`;
    }
    return jeito.replace('{nome}', nome).replace('{frase}', minuscula);
}

// ---------- 2) Olha quem voltou ----------
// vistos = { batimento: última vez que o bot estava ligado, grupos: { grupo: { pessoa: horário } } }
let vistos = lerDados('vistos', { batimento: 0, grupos: {} });
const ultimaVolta = new Map(); // grupo → quando comentou o último "voltou"

// Quando o bot liga: se ele ficou desligado um tempo, "empurra" todos os horários
// para frente, assim o tempo desligado não conta como se as pessoas tivessem sumido.
let iniciado = false;
function iniciarHumano() {
    if (iniciado) return; // o bot pode "ficar pronto" de novo ao reconectar: não liga duas vezes
    iniciado = true;
    const desligado = vistos.batimento ? Date.now() - vistos.batimento : 0;
    if (desligado > 10 * 60 * 1000) {
        for (const pessoas of Object.values(vistos.grupos)) {
            for (const id of Object.keys(pessoas)) pessoas[id] += desligado;
        }
        console.log(`👀 Bot ficou ${Math.round(desligado / 3600000)}h desligado: isso não conta como sumiço`);
    }
    vistos.batimento = Date.now();
    salvarDados('vistos', vistos);

    // A cada minuto: anota que o bot está ligado e salva os horários
    setInterval(() => {
        vistos.batimento = Date.now();
        salvarDados('vistos', vistos);
    }, 60 * 1000);
}

// Chamado a cada mensagem de grupo. Devolve a frase de "voltou" ou null.
function quemVoltou(msg) {
    const grupo = msg.from;
    const pessoa = idDe(msg.author);
    if (!pessoa) return null;

    vistos.grupos[grupo] = vistos.grupos[grupo] || {};
    const antes = vistos.grupos[grupo][pessoa];
    vistos.grupos[grupo][pessoa] = Date.now();

    if (!antes) return null; // primeira vez que o bot vê essa pessoa: não sabe se sumiu
    const dias = Math.floor((Date.now() - antes) / (24 * 60 * 60 * 1000));
    if (dias < DIAS_SUMIDO) return null;
    if (Date.now() - (ultimaVolta.get(grupo) || 0) < MINUTOS_ENTRE_VOLTAS * 60 * 1000) return null;
    ultimaVolta.set(grupo, Date.now());

    const nome = primeiroNome(msg);
    const frase = nome ? sortear(FRASES_VOLTOU_COM_NOME) : sortear(FRASES_VOLTOU_SEM_NOME);
    return frase.replace(/\{nome\}/g, nome || '').replace(/\{dias\}/g, String(dias));
}

// ---------- 3) Apelidos ----------
// Devolve true se a mensagem era o comando !apelido (aí o index.js para por aqui)
async function comandoApelido(msg) {
    const texto = (msg.body || '').trim();
    const [comando, ...resto] = texto.split(/\s+/);
    if ((comando || '').toLowerCase() !== '!apelido') return false;
    if (msg.fromMe) return true; // o próprio bot não tem apelido

    const pessoa = pessoaDe(msg);
    // Limpa o apelido: sem @ (para não virar marcação), sem quebra de linha, sem *_~ (negrito etc.)
    const pedido = resto.join(' ').replace(/[@*_~`\n\r]/g, '').replace(/\s+/g, ' ').trim();

    if (!pedido) {
        const atual = apelidos[pessoa];
        return msg.reply(atual
            ? `🏷️ Eu te chamo de *${atual}*. Pra mudar: *!apelido NovoApelido* | pra apagar: *!apelido apagar*`
            : '🏷️ Use assim: *!apelido Nick* e eu passo a te chamar assim 😌').then(() => true);
    }
    if (/^(apagar|tirar|remover|limpar)$/i.test(pedido)) {
        delete apelidos[pessoa];
        salvarDados('apelidos', apelidos);
        return msg.reply('🏷️ Apelido apagado! Volto a usar o nome do seu perfil.').then(() => true);
    }
    if (pedido.length > MAX_LETRAS_APELIDO) {
        return msg.reply(`🏷️ Apelido muito grande! Máximo de ${MAX_LETRAS_APELIDO} letras.`).then(() => true);
    }
    if (!/\p{L}/u.test(pedido)) {
        return msg.reply('🏷️ O apelido precisa ter pelo menos uma letra.').then(() => true);
    }

    apelidos[pessoa] = pedido;
    salvarDados('apelidos', apelidos);
    console.log(`🏷️ Apelido novo: ${pedido}`);
    return msg.reply(`🏷️ Fechado, *${pedido}*! A partir de agora é assim que eu te chamo 😎`).then(() => true);
}

// ---------- 4) Falador ----------
// Recebe quantas mensagens a pessoa já mandou na semana (contagem do !topfala).
// Se acabou de bater um "marco" (100, 200...), devolve a frase. Senão, null.
function comentarioFalador(msg, quantidade) {
    if (!MARCOS_FALADOR.includes(quantidade)) return null;
    const nome = primeiroNome(msg);
    const frase = nome ? sortear(FRASES_FALADOR) : sortear(FRASES_FALADOR_SEM_NOME);
    return frase.replace(/\{nome\}/g, nome || '').replace(/\{n\}/g, String(quantidade));
}

// ---------- 5) Digitando... ----------
// Mostra "digitando..." e espera um pouquinho antes de mandar a resposta.
// Frase curta = espera menos. Nunca passa de SEGUNDOS_MAX_DIGITANDO.
async function digitarAntes(msg, texto = '') {
    const espera = Math.min(SEGUNDOS_MAX_DIGITANDO * 1000, 700 + String(texto).length * 45 + Math.random() * 500);
    try {
        const chat = await msg.getChat();
        await chat.sendStateTyping(); // some sozinho quando a mensagem chega
    } catch {
        // se o WhatsApp não deixar mostrar "digitando...", só espera mesmo
    }
    await new Promise((resolve) => setTimeout(resolve, espera));
}

module.exports = {
    talvezComNome, quemVoltou, iniciarHumano, primeiroNome,
    comandoApelido, comentarioFalador, digitarAntes,
};
