// ============================================================
//  Pokémon no grupo 🎮
//
//  De vez em quando um Pokémon selvagem aparece no grupo (com foto!).
//  Quem jogar a bola certa primeiro, captura.
//
//  !capturar             → joga uma Pokébola (ou: !capturar great / ultra / master)
//  !pokedex              → seus Pokémon (ou: !pokedex @pessoa)
//  !ver 3                → mostra a foto do seu Pokémon nº 3
//  !mochila              → suas bolas e suas vitórias
//  !diario               → bolas grátis, 1 vez por dia
//  !batalha @pessoa 3    → desafia alguém (3 = qual Pokémon seu; sem número = o mais forte)
//  !aceitar 2 / !recusar → responde o desafio
//  !soltar 3             → solta o Pokémon nº 3 (ganha 1 Pokébola)
//  !pokemon              → ajuda do jogo
//  !aparecer             → chama um Pokémon (se não tiver um esperando; 1 a cada 5 min por grupo)
//  !inicial charmander   → escolhe seu Pokémon inicial (1 vez só)
//  !doce 3 / !evoluir 3  → sobe o nível com Doce Raro / evolui quem já tem nível
//  !curar 3              → usa uma Poção no Pokémon desmaiado
//  !loja / !comprar      → troca moedas por bolas, doces e poções
//  Admins: !pokemon off / on (desliga ou liga neste grupo)
//
//  Dados dos 1025 Pokémon (gerações 1 a 9) e evoluções: pokemon-dados.json (da PokeAPI).
//  Fotos: artes oficiais do repositório público da PokeAPI.
//  O que cada jogador tem fica em dados/pokemon.json.
// ============================================================

const { MessageMedia } = require('whatsapp-web.js');
const { idDe, marcar, sortear, esperar, lerDados, salvarDados, ehAdminDoGrupo, comoMensagemDeGrupo, ehNatal } = require('./util');
const { ehDono, ehDonoPrincipal, podeInvocar, todosOsRgs } = require('./dono');
const { primeiroNome } = require('./humano');
const POKEMONS = require('./pokemon-dados.json');

// ---------- Configurações ----------
const LIGADO = true;
const CHANCE_APARECER = 0;           // 0 = Pokémon NUNCA aparece sozinho (só com !aparecer). Antes era 0.1 (10% das mensagens)
const MINUTOS_ENTRE_APARICOES = 20;  // ...mas no máximo 1 a cada 20 min por grupo
const MINUTOS_SOLTO = 3;             // Pokémon que alguém soltou fica no grupo só 3 min pra outro capturar (#162)
const MINUTOS_PARA_FUGIR = 10;       // o Pokémon selvagem vai embora depois de 10 min
const MINUTOS_ENTRE_CHAMADOS = 5;    // !aparecer: espera mínima desde o último Pokémon do grupo (o dono não espera)
const CHANCE_FUGIR_AO_ERRAR = 0.05;  // cada bola que erra: 5% de chance dele se assustar e fugir (0 = nunca)
const HORA_INICIO = 9;               // só aparecem das 9h...
const HORA_FIM = 23;                 // ...até as 23h (horário de Brasília)
const CHANCE_SHINY = 1 / 150;        // Pokémon brilhante ✨
const CHANCE_LENDARIO = 0.05;        // 5% de cada aparição é um lendário 🌟 (era 3%, antes 1%)
const CHANCE_FORMA = 0.01;           // 1% de cada aparição comum é uma forma especial (Vulpix de Alola, Gigantamax...)
const CHANCE_PIKACHU_BONE = 0.005; // chance extra de sair um Pikachu de Boné (0.005 = 1 a cada 200 aparições)
const AUMENTO_SORTE = 0.002;        // cada aparição SEM lendário no grupo soma +0,2% na chance do próximo (volta pra 5% quando sai um)
const SORTE_MAXIMA = 0.15;          // a chance nunca passa de 15% (sem contar a hora lendária)
const MULTIPLICADOR_HORA_LENDARIA = 3; // na hora lendária do dia, a chance fica 3x maior
const CHANCE_CACHORRO = 0.0005;     // CADA especial (Cachorro Oreja del México 🇲🇽, Orelhei Viralovski 🇷🇺): HIPER MEGA RARO (0.0005 = 1 a cada 2.000 aparições)
const CHANCE_FORMA_LENDARIA = 0.05;  // quando sai lendário, 5% de chance de ser forma especial (Zapdos de Galar, Lugia Sombrio...)
const MINUTOS_DESMAIADO = 30;        // quem perde a batalha fica desmaiado (ou usa uma Poção)
const NIVEL_INICIAL = 5;
const SEGUNDOS_ENTRE_BOLAS = 4;      // por pessoa, pra ninguém spammar bola
const MINUTOS_PARA_ACEITAR = 2;      // tempo pra aceitar uma batalha
const MAX_POKEMONS = 200;            // por jogador

// O que cada jogador ganha quando começa a jogar
const KIT_INICIAL = { pokebola: 10, greatball: 3, ultraball: 1, masterball: 0 };

const BOLAS = {
    pokebola: { nome: 'Pokébola', emoji: '🔴', bonus: 1 },
    greatball: { nome: 'Great Ball', emoji: '🔵', bonus: 1.5 },
    ultraball: { nome: 'Ultra Ball', emoji: '🟡', bonus: 2 },
    masterball: { nome: 'Master Ball', emoji: '🟣', bonus: Infinity }, // nunca erra
};
// Como as pessoas podem escrever o nome da bola
const APELIDOS_BOLA = {
    pokebola: 'pokebola', 'pokébola': 'pokebola', poke: 'pokebola', normal: 'pokebola',
    great: 'greatball', greatball: 'greatball', grande: 'greatball', azul: 'greatball',
    ultra: 'ultraball', ultraball: 'ultraball', amarela: 'ultraball',
    master: 'masterball', masterball: 'masterball', roxa: 'masterball',
};

// ---------- Tipos: nome, emoji, golpe e quem é forte contra quem ----------
const TIPOS = {
    normal: ['Normal', '⚪', 'Investida'], fire: ['Fogo', '🔥', 'Lança-Chamas'],
    water: ['Água', '💧', 'Surf'], electric: ['Elétrico', '⚡', 'Choque do Trovão'],
    grass: ['Planta', '🌿', 'Folha Navalha'], ice: ['Gelo', '❄️', 'Raio de Gelo'],
    fighting: ['Lutador', '🥊', 'Golpe de Caratê'], poison: ['Veneno', '☠️', 'Bomba de Lodo'],
    ground: ['Terra', '🌍', 'Terremoto'], flying: ['Voador', '🪽', 'Ataque de Asa'],
    psychic: ['Psíquico', '🔮', 'Psíquico'], bug: ['Inseto', '🐛', 'Picada'],
    rock: ['Pedra', '🪨', 'Deslize de Pedras'], ghost: ['Fantasma', '👻', 'Bola Sombria'],
    dragon: ['Dragão', '🐉', 'Fúria do Dragão'], dark: ['Sombrio', '🌑', 'Mordida'],
    steel: ['Aço', '⚙️', 'Cauda de Ferro'], fairy: ['Fada', '🧚', 'Brilho Mágico'],
};
// atacante → { defensor: multiplicador } (o que não está aqui = 1x)
const EFETIVIDADE = {
    normal: { rock: 0.5, ghost: 0, steel: 0.5 },
    fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
    water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
    ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
    poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
    ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
    flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
    psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
    rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
    ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
    dragon: { dragon: 2, steel: 0.5, fairy: 0 },
    dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
    steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
    fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

// Formas Mega (Mega Charizard X, Mega Gengar...): têm número próprio (10034...) e NÃO aparecem selvagens.
// Cada uma guarda de qual espécie ela vem ("base").
const MEGAS = new Map();
for (const p of POKEMONS) {
    for (const m of p.megas || []) MEGAS.set(m.id, { ...m, base: p.id, captura: p.captura, lendario: p.lendario });
}
// Formas regionais e especiais (Vulpix de Alola, Zapdos de Galar, Giratina Origem...): pokemon-formas.json.
// Elas aparecem selvagens como qualquer outro. As Primais (Groudon/Kyogre) entram como "Mega" (usam a Pedra Mega).
const FORMAS = new Map();
for (const f of require('./pokemon-formas.json')) {
    if (f.primal) {
        const base = POKEMONS[f.base - 1];
        base.megas = base.megas || [];
        if (!base.megas.some((m) => m.id === f.id)) base.megas.push({ id: f.id, nome: f.nome, sufixo: 'primal', tipos: f.tipos, forca: f.forca, primal: true });
        MEGAS.set(f.id, { ...base.megas.find((m) => m.id === f.id), base: base.id, captura: base.captura, lendario: base.lendario });
    } else {
        FORMAS.set(f.id, f);
        // Forma com Mega própria (Mewtwo Sombrio → Mega Mewtwo Sombrio)
        for (const m of f.megas || []) MEGAS.set(m.id, { ...m, base: f.id, captura: f.captura, lendario: f.lendario });
    }
}
const especie = (id) => POKEMONS[id - 1] || MEGAS.get(id) || FORMAS.get(id);
const tiposTexto = (p) => p.tipos.map((t) => `${TIPOS[t][1]} ${TIPOS[t][0]}`).join(' / ');
const emojiDe = (p) => TIPOS[p.tipos[0]][1];
const fotoUrl = (id, shiny) => {
    const p = typeof especie === 'function' ? especie(id) : null; // formas como Arceus de Fogo têm um nome de foto próprio (ex.: 493-fire)
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${shiny ? 'shiny/' : ''}${(p && p.fotoNome) || id}.png`;
};

// Foto pra mandar no WhatsApp. Sombrios sem arte própria usam a foto do normal no
// estilo Sombrio do Pokémon GO: cores normais com uma chama roxa em volta e fundo escuro
// (feita com o FFmpeg uma vez e guardada numa pasta temporária).
const FILTRO_SOMBRIO = '[0]format=rgba,pad=iw+120:ih+120:60:60:color=0x00000000,split=5[a][b][c][d][e];' +
    '[a]eq=brightness=-0.06:saturation=0.85[corpo];' +
    '[b]alphaextract,boxblur=30,lutyuv=y=val*2.2[brilho];[c]lutrgb=r=90:g=15:b=160:a=255[roxo];[roxo][brilho]alphamerge[aura];' + // chama roxa grande
    '[d]alphaextract,boxblur=8,lutyuv=y=val*2.5[brilho2];[e]lutrgb=r=190:g=70:b=255:a=255[roxo2];[roxo2][brilho2]alphamerge[aura2];' + // contorno roxo claro
    '[aura][aura2]overlay[auras];[auras]split[s1][s2];[s1]lutrgb=r=13:g=7:b=22:a=255[fundo];[fundo][s2]overlay[f2];[f2][corpo]overlay=format=auto';
async function fotoPokemon(id, shiny) {
    const p = especie(id);
    // Arte guardada na pasta do bot (o Lugia Sombrio usa a arte oficial do Pokémon XD: imagens/lugia-sombrio.png)
    if (p && p.fotoArquivo) return MessageMedia.fromFilePath(pathExtras.join(__dirname, (shiny && p.fotoArquivoShiny) || p.fotoArquivo));
    // Qualquer Sombrio com uma imagem na pasta "imagens" com o nome dele usa essa imagem.
    // Ex.: imagens/mewtwo-sombrio.png, imagens/ho-oh-sombrio.png
    if (p && p.sombrio) {
        const nomeArquivo = p.nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
            const arquivoProprio = pathExtras.join(__dirname, 'imagens', `${nomeArquivo}.${ext}`);
            if (fsExtras.existsSync(arquivoProprio)) return MessageMedia.fromFilePath(arquivoProprio);
        }
    }
    if (!p || !p.sombrio) return MessageMedia.fromUrl(fotoUrl(id, shiny), { unsafeMime: true });
    const arquivo = pathExtras.join(osExtras.tmpdir(), `pokemon-sombrio3-${id}${shiny ? '-shiny' : ''}.png`);
    if (!fsExtras.existsSync(arquivo)) {
        const original = arquivo.replace('.png', '-original.png');
        const resposta = await fetch(fotoUrl(p.fotoDe, shiny));
        if (!resposta.ok) throw new Error(`foto ${resposta.status}`);
        fsExtras.writeFileSync(original, Buffer.from(await resposta.arrayBuffer()));
        await new Promise((ok, falhou) => execFile(ffmpeg(),
            ['-loglevel', 'error', '-y', '-i', original, '-filter_complex', FILTRO_SOMBRIO, '-frames:v', '1', arquivo],
            (erro) => (erro ? falhou(erro) : ok())));
    }
    return MessageMedia.fromFilePath(arquivo);
}

// ---------- Jogadores (salvos em dados/pokemon.json) ----------
const dados = lerDados('pokemon', { jogadores: {}, gruposDesligados: [] });
const salvar = () => salvarDados('pokemon', dados);

// O jogo começa DESLIGADO nos grupos: um admin liga com "!pokemon on".
// Na primeira vez, os grupos onde Pokémon já tinham aparecido continuam ligados.
if (!Array.isArray(dados.gruposLigados)) {
    const jaTinham = [...Object.keys(dados.itensNoChao || {}), ...Object.keys(dados.selvagens || {})];
    dados.gruposLigados = [...new Set(jaTinham)].filter((g) => !(dados.gruposDesligados || []).includes(g));
    salvar();
}
const grupoLigado = (grupoId) => dados.gruposLigados.includes(grupoId);

// ---------- Treinador próprio do grupo (!novotreinador) ----------
// Quem cria um treinador num grupo começa do zero SÓ ali. Nos outros grupos continua o de sempre.
// O "contexto" guarda em qual grupo o comando está rodando (vale até depois de await e timers).
const { AsyncLocalStorage } = require('async_hooks');
const contexto = new AsyncLocalStorage();
if (!dados.treinadoresDoGrupo) dados.treinadoresDoGrupo = {}; // grupo → { pessoa → treinador }
const grupoDoContexto = () => (contexto.getStore() || {}).grupo || null;
const doGrupo = (id, grupo) => {
    const t = dados.treinadoresDoGrupo[grupo || grupoDoContexto()];
    return (t && t[id]) || null;
};
// O treinador que vale aqui: o do grupo (se a pessoa criou) ou o de sempre
const registro = (id, grupo) => doGrupo(id, grupo) || dados.jogadores[id];

function jogador(id, msg) {
    const grupo = grupoDoContexto() || (msg && msg.from && msg.from.endsWith('@g.us') ? msg.from : null);
    const proprio = doGrupo(id, grupo);
    if (!proprio && !dados.jogadores[id]) {
        dados.jogadores[id] = { nome: null, bolas: { ...KIT_INICIAL }, pokemons: [], ultimoDiario: null, vitorias: 0, derrotas: 0 };
    }
    const j = proprio || dados.jogadores[id];
    // Campos que vieram depois (jogadores antigos não tinham)
    if (j.moedas === undefined) j.moedas = 0;
    if (j.sequencia === undefined) j.sequencia = 0;
    if (!j.itens) j.itens = { doce: 1, pocao: 2 };
    if (msg) j.nome = primeiroNome(msg) || j.nome; // guarda o nome pra usar nas batalhas
    return j;
}

// ---------- Moedas e loja ----------
// Quanto cada captura vale: Pokémon difícil de pegar vale mais
function moedasDaCaptura(p, shiny) {
    let moedas = 10 + Math.round((255 - p.captura) / 10); // comum ~10, raro ~35
    if (p.lendario) moedas += 150;
    if (p.especial) moedas += 300; // hiper mega raro
    if (shiny) moedas += 50;
    return moedas;
}
const MOEDAS_VITORIA = 25;
const PRECOS = { pokebola: 15, greatball: 40, ultraball: 90, masterball: 1500, doce: 60, pocao: 25, mega: 500, ovo: 150 };
// Itens que não são bolas (ficam em j.itens)
const ITENS = {
    doce: { nome: 'Doce Raro', emoji: '🍬' },
    pocao: { nome: 'Poção', emoji: '🧪' },
    mega: { nome: 'Pedra Mega', emoji: '💎' },
    ovo: { nome: 'Ovo Pokémon', emoji: '🥚' },
};
const APELIDOS_ITEM = {
    doce: 'doce', doces: 'doce', docinho: 'doce', candy: 'doce', raro: 'doce',
    pocao: 'pocao', 'poção': 'pocao', pocoes: 'pocao', 'poções': 'pocao', potion: 'pocao',
    mega: 'mega', pedra: 'mega', pedramega: 'mega', megapedra: 'mega',
    ovo: 'ovo', ovos: 'ovo', egg: 'ovo',
};
// Nome e emoji de qualquer coisa da loja (bola ou item)
const infoDe = (tipo) => BOLAS[tipo] || ITENS[tipo];
const nomeDo = (id) => (registro(id) && registro(id).nome) || marcar(id);

// Data de hoje em Brasília ("2026-12-05")
const hojeBrasilia = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const ontemBrasilia = () => new Date(Date.now() - 27 * 3600 * 1000).toISOString().slice(0, 10);
const horaBrasilia = () => new Date(Date.now() - 3 * 3600 * 1000).getUTCHours();

// ---------- Aparecer ----------
// Pokémon selvagens que estão esperando captura: grupo → { id, nivel, shiny, desde, tentativas }.
// Ficam salvos no arquivo (dados.selvagens), então NÃO somem se o bot reiniciar.
dados.selvagens = dados.selvagens || {};
const venceu = (s) => Date.now() - s.desde >= MINUTOS_PARA_FUGIR * 60 * 1000;
const selvagens = {
    get: (grupo) => {
        const s = dados.selvagens[grupo];
        return s && !venceu(s) ? s : undefined; // passou do tempo = já foi embora
    },
    has: (grupo) => Boolean(selvagens.get(grupo)),
    set: (grupo, s) => { dados.selvagens[grupo] = s; salvar(); },
    delete: (grupo) => { delete dados.selvagens[grupo]; salvar(); },
};
const ultimaAparicao = new Map();  // grupo → quando apareceu o último

// Relógio: a cada 30 s confere quem já passou do tempo e foge.
// (um relógio só, que funciona até depois de reiniciar o bot)
let relogio = null;
function ligarRelogio(client) {
    if (relogio) return;
    relogio = setInterval(() => {
        for (const [grupo, s] of Object.entries(dados.selvagens)) {
            if (!venceu(s)) continue;
            delete dados.selvagens[grupo];
            salvar();
            // Só avisa que fugiu se alguém tentou pegar (senão ele vai embora quietinho)
            if (s.tentativas > 0) client.sendMessage(grupo, `💨 O ${especie(s.id).nome} selvagem cansou de esperar e fugiu!`).catch(() => {});
        }
    }, 30 * 1000);
}

// Sorteia uma espécie: os comuns aparecem bem mais que os raros, lendários quase nunca
// As formas especiais ficam numa lista separada e quase nunca aparecem (veja CHANCE_FORMA)
const LENDARIOS = POKEMONS.filter((p) => p.lendario);
const COMUNS = POKEMONS.filter((p) => !p.lendario);
// "exclusivo" (Lugia Sombrio) nunca aparece sozinho nem em raid: só o dono principal invoca
const FORMAS_LENDARIAS = [...FORMAS.values()].filter((p) => p.lendario && !p.exclusivo);
const FORMAS_COMUNS = [...FORMAS.values()].filter((p) => !p.lendario && !p.especial);
const ESPECIAIS = [...FORMAS.values()].filter((p) => p.especial); // hiper mega raros (cada um com a mesma chance) // "especial" (Cachorro Oreja) tem chance própria
// Sorteia uma da lista; os mais fáceis de capturar saem mais (Gigantamax sai pouco)
function sortearPorPeso(lista) {
    const noite = ehNoite();
    let sorteio = Math.random() * lista.reduce((soma, p) => soma + pesoDe(p, noite), 0);
    for (const p of lista) {
        sorteio -= pesoDe(p, noite);
        if (sorteio <= 0) return p;
    }
    return lista[0];
}
function sortearForma(lendaria, geracao) {
    const lista = (lendaria ? FORMAS_LENDARIAS : FORMAS_COMUNS).filter((p) => !geracao || p.geracao === geracao);
    if (!lista.length) return null;
    return lendaria ? sortear(lista) : sortearPorPeso(lista);
}
const PESO_TOTAL_COMUNS = COMUNS.reduce((soma, p) => soma + p.captura, 0);

// Regiões (cada uma é uma geração): "!aparecer kanto"
const REGIOES = {
    kanto: 1, johto: 2, hoenn: 3, sinnoh: 4, unova: 5, unova2: 5, isshu: 5,
    kalos: 6, alola: 7, galar: 8, paldea: 9,
};
const NOMES_REGIOES = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea'];

// Hora lendária: todo dia, 1 hora sorteada entre 10h e 23h (a mesma pro dia todo, ninguém sabe qual é)
function horaLendariaDeHoje() {
    const d = new Date();
    let x = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    x = Math.imul(x ^ (x >>> 13), 2654435761) >>> 0;
    return 10 + (x % 14);
}
const ehHoraLendaria = () => new Date().getHours() === horaLendariaDeHoje();

// 🎄 Natal (24 a 26/12): lendário 2x mais, e 60% dos lendários são de Gelo ou Fada; Delibird e Pokémon de Gelo aparecem muito mais
const NATAL_MULT_LENDARIO = 2;
const NATAL_CHANCE_LENDARIO_GELO_FADA = 0.6;
const NATAL_CHANCE_GELO = 0.3;   // das aparições comuns, 30% viram Delibird ou Gelo
const NATAL_CHANCE_PRESENTE = 0.3; // 30% das capturas vêm com presente
const geloOuFada = (p) => p.tipos.includes('ice') || p.tipos.includes('fairy');
function sortearDeNatal(lendario, geracao) {
    if (lendario) {
        const l = LENDARIOS.filter((p) => geloOuFada(p) && (!geracao || p.geracao === geracao));
        return l.length && Math.random() < NATAL_CHANCE_LENDARIO_GELO_FADA ? sortear(l) : null;
    }
    if (Math.random() >= NATAL_CHANCE_GELO) return null;
    if (!geracao && Math.random() < 0.25) return especie(225); // Delibird, o Papai Noel dos Pokémon
    const gelo = COMUNS.filter((p) => p.tipos.includes('ice') && (!geracao || p.geracao === geracao));
    return gelo.length ? sortearPorPeso(gelo) : null;
}

function sortearEspecie(geracao, chanceLendario = CHANCE_LENDARIO) {
    if (!geracao && ESPECIAIS.length && Math.random() < CHANCE_CACHORRO * ESPECIAIS.length) return sortear(ESPECIAIS);
    if (!geracao && Math.random() < CHANCE_PIKACHU_BONE) return sortear(FORMAS_COMUNS.filter((p) => p.base === 25 && /Boné/.test(p.nome)));
    if (geracao) {
        // Região escolhida: só Pokémon dessa geração (lendário com a mesma chance de sempre)
        const lendarios = LENDARIOS.filter((p) => p.geracao === geracao);
        if (lendarios.length && Math.random() < chanceLendario) {
            if (ehNatal()) { const n = sortearDeNatal(true, geracao); if (n) return n; }
            return (Math.random() < CHANCE_FORMA_LENDARIA && sortearForma(true, geracao)) || sortear(lendarios);
        }
        if (ehNatal()) { const n = sortearDeNatal(false, geracao); if (n) return n; }
        if (Math.random() < CHANCE_FORMA) {
            const forma = sortearForma(false, geracao);
            if (forma) return forma;
        }
        const daRegiao = COMUNS.filter((p) => p.geracao === geracao);
        const noite = ehNoite();
        let sorteio = Math.random() * daRegiao.reduce((soma, p) => soma + pesoDe(p, noite), 0);
        for (const p of daRegiao) {
            sorteio -= pesoDe(p, noite);
            if (sorteio <= 0) return p;
        }
        return daRegiao[0];
    }
    // 5% de chance de ser lendário (ou mais, com a sorte do grupo / hora lendária)
    if (Math.random() < chanceLendario) {
        if (ehNatal()) { const n = sortearDeNatal(true); if (n) return n; }
        return (Math.random() < CHANCE_FORMA_LENDARIA && sortearForma(true)) || sortear(LENDARIOS);
    }
    if (ehNatal()) { const n = sortearDeNatal(false); if (n) return n; }
    if (Math.random() < CHANCE_FORMA) return sortearForma(false);
    // Senão, os fáceis de capturar aparecem mais (Pidgey aparece muito mais que Dratini).
    // De noite, Fantasma e Sombrio aparecem mais; de dia, Planta e Inseto.
    const noite = ehNoite();
    let sorteio = Math.random() * PESO_TOTAL[noite ? 'noite' : 'dia'];
    for (const p of COMUNS) {
        sorteio -= pesoDe(p, noite);
        if (sorteio <= 0) return p;
    }
    return COMUNS[0];
}

// "escolha" (só o dono usa): { especie, nivel, shiny } pra escolher o Pokémon. Sem escolha = sorteio.
// ---------- Achar o Pokémon da pessoa pelo NOME ou APELIDO (em vez do número) ----------
// "!ver pikachu", "!curar Fofinho", "!mega charizard x" → devolve o número e o que sobrou ("x")
const PALAVRAS_QUE_NAO_SAO_NOME = /^(aposta|apostar|valendo|time|times|equipe|3x3|3v3|golpes|golpe|manual)$/i;
function acharPorNome(pessoa, palavras) {
    const j = registro(pessoa);
    if (!j || !j.pokemons.length) return null;
    const ws = palavras.filter((w) => !/^\d+$/.test(w) && !w.startsWith('@') && !PALAVRAS_QUE_NAO_SAO_NOME.test(w));
    for (let n = ws.length; n >= 1; n--) {
        const alvo = normalizar(ws.slice(0, n).join(' '));
        // 1º: apelido igualzinho
        let i = j.pokemons.findIndex((x) => x.apelido && normalizar(x.apelido) === alvo);
        // 2º: nome da espécie (se tiver vários, pega o de nível mais alto)
        if (i < 0) {
            let melhor = -1;
            j.pokemons.forEach((x, k) => {
                if (normalizar(especie(x.especie).nome) === alvo && (melhor < 0 || x.nivel > j.pokemons[melhor].nivel)) melhor = k;
            });
            i = melhor;
        }
        if (i >= 0) return { numero: i + 1, resto: ws.slice(n) };
    }
    return null;
}
const COMANDOS_COM_POKEMON = new Set(['!travar', '!trancar', '!destravar', '!destrancar', '!lutar', '!luta', '!treinar', '!treino', '!ver', '!batalha', '!parceiro', '!curar', '!doce', '!mega', '!evoluir', '!atacar', '!aceitar']);

// ---------- Datas comemorativas: o 1º !aparecer do dia em cada grupo é um LENDÁRIO 🎉 ----------
const DATAS_ESPECIAIS = {
    '01-01': '🎆 *FELIZ ANO NOVO!*', '02-27': '🎮 *É O DIA DO POKÉMON!*', '04-01': '🤡 *1º de abril...* mas esse é de verdade!',
    '06-12': '💘 *DIA DOS NAMORADOS!*', '10-12': '🧸 *DIA DAS CRIANÇAS!*', '10-31': '🎃 *HALLOWEEN!*',
    '12-24': '🎄 *VÉSPERA DE NATAL!*', '12-25': '🎅 *FELIZ NATAL!*', '12-31': '🥂 *ÚLTIMO DIA DO ANO!*',
};
function eventoDeHoje(grupoId) {
    const agora = new Date();
    const hoje = agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); // "2026-12-25"
    const titulo = DATAS_ESPECIAIS[hoje.slice(5)];
    if (!titulo) return null;
    dados.eventos = dados.eventos || {};
    if (dados.eventos[grupoId] === hoje) return null; // esse grupo já ganhou o lendário de hoje
    dados.eventos[grupoId] = hoje;
    salvar();
    return titulo;
}

async function fazerAparecer(grupoId, client, escolha = {}) {
    // Sorte lendária do grupo: cada aparição sem lendário aumenta a chance da próxima
    dados.sorteLendaria = dados.sorteLendaria || {};
    const falhas = dados.sorteLendaria[grupoId] || 0;
    const horaLendaria = !escolha.especie && ehHoraLendaria();
    const chanceLendario = Math.min(Math.min(CHANCE_LENDARIO + falhas * AUMENTO_SORTE, SORTE_MAXIMA) * (horaLendaria ? MULTIPLICADOR_HORA_LENDARIA : 1) * (ehNatal() ? NATAL_MULT_LENDARIO : 1), 0.6);
    const p = escolha.especie || sortearEspecie(escolha.geracao, chanceLendario);
    let textoSorte = '';
    if (!escolha.especie) {
        dados.sorteLendaria[grupoId] = p.lendario ? 0 : falhas + 1;
        salvar();
        const proxima = Math.min(CHANCE_LENDARIO + dados.sorteLendaria[grupoId] * AUMENTO_SORTE, SORTE_MAXIMA);
        if (ehNatal()) textoSorte += '🎄 _Evento de Natal: lendários 2x mais (muitos de Gelo e Fada), Delibird por aí e presente nas capturas!_\n';
        if (horaLendaria) textoSorte += `⏰🌟 *HORA LENDÁRIA!* Até as ${horaLendariaDeHoje()}:59 a chance de lendário tá *${MULTIPLICADOR_HORA_LENDARIA}x maior*!\n`;
        textoSorte += p.lendario
            ? `🍀 _A sorte lendária do grupo voltou pra ${Math.round(CHANCE_LENDARIO * 100)}%._\n`
            : `🍀 Sorte lendária do grupo: *${(proxima * 100).toFixed(1).replace('.0', '').replace('.', ',')}%* no próximo\n`;
    }
    const nivel = escolha.nivel || Math.round(3 + Math.random() ** 2 * 47); // quase sempre nível baixo
    const shiny = escolha.shiny || Math.random() < CHANCE_SHINY;
    const solto = escolha.solto; // { pessoa, nome } quando veio do !soltar
    // Solto: "começa" mais velho, pra fugir em MINUTOS_SOLTO em vez de MINUTOS_PARA_FUGIR
    selvagens.set(grupoId, { id: p.id, nivel, shiny, desde: Date.now() - (solto ? (MINUTOS_PARA_FUGIR - MINUTOS_SOLTO) * 60000 : 0), tentativas: 0, ...(solto ? { soltoPor: solto.pessoa } : {}) });
    if (!solto) ultimaAparicao.set(grupoId, Date.now()); // soltar não atrasa o !aparecer

    // Às vezes tem uma bola caída no chão também
    let textoItem = '';
    if (!solto) delete dados.itensNoChao[grupoId];
    if (!solto && Math.random() < CHANCE_ITEM_NO_CHAO) {
        const item = { ...sortearItem(), desde: Date.now() };
        dados.itensNoChao[grupoId] = item;
        salvar();
        const b = BOLAS[item.tipo];
        textoItem = `\n\n🎁 *Opa! Tem ${item.quantidade} ${b.nome}${item.quantidade > 1 ? 's' : ''} ${b.emoji} caída${item.quantidade > 1 ? 's' : ''} no chão!* Quem mandar *!pegar* primeiro, leva!`;
    }

    const titulo = p.lendario ? `🌟 UM *${p.nome.toUpperCase()}* LENDÁRIO APARECEU!!! 🌟` : `${emojiDe(p)} Um *${p.nome}* selvagem apareceu!`;
    const MIMOS = ['🎁 _Um mimo do dono pra vocês!_', '🎁 _Presentinho do dono, aproveitem!_', '🎁 _O dono mandou esse de presente pra vocês 💝_', '🎁 _Mimo do chefe! Quem pegar primeiro leva._'];
    const legenda = (escolha.mimo ? sortear(MIMOS) + '\n\n' : '') +
        (solto ? `👋 *${solto.nome}* soltou esse Pokémon! Ele tá perdido aqui no grupo... *quem pegar primeiro, leva!*\n\n` : '') +
        `${titulo}${shiny ? '\n✨ *E ELE É BRILHANTE (SHINY)!* ✨' : ''}${p.sombrio ? '\n😈 _Uma aura sombria envolve ele... o coração dele foi fechado._' : ''}${p.gigantamax ? '\n💥 _Ele está GIGANTE! Bem mais difícil de capturar..._' : ''}${golpeExclusivo(p) ? `\n👑 Golpe exclusivo: *${golpeExclusivo(p).emoji} ${golpeExclusivo(p).nome}*` : ''}${p.especial ? `\n${p.bandeira || ''}💎 *POKÉMON HIPER MEGA RARO!* 💎${p.bandeira || ''}\n` + '_Só aparece 1 vez a cada ~2.000! Quem pegar vai ter um dos mais raros do jogo!_' : ''}\n` +
        `Nível ${nivel} · ${tiposTexto(p)}\n` + textoSorte +
        (ehNoite() && (p.tipos.includes('ghost') || p.tipos.includes('dark')) ? '🌙 _De noite, Fantasma e Sombrio aparecem mais..._\n' : '') +
        '\n🔴 *!capturar* (Pokébola)  |  🔵 *!capturar great*  |  🟡 *!capturar ultra*\n' +
        `_Ele foge em ${solto ? MINUTOS_SOLTO : MINUTOS_PARA_FUGIR} minutos!_` +
        textoItem;

    try {
        const foto = await fotoPokemon(p.id, shiny);
        await client.sendMessage(grupoId, foto, { caption: legenda });
    } catch (erro) {
        // Se a foto falhar, manda só o texto (o jogo continua)
        console.error(`⚠️ Foto do Pokémon falhou: ${String(erro.message || erro).split(/\r?\n/)[0]}`);
        await client.sendMessage(grupoId, legenda);
    }
    console.log(`🎮 ${p.nome} (nv ${nivel}${shiny ? ', shiny' : ''}) apareceu no grupo ${grupoId}`);
    ligarRelogio(client); // depois de MINUTOS_PARA_FUGIR ele foge
}

// Chamado a cada mensagem: às vezes faz um Pokémon aparecer
// ---------- Aviso de novidades do jogo ----------
// Avisa cada grupo com Pokémon LIGADO uma vez só, quando alguém conversar lá.
// No máximo 1 aviso a cada 5 min (somando todos os grupos), pra não parecer spam.
// Pra mandar um aviso novo no futuro: troque a VERSAO_AVISO e o texto.
const AVISAR_SOZINHO = false; // false = o dono manda as novidades na mão (true = o bot avisa sozinho)
const VERSAO_AVISO = '2026-12-06';
const AVISO_NOVIDADES =
    '🎮 *NOVIDADES NO POKÉMON!* 🎮\n\n' +
    '🌍 Agora são as *9 gerações*: 1.025 Pokémon!\n' +
    '🌟 Lendários aparecem bem mais (1 em cada 100)\n' +
    '🎒 *!inicial* escolha seu inicial (Charmander, Piplup, Sprigatito...)\n' +
    '🔮 Pokémon *EVOLUEM*! Vença batalhas ou use *!doce 3* pra subir de nível\n' +
    '🧪 Quem perde a batalha desmaia: *!curar 3* com Poção\n' +
    '🏪 *!loja* agora vende Doce Raro e Poção\n' +
    '✏️ *!nomear 3 Fofinho* dá nome pro seu Pokémon\n\n' +
    '💰 *JOGO NOVO: ECONOMIA!* Manda *!economia*\n' +
    '👷 *!trabalhar*, 🦹 *!crime*, 🃏 *!blackjack 100*, 🏆 *!ricos*\n' +
    '🕴️ *!emprestimo 1000* pega dinheiro com o AGIOTA: 50% de juros e 24h pra pagar (*!pagar*).\n' +
    '⚠️ _Se não pagar, ele te MATA, quebra suas pernas ou leva o dobro!_\n\n' +
    '_Manda *!pokemon* pra ver todos os comandos_';
const ligouEm = Date.now();
let ultimoAviso = 0;

// Devolve true se vai mandar o aviso agora (aí o Pokémon não aparece junto)
function talvezAvisar(msg, client) {
    if (!AVISAR_SOZINHO) return false;
    dados.avisados = dados.avisados || {};
    if (dados.avisados[msg.from] === VERSAO_AVISO) return false;
    const agora = Date.now();
    if (agora - ligouEm < 3 * 60000) return false;      // espera o bot pôr em dia as mensagens antigas
    if (agora - ultimoAviso < 5 * 60000) return false;  // 1 aviso a cada 5 min no total
    ultimoAviso = agora;
    dados.avisados[msg.from] = VERSAO_AVISO;            // marca ANTES, pra nunca avisar 2 vezes
    salvar();
    esperar(5000 + Math.random() * 10000)               // espera uns segundos, como uma pessoa
        .then(() => client.sendMessage(msg.from, AVISO_NOVIDADES))
        .then(() => console.log(`📣 Aviso de novidades do Pokémon enviado ao grupo ${msg.from}`))
        .catch((e) => console.error('Erro no aviso do Pokémon:', e.message || e));
    return true;
}

// ---------- Grupos movimentados (pro !spawn) ----------
// O bot anota a hora da última mensagem de cada grupo e o nome dele.
// Assim o !spawn não precisa pedir a lista de conversas pro WhatsApp (que é bem lento).
if (!dados.atividade) dados.atividade = {};     // grupo → hora da última mensagem
if (!dados.nomesGrupos) dados.nomesGrupos = {}; // grupo → nome
const nomeJaBuscado = new Set(); // busca o nome uma vez por grupo cada vez que o bot liga (pega nome novo se mudarem)
let ultimoSalvarAtividade = 0;
function anotarAtividade(msg) {
    dados.atividade[msg.from] = Date.now();
    if (!nomeJaBuscado.has(msg.from)) {
        nomeJaBuscado.add(msg.from);
        msg.getChat().then((c) => {
            if (c && c.name && dados.nomesGrupos[msg.from] !== c.name) { dados.nomesGrupos[msg.from] = c.name; salvar(); }
        }).catch(() => {});
    }
    if (Date.now() - ultimoSalvarAtividade > 5 * 60 * 1000) { ultimoSalvarAtividade = Date.now(); salvar(); }
}

function talvezAparecer(msg, client) {
    return contexto.run({ grupo: msg.from }, () => talvezAparecerNoGrupo(msg, client));
}
async function talvezAparecerNoGrupo(msg, client) {
    ligarRelogio(client); // depois de reiniciar, volta a vigiar os selvagens que estavam salvos
    if (!LIGADO || !msg.from.endsWith('@g.us') || msg.fromMe) return;
    if (require('./jogosbloqueados').bloqueado(msg.from)) return; // grupo pediu pra tirar os jogos
    anotarAtividade(msg); // pro !spawn saber quais grupos estão movimentados
    await aCadaMensagem(msg, client); // quem é esse Pokémon, ovos e parceiro
    if (quizzes.has(msg.from)) return;
    if ((msg.body || '').trim().startsWith('!')) return;
    if (!grupoLigado(msg.from)) return;
    if (talvezAvisar(msg, client)) return;
    const hora = horaBrasilia();
    if (hora < HORA_INICIO || hora >= HORA_FIM) return;
    if (selvagens.has(msg.from)) return;
    if (Date.now() - (ultimaAparicao.get(msg.from) || 0) < MINUTOS_ENTRE_APARICOES * 60 * 1000) return;
    if (Math.random() >= CHANCE_APARECER) return;
    if (Math.random() < CHANCE_QUIZ && (await comecarQuiz(msg.from, client))) return;
    await fazerAparecer(msg.from, client);
}

// ---------- Capturar ----------
const ultimaBola = new Map(); // pessoa → quando jogou a última bola

async function capturar(msg, pessoa, nomeBola) {
    const selvagem = selvagens.get(msg.from);
    if (!selvagem) return msg.reply('👀 Não tem nenhum Pokémon selvagem por aqui agora. Fica de olho no grupo!');

    if (selvagem.soltoPor === pessoa) return msg.reply('👋 Foi você que soltou ele! Deixa outra pessoa pegar 😅');
    const tipoBola = APELIDOS_BOLA[(nomeBola || 'pokebola').toLowerCase()];
    if (!tipoBola) return msg.reply('🎒 Bolas: *!capturar* (Pokébola), *!capturar great*, *!capturar ultra* ou *!capturar master*');

    const espera = SEGUNDOS_ENTRE_BOLAS * 1000 - (Date.now() - (ultimaBola.get(pessoa) || 0));
    if (espera > 0) return null; // jogando rápido demais: ignora em silêncio
    ultimaBola.set(pessoa, Date.now());

    const j = jogador(pessoa, msg);
    const bola = BOLAS[tipoBola];
    if (j.bolas[tipoBola] <= 0) {
        return msg.reply(`🎒 Você não tem ${bola.nome}! Veja o que tem na *!mochila* ou pegue bolas grátis no *!diario*.`);
    }
    if (j.pokemons.length >= MAX_POKEMONS) return msg.reply(`📕 Sua Pokédex está cheia (${MAX_POKEMONS})! Use *!soltar* em algum.`);

    j.bolas[tipoBola] -= 1;
    selvagem.tentativas += 1;
    const p = especie(selvagem.id);

    // Chance de capturar: Pokémon comum (captura 255) ≈ 85%, lendário (captura 3) ≈ 11%, vezes o bônus da bola
    const chanceBase = 0.1 + (p.captura / 255) * 0.75;
    const chance = bola.bonus === Infinity ? 1 : Math.min(0.97, chanceBase * bola.bonus);
    const pegou = Math.random() < chance;
    const nome = j.nome || 'Você';

    if (!pegou) {
        salvar();
        const balancos = '...balançou'.repeat(1 + Math.floor(Math.random() * 3));
        const fugiu = Math.random() < CHANCE_FUGIR_AO_ERRAR;
        if (fugiu) selvagens.delete(msg.from);
        return msg.reply(
            `${bola.emoji} ${nome} jogou uma ${bola.nome}${balancos}\n💥 *Ele escapou!*` +
            (fugiu ? `\n💨 O ${p.nome} se assustou com a bola e fugiu correndo!\n_(às vezes eles fogem quando a bola erra)_` : `\n_Ainda dá pra tentar!_ (sobram ${j.bolas[tipoBola]} ${bola.nome})`),
        );
    }

    selvagens.delete(msg.from);
    const jaTinha = j.pokemons.some((x) => x.especie === p.id);
    j.pokemons.push({ especie: p.id, nivel: selvagem.nivel, shiny: selvagem.shiny, em: Date.now() });
    const foiSolto = Boolean(selvagem.soltoPor); // Pokémon que alguém soltou não dá moedas, prêmio nem missão (senão dava pra farmar soltando e pegando)
    const moedas = foiSolto ? 0 : moedasDaCaptura(p, selvagem.shiny);
    j.moedas += moedas;
    if (!jaTinha && !foiSolto) j.bolas.pokebola += 1; // prêmio por espécie nova
    const missao = foiSolto ? '' : registrarMissao(j, 'capturar', p);
    const presente = !foiSolto && ehNatal() && Math.random() < NATAL_CHANCE_PRESENTE ? '\n' + abrirPresentePokemon(j, 'captura') : '';
    salvar();
    console.log(`🎮 ${p.nome} capturado no grupo ${msg.from}`);
    return msg.reply(
        `${bola.emoji} ${nome} jogou uma ${bola.nome}...balançou...balançou...balançou... *CLICK!*\n\n` +
        `🎉 *${p.nome}${selvagem.shiny ? ' ✨' : ''}* (nível ${selvagem.nivel}) foi capturado!\n` +
        `É o nº *${j.pokemons.length}* da sua Pokédex\n` +
        `✏️ Dê um nome pra ele: *!nomear ${j.pokemons.length} Nome*\n` +
        (foiSolto ? '👋 _Era um Pokémon que alguém soltou (não dá moedas)_' : `💰 +${moedas} moedas`) +
        (jaTinha || foiSolto ? '' : '\n🆕 *Espécie nova!* Ganhou 1 Pokébola de prêmio 🔴') + missao + presente,
    );
}

// ---------- Pokédex, mochila, diário, ver, soltar ----------
const POR_PAGINA_POKEDEX = 40;
function pokedex(msg, pessoa, outro, paginaTexto) {
    const alvo = outro || pessoa;
    const j = jogador(alvo, outro ? null : msg);
    const de = outro ? marcar(alvo) : (j.nome || 'você');
    if (j.pokemons.length === 0) {
        return msg.reply(outro ? `📕 ${de} ainda não capturou nenhum Pokémon.` : '📕 Você ainda não tem Pokémon! Quando aparecer um no grupo, use *!capturar*.',
            undefined, outro ? { mentions: [alvo] } : undefined);
    }
    const especies = new Set(j.pokemons.map((x) => x.especie)).size;
    // #282: com mais de 40 a lista é dividida em páginas (!pokedex 2, !pokedex 3...)
    const paginas = Math.ceil(j.pokemons.length / POR_PAGINA_POKEDEX);
    const pagina = Math.min(Math.max(parseInt(paginaTexto, 10) || 1, 1), paginas);
    const inicio = (pagina - 1) * POR_PAGINA_POKEDEX;
    const linhas = j.pokemons.slice(inicio, inicio + POR_PAGINA_POKEDEX).map((x, k) => {
        const i = inicio + k;
        const p = especie(x.especie);
        return `${i + 1}. ${emojiDe(p)} ${rotulo(x)}${x.shiny ? ' ✨' : ''} · nv ${x.nivel}${megaDe(x) ? ' 💎' : ''}${desmaiado(x) ? ' 😵' : ''}${x.travado ? ' 🔒' : ''}`;
    });
    const mais = paginas > 1 ? `\n\n📄 Página *${pagina} de ${paginas}*${pagina < paginas ? ` · próxima: *!pokedex ${pagina + 1}*${outro ? ' @pessoa' : ''}` : ''}` : '';
    return msg.reply(
        `📕 *Pokédex de ${de}*\n${j.pokemons.length} capturados · ${especies} de ${POKEMONS.length} espécies\n\n` +
        linhas.join('\n') + mais +
        (outro ? '' : '\n\n_*!ver 1* mostra a foto · *!batalha @pessoa 1* pra lutar_'),
        undefined, outro ? { mentions: [alvo] } : undefined,
    );
}

// ---------- Pokédex por geração (prêmio ao completar) ----------
// Conta todas as espécies que a pessoa JÁ TEVE (como nos jogos: soltar ou trocar não tira da Pokédex).
const REGIAO_DA_GERACAO = (g) => NOMES_REGIOES[g - 1];
const TAMANHO_GERACAO = {};
for (const p of POKEMONS) TAMANHO_GERACAO[p.geracao] = (TAMANHO_GERACAO[p.geracao] || 0) + 1;
const GERACAO_DE = new Map(POKEMONS.map((p) => [p.id, p.geracao]));
const premioGeracao = (g) => ({ masterball: 1, moedas: TAMANHO_GERACAO[g] * 10 }); // Kanto: 1 Master + 1.510 moedas
const PREMIO_TODAS = { masterball: 3, moedas: 10000 };

// Junta o que a pessoa tem agora no registro e devolve as gerações que ela ACABOU de completar
function atualizarRegistro(j) {
    const reg = new Set(j.registro || []);
    for (const x of j.pokemons) if (GERACAO_DE.has(x.especie)) reg.add(x.especie);
    j.registro = [...reg];
    j.geracoesCompletas = j.geracoesCompletas || [];
    const novas = [];
    for (const g of Object.keys(TAMANHO_GERACAO).map(Number)) {
        if (j.geracoesCompletas.includes(g)) continue;
        const tem = j.registro.filter((id) => GERACAO_DE.get(id) === g).length;
        if (tem >= TAMANHO_GERACAO[g]) { j.geracoesCompletas.push(g); novas.push(g); }
    }
    return novas;
}

async function conferirGeracoes(msg, pessoa) {
    const j = registro(pessoa);
    if (!j) return;
    const antes = (j.registro || []).length;
    const novas = atualizarRegistro(j);
    if (!novas.length) { if (j.registro.length !== antes) salvar(); return; }
    const linhas = [];
    for (const g of novas) {
        const p = premioGeracao(g);
        j.bolas.masterball = (j.bolas.masterball || 0) + p.masterball;
        j.moedas += p.moedas;
        linhas.push(`🏅 *${REGIAO_DA_GERACAO(g)}* completa! (${TAMANHO_GERACAO[g]} espécies) → 🟣 ${p.masterball} Master Ball + 💰 ${p.moedas} moedas`);
    }
    let fim = '';
    if (j.geracoesCompletas.length === Object.keys(TAMANHO_GERACAO).length && !j.mestrePokemon) {
        j.mestrePokemon = true;
        j.bolas.masterball += PREMIO_TODAS.masterball;
        j.moedas += PREMIO_TODAS.moedas;
        fim = `\n\n👑🌎 *POKÉDEX NACIONAL COMPLETA!* 👑🌎\n${j.nome || 'Você'} agora é *MESTRE POKÉMON*!\n+ 🟣 ${PREMIO_TODAS.masterball} Master Balls e 💰 ${PREMIO_TODAS.moedas} moedas`;
    }
    salvar();
    await msg.reply(`🎉📕 *POKÉDEX DE GERAÇÃO COMPLETA!* 📕🎉\n\n${linhas.join('\n')}${fim}\n\n_Veja seu progresso na *!geracoes*_`).catch(() => {});
}

function geracoes(msg, pessoa) {
    const j = jogador(pessoa, msg);
    atualizarRegistro(j);
    const linhas = Object.keys(TAMANHO_GERACAO).map(Number).map((g) => {
        const tem = j.registro.filter((id) => GERACAO_DE.get(id) === g).length;
        const feito = j.geracoesCompletas.includes(g);
        const p = premioGeracao(g);
        return `${feito ? '✅' : '▫️'} *${REGIAO_DA_GERACAO(g)}*: ${tem}/${TAMANHO_GERACAO[g]}${feito ? '' : ` · prêmio: 🟣 ${p.masterball} Master + 💰 ${p.moedas}`}`;
    });
    return msg.reply(`📕 *POKÉDEX POR GERAÇÃO* de ${j.nome || 'você'}${j.mestrePokemon ? ' 👑 Mestre Pokémon' : ''}\n\n${linhas.join('\n')}\n\n` +
        `_Conta toda espécie que você já teve (soltar ou trocar não tira). Completar as 9: +🟣 ${PREMIO_TODAS.masterball} Master e 💰 ${PREMIO_TODAS.moedas}, e vira 👑 Mestre Pokémon!_`);
}

function mochila(msg, pessoa) {
    const j = jogador(pessoa, msg);
    const linhas = Object.entries(BOLAS).map(([tipo, b]) => `${b.emoji} ${b.nome}: *${j.bolas[tipo] || 0}*`);
    const itens = Object.entries(ITENS).map(([tipo, b]) => `${b.emoji} ${b.nome}: *${tipo === 'ovo' ? (j.ovos || []).length : j.itens[tipo] || 0}*`);
    return msg.reply(
        `🎒 *Mochila de ${j.nome || 'você'}*\n\n${linhas.join('\n')}\n${itens.join('\n')}\n\n` +
        `💰 Moedas: *${j.moedas}*\n` +
        `📕 Pokémon: ${j.pokemons.length} · ⚔️ Batalhas: ${j.vitorias} vitórias, ${j.derrotas} derrotas\n` +
        `🏅 Insígnias: ${j.insignias || 0}/8${j.campeao ? ` · 👑 Campeão da Liga ${j.campeao}x` : ''}\n` +
        `📕 Gerações completas: ${(j.geracoesCompletas || []).length ? j.geracoesCompletas.map((g) => REGIAO_DA_GERACAO(g)).join(', ') : 'nenhuma ainda'}${j.mestrePokemon ? ' 👑' : ''} (*!geracoes*)\n` +
        `🔥 Sequência do diário: ${j.ultimoDiario === hojeBrasilia() || j.ultimoDiario === ontemBrasilia() ? j.sequencia : 0} dias\n\n` +
        '_Bolas grátis todo dia no *!diario* · compre mais na *!loja*_',
    );
}

function diario(msg, pessoa) {
    const j = jogador(pessoa, msg);
    if (j.ultimoDiario === hojeBrasilia()) return msg.reply('🎁 Você já pegou o presente de hoje! Volta amanhã 😉');
    // Sequência: pegou ontem também? +1 dia. Senão, recomeça do 1.
    const ontem = j.ultimoDiario === ontemBrasilia();
    j.sequencia = ontem ? j.sequencia + 1 : 1;
    j.ultimoDiario = hojeBrasilia();

    const ganhou = { pokebola: 5, greatball: 2, ultraball: Math.random() < 0.3 ? 1 : 0, masterball: Math.random() < 0.02 ? 1 : 0 };
    const bonusSequencia = j.sequencia % 7 === 0; // a cada 7 dias seguidos: Ultra Ball extra
    if (bonusSequencia) ganhou.ultraball += 1;
    for (const [tipo, n] of Object.entries(ganhou)) j.bolas[tipo] = (j.bolas[tipo] || 0) + n;
    j.itens.doce = (j.itens.doce || 0) + 1;
    j.itens.pocao = (j.itens.pocao || 0) + 1;
    const ganhouOvo = Math.random() < CHANCE_OVO_DIARIO && darOvo(j);
    salvar();

    const lista = Object.entries(ganhou).filter(([, n]) => n > 0).map(([tipo, n]) => `${BOLAS[tipo].emoji} ${n} ${BOLAS[tipo].nome}${n > 1 ? 's' : ''}`);
    lista.push('🍬 1 Doce Raro', '🧪 1 Poção');
    if (ganhouOvo) lista.push('🥚 *1 Ovo Pokémon!* (veja com *!ovos*)');
    const faltam = 7 - (j.sequencia % 7);
    const fogo = `🔥 Sequência: *${j.sequencia} ${j.sequencia === 1 ? 'dia' : 'dias seguidos'}*`;
    return msg.reply(
        `🎁 *Presente do dia!*\n\n${lista.join('\n')}` +
        (ganhou.masterball ? '\n\n🟣 *UMA MASTER BALL!!!* Ela nunca erra!' : '') +
        `\n\n${fogo}` +
        (bonusSequencia ? '\n🏆 *7 dias seguidos! Ganhou uma Ultra Ball extra!*' : `\n_Faltam ${faltam} ${faltam === 1 ? 'dia' : 'dias'} pra ganhar uma Ultra Ball extra (não pode pular nenhum dia!)_`),
    );
}

async function ver(msg, pessoa, numero) {
    const j = jogador(pessoa, msg);
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply(`📕 Você não tem o Pokémon nº ${numero || '?'}. Veja a lista na *!pokedex*`);
    const p = especie(x.especie);
    const legenda = `${emojiDe(p)} *${rotulo(x)}${x.shiny ? ' ✨' : ''}* · nível ${x.nivel}\n${tiposTexto(p)} · força ${poder(x)}${p.lendario ? '\n🌟 Lendário!' : ''}\n${proximaEvolucao(x)}` +
        (desmaiado(x) ? `\n😵 Desmaiado (acorda em ${Math.ceil((x.desmaiadoAte - Date.now()) / 60000)} min ou com *!curar ${numero}*)` : '') +
        (megaDe(x)
            ? `\n💎 Segura Pedra Mega: nas batalhas vira *${megaDe(x).nome}* (${tiposTexto(megaDe(x))} · força ${poder(paraBatalha(x))})`
            : (p.megas ? `\n💎 Pode Mega Evoluir! Use *!mega ${numero}* com uma Pedra Mega` : '')) +
        // Golpes da batalha com golpes (o exclusivo de lendário e o da TM aparecem aqui)
        `\n\n🎯 *Golpes:* ${golpesDe(x).filter((g) => !g.cura).map((g) => `${g.emoji} ${g.nome}${g.exclusivo ? ' 👑' : ''}${g.tm ? ' 💿' : ''}`).join(' · ')}`;
    try {
        // Com Pedra Mega, mostra a foto da forma Mega
        const foto = await fotoPokemon(megaDe(x) ? x.mega : p.id, x.shiny);
        return msg.reply(foto, undefined, { caption: legenda });
    } catch {
        return msg.reply(legenda);
    }
}

// #277: !travar 5 / !destravar 5 → Pokémon travado não pode ser solto nem trocado (evita soltar sem querer)
function travar(msg, pessoa, numero, travar) {
    const j = jogador(pessoa, msg);
    if (!numero) {
        const lista = j.pokemons.map((x, i) => (x.travado ? `${i + 1}. ${rotulo(x)}` : null)).filter(Boolean);
        return msg.reply(`🔒 Use *!travar 5* (o número da *!pokedex*) pra proteger um Pokémon de ser solto ou trocado sem querer. *!destravar 5* libera.` +
            (lista.length ? `\n\n*Seus travados:*\n${lista.join('\n')}` : ''));
    }
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply(`🔒 Você não tem o Pokémon nº ${numero}. Veja na *!pokedex*`);
    if (travar) { x.travado = true; salvar(); return msg.reply(`🔒 ${rotulo(x)} travado! Agora ele não pode ser solto nem trocado. (*!destravar ${numero}* libera)`); }
    delete x.travado; salvar();
    return msg.reply(`🔓 ${rotulo(x)} destravado.`);
}

async function soltar(msg, pessoa, numero, client) {
    const j = jogador(pessoa, msg);
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply(`📕 Você não tem o Pokémon nº ${numero || '?'}. Use assim: *!soltar 3*`);
    if (x.travado) return msg.reply(`🔒 ${rotulo(x)} está *travado*, não dá pra soltar. Se quiser mesmo, destrave antes: *!destravar ${numero}*`);
    j.pokemons.splice(numero - 1, 1);
    j.bolas.pokebola += 1;
    salvar();
    // #162: no grupo, ele fica uns minutos por aí pra outra pessoa capturar (se não tiver outro selvagem ou quiz rolando)
    const grupo = msg.from.endsWith('@g.us') ? msg.from : null;
    if (grupo && client && !selvagens.has(grupo) && !quizzes.has(grupo)) {
        await msg.reply(`👋 Você soltou o ${rotulo(x)}. (ganhou 1 Pokébola)`);
        await fazerAparecer(grupo, client, { especie: especie(x.especie), nivel: x.nivel, shiny: x.shiny, solto: { pessoa, nome: j.nome || 'Alguém' } });
        return;
    }
    return msg.reply(`👋 Você soltou o ${rotulo(x)}. Ele voltou pra natureza feliz 🌳\n(ganhou 1 Pokébola)`);
}

// ---------- Dar nome (apelido) pro Pokémon ----------
// "Fofinho (Pikachu)" quando tem apelido; só "Pikachu" quando não tem
const rotulo = (x) => (x.apelido ? `${x.apelido} (${especie(x.especie).nome})` : especie(x.especie).nome);
// Versão curta, pra narração das batalhas
const apelidoOu = (x) => x.apelido || especie(x.especie).nome;
const TAMANHO_MAX_APELIDO = 20;

function nomear(msg, pessoa, numero, texto) {
    const j = jogador(pessoa, msg);
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply('✏️ Use assim: *!nomear 3 Fofinho* (o número é o da sua *!pokedex*)');
    // Tira símbolos que bagunçam a formatação do WhatsApp e espaços sobrando
    const apelido = (texto || '').replace(/[*_~`@\r\n]/g, '').replace(/\s+/g, ' ').trim();
    const nomeEspecie = especie(x.especie).nome;
    if (!apelido) {
        if (!x.apelido) return msg.reply(`✏️ Faltou o nome! Ex.: *!nomear ${numero} Fofinho*`);
        delete x.apelido;
        salvar();
        return msg.reply(`✏️ Pronto, seu ${nomeEspecie} voltou a se chamar só *${nomeEspecie}*.`);
    }
    if (apelido.length > TAMANHO_MAX_APELIDO) return msg.reply(`✏️ Nome muito grande! No máximo ${TAMANHO_MAX_APELIDO} letras.`);
    x.apelido = apelido;
    salvar();
    return msg.reply(`✏️ Agora seu ${nomeEspecie} se chama *${apelido}*! 🥰`);
}

// ---------- Evolução ----------
// Cada espécie sabe em quem evolui e com qual nível (ex.: Charmander → Charmeleon no nível 16).
// Quem evolui por pedra/troca/amizade nos jogos aqui evolui por nível (25 ou 40).
// "escolha" serve pro Eevee: "!evoluir 3 umbreon". Sem escolha, sorteia.
function evolucaoPossivel(x, escolha) {
    const opcoes = (especie(x.especie).evolucoes || []).filter((e) => x.nivel >= e.nivel);
    if (opcoes.length === 0) return null;
    if (escolha) return opcoes.find((e) => especie(e.id).nome.toLowerCase() === escolha.toLowerCase()) || null;
    // Igual Sun e Moon: Cosmoem vira Solgaleo de dia e Lunala de noite
    if (x.especie === COSMOEM) return opcoes.find((e) => e.id === (ehNoite() ? LUNALA : SOLGALEO)) || sortear(opcoes);
    return sortear(opcoes);
}

// Evolui (se der) e devolve o texto da evolução, ou '' se não evoluiu
// Igual nos jogos: Rockruff que evolui DE NOITE vira Lycanroc Meia-Noite (de dia vira o Diurno)
const ROCKRUFF = 744, LYCANROC = 745, LYCANROC_MEIA_NOITE = 10126;
const COSMOEM = 790, SOLGALEO = 791, LUNALA = 792;
function tentarEvoluir(x, escolha) {
    let evo = evolucaoPossivel(x, escolha);
    if (!evo) return '';
    if (x.especie === ROCKRUFF && evo.id === LYCANROC && ehNoite()) evo = { ...evo, id: LYCANROC_MEIA_NOITE };
    const antes = rotulo(x);
    x.especie = evo.id;
    return `\n\n✨ *O QUÊ?!* ${antes} está evoluindo...\n🎉 Virou *${especie(evo.id).nome}*! ${emojiDe(especie(evo.id))}`;
}

// Texto "próxima evolução: Charmeleon no nível 16"
function proximaEvolucao(x) {
    const evos = especie(x.especie).evolucoes || [];
    if (evos.length === 0) return '🏁 Não evolui mais';
    if (evos.length > 3) return `🔮 Evolui no nível ${evos[0].nivel} (${evos.length} opções!)`;
    if (x.especie === ROCKRUFF) return '🔮 Evolui no nível 25: *Lycanroc* 🌞 se evoluir de dia, ou *Lycanroc Meia-Noite* 🌙 se evoluir de noite (18h às 6h)';
    if (x.especie === COSMOEM) return '🔮 Evolui no nível 53: *Solgaleo* 🌞 se evoluir de dia, ou *Lunala* 🌙 se evoluir de noite (18h às 6h)';
    return '🔮 Evolui em: ' + evos.map((e) => `${especie(e.id).nome} (nv ${e.nivel})`).join(' ou ');
}

function evoluir(msg, pessoa, numero, escolha) {
    const j = jogador(pessoa, msg);
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply('🔮 Use assim: *!evoluir 3* (o número é o da sua *!pokedex*)');
    const evos = especie(x.especie).evolucoes || [];
    if (evos.length === 0) return msg.reply(`🏁 ${rotulo(x)} já está na forma final, não evolui mais!`);
    const evo = evolucaoPossivel(x, escolha);
    if (!evo) {
        const prontas = evos.filter((e) => x.nivel >= e.nivel);
        if (escolha && prontas.length) {
            return msg.reply(`🔮 ${rotulo(x)} não vira "${escolha}". Opções: ${prontas.map((e) => especie(e.id).nome).join(', ')}`);
        }
        const minimo = Math.min(...evos.map((e) => e.nivel));
        return msg.reply(`🔮 ${rotulo(x)} está no nível ${x.nivel} e só evolui no *nível ${minimo}*.\nSobe de nível vencendo batalhas ou com *!doce ${numero}* 🍬`);
    }
    const texto = tentarEvoluir(x, especie(evo.id).nome);
    salvar();
    return msg.reply(texto.trim());
}

// ---------- Mega Evolução ----------
// A pessoa dá uma Pedra Mega pro Pokémon segurar (!mega 3). Nas batalhas ele Mega Evolui:
// luta com a força e os tipos da forma Mega. Charizard, Mewtwo e outros têm 2 Megas (X e Y).

// A forma Mega que o Pokémon vai usar na batalha (ou null se não tiver pedra / não servir mais)
function megaDe(x) {
    if (!x.mega) return null;
    return (especie(x.especie).megas || []).find((m) => m.id === x.mega) ? especie(x.mega) : null;
}

// Cópia do Pokémon só pra batalha: se tiver Pedra Mega, vira a forma Mega
const paraBatalha = (x) => (megaDe(x) ? { ...x, especie: x.mega } : x);

function megaEvoluir(msg, pessoa, numero, escolha) {
    const j = jogador(pessoa, msg);
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply('💎 Use assim: *!mega 3* (o número é o da sua *!pokedex*). Charizard e outros: *!mega 3 x* ou *!mega 3 y*');
    const p = especie(x.especie);
    const megas = p.megas || [];
    if (megas.length === 0) {
        // Alguma evolução futura dele tem Mega? (ex.: Charmander → ... → Charizard)
        const futurasComMega = [];
        const procurar = (esp) => (esp.evolucoes || []).forEach((e) => {
            const f = especie(e.id);
            if (f.megas && !futurasComMega.includes(f.nome)) futurasComMega.push(f.nome);
            procurar(f);
        });
        procurar(p);
        return msg.reply(`💎 ${rotulo(x)} não tem Mega Evolução.` +
            (futurasComMega.length ? ` Mas quando evoluir pra *${futurasComMega.join(' ou ')}*, vai poder! 👀` : ''));
    }
    let m = megas[0];
    if (megas.length > 1) {
        m = megas.find((mm) => mm.sufixo === (escolha || '').toLowerCase());
        if (!m) {
            return msg.reply(`💎 ${rotulo(x)} tem ${megas.length} Megas! Escolha:\n` +
                megas.map((mm) => `• *!mega ${numero} ${mm.sufixo}* → ${mm.nome} (${tiposTexto(mm)})`).join('\n'));
        }
    }
    if (x.mega === m.id) return msg.reply(`💎 ${rotulo(x)} já está segurando a pedra do *${m.nome}*!`);
    if (!j.itens.mega) return msg.reply(`💎 Você não tem Pedra Mega! Compre na *!loja* (${PRECOS.mega} moedas).`);
    j.itens.mega -= 1;
    x.mega = m.id;
    salvar();
    return msg.reply(
        `💎 ${rotulo(x)} agora segura a Pedra Mega!\n` +
        `Nas batalhas ele vai ${m.primal ? 'fazer a *REVERSÃO PRIMAL*' : '*MEGA EVOLUIR*'} em *${m.nome}* ${emojiDe(m)}\n` +
        `${tiposTexto(m)} · força ${poder({ ...x, especie: m.id })} (normal: ${poder(x)})`,
    );
}

// ---------- Doce Raro (+1 nível) ----------
function usarDoce(msg, pessoa, numero, quantidade) {
    const j = jogador(pessoa, msg);
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply('🍬 Use assim: *!doce 3* (ou *!doce 3 5* pra usar 5 doces)');
    const qtd = Math.min(Math.max(quantidade || 1, 1), j.itens.doce || 0, 100 - x.nivel);
    if (!j.itens.doce) return msg.reply('🍬 Você não tem Doce Raro! Compre na *!loja* ou pegue no *!diario*.');
    if (qtd <= 0) return msg.reply(`🍬 ${rotulo(x)} já está no nível máximo (100)!`);
    j.itens.doce -= qtd;
    x.nivel += qtd;
    const nomeAntes = rotulo(x);
    const evolucao = tentarEvoluir(x);
    salvar();
    return msg.reply(`🍬 ${nomeAntes} comeu ${qtd > 1 ? `${qtd} doces` : 'o doce'} e subiu pro *nível ${x.nivel}*!${evolucao}\n_Sobraram ${j.itens.doce} doces_`);
}

// ---------- Curar (Poção) ----------
const desmaiado = (x) => x.desmaiadoAte && x.desmaiadoAte > Date.now();

// ---------- Placas do Arceus / Memórias do Silvally ----------
// !placa fogo  → o Arceus (ou Silvally) vira tipo Fogo. !placa 3 agua escolhe o nº 3. !placa normal volta ao normal.
const TIPOS_DA_PLACA = {
    normal: 'normal', fogo: 'fire', fire: 'fire', agua: 'water', water: 'water', planta: 'grass', grass: 'grass',
    eletrico: 'electric', electric: 'electric', gelo: 'ice', ice: 'ice', lutador: 'fighting', luta: 'fighting', fighting: 'fighting',
    venenoso: 'poison', veneno: 'poison', poison: 'poison', terrestre: 'ground', terra: 'ground', ground: 'ground',
    voador: 'flying', flying: 'flying', psiquico: 'psychic', psychic: 'psychic', inseto: 'bug', bug: 'bug',
    pedra: 'rock', rock: 'rock', fantasma: 'ghost', ghost: 'ghost', dragao: 'dragon', dragon: 'dragon',
    sombrio: 'dark', dark: 'dark', aco: 'steel', steel: 'steel', fada: 'fairy', fairy: 'fairy',
};
const baseDaPlaca = (x) => { const p = especie(x.especie); const b = p && (p.base || p.id); return b === 493 || b === 773 ? b : null; };
function trocarPlaca(msg, pessoa, numero, palavra) {
    const j = jogador(pessoa, msg);
    const x = numero ? j.pokemons[numero - 1] : j.pokemons.find(baseDaPlaca);
    if (!x) return msg.reply(numero ? `🔮 Você não tem o Pokémon nº ${numero}.` : '🔮 Você não tem nenhum *Arceus* nem *Silvally*.');
    const base = baseDaPlaca(x);
    if (!base) return msg.reply(`🔮 ${rotulo(x)} não muda de tipo. Só o *Arceus* (placas) e o *Silvally* (memórias)!`);
    const tipo = TIPOS_DA_PLACA[String(palavra || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')];
    const item = base === 493 ? 'Placa' : 'Memória';
    if (!tipo) {
        return msg.reply(`🔮 Use assim: *!placa fogo* (ou *!placa ${j.pokemons.indexOf(x) + 1} agua*)\n` +
            '_Tipos: normal, fogo, água, planta, elétrico, gelo, lutador, venenoso, terrestre, voador, psíquico, inseto, pedra, fantasma, dragão, sombrio, aço, fada_');
    }
    const nova = tipo === 'normal' ? especie(base) : FORMAS.get([...FORMAS.keys()].find((id) => FORMAS.get(id).chave === (base === 493 ? 'arceus-' : 'silvally-') + tipo));
    if (!nova) return msg.reply('🔮 Esse tipo não existe pra ele.');
    if (nova.id === x.especie) return msg.reply(`🔮 ${rotulo(x)} já é desse tipo!`);
    const antes = rotulo(x);
    x.especie = nova.id;
    salvar();
    return msg.reply(`🔮 Você deu a *${item} ${tipo === 'normal' ? 'Normal' : nova.nome.split(' ').slice(1).join(' ')}* pro ${antes}...\n` +
        `✨ Ele brilhou e virou *${rotulo(x)}*! Agora é tipo ${tiposTexto(nova)}.\n_(o nível e o resto continuam iguais)_`);
}

function curar(msg, pessoa, numero) {
    const j = jogador(pessoa, msg);
    const alvos = numero ? [j.pokemons[numero - 1]].filter(Boolean) : j.pokemons.filter(desmaiado);
    if (numero && alvos.length === 0) return msg.reply(`🧪 Você não tem o Pokémon nº ${numero}.`);
    const precisam = alvos.filter(desmaiado);
    if (precisam.length === 0) return msg.reply(numero ? `🧪 ${rotulo(alvos[0])} está bem, não precisa de Poção! 💪` : '🧪 Nenhum Pokémon seu está desmaiado! 💪');
    const curados = [];
    for (const x of precisam) {
        if (!j.itens.pocao) break;
        j.itens.pocao -= 1;
        delete x.desmaiadoAte;
        curados.push(rotulo(x));
    }
    salvar();
    if (curados.length === 0) return msg.reply(`🧪 Você não tem Poção! Compre na *!loja* ou espere: desmaiado acorda sozinho em ${MINUTOS_DESMAIADO} min.`);
    return msg.reply(`🧪 Curou: *${curados.join(', ')}*! Prontos pra outra batalha 💪\n_Sobraram ${j.itens.pocao} Poções_`);
}

// ---------- Pokémon inicial ----------
const INICIAIS = [
    [1, 4, 7], [152, 155, 158], [252, 255, 258], [387, 390, 393], [495, 498, 501],
    [650, 653, 656], [722, 725, 728], [810, 813, 816], [906, 909, 912],
];

function inicial(msg, pessoa, escolha) {
    const j = jogador(pessoa, msg);
    if (j.escolheuInicial) return msg.reply('🎒 Você já escolheu seu inicial! Agora é capturar na raça 😎');
    const todos = INICIAIS.flat().map(especie);
    const p = escolha && todos.find((x) => x.nome.toLowerCase() === escolha.toLowerCase());
    if (!p) {
        const linhas = INICIAIS.map((g, i) => `${i + 1}ª: ${g.map((id) => `${emojiDe(especie(id))} ${especie(id).nome}`).join(' · ')}`);
        return msg.reply(`🎒 *ESCOLHA SEU INICIAL!* (só 1 vez)\n\n${linhas.join('\n')}\n\n_Ex.: *!inicial charmander*_`);
    }
    if (j.pokemons.length >= MAX_POKEMONS) return msg.reply('📕 Sua Pokédex está cheia! Solte alguém com *!soltar*.');
    j.escolheuInicial = true;
    j.pokemons.push({ especie: p.id, nivel: NIVEL_INICIAL, shiny: Math.random() < CHANCE_SHINY, em: Date.now() });
    salvar();
    return msg.reply(`🎉 *${p.nome}* ${emojiDe(p)} agora é seu parceiro! (nº ${j.pokemons.length} da Pokédex, nível ${NIVEL_INICIAL})\n✏️ Dê um nome: *!nomear ${j.pokemons.length} Nome*`);
}

// ---------- Loja ----------
function loja(msg, pessoa) {
    const j = jogador(pessoa, msg);
    const linhas = Object.entries(PRECOS).map(([tipo, preco]) => `${infoDe(tipo).emoji} ${infoDe(tipo).nome}: *${preco}* moedas`);
    return msg.reply(
        `🏪 *LOJA POKÉMON*\n\n${linhas.join('\n')}\n\n` +
        '🍬 Doce Raro: +1 nível no Pokémon (*!doce 3*)\n🧪 Poção: acorda um Pokémon desmaiado (*!curar 3*)\n' +
        '💎 Pedra Mega: o Pokémon Mega Evolui nas batalhas (*!mega 3*)\n' +
        `🥚 Ovo: choca enquanto você conversa no grupo (*!ovos*)\n\n` +
        `💰 Você tem *${j.moedas}* moedas\n\n` +
        '_Pra comprar: *!comprar great*, *!comprar pokebola 5*, *!comprar doce 2*_\n' +
        '_Moedas: capturando Pokémon (os raros valem mais) e vencendo batalhas_',
    );
}

function comprar(msg, pessoa, nomeBola, quantidade) {
    const j = jogador(pessoa, msg);
    const nome = (nomeBola || '').toLowerCase();
    const tipo = APELIDOS_BOLA[nome] || APELIDOS_ITEM[nome];
    if (!tipo) return msg.reply('🏪 Use assim: *!comprar pokebola*, *!comprar great 2*, *!comprar doce*, *!comprar pocao*... (veja os preços na *!loja*)');
    const qtd = Math.min(Math.max(quantidade || 1, 1), tipo === 'ovo' ? MAX_OVOS - (j.ovos || []).length : 50);
    if (qtd <= 0) return msg.reply(`🥚 Você já tem ${MAX_OVOS} ovos chocando! Espere um chocar (*!ovos*).`);
    const total = PRECOS[tipo] * qtd;
    const info = infoDe(tipo);
    if (j.moedas < total) {
        return msg.reply(`💸 Não deu! ${qtd}x ${info.nome} custa${qtd > 1 ? 'm' : ''} *${total}* moedas e você tem *${j.moedas}*.`);
    }
    j.moedas -= total;
    if (tipo === 'ovo') {
        for (let i = 0; i < qtd; i++) darOvo(j);
    } else {
        const onde = BOLAS[tipo] ? j.bolas : j.itens;
        onde[tipo] = (onde[tipo] || 0) + qtd;
    }
    salvar();
    return msg.reply(`🛍️ Comprou ${qtd}x ${info.emoji} ${info.nome} por ${total} moedas!\n💰 Sobrou: *${j.moedas}*`);
}

// ---------- Bolas caídas no chão ----------
// Às vezes, junto com o Pokémon selvagem, tem uma bola caída. Quem mandar !pegar primeiro, leva.
const CHANCE_ITEM_NO_CHAO = 0.25;
dados.itensNoChao = dados.itensNoChao || {}; // grupo → { tipo, quantidade, desde }

function sortearItem() {
    const r = Math.random();
    if (r < 0.01) return { tipo: 'masterball', quantidade: 1 };
    if (r < 0.15) return { tipo: 'ultraball', quantidade: 1 };
    if (r < 0.5) return { tipo: 'greatball', quantidade: 2 };
    return { tipo: 'pokebola', quantidade: 3 };
}

function pegarItem(msg, pessoa) {
    const item = dados.itensNoChao[msg.from];
    if (!item || Date.now() - item.desde > MINUTOS_PARA_FUGIR * 60 * 1000) {
        return msg.reply('🤷 Não tem nada no chão agora. Fica de olho quando aparecer um Pokémon!');
    }
    delete dados.itensNoChao[msg.from];
    const j = jogador(pessoa, msg);
    j.bolas[item.tipo] = (j.bolas[item.tipo] || 0) + item.quantidade;
    salvar();
    const b = BOLAS[item.tipo];
    return msg.reply(`🫳 ${j.nome || 'Você'} pegou ${item.quantidade} ${b.emoji} *${b.nome}${item.quantidade > 1 ? 's' : ''}* do chão!${item.tipo === 'masterball' ? ' 🟣 QUE SORTE!!!' : ''}`);
}

// ---------- Batalha ----------
// Força de um Pokémon = soma dos atributos base × um bônus pelo nível
const poder = (x) => Math.round(especie(x.especie).forca * (0.6 + x.nivel / 125) * (x.bonus || 1));

// Multiplicador de um golpe do tipo "tipoAtaque" contra o Pokémon defensor
function multiplicador(tipoAtaque, defensor) {
    return especie(defensor.especie).tipos.reduce((m, t) => m * ((EFETIVIDADE[tipoAtaque] || {})[t] ?? 1), 1);
}

// O Pokémon escolhe o melhor golpe dos tipos dele
function melhorGolpe(atacante, defensor) {
    const tipos = especie(atacante.especie).tipos;
    return tipos.map((t) => ({ tipo: t, mult: multiplicador(t, defensor) })).sort((a, b) => b.mult - a.mult)[0];
}

// Simula a batalha e devolve { vencedor: 0 ou 1, narracao }
function simularBatalha(lutadores, nomes) {
    const hp = [100, 100];
    const linhas = [];
    let vez = Math.random() < 0.5 ? 0 : 1;
    for (let turno = 0; turno < 12 && hp[0] > 0 && hp[1] > 0; turno++) {
        const a = lutadores[vez];
        const d = lutadores[1 - vez];
        const golpe = melhorGolpe(a, d);
        let texto = `${TIPOS[golpe.tipo][1]} ${apelidoOu(a)} usou *${TIPOS[golpe.tipo][2]}*!`;
        if (Math.random() < 0.1) {
            texto += ' ...mas errou! 😬';
        } else {
            // A vantagem de tipo conta, mas de leve (2x vira ~1,5x), pra sempre ter chance de virada
            // Força e nível também contam de leve, e cada golpe tem bastante sorte (0,5x a 1,5x)
            let dano = 30 * (poder(a) / poder(d)) ** 0.7 * Math.max(golpe.mult, 0.25) ** 0.6 * (0.5 + Math.random());
            const critico = Math.random() < 0.15;
            if (critico) dano *= 1.5;
            dano = Math.max(4, Math.min(70, Math.round(dano)));
            if (golpe.mult === 0) dano = 2; // "não afeta" quase nada (pra batalha não travar)
            hp[1 - vez] = Math.max(0, hp[1 - vez] - dano);
            if (golpe.mult >= 2) texto += ' *É super efetivo!*';
            else if (golpe.mult === 0) texto += ' Quase não fez efeito...';
            else if (golpe.mult < 1) texto += ' Não é muito efetivo...';
            if (critico) texto += ' 💥 Crítico!';
            texto += ` (-${dano})`;
        }
        linhas.push(texto);
        vez = 1 - vez;
    }
    // Se ninguém caiu em 12 turnos, ganha quem tem mais vida
    const vencedor = hp[0] === hp[1] ? (Math.random() < 0.5 ? 0 : 1) : (hp[0] > hp[1] ? 0 : 1);
    const barras = lutadores.map((x, i) => `${nomes[i]}: ${apelidoOu(x)} ${'❤️'.repeat(Math.ceil(hp[i] / 20)) || '💀'} ${hp[i]} HP`);
    return { vencedor, narracao: linhas.join('\n'), placar: barras.join('\n') };
}

const desafios = new Map(); // grupo → { desafiante, desafiado, n1, ate }
const batalhaPara = (grupo, pessoa) => { const d = desafios.get(grupo); return d && d.ate > Date.now() && d.desafiado === pessoa; };

// Escolhe o Pokémon: o número que a pessoa disse, ou o mais forte que não está desmaiado.
// Devolve null se não achar, ou { desmaiado: true, ... } se o escolhido está desmaiado.
function escolherLutador(j, numero) {
    if (numero) {
        const x = j.pokemons[numero - 1];
        if (!x) return null;
        return desmaiado(x) ? { x, n: numero, desmaiado: true } : { x, n: numero };
    }
    let melhor = null;
    j.pokemons.forEach((x, i) => { if (!desmaiado(x) && (!melhor || poder(x) > poder(melhor.x))) melhor = { x, n: i + 1 }; });
    return melhor || (j.pokemons.length ? { desmaiado: true, todos: true } : null);
}

function avisoDesmaiado(l) {
    if (l.todos) return `😵 Todos os seus Pokémon estão desmaiados! Use *!curar* (Poção) ou espere ${MINUTOS_DESMAIADO} min.`;
    return `😵 ${rotulo(l.x)} está desmaiado! Use *!curar ${l.n}* ou escolha outro.`;
}

// Aposta de moedas na batalha (opcional): quem perder paga o valor pro vencedor
function textoAposta(d) {
    return d.aposta ? `\n💰 *Valendo ${d.aposta} moedas!* (quem perder paga pro vencedor)` : '';
}
function acertarAposta(d, ganhador, perdedor, nomeGanhador) {
    if (!d.aposta) return '';
    const valor = Math.min(d.aposta, Math.max(perdedor.moedas || 0, 0));
    perdedor.moedas -= valor;
    ganhador.moedas = (ganhador.moedas || 0) + valor;
    return `\n💰 *${nomeGanhador}* levou a aposta: *${valor} moedas*!`;
}

async function desafiar(msg, client, pessoa, mencionados, numero, modoTime, aposta = 0, manual = false) {
    const alvo = mencionados[0];
    if (!alvo || alvo === pessoa) return msg.reply('⚔️ Use assim: *!batalha @pessoa* (ou *!batalha @pessoa 3* pra escolher seu Pokémon nº 3)');
    const j = jogador(pessoa, msg);
    if (j.pokemons.length === 0) return msg.reply('⚔️ Você ainda não tem Pokémon pra lutar! Capture um primeiro.');
    const meu = escolherLutador(j, numero);
    if (!meu) return msg.reply(`⚔️ Você não tem o Pokémon nº ${numero}. Veja na *!pokedex*`);
    if (meu.desmaiado) return msg.reply(avisoDesmaiado(meu));
    const outro = registro(alvo);
    if (!outro || outro.pokemons.length === 0) return msg.reply(`⚔️ ${marcar(alvo)} ainda não tem Pokémon!`, undefined, { mentions: [alvo] });
    const atual = desafios.get(msg.from);
    if (atual && atual.ate > Date.now()) return msg.reply('⚔️ Já tem uma batalha esperando resposta neste grupo. Espera um pouquinho!');
    if (aposta && (j.moedas || 0) < aposta) return msg.reply(`💰 Você só tem *${j.moedas || 0} moedas* pra apostar.`);
    if (aposta && (outro.moedas || 0) < aposta) return msg.reply(`💰 ${marcar(alvo)} só tem *${outro.moedas || 0} moedas*, não dá pra apostar ${aposta}.`, undefined, { mentions: [alvo] });

    desafios.set(msg.from, { desafiante: pessoa, desafiado: alvo, n1: meu.n, time: !!modoTime, manual: !!manual && !modoTime, aposta, ate: Date.now() + MINUTOS_PARA_ACEITAR * 60 * 1000 });
    const valendo = textoAposta({ aposta });
    if (modoTime) {
        const t = timeDe(j);
        return msg.reply(
            `⚔️ *${j.nome || 'Alguém'}* desafiou ${marcar(alvo)} pra uma *BATALHA DE TIMES* (3 contra 3)!\n` +
            `Time: ${t.map((x) => `${emojiDe(especie(x.especie))} ${apelidoOu(x)} (nv ${x.nivel})`).join(', ')}\n\n` +
            `${marcar(alvo)}, responde com *!aceitar* ou *!recusar*. (seu time é o do *!time*)${valendo}\n_Vale por ${MINUTOS_PARA_ACEITAR} minutos._`,
            undefined, { mentions: [alvo] },
        );
    }
    const p = especie(meu.x.especie);
    return msg.reply(
        `⚔️ *${j.nome || 'Alguém'}* desafiou ${marcar(alvo)} pra uma batalha Pokémon!\n` +
        `Vai lutar com: ${emojiDe(p)} *${rotulo(meu.x)}* (nv ${meu.x.nivel})\n` +
        (manual ? '🎯 *Modo golpes:* cada um escolhe o golpe a cada rodada!\n' : '') + '\n' +
        `${marcar(alvo)}, responde com *!aceitar* (ou *!aceitar 2* pra escolher seu Pokémon) ou *!recusar*.${valendo}\n` +
        `_Vale por ${MINUTOS_PARA_ACEITAR} minutos._`,
        undefined, { mentions: [alvo] },
    );
}

async function aceitar(msg, pessoa, numero, client) {
    const d = desafios.get(msg.from);
    if (!d || d.ate < Date.now() || d.desafiado !== pessoa) return msg.reply('⚔️ Não tem nenhum desafio esperando por você aqui.');
    if (d.aposta && (jogador(pessoa).moedas || 0) < d.aposta) return msg.reply(`💰 Essa batalha vale *${d.aposta} moedas* e você só tem *${jogador(pessoa).moedas || 0}*. Use *!recusar*.`);
    if (d.time) { desafios.delete(msg.from); return batalhaDeTime(msg, d, pessoa); }
    const j1 = jogador(d.desafiante);
    const j2 = jogador(pessoa, msg);
    const l1 = escolherLutador(j1, d.n1);
    const l2 = escolherLutador(j2, numero);
    if (!l1 || l1.desmaiado) { desafios.delete(msg.from); return msg.reply('⚔️ O Pokémon do desafiante não está mais disponível. Batalha cancelada.'); }
    if (!l2) return msg.reply(`⚔️ Você não tem o Pokémon nº ${numero}. Veja na *!pokedex*`);
    if (l2.desmaiado) return msg.reply(avisoDesmaiado(l2));
    desafios.delete(msg.from);

    const nomes = [nomeDo(d.desafiante), j2.nome || 'Desafiado'];
    // Pro cabeçalho mostrar nível, nome e espécie de ANTES da luta (o vencedor pode subir de nível e evoluir)
    const niveisAntes = [l1.x.nivel, l2.x.nivel];
    const p1 = especie(l1.x.especie);
    const p2 = especie(l2.x.especie);
    const rotulosAntes = [rotulo(l1.x), rotulo(l2.x)];
    // Quem segura Pedra Mega, Mega Evolui antes da luta
    const megaTexto = [l1.x, l2.x].filter(megaDe)
        .map((x) => `💎 ${rotulo(x)} *MEGA EVOLUIU* em *${megaDe(x).nome}*! ${emojiDe(megaDe(x))}`).join('\n');
    const cabecalho = `${emojiDe(p1)} ${rotulosAntes[0]} (nv ${niveisAntes[0]}) *VS* ${emojiDe(p2)} ${rotulosAntes[1]} (nv ${niveisAntes[1]})`;
    // Modo "golpes": cada um escolhe o golpe a cada rodada (!golpe 1)
    if (d.manual) return comecarBatalhaManual(msg, client, { d, j1, j2, l1, l2, nomes, cabecalho, megaTexto, pessoa });
    const { vencedor, narracao, placar } = simularBatalha([paraBatalha(l1.x), paraBatalha(l2.x)], nomes);
    await esperar(1500);
    return msg.reply(premiarBatalha({ d, j1, j2, l1, l2, nomes, vencedor, cabecalho, corpo: (megaTexto ? `${megaTexto}\n\n` : '') + `${narracao}\n\n${placar}` }));
}

// Dá os prêmios da batalha 1 contra 1 e devolve o texto do resultado
function premiarBatalha({ d, j1, j2, l1, l2, nomes, vencedor, cabecalho, corpo }) {
    const ganhador = vencedor === 0 ? j1 : j2;
    const perdedor = vencedor === 0 ? j2 : j1;
    const pokemonVencedor = vencedor === 0 ? l1.x : l2.x;
    ganhador.vitorias += 1;
    perdedor.derrotas += 1;
    ganhador.bolas.pokebola += 3;
    ganhador.bolas.greatball += 1;
    ganhador.moedas = (ganhador.moedas || 0) + MOEDAS_VITORIA;
    perdedor.bolas.pokebola += 1;
    const pokemonPerdedor = vencedor === 0 ? l2.x : l1.x;
    pokemonPerdedor.desmaiadoAte = Date.now() + MINUTOS_DESMAIADO * 60000; // quem perdeu desmaia
    const premioAposta = acertarAposta(d, ganhador, perdedor, nomes[vencedor]);
    const nomeAntes = apelidoOu(pokemonVencedor);
    const subiu = pokemonVencedor.nivel < 100;
    if (subiu) pokemonVencedor.nivel += 1;
    const evolucao = subiu ? tentarEvoluir(pokemonVencedor) : '';
    const missao = registrarMissao(ganhador, 'vencer');
    salvar();
    return (
        `⚔️ *BATALHA POKÉMON* ⚔️\n${cabecalho}\n\n` +
        `${corpo}\n\n` +
        `🏆 *${nomes[vencedor]} venceu!*${subiu ? ` ${nomeAntes} subiu pro nível ${pokemonVencedor.nivel}!` : ''}\n` +
        `😵 ${apelidoOu(pokemonPerdedor)} desmaiou (*!curar* com Poção ou espera ${MINUTOS_DESMAIADO} min)\n` +
        `_Prêmio: 3 Pokébolas + 1 Great Ball + 💰 ${MOEDAS_VITORIA} moedas (quem perdeu ganha 1 Pokébola de consolação)_` +
        premioAposta + evolucao + missao
    );
}

// ---------- MISSÕES DO DIA (!missoes) ----------
// Cada pessoa tem 3 missões por dia. Completou, ganha moedas e Doce Raro na hora.
const MODELOS_MISSAO = [
    { tipo: 'capturar', min: 2, max: 4, texto: (n) => `Capturar ${n} Pokémon`, moedas: 15 },
    { tipo: 'capturarTipo', min: 1, max: 2, texto: (n, t) => `Capturar ${n} Pokémon do tipo ${TIPOS[t][1]} ${TIPOS[t][0]}`, moedas: 30 },
    { tipo: 'vencer', min: 1, max: 2, texto: (n) => `Vencer ${n} batalha${n > 1 ? 's' : ''} contra outra pessoa (*!batalha*)`, moedas: 35 },
    { tipo: 'treinar', min: 2, max: 4, texto: (n) => `Vencer ${n} treino${n > 1 ? 's' : ''} (*!treinar*)`, moedas: 15 },
];
const TIPOS_COMUNS_MISSAO = ['normal', 'water', 'grass', 'fire', 'bug', 'flying', 'poison', 'electric', 'ground', 'rock', 'psychic', 'fighting'];
const hojeSP = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

function missoesDe(j) {
    if (!j.missoes || j.missoes.dia !== hojeSP()) {
        const modelos = [...MODELOS_MISSAO].sort(() => Math.random() - 0.5).slice(0, 3);
        j.missoes = { dia: hojeSP(), lista: modelos.map((m) => {
            const alvo = m.min + Math.floor(Math.random() * (m.max - m.min + 1));
            return { tipo: m.tipo, alvo, feito: 0, pago: false, extra: m.tipo === 'capturarTipo' ? sortear(TIPOS_COMUNS_MISSAO) : null };
        }) };
    }
    return j.missoes;
}
const textoMissao = (m) => MODELOS_MISSAO.find((x) => x.tipo === m.tipo).texto(m.alvo, m.extra);
const premioMissao = (m) => ({ moedas: MODELOS_MISSAO.find((x) => x.tipo === m.tipo).moedas * m.alvo + 20, doces: 1 });

// Anota o progresso e paga o que completou. Devolve o aviso (ou '')
function registrarMissao(j, tipo, especieCapturada) {
    if (!j) return '';
    const avisos = [];
    for (const m of missoesDe(j).lista) {
        if (m.pago) continue;
        const conta = m.tipo === tipo || (m.tipo === 'capturarTipo' && tipo === 'capturar' && especieCapturada && especieCapturada.tipos.includes(m.extra));
        if (!conta) continue;
        m.feito = Math.min(m.alvo, m.feito + 1);
        if (m.feito >= m.alvo) {
            m.pago = true;
            const pr = premioMissao(m);
            j.moedas = (j.moedas || 0) + pr.moedas;
            j.itens.doce = (j.itens.doce || 0) + pr.doces;
            avisos.push(`\n\n📜 *MISSÃO COMPLETA!* ${textoMissao(m)}\n🎁 +${pr.moedas} moedas e +${pr.doces} 🍬 Doce Raro`);
        }
    }
    if (avisos.length && missoesDe(j).lista.every((m) => m.pago)) {
        j.moedas += 100;
        avisos.push('\n🏅 *Completou TODAS as missões de hoje!* Bônus de +100 moedas!');
    }
    return avisos.join('');
}

function verMissoes(msg, pessoa) {
    const j = jogador(pessoa, msg);
    const { lista } = missoesDe(j);
    salvar();
    const linhas = lista.map((m) => {
        const pr = premioMissao(m);
        return `${m.pago ? '✅' : '⬜'} ${textoMissao(m)} · *${m.feito}/${m.alvo}*\n    🎁 ${pr.moedas} moedas + ${pr.doces} 🍬`;
    });
    return msg.reply(`📜 *MISSÕES DE HOJE* (${j.nome || 'você'})\n\n${linhas.join('\n')}\n\n🏅 _Completando as 3: +100 moedas de bônus. Missões novas todo dia!_`);
}

// ---------- TREINAR contra Pokémon selvagem (!treinar 3 ou !treinar pikachu) ----------
// Luta contra um selvagem do mesmo nível. Ganhou: sobe 1 nível. Perdeu: desmaia.
const MINUTOS_ENTRE_TREINOS = 20;
const MOEDAS_TREINO = 8;
async function treinar(msg, pessoa, numero) {
    const j = jogador(pessoa, msg);
    if (j.pokemons.length === 0) return msg.reply('🥊 Você ainda não tem Pokémon! Capture um primeiro.');
    const espera = MINUTOS_ENTRE_TREINOS * 60000 - (Date.now() - (j.ultimoTreino || 0));
    if (espera > 0) return msg.reply(`🥊 Seus Pokémon estão cansados do último treino! Volta em *${Math.ceil(espera / 60000)} min*.`);
    const l = escolherLutador(j, numero);
    if (!l) return msg.reply(`🥊 Você não tem o Pokémon nº ${numero}. Veja na *!pokedex*`);
    if (l.desmaiado) return msg.reply(avisoDesmaiado(l));
    j.ultimoTreino = Date.now();
    const nivel = Math.max(1, Math.min(100, l.x.nivel + Math.floor(Math.random() * 7) - 3));
    const p = sortearEspecie();
    const selvagem = { especie: p.id, nivel, apelido: `${p.nome} selvagem` };
    const { vencedor, narracao, placar } = simularBatalha([paraBatalha(l.x), selvagem], [j.nome || 'Você', 'Selvagem']);
    let resultado;
    let missao = '';
    if (vencedor === 0) {
        const nomeAntes = apelidoOu(l.x);
        const subiu = l.x.nivel < 100;
        if (subiu) l.x.nivel += 1;
        j.moedas = (j.moedas || 0) + MOEDAS_TREINO;
        missao = registrarMissao(j, 'treinar');
        resultado = `🏆 *Venceu o treino!*${subiu ? ` ${nomeAntes} subiu pro *nível ${l.x.nivel}*!` : ''} 💰 +${MOEDAS_TREINO} moedas` + (subiu ? tentarEvoluir(l.x) : '');
    } else {
        l.x.desmaiadoAte = Date.now() + MINUTOS_DESMAIADO * 60000;
        resultado = `😵 *Perdeu o treino!* ${apelidoOu(l.x)} desmaiou (*!curar* com Poção ou espera ${MINUTOS_DESMAIADO} min)`;
    }
    salvar();
    return msg.reply(
        `🥊 *TREINO* · ${emojiDe(especie(l.x.especie))} ${rotulo(l.x)} (nv ${vencedor === 0 && l.x.nivel > 1 ? l.x.nivel - 1 : l.x.nivel}) *VS* ${emojiDe(p)} ${p.nome} selvagem (nv ${nivel})\n\n` +
        `${narracao}\n\n${placar}\n\n${resultado}${missao}\n_Próximo treino em ${MINUTOS_ENTRE_TREINOS} min._`,
    );
}

// ---------- Batalha com GOLPES escolhidos (!batalha @pessoa golpes) ----------
// Cada rodada os dois escolhem com *!golpe 1* no grupo.
// Quando os dois escolhem (ou o tempo acaba), o bot mostra o que aconteceu.
const SEGUNDOS_POR_RODADA = 90;
const RODADAS_MAXIMAS = 10;
const batalhasManuais = new Map(); // grupo → batalha

// Golpes de cada tipo: [nome, jeito]. Os 4 primeiros de cada tipo são os golpes "de nascença" dos Pokémon;
// o resto só se aprende com TM. fraco = quase nunca erra · medio · forte = erra bastante · poderoso = o melhor (TM cara)
const GOLPES_POR_TIPO = {
    normal: [['Investida', 'fraco'], ['Golpe Corpo', 'medio'], ['Hiper Raio', 'forte'], ['Cabeçada', 'medio'],
        ['Ataque Rápido', 'fraco'], ['Fachada', 'medio'], ['Retorno', 'medio'], ['Giga Impacto', 'forte'], ['Explosão', 'poderoso']],
    fire: [['Brasa', 'fraco'], ['Lança-Chamas', 'medio'], ['Explosão de Fogo', 'forte'], ['Roda de Fogo', 'medio'],
        ['Presa de Fogo', 'fraco'], ['Soco de Fogo', 'medio'], ['Onda de Calor', 'medio'], ['Investida de Chamas', 'forte'], ['Superaquecimento', 'poderoso']],
    water: [['Jato d\'Água', 'fraco'], ['Surf', 'medio'], ['Hidro Bomba', 'forte'], ['Cachoeira', 'medio'],
        ['Bolhas', 'fraco'], ['Cauda d\'Água', 'medio'], ['Escaldar', 'medio'], ['Ondas Revoltas', 'forte'], ['Canhão Hidráulico', 'poderoso']],
    electric: [['Choque do Trovão', 'fraco'], ['Raio', 'medio'], ['Trovão', 'forte'], ['Investida Trovão', 'medio'],
        ['Faísca', 'fraco'], ['Soco Trovão', 'medio'], ['Bola Elétrica', 'medio'], ['Ataque Voltaico', 'forte'], ['Canhão Zap', 'poderoso']],
    grass: [['Folha Navalha', 'fraco'], ['Bomba de Semente', 'medio'], ['Raio Solar', 'forte'], ['Chicote de Vinha', 'medio'],
        ['Absorver', 'fraco'], ['Giga Dreno', 'medio'], ['Lâmina de Folha', 'medio'], ['Bola de Energia', 'forte'], ['Tempestade de Folhas', 'poderoso']],
    ice: [['Neve em Pó', 'fraco'], ['Raio de Gelo', 'medio'], ['Nevasca', 'forte'], ['Soco de Gelo', 'medio'],
        ['Caco de Gelo', 'fraco'], ['Vento Congelante', 'fraco'], ['Presa de Gelo', 'medio'], ['Martelo de Gelo', 'forte'], ['Lança Glacial', 'poderoso']],
    fighting: [['Golpe de Caratê', 'fraco'], ['Soco Dinâmico', 'medio'], ['Soco Foco', 'forte'], ['Chute Alto', 'medio'],
        ['Chute Baixo', 'fraco'], ['Esfera de Aura', 'medio'], ['Soco Drenante', 'medio'], ['Joelhada Voadora', 'forte'], ['Combate Corpo a Corpo', 'poderoso']],
    poison: [['Ferrão Venenoso', 'fraco'], ['Bomba de Lodo', 'medio'], ['Gosma Tóxica', 'forte'], ['Jab Venenoso', 'medio'],
        ['Ácido', 'fraco'], ['Presa Venenosa', 'medio'], ['Onda de Lodo', 'medio'], ['Lança-Lixo', 'forte'], ['Choque Tóxico', 'poderoso']],
    ground: [['Tapa de Lama', 'fraco'], ['Escavar', 'medio'], ['Terremoto', 'forte'], ['Bomba de Lama', 'medio'],
        ['Tiro de Lama', 'fraco'], ['Osso Bumerangue', 'medio'], ['Poder da Terra', 'medio'], ['Fúria dos Ossos', 'forte'], ['Fissura', 'poderoso']],
    flying: [['Ataque de Asa', 'fraco'], ['Ás dos Ares', 'medio'], ['Pássaro Bravo', 'forte'], ['Lâmina de Ar', 'medio'],
        ['Bicada', 'fraco'], ['Voar', 'medio'], ['Bico Broca', 'medio'], ['Furacão', 'forte'], ['Ataque do Céu', 'poderoso']],
    psychic: [['Confusão', 'fraco'], ['Psíquico', 'medio'], ['Golpe Mental', 'forte'], ['Psicoraio', 'medio'],
        ['Psicocorte', 'fraco'], ['Cabeçada Zen', 'medio'], ['Psicochoque', 'medio'], ['Premonição', 'forte'], ['Força Expansiva', 'poderoso']],
    bug: [['Picada', 'fraco'], ['Tesoura X', 'medio'], ['Megachifre', 'forte'], ['Zumbido de Inseto', 'medio'],
        ['Vento Prateado', 'fraco'], ['Sanguessuga', 'medio'], ['Ataque e Volta', 'medio'], ['Ira de Inseto', 'forte'], ['Primeira Impressão', 'poderoso']],
    rock: [['Lançar Pedras', 'fraco'], ['Deslize de Pedras', 'medio'], ['Fio de Pedra', 'forte'], ['Gema de Poder', 'medio'],
        ['Tumba de Pedras', 'fraco'], ['Rolagem', 'fraco'], ['Golpe de Rocha', 'medio'], ['Destruidor de Rochas', 'forte'], ['Cabeçada de Pedra', 'poderoso']],
    ghost: [['Lambida', 'fraco'], ['Bola Sombria', 'medio'], ['Golpe Fantasma', 'forte'], ['Garra Sombria', 'medio'],
        ['Sombra Furtiva', 'fraco'], ['Feitiço', 'medio'], ['Soco Sombrio', 'medio'], ['Rancor Espectral', 'forte'], ['Ataque Espectral', 'poderoso']],
    dragon: [['Fúria do Dragão', 'fraco'], ['Garra de Dragão', 'medio'], ['Ira do Dragão', 'forte'], ['Pulso do Dragão', 'medio'],
        ['Sopro do Dragão', 'fraco'], ['Cauda de Dragão', 'medio'], ['Ataque de Escamas', 'medio'], ['Investida do Dragão', 'forte'], ['Cometa Draco', 'poderoso']],
    dark: [['Mordida', 'fraco'], ['Triturar', 'medio'], ['Pulso Sombrio', 'forte'], ['Golpe Baixo', 'medio'],
        ['Ladrão', 'fraco'], ['Corte Noturno', 'medio'], ['Jogo Sujo', 'medio'], ['Golpe Traiçoeiro', 'forte'], ['Lariat Sombria', 'poderoso']],
    steel: [['Garra de Metal', 'fraco'], ['Cauda de Ferro', 'medio'], ['Canhão de Flash', 'forte'], ['Cabeça de Ferro', 'medio'],
        ['Soco Projétil', 'fraco'], ['Asa de Aço', 'medio'], ['Soco Meteoro', 'medio'], ['Giro Pesado', 'forte'], ['Feixe de Aço', 'poderoso']],
    fairy: [['Voz Encantadora', 'fraco'], ['Brilho Mágico', 'medio'], ['Explosão Lunar', 'forte'], ['Beijo Drenante', 'medio'],
        ['Vento de Fada', 'fraco'], ['Brincadeira Bruta', 'medio'], ['Força Lunar', 'medio'], ['Explosão de Néon', 'forte'], ['Luz da Ruína', 'poderoso']],
};
const JEITOS = {
    fraco: { forca: 0.8, erro: 0.03, texto: 'fraco, quase nunca erra', preco: 100 },
    medio: { forca: 1, erro: 0.1, texto: 'normal', preco: 250 },
    forte: { forca: 1.5, erro: 0.35, texto: 'forte, mas erra bastante', preco: 500 },
    poderoso: { forca: 1.35, erro: 0.12, texto: '🔥 PODEROSO: forte e quase não erra', preco: 1500 },
    supremo: { forca: 1.6, erro: 0.1, texto: '👑 golpe EXCLUSIVO de lendário', preco: null },
};
// Golpes exclusivos (de assinatura): o lendário já nasce sabendo, ninguém mais aprende
const GOLPES_EXCLUSIVOS = {
    144: ['Liofilizar', 'ice'], 145: ['Canhão Zap', 'electric'], 146: ['Ataque do Céu', 'flying'],
    150: ['Psicoataque', 'psychic'], 151: ['Psíquico Ancestral', 'psychic'],
    243: ['Presa Trovão', 'electric'], 244: ['Fogo Sagrado', 'fire'], 245: ['Vapor Hidráulico', 'water'],
    249: ['Aeroblast', 'flying'], 250: ['Fogo Sagrado', 'fire'], 251: ['Tempestade de Folhas', 'grass'],
    380: ['Bola de Névoa', 'psychic'], 381: ['Purificação Brilhante', 'psychic'],
    382: ['Pulso da Origem', 'water'], 383: ['Lâminas do Precipício', 'ground'], 384: ['Ascensão do Dragão', 'flying'],
    385: ['Desejo da Ruína', 'steel'], 386: ['Impulso Psíquico', 'psychic'],
    483: ['Rugido do Tempo', 'dragon'], 484: ['Corte Espacial', 'dragon'], 487: ['Força Sombria', 'ghost'],
    491: ['Pulso Sombrio Profundo', 'dark'], 493: ['Julgamento', 'normal'], 494: ['Criação V', 'fire'],
    643: ['Chama Azul', 'fire'], 644: ['Golpe Relâmpago', 'electric'], 646: ['Glaciação', 'ice'],
    716: ['Luz da Geomancia', 'fairy'], 717: ['Asa do Esquecimento', 'flying'], 718: ['Mil Flechas', 'ground'],
    720: ['Buraco Hiperespacial', 'psychic'], 721: ['Vapor Explosivo', 'fire'],
    791: ['Golpe Sol-Aço', 'steel'], 792: ['Raio Lua-Fantasma', 'ghost'], 800: ['Gêiser de Fótons', 'psychic'],
    802: ['Ladrão Espectral', 'ghost'], 807: ['Punhos de Plasma', 'electric'],
    888: ['Lâmina Colossal', 'steel'], 889: ['Escudo Colossal', 'steel'], 890: ['Canhão Dynamax', 'dragon'],
    898: ['Raio Astral', 'psychic'], 1007: ['Rota de Colisão', 'fighting'], 1008: ['Deriva Elétrica', 'electric'],
    1024: ['Chuva de Estrelas Tera', 'normal'],
};
function golpeExclusivo(p) {
    const g = GOLPES_EXCLUSIVOS[p.base || p.id] || GOLPES_EXCLUSIVOS[p.id];
    if (!g) return null;
    const tipo = (p.base === 493 || p.id === 493) ? p.tipos[0] : g[1]; // Julgamento muda com a placa do Arceus
    return { nome: g[0], emoji: TIPOS[tipo][1], tipo, ...JEITOS.supremo, exclusivo: true };
}
// Cada espécie tem os SEUS golpes (sempre os mesmos pra ela): 2 do tipo principal
// (1 fraco ou médio + 1 forte), 1 do segundo tipo (se tiver) e o Descansar.
// Ex.: Pikachu tem Choque do Trovão / Trovão; Charizard tem golpes de Fogo e de Voador.
function golpesDe(x) {
    const p = especie(x.especie);
    const semente = p.id % 97;
    const golpe = (tipo, jeito, i) => {
        const opcoes = GOLPES_POR_TIPO[tipo].slice(0, 4).filter(([, j]) => j === jeito);
        const [nome] = opcoes[i % opcoes.length];
        return { nome, emoji: TIPOS[tipo][1], tipo, ...JEITOS[jeito] };
    };
    const [t1, t2] = p.tipos;
    const lista = [golpe(t1, semente % 2 ? 'medio' : 'fraco', semente), golpe(t1, 'forte', semente)];
    if (t2) lista.push(golpe(t2, 'medio', semente + 1));
    const exclusivo = golpeExclusivo(p);
    if (exclusivo) lista.push(exclusivo); // lendário nasce com o golpe de assinatura dele
    if (x.tm && GOLPES_POR_TIPO[x.tm.tipo]) lista.push({ nome: x.tm.nome, emoji: TIPOS[x.tm.tipo][1], tipo: x.tm.tipo, ...JEITOS[x.tm.jeito], tm: true }); // golpe da TM
    lista.push({ nome: 'Descansar', emoji: '💤', cura: 35, texto: 'recupera 35 HP (só 1 vez)' });
    return lista;
}
// ---------- TMs: ensinar um golpe novo pro Pokémon ----------
const PRECO_TM = 250; // (preço base; cada golpe tem o seu: fraco 100 · normal 250 · forte 500 · poderoso 1500)
const NOMES_TIPO = Object.fromEntries(Object.entries(TIPOS).map(([t, [nome]]) => [t, nome]));
const semAcentoTm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
function textoTm() {
    return '💿 *TMs: ENSINE UM GOLPE NOVO!*\n💰 fraco *100* · normal *250* · forte *500* · 🔥 poderoso *1.500* moedas\n\n' +
        'O golpe novo entra na lista de golpes da *!lutar* (batalha com golpes).\n' +
        'Cada Pokémon aprende *1 TM* (ensinar outro troca o antigo).\n\n' +
        '*!tm 3 fogo* → ensina um golpe de Fogo pro seu Pokémon nº 3\n' +
        '*!tm 3 trovao* → ensina um golpe pelo nome\n' +
        '*!tm 3 esquecer* → apaga o golpe da TM\n' +
        '*!tm lista fogo* → mostra os golpes de um tipo (com preço)\n' +
        '👑 _Lendários já nascem com um golpe EXCLUSIVO (ex.: Mewtwo tem Psicoataque)_\n\n' +
        '_Tipos: normal, fogo, água, planta, elétrico, gelo, lutador, venenoso, terrestre, voador, psíquico, inseto, pedra, fantasma, dragão, sombrio, aço, fada_';
}
function ensinarTm(msg, pessoa, numero, palavras) {
    const j = jogador(pessoa, msg);
    const pedido = palavras.join(' ');
    if (palavras[0] && semAcentoTm(palavras[0]) === 'lista') {
        const tipo = TIPOS_DA_PLACA[semAcentoTm(palavras[1])];
        if (!tipo) return msg.reply('💿 Diga o tipo: *!tm lista fogo*');
        return msg.reply(`💿 *Golpes de ${NOMES_TIPO[tipo]}:*\n` + GOLPES_POR_TIPO[tipo].map(([n, jt]) => `${TIPOS[tipo][1]} ${n} · _${JEITOS[jt].texto}_ · *${JEITOS[jt].preco}* moedas`).join('\n') + `\n\nEnsine com *!tm 3 ${semAcentoTm(GOLPES_POR_TIPO[tipo][1][0])}*`);
    }
    if (!numero || !pedido) return msg.reply(textoTm());
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply(`💿 Você não tem o Pokémon nº ${numero}. Veja na *!pokedex*`);
    if (['esquecer', 'apagar', 'tirar'].includes(semAcentoTm(pedido))) {
        if (!x.tm) return msg.reply(`💿 ${rotulo(x)} não tem golpe de TM.`);
        const antigo = x.tm.nome;
        delete x.tm;
        salvar();
        return msg.reply(`💿 ${rotulo(x)} esqueceu *${antigo}*.`);
    }
    // Pelo tipo (pega o golpe "normal" do tipo) ou pelo nome do golpe
    let tipo = TIPOS_DA_PLACA[semAcentoTm(pedido)];
    let golpe = tipo && GOLPES_POR_TIPO[tipo].find(([, jt]) => jt === 'medio');
    if (!golpe) {
        for (const [t, lista] of Object.entries(GOLPES_POR_TIPO)) {
            const achou = lista.find(([n]) => semAcentoTm(n) === semAcentoTm(pedido));
            if (achou) { tipo = t; golpe = achou; break; }
        }
    }
    if (!golpe) return msg.reply(`💿 Não conheço o golpe ou tipo "${pedido}". Veja os golpes com *!tm lista fogo*`);
    if (golpesDe(x).some((g) => g.nome === golpe[0])) return msg.reply(`💿 ${rotulo(x)} já sabe *${golpe[0]}*! Escolha outro golpe (*!tm lista ${semAcentoTm(NOMES_TIPO[tipo])}*).`);
    const preco = JEITOS[golpe[1]].preco;
    if (j.moedas < preco) return msg.reply(`💸 A TM de *${golpe[0]}* custa *${preco}* moedas e você tem *${j.moedas}*.`);
    j.moedas -= preco;
    const antigo = x.tm && x.tm.nome;
    x.tm = { tipo, nome: golpe[0], jeito: golpe[1] };
    salvar();
    return msg.reply(`💿 ${rotulo(x)} aprendeu *${TIPOS[tipo][1]} ${golpe[0]}* (${NOMES_TIPO[tipo]} · _${JEITOS[golpe[1]].texto}_)!` +
        (antigo ? `\n_(esqueceu ${antigo})_` : '') + `\n💰 Sobrou: *${j.moedas}* moedas\nUse na batalha com golpes: *!lutar @pessoa*`);
}

function textoGolpes(x, nome) {
    return `*${nome}* (${apelidoOu(x)}):\n` + golpesDe(x).map((g, i) =>
        `  ${i + 1}️⃣ ${g.emoji} ${g.nome}${g.tipo && !g.cura ? ` (${TIPOS[g.tipo][0]})` : ''} · _${g.texto}_`).join('\n');
}
function danoManual(a, d, g) {
    const mult = multiplicador(g.tipo, d);
    // Um pouco mais fraco que a batalha automática: assim dura umas 4 a 6 rodadas e dá tempo de pensar
    let dano = 22 * g.forca * (poder(a) / poder(d)) ** 0.6 * Math.max(mult, 0.25) ** 0.6 * (0.6 + Math.random() * 0.8);
    const critico = Math.random() < 0.12;
    if (critico) dano *= 1.4;
    dano = Math.max(3, Math.min(Math.round(42 * g.forca), Math.round(dano)));
    if (mult === 0) dano = 2;
    return { dano, mult, critico };
}
function barrasManual(b) {
    return b.lutadores.map((x, i) => `${b.nomes[i]}: ${apelidoOu(x)} ${'❤️'.repeat(Math.ceil(b.hp[i] / 20)) || '💀'} ${b.hp[i]} HP`).join('\n');
}

async function comecarBatalhaManual(msg, client, { d, j1, j2, l1, l2, nomes, cabecalho, megaTexto }) {
    const lutadores = [paraBatalha(l1.x), paraBatalha(l2.x)];
    const rgs = await Promise.all([d.desafiante, d.desafiado].map((id) => (client ? todosOsRgs(client, id) : Promise.resolve([id]))));
    const b = { grupo: msg.from, d, j1, j2, l1, l2, nomes, cabecalho, lutadores, rgs, hp: [100, 100], descansou: [false, false],
        escolhas: [null, null], rodada: 1, client, historico: [] };
    batalhasManuais.set(msg.from, b);
    ligarRelogioRodada(b);
    return msg.reply(
        `⚔️ *BATALHA COM GOLPES* ⚔️\n${cabecalho}\n\n` + (megaTexto ? `${megaTexto}\n\n` : '') +
        `${textoGolpes(lutadores[0], nomes[0])}\n\n${textoGolpes(lutadores[1], nomes[1])}\n\n` +
        `🎯 Escolham com *!golpe 1*, *!golpe 2*...\n` +
        `⏱️ ${SEGUNDOS_POR_RODADA} segundos por rodada (quem não escolher, o Pokémon escolhe sozinho).`,
    );
}

function ligarRelogioRodada(b) {
    clearTimeout(b.timer);
    b.timer = setTimeout(() => resolverRodada(b).catch((e) => console.error('Erro na rodada:', e.message)), SEGUNDOS_POR_RODADA * 1000);
}

// "!golpe 2" (só no grupo)
async function escolherGolpe(msg, numero) {
    const quem = idDe(msg.from.endsWith('@g.us') ? msg.author : msg.from);
    const b = msg.from.endsWith('@g.us')
        ? batalhasManuais.get(msg.from)
        : [...batalhasManuais.values()].find((x) => x.rgs.some((r) => r.includes(quem)));
    if (!b) return msg.reply('🎯 Você não está em nenhuma batalha com golpes agora. Desafie com *!batalha @pessoa golpes*');
    const lado = b.rgs.findIndex((r) => r.includes(quem));
    if (lado < 0) return msg.reply('🎯 Essa batalha não é sua! 👀');
    const golpes = golpesDe(b.lutadores[lado]);
    const g = golpes[(numero || 0) - 1];
    if (!g) return msg.reply(`🎯 Escolha um número de 1 a ${golpes.length}:\n${textoGolpes(b.lutadores[lado], b.nomes[lado])}`);
    if (g.cura && b.descansou[lado]) return msg.reply('💤 Você já descansou nessa batalha! Escolha um ataque.');
    b.escolhas[lado] = g;
    if (msg.from.endsWith('@g.us')) msg.react('👍').catch(() => {});
    else await msg.reply(`✅ Golpe escolhido: ${g.emoji} *${g.nome}*`).catch(() => {});
    if (b.escolhas[0] && b.escolhas[1]) await resolverRodada(b);
}

async function resolverRodada(b) {
    if (batalhasManuais.get(b.grupo) !== b) return;
    clearTimeout(b.timer);
    // Quem não escolheu: o Pokémon usa o melhor golpe do tipo dele
    for (const i of [0, 1]) {
        if (!b.escolhas[i]) {
            const melhor = melhorGolpe(b.lutadores[i], b.lutadores[1 - i]);
            b.escolhas[i] = golpesDe(b.lutadores[i]).find((g) => g.tipo === melhor.tipo && !g.cura && g.forca <= 1) ||
                golpesDe(b.lutadores[i]).find((g) => !g.cura);
        }
    }
    const linhas = [`🔔 *Rodada ${b.rodada}*`];
    const primeiro = Math.random() < 0.5 ? 0 : 1;
    for (const i of [primeiro, 1 - primeiro]) {
        if (b.hp[0] <= 0 || b.hp[1] <= 0) break;
        const g = b.escolhas[i];
        const a = b.lutadores[i];
        if (g.cura) {
            b.descansou[i] = true;
            const antes = b.hp[i];
            b.hp[i] = Math.min(100, b.hp[i] + g.cura);
            linhas.push(`💤 ${apelidoOu(a)} descansou e recuperou ${b.hp[i] - antes} HP!`);
            continue;
        }
        let t = `${g.emoji} ${apelidoOu(a)} usou *${g.nome}*!`;
        if (Math.random() < g.erro) {
            t += ' ...mas errou! 😬';
        } else {
            const r = danoManual(a, b.lutadores[1 - i], g);
            b.hp[1 - i] = Math.max(0, b.hp[1 - i] - r.dano);
            if (r.mult >= 2) t += ' *É super efetivo!*';
            else if (r.mult === 0) t += ' Quase não fez efeito...';
            else if (r.mult < 1) t += ' Não é muito efetivo...';
            if (r.critico) t += ' 💥 Crítico!';
            t += ` (-${r.dano})`;
        }
        linhas.push(t);
    }
    b.historico.push(linhas.slice(1).join('\n'));
    b.escolhas = [null, null];
    const acabou = b.hp[0] <= 0 || b.hp[1] <= 0 || b.rodada >= RODADAS_MAXIMAS;
    if (!acabou) {
        b.rodada += 1;
        ligarRelogioRodada(b);
        return b.client.sendMessage(b.grupo, `${linhas.join('\n')}\n\n${barrasManual(b)}\n\n🎯 Próxima rodada! *!golpe 1*, *!golpe 2*...`);
    }
    batalhasManuais.delete(b.grupo);
    const vencedor = b.hp[0] === b.hp[1] ? (Math.random() < 0.5 ? 0 : 1) : (b.hp[0] > b.hp[1] ? 0 : 1);
    const texto = premiarBatalha({ ...b, vencedor, corpo: `${linhas.join('\n')}\n\n${barrasManual(b)}` });
    return b.client.sendMessage(b.grupo, texto);
}

function recusar(msg, pessoa) {
    const d = desafios.get(msg.from);
    if (!d || d.desafiado !== pessoa) return msg.reply('⚔️ Não tem nenhum desafio esperando por você aqui.');
    desafios.delete(msg.from);
    return msg.reply('🏳️ Desafio recusado. Fica pra próxima!');
}

// ---------- Trocas ----------
const trocasPendentes = new Map(); // grupo → { quem, alvo, meu, dele, ate } (meu/dele = o próprio Pokémon, não o número)
const MINUTOS_PARA_TROCAR = 3;
// Igual nos jogos: estes evoluem na hora em que são trocados
const EVOLUI_NA_TROCA = new Set([64, 67, 75, 93, 525, 533, 708, 710]); // Kadabra, Machoke, Graveler, Haunter, Boldore, Gurdurr, Phantump, Pumpkaboo

function evoluiNaTroca(x) {
    if (!EVOLUI_NA_TROCA.has(x.especie)) return '';
    const evo = (especie(x.especie).evolucoes || [])[0];
    if (!evo) return '';
    const antes = rotulo(x);
    x.especie = evo.id;
    return `\n\n✨ *O QUÊ?!* ${antes} ficou tão animado com a troca que *EVOLUIU* em *${especie(evo.id).nome}*! ${emojiDe(especie(evo.id))}`;
}

function propostaAtiva(grupo) {
    const t = trocasPendentes.get(grupo);
    if (t && t.ate < Date.now()) { trocasPendentes.delete(grupo); return null; }
    return t || null;
}

// "!trocar @pessoa 3 5" = ofereço meu nº 3 pelo nº 5 dela
function propor(msg, pessoa, alvo, numeros) {
    const [n1, n2] = numeros;
    if (!alvo || alvo === pessoa || !n1 || !n2) {
        return msg.reply('🔄 Use assim: *!trocar @pessoa 3 5*\n_(você dá o seu nº 3 e recebe o nº 5 dela; os números são os da *!pokedex*)_');
    }
    const j = jogador(pessoa, msg);
    const outro = registro(alvo);
    const meu = j.pokemons[n1 - 1];
    if (!meu) return msg.reply(`🔄 Você não tem o Pokémon nº ${n1}. Veja na *!pokedex*`);
    if (meu.travado) return msg.reply(`🔒 ${rotulo(meu)} está *travado*, não dá pra trocar. Destrave antes: *!destravar ${n1}*`);
    if (!outro || !outro.pokemons[n2 - 1]) return msg.reply(`🔄 ${marcar(alvo)} não tem o Pokémon nº ${n2}. Veja com *!pokedex @pessoa*`, undefined, { mentions: [alvo] });
    if (propostaAtiva(msg.from)) return msg.reply('🔄 Já tem uma troca esperando resposta neste grupo. Espera um pouquinho!');
    const dele = outro.pokemons[n2 - 1];
    if (dele.travado) return msg.reply(`🔒 O ${rotulo(dele)} de ${marcar(alvo)} está *travado* (o dono travou pra não sair da Pokédex).`, undefined, { mentions: [alvo] });
    trocasPendentes.set(msg.from, { quem: pessoa, alvo, meu, dele, ate: Date.now() + MINUTOS_PARA_TROCAR * 60000 });
    const linha = (x) => `${emojiDe(especie(x.especie))} *${rotulo(x)}${x.shiny ? ' ✨' : ''}* (nv ${x.nivel}${x.mega ? ' · 💎' : ''})`;
    return msg.reply(
        `🔄 *PROPOSTA DE TROCA*\n\n` +
        `${j.nome || 'Alguém'} oferece: ${linha(meu)}\n` +
        `em troca de: ${linha(dele)} de ${marcar(alvo)}\n\n` +
        `${marcar(alvo)}, responde com *!aceitar* ou *!recusar*.\n_Vale por ${MINUTOS_PARA_TROCAR} minutos._`,
        undefined, { mentions: [alvo] },
    );
}

function aceitarTroca(msg, pessoa) {
    const t = propostaAtiva(msg.from);
    trocasPendentes.delete(msg.from);
    const j1 = jogador(t.quem);
    const j2 = jogador(pessoa, msg);
    const i1 = j1.pokemons.indexOf(t.meu);
    const i2 = j2.pokemons.indexOf(t.dele);
    if (i1 < 0 || i2 < 0) return msg.reply('🔄 Um dos Pokémon não está mais lá (foi solto ou já trocado). Troca cancelada.');
    if (t.meu.travado || t.dele.travado) return msg.reply('🔒 Um dos Pokémon foi *travado* depois da proposta. Troca cancelada.');
    // Troca de lugar: cada um fica com o do outro, na mesma posição da Pokédex
    j1.pokemons[i1] = t.dele;
    j2.pokemons[i2] = t.meu;
    // Guarda como eles eram ANTES (alguns evoluem na troca)
    const como = (x) => `${emojiDe(especie(x.especie))} *${rotulo(x)}${x.shiny ? ' ✨' : ''}*`;
    const recebeu1 = como(t.dele);
    const recebeu2 = como(t.meu);
    const evo = evoluiNaTroca(t.meu) + evoluiNaTroca(t.dele);
    salvar();
    return msg.reply(
        `🔄✅ *TROCA FEITA!*\n\n` +
        `${nomeDo(t.quem)} recebeu ${recebeu1}\n` +
        `${j2.nome || marcar(pessoa)} recebeu ${recebeu2}\n\n` +
        `_Cuida bem dele! 🥹_` + evo,
    );
}

// ============================================================
//  EXTRAS: Quem é esse Pokémon?, ovos, parceiro, time de 3,
//  ginásios + Liga, raid de lendário e ranking
// ============================================================
const fsExtras = require('fs');
const osExtras = require('os');
const pathExtras = require('path');
const { execFile, execSync } = require('child_process');

// Escreve o nome sem acento, espaço nem pontuação ("Mr. Mime" → "mrmime")
const normalizar = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Cada Pokémon ganha uma "identidade" que não muda (pra time e parceiro não se perderem quando a Pokédex muda de ordem)
function uidDe(x) {
    if (!x.uid) x.uid = Math.random().toString(36).slice(2, 10);
    return x.uid;
}

// Guarda em quais grupos a pessoa joga (pro ranking do grupo)
function anotarGrupo(j, grupo) {
    j.grupos = j.grupos || [];
    if (!j.grupos.includes(grupo)) j.grupos.push(grupo);
}

// ---------- Quem é esse Pokémon? ----------
const CHANCE_QUIZ = 0;      // 0 = o "Quem é esse Pokémon?" NUNCA aparece sozinho (só com !quemeesse). Ex.: 0.25 = 25% das aparições
const MINUTOS_QUIZ = 2;
const MOEDAS_QUIZ = 30;
const quizzes = new Map();  // grupo → { id, timer }

let caminhoFfmpeg = null;
function ffmpeg() {
    if (caminhoFfmpeg) return caminhoFfmpeg;
    try {
        caminhoFfmpeg = execSync(process.platform === 'win32' ? 'where ffmpeg' : 'which ffmpeg', { stdio: ['ignore', 'pipe', 'ignore'] })
            .toString().split(/\r?\n/)[0].trim() || 'ffmpeg';
    } catch {
        caminhoFfmpeg = 'ffmpeg';
    }
    return caminhoFfmpeg;
}

// A arte oficial do Pokémon: preta (silhueta) ou colorida (revelada), num fundo azul
async function imagemQuiz(id, revelar) {
    const pasta = fsExtras.mkdtempSync(pathExtras.join(osExtras.tmpdir(), 'quiz-'));
    try {
        const png = pathExtras.join(pasta, 'p.png');
        const jpg = pathExtras.join(pasta, 'q.jpg');
        const resposta = await fetch(fotoUrl(id, false));
        if (!resposta.ok) throw new Error(`foto: HTTP ${resposta.status}`);
        fsExtras.writeFileSync(png, Buffer.from(await resposta.arrayBuffer()));
        const pokemon = revelar ? '[0:v]format=rgba,scale=475:475[s]' : '[0:v]format=rgba,scale=475:475,colorchannelmixer=rr=0:gg=0:bb=0[s]';
        await new Promise((ok, erro) => execFile(ffmpeg(), ['-y', '-loglevel', 'error', '-i', png, '-filter_complex',
            `color=c=0x4aa3df:s=475x475[fundo];${pokemon};[fundo][s]overlay=format=auto`, '-frames:v', '1', jpg],
        { timeout: 30000 }, (e) => (e ? erro(e) : ok())));
        return new MessageMedia('image/jpeg', fsExtras.readFileSync(jpg).toString('base64'), 'quem-e-esse-pokemon.jpg');
    } finally {
        fsExtras.rmSync(pasta, { recursive: true, force: true });
    }
}

async function comecarQuiz(grupo, client) {
    // Metade das vezes é da 1ª geração (mais fácil de acertar)
    const p = Math.random() < 0.5 ? sortear(POKEMONS.filter((x) => x.geracao === 1)) : sortear(POKEMONS);
    const q = { id: p.id };
    quizzes.set(grupo, q);
    ultimaAparicao.set(grupo, Date.now());
    const legenda = '❓ *QUEM É ESSE POKÉMON?* ❓\n\n' +
        `Manda o nome dele aqui no grupo! Quem acertar primeiro ganha 💰 *${MOEDAS_QUIZ} moedas*.\n_Vale por ${MINUTOS_QUIZ} minutos._`;
    try {
        await client.sendMessage(grupo, await imagemQuiz(p.id, false), { caption: legenda });
    } catch (erro) {
        console.error(`⚠️ Quem é esse Pokémon falhou: ${String(erro.message || erro).split(/\r?\n/)[0]}`);
        quizzes.delete(grupo);
        return false;
    }
    q.timer = setTimeout(() => revelarQuiz(grupo, client, null, null), MINUTOS_QUIZ * 60000);
    console.log(`❓ Quem é esse Pokémon (${p.nome}) no grupo ${grupo}`);
    return true;
}

async function revelarQuiz(grupo, client, quem, msg) {
    const q = quizzes.get(grupo);
    if (!q) return;
    quizzes.delete(grupo);
    clearTimeout(q.timer);
    const p = especie(q.id);
    let texto;
    if (quem) {
        const j = jogador(quem, msg);
        j.moedas += MOEDAS_QUIZ;
        salvar();
        texto = `🎉 *${j.nome || 'Alguém'} acertou!* É o *${p.nome}*! ${emojiDe(p)}\n💰 +${MOEDAS_QUIZ} moedas`;
    } else {
        texto = `⏰ Ninguém acertou! Era o *${p.nome}*! ${emojiDe(p)}`;
    }
    const enviar = (conteudo, opcoes) => (msg ? msg.reply(conteudo, undefined, opcoes) : client.sendMessage(grupo, conteudo, opcoes));
    try {
        await enviar(await imagemQuiz(q.id, true), { caption: texto });
    } catch {
        await enviar(texto).catch(() => {});
    }
}

// A mensagem acertou o nome? (aceita "pikachu", "é o pikachu", "mr mime"...)
function acertouQuiz(texto, id) {
    const alvo = normalizar(especie(id).nome);
    const palavras = (texto || '').split(/\s+/).map(normalizar).filter(Boolean);
    if (normalizar(texto) === alvo) return true;
    for (let i = 0; i < palavras.length; i++) {
        if (palavras[i] === alvo || (palavras[i] + (palavras[i + 1] || '')) === alvo) return true;
    }
    return false;
}

// ---------- Dia e noite ----------
// De noite (18h às 6h) Fantasma e Sombrio aparecem 3x mais; de dia, Planta e Inseto aparecem 1,5x mais
const ehNoite = () => { const h = horaBrasilia(); return h >= 18 || h < 6; };
function pesoDe(p, noite) {
    const t = p.tipos;
    if (noite && (t.includes('ghost') || t.includes('dark'))) return p.captura * 3;
    if (!noite && (t.includes('grass') || t.includes('bug'))) return p.captura * 1.5;
    return p.captura;
}
const PESO_TOTAL = { dia: COMUNS.reduce((s, p) => s + pesoDe(p, false), 0), noite: COMUNS.reduce((s, p) => s + pesoDe(p, true), 0) };

// ---------- Ovos ----------
const PASSOS_OVO = 60;      // mensagens no grupo pra chocar
const MAX_OVOS = 3;
const CHANCE_OVO_DIARIO = 0.25;
const CHANCE_SHINY_OVO = 1 / 30; // ovo tem mais chance de shiny ✨
const SEGUNDOS_ENTRE_PASSOS = 20; // mandar mensagem muito rápido não conta (pra ninguém floodar o grupo)
// Do ovo só nasce Pokémon "bebê" (a 1ª forma: Charmander, Pichu... nunca Charizard nem lendário)
const EVOLUIDOS = new Set(POKEMONS.flatMap((p) => (p.evolucoes || []).map((e) => e.id)));
const BEBES = POKEMONS.filter((p) => !p.lendario && !EVOLUIDOS.has(p.id));

function darOvo(j) {
    j.ovos = j.ovos || [];
    if (j.ovos.length >= MAX_OVOS) return false;
    j.ovos.push({ passos: 0 });
    return true;
}

function chocar(j) {
    const p = sortear(BEBES);
    const shiny = Math.random() < CHANCE_SHINY_OVO;
    if (j.pokemons.length >= MAX_POKEMONS) return `🥚 Um ovo quer chocar, mas sua Pokédex está cheia! Use *!soltar* em algum.`;
    j.pokemons.push({ especie: p.id, nivel: 1, shiny, em: Date.now() });
    return `🥚💥 *O OVO CHOCOU!*\n\nNasceu um ${emojiDe(p)} *${p.nome}${shiny ? ' ✨ (SHINY!)' : ''}*! Nível 1.\n` +
        `É o nº *${j.pokemons.length}* da sua Pokédex. ✏️ *!nomear ${j.pokemons.length} Nome*`;
}

function verOvos(msg, pessoa) {
    const j = jogador(pessoa, msg);
    const ovos = j.ovos || [];
    if (ovos.length === 0) {
        return msg.reply(`🥚 Você não tem ovos.\nComo ganhar: *!comprar ovo* (${PRECOS.ovo} moedas) ou com sorte no *!diario*.\n` +
            `_Eles chocam enquanto você conversa no grupo (${PASSOS_OVO} mensagens)._`);
    }
    const linhas = ovos.map((o, i) => {
        const feito = Math.min(10, Math.floor((o.passos / PASSOS_OVO) * 10));
        return `${i + 1}. 🥚 ${'🟩'.repeat(feito)}${'⬜'.repeat(10 - feito)} ${o.passos}/${PASSOS_OVO}`;
    });
    return msg.reply(`🥚 *Seus ovos*\n\n${linhas.join('\n')}\n\n_Eles chocam enquanto você conversa no grupo. Pode nascer até um shiny ✨!_`);
}

// ---------- Parceiro ----------
const PASSOS_POR_NIVEL_PARCEIRO = 40;
const CHANCE_PARCEIRO_COMENTAR = 1 / 80;
const HORAS_ENTRE_COMENTARIOS = 2;
const FRASES_PARCEIRO = [
    'olhou pra você com carinho 🥹',
    'tá com fome. Alguém tem um biscoito? 🍪',
    'concordou com o que você disse 👍',
    'deu um pulinho de alegria ✨',
    'tá cochilando no seu ombro 😴',
    'ficou com ciúmes de você conversar com os outros 😤',
    'achou essa conversa muito estranha 🤨',
    'tá dançando sozinho 💃',
    'quer brincar de batalha ⚔️',
];

function parceiroDe(j) {
    return j.parceiro ? j.pokemons.find((x) => x.uid === j.parceiro) : null;
}

function parceiro(msg, pessoa, numero) {
    const j = jogador(pessoa, msg);
    if (!numero) {
        const x = parceiroDe(j);
        if (!x) return msg.reply('🤝 Você não tem parceiro. Escolha um: *!parceiro 3* (o número da *!pokedex*)\n_Ele anda com você, ganha nível enquanto você conversa e às vezes comenta no grupo!_');
        const falta = PASSOS_POR_NIVEL_PARCEIRO - ((j.amizade || 0) % PASSOS_POR_NIVEL_PARCEIRO);
        return msg.reply(`🤝 Seu parceiro: ${emojiDe(especie(x.especie))} *${rotulo(x)}${x.shiny ? ' ✨' : ''}* (nv ${x.nivel})\n` +
            `💛 Amizade: ${j.amizade || 0}\n_Faltam ${falta} mensagens pra ele subir de nível._`);
    }
    const x = j.pokemons[numero - 1];
    if (!x) return msg.reply(`🤝 Você não tem o Pokémon nº ${numero}. Veja na *!pokedex*`);
    j.parceiro = uidDe(x);
    j.amizade = 0;
    salvar();
    return msg.reply(`🤝 ${emojiDe(especie(x.especie))} *${rotulo(x)}* agora é seu parceiro! Ele vai andar com você e ganhar nível enquanto você conversa. 💛`);
}

// ---------- Chamado a CADA mensagem nos grupos com o jogo ligado ----------
const ultimoPasso = new Map(); // pessoa → quando contou o último passo
async function aCadaMensagem(msg, client) {
    if (!msg.from.endsWith('@g.us') || msg.fromMe || !grupoLigado(msg.from)) return;
    const texto = (msg.body || '').trim();
    const pessoa = idDe(msg.author);

    // Alguém acertou o "Quem é esse Pokémon?"
    const q = quizzes.get(msg.from);
    if (q && pessoa && texto && !texto.startsWith('!') && acertouQuiz(texto, q.id)) {
        await revelarQuiz(msg.from, client, pessoa, msg);
        return;
    }

    // Ovos e parceiro: só pra quem já joga
    const j = pessoa && registro(pessoa, msg.from);
    if (!j) return;
    anotarGrupo(j, msg.from);
    if (Date.now() - (ultimoPasso.get(pessoa) || 0) < SEGUNDOS_ENTRE_PASSOS * 1000) return;
    ultimoPasso.set(pessoa, Date.now());
    const avisos = [];

    for (const ovo of j.ovos || []) ovo.passos += 1;
    const prontos = (j.ovos || []).filter((o) => o.passos >= PASSOS_OVO);
    if (prontos.length) {
        j.ovos = j.ovos.filter((o) => o.passos < PASSOS_OVO);
        for (let i = 0; i < prontos.length; i++) avisos.push(chocar(j));
    }

    const x = parceiroDe(j);
    if (x) {
        j.amizade = (j.amizade || 0) + 1;
        if (j.amizade % PASSOS_POR_NIVEL_PARCEIRO === 0 && x.nivel < 100) {
            x.nivel += 1;
            avisos.push(`💛 ${emojiDe(especie(x.especie))} ${apelidoOu(x)}, seu parceiro, subiu pro *nível ${x.nivel}* de tanto andar com você!` + tentarEvoluir(x));
        } else if (Math.random() < CHANCE_PARCEIRO_COMENTAR && Date.now() - (j.ultimoComentario || 0) > HORAS_ENTRE_COMENTARIOS * 3600000) {
            j.ultimoComentario = Date.now();
            avisos.push(`${emojiDe(especie(x.especie))} *${apelidoOu(x)}* (parceiro de ${j.nome || 'alguém'}) ${sortear(FRASES_PARCEIRO)}`);
        }
    }

    if (avisos.length) {
        salvar();
        await msg.reply(avisos.join('\n\n')).catch(() => {});
    } else if ((j.ovos || []).length || x) {
        if (Math.random() < 0.1) salvar(); // salva de vez em quando (não precisa gravar o arquivo a cada mensagem)
    }
}

// ---------- Time de 3 ----------
// O time salvo com !time; se faltar alguém (ou estiver desmaiado), completa com os mais fortes
function timeDe(j) {
    const escolhidos = (j.time || []).map((uid) => j.pokemons.find((x) => x.uid === uid)).filter((x) => x && !desmaiado(x));
    const resto = j.pokemons.filter((x) => !desmaiado(x) && !escolhidos.includes(x)).sort((a, b) => poder(b) - poder(a));
    return [...escolhidos, ...resto].slice(0, 3);
}

function definirTime(msg, pessoa, numeros) {
    const j = jogador(pessoa, msg);
    if (numeros.length === 0) {
        const t = timeDe(j);
        if (!t.length) return msg.reply('💪 Você não tem Pokémon acordado pra montar um time!');
        return msg.reply(`💪 *Seu time*\n\n${t.map((x, i) => `${i + 1}. ${emojiDe(especie(x.especie))} ${rotulo(x)} · nv ${x.nivel} · força ${poder(paraBatalha(x))}`).join('\n')}\n\n` +
            '_Escolha com *!time 1 4 7* (os números da *!pokedex*). Use nas batalhas: *!batalha @pessoa time*, *!ginasio* e *!liga*_');
    }
    const lista = [...new Set(numeros)].slice(0, 3).map((n) => j.pokemons[n - 1]);
    if (lista.some((x) => !x)) return msg.reply('💪 Algum desses números não existe na sua *!pokedex*.');
    j.time = lista.map(uidDe);
    salvar();
    return msg.reply(`💪 Time montado: ${lista.map((x) => `${emojiDe(especie(x.especie))} ${apelidoOu(x)}`).join(', ')}!`);
}

// Luta em rodadas: o 1º contra o 1º, o 2º contra o 2º... Quem ganhar mais rodadas, vence.
function lutarEmTime(timeA, timeB, nomes) {
    const pontos = [0, 0];
    const rodadas = [];
    const n = Math.max(timeA.length, timeB.length);
    for (let i = 0; i < n; i++) {
        const a = timeA[i];
        const b = timeB[i];
        if (!a || !b) {
            const v = a ? 0 : 1;
            pontos[v] += 1;
            rodadas.push({ texto: `${i + 1}️⃣ ${apelidoOu(a || b)} venceu sem lutar (o outro lado não tinha Pokémon)`, vencedor: a || b, perdedor: null });
            continue;
        }
        const { vencedor } = simularBatalha([paraBatalha(a), paraBatalha(b)], nomes);
        pontos[vencedor] += 1;
        const ganhou = vencedor === 0 ? a : b;
        rodadas.push({
            texto: `${i + 1}️⃣ ${emojiDe(especie(a.especie))} ${apelidoOu(a)} (nv ${a.nivel}) *vs* ${emojiDe(especie(b.especie))} ${apelidoOu(b)} (nv ${b.nivel}) → 🏆 ${apelidoOu(ganhou)}`,
            vencedor: ganhou, perdedor: vencedor === 0 ? b : a,
        });
    }
    const vencedor = pontos[0] === pontos[1] ? (Math.random() < 0.5 ? 0 : 1) : (pontos[0] > pontos[1] ? 0 : 1);
    return { vencedor, pontos, rodadas, texto: rodadas.map((r) => r.texto).join('\n') };
}

// Depois da luta: quem ganhou a rodada sobe 1 nível (e pode evoluir); quem perdeu desmaia.
// "meus" = Pokémon do jogador (os do ginásio não sobem nem desmaiam)
function depoisDaLuta(rodadas, meus) {
    let extra = '';
    for (const r of rodadas) {
        if (meus.includes(r.vencedor) && r.vencedor.nivel < 100) {
            r.vencedor.nivel += 1;
            extra += tentarEvoluir(r.vencedor);
        }
        if (r.perdedor && meus.includes(r.perdedor)) r.perdedor.desmaiadoAte = Date.now() + MINUTOS_DESMAIADO * 60000;
    }
    return extra;
}

async function batalhaDeTime(msg, d, pessoa) {
    const j1 = jogador(d.desafiante);
    const j2 = jogador(pessoa, msg);
    const t1 = timeDe(j1);
    const t2 = timeDe(j2);
    if (!t1.length) return msg.reply('⚔️ O time do desafiante está todo desmaiado. Batalha cancelada.');
    if (!t2.length) return msg.reply(`😵 Todos os seus Pokémon estão desmaiados! Use *!curar* ou espere ${MINUTOS_DESMAIADO} min.`);
    const nomes = [nomeDo(d.desafiante), j2.nome || 'Desafiado'];
    const r = lutarEmTime(t1, t2, nomes);
    const evolucao = depoisDaLuta(r.rodadas, [...t1, ...t2]);
    const ganhador = r.vencedor === 0 ? j1 : j2;
    const perdedor = r.vencedor === 0 ? j2 : j1;
    ganhador.vitorias += 1;
    perdedor.derrotas += 1;
    ganhador.bolas.pokebola += 3;
    ganhador.bolas.greatball += 1;
    ganhador.moedas += MOEDAS_VITORIA * 2;
    perdedor.bolas.pokebola += 1;
    const premioAposta = acertarAposta(d, ganhador, perdedor, nomes[r.vencedor]);
    salvar();
    await esperar(1500);
    return msg.reply(
        `⚔️ *BATALHA DE TIMES* (3 contra 3) ⚔️\n${nomes[0]} *VS* ${nomes[1]}\n\n${r.texto}\n\n` +
        `🏆 *${nomes[r.vencedor]} venceu* por ${Math.max(...r.pontos)} a ${Math.min(...r.pontos)}!\n` +
        `_Quem venceu a rodada subiu 1 nível; quem perdeu desmaiou. Prêmio: 3 Pokébolas + 1 Great Ball + 💰 ${MOEDAS_VITORIA * 2} moedas_` +
        premioAposta + evolucao,
    );
}

// ---------- Arena Online (!arena) ----------
// PvP entre treinadores de GRUPOS DIFERENTES sem o bot mandar nada no grupo do outro:
// quem entra deixa uma CÓPIA do time; quem desafia luta contra essa cópia, e o resultado
// aparece só no grupo de quem desafiou. O defensor vê o que aconteceu no próximo !arena dele.
// A batalha da arena é "de verdade": time contra time, a vida passa de uma luta pra outra,
// cada Pokémon escolhe o golpe mais esperto (tipo, força e chance de errar), o mais forte
// costuma vencer e lendário pesa. A sorte existe, mas é pouca.
const ARENA_PONTOS_INICIAIS = 1000;
const ARENA_LUTAS_POR_DIA = 10;       // limite de desafios por pessoa por dia (pra ninguém farmar)
const ARENA_K = 32;                   // quanto os pontos mexem por luta (sistema Elo, igual xadrez)
const ARENA_PREMIOS_TEMPORADA = [     // pago toda semana pro top 3 (cai no próximo !arena de qualquer um)
    { moedas: 3000, bolas: { masterball: 1 } },
    { moedas: 1500, bolas: { ultraball: 2 } },
    { moedas: 800, bolas: { ultraball: 1 } },
];
const PATENTES = [[1600, '👑', 'Mestre'], [1400, '💎', 'Diamante'], [1250, '🥇', 'Ouro'], [1100, '🥈', 'Prata'], [0, '🥉', 'Bronze']];
const patente = (pts) => PATENTES.find(([min]) => pts >= min);
const textoPatente = (pts) => { const [, e, n] = patente(pts); return `${e} ${n}`; };

if (!dados.arena) dados.arena = { jogadores: {}, semana: null, campeoes: [] };
const semanaArena = () => { const d = new Date(Date.now() - 3 * 3600000); const seg = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))); return seg.toISOString().slice(0, 10); };
const hojeArena = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);

// Fecha a temporada quando a semana vira: paga o top 3 e aproxima todo mundo de 1000 (metade do caminho)
function fecharTemporadaArena() {
    const a = dados.arena;
    const agora = semanaArena();
    if (!a.semana) { a.semana = agora; return ''; }
    if (a.semana === agora) return '';
    const top = Object.entries(a.jogadores).filter(([, r]) => r.lutas > 0).sort((x, y) => y[1].pontos - x[1].pontos).slice(0, 3);
    const linhas = [];
    top.forEach(([id, r], i) => {
        const p = ARENA_PREMIOS_TEMPORADA[i];
        const j = dados.jogadores[id];
        if (j) {
            j.moedas = (j.moedas || 0) + p.moedas;
            for (const [b, q] of Object.entries(p.bolas)) j.bolas[b] = (j.bolas[b] || 0) + q;
        }
        r.caixa = [...(r.caixa || []), `🏆 Você terminou a temporada da Arena em *${i + 1}º lugar* e ganhou 💰 ${p.moedas} moedas + ${Object.entries(p.bolas).map(([b, q]) => `${q} ${b}`).join(', ')}!`].slice(-10);
        linhas.push(`${['🥇', '🥈', '🥉'][i]} ${r.nome || 'Treinador'} (${r.pontos} pts)`);
    });
    a.campeoes = [{ semana: a.semana, top: linhas }, ...(a.campeoes || [])].slice(0, 5);
    for (const r of Object.values(a.jogadores)) { r.pontos = Math.round(ARENA_PONTOS_INICIAIS + (r.pontos - ARENA_PONTOS_INICIAIS) / 2); r.lutas = 0; }
    a.semana = agora;
    salvar();
    return linhas.length ? `🏁 *A temporada passada da Arena acabou!*\n${linhas.join('\n')}\n_Os pontos de todo mundo chegaram mais perto de 1000. Nova temporada valendo!_\n\n` : '';
}

function registroArena(pessoa) {
    const a = dados.arena.jogadores;
    if (!a[pessoa]) a[pessoa] = { pontos: ARENA_PONTOS_INICIAIS, vitorias: 0, derrotas: 0, defesas: 0, lutas: 0, time: [], caixa: [], ultimos: [], hoje: null, lutasHoje: 0 };
    return a[pessoa];
}

// Cópia do time (não muda o Pokémon de verdade). Ignora desmaio: a cópia está sempre pronta.
function copiarTime(j) {
    const escolhidos = (j.time || []).map((uid) => j.pokemons.find((x) => x.uid === uid)).filter(Boolean);
    const resto = j.pokemons.filter((x) => !escolhidos.includes(x)).sort((a, b) => poder(paraBatalha(b)) - poder(paraBatalha(a)));
    return [...escolhidos, ...resto].slice(0, 3).map((x) => {
        const b = paraBatalha(x);
        return { especie: b.especie, nivel: x.nivel, bonus: x.bonus, tm: x.tm, apelido: x.apelido, shiny: x.shiny, mega: b.especie !== x.especie };
    });
}

// Melhor golpe pensando no dano esperado: força do golpe × vantagem de tipo × chance de acertar
function golpeDaArena(a, d) {
    let melhor = null;
    for (const g of golpesDe(a)) {
        if (g.cura) continue;
        const mult = multiplicador(g.tipo, d);
        const mesmoTipo = especie(a.especie).tipos.includes(g.tipo) ? 1.2 : 1; // golpe do próprio tipo é mais forte (STAB)
        const esperado = g.forca * mult * mesmoTipo * (1 - g.erro);
        if (!melhor || esperado > melhor.esperado) melhor = { ...g, mult, mesmoTipo, esperado };
    }
    return melhor;
}

// Quem entra quando um cai: o que tem a melhor vantagem contra o Pokémon que está em campo
function escolherQuemEntra(restantes, oponente) {
    let melhor = 0, nota = -Infinity;
    restantes.forEach((x, i) => {
        const ataque = golpeDaArena(x, oponente).esperado;
        const defesa = golpeDaArena(oponente, x).esperado;
        const n = (ataque / Math.max(defesa, 0.1)) * (poder(x) / poder(oponente));
        if (n > nota) { nota = n; melhor = i; }
    });
    return melhor;
}

function batalhaArena(timeA, timeB) {
    // "Forma do dia": cada Pokémon entra entre 12% mais fraco e 12% mais forte (dá chance de zebra)
    const lados = [timeA.map((x) => ({ x, hp: 100, forma: 0.88 + Math.random() * 0.24 })), timeB.map((x) => ({ x, hp: 100, forma: 0.88 + Math.random() * 0.24 }))];
    const emCampo = [lados[0].shift(), lados[1].shift()];
    const caidos = [[], []];
    const linhas = [];
    let descansou = new Set();
    for (let turno = 0; turno < 80 && emCampo[0] && emCampo[1]; turno++) {
        // Quem é mais forte costuma atacar primeiro (com um pouco de sorte)
        const ordem = poder(emCampo[0].x) * (0.9 + Math.random() * 0.2) >= poder(emCampo[1].x) * (0.9 + Math.random() * 0.2) ? [0, 1] : [1, 0];
        for (const lado of ordem) {
            const a = emCampo[lado], d = emCampo[1 - lado];
            if (!a || !d) break;
            // Com pouca vida, usa o Descansar (1 vez por Pokémon)
            if (a.hp <= 25 && !descansou.has(a) && Math.random() < 0.6) { a.hp = Math.min(100, a.hp + 35); descansou.add(a); continue; }
            const g = golpeDaArena(a.x, d.x);
            if (Math.random() < g.erro * 0.5) continue; // na arena erra-se menos (metade da chance)
            // Força pesa bastante, tipo pesa (2x vira ~1,5x) e cada golpe tem uma sorte pequena (0,75x a 1,25x)
            let dano = 34 * ((poder(a.x) * a.forma) / (poder(d.x) * d.forma)) ** 0.8 * g.forca * g.mesmoTipo * Math.max(g.mult, 0.15) ** 0.55 * (0.75 + Math.random() * 0.5);
            const critico = Math.random() < 0.08;
            if (critico) dano *= 1.5;
            dano = Math.max(1, Math.min(65, Math.round(dano))); // ninguém cai de vida cheia com 1 golpe só
            d.hp -= dano;
            if (d.hp <= 0) {
                const efeito = g.mult >= 2 ? ' *(super efetivo!)*' : g.mult < 1 ? ' _(pouco efetivo, mas foi)_' : '';
                linhas.push(`💥 ${emojiDe(especie(a.x.especie))} *${apelidoOu(a.x)}* derrubou ${apelidoOu(d.x)} com *${g.nome}*${efeito}${critico ? ' 💢 crítico!' : ''}`);
                caidos[1 - lado].push(d.x);
                const resto = lados[1 - lado];
                if (resto.length) {
                    const i = escolherQuemEntra(resto.map((r) => r.x), a.x);
                    emCampo[1 - lado] = resto.splice(i, 1)[0];
                    linhas.push(`   ↪️ entra ${emojiDe(especie(emCampo[1 - lado].x.especie))} ${apelidoOu(emCampo[1 - lado].x)} (nv ${emCampo[1 - lado].x.nivel})`);
                } else emCampo[1 - lado] = null;
                break; // quem entrou ataca no próximo turno
            }
        }
    }
    // Se ninguém zerou (raro), ganha quem tem mais Pokémon de pé e depois mais vida
    const vivos = [0, 1].map((l) => (emCampo[l] ? 1 + lados[l].length : 0));
    const vida = [0, 1].map((l) => (emCampo[l] ? emCampo[l].hp : 0) + lados[l].reduce((s, r) => s + r.hp, 0));
    const vencedor = vivos[0] !== vivos[1] ? (vivos[0] > vivos[1] ? 0 : 1) : (vida[0] >= vida[1] ? 0 : 1);
    const sobra = emCampo[vencedor] ? [emCampo[vencedor], ...lados[vencedor]] : [];
    return { vencedor, linhas, sobra };
}

const linhaTime = (t) => t.map((x) => `${emojiDe(especie(x.especie))} ${apelidoOu(x)}${x.mega ? ' (Mega)' : ''} nv ${x.nivel}${especie(x.especie).lendario ? ' 🌟' : ''}`).join(' · ');

function ajudaArena(r) {
    return '🏟️ *ARENA ONLINE* · lute contra treinadores de OUTROS grupos!\n\n' +
        '*!arena entrar* → deixa uma cópia do seu *!time* na arena (pra te desafiarem)\n' +
        '*!arena lutar* → enfrenta um treinador de outro grupo com pontos parecidos\n' +
        '*!arena ranking* → os melhores da temporada\n' +
        '*!arena sair* → tira seu time da arena\n\n' +
        `_Vitória dá pontos, derrota tira. ${ARENA_LUTAS_POR_DIA} desafios por dia. A batalha é time contra time: a vida continua de uma luta pra outra, tipo e força importam de verdade e lendário pesa. Ninguém desmaia nem perde Pokémon. Toda segunda o top 3 ganha prêmio!_` +
        (r ? `\n\n🎖️ Você: *${textoPatente(r.pontos)}* · ${r.pontos} pts · ${r.vitorias}V/${r.derrotas}D · 🛡️ ${r.defesas} defesas${r.time.length ? `\n🛡️ Seu time na arena: ${linhaTime(r.time)}` : '\n_Você ainda não entrou: *!arena entrar*_'}` : '');
}

async function arena(msg, pessoa, resto) {
    const aviso = fecharTemporadaArena();
    const sub = String(resto[0] || '').toLowerCase();
    const j = jogador(pessoa, msg);
    const r = dados.arena.jogadores[pessoa] || null;

    if (['ranking', 'rank', 'top'].includes(sub)) {
        const lista = Object.values(dados.arena.jogadores).filter((x) => x.lutas > 0 || x.vitorias + x.derrotas > 0).sort((a, b) => b.pontos - a.pontos).slice(0, 10);
        const ult = (dados.arena.campeoes || [])[0];
        return msg.reply(aviso + '🏟️ *RANKING DA ARENA* (temporada da semana)\n\n' +
            (lista.length ? lista.map((x, i) => `${i + 1}. ${textoPatente(x.pontos)} *${x.nome || 'Treinador'}* · ${x.pontos} pts · ${x.vitorias}V/${x.derrotas}D`).join('\n') : '_Ninguém lutou ainda. Seja o primeiro: *!arena lutar*_') +
            (ult ? `\n\n🏁 _Campeões da semana passada:_ ${ult.top.join(' · ')}` : ''));
    }

    if (['entrar', 'registrar', 'atualizar', 'time'].includes(sub)) {
        if (!j.pokemons.length) return msg.reply('🏟️ Você ainda não tem Pokémon! Capture alguns primeiro.');
        const reg = registroArena(pessoa);
        reg.time = copiarTime(j);
        reg.nome = j.nome || reg.nome;
        reg.grupo = msg.from;
        salvar();
        return msg.reply(aviso + `🏟️ *Time cadastrado na Arena!*\n${linhaTime(reg.time)}\n\n` +
            '_Agora treinadores de outros grupos podem te desafiar. Se você mudar o *!time*, mande *!arena entrar* de novo (o *!arena lutar* também atualiza sozinho)._');
    }

    if (['sair', 'tirar'].includes(sub)) {
        if (!r || !r.time.length) return msg.reply('🏟️ Seu time não está na arena.');
        r.time = [];
        salvar();
        return msg.reply('🏟️ Seu time saiu da arena. Seus pontos ficam guardados: volte com *!arena entrar*.');
    }

    if (['lutar', 'luta', 'desafiar', 'batalhar', 'jogar'].includes(sub)) {
        if (!msg.from.endsWith('@g.us')) return msg.reply('🏟️ A arena é só em grupo.');
        if (!j.pokemons.length) return msg.reply('🏟️ Você ainda não tem Pokémon! Capture alguns primeiro.');
        const eu = registroArena(pessoa);
        if (eu.hoje !== hojeArena()) { eu.hoje = hojeArena(); eu.lutasHoje = 0; }
        if (eu.lutasHoje >= ARENA_LUTAS_POR_DIA) return msg.reply(`🏟️ Você já fez os *${ARENA_LUTAS_POR_DIA} desafios* de hoje. Volte amanhã!`);
        eu.time = copiarTime(j); // usa (e deixa na arena) o time atual
        eu.nome = j.nome || eu.nome;
        eu.grupo = msg.from;
        // Adversário: alguém de OUTRO grupo, com pontos parecidos, que eu não enfrentei agora há pouco
        const candidatos = Object.entries(dados.arena.jogadores)
            .filter(([id, x]) => id !== pessoa && x.time.length && x.grupo && x.grupo !== msg.from)
            .sort((x, y) => Math.abs(x[1].pontos - eu.pontos) - Math.abs(y[1].pontos - eu.pontos));
        const novos = candidatos.filter(([id]) => !(eu.ultimos || []).includes(id));
        const opcoes = (novos.length ? novos : candidatos).slice(0, 5);
        if (!opcoes.length) {
            salvar();
            return msg.reply('🏟️ Ainda não tem ninguém de *outro grupo* na arena. Seu time já ficou cadastrado: quando alguém de fora entrar, vocês se enfrentam!\n_Chame a galera dos outros grupos pra mandar *!arena entrar*_');
        }
        const [idRival, rival] = opcoes[Math.floor(Math.random() * opcoes.length)];
        const res = batalhaArena(eu.time, rival.time);
        const ganhei = res.vencedor === 0;
        // Elo: ganhar de alguém mais forte vale mais; o defensor (que estava offline) ganha/perde só metade
        const esperado = 1 / (1 + 10 ** ((rival.pontos - eu.pontos) / 400));
        const delta = Math.max(5, Math.round(ARENA_K * ((ganhei ? 1 : 0) - esperado) * (ganhei ? 1 : -1)));
        const meu = ganhei ? delta : -delta;
        const dele = ganhei ? -Math.round(delta / 2) : Math.round(delta / 2);
        eu.pontos = Math.max(0, eu.pontos + meu);
        rival.pontos = Math.max(0, rival.pontos + dele);
        eu.lutas += 1; rival.lutas = (rival.lutas || 0) + 1; // defender também conta como participar da temporada
        eu.lutasHoje += 1;
        eu.ultimos = [idRival, ...(eu.ultimos || [])].slice(0, 3);
        if (ganhei) { eu.vitorias += 1; rival.derrotas += 1; } else { eu.derrotas += 1; rival.vitorias += 1; rival.defesas = (rival.defesas || 0) + 1; }
        rival.caixa = [...(rival.caixa || []), ganhei
            ? `⚔️ *${eu.nome || 'Alguém'}* (${textoPatente(eu.pontos)}) venceu seu time · ${dele} pts`
            : `🛡️ *${eu.nome || 'Alguém'}* (${textoPatente(eu.pontos)}) desafiou e seu time DEFENDEU! +${dele} pts`].slice(-10);
        let premio = '';
        if (ganhei) {
            j.moedas += MOEDAS_VITORIA * 2;
            j.bolas.pokebola += 1;
            premio = `\n🎁 Prêmio: 💰 ${MOEDAS_VITORIA * 2} moedas + 1 Pokébola`;
        }
        salvar();
        await esperar(1200);
        return msg.reply(aviso +
            `🏟️ *ARENA ONLINE* ⚔️\n${textoPatente(eu.pontos - meu)} *${eu.nome || 'Você'}* *VS* ${textoPatente(rival.pontos - dele)} *${rival.nome || 'Treinador'}*\n\n` +
            `🔵 ${linhaTime(eu.time)}\n🔴 ${linhaTime(rival.time)}\n\n` +
            `${res.linhas.join('\n')}\n\n` +
            `🏆 *${ganhei ? (eu.nome || 'Você') : (rival.nome || 'O rival')} venceu!*` +
            (res.sobra.length ? ` Sobrou: ${res.sobra.map((s) => `${apelidoOu(s.x)} ${Math.max(0, s.hp)} HP`).join(', ')}` : '') +
            `\n📊 ${eu.nome || 'Você'}: *${meu > 0 ? '+' : ''}${meu} pts* → ${eu.pontos} (${textoPatente(eu.pontos)}) · desafios hoje: ${eu.lutasHoje}/${ARENA_LUTAS_POR_DIA}` +
            premio);
    }

    // "!arena" sozinho: situação + o que aconteceu enquanto a pessoa estava fora
    let caixa = '';
    if (r && r.caixa && r.caixa.length) {
        caixa = `\n\n📬 *Enquanto você estava fora:*\n${r.caixa.join('\n')}`;
        r.caixa = [];
        salvar();
    }
    return msg.reply(aviso + ajudaArena(r) + caixa);
}

// ---------- Ginásios e Liga ----------
// Líderes inventados pro Godobertho. time: [número do Pokémon, nível]
const GINASIOS = [
    { lider: 'Tião da Pedreira', emoji: '🪨', tipo: 'Pedra', insignia: 'Insígnia Pedregulho', time: [[74, 12], [138, 13], [95, 15]] },
    { lider: 'Marina das Ondas', emoji: '💧', tipo: 'Água', insignia: 'Insígnia Maré', time: [[120, 18], [54, 19], [121, 21]] },
    { lider: 'Sargento Faísca', emoji: '⚡', tipo: 'Elétrico', insignia: 'Insígnia Raio', time: [[100, 24], [81, 25], [26, 27]] },
    { lider: 'Dona Flora', emoji: '🌿', tipo: 'Planta', insignia: 'Insígnia Jardim', time: [[114, 29], [70, 30], [45, 32]] },
    { lider: 'Ninja Fumaça', emoji: '☠️', tipo: 'Veneno', insignia: 'Insígnia Névoa', time: [[109, 37], [89, 38], [110, 40]] },
    { lider: 'Madame Mente', emoji: '🔮', tipo: 'Psíquico', insignia: 'Insígnia Mente', time: [[64, 43], [122, 44], [65, 46]] },
    { lider: 'Mestre Vulcão', emoji: '🔥', tipo: 'Fogo', insignia: 'Insígnia Lava', time: [[77, 47], [78, 48], [59, 50]] },
    { lider: 'O Chefão', emoji: '🌍', tipo: 'Terra', insignia: 'Insígnia Terremoto', time: [[51, 52], [34, 53], [112, 55]] },
];
const LIGA = [
    { lider: 'Gélida', emoji: '❄️', tipo: 'Gelo', time: [[461, 88], [473, 90], [646, 92]] },
    { lider: 'Punho de Ferro', emoji: '🥊', tipo: 'Lutador', time: [[534, 90], [68, 92], [10059, 94]] },
    { lider: 'Vó Assombração', emoji: '👻', tipo: 'Fantasma', time: [[10038, 92], [887, 94], [487, 96]] },
    { lider: 'Rei Dragão', emoji: '🐉', tipo: 'Dragão', time: [[10058, 95], [373, 96], [10079, 98]] },
    { lider: 'GODOBERTHO, O CAMPEÃO', emoji: '🤖', tipo: 'Campeão', time: [[493, 100], [890, 100], [10043, 100]] },
];
const MINUTOS_ESPERA_GINASIO = 120; // perdeu? espera pra tentar de novo
const HORAS_ESPERA_LIGA = 1;        // perdeu a Liga (era 6h; #200/#207)
const HORAS_DESCANSO_CAMPEAO = 24;  // ganhou a Liga: só pode defender o título no dia seguinte
// Os líderes acompanham o seu time: o nível deles sobe junto com o seu (nunca fica fácil demais)
const nivelMedio = (time) => (time.length ? time.reduce((t, x) => t + x.nivel, 0) / time.length : 5);
function timeDoLider(g, opcoes = {}) {
    const { meu = [], extra = 0, bonus = 1 } = opcoes;
    const alvo = Math.round(nivelMedio(meu) + extra);
    return g.time.map(([especieId, nivel]) => ({ especie: especieId, nivel: Math.min(100, Math.max(nivel, alvo)), shiny: false, bonus }));
}
// Ginásio n (0 a 7): os primeiros ficam um pouco abaixo do seu nível, os últimos acima
const opcoesGinasio = (n, meu) => ({ meu, extra: -25 + n * 3, bonus: 1 + n * 0.03 });
// Liga: cada título que você já ganhou deixa a próxima Liga 3% mais forte (até +15%, no 5º título)
// (simulado: o time mais forte do jogo ganha ~1 em 3 na 1ª vez e ~7% depois de 5 títulos)
const opcoesLiga = (j, meu) => ({ meu, extra: -25, bonus: 0.62 + Math.min(j.campeao || 0, 5) * 0.03 });

function insignias(msg, pessoa) {
    const j = jogador(pessoa, msg);
    const tem = j.insignias || 0;
    const linhas = GINASIOS.map((g, i) => `${i < tem ? '✅' : i === tem ? '👉' : '🔒'} ${g.emoji} ${g.lider} (${g.tipo})${i < tem ? ` · ${g.insignia}` : ''}`);
    return msg.reply(
        `🏟️ *GINÁSIOS* · ${j.nome || 'você'} tem *${tem}/8 insígnias*\n\n${linhas.join('\n')}\n\n` +
        (tem < 8 ? '_Desafie o próximo com *!ginasio* (usa o seu *!time* de 3)_' : '🏆 *Você tem as 8!* Desafie a Liga com *!liga*') +
        (j.campeao ? `\n\n👑 Campeão da Liga ${j.campeao}x!` : ''),
    );
}

function esperaDe(j, campo) {
    const falta = (j[campo] || 0) - Date.now();
    return falta > 0 ? Math.ceil(falta / 60000) : 0;
}

async function desafiarGinasio(msg, pessoa) {
    const j = jogador(pessoa, msg);
    const n = j.insignias || 0;
    if (n >= GINASIOS.length) return msg.reply('🏆 Você já tem as 8 insígnias! Agora é a *!liga*');
    const espera = esperaDe(j, 'esperaGinasio');
    if (espera) return msg.reply(`🏟️ Seus Pokémon precisam treinar mais! Tenta o ginásio de novo em *${espera} min*.`);
    const meu = timeDe(j);
    if (!meu.length) return msg.reply(j.pokemons.length ? `😵 Todos os seus Pokémon estão desmaiados! Use *!curar* ou espere.` : '🏟️ Você precisa de Pokémon pra desafiar um ginásio!');
    const g = GINASIOS[n];
    const r = lutarEmTime(meu, timeDoLider(g, opcoesGinasio(n, meu)), [j.nome || 'Você', g.lider]);
    const evolucao = depoisDaLuta(r.rodadas, meu);
    let fim;
    if (r.vencedor === 0) {
        j.insignias = n + 1;
        const moedas = 100 * (n + 1);
        j.moedas += moedas;
        j.itens.doce = (j.itens.doce || 0) + 1;
        fim = `🏅 *${j.nome || 'Você'} venceu ${g.lider} e ganhou a ${g.insignia}!* (${n + 1}/8)\n💰 +${moedas} moedas · 🍬 +1 Doce Raro` +
            (n + 1 === 8 ? '\n\n🏆 *AS 8 INSÍGNIAS!* Agora você pode desafiar a *!liga*!' : '');
    } else {
        j.esperaGinasio = Date.now() + MINUTOS_ESPERA_GINASIO * 60000;
        fim = `😓 *${g.lider} venceu!* Treine mais e tente de novo em ${MINUTOS_ESPERA_GINASIO} min.`;
    }
    salvar();
    return msg.reply(`🏟️ *GINÁSIO ${n + 1}: ${g.emoji} ${g.lider}* (${g.tipo})\n\n${r.texto}\n\n${fim}${evolucao}`);
}

async function desafiarLiga(msg, pessoa) {
    const j = jogador(pessoa, msg);
    if ((j.insignias || 0) < 8) return msg.reply(`🏆 A Liga só aceita quem tem as *8 insígnias*. Você tem ${j.insignias || 0}. Veja na *!insignias*`);
    const espera = esperaDe(j, 'esperaLiga');
    if (espera) return msg.reply(`🏆 A Liga está fechada pra você. Volta em *${espera} min*.`);
    const meu = timeDe(j);
    if (!meu.length) return msg.reply('😵 Todos os seus Pokémon estão desmaiados! Use *!curar* ou espere.');
    const partes = [];
    let evolucao = '';
    let venceuTudo = true;
    // 5 lutas seguidas. Perdeu uma, acabou. O time se cura antes de cada líder.
    for (const [i, l] of LIGA.entries()) {
        const vivos = meu;
        const r = lutarEmTime(vivos, timeDoLider(l, opcoesLiga(j, meu)), [j.nome || 'Você', l.lider]);
        evolucao += depoisDaLuta(r.rodadas, vivos);
        if (r.vencedor === 0) for (const x of vivos) delete x.desmaiadoAte; // curou pro próximo líder
        partes.push(`${i + 1}. ${l.emoji} *${l.lider}*\n${r.texto}\n${r.vencedor === 0 ? '✅ Venceu!' : '❌ Perdeu...'}`);
        if (r.vencedor !== 0) { venceuTudo = false; break; }
    }
    let fim;
    if (venceuTudo) {
        j.campeao = (j.campeao || 0) + 1;
        j.moedas += 2000;
        j.bolas.masterball = (j.bolas.masterball || 0) + 1;
        j.esperaLiga = Date.now() + HORAS_DESCANSO_CAMPEAO * 3600000;
        fim = `👑🎉 *${(j.nome || 'VOCÊ').toUpperCase()} É O NOVO CAMPEÃO DA LIGA!!!* 🎉👑\n🟣 +1 Master Ball · 💰 +2000 moedas\n` +
            (j.campeao <= 5 ? `_A próxima Liga vai estar mais forte (título nº ${j.campeao})._` : `_Título nº ${j.campeao}!_`) + ` _Defenda o título daqui a ${HORAS_DESCANSO_CAMPEAO}h!_`;
    } else {
        j.esperaLiga = Date.now() + HORAS_ESPERA_LIGA * 3600000;
        fim = `😓 Fim da linha! Treine e tente a Liga de novo em ${HORAS_ESPERA_LIGA}h.`;
    }
    salvar();
    return msg.reply(`🏆 *LIGA POKÉMON* 🏆\n_5 lutas seguidas · seu time se cura antes de cada líder_\n\n${partes.join('\n\n')}\n\n${fim}${evolucao}`);
}

// ---------- 🗼 Torre de Batalha: sobe andares até perder ----------
// Cada andar é um treinador mais forte. Quem perde a rodada desmaia e NÃO volta até acabar a subida.
const HORAS_ESPERA_TORRE = 6;
const ANDARES_MAXIMOS = 50;
const NOMES_TREINADORES = ['Rival Bruno', 'Cientista Lara', 'Motoqueiro Zé', 'Nadadora Bia', 'Karateca Jão', 'Médium Cida', 'Domadora Kel',
    'Pescador Tonho', 'Veterano Dudu', 'Ás Mari', 'Ranger Léo', 'Bailarina Lu', 'Hacker Nando', 'Dragonauta Vivi', 'Sábio Seu Lima'];
const FORTES = POKEMONS.filter((p) => p.forca >= 450 && !p.lendario);
function treinadorDaTorre(andar, meu) {
    const pool = andar >= 15 && Math.random() < Math.min(0.15 + (andar - 15) * 0.03, 0.6) ? [...FORTES, ...LENDARIOS] : FORTES;
    const time = [0, 1, 2].map(() => [sortear(pool).id, 1]);
    return { lider: sortear(NOMES_TREINADORES), time, opcoes: { meu, extra: -18 + andar * 1.2, bonus: Math.min(0.75 + andar * 0.015, 1.3) } };
}

async function torre(msg, pessoa, resto) {
    if (/^(ranking|rank|top|recordes?)$/i.test(resto[0] || '')) return rankingTorre(msg);
    const j = jogador(pessoa, msg);
    const espera = esperaDe(j, 'esperaTorre');
    if (espera) return msg.reply(`🗼 Seus Pokémon estão descansando da última subida. Volta em *${espera >= 60 ? Math.ceil(espera / 60) + 'h' : espera + ' min'}*.\n_Seu recorde: andar ${j.recordeTorre || 0}_`);
    const meu = timeDe(j);
    if (!meu.length) return msg.reply(j.pokemons.length ? '😵 Todos os seus Pokémon estão desmaiados! Use *!curar* ou espere.' : '🗼 Você precisa de Pokémon pra subir a Torre!');
    let vivos = [...meu];
    const linhas = [];
    let evolucao = '';
    let andar = 0;
    while (andar < ANDARES_MAXIMOS && vivos.length) {
        const t = treinadorDaTorre(andar + 1, vivos);
        const r = lutarEmTime(vivos, timeDoLider(t, t.opcoes), [j.nome || 'Você', t.lider]);
        evolucao += depoisDaLuta(r.rodadas, vivos);
        vivos = vivos.filter((x) => !desmaiado(x));
        if (r.vencedor !== 0) { linhas.push(`❌ Andar ${andar + 1}: perdeu pra ${t.lider} (${r.pontos[0]} a ${r.pontos[1]})`); break; }
        andar += 1;
        if (andar % 5 === 0 || andar <= 3) linhas.push(`✅ Andar ${andar}: venceu ${t.lider} (${r.pontos[0]} a ${r.pontos[1]})`);
    }
    // Prêmios: moedas por andar, Ultra Ball a cada 5, Master Ball a cada 20
    const moedas = andar * 25;
    const ultras = Math.floor(andar / 5);
    const masters = Math.floor(andar / 20);
    j.moedas += moedas;
    j.bolas.ultraball = (j.bolas.ultraball || 0) + ultras;
    j.bolas.masterball = (j.bolas.masterball || 0) + masters;
    const recorde = andar > (j.recordeTorre || 0);
    if (recorde) j.recordeTorre = andar;
    j.esperaTorre = Date.now() + HORAS_ESPERA_TORRE * 3600000;
    salvar();
    const premio = [moedas && `💰 ${moedas} moedas`, ultras && `🟡 ${ultras} Ultra Ball`, masters && `🟣 ${masters} Master Ball`].filter(Boolean).join(' · ');
    return msg.reply(`🗼 *TORRE DE BATALHA* · ${j.nome || 'você'}\n_Cada andar é mais forte, e quem desmaia não volta!_\n\n${linhas.join('\n')}\n\n` +
        `🏁 Chegou ao *andar ${andar}*${andar >= ANDARES_MAXIMOS ? ' (o TOPO! 🏆)' : ''}${recorde ? ' · 🆕 *NOVO RECORDE!*' : ` · recorde: ${j.recordeTorre || 0}`}\n` +
        `${premio ? '🎁 ' + premio : '🎁 Nada dessa vez...'}\n_Próxima subida em ${HORAS_ESPERA_TORRE}h · *!torre ranking*_${evolucao}`);
}

function rankingTorre(msg) {
    const proprios = dados.treinadoresDoGrupo[msg.from] || {};
    const lista = [
        ...Object.entries(dados.jogadores).filter(([id, j]) => !proprios[id] && (j.grupos || []).includes(msg.from)).map(([, j]) => j),
        ...Object.values(proprios),
    ].filter((j) => j.recordeTorre).sort((a, b) => b.recordeTorre - a.recordeTorre).slice(0, 10);
    if (!lista.length) return msg.reply('🗼 Ninguém subiu a Torre neste grupo ainda. Seja o primeiro: *!torre*');
    return msg.reply(`🗼 *RECORDES DA TORRE* (neste grupo)\n\n${lista.map((j, i) => `${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${j.nome || 'Alguém'}: andar ${j.recordeTorre}`).join('\n')}`);
}

// ---------- 🏟️ Torneio do grupo: mata-mata entre os jogadores ----------
const MINUTOS_INSCRICAO = 3;
const TAXA_TORNEIO = 100;
const BONUS_TORNEIO = 300;
const MINUTOS_ENTRE_TORNEIOS = 60;
const torneios = new Map(); // grupo → { inscritos: [pessoa], timer }
dados.ultimoTorneio = dados.ultimoTorneio || {};

async function torneio(msg, pessoa, client) {
    const grupo = msg.from;
    const j = jogador(pessoa, msg);
    const t = torneios.get(grupo);
    if (!t) {
        const falta = MINUTOS_ENTRE_TORNEIOS * 60000 - (Date.now() - (dados.ultimoTorneio[grupo] || 0));
        if (falta > 0) return msg.reply(`🏟️ Teve torneio há pouco. O próximo pode começar em *${Math.ceil(falta / 60000)} min*.`);
    } else if (t.inscritos.includes(pessoa)) return msg.reply(`🏟️ Você já está inscrito! Agora são *${t.inscritos.length}* treinadores.`);
    if (!timeDe(j).length) return msg.reply('😵 Você precisa de Pokémon acordados pra entrar no torneio!');
    if (j.moedas < TAXA_TORNEIO) return msg.reply(`💰 A inscrição custa *${TAXA_TORNEIO} moedas* e você tem ${j.moedas}.`);
    j.moedas -= TAXA_TORNEIO;
    salvar();
    if (t) {
        t.inscritos.push(pessoa);
        return msg.reply(`✅ *${j.nome || 'Você'}* entrou no torneio! (${t.inscritos.length} inscritos · pote: 💰 ${t.inscritos.length * TAXA_TORNEIO + BONUS_TORNEIO})`);
    }
    const novo = { inscritos: [pessoa] };
    torneios.set(grupo, novo);
    dados.ultimoTorneio[grupo] = Date.now();
    salvar();
    novo.timer = setTimeout(() => rodarTorneio(grupo, client).catch((e) => console.error('Erro no torneio:', e.message)), MINUTOS_INSCRICAO * 60000);
    return msg.reply(`🏟️ *TORNEIO POKÉMON ABERTO!* 🏟️\n\n${j.nome || 'Alguém'} abriu um torneio mata-mata!\n` +
        `🎟️ Inscrição: *${TAXA_TORNEIO} moedas* · mande *!torneio* pra entrar\n⏰ Começa em *${MINUTOS_INSCRICAO} min* (mínimo 3 treinadores)\n` +
        `🏆 O campeão leva o pote todo + 💰 ${BONUS_TORNEIO} de bônus\n_Luta com o seu *!time* de 3. Ninguém desmaia no torneio._`);
}

async function rodarTorneio(grupo, client) {
    const t = torneios.get(grupo);
    torneios.delete(grupo);
    if (!t) return;
    const todos = t.inscritos;
    if (todos.length < 3) {
        for (const p of todos) jogador(p).moedas += TAXA_TORNEIO;
        delete dados.ultimoTorneio[grupo]; // #280: torneio cancelado não conta pra espera de 1 hora
        salvar();
        return client.sendMessage(grupo, `🏟️ O torneio foi cancelado: só ${todos.length} inscrito(s), precisava de 3. A inscrição foi devolvida 💰\nJá dá pra abrir outro com *!torneio*.`).catch(() => {});
    }
    // Embaralha e faz o chaveamento. Número ímpar: um passa direto
    let vivos = [...todos].sort(() => Math.random() - 0.5);
    const fases = [];
    while (vivos.length > 1) {
        const prox = [];
        const linhas = [];
        for (let i = 0; i < vivos.length; i += 2) {
            const a = vivos[i], b = vivos[i + 1];
            if (!b) { prox.push(a); linhas.push(`➡️ ${nomeDo(a)} passou direto`); continue; }
            // Cópias dos Pokémon: no torneio ninguém sobe de nível nem desmaia
            const ta = timeDe(jogador(a)).map((x) => ({ ...x }));
            const tb = timeDe(jogador(b)).map((x) => ({ ...x }));
            const r = lutarEmTime(ta, tb, [nomeDo(a), nomeDo(b)]);
            const v = r.vencedor === 0 ? a : b;
            prox.push(v);
            linhas.push(`⚔️ ${nomeDo(a)} *vs* ${nomeDo(b)} → 🏆 *${nomeDo(v)}* (${Math.max(...r.pontos)} a ${Math.min(...r.pontos)})`);
        }
        const nomeFase = prox.length === 1 ? '🏆 FINAL' : prox.length === 2 ? '🥈 SEMIFINAL' : `Rodada ${fases.length + 1}`;
        fases.push(`*${nomeFase}*\n${linhas.join('\n')}`);
        vivos = prox;
    }
    const campeao = vivos[0];
    const jc = jogador(campeao);
    const pote = todos.length * TAXA_TORNEIO + BONUS_TORNEIO;
    jc.moedas += pote;
    jc.torneios = (jc.torneios || 0) + 1;
    salvar();
    return client.sendMessage(grupo, `🏟️ *RESULTADO DO TORNEIO* (${todos.length} treinadores)\n\n${fases.join('\n\n')}\n\n` +
        `👑🎉 *${(jc.nome || 'O CAMPEÃO').toUpperCase()} VENCEU O TORNEIO!* 🎉👑\n💰 +${pote} moedas · 🏟️ ${jc.torneios} torneio(s) vencido(s)`).catch(() => {});
}

// ---------- Raid: um lendário gigante que o grupo inteiro enfrenta junto ----------
const MINUTOS_RAID = 5;
const HORAS_ENTRE_RAIDS = 3;
const HP_RAID = 1000;
const raids = new Map(); // grupo → { id, hp, danos: Map(pessoa → dano), timer }
dados.ultimaRaid = dados.ultimaRaid || {};

async function comecarRaid(msg, client) {
    const grupo = msg.from;
    if (raids.has(grupo)) return msg.reply('🌟 Já tem uma raid acontecendo! Ataque com *!atacar*');
    const hora = horaBrasilia();
    if (hora < HORA_INICIO || hora >= HORA_FIM) return msg.reply(`🌙 Os lendários estão dormindo. Raids só das ${HORA_INICIO}h às ${HORA_FIM}h!`);
    const falta = HORAS_ENTRE_RAIDS * 3600000 - (Date.now() - (dados.ultimaRaid[grupo] || 0));
    if (falta > 0 && !ehDono(msg)) return msg.reply(`🌟 O grupo ainda está se recuperando da última raid. Próxima em *${Math.ceil(falta / 60000)} min*.`);
    const p = (Math.random() < CHANCE_FORMA_LENDARIA && sortearForma(true)) || sortear(LENDARIOS);
    dados.ultimaRaid[grupo] = Date.now();
    salvar();
    const raid = { id: p.id, hp: HP_RAID, danos: new Map() };
    raids.set(grupo, raid);
    raid.timer = setTimeout(() => terminarRaid(grupo, client).catch(() => {}), MINUTOS_RAID * 60000);
    const legenda = `🌟💥 *RAID!* Um *${p.nome.toUpperCase()}* GIGANTE apareceu! 💥🌟\n${tiposTexto(p)} · ❤️ ${HP_RAID} HP\n\n` +
        `Todo mundo junto: *!atacar* (ou *!atacar 3* pra escolher o Pokémon)\nCada pessoa ataca 1 vez. Vocês têm *${MINUTOS_RAID} minutos*!\n` +
        '_Se derrotarem, todo mundo que ajudou tenta capturar ele!_';
    try {
        const foto = await fotoPokemon(p.id, false);
        await msg.reply(foto, undefined, { caption: legenda });
    } catch {
        await msg.reply(legenda);
    }
}

async function atacarRaid(msg, client, pessoa, numero) {
    const raid = raids.get(msg.from);
    if (!raid) return msg.reply('🌟 Não tem raid agora. Comece uma com *!raid*');
    if (raid.danos.has(pessoa)) return msg.reply('🌟 Você já atacou nesta raid! Chama mais gente pra ajudar 📣');
    const j = jogador(pessoa, msg);
    const l = escolherLutador(j, numero);
    if (!l) return msg.reply(j.pokemons.length ? `🌟 Você não tem o Pokémon nº ${numero}.` : '🌟 Você precisa de um Pokémon pra atacar!');
    if (l.desmaiado) return msg.reply(avisoDesmaiado(l));
    const chefe = { especie: raid.id, nivel: 60 };
    const atacante = paraBatalha(l.x);
    const golpe = melhorGolpe(atacante, chefe);
    // Cada golpe tira no máximo 40% da vida (pra ninguém derrotar o lendário sozinho)
    const dano = Math.min(Math.round(HP_RAID * 0.4), Math.max(10, Math.round(poder(atacante) * Math.min(Math.max(golpe.mult, 0.25), 2) * (0.8 + Math.random() * 0.4))));
    raid.hp = Math.max(0, raid.hp - dano);
    raid.danos.set(pessoa, dano);
    const nomeChefe = especie(raid.id).nome;
    let texto = `${TIPOS[golpe.tipo][1]} ${apelidoOu(l.x)} de ${j.nome || 'alguém'} usou *${TIPOS[golpe.tipo][2]}*! 💥 *${dano}* de dano` +
        (golpe.mult >= 2 ? ' (super efetivo!)' : golpe.mult < 1 ? ' (pouco efetivo...)' : '') +
        `\n❤️ ${nomeChefe}: ${raid.hp}/${HP_RAID} HP`;
    if (raid.hp > 0 && Math.random() < 0.25) {
        l.x.desmaiadoAte = Date.now() + MINUTOS_DESMAIADO * 60000;
        texto += `\n😵 O ${nomeChefe} revidou e ${apelidoOu(l.x)} desmaiou!`;
    }
    salvar();
    await msg.reply(texto);
    if (raid.hp <= 0) await terminarRaid(msg.from, client);
}

async function terminarRaid(grupo, client) {
    const raid = raids.get(grupo);
    if (!raid) return;
    raids.delete(grupo);
    clearTimeout(raid.timer);
    const p = especie(raid.id);
    if (raid.hp > 0) {
        if (raid.danos.size) await client.sendMessage(grupo, `💨 O tempo acabou! O *${p.nome}* ainda tinha ${raid.hp} HP e foi embora voando...\n_Chamem mais gente na próxima raid!_`).catch(() => {});
        return;
    }
    const total = [...raid.danos.values()].reduce((a, b) => a + b, 0);
    const linhas = [];
    for (const [pessoa, dano] of raid.danos) {
        const j = jogador(pessoa);
        j.moedas += 50;
        j.itens.doce = (j.itens.doce || 0) + 1;
        // Quem bateu mais tem mais chance de capturar (de 25% até 75%)
        const chance = Math.min(0.75, 0.25 + 0.5 * (dano / total));
        const pegou = Math.random() < chance && j.pokemons.length < MAX_POKEMONS;
        if (pegou) j.pokemons.push({ especie: p.id, nivel: 50, shiny: Math.random() < CHANCE_SHINY, em: Date.now() });
        linhas.push(`${pegou ? '🎉' : '💨'} ${j.nome || marcar(pessoa)}: ${pegou ? `*CAPTUROU o ${p.nome}!*` : 'a bola escapou...'} (${dano} de dano)`);
    }
    salvar();
    await client.sendMessage(grupo, `🏆 *O ${p.nome.toUpperCase()} FOI DERROTADO!* 🏆\n\nCada um jogou uma Master... quer dizer, uma bola especial:\n${linhas.join('\n')}\n\n` +
        '_Todo mundo que ajudou ganhou 💰 50 moedas e 🍬 1 Doce Raro_').catch(() => {});
}

// ---------- Treinador próprio do grupo ----------
async function novoTreinador(msg, pessoa, resto) {
    const grupo = msg.from;
    const palavra = (resto[0] || '').toLowerCase();
    const proprio = doGrupo(pessoa, grupo);
    const confirmou = resto.some((r) => /^(confirmar|confirmo|sim)$/i.test(r));
    if (/^(sair|voltar|apagar|deletar)$/.test(palavra)) {
        if (!proprio) return msg.reply('🤔 Você não tem treinador próprio neste grupo. Aqui você já usa o seu treinador de sempre.');
        if (!confirmou) {
            return msg.reply(`⚠️ Isso *apaga* o seu treinador deste grupo (${proprio.pokemons.length} Pokémon, ${proprio.moedas || 0} moedas) e você volta a usar o de sempre aqui.\n\n` +
                'Não dá pra desfazer! Pra confirmar: *!novotreinador sair confirmar*');
        }
        delete dados.treinadoresDoGrupo[grupo][pessoa];
        dados.treinadorApagadoEm = dados.treinadorApagadoEm || {};
        dados.treinadorApagadoEm[grupo + '|' + pessoa] = Date.now(); // pra não recriar na hora (ganhar o kit de novo)
        salvar();
        return msg.reply('👋 Treinador do grupo apagado. Aqui você voltou a usar o seu treinador de sempre!');
    }
    if (proprio) {
        return msg.reply(`🆕 Você já tem um treinador próprio neste grupo (${proprio.pokemons.length} Pokémon).\n` +
            '_Pra apagar ele e voltar pro de sempre: *!novotreinador sair*_');
    }
    const apagadoEm = (dados.treinadorApagadoEm || {})[grupo + '|' + pessoa] || 0;
    const faltaH = Math.ceil((apagadoEm + 24 * 3600000 - Date.now()) / 3600000);
    if (faltaH > 0) return msg.reply(`⏳ Você apagou seu treinador deste grupo há pouco. Pode criar outro daqui a *${faltaH}h*.`);
    if (!confirmou) {
        return msg.reply('🆕 *TREINADOR PRÓPRIO DO GRUPO*\n\n' +
            'Você começa um treinador *do zero* que vale *só neste grupo*: Pokédex vazia, bolas do começo e escolhe um inicial de novo.\n\n' +
            '✅ Seu treinador de sempre *não é apagado*: nos outros grupos ele continua igualzinho.\n' +
            '⚠️ Neste grupo você vai usar só o novo (pra batalhas, ligas, ranking...).\n\n' +
            'Pra criar: *!novotreinador confirmar*');
    }
    if (!dados.treinadoresDoGrupo[grupo]) dados.treinadoresDoGrupo[grupo] = {};
    dados.treinadoresDoGrupo[grupo][pessoa] = { nome: primeiroNome(msg) || null, bolas: { ...KIT_INICIAL }, pokemons: [], ultimoDiario: null, vitorias: 0, derrotas: 0, doGrupo: true };
    salvar();
    return msg.reply('🎉 *Treinador novo criado neste grupo!* Boa sorte na jornada 🍀\n\n' +
        'Comece escolhendo seu inicial: *!inicial* (ex.: *!inicial charmander*)\n_Nos outros grupos você continua com o treinador de sempre._');
}

// ---------- Ranking do grupo ----------
// geral = true: Hall da fama com os treinadores de TODOS os grupos (só o nome, sem dizer o grupo)
function treinadores(msg, geral = false) {
    const proprios = dados.treinadoresDoGrupo[msg.from] || {};
    const lista = geral
        ? Object.values(dados.jogadores).filter((j) => j.pokemons.length)
        : [
            ...Object.entries(dados.jogadores).filter(([id, j]) => !proprios[id] && (j.grupos || []).includes(msg.from)).map(([, j]) => j),
            ...Object.values(proprios),
        ].filter((j) => j.pokemons.length);
    if (!lista.length) return msg.reply('🏆 Ainda não tem treinadores no ranking deste grupo. Capturem uns Pokémon!');
    const medalhas = ['🥇', '🥈', '🥉', '4.', '5.'];
    const quantos = geral ? 5 : 3;
    const top = (titulo, valor) => {
        const ordem = [...lista].sort((a, b) => valor(b) - valor(a)).filter((j) => valor(j) > 0).slice(0, quantos);
        return `${titulo}\n${ordem.length ? ordem.map((j, i) => `${medalhas[i]} ${j.nome || 'Alguém'}: ${valor(j)}`).join('\n') : '_ninguém ainda_'}`;
    };
    const campeoes = lista.filter((j) => j.campeao).sort((a, b) => b.campeao - a.campeao).slice(0, 10).map((j) => `👑 ${j.nome || 'Alguém'} (${j.campeao}x)`);
    const extrasGeral = geral
        ? top('🌟 *Mais lendários*', (j) => j.pokemons.filter((x) => especie(x.especie).lendario).length) + '\n\n' +
          top('💪 *Time mais forte* (3 melhores)', (j) => j.pokemons.map(poder).sort((x, y) => y - x).slice(0, 3).reduce((t, v) => t + v, 0)) + '\n\n'
        : '';
    return msg.reply(
        (geral ? '🏆 *HALL DA FAMA: TREINADORES DE TODOS OS GRUPOS* 🌎\n\n' + extrasGeral : '🏆 *TREINADORES DO GRUPO* 🏆\n\n') +
        top('⚔️ *Mais vitórias*', (j) => j.vitorias) + '\n\n' +
        top('📕 *Mais espécies*', (j) => new Set(j.pokemons.map((x) => x.especie)).size) + '\n\n' +
        top('✨ *Mais shinies*', (j) => j.pokemons.filter((x) => x.shiny).length) + '\n\n' +
        top('🏅 *Mais insígnias*', (j) => j.insignias || 0) +
        (campeoes.length ? `\n\n*Campeões da Liga*\n${campeoes.join('\n')}` : ''),
    );
}

// Usado pela economia: troca dinheiro por moedas do Pokémon
// 🎁 Presente de Natal do Pokémon (na captura ou no !presente). Devolve o texto do que veio.
function abrirPresentePokemon(j, origem) {
    const r = Math.random();
    let t;
    if (r < 0.03) { j.bolas.masterball = (j.bolas.masterball || 0) + 1; t = '🟣 1 *Master Ball*!!! 🎅'; }
    else if (r < 0.18) { j.bolas.ultraball = (j.bolas.ultraball || 0) + 2; t = '🟡 2 Ultra Balls'; }
    else if (r < 0.38) { j.itens.doce = (j.itens.doce || 0) + 2; t = '🍬 2 Doces Raros'; }
    else if (r < 0.6) { j.bolas.greatball = (j.bolas.greatball || 0) + 3; t = '🔵 3 Great Balls'; }
    else if (r < 0.75) { j.itens.pocao = (j.itens.pocao || 0) + 3; t = '🧪 3 Poções'; }
    else { const m = 150 + Math.floor(Math.random() * 250); j.moedas += m; t = `💰 ${m} moedas Pokémon`; }
    return origem === 'captura' ? `🎁 *Tinha um presente de Natal junto!* ${t}` : t;
}
function presentePokemon(pessoa, msg) {
    if (!registro(pessoa, msg.from) || !grupoLigado(msg.from)) return ''; // só pra quem joga, em grupo com Pokémon ligado
    const j = jogador(pessoa, msg);
    if (!j.pokemons.length) return '';
    const t = abrirPresentePokemon(j, 'presente');
    salvar();
    return t;
}

function darMoedas(pessoa, quantidade, msg) {
    const j = jogador(pessoa, msg);
    j.moedas += quantidade;
    salvar();
    return j.moedas;
}


// ---------- Ajuda ----------
const AJUDA =
    '🎮 *POKÉMON NO GRUPO*\n\n' +
    'De vez em quando um Pokémon selvagem aparece aqui. Quem capturar primeiro, leva!\n\n' +
    '🌿 *!aparecer* chama um Pokémon selvagem (ou *!aparecer kanto*, johto, hoenn, sinnoh, unova, kalos, alola, galar, paldea)\n' +
    '🔴 *!capturar* joga uma Pokébola (ou *great*, *ultra*, *master*)\n' +
    '📕 *!pokedex* seus Pokémon (ou *!pokedex @pessoa*)\n' +
    '🖼️ *!ver 3* mostra a foto do seu Pokémon nº 3 (ou pelo nome: *!ver pikachu*)\n' +
    '✏️ *!nomear 3 Fofinho* dá um nome pro seu Pokémon nº 3 (*!nomear 3* tira o nome)\n' +
    '🎒 *!inicial* escolhe seu Pokémon inicial (1 vez só)\n' +
    '🍬 *!doce 3* Doce Raro: +1 nível (evolui sozinho no nível certo)\n' +
    '🔮 *!evoluir 3* evolui quem já tem nível (Eevee: *!evoluir 3 umbreon*)\n' +
    '🧪 *!curar 3* usa Poção em quem desmaiou na batalha\n' +
    '💎 *!mega 3* dá a Pedra Mega: ele Mega Evolui nas batalhas (Charizard: *!mega 3 x* ou *y*)\n' +
    '🔮 *!placa fogo* muda o tipo do seu Arceus ou Silvally (*!placa normal* volta)\n' +
    '💿 *!tm* ensina um golpe novo pro seu Pokémon (batalha com golpes)\n' +
    '🎒 *!mochila* suas bolas e vitórias\n' +
    '🎁 *!diario* bolas grátis todo dia (7 dias seguidos = Ultra Ball extra)\n' +
    '🫳 *!pegar* pega a bola que às vezes aparece caída no chão\n' +
    '🏪 *!loja* preços · *!comprar great 2* compra com suas moedas\n' +
    '⚔️ *!batalha @pessoa* desafia alguém (*!aceitar* / *!recusar*). Quer apostar? *!batalha @pessoa aposta 100* (moedas)\n' +
    '🥊 *!treinar 3* luta contra um selvagem do mesmo nível: ganhou, sobe 1 nível (a cada 20 min)\n' +
    '📜 *!missoes* 3 missões por dia que dão moedas e Doce Raro\n' +
    '🎯 *!lutar @pessoa* batalha em que cada um escolhe o golpe a cada rodada (*!golpe 1*)\n' +
    '🔄 *!trocar @pessoa 3 5* troca seu nº 3 pelo nº 5 da pessoa (Kadabra, Machoke... evoluem na troca!)\n' +
    '👋 *!soltar 3* solta um Pokémon · 🔒 *!travar 3* protege ele de ser solto ou trocado sem querer (*!destravar 3* libera)\n\n' +
    '*✨ MAIS JOGOS ✨*\n' +
    '❓ *!quemeesse* "Quem é esse Pokémon?": acerte o nome pela sombra e ganhe moedas\n' +
    '🥚 *!ovos* seus ovos (chocam enquanto você conversa) · *!comprar ovo*\n' +
    '🤝 *!parceiro 3* um Pokémon que anda com você e ganha nível conversando\n' +
    '💪 *!time 1 4 7* monta seu time de 3 · *!batalha @pessoa time* luta 3 contra 3\n' +
    '🏟️ *!ginasio* desafia o próximo ginásio · *!insignias* suas insígnias\n' +
    '🏆 *!liga* com as 8 insígnias, enfrente a Liga (5 lutas seguidas!)\n' +
    '🌟 *!raid* um lendário gigante: o grupo todo ataca junto com *!atacar*\n' +
    '🏟️ *!arena* Arena Online: lute contra treinadores de OUTROS grupos (ranking e prêmio semanal)\n' +
    '🗼 *!torre* Torre de Batalha: suba andares até perder (prêmio por andar) · *!torre ranking*\n' +
    '🏟️ *!torneio* abre (ou entra num) torneio mata-mata do grupo valendo moedas\n' +
    '📕 *!geracoes* progresso da Pokédex por geração (completar uma dá Master Ball!)\n' +
    '🆕 *!novotreinador* começa um treinador do zero só neste grupo\n' +
    '🏅 *!treinadores* ranking do grupo · *!hallpokemon* os melhores de TODOS os grupos 🌎\n' +
    '🌙 _De noite aparecem mais Pokémon Fantasma e Sombrio_\n\n' +
    '🚫 *!pokemon off* / *!pokemon on* desliga ou liga o jogo no grupo (só admins)\n\n' +
    `_Começa com ${KIT_INICIAL.pokebola} Pokébolas, ${KIT_INICIAL.greatball} Great Balls e ${KIT_INICIAL.ultraball} Ultra Ball._`;

// ---------- Entrada dos comandos ----------
const COMANDOS = ['!travar', '!trancar', '!destravar', '!destrancar', '!arena', '!torre', '!torneio', '!geracoes', '!gerações', '!geracao', '!geração', '!novotreinador', '!treinadordogrupo', '!spawn', '!tm', '!placa', '!memoria', '!memória', '!capturar', '!pokebola', '!greatball', '!ultraball', '!masterball', '!pokedex', '!mochila', '!diario',
    '!ver', '!soltar', '!batalha', '!aceitar', '!recusar', '!pokemon', '!pokemons', '!aparecer',
    '!pegar', '!loja', '!comprar', '!nomear', '!inicial', '!doce', '!evoluir', '!curar', '!invocar', '!mega', '!trocar', '!troca',
    '!quemeesse', '!ovos', '!ovo', '!parceiro', '!time', '!ginasio', '!ginásio', '!insignias', '!insígnias',
    '!liga', '!raid', '!atacar', '!treinadores', '!hallpokemon', '!halltreinadores', '!treinadoresgeral', '!golpe', '!lutar', '!luta', '!treinar', '!treino', '!missoes', '!missões', '!missao', '!missão'];

// Devolve true se a mensagem era um comando do jogo
// !spawn (só o dono, de qualquer lugar, inclusive do privado do bot):
//   !spawn              → lista os grupos com Pokémon ligado, numerados
//   !spawn 2 rayquaza 50 shiny → invoca no grupo 2, igual ao !invocar
let listaSpawn = null; // { quando, grupos }
// Grupos com Pokémon ligado que tiveram mensagem nas últimas HORAS_ATIVO horas
// (usa a anotação que o bot faz a cada mensagem, então é instantâneo).
async function gruposAtivos(client) {
    const HORAS_ATIVO = 3;
    const desde = Date.now() - HORAS_ATIVO * 3600 * 1000;
    const ids = Object.keys(dados.atividade).filter((id) => dados.atividade[id] >= desde && dados.gruposLigados.includes(id) && !require('./jogosbloqueados').bloqueado(id));
    for (const id of ids) {
        if (dados.nomesGrupos[id]) continue; // nome ainda desconhecido: tenta buscar rapidinho
        const chat = await Promise.race([client.getChatById(id), new Promise((r) => setTimeout(() => r(null), 5000))]).catch(() => null);
        if (chat && chat.name) dados.nomesGrupos[id] = chat.name;
    }
    return ids
        .map((id) => ({ id, nome: dados.nomesGrupos[id] || 'Grupo sem nome (' + id.slice(-8, -5) + ')' }))
        .sort((x, y) => x.nome.localeCompare(y.nome)); // ordem alfabética: a numeração não muda a cada mensagem nova
}

async function spawnRemoto(msg, resto, client) {
    // A lista fica guardada por 10 minutos: assim o "!spawn 2 ..." usa a MESMA numeração
    // que você viu no "!spawn", e o bot não precisa buscar tudo de novo.
    if (!listaSpawn || Date.now() - listaSpawn.quando > 10 * 60 * 1000 || !resto.length) {
        listaSpawn = { quando: Date.now(), grupos: await gruposAtivos(client) };
    }
    const grupos = listaSpawn.grupos;
    const n = parseInt(resto[0], 10);
    if (!grupos.length) return msg.reply('🎮 Nenhum grupo com Pokémon ligado teve mensagem nas últimas 3h.\n_(o bot só conta as mensagens que chegaram enquanto ele estava ligado)_');
    if (!n || n < 1 || n > grupos.length || resto.length < 2) {
        return msg.reply('🎮 *Grupos com Pokémon ligado (ativos nas últimas 3h):*\n\n' +
            grupos.map((g, i) => `*${i + 1}.* ${g.nome}`).join('\n') +
            '\n\nPra invocar: *!spawn 2 pikachu* (ou *!spawn 2 rayquaza 50 shiny*)');
    }
    const grupo = grupos[n - 1];
    // Monta uma mensagem de "!invocar" como se tivesse sido mandada no grupo escolhido.
    // As respostas de erro (ex.: "não achei o Pokémon") continuam vindo pra cá.
    const falsa = new Proxy(msg, {
        get(alvo, chave) {
            if (chave === 'from') return grupo.id;
            if (chave === 'body') return '!invocar ' + resto.slice(1).join(' ');
            if (chave === 'fromMe') return true; // conta como o dono usando o celular do bot
            if (chave === 'to') return undefined;
            if (chave === '_mimo') return true; // a legenda avisa que é presente do dono
            const valor = alvo[chave];
            return typeof valor === 'function' ? valor.bind(alvo) : valor;
        },
    });
    const antes = selvagens.get(grupo.id);
    await comandosPokemon(falsa, client);
    const depois = selvagens.get(grupo.id);
    if (depois && depois !== antes) await msg.reply(`✅ Mandei um *${especie(depois.id).nome}* (nv ${depois.nivel}) no grupo *${grupo.nome}*!`);
}

function comandosPokemon(msg, client) {
    return contexto.run({ grupo: comoMensagemDeGrupo(msg).from }, () => comandosPokemonNoGrupo(msg, client));
}
async function comandosPokemonNoGrupo(msg, client) {
    if (!LIGADO) return false;
    const [primeira, ...resto] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();
    if (!COMANDOS.includes(comando)) return false;
    if (comando === '!invocar' && !podeInvocar(msg)) return false; // segredo do dono: pros outros, o comando "não existe"
    if (comando === '!spawn') {
        if (!ehDonoPrincipal(msg)) return false; // só o dono, e pros outros o comando "não existe"
        console.log('🎮 !spawn recebido');
        await spawnRemoto(msg, resto, client).catch((e) => { console.error('Erro no !spawn:', e.message); msg.reply('⚠️ O !spawn deu erro: ' + e.message).catch(() => {}); });
        return true;
    }
    // Mensagens do próprio número do bot: só o !invocar funciona (o dono pode usar o celular do bot)
    if (msg.fromMe && comando !== '!invocar') return true;
    msg = comoMensagemDeGrupo(msg); // do celular do bot: o grupo vem em "to"

    if (comando === '!golpe' && msg.from.endsWith('@g.us')) {
        await escolherGolpe(msg, parseInt(resto[0], 10)).catch((e) => console.error('Erro no !golpe:', e.message));
        return true;
    }
    if (!msg.from.endsWith('@g.us')) {
        if (comando === '!pokemon' || comando === '!pokemons') await msg.reply(AJUDA + '\n\n_O jogo funciona nos grupos!_').catch(() => {});
        else await msg.reply('🎮 O jogo de Pokémon funciona só nos grupos!').catch(() => {});
        return true;
    }

    const pessoa = idDe(msg.author);
    // "aposta 200" (só no !batalha): tira essas duas palavras antes de ler o número do Pokémon
    const iAposta = resto.findIndex((r) => /^(aposta|apostar|valendo)$/i.test(r));
    const aposta = iAposta >= 0 ? Math.max(parseInt(resto[iAposta + 1], 10) || 0, 0) : 0;
    const semAposta = iAposta >= 0 ? resto.filter((_, i) => i !== iAposta && i !== iAposta + 1) : resto;
    let numero = parseInt(semAposta.find((r) => /^\d+$/.test(r)), 10) || null;
    // Sem número? Tenta pelo nome ou apelido: "!ver pikachu", "!curar Fofinho"
    // (o nome vem antes: "!doce eevee 2" = 2 doces no Eevee)
    let escolhaPorNome = null;
    let nomeNaoAchado = null;
    const palavrasDeNome = semAposta.filter((w) => !/^\d+$/.test(w) && !w.startsWith('@') && !PALAVRAS_QUE_NAO_SAO_NOME.test(w));
    if (COMANDOS_COM_POKEMON.has(comando) && palavrasDeNome.length && !/^\d+$/.test(semAposta[0] || '')) {
        const achado = acharPorNome(pessoa, semAposta);
        if (achado) { numero = achado.numero; escolhaPorNome = achado.resto.join(' '); }
        else if (!numero && ['!ver', '!parceiro', '!curar', '!doce', '!mega', '!evoluir'].includes(comando)) nomeNaoAchado = palavrasDeNome.join(' ');
    }
    const mencionados = (msg.mentionedIds || []).map(idDe).filter(Boolean);
    if (registro(pessoa)) anotarGrupo(registro(pessoa), msg.from); // pro ranking do grupo

    const ehLigarDesligar = (comando === '!pokemon' || comando === '!pokemons') && /^(off|desligar|desativar|on|ligar|ativar)$/i.test(resto[0] || '');

    try {
        // Grupo com o jogo desligado: só responde o !pokemon (ajuda) e o !pokemon on
        if (!grupoLigado(msg.from) && !ehLigarDesligar) {
            await msg.reply(comando === '!pokemon' || comando === '!pokemons'
                ? AJUDA + '\n\n🚫 *O jogo está desligado neste grupo.* Um admin pode ligar com *!pokemon on*'
                : '🚫 O jogo de Pokémon está desligado neste grupo. Um admin pode ligar com *!pokemon on*');
            return true;
        }

        if (nomeNaoAchado) await msg.reply(`🔍 Não achei nenhum *${nomeNaoAchado}* na sua Pokédex. Veja a lista na *!pokedex*`);
        else if (comando === '!capturar') await capturar(msg, pessoa, resto[0]);
        else if (['!pokebola', '!greatball', '!ultraball', '!masterball'].includes(comando)) await capturar(msg, pessoa, comando.slice(1));
        else if (comando === '!pokedex') await pokedex(msg, pessoa, mencionados[0], resto.find((r) => /^\d+$/.test(r)));
        else if (comando === '!mochila') await mochila(msg, pessoa);
        else if (['!geracoes', '!gerações', '!geracao', '!geração'].includes(comando)) await geracoes(msg, pessoa);
        else if (comando === '!diario') await diario(msg, pessoa);
        else if (comando === '!ver') await ver(msg, pessoa, numero);
        else if (comando === '!soltar') await soltar(msg, pessoa, numero, client);
        else if (comando === '!travar' || comando === '!trancar') await travar(msg, pessoa, numero, true);
        else if (comando === '!destravar' || comando === '!destrancar') await travar(msg, pessoa, numero, false);
        else if (comando === '!lutar' || comando === '!luta') await desafiar(msg, client, pessoa, mencionados, numero, false, aposta, true); // = !batalha @pessoa golpes
        else if (comando === '!batalha') await desafiar(msg, client, pessoa, mencionados, numero, resto.some((r) => /^(time|times|equipe|3x3|3v3)$/i.test(r)), aposta, resto.some((r) => /^(golpes|golpe|manual)$/i.test(r)));
        else if (comando === '!quemeesse') {
            const espera = MINUTOS_ENTRE_CHAMADOS * 60 * 1000 - (Date.now() - (ultimaAparicao.get(msg.from) || 0));
            if (quizzes.has(msg.from)) await msg.reply('❓ Já tem um "Quem é esse Pokémon?" rolando! Manda o nome!');
            else if (selvagens.has(msg.from)) await msg.reply('🎮 Tem um Pokémon selvagem aqui agora! Captura ele primeiro: *!capturar*');
            else if (espera > 0 && !ehDono(msg)) await msg.reply(`❓ Calma! Dá pra chamar de novo em *${Math.ceil(espera / 60000)} min*.`);
            else if (!(await comecarQuiz(msg.from, client))) await msg.reply('❓ Não consegui fazer a imagem agora. Tenta daqui a pouco!');
        }
        else if (comando === '!ovos' || comando === '!ovo') await verOvos(msg, pessoa);
        else if (comando === '!parceiro') await parceiro(msg, pessoa, numero);
        else if (comando === '!time') await definirTime(msg, pessoa, resto.filter((r) => /^\d+$/.test(r)).map(Number));
        else if (comando === '!ginasio' || comando === '!ginásio') await desafiarGinasio(msg, pessoa);
        else if (comando === '!insignias' || comando === '!insígnias') await insignias(msg, pessoa);
        else if (comando === '!liga') await desafiarLiga(msg, pessoa);
        else if (comando === '!raid') await comecarRaid(msg, client);
        else if (comando === '!torre') await torre(msg, pessoa, resto);
        else if (comando === '!arena') await arena(msg, pessoa, resto);
        else if (comando === '!torneio') await torneio(msg, pessoa, client);
        else if (comando === '!atacar') await atacarRaid(msg, client, pessoa, numero);
        else if (['!novotreinador', '!treinadordogrupo'].includes(comando)) await novoTreinador(msg, pessoa, resto);
        else if (comando === '!treinadores') await treinadores(msg, resto.some((r) => /^(geral|todos|hall|global)$/i.test(r)));
        else if (['!hallpokemon', '!halltreinadores', '!treinadoresgeral'].includes(comando)) await treinadores(msg, true);
        else if (comando === '!treinar' || comando === '!treino') await treinar(msg, pessoa, numero);
        else if (['!missoes', '!missões', '!missao', '!missão'].includes(comando)) await verMissoes(msg, pessoa);
        else if (comando === '!trocar' || comando === '!troca') await propor(msg, pessoa, mencionados[0], resto.filter((r) => /^\d+$/.test(r)).map(Number));
        // !aceitar / !recusar servem pra batalha E pra troca (vê qual está esperando por essa pessoa)
        else if (comando === '!aceitar' && !batalhaPara(msg.from, pessoa) && (propostaAtiva(msg.from) || {}).alvo === pessoa) await aceitarTroca(msg, pessoa);
        else if (comando === '!recusar' && !batalhaPara(msg.from, pessoa) && (propostaAtiva(msg.from) || {}).alvo === pessoa) {
            trocasPendentes.delete(msg.from);
            await msg.reply('🙅 Troca recusada. Fica pra próxima!');
        }
        else if (comando === '!aceitar') await aceitar(msg, pessoa, numero, client);
        else if (comando === '!recusar') await recusar(msg, pessoa);
        else if (comando === '!pegar') await pegarItem(msg, pessoa);
        else if (comando === '!nomear') {
            // "!nomear 3 Fofinho da Silva" → número 3, nome "Fofinho da Silva"
            const posNumero = resto.findIndex((r) => /^\d+$/.test(r));
            await nomear(msg, pessoa, numero, resto.filter((_, i) => i !== posNumero).join(' '));
        }
        else if (comando === '!inicial') await inicial(msg, pessoa, resto.join(' '));
        else if (comando === '!doce') await usarDoce(msg, pessoa, numero, parseInt(resto.filter((r) => /^\d+$/.test(r))[escolhaPorNome !== null ? 0 : 1], 10));
        else if (comando === '!evoluir') await evoluir(msg, pessoa, numero, escolhaPorNome ?? resto.filter((r) => !/^\d+$/.test(r)).join(' '));
        else if (comando === '!curar') await curar(msg, pessoa, numero);
        else if (comando === '!tm') await ensinarTm(msg, pessoa, numero, resto.filter((r) => !/^\d+$/.test(r)));
        else if (['!placa', '!memoria', '!memória'].includes(comando)) await trocarPlaca(msg, pessoa, numero, resto.filter((r) => !/^\d+$/.test(r)).pop());
        else if (comando === '!mega') await megaEvoluir(msg, pessoa, numero, escolhaPorNome !== null ? escolhaPorNome.split(' ')[0] : resto.find((r) => !/^\d+$/.test(r)));
        else if (comando === '!loja') await loja(msg, pessoa);
        else if (comando === '!comprar') await comprar(msg, pessoa, resto.find((r) => !/^\d+$/.test(r)), numero);
        else if (comando === '!aparecer') {
            // Qualquer um pode chamar um Pokémon, mas: só 1 por vez e com uma espera entre um e outro
            const dono = ehDono(msg);
            const espera = MINUTOS_ENTRE_CHAMADOS * 60 * 1000 - (Date.now() - (ultimaAparicao.get(msg.from) || 0));
            if (quizzes.has(msg.from)) {
                await msg.reply('❓ Primeiro acertem o "Quem é esse Pokémon?"! Manda o nome!');
            } else if (selvagens.has(msg.from)) {
                await msg.reply('🎮 Já tem um Pokémon selvagem aqui! Corre que dá tempo: *!capturar*');
            } else if (espera > 0 && !dono) {
                await msg.reply(`🌿 Os Pokémon tão descansando... Tenta chamar de novo em *${Math.ceil(espera / 60000)} min*.`);
            } else {
                const nomeRegiao = (resto[0] || '').toLowerCase();
                const geracao = REGIOES[nomeRegiao];
                if (nomeRegiao && !geracao) {
                    await msg.reply(`🗺️ Não conheço a região "${resto[0]}". Escolha uma: ${NOMES_REGIOES.join(', ')}\nEx.: *!aparecer kanto* (ou só *!aparecer* pra qualquer região)`);
                } else {
                    const evento = eventoDeHoje(msg.from);
                    if (evento) {
                        await msg.reply(`${evento}\n🎁 Presente do Godobertho: o primeiro Pokémon de hoje é *LENDÁRIO*! Boa sorte!`);
                        const lendarios = LENDARIOS.filter((p) => !geracao || p.geracao === geracao);
                        await fazerAparecer(msg.from, client, { especie: sortear(lendarios.length ? lendarios : LENDARIOS), nivel: 30 + Math.floor(Math.random() * 31) });
                    } else {
                        await fazerAparecer(msg.from, client, { geracao });
                    }
                }
            }
        } else if (comando === '!invocar') {
            // SÓ O DONO (segredo): escolhe o Pokémon. Ex.: "!invocar charizard", "!invocar mewtwo 70 shiny"
            const shiny = resto.some((r) => /^shiny$/i.test(r));
            const nivelEscolhido = parseInt(resto.find((r) => /^\d+$/.test(r)), 10);
            const nomeDigitado = resto.filter((r) => !/^\d+$/.test(r) && !/^shiny$/i.test(r)).join(' ');
            const limpar = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
            // Aceita "zapdos de galar", "galar zapdos", "zapdos galar", "groudon primal"...
            const procurado = limpar(nomeDigitado).replace(/^(alolan|galarian|hisuian|paldean)/, (r) => ({ alolan: 'alola', galarian: 'galar', hisuian: 'hisui', paldean: 'paldea' })[r]);
            const nomesDe = (x) => {
                const n = limpar(x.nome);
                if (x.apelidos) {
                    const m2 = x.nome.match(/^(.+?) de (Alola|Galar|Hisui|Paldea)$/);
                    return [n, ...x.apelidos, ...(m2 ? [limpar(m2[1] + m2[2])] : [])];
                }
                const m = x.nome.match(/^(.+?) de (Alola|Galar|Hisui|Paldea)/);
                if (m) return [n, limpar(m[1] + m[2]), limpar(m[2] + m[1])];
                const base = x.base ? limpar(especie(x.base).nome) : null;
                if (x.sombrio) return [n, 'shadow' + base, base + 'shadow', 'sombrio' + base];
                if (x.chave === 'mewtwo-armored') return [n, 'mewtwoarmadura', 'armoredmewtwo', 'mewtwoarmored', 'mewtwoblindado'];
                if (x.gigantamax) return [n, 'gigantamax' + base, 'gmax' + base, base + 'gmax', n.replace('gigantamax', 'gmax')];
                return [n];
            };
            const p = nomeDigitado && [...POKEMONS, ...FORMAS.values()].find((x) => nomesDe(x).includes(procurado));
            if (p && p.exclusivo && !ehDonoPrincipal(msg)) {
                await msg.reply(`🔒 O *${p.nome}* é exclusivo. Só o dono do bot pode invocar.`);
            } else if (!p) {
                await msg.reply(`🔍 Não achei o Pokémon "${nomeDigitado}". Ex.: *!invocar charizard*, *!invocar mewtwo 70 shiny*`);
            } else {
                selvagens.delete(msg.from); // se já tinha um, ele dá lugar pro escolhido
                await fazerAparecer(msg.from, client, {
                    mimo: !!msg._mimo,
                    especie: p,
                    nivel: nivelEscolhido ? Math.min(Math.max(nivelEscolhido, 1), 100) : null,
                    shiny,
                });
            }
        } else if (ehLigarDesligar) {
            // Só o dono do bot ou um ADMINISTRADOR do grupo pode ligar/desligar
            if (!ehDono(msg) && !(await ehAdminDoGrupo(msg.from, pessoa, client))) {
                await msg.reply('🎮 Só os *administradores do grupo* podem ligar ou desligar os Pokémon.');
                return true;
            }
            const desligar = /^(off|desligar|desativar)$/i.test(resto[0]);
            dados.gruposLigados = dados.gruposLigados.filter((g) => g !== msg.from);
            if (!desligar) dados.gruposLigados.push(msg.from);
            salvar();
            if (desligar) selvagens.delete(msg.from); // se tinha um selvagem esperando, ele vai embora
            await msg.reply(desligar
                ? '🚫 Pronto, o jogo de Pokémon foi desligado neste grupo.\n_(quem já tem Pokémon continua com eles; pra voltar: *!pokemon on*)_'
                : '🎮 *Jogo de Pokémon ligado!* Os Pokémon aparecem quando alguém chama com *!aparecer*.\nManda *!pokemon* pra ver os comandos!');
        } else await msg.reply(AJUDA);
        await conferirGeracoes(msg, pessoa);
    } catch (erro) {
        console.error(`❌ Erro no jogo de Pokémon (${comando}): ${erro.message || erro}`);
    }
    return true;
}

// Resumo pro !perfil (não cria treinador)
function resumoPerfil(pessoa, grupo) {
    const j = registro(pessoa, grupo);
    if (!j || !(j.pokemons || []).length) return null;
    const melhor = j.pokemons.reduce((a, b) => (poder(b) > poder(a) ? b : a));
    return {
        quantos: j.pokemons.length,
        shinies: j.pokemons.filter((x) => x.shiny).length,
        lendarios: j.pokemons.filter((x) => especie(x.especie).lendario).length,
        melhor: `${emojiDe(especie(melhor.especie))} ${rotulo(melhor)}${melhor.shiny ? ' ✨' : ''} (nv ${melhor.nivel})`,
        vitorias: j.vitorias || 0,
        insignias: j.insignias || 0,
        campeao: j.campeao || 0,
    };
}

module.exports = { resumoPerfil, comandosPokemon, talvezAparecer, simularBatalha, sortearEspecie, poder, darMoedas, presentePokemon };
