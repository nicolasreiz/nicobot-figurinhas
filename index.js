// ============================================================
//  Bot de Figurinhas para WhatsApp
//  Comando: !fig  (na legenda de uma imagem/vídeo, ou respondendo a uma)
// ============================================================

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { execSync } = require('child_process');
const { interagirEmGrupos, iniciarVigiaDeGrupos } = require('./interacoes'); // INTERAÇÕES (pode apagar)
const { baixarMidia, consertarId } = require('./midia');
const { deixarQuadrado, videoParaWebp, figuraGrande, videoGrande } = require('./quadrado');
const { escreverNaFigurinha, figurinhaDeTexto } = require('./texto');
const { figurinhaBrat, CORES: CORES_BRAT } = require('./brat'); // BRAT (pode apagar)
const { somParaFigurinha, imagemParaAnimada } = require('./figsom'); // FIGSOM (pode apagar)
const { bratComMusica, somDaMusica, lerPedidoSom } = require('./bratsong'); // BRATSONG (pode apagar)
const { comandoCalc } = require('./calculo'); // CALCULO (temporário, pode apagar)
const { brincadeiras } = require('./brincadeiras'); // BRINCADEIRAS (pode apagar)
const { download, audio } = require('./download'); // DOWNLOAD (pode apagar)
const { acharLink, midiaDoLink } = require('./figlink'); // FIGLINK: figurinha por link (pode apagar)
const { comandoEpub } = require('./livros'); // LIVROS EPUB (pode apagar)
const { novidades } = require('./novidades'); // NOVIDADES (pode apagar)
const { noticias } = require('./noticias'); // NOTÍCIAS (pode apagar)
const { musica } = require('./musica'); // MÚSICA (pode apagar)
const { virarDono } = require('./dono');
const { comandosDeGrupo, registrarMensagem, boasVindas, iniciarVigiasGrupos } = require('./grupos'); // GRUPOS (pode apagar)

// ---------- Configurações ----------
const COMANDO = '!fig';
const NOME_PACOTE = ''; // vazio = sem título de pacote, aparece só o autor
const AUTOR = 'Godobertho';
const DURACAO_MAX_VIDEO = 10; // segundos (o WhatsApp não aceita figurinha animada muito longa)
const DURACAO_MAX_DOWNLOAD = 180; // vídeos maiores que 3 min nem são baixados (o bot corta nos primeiros 10 s)
const CORTAR_QUADRADO = true; // true = corta o centro em quadrado | false = mantém a foto inteira com bordas transparentes

// ---------- Windows ou Linux? ----------
// O bot roda no seu PC (Windows) e no servidor (Linux). Cada sistema guarda
// os programas em lugares diferentes, então descobrimos onde está cada um.
const NO_WINDOWS = process.platform === 'win32';

// Procura um programa pelo nome e devolve o caminho dele (ou null se não achar).
// No Windows o comando para isso é "where"; no Linux é "which".
function acharPrograma(nome) {
    try {
        const comando = NO_WINDOWS ? `where ${nome}` : `which ${nome}`;
        return execSync(comando, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split(/\r?\n/)[0].trim() || null;
    } catch {
        return null;
    }
}

// Chrome: no Windows usa o Chrome instalado; no Linux procura o Chromium
// Hospedagem sem Chromium instalado: usa o Chrome que o puppeteer baixa junto no "npm install"
function chromeDoPuppeteer() {
    try {
        const caminho = require('puppeteer').executablePath();
        return caminho && require('fs').existsSync(caminho) ? caminho : null;
    } catch { return null; }
}
const CHROME_PATH = process.env.CHROME_PATH || (NO_WINDOWS
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : acharPrograma('chromium-browser') || acharPrograma('chromium') || acharPrograma('google-chrome') || chromeDoPuppeteer());

if (!CHROME_PATH) {
    console.error('❌ Não achei nenhum Chrome. No servidor, confira se o "npm install" baixou o Chrome do puppeteer (não envie o arquivo .npmrc).');
    process.exit(1);
}

// FFmpeg (usado para figurinhas animadas e para cortar em quadrado)
// Se o servidor não tiver FFmpeg instalado, usa o que vem no pacote ffmpeg-static
function ffmpegDoPacote() { try { const c = require('ffmpeg-static'); return c && require('fs').existsSync(c) ? c : null; } catch { return null; } }
const FFMPEG_PATH = acharPrograma('ffmpeg') || ffmpegDoPacote() || 'ffmpeg';
// Os outros arquivos chamam só "ffmpeg": coloca a pasta dele no PATH pra todos acharem
if (FFMPEG_PATH !== 'ffmpeg') process.env.PATH = require('path').dirname(FFMPEG_PATH) + require('path').delimiter + process.env.PATH;

// ---------- Criação do cliente ----------
// LocalAuth salva a sessão na pasta .wwebjs_auth, assim você só
// precisa escanear o QR Code na primeira vez.
// CONECTAR POR CÓDIGO (sem QR): se existir o arquivo "parear.txt" com o número do bot
// (ex.: 5511999999999), o bot mostra um código de 8 letras pra digitar no celular,
// que vale 3 minutos (o QR muda a cada 20 s). Sem o arquivo, usa o QR normal.
const NUMERO_PAREAR = (() => {
    try { return require('fs').readFileSync(require('path').join(__dirname, 'parear.txt'), 'utf8').replace(/\D/g, ''); } catch { return ''; }
})();

const client = new Client({
    authStrategy: new LocalAuth(),
    ...(NUMERO_PAREAR ? { pairWithPhoneNumber: { phoneNumber: NUMERO_PAREAR, showNotification: true, intervalMs: 180000 } } : {}),
    ffmpegPath: FFMPEG_PATH,
    // VERSÃO FIXA DO WHATSAPP WEB (temporário, nov/2026):
    // a versão 2.3000.1055852612 do WhatsApp Web quebrou a biblioteca (QR não aparece e o bot
    // é desconectado minutos depois). Então abrimos a última versão ANTES dela, guardada no
    // arquivo público que a comunidade da biblioteca mantém. Quando sair uma whatsapp-web.js
    // nova com a correção, apague estas 2 opções para voltar a usar sempre a versão mais nova.
    webVersion: '2.3000.1055837054-alpha',
    webVersionCache: {
        type: 'remote',
        remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/{version}.html',
        strict: true, // se não conseguir baixar essa versão, dá erro (em vez de cair na versão quebrada)
    },
    puppeteer: {
        executablePath: CHROME_PATH,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'], // dev-shm: evita travar em servidor com pouca memória compartilhada
    },
});

// ---------- Eventos de conexão ----------
// Salva também um PRINT do QR (qr.png na pasta do bot): na hospedagem o console às vezes é pequeno
// demais pro QR caber. É só baixar o qr.png pelo painel e escanear da tela do PC. Nada sai do servidor.
async function salvarFotoQr() {
    try {
        await new Promise((r) => setTimeout(r, 1500)); // espera o QR desenhar na página
        const el = await client.pupPage?.$('[data-ref]');
        if (!el) return;
        await el.screenshot({ path: require('path').join(__dirname, 'qr.png') });
        console.log('🖼️ QR salvo também em qr.png (baixe pelo painel se o do console não couber na tela)');
    } catch { /* sem print dessa vez */ }
}

client.on('qr', (qr) => {
    console.log('\n📱 Escaneie o QR Code abaixo com o WhatsApp:');
    console.log('   (WhatsApp > Dispositivos conectados > Conectar dispositivo)\n');
    qrcode.generate(qr, { small: true });
    salvarFotoQr();
});

client.on('code', (codigo) => {
    console.log('\n🔢 CÓDIGO PRA CONECTAR: ' + codigo.slice(0, 4) + '-' + codigo.slice(4));
    console.log('   No celular do bot: WhatsApp > Dispositivos conectados > Conectar dispositivo >');
    console.log('   "Conectar com número de telefone" e digite o código. Ele vale uns 3 minutos.\n');
});
client.on('authenticated', () => console.log('🔐 Autenticado!'));
client.on('auth_failure', (m) => console.error('❌ Falha na autenticação:', m));
client.on('ready', () => {
    require('fs').rmSync(require('path').join(__dirname, 'qr.png'), { force: true }); // já conectou: apaga o print do QR
    console.log('✅ Bot pronto! Mande uma imagem com a legenda "!fig".');
    iniciarVigiaDeGrupos(client); // INTERAÇÕES (pode apagar)
    require('./humano').iniciarHumano(); // HUMANO: "olha quem voltou" (pode apagar)
    iniciarVigiasGrupos(client); // GRUPOS (pode apagar)
});

// Alguém entrou num grupo → boas-vindas
client.on('group_join', (aviso) => {
    // Aviso antigo, entregue de uma vez quando o bot conectou: não dá boas-vindas atrasadas
    if (aviso.timestamp && aviso.timestamp < LIGOU_EM - SEGUNDOS_DE_TOLERANCIA) return;
    boasVindas(client, aviso);
}); // GRUPOS (pode apagar)
// Mostra a hora junto das mensagens, para saber QUANDO algo aconteceu
const hora = () => new Date().toLocaleTimeString('pt-BR');

// Se a conexão cair, tenta reconectar sozinho depois de 10 segundos
client.on('disconnected', async (motivo) => {
    console.log(`⚠️ [${hora()}] Desconectado:`, motivo);

    // LOGOUT = alguém desconectou o bot pelo celular. Aí não adianta tentar de novo:
    // é preciso apagar a pasta .wwebjs_auth e escanear o QR Code outra vez.
    if (motivo === 'LOGOUT') {
        // O login guardado não vale mais. Fecha o Chrome escondido (senão ele "segura" a pasta)
        // e apaga o login velho, assim o próximo "npm start" mostra o QR Code novo.
        try { await client.destroy(); } catch { /* já estava fechado */ }
        try {
            require('fs').rmSync(require('path').join(__dirname, '.wwebjs_auth'), { recursive: true, force: true });
            console.log('🧹 Login antigo apagado.');
        } catch (erro) {
            console.log(`⚠️ Não consegui apagar a pasta .wwebjs_auth (${erro.code}). Apague ela na mão.`);
        }
        console.log('🔑 O bot foi desconectado pelo celular. Rode "npm start" de novo e escaneie o QR Code.');
        console.log('   Se o celular do bot disser que a conta foi BANIDA, não conecte de novo antes de resolver isso.');
        process.exit(0);
    }

    console.log('🔄 Tentando reconectar em 10 segundos...');
    setTimeout(async () => {
        try {
            await client.destroy();
            await client.initialize();
        } catch (erro) {
            console.error(`❌ [${hora()}] Não consegui reconectar:`, erro);
        }
    }, 10000);
});

// Rede de segurança: se algum erro "escapar" sem tratamento, mostra no
// terminal em vez de deixar o Node desligar o bot inteiro.
process.on('unhandledRejection', (erro) => {
    console.error(`🛟 [${hora()}] Erro não tratado (o bot continua rodando):`, erro);
});

// ---------- Lógica das figurinhas ----------
// 'message_create' pega mensagens recebidas E as que você mesmo envia,
// assim dá pra testar mandando mensagem pra você mesmo.
// Quando o bot liga (ou conecta num aparelho novo), o WhatsApp entrega de uma vez
// mensagens ANTIGAS e todos os Status dos contatos. Respondê-los seria spam (e risco de ban).
const LIGOU_EM = Math.floor(Date.now() / 1000);
const SEGUNDOS_DE_TOLERANCIA = 60; // mensagens até 1 minuto antes de ligar ainda contam

const DEPURAR = false; // true = mostra no terminal cada mensagem que chega (pra investigar quando o bot "não pega"): mostra no terminal cada mensagem que chega (false = desliga)

// Avisa no terminal se as mensagens estão chegando ATRASADAS (comum nos primeiros minutos
// depois de ligar, quando o WhatsApp entrega de uma vez tudo o que ficou acumulado)

let avisouEmDia = false;
let ultimoAvisoAtraso = 0;
let ultimaMensagemEm = Date.now(); // pro vigia: quando chegou a última mensagem (de qualquer grupo)
function vigiarAtraso(msg) {
    ultimaMensagemEm = Date.now();
    if (!msg.timestamp) return;
    const atraso = Math.round(Date.now() / 1000 - msg.timestamp);
    if (atraso >= 8) global.atrasoBot = { segundos: atraso, em: Date.now() }; // usado pelos assaltos (não pune quem ficou preso na fila)
    if (atraso > 60) {
        if (Date.now() - ultimoAvisoAtraso > 30000) {
            ultimoAvisoAtraso = Date.now();

            avisouEmDia = false;
            console.log(`⏳ [${hora()}] O WhatsApp ainda está entregando mensagens atrasadas (${Math.round(atraso / 60)} min de atraso). Espere um pouco...`);
        }
    } else if (atraso < 20 && !avisouEmDia) {
        avisouEmDia = true;
        console.log(`✅ [${hora()}] Mensagens chegando na hora! Pode usar o bot normalmente.`);
    }
}

// VIGIA: às vezes o bot conecta mas o WhatsApp não entrega mais nenhuma mensagem pra ele.
// Se ficar MINUTOS_SEM_MENSAGEM sem receber nada durante o dia, ele se reconecta sozinho.
const MINUTOS_SEM_MENSAGEM = 15;
let reconectando = false;
setInterval(async () => {
    const horaBrasilia = (new Date().getUTCHours() + 21) % 24; // UTC-3
    if (horaBrasilia < 9 || horaBrasilia >= 23) return; // de madrugada é normal ficar quieto
    if (reconectando || Date.now() - ultimaMensagemEm < MINUTOS_SEM_MENSAGEM * 60000) return;
    reconectando = true;
    console.log(`🔁 [${hora()}] Faz ${MINUTOS_SEM_MENSAGEM} min que não chega nenhuma mensagem. Reconectando o WhatsApp...`);
    try {
        await client.destroy();
        await client.initialize();
    } catch (erro) {
        console.error(`❌ [${hora()}] Não consegui reconectar sozinho (${erro.message}). Reinicie o bot: Ctrl+C e npm start`);
    }
    ultimaMensagemEm = Date.now();
    avisouEmDia = false;
    reconectando = false;
}, 60000);

client.on('message_create', async (msg) => {
    vigiarAtraso(msg);
    if (DEPURAR) {
        const atraso = msg.timestamp ? Math.round(Date.now() / 1000 - msg.timestamp) : '?';
        console.log(`📩 [${hora()}] chegou: de ${msg.from} · tipo ${msg.type} · ${msg.fromMe ? 'enviada pelo bot' : 'recebida'} · ${atraso}s atrás · "${(msg.body || '').slice(0, 30)}"`);
    }
    // Status (stories) dos contatos: NUNCA responder. "Responder" aqui publicaria no Status do bot!
    if (msg.from === 'status@broadcast' || msg.to === 'status@broadcast' || msg.isStatus) return;
    // Mensagem antiga, de antes do bot ligar: ignora
    if (msg.timestamp && msg.timestamp < LIGOU_EM - SEGUNDOS_DE_TOLERANCIA) return;
    require('./ia').lembrarMensagem(msg); // IA: guarda as últimas mensagens do grupo pra entender o assunto

    consertarId(msg); // precisa vir primeiro: sem isso reply, react e download falham
    registrarMensagem(msg); // GRUPOS (pode apagar): conta mensagens para o !topfala
    require('./pokemon').talvezAparecer(msg, client).catch((e) => console.error('Erro ao fazer Pokémon aparecer:', e.message || e)); // POKÉMON (pode apagar)
    if (await novidades(msg, client)) return; // NOVIDADES (pode apagar): !novidades e aviso automático
    const texto = (msg.body || '').trim().toLowerCase();

    if (texto === '!ajuda' || texto === '!help') {
        return msg.reply(
            '🤖 *Olá, eu sou o Godobertho, seu bot de Figurinhas*\n\n' +
            `• No privado: é só mandar uma *imagem* ou *vídeo curto*!\n` +
            `• Em grupos: mande com a legenda *${COMANDO}*\n` +
            `• Ou responda a uma imagem/vídeo com *${COMANDO}*\n` +
            `• *${COMANDO} sua frase* escreve na figurinha ✍️\n` +
            `   (em cima: *${COMANDO} cima frase* | no meio: *${COMANDO} meio frase* | os dois: *${COMANDO} frase de cima | frase de baixo*)\n` +
            `• *!figsom* num vídeo: figurinha COM SOM 🔊\n` +
            `• *!figgrande* numa foto ou vídeo: figurinha GIGANTE 🖼️ (*!figgrande som* num vídeo leva o som)\n` +
            `• *!figsom | nome da música* numa imagem: figurinha com MÚSICA 🎵\n` +
            `• *!txt sua frase* vira figurinha só de texto 🔤\n` +
            `• *!pisca sua frase* texto piscando colorido 🌈\n` +
            `• *!fala sua frase* eu mando um áudio com minha voz de robô 🎙️\n` +
            `• *!brat verde sua frase* palavras aparecendo, estilo brat 💚\n` +
            `• *!bratsong sua frase | nome da música* brat COM MÚSICA 🎵\n` +
            `• *!calc lim sen(x)/x x->0* limites, derivadas e integrais 🧮\n` +
            `• *.download link* baixa vídeo do Twitter/X, Instagram, TikTok... ⏬\n` +
            `• *!audio link* manda só o áudio do vídeo 🎧\n` +
            `• *!pdf nome do livro* manda o livro em PDF (ou *!epub* em EPUB) 📚\n` +
            `• Em grupos, mande *!brincadeiras* para ver os jogos 🎲\n` +
            `• *!godo* o Godo da Lâmpada adivinha o que você está pensando 🧞\n` +
            `• *!noticias* as notícias em alta, ou *!noticias oscar* pra pesquisar 📰\n` +
            `• *!musica* indica uma música, ou *!musica funk* pra escolher o gênero 🎵\n` +
            `• *!clima Recife PE* mostra o clima da cidade 🌤️\n` +
            `• *!pokemon* jogo de capturar e batalhar Pokémon nos grupos 🎮\n` +
            `• *!economia* trabalhar, crime, blackjack e ranking dos ricos 💰\n` +
            `• *!novidades* mostra o que tem de novo 🆕\n` +
            `• *!mandarfig* eu mando uma figurinha do meu banco · responda uma com *!salvarfig nome* pra guardar 💾\n` +
            `• *!sugestao sua ideia* ou *!bug o que deu errado* manda um recado pro criador 📮\n` +
            `\n` +
            `Vídeos longos: eu uso os primeiros ${DURACAO_MAX_VIDEO} segundos.`
        ).catch((erro) => console.error('Erro ao responder !ajuda:', erro));
    }
    if (texto === '!ping') {
        return msg.reply('🏓 pong!').catch((erro) => console.error('Erro ao responder !ping:', erro));
    }

    if (texto === '!virardono') return virarDono(msg, client); // DONO: mande uma vez do seu número
    if (await require('./dono').comandosCodono(msg, client)) return; // CO-DONOS (pode apagar)
    if (await require('./desculpa').desculpa(msg)) return; // DESCULPA (temporário, pode apagar)
    if (await require('./recados').recados(msg, client)) return; // RECADOS pro dono: !sugestao / !bug (pode apagar)
    // CORREIO anônimo DESLIGADO em 16/12/2026 (o número foi banido por spam). O código continua em correio.js.
    if (await require('./bancofig').bancoDeFigurinhas(msg, client)) return; // BANCO DE FIGURINHAS: !salvarfig / !mandarfig (pode apagar)
    if (await download(msg, FFMPEG_PATH)) return; // DOWNLOAD (pode apagar)
    if (await audio(msg, FFMPEG_PATH)) return; // ÁUDIO DE LINK (pode apagar)
    if (await comandoEpub(msg, CHROME_PATH)) return; // LIVROS EPUB (pode apagar)
    if (await noticias(msg)) return; // NOTÍCIAS (pode apagar)
    if (await musica(msg)) return; // MÚSICA (pode apagar)
    if (await require('./humano').comandoApelido(msg)) return; // HUMANO: !apelido (pode apagar)
    if (await require('./falar').comandoFala(msg, FFMPEG_PATH)) return; // VOZ: !fala (pode apagar)
    if (await require('./clima').clima(msg)) return; // CLIMA: !clima (pode apagar)
    if (await require('./limpeza').limparConversas(msg, client)) return; // LIMPAR CONVERSAS: !limparconversas (só dono, no privado)
    if (await require('./jogosbloqueados').jogosBloqueados(msg, client)) return; // JOGOS BLOQUEADOS: !tirarjogos / !voltarjogos (pode apagar)
    if (await require('./genio').genio(msg)) return; // GODO DA LÂMPADA: !godo adivinha o que você pensou (pode apagar)
    const pularJogos = require('./jogosbloqueados').bloqueado(msg.fromMe ? msg.to : msg.from); // grupo sem jogos: pula Lobisomem, Pokémon e Economia
    if (!pularJogos && await require('./lobisomem').comandosLobisomem(msg, client)) return; // LOBISOMEM: só nos grupos que o dono liberar (pode apagar)
    if (!pularJogos && await require('./pokemon').comandosPokemon(msg, client)) return; // POKÉMON: comandos do jogo (pode apagar)
    if (!pularJogos && await require('./economia').comandosEconomia(msg, client)) return; // ECONOMIA: !trabalhar, !crime, !blackjack... (pode apagar)
    if (await brincadeiras(msg, client)) return; // BRINCADEIRAS (pode apagar)
    if (await comandosDeGrupo(msg, client)) return; // GRUPOS (pode apagar)

    // Durante um assalto o bot fica quieto no grupo (sem reações, áudios e respostas aleatórias): só o jogo importa
    const grupoDaMsg = msg.fromMe ? msg.to : msg.from;
    if (!require('./economia-extras').assaltoAtivo(grupoDaMsg)) interagirEmGrupos(msg, client); // INTERAÇÕES (pode apagar)

    // No PRIVADO, qualquer foto ou vídeo vira figurinha automaticamente.
    // Nos GRUPOS continua precisando do !fig (senão toda foto do grupo viraria figurinha).
    // "!msg.fromMe" é essencial: sem ele o bot tentaria transformar a própria figurinha que acabou de mandar, sem parar.
    const ehGrupo = msg.from.endsWith('@g.us');
    const automatico = !msg.fromMe && !ehGrupo && msg.hasMedia && ['image', 'video'].includes(msg.type);

    // Separa o comando do resto: "!fig bom dia" → comando "!fig", legenda "bom dia"
    const [primeiraPalavra, ...resto] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeiraPalavra || '').toLowerCase();
    let legenda = [COMANDO, '!figsom', '!figgrande', '!txt', '!pisca'].includes(comando) ? resto.join(' ') : '';
    // !figsom com música: "!figsom | nome da música 0:08" ou "!figsom texto | música" (FIGSOM, pode apagar)
    let pedidoMusica = null;
    if (comando === '!figsom' && legenda.includes('|')) {
        pedidoMusica = lerPedidoSom(legenda, { fraseOpcional: true });
        if (!pedidoMusica) return msg.reply('🎵 Use assim: *!figsom | nome da música* (pode pôr o tempo no fim: *0:08* ou *0:08-0:14*)').catch(() => {});
        legenda = pedidoMusica.frase; // o que vem antes do | vira texto na figurinha (pode ser vazio)
    }

    // !txt → figurinha só com texto | !pisca → texto que pisca de cor
    if (comando === '!txt' || comando === '!pisca') {
        if (!legenda) return msg.reply(`🔤 Use assim: *${comando} bom dia grupo*`).catch(() => {});
        try {
            const media = await figurinhaDeTexto(legenda, FFMPEG_PATH, comando === '!pisca');
            await msg.reply(media, undefined, { sendMediaAsSticker: true, stickerName: NOME_PACOTE, stickerAuthor: AUTOR });
            console.log(`🔤 Figurinha de texto criada para ${msg.from}`);
        } catch (erro) {
            console.error('Erro ao criar figurinha de texto:', erro);
            msg.reply('❌ Deu erro ao criar a figurinha de texto.').catch(() => {});
        }
        return;
    }

    // !calc → limites, derivadas, integrais e equações (CALCULO, temporário)
    if (comando === '!calc') {
        await comandoCalc(msg, resto.join(' '));
        return;
    }

    // !bratsong → figurinha brat COM MÚSICA do YouTube (BRATSONG, pode apagar)
    if (comando === '!bratsong') {
        const USO_BRATSONG =
            '🎵 Use assim: *!bratsong sua frase | nome da música*\n\n' +
            'Escolhendo o trecho:\n' +
            '• *!bratsong oi | why do birds suddenly appear 0:08* (10 s a partir de 0:08)\n' +
            '• *!bratsong oi | why do birds suddenly appear 0:08-0:14* (só esse pedaço)\n' +
            '• Sem tempo, eu pego o trecho mais famoso (o refrão)\n\n' +
            'Também dá com cor (*!bratsong verde oi | música*) e com link do YouTube ou do TikTok no lugar do nome.';
        try {
            const r = await bratComMusica(resto.join(' '), msg, client, FFMPEG_PATH);
            if (r.erro) return msg.reply(r.erro === 'uso' ? USO_BRATSONG : r.erro).catch(() => {});
            const opcoes = { sendMediaAsSticker: true, stickerName: NOME_PACOTE, stickerAuthor: AUTOR };
            try {
                const enviada = await msg.reply(r.figurinha, undefined, { ...opcoes, extra: { stickerAudio: r.stickerAudio } });
                require('./bancofig').registrarSomEnviado(enviada, r.stickerAudio); // pro !salvarfig guardar com som
            } catch (erro) {
                console.error(`🔇 Bratsong com som falhou, mandando sem som: ${String(erro.message || erro).split('\n')[0]}`);
                await msg.reply(r.figurinha, undefined, opcoes);
            }
            console.log(`🎵 Bratsong enviada para ${msg.from}: ${r.titulo} (${r.inicio}-${r.fim})`);
        } catch (erro) {
            console.error('Erro ao criar bratsong:', erro);
            msg.reply('❌ Deu erro ao criar a figurinha com música. Tenta de novo daqui a pouco.').catch(() => {});
        }
        return;
    }

    // !brat → palavras aparecendo uma por uma, estilo brat (BRAT, pode apagar)
    if (comando === '!brat') {
        const pedido = resto.join(' ');
        if (!pedido) {
            return msg.reply(
                '💚 Use assim: *!brat sua frase*\n' +
                `Com cor: *!brat verde sua frase*\nCores: ${Object.keys(CORES_BRAT).filter((c) => c !== 'brat').join(', ')}\n` +
                'Ou pelo código: *!brat #FF66CC sua frase*',
            ).catch(() => {});
        }
        try {
            const media = await figurinhaBrat(pedido, client, FFMPEG_PATH);
            await msg.reply(media, undefined, { sendMediaAsSticker: true, stickerName: NOME_PACOTE, stickerAuthor: AUTOR });
            console.log(`💚 Figurinha brat criada para ${msg.from}`);
        } catch (erro) {
            console.error('Erro ao criar figurinha brat:', erro);
            msg.reply('❌ Deu erro ao criar a figurinha brat.').catch(() => {});
        }
        return;
    }

    if (comando !== COMANDO && comando !== '!figsom' && comando !== '!figgrande' && !automatico) return; // FIGSOM: !figsom também cria figurinha

    let alvo = msg;
    try {
        // 0) "!fig https://..." → baixa a imagem ou o vídeo do link (FIGLINK, pode apagar)
        let mediaDoLink = null;
        const linkFig = !msg.hasMedia && (comando === COMANDO || comando === '!figsom' || comando === '!figgrande') ? acharLink(legenda) : null;
        if (linkFig) {
            if (require('./download').linkValido(linkFig)) await msg.reply('🔗 Baixando o vídeo do link, só um instante...').catch(() => {});
            const r = await midiaDoLink(linkFig, msg.from, FFMPEG_PATH);
            if (r.erro) return msg.reply(r.erro).catch(() => {});
            mediaDoLink = r.media;
            alvo = { type: r.tipo, hasMedia: true, duration: 0 };
            legenda = legenda.replace(linkFig, '').trim(); // o resto vira texto na figurinha
        }

        // 1) A mídia está na própria mensagem, ou na mensagem respondida?
        if (!mediaDoLink && !msg.hasMedia && msg.hasQuotedMsg) {
            alvo = consertarId(await msg.getQuotedMessage());
        }

        if (!alvo.hasMedia) {
            return msg.reply(`❗ Mande uma imagem ou vídeo com a legenda *${COMANDO}*, responda a uma com *${COMANDO}*, ou mande um link: *${COMANDO} https://...*`);
        }

        if (!['image', 'video', 'sticker'].includes(alvo.type)) {
            return msg.reply('❗ Só consigo transformar *imagens* e *vídeos* em figurinha.');
        }

        // 2) Vídeos longos: usa só os primeiros 10 s (o corte acontece no videoParaWebp).
        //    Só recusa vídeos ENORMES, pra não baixar um filme inteiro à toa.
        if (alvo.type === 'video' && Number(alvo.duration) > DURACAO_MAX_DOWNLOAD) {
            return msg.reply(`⏱️ Vídeo grande demais! Manda um de até ${DURACAO_MAX_DOWNLOAD / 60} minutos que eu uso os primeiros ${DURACAO_MAX_VIDEO} segundos.`);
        }
        if (alvo.type === 'video' && Number(alvo.duration) > DURACAO_MAX_VIDEO) {
            console.log(`✂️ Vídeo de ${alvo.duration} s: usando só os primeiros ${DURACAO_MAX_VIDEO} s`);
        }

        // 3) Baixa a mídia
        const media = mediaDoLink || await baixarMidia(client, alvo); // em vez de alvo.downloadMedia(), que está com bug
        if (!media) {
            return msg.reply('❌ Não consegui baixar a mídia. Tente enviar de novo.');
        }

        // 3.5) !figgrande → figurinha gigante, só de imagem (FIGGRANDE, pode apagar)
        if (comando === '!figgrande') {
            if (!['image', 'video'].includes(alvo.type)) return msg.reply('🖼️ O *!figgrande* funciona com *foto* ou *vídeo*. Manda com a legenda *!figgrande* ou responde a um.').catch(() => {});
            const ehVideo = alvo.type === 'video';
            const grande = ehVideo ? await videoGrande(media, FFMPEG_PATH, DURACAO_MAX_VIDEO) : await figuraGrande(media, FFMPEG_PATH);
            // Escreve a largura e a altura na mensagem (o WhatsApp usa isso pra decidir o tamanho na tela)
            const medidas = {};
            try {
                const webp = require('node-webpmux');
                const img = new webp.Image();
                await img.load(Buffer.from(grande.data, 'base64'));
                medidas.width = img.width;
                medidas.height = img.height;
            } catch (erro) {
                console.error('Não consegui ler o tamanho da figgrande:', erro.message);
            }
            const opcoes = { sendMediaAsSticker: true, stickerName: NOME_PACOTE, stickerAuthor: AUTOR, extra: medidas };
            // "!figgrande som" num vídeo: leva o som junto (igual ao !figsom)
            let somGrande = null;
            if (ehVideo && /\bsom\b/i.test(legenda)) {
                try { somGrande = await somParaFigurinha(client, media, FFMPEG_PATH); } catch (erro) { console.error('🔇 Som da figgrande falhou:', String(erro.message || erro).split('\n')[0]); }
                if (!somGrande) msg.reply('🔇 Não consegui pegar o som desse vídeo, vou mandar sem som.').catch(() => {});
            }
            if (somGrande) {
                try {
                    const enviada = await msg.reply(grande, undefined, { ...opcoes, extra: { ...medidas, stickerAudio: somGrande } });
                    require('./bancofig').registrarSomEnviado(enviada, somGrande);
                    console.log(`🖼️🔊 Figurinha grande com som enviada para ${msg.from}`);
                    return;
                } catch (erro) {
                    console.error('🔇 Figgrande com som falhou, mandando sem som:', String(erro.message || erro).split('\n')[0]);
                }
            }
            await msg.reply(grande, undefined, opcoes);
            console.log(`🖼️ Figurinha grande ${ehVideo ? 'animada ' : ''}enviada para ${msg.from}`);
            return;
        }

        // 4) Corta em quadrado (se a opção estiver ligada)
        let midiaFinal = CORTAR_QUADRADO ? await deixarQuadrado(media, FFMPEG_PATH) : media;

        // 4.5) Escreve a legenda na figurinha ("!fig sua frase")
        if (legenda) {
            try {
                midiaFinal = await escreverNaFigurinha(midiaFinal, legenda, FFMPEG_PATH);
            } catch (erro) {
                // Ex.: figurinha animada (webp) que o FFmpeg não consegue abrir → manda sem texto
                console.error('Não consegui escrever o texto, mandando sem:', erro.message);
            }
        }

        // 4.6) !figsom: separa o som do vídeo ANTES de virar figurinha (FIGSOM, pode apagar)
        let som = null;
        if (comando === '!figsom' && pedidoMusica) {
            await msg.reply('🎵 Procurando a música, só um instante...').catch(() => {});
            const r = await somDaMusica(pedidoMusica, msg, client, FFMPEG_PATH, '!figsom');
            if (r.erro) return msg.reply(r.erro).catch(() => {});
            som = r.stickerAudio;
            console.log(`🎵 Música da figsom: ${r.titulo} (${r.inicio}-${r.fim})`);
        } else if (comando === '!figsom') {
            if (alvo.type !== 'video') {
                return msg.reply('🔊 Pra figurinha com som:\n• num *vídeo*: *!figsom* (usa o som do vídeo)\n• numa *imagem*: *!figsom | nome da música* (ex.: *!figsom | why do birds suddenly appear 0:08*)').catch(() => {});
            }
            try {
                som = await somParaFigurinha(client, media, FFMPEG_PATH);
                if (!som) msg.reply('🔇 Esse vídeo não tem som, vou mandar a figurinha sem som.').catch(() => {});
            } catch (erro) {
                console.error(`🔇 Não consegui preparar o som: ${String(erro.message || erro).split('\n')[0]}`);
            }
        }

        // 4.7) Vídeo vira figurinha animada aqui mesmo (a conversão da biblioteca quebra no FFmpeg novo)
        if (midiaFinal.mimetype.startsWith('video/')) {
            midiaFinal = await videoParaWebp(midiaFinal, FFMPEG_PATH, DURACAO_MAX_VIDEO);
        } else if (som) {
            // Foto + som: vira figurinha animada, senão ao salvar o som se perde (FIGSOM)
            try {
                midiaFinal = await imagemParaAnimada(midiaFinal, FFMPEG_PATH);
            } catch (erro) {
                console.error(`⚠️ Não consegui deixar animada, mandando parada: ${String(erro.message || erro).split('\n')[0]}`);
            }
        }

        // 5) Envia de volta como figurinha
        // (se o WhatsApp recusar, mostra no terminal o tipo e o tamanho, para descobrir o motivo)
        const opcoesFigurinha = { sendMediaAsSticker: true, stickerName: NOME_PACOTE, stickerAuthor: AUTOR };
        try {
            if (som) {
                // Figurinha COM SOM; se der errado, manda a normal (FIGSOM)
                try {
                    const enviada = await msg.reply(midiaFinal, undefined, { ...opcoesFigurinha, extra: { stickerAudio: som } });
                    require('./bancofig').registrarSomEnviado(enviada, som); // pro !salvarfig guardar com som
                    console.log(`🔊 Figurinha com som enviada para ${msg.from} (${som.duration} s de som)`);
                    return;
                } catch (erro) {
                    console.error(`🔇 Figurinha com som falhou, mandando sem som: ${String(erro.message || erro).split('\n')[0]}`);
                }
            }
            await msg.reply(midiaFinal, undefined, opcoesFigurinha);
        } catch (erro) {
            const kb = Math.round((midiaFinal.data.length * 3) / 4 / 1024);
            console.error(`❌ WhatsApp recusou a figurinha (de ${alvo.type}, ${midiaFinal.mimetype}, ${kb} KB)`);
            throw erro;
        }

        console.log(`🎨 Figurinha criada para ${msg.from} (${alvo.type})`);
    } catch (erro) {
        console.error('Erro ao criar figurinha:', erro);
        msg.reply('❌ Deu erro ao criar a figurinha. Tente outra imagem.').catch(() => {});
    }
});

// ---------- QR Code "de emergência" ----------
// Em nov/2026 o WhatsApp Web mudou a página de login e a biblioteca parou de avisar
// o QR Code (bug conhecido: github.com/wwebjs/whatsapp-web.js/issues/201988).
// O QR continua desenhado na página, então lemos ele de lá e mostramos no terminal.
// Depois de escanear, a página recarrega e a biblioteca termina de conectar sozinha.
// Quando sair a correção oficial, este bloco pode ser apagado.
let ultimoQr = null;
let conectado = false;
client.on('qr', (qr) => { ultimoQr = qr; }); // se a biblioteca voltar a avisar, não mostra repetido
client.on('authenticated', () => { conectado = true; });
const vigiaQr = setInterval(async () => {
    if (conectado || NUMERO_PAREAR) return clearInterval(vigiaQr); // conectando por código: não precisa do QR
    try {
        const pagina = client.pupPage;
        if (!pagina || !pagina.url().includes('web.whatsapp.com')) return; // o endereço da tela de login mudou (não tem mais /login)
        const qr = await pagina.evaluate(() => {
            const el = document.querySelector('[data-ref]');
            return el ? el.getAttribute('data-ref') : null;
        });
        if (qr && qr !== ultimoQr) {
            ultimoQr = qr;
            console.log('\n📱 Escaneie o QR Code abaixo com o celular do bot:');
            console.log('   (WhatsApp > Dispositivos conectados > Conectar dispositivo)');
            console.log('   O QR muda a cada ~20 segundos; se não der, espere o próximo.\n');
            qrcode.generate(qr, { small: true });
            salvarFotoQr();
        }
    } catch { /* página recarregando: tenta de novo daqui a pouco */ }
}, 3000);

// Às vezes o Ctrl+C deixa o Chrome do bot aberto e ele "segura" a sessão (erro "The browser is already running").
// Antes de ligar, fecha SÓ o Chrome que usa a pasta de sessão do bot (.wwebjs_auth). O seu Chrome normal não é tocado.
function fecharChromeAntigoDoBot() {
    if (process.platform !== 'win32') return;
    try {
        const { execFileSync } = require('child_process');
        const script = "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'wwebjs_auth' } | " +
            'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }';
        const saida = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', timeout: 20000 }).trim();
        if (saida) console.log(`🧹 Fechei um Chrome antigo do bot que tinha ficado aberto (${saida.split(/\s+/).length} processo(s))`);
    } catch { /* se não der, segue normal */ }
}
fecharChromeAntigoDoBot();
console.log('🚀 Iniciando o bot... (a primeira vez pode demorar um pouco)');
client.initialize().catch((erro) => {
    // Com a página de login nova, a biblioteca desiste de esperar o QR e dá erro aqui.
    // Tudo bem: o vigia acima mostra o QR, e depois de escanear a biblioteca continua sozinha.
    if (!conectado) console.log(`ℹ️ A biblioteca não achou o QR sozinha (${String(erro.message || erro).split('\n')[0]}). Usando o QR de emergência.`);
});
