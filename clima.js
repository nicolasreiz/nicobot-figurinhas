// ============================================================
//  Clima  (!clima)
//
//  !clima Recife            → clima de Recife (a maior cidade com esse nome)
//  !clima Recife PE         → escolhendo o estado (sigla ou nome: "Recife, Pernambuco")
//  !clima                   → usa a última cidade que VOCÊ pediu (fica salva)
//
//  Usa a Open-Meteo (open-meteo.com): grátis, sem cadastro e sem chave.
// ============================================================

const { podeResponder, lerDados, salvarDados, idDe } = require('./util');

// ---------- Estados do Brasil (sigla → nome que a Open-Meteo usa) ----------
const ESTADOS = {
    AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará',
    DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
    MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará',
    PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
    RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima',
    SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};
const SIGLA_DO_ESTADO = Object.fromEntries(Object.entries(ESTADOS).map(([sigla, nome]) => [nome, sigla]));

// Tira acentos e deixa minúsculo, pra comparar "São Paulo" com "sao paulo"
const simples = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ---------- Códigos do tempo (padrão WMO) → descrição e emoji ----------
function descreverTempo(codigo, ehDia = true) {
    if (codigo === 0) return ehDia ? ['Céu limpo', '☀️'] : ['Céu limpo', '🌙'];
    if (codigo === 1) return ehDia ? ['Quase sem nuvens', '🌤️'] : ['Quase sem nuvens', '🌙'];
    if (codigo === 2) return ['Parcialmente nublado', '⛅'];
    if (codigo === 3) return ['Nublado', '☁️'];
    if (codigo === 45 || codigo === 48) return ['Neblina', '🌫️'];
    if (codigo >= 51 && codigo <= 57) return ['Garoa', '🌦️'];
    if (codigo >= 61 && codigo <= 65) return [codigo === 65 ? 'Chuva forte' : 'Chuva', '🌧️'];
    if (codigo === 66 || codigo === 67) return ['Chuva congelante', '🧊'];
    if (codigo >= 71 && codigo <= 77) return ['Neve', '❄️'];
    if (codigo >= 80 && codigo <= 82) return [codigo === 82 ? 'Pancadas fortes de chuva' : 'Pancadas de chuva', '🌦️'];
    if (codigo === 85 || codigo === 86) return ['Neve', '🌨️'];
    if (codigo >= 95) return ['Tempestade', '⛈️'];
    return ['Tempo indefinido', '🌡️'];
}

// Um comentário com a cara do Godobertho
function comentario(atual, hoje) {
    const t = atual.temperature_2m;
    const chuva = hoje.precipitation_probability_max;
    if (atual.weather_code >= 95) return '⚡ Tempestade! Tira o celular da tomada e fica em casa.';
    if (chuva >= 70) return '☂️ Leva guarda-chuva, senão vai virar figurinha molhada.';
    if (t >= 35) return '🥵 Calor do capeta. Bebe água!';
    if (t >= 30) return '😎 Dia de praia (ou de ventilador na cara).';
    if (t <= 10) return '🥶 Frio de lascar, tira o casaco do armário.';
    if (t <= 16) return '🧥 Tá friozinho, leva um casaco.';
    if (chuva >= 40) return '🌂 Pode chover, melhor levar guarda-chuva por garantia.';
    return '😌 Tempo de boa.';
}

// ---------- Busca a cidade ----------
// Devolve { cidade, outrosEstados } ou null. "outrosEstados" = siglas de outros estados com uma cidade de mesmo nome.
async function acharCidade(nome, estado) {
    const buscar = async (pais) => {
        const url = 'https://geocoding-api.open-meteo.com/v1/search?count=20&language=pt&format=json'
            + `&name=${encodeURIComponent(nome)}${pais ? `&countryCode=${pais}` : ''}`;
        const resposta = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!resposta.ok) throw new Error(`geocoding ${resposta.status}`);
        return (await resposta.json()).results || [];
    };
    // Prefere o nome exato ("Recife" e não "Recife do Sul"), a mais populosa primeiro
    const melhores = (lista) => {
        const exatos = lista.filter((r) => simples(r.name) === simples(nome));
        return (exatos.length ? exatos : lista).sort((a, b) => (b.population || 0) - (a.population || 0));
    };

    // Procura no Brasil e no mundo
    const [doBrasil, doMundo] = await Promise.all([buscar('BR'), estado ? Promise.resolve([]) : buscar('')]);
    let opcoes = melhores(doBrasil);

    if (estado) {
        const doEstado = opcoes.filter((r) => simples(r.admin1) === simples(estado));
        if (doEstado.length === 0) return opcoes.length ? { naoAchouNoEstado: true } : null;
        return { cidade: doEstado[0], outrosEstados: [] };
    }

    // Cidade gigante lá fora ganha de cidadezinha brasileira com o mesmo nome
    // ("Paris" = França, não Paris do Piauí). Senão, fica a do Brasil.
    const mundo = melhores(doMundo)[0];
    const brasil = opcoes[0];
    if (mundo && mundo.country_code !== 'BR' && (!brasil || (mundo.population || 0) > 20 * (brasil.population || 1))) {
        return { cidade: mundo, outrosEstados: [] };
    }
    if (!brasil) return mundo ? { cidade: mundo, outrosEstados: [] } : null;

    // Outros estados que têm uma cidade com esse nome (pra dica no final).
    // Se a principal é bem maior que as outras (ex.: São Paulo capital), nem mostra a dica.
    const mesmoNome = opcoes.slice(1).filter((r) => simples(r.name) === simples(brasil.name));
    const segunda = mesmoNome[0];
    if (segunda && (brasil.population || 0) > 5 * (segunda.population || 1)) return { cidade: brasil, outrosEstados: [] };
    const outrosEstados = [...new Set(mesmoNome
        .map((r) => SIGLA_DO_ESTADO[r.admin1])
        .filter((s) => s && s !== SIGLA_DO_ESTADO[brasil.admin1]))];
    return { cidade: brasil, outrosEstados };
}

// Lê "Recife PE", "Recife, PE", "Recife - Pernambuco", "São Paulo SP"
function lerPedido(texto) {
    let resto = texto.trim();
    let estado = null;
    // Sigla no final: "Recife PE" / "Recife, PE" / "Recife-PE"
    const sigla = resto.match(/^(.*?)[\s,/-]+([A-Za-z]{2})$/);
    if (sigla && ESTADOS[sigla[2].toUpperCase()]) {
        resto = sigla[1];
        estado = ESTADOS[sigla[2].toUpperCase()];
    } else {
        // Nome do estado depois de vírgula ou hífen: "Recife, Pernambuco"
        const partes = resto.split(/\s*[,-]\s*/);
        if (partes.length > 1) {
            const ultimo = partes[partes.length - 1];
            const achado = Object.values(ESTADOS).find((e) => simples(e) === simples(ultimo));
            if (achado) {
                estado = achado;
                resto = partes.slice(0, -1).join(' ');
            }
        }
    }
    return { cidade: resto.replace(/[,-]+$/, '').trim(), estado };
}

// ---------- Previsão ----------
async function previsao(cidade) {
    const url = 'https://api.open-meteo.com/v1/forecast'
        + `?latitude=${cidade.latitude}&longitude=${cidade.longitude}`
        + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day'
        + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
        + `&timezone=${encodeURIComponent(cidade.timezone || 'America/Sao_Paulo')}&forecast_days=3`;
    const resposta = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!resposta.ok) throw new Error(`forecast ${resposta.status}`);
    return resposta.json();
}

function montarMensagem(cidade, dados, outrosEstados = []) {
    const atual = dados.current;
    const dia = dados.daily;
    const hoje = {
        precipitation_probability_max: dia.precipitation_probability_max[0] ?? 0,
    };
    const [descricao, emoji] = descreverTempo(atual.weather_code, atual.is_day === 1);
    const sigla = SIGLA_DO_ESTADO[cidade.admin1];
    const lugar = cidade.country_code === 'BR'
        ? `${cidade.name} - ${sigla || cidade.admin1 || ''}`
        : `${cidade.name}, ${cidade.country || ''}`;
    const r = (n) => Math.round(n);

    const linhasDias = ['Hoje', 'Amanhã', 'Depois de amanhã'].map((nome, i) => {
        const [, emojiDia] = descreverTempo(dia.weather_code[i]);
        return `${emojiDia} *${nome}:* ${r(dia.temperature_2m_min[i])}° a ${r(dia.temperature_2m_max[i])}° · 💧 ${dia.precipitation_probability_max[i] ?? 0}% de chuva`;
    });

    let texto =
        `${emoji} *Clima em ${lugar}*\n\n` +
        `🌡️ *${r(atual.temperature_2m)}°C* agora (sensação de ${r(atual.apparent_temperature)}°C)\n` +
        `${descricao} · 💦 umidade ${r(atual.relative_humidity_2m)}% · 💨 vento ${r(atual.wind_speed_10m)} km/h\n\n` +
        linhasDias.join('\n') +
        `\n\n${comentario(atual, hoje)}`;
    if (outrosEstados.length) {
        const lista = outrosEstados.slice(0, 5).join(', ');
        texto += `\n\n_Também tem ${cidade.name} em: ${lista}. Pra escolher: *!clima ${cidade.name} ${outrosEstados[0]}*_`;
    }
    return texto;
}

// ---------- Comando ----------
const cidadesSalvas = lerDados('clima', {}); // pessoa → { nome, estado }

// Devolve true se a mensagem era o !clima
async function clima(msg) {
    const texto = (msg.body || '').trim();
    const [comando, ...resto] = texto.split(/\s+/);
    if (!['!clima', '!tempo', '!previsao', '!previsão'].includes((comando || '').toLowerCase())) return false;
    if (!podeResponder(msg.from)) return true;

    const pessoa = idDe(msg.author) || idDe(msg.from);
    let pedido = lerPedido(resto.join(' '));

    if (!pedido.cidade) {
        // Sem cidade: usa a última que a pessoa pediu
        if (!cidadesSalvas[pessoa]) {
            await msg.reply('🌤️ Use assim: *!clima Recife* ou *!clima Recife PE*\n_(depois é só mandar *!clima* que eu lembro da sua cidade)_').catch(() => {});
            return true;
        }
        pedido = { cidade: cidadesSalvas[pessoa].nome, estado: cidadesSalvas[pessoa].estado };
    }
    if (pedido.cidade.length > 60) {
        await msg.reply('🌤️ Nome de cidade muito grande!').catch(() => {});
        return true;
    }

    try {
        const achado = await acharCidade(pedido.cidade, pedido.estado);
        if (!achado) {
            await msg.reply(`🔎 Não achei nenhuma cidade chamada *${pedido.cidade}*. Confere o nome?`).catch(() => {});
            return true;
        }
        if (achado.naoAchouNoEstado) {
            await msg.reply(`🔎 Não achei *${pedido.cidade}* em *${pedido.estado}*. Tenta sem o estado: *!clima ${pedido.cidade}*`).catch(() => {});
            return true;
        }
        const dados = await previsao(achado.cidade);
        await msg.reply(montarMensagem(achado.cidade, dados, achado.outrosEstados));

        // Guarda a cidade da pessoa pra próxima vez
        cidadesSalvas[pessoa] = { nome: achado.cidade.name, estado: achado.cidade.admin1 || null };
        salvarDados('clima', cidadesSalvas);
        console.log(`🌤️ Clima de ${achado.cidade.name} enviado para ${msg.from}`);
    } catch (erro) {
        console.error(`❌ Erro no !clima: ${erro.message || erro}`);
        await msg.reply('😵 Não consegui ver o clima agora. Tenta de novo daqui a pouco.').catch(() => {});
    }
    return true;
}

module.exports = { clima, lerPedido, acharCidade, previsao, montarMensagem };
