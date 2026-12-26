// ============================================================
//  Ferramentas compartilhadas
//  Funções usadas por mais de um arquivo (brincadeiras.js, grupos.js...).
//  Ter tudo num lugar só evita repetir o mesmo código em vários arquivos.
// ============================================================

const fs = require('fs');
const path = require('path');

// O WhatsApp às vezes entrega o "RG" da pessoa como texto e às vezes
// como objeto (e com o nome novo "$1"). Esta função sempre devolve texto.
function idDe(x) {
    if (!x) return null;
    if (typeof x === 'string') return x;
    return x._serialized || x.$1 || null;
}

// "5511999999999@c.us" → "5511999999999" (o número que vai depois do @ na menção)
const numero = (id) => id.split('@')[0];
const marcar = (id) => `@${numero(id)}`;

// Sorteia um item de uma lista (sorteio "de verdade", muda toda vez)
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Espera alguns milissegundos (1000 ms = 1 segundo)
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Hoje no formato 2026-11-04 (para os resultados "do dia")
const hoje = () => new Date().toLocaleDateString('sv-SE');

// Sorteio "do dia": o mesmo texto no mesmo dia sempre dá o mesmo número (de 0 a 1).
// Funciona transformando o texto num número (isso se chama "hash").
function sorteioDoDia(texto) {
    let hash = 2166136261;
    for (const letra of `${texto}|${hoje()}`) {
        hash ^= letra.codePointAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 4294967295;
}

// Sorteia um item da lista usando o sorteio do dia (mesmo item o dia todo)
const sortearDoDia = (lista, semente) => lista[Math.floor(sorteioDoDia(semente) * lista.length) % lista.length];

// Embaralha uma lista usando o sorteio do dia (mesma ordem o dia todo)
function embaralharDoDia(lista, semente) {
    return [...lista]
        .map((item, i) => ({ item, ordem: sorteioDoDia(`${semente}|${item}|${i}`) }))
        .sort((a, b) => a.ordem - b.ordem)
        .map((x) => x.item);
}

// Barrinha visual: 70% → ▰▰▰▰▰▰▰▱▱▱
function barra(porcentagem) {
    const cheios = Math.round(porcentagem / 10);
    return '▰'.repeat(cheios) + '▱'.repeat(10 - cheios);
}

// Pega a lista de membros do grupo (sem o próprio bot).
// Não usamos msg.getChat() porque ele quebra com o bug do "RG" ($1 no lugar
// de _serialized). Então buscamos os membros direto dentro do WhatsApp Web.
async function membrosDoGrupo(grupoId, client) {
    const resultado = await client.pupPage.evaluate(async (grupoId) => {
        try {
            const wid = window.require('WAWebWidFactory').createWid(grupoId);
            const chat = window.require('WAWebCollections').Chat.get(wid);
            if (!chat || !chat.groupMetadata) return { erro: 'grupo não encontrado' };

            // Atualiza a lista de membros (se falhar, usa a que já tem)
            try {
                const colecoes = window.require('WAWebCollections');
                await (colecoes.GroupMetadata || colecoes.WAWebGroupMetadataCollection).update(wid);
            } catch (e) { /* segue com a lista atual */ }

            // Converte o "RG" novo (@lid) para o número de telefone (@c.us), quando possível
            let paraTelefone = null;
            try { paraTelefone = window.require('WAWebLidMigrationUtils').toPn; } catch (e) { /* sem conversão */ }

            const participantes = chat.groupMetadata.participants;
            const lista = typeof participantes.getModelsArray === 'function'
                ? participantes.getModelsArray()
                : Array.from(participantes || []);

            const ids = lista.map((p) => {
                const w = (paraTelefone && paraTelefone(p.id)) || p.id;
                return w._serialized || w.$1 || String(w);
            });
            return { ids };
        } catch (e) {
            return { erro: `${e && e.name}: ${e && e.message}` };
        }
    }, grupoId);

    if (resultado.erro) throw new Error('Não consegui listar os membros do grupo: ' + resultado.erro);

    const euMesmo = idDe(client.info && client.info.wid);
    return resultado.ids.filter((id) => id && id !== euMesmo);
}

// A pessoa é administradora do grupo? (confere pelo "RG" novo @lid e pelo número @c.us)
async function ehAdminDoGrupo(grupoId, pessoaId, client) {
    if (!pessoaId) return false;
    return client.pupPage.evaluate((grupoId, pessoaId) => {
        try {
            const wid = window.require('WAWebWidFactory').createWid(grupoId);
            const chat = window.require('WAWebCollections').Chat.get(wid);
            if (!chat || !chat.groupMetadata) return false;
            let toPn = null;
            let toLid = null;
            try { ({ toPn, toLid } = window.require('WAWebLidMigrationUtils')); } catch (e) { /* sem conversão */ }
            const texto = (w) => (w && (w._serialized || w.$1)) || String(w);
            const participantes = chat.groupMetadata.participants;
            const lista = typeof participantes.getModelsArray === 'function'
                ? participantes.getModelsArray()
                : Array.from(participantes || []);
            return lista.some((p) => {
                const jeitos = [texto(p.id)];
                try { if (toPn && toPn(p.id)) jeitos.push(texto(toPn(p.id))); } catch (e) { /* ignora */ }
                try { if (toLid && toLid(p.id)) jeitos.push(texto(toLid(p.id))); } catch (e) { /* ignora */ }
                return jeitos.includes(pessoaId) && (p.isAdmin || p.isSuperAdmin);
            });
        } catch (e) {
            return false;
        }
    }, grupoId, pessoaId);
}

// Quem mandou a mensagem
function autorDe(msg, client) {
    return idDe(msg.author) || idDe(client.info && client.info.wid);
}

// O bot tem dois "RGs": o do número (@c.us) e o novo (@lid). Quando alguém
// marca o bot, pode vir qualquer um dos dois, então guardamos ambos.
let idsDoBot = null;
async function ehOBot(id, client) {
    if (!id) return false;
    if (!idsDoBot) {
        try {
            // Pergunta direto ao WhatsApp Web: "qual é o meu número e o meu @lid?"
            const ids = await client.pupPage.evaluate(() => {
                const eu = window.require('WAWebUserPrefsMeUser');
                const texto = (w) => (w ? w._serialized || w.$1 || String(w) : null);
                return [texto(eu.getMaybeMePnUser()), texto(eu.getMaybeMeLidUser())];
            });
            idsDoBot = new Set([idDe(client.info && client.info.wid), ...ids].filter(Boolean));
            console.log(`🤖 Meus RGs no WhatsApp: ${[...idsDoBot].join(' e ')}`);
        } catch (erro) {
            // Não guarda nada: tenta de novo na próxima vez
            console.error('Não consegui descobrir o @lid do bot:', erro.message);
            return id === idDe(client.info && client.info.wid);
        }
    }
    return idsDoBot.has(id);
}

// ---------- Foto de perfil ----------
// O client.getProfilePicUrl da biblioteca primeiro tenta abrir o CHAT com a
// pessoa e só depois pede a foto. Se o bot nunca conversou com ela no privado
// (ou o "RG" é do tipo @lid), essa primeira parte falha e a foto nunca vem.
// Aqui pedimos a foto direto, tentando de vários jeitos.
// Devolve o endereço (link) da foto, ou null se não tiver / estiver escondida.
async function linkDaFotoDePerfil(client, pessoaId) {
    const resultado = await client.pupPage.evaluate(async (pessoaId) => {
        const erros = [];
        const wids = [];
        try {
            const wid = window.require('WAWebWidFactory').createWid(pessoaId);
            wids.push(wid);
            // Se for @lid, tenta também pelo número de telefone (e vice-versa)
            try {
                const conv = window.require('WAWebLidMigrationUtils');
                const outro = pessoaId.endsWith('@lid') ? conv.toPn(wid) : conv.toLid(wid);
                if (outro) wids.push(outro);
            } catch (e) { /* sem conversão, segue só com o primeiro */ }
        } catch (e) {
            return { erros: [`createWid: ${e.message}`] };
        }

        const link = (r) => r && (r.eurl || r.imgFull || r.img) || null;
        for (const wid of wids) {
            // Jeito 1: pergunta direto ao servidor do WhatsApp
            try {
                const r = await window.require('WAWebContactProfilePicThumbBridge').requestProfilePicFromServer(wid);
                if (link(r)) return { url: link(r) };
            } catch (e) { erros.push(`servidor: ${e.name} ${e.message || ''}`); }
            // Jeito 2: procura na "memória" de fotos do WhatsApp Web
            try {
                const m = await window.require('WAWebCollections').ProfilePicThumb.find(wid);
                if (link(m)) return { url: link(m) };
            } catch (e) { erros.push(`memória: ${e.name} ${e.message || ''}`); }
        }
        return { erros };
    }, pessoaId);

    if (resultado.url) return resultado.url;
    if (resultado.erros && resultado.erros.length) console.log(`ℹ️ Sem foto de ${pessoaId}: ${resultado.erros.join(' | ')}`);
    return null;
}

// ---------- Anti-spam compartilhado ----------
// Todos os comandos de grupo (brincadeiras e funções) dividem o mesmo limite:
// no máximo 1 resposta a cada INTERVALO_COMANDOS_SEGUNDOS por grupo.
const INTERVALO_COMANDOS_SEGUNDOS = 5;
const ultimoComando = new Map(); // caderninho: grupo → horário do último comando

function podeResponder(grupoId) {
    const agora = Date.now();
    if (agora - (ultimoComando.get(grupoId) || 0) < INTERVALO_COMANDOS_SEGUNDOS * 1000) return false;
    ultimoComando.set(grupoId, agora);
    return true;
}

// ---------- Guardar dados em arquivo ----------
// Algumas funções precisam lembrar das coisas mesmo depois de reiniciar o bot
// (aniversários, contagem de mensagens). Guardamos em arquivos .json na pasta "dados".
// JSON é um formato de texto para guardar listas e objetos.
// (testes podem usar outra pasta com a variável PASTA_DADOS, para nunca mexer nos dados de verdade)
const PASTA_DADOS = process.env.PASTA_DADOS || path.join(__dirname, 'dados');

function lerDados(nome, padrao) {
    try {
        return JSON.parse(fs.readFileSync(path.join(PASTA_DADOS, `${nome}.json`), 'utf8'));
    } catch {
        return padrao; // arquivo ainda não existe (ou está corrompido): começa do zero
    }
}

function salvarDados(nome, dados) {
    try {
        fs.mkdirSync(PASTA_DADOS, { recursive: true });
        fs.writeFileSync(path.join(PASTA_DADOS, `${nome}.json`), JSON.stringify(dados, null, 2));
    } catch (erro) {
        console.error(`Erro ao salvar ${nome}.json:`, erro.message);
    }
}

// Mensagem mandada pelo próprio celular do bot: o WhatsApp põe o número do bot em "from"
// e o grupo em "to". Aqui a gente devolve a mensagem com "from" = grupo, igual às dos outros.
function comoMensagemDeGrupo(msg) {
    if (!msg.fromMe || !msg.to) return msg;
    return new Proxy(msg, {
        get(alvo, chave) {
            if (chave === 'from') return alvo.to;
            if (chave === 'author') return alvo.author || alvo.from;
            const valor = alvo[chave];
            return typeof valor === 'function' ? valor.bind(alvo) : valor;
        },
    });
}

// 🎄 Evento de Natal: de 24 a 26 de dezembro (horário de Brasília)
function ehNatal() {
    const d = new Date(Date.now() - 3 * 3600000);
    return d.getUTCMonth() === 11 && d.getUTCDate() >= 24 && d.getUTCDate() <= 26;
}

module.exports = {
    ehNatal,
    comoMensagemDeGrupo, idDe, numero, marcar, sortear, esperar, hoje,
    sorteioDoDia, sortearDoDia, embaralharDoDia, barra,
    membrosDoGrupo, ehAdminDoGrupo, autorDe, ehOBot, podeResponder, lerDados, salvarDados, linkDaFotoDePerfil,
};
