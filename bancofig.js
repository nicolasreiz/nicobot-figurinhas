// ============================================================
//  Banco de figurinhas (escolhidas a dedo)
//
//  O bot NÃO guarda tudo que passa: só entra no banco o que alguém
//  escolheu de propósito.
//
//  !salvarfig            → responda uma figurinha: ela entra no banco
//  !salvarfig risada     → entra no banco com o nome "risada"
//  !mandarfig            → o bot manda uma figurinha aleatória do banco
//  !mandarfig risada     → manda uma com esse nome (ou parte do nome)
//  !mandarfig 12         → manda a figurinha nº 12
//  !bancofig             → quantas tem e os nomes
//  !figrandom            → (só dono) responda uma figurinha: entra na coleção que o bot manda SOZINHO nos grupos
//  !tirarfig             → responda a figurinha (ou !tirarfig 12) pra tirar do banco
//                          (pode o dono, os co-donos, ou quem salvou)
//
//  As figurinhas ficam em dados/figurinhas-banco/ e a lista em
//  dados/bancofig.json (a pasta dados/ não vai pro GitHub).
//
//  🔊 Figurinha com som: quando o BOT manda uma figurinha com som (!figsom,
//  !bratsong ou o próprio !mandarfig), ele guarda uma cópia do áudio por um
//  tempo (dados/sons-recentes/). Se alguém responder ESSA mensagem com
//  !salvarfig, o som entra no banco junto, e o !mandarfig manda com som.
//  Figurinha com som antiga (ou feita por outra pessoa/outro bot): o bot
//  baixa o som direto da mensagem, igual o WhatsApp faz pra tocar.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MessageMedia } = require('whatsapp-web.js');
const { idDe, lerDados, salvarDados } = require('./util');
const { baixarMidia, consertarId } = require('./midia');
const { ehDono } = require('./dono');
const { prepararSomNoWhatsApp, somOriginalDe, baixarSomDaFigurinha } = require('./figsom');

const LIGADO = true;
// true = figurinha salva por quem NÃO é dono/co-dono fica esperando você aprovar (!aprovarfig)
// false = entra direto (você pode tirar depois com !tirarfig)
const PRECISA_APROVAR = false;
const MAXIMO_FIGURINHAS = 2000;
const TAMANHO_MAXIMO_KB = 1000;   // figurinha maior que isso não entra
const SEGUNDOS_ENTRE_ENVIOS = 5;  // por conversa, no !mandarfig

const PASTA_DADOS = process.env.PASTA_DADOS || path.join(__dirname, 'dados');
const PASTA = path.join(PASTA_DADOS, 'figurinhas-banco');
const PASTA_SONS = path.join(PASTA_DADOS, 'sons-recentes');
const MAXIMO_SONS_RECENTES = 300; // quantos sons de figurinhas enviadas o bot lembra

// Sons das figurinhas com som que o bot mandou: id da mensagem → { arquivo, segundos, quando }
const sonsRecentes = lerDados('sons-recentes', {});
const nomeSeguro = (id) => crypto.createHash('sha1').update(String(id)).digest('hex').slice(0, 20);

// Chamado logo depois que o bot manda uma figurinha com som
function registrarSomEnviado(enviada, stickerAudio, somDireto) {
    try {
        const som = somDireto || somOriginalDe(stickerAudio);
        if (!som || !enviada || !enviada.id) return;
        consertarId(enviada);
        const id = enviada.id._serialized;
        if (!id) return;
        fs.mkdirSync(PASTA_SONS, { recursive: true });
        const arquivo = `${nomeSeguro(id)}.ogg`;
        fs.writeFileSync(path.join(PASTA_SONS, arquivo), Buffer.from(som.dados, 'base64'));
        sonsRecentes[id] = { arquivo, segundos: som.segundos, quando: Date.now() };
        // Não deixa crescer pra sempre: apaga os mais antigos
        const ids = Object.keys(sonsRecentes).sort((a, b) => sonsRecentes[a].quando - sonsRecentes[b].quando);
        while (ids.length > MAXIMO_SONS_RECENTES) {
            const velho = ids.shift();
            try { fs.unlinkSync(path.join(PASTA_SONS, sonsRecentes[velho].arquivo)); } catch { /* já tinha sumido */ }
            delete sonsRecentes[velho];
        }
        salvarDados('sons-recentes', sonsRecentes);
    } catch (erro) {
        console.error('🔇 Não consegui guardar o som da figurinha:', erro.message || erro);
    }
}

// O som da figurinha respondida: { dados, segundos } ou null
// 1º tenta a cópia que o bot guardou; se não tiver, baixa o som da própria mensagem
async function somDaMensagem(alvo, client) {
    const id = alvo && alvo.id && alvo.id._serialized;
    if (!id) return null;
    const r = sonsRecentes[id];
    if (r) {
        try { return { dados: fs.readFileSync(path.join(PASTA_SONS, r.arquivo), 'base64'), segundos: r.segundos }; } catch { /* sumiu: tenta baixar */ }
    }
    if (!client || !client.pupPage) return null;
    try {
        return await baixarSomDaFigurinha(client, id);
    } catch (erro) {
        console.error('🔇 Não consegui baixar o som dessa figurinha:', String(erro.message || erro).split('\n')[0]);
        return null;
    }
}

// Guarda o som de uma figurinha do banco (fica ao lado dela: mesmo nome, .ogg)
function guardarSomNoBanco(fig, som) {
    const arquivo = fig.arquivo.replace(/\.webp$/, '.ogg');
    fs.writeFileSync(path.join(PASTA, arquivo), Buffer.from(som.dados, 'base64'));
    fig.som = { arquivo, segundos: som.segundos };
}

// lista: [{ n, arquivo, nome, por, quando, aprovada }]
const banco = lerDados('bancofig', { proximo: 1, lista: [] });
const salvar = () => salvarDados('bancofig', banco);
const ultimoEnvio = new Map();
// Figurinhas que o bot mandou: id da mensagem → nº no banco
// (o WhatsApp muda um pouquinho o arquivo ao enviar, então é assim que reconhecemos depois)
const enviadas = new Map();

const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const quem = (msg) => idDe(msg.author) || idDe(msg.from);
const aprovadas = () => banco.lista.filter((f) => f.aprovada);

// Pega a figurinha da mensagem respondida (devolve { media } ou { erro })
async function figurinhaRespondida(msg, client) {
    if (!msg.hasQuotedMsg) return { erro: 'responda' };
    const alvo = consertarId(await msg.getQuotedMessage());
    if (alvo.type !== 'sticker') return { erro: 'nao-e-figurinha' };
    const doBanco = enviadas.get(alvo.id && alvo.id._serialized);
    const som = await somDaMensagem(alvo, client);
    const media = await baixarMidia(client, alvo);
    if (!media || !media.data) return doBanco ? { doBanco, som } : { erro: 'download' };
    return { media, doBanco, som };
}

// Menor número que está vago (se a nº 9 saiu, a próxima figurinha vira a nº 9)
function numeroLivre() {
    const usados = new Set(banco.lista.map((f) => f.n));
    let n = 1;
    while (usados.has(n)) n += 1;
    return n;
}

const hashDe = (base64) => crypto.createHash('sha1').update(base64).digest('hex').slice(0, 16);

async function salvarFig(msg, client, nome) {
    const r = await figurinhaRespondida(msg, client);
    if (r.erro === 'responda' || r.erro === 'nao-e-figurinha') {
        return msg.reply('💾 *Responda uma figurinha* com *!salvarfig* pra guardar no banco.\nQuer dar um nome? *!salvarfig risada*');
    }
    if (r.doBanco) {
        const ja = banco.lista.find((f) => f.n === r.doBanco);
        if (ja && r.som && !ja.som) { guardarSomNoBanco(ja, r.som); if (nome && !ja.nome) ja.nome = nome; salvar(); return msg.reply(`🔊 Essa já estava no banco (nº ${ja.n}), mas sem som. Agora ela tem som!`); }
        if (ja && nome && !ja.nome) { ja.nome = nome; salvar(); return msg.reply(`🏷️ Essa já estava no banco (nº ${ja.n}). Agora ela se chama *${nome}*!`); }
        if (ja) return msg.reply(`📚 Essa figurinha já está no banco! É a nº *${ja.n}*${ja.nome ? ` (*${ja.nome}*)` : ''}.`);
    }
    if (r.erro) return msg.reply('😵 Não consegui baixar essa figurinha. Tenta de novo.');
    const tamanhoKb = Math.round(r.media.data.length * 0.75 / 1024);
    if (tamanhoKb > TAMANHO_MAXIMO_KB) return msg.reply(`📦 Essa figurinha é muito pesada (${tamanhoKb} KB).`);
    const hash = hashDe(r.media.data);
    const repetida = banco.lista.find((f) => f.arquivo === `${hash}.webp`);
    if (repetida) {
        if (r.som && !repetida.som) { guardarSomNoBanco(repetida, r.som); if (nome && !repetida.nome) repetida.nome = nome; salvar(); return msg.reply(`🔊 Essa já estava no banco (nº ${repetida.n}), mas sem som. Agora ela tem som!`); }
        if (nome && !repetida.nome) { repetida.nome = nome; salvar(); return msg.reply(`🏷️ Essa já estava no banco (nº ${repetida.n}). Agora ela se chama *${nome}*!`); }
        return msg.reply(`📚 Essa figurinha já está no banco! É a nº *${repetida.n}*${repetida.nome ? ` (*${repetida.nome}*)` : ''}.`);
    }
    if (banco.lista.length >= MAXIMO_FIGURINHAS) return msg.reply('📚 O banco está cheio! Tire algumas com *!tirarfig* antes.');

    fs.mkdirSync(PASTA, { recursive: true });
    fs.writeFileSync(path.join(PASTA, `${hash}.webp`), Buffer.from(r.media.data, 'base64'));
    const aprovada = !PRECISA_APROVAR || ehDono(msg);
    const fig = { n: numeroLivre(), arquivo: `${hash}.webp`, nome: nome || null, por: quem(msg), quando: Date.now(), aprovada };
    if (r.som) guardarSomNoBanco(fig, r.som);
    banco.lista.push(fig);
    salvar();
    console.log(`💾 Figurinha nº ${fig.n} salva no banco${nome ? ` (${nome})` : ''}${fig.som ? ' com som' : ''}`);
    return msg.reply(aprovada
        ? `💾 Figurinha${fig.som ? ' *COM SOM* 🔊' : ''} salva no banco! É a nº *${fig.n}*${nome ? ` e se chama *${nome}*` : ''}.\nPra mandar: *!mandarfig ${nome || fig.n}*`
        : `💾 Figurinha nº *${fig.n}* enviada! Ela aparece no *!mandarfig* depois que o dono aprovar.`);
}

async function mandarFig(msg, client, busca) {
    const lista = aprovadas();
    if (!lista.length) return msg.reply('📚 O banco ainda está vazio! Responda uma figurinha com *!salvarfig* pra começar.');
    let opcoes = lista;
    if (busca) {
        const n = parseInt(busca, 10);
        if (/^\d+$/.test(busca)) opcoes = lista.filter((f) => f.n === n);
        else opcoes = lista.filter((f) => f.nome && semAcento(f.nome).includes(semAcento(busca)));
        if (!opcoes.length) return msg.reply(`🔍 Não achei figurinha "${busca}" no banco. Veja os nomes com *!bancofig*`);
    }
    const espera = SEGUNDOS_ENTRE_ENVIOS * 1000 - (Date.now() - (ultimoEnvio.get(msg.from) || 0));
    if (espera > 0) return; // ignora em silêncio quem manda muito rápido (evita spam)
    const fig = opcoes[Math.floor(Math.random() * opcoes.length)];
    const caminho = path.join(PASTA, fig.arquivo);
    if (!fs.existsSync(caminho)) return msg.reply('😵 O arquivo dessa figurinha sumiu. Tira ela com *!tirarfig ' + fig.n + '*');
    ultimoEnvio.set(msg.from, Date.now());
    const media = new MessageMedia('image/webp', fs.readFileSync(caminho, 'base64'), 'figurinha.webp');
    const comoFigurinha = { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' };
    let enviada = null;
    let som = null;
    if (fig.som) {
        try {
            som = { dados: fs.readFileSync(path.join(PASTA, fig.som.arquivo), 'base64'), segundos: fig.som.segundos };
            const stickerAudio = await prepararSomNoWhatsApp(client, som);
            enviada = await msg.reply(media, undefined, { ...comoFigurinha, extra: { stickerAudio } });
        } catch (erro) {
            console.error(`🔇 Figurinha nº ${fig.n} com som falhou, mandando sem som: ${String(erro.message || erro).split('\n')[0]}`);
            som = null;
        }
    }
    if (!enviada) enviada = await msg.reply(media, undefined, comoFigurinha);
    if (som) registrarSomEnviado(enviada, null, som);
    if (enviada && enviada.id) {
        consertarId(enviada); // o RG da mensagem às vezes vem com o nome novo ($1)
        enviadas.set(enviada.id._serialized, fig.n);
        if (enviadas.size > 500) enviadas.delete(enviadas.keys().next().value); // não cresce pra sempre
    }
}

function verBanco(msg) {
    const lista = aprovadas();
    const comNome = lista.filter((f) => f.nome);
    const comSom = lista.filter((f) => f.som).length;
    const esperando = banco.lista.length - lista.length;
    const nomes = comNome.slice(-40).map((f) => `${f.n}. ${f.nome}${f.som ? ' 🔊' : ''}`).join('\n');
    return msg.reply(
        `📚 *BANCO DE FIGURINHAS*: ${lista.length} figurinha(s)${comSom ? ` (🔊 ${comSom} com som)` : ''}\n` +
        (nomes ? `\n🏷️ *Com nome:*\n${nomes}\n` : '') +
        (esperando && ehDono(msg) ? `\n⏳ ${esperando} esperando aprovação: *!aprovarfig*\n` : '') +
        '\n*!mandarfig* manda uma aleatória · *!mandarfig nome* ou *!mandarfig 12* manda uma específica\n' +
        '*!salvarfig nome* (respondendo uma figurinha) guarda uma nova',
    );
}

async function tirarFig(msg, client, numeroTexto) {
    let fig;
    if (/^\d+$/.test(numeroTexto || '')) fig = banco.lista.find((f) => f.n === Number(numeroTexto));
    else {
        const r = await figurinhaRespondida(msg, client);
        if (r.erro === 'responda' || r.erro === 'nao-e-figurinha') return msg.reply('🗑️ Responda a figurinha com *!tirarfig* (ou use o número: *!tirarfig 12*)');
        if (r.doBanco) fig = banco.lista.find((f) => f.n === r.doBanco);
        else if (r.erro) return msg.reply('😵 Não consegui baixar essa figurinha.');
        else fig = banco.lista.find((f) => f.arquivo === `${hashDe(r.media.data)}.webp`);
    }
    if (!fig) return msg.reply('🤷 Não achei essa figurinha no banco. Use o número: veja com *!bancofig*');
    if (!ehDono(msg) && fig.por !== quem(msg)) return msg.reply('🔒 Só o dono, os co-donos ou quem salvou podem tirar essa figurinha.');
    banco.lista = banco.lista.filter((f) => f !== fig);
    // Esquece as mensagens que apontavam pra esse número (ele pode ser usado por outra figurinha)
    for (const [id, n] of enviadas) if (n === fig.n) enviadas.delete(id);
    salvar();
    try { fs.unlinkSync(path.join(PASTA, fig.arquivo)); } catch { /* já não existia */ }
    if (fig.som) try { fs.unlinkSync(path.join(PASTA, fig.som.arquivo)); } catch { /* já não existia */ }
    return msg.reply(`🗑️ Figurinha nº ${fig.n}${fig.nome ? ` (*${fig.nome}*)` : ''} saiu do banco.`);
}

async function aprovarFig(msg, numeroTexto) {
    if (!ehDono(msg)) return;
    const pendentes = banco.lista.filter((f) => !f.aprovada);
    if (!pendentes.length) return msg.reply('✅ Nenhuma figurinha esperando aprovação.');
    if (/^tudo$/i.test(numeroTexto || '')) {
        pendentes.forEach((f) => { f.aprovada = true; });
        salvar();
        return msg.reply(`✅ ${pendentes.length} figurinha(s) aprovada(s)!`);
    }
    const fig = pendentes.find((f) => f.n === Number(numeroTexto));
    if (!fig) {
        // Mostra a próxima pendente pra você decidir
        const p = pendentes[0];
        const media = new MessageMedia('image/webp', fs.readFileSync(path.join(PASTA, p.arquivo), 'base64'), 'figurinha.webp');
        await msg.reply(media, undefined, { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' });
        return msg.reply(`⏳ ${pendentes.length} esperando. Essa é a nº *${p.n}*${p.nome ? ` (${p.nome})` : ''}.\n*!aprovarfig ${p.n}* aprova · *!tirarfig ${p.n}* recusa · *!aprovarfig tudo* aprova todas`);
    }
    fig.aprovada = true;
    salvar();
    return msg.reply(`✅ Figurinha nº ${fig.n} aprovada!`);
}

// ---------- Coleção das figurinhas aleatórias ----------
// São as que o bot manda SOZINHO nos grupos (interacoes.js, pasta figurinhas-coletadas/).
// "!figrandom" respondendo uma figurinha: só o dono/co-donos colocam (pra não entrar besteira +18).
const PASTA_RANDOM = path.join(__dirname, 'figurinhas-coletadas');
const MAXIMO_RANDOM = 600;
async function figRandom(msg, client) {
    if (!ehDono(msg)) return msg.reply('🎲 Só o dono do bot coloca figurinhas na coleção aleatória. Quer sugerir? Use *!salvarfig* (vai pro banco do *!mandarfig*).');
    fs.mkdirSync(PASTA_RANDOM, { recursive: true });
    const total = () => fs.readdirSync(PASTA_RANDOM).filter((n) => n.endsWith('.webp')).length;
    const r = await figurinhaRespondida(msg, client);
    if (r.erro === 'responda' || r.erro === 'nao-e-figurinha') {
        return msg.reply(`🎲 *Responda uma figurinha* com *!figrandom* pra ela entrar na coleção que eu mando sozinho nos grupos.\n_Agora tem ${total()} figurinhas lá._`);
    }
    let base64 = r.media && r.media.data;
    if (!base64 && r.doBanco) {
        const fig = banco.lista.find((f) => f.n === r.doBanco);
        if (fig && fs.existsSync(path.join(PASTA, fig.arquivo))) base64 = fs.readFileSync(path.join(PASTA, fig.arquivo)).toString('base64');
    }
    if (!base64) return msg.reply('😵 Não consegui baixar essa figurinha. Tenta de novo.');
    const arquivo = path.join(PASTA_RANDOM, `${hashDe(base64)}.webp`);
    if (fs.existsSync(arquivo)) return msg.reply(`🎲 Essa já está na coleção aleatória! (${total()} no total)`);
    if (total() >= MAXIMO_RANDOM) return msg.reply(`🎲 A coleção já tem ${MAXIMO_RANDOM} figurinhas (o máximo). Apague algumas da pasta *figurinhas-coletadas* antes.`);
    fs.writeFileSync(arquivo, Buffer.from(base64, 'base64'));
    console.log(`🎲 Figurinha nova na coleção aleatória: ${path.basename(arquivo)}`);
    return msg.reply(`🎲✅ Pronto! Agora ela pode aparecer quando eu respondo com figurinha nos grupos. (${total()} na coleção)`);
}

const COMANDOS = ['!salvarfig', '!mandarfig', '!bancofig', '!tirarfig', '!aprovarfig', '!figrandom'];

async function bancoDeFigurinhas(msg, client) {
    if (!LIGADO) return false;
    const [primeira, ...resto] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    if (!COMANDOS.includes(comando)) return false;
    if (msg.fromMe && !['!mandarfig', '!salvarfig', '!figrandom'].includes(comando)) return true;
    const texto = resto.join(' ').trim().slice(0, 30);
    try {
        if (comando === '!salvarfig') await salvarFig(msg, client, texto || null);
        else if (comando === '!mandarfig') await mandarFig(msg, client, texto || null);
        else if (comando === '!bancofig') await verBanco(msg);
        else if (comando === '!tirarfig') await tirarFig(msg, client, resto[0]);
        else if (comando === '!aprovarfig') await aprovarFig(msg, resto[0]);
        else if (comando === '!figrandom') await figRandom(msg, client);
    } catch (erro) {
        console.error(`❌ Erro no banco de figurinhas (${comando}):`, erro.message || erro);
        msg.reply('😵 Deu erro com a figurinha. Tenta de novo daqui a pouco.').catch(() => {});
    }
    return true;
}

// ---------- Pro correio anônimo (e outros): escolher e mandar uma figurinha do banco ----------
// busca: vazio = aleatória · número = a nº tal · texto = pelo nome. Devolve a figurinha ou null.
function escolherFig(busca) {
    let lista = aprovadas().filter((f) => fs.existsSync(path.join(PASTA, f.arquivo)));
    if (busca && /^\d+$/.test(busca)) lista = lista.filter((f) => f.n === Number(busca));
    else if (busca) lista = lista.filter((f) => f.nome && semAcento(f.nome).includes(semAcento(busca)));
    return lista.length ? lista[Math.floor(Math.random() * lista.length)] : null;
}

// Manda a figurinha do banco pra conversa "para" (com som, se ela tiver)
async function enviarFig(client, para, fig) {
    const media = new MessageMedia('image/webp', fs.readFileSync(path.join(PASTA, fig.arquivo), 'base64'), 'figurinha.webp');
    const comoFigurinha = { sendMediaAsSticker: true, stickerName: '', stickerAuthor: 'Godobertho' };
    if (fig.som) {
        try {
            const som = { dados: fs.readFileSync(path.join(PASTA, fig.som.arquivo), 'base64'), segundos: fig.som.segundos };
            const stickerAudio = await prepararSomNoWhatsApp(client, som);
            const enviada = await client.sendMessage(para, media, { ...comoFigurinha, extra: { stickerAudio } });
            registrarSomEnviado(enviada, null, som);
            return enviada;
        } catch (erro) {
            console.error(`🔇 Figurinha nº ${fig.n} com som falhou, mandando sem som: ${String(erro.message || erro).split('\n')[0]}`);
        }
    }
    return client.sendMessage(para, media, comoFigurinha);
}

module.exports = { bancoDeFigurinhas, registrarSomEnviado, escolherFig, enviarFig };
