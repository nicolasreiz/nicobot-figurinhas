// ============================================================
//  Calculadora de Cálculo  (!calc)  — TEMPORÁRIO
//
//  Exemplos:
//    !calc lim sen(x)/x x->0
//    !calc lim (x^2-1)/(x-1) x->1
//    !calc lim 1/x x->0+            (só pela direita; 0- = pela esquerda)
//    !calc lim (1+1/x)^x x->inf
//    !calc derivada x^3*sen(x)
//    !calc derivada segunda x^4
//    !calc integral x*e^x
//    !calc integral x^2 de 0 a 3
//    !calc x^2-5x+6=0
//
//  É GRÁTIS: usa a biblioteca "nerdamer", que faz a conta aqui no
//  computador mesmo (não usa internet nem IA). Mostra os passos
//  principais (substituição, 0/0, L'Hôpital, F(b) - F(a)...).
//
//  Cuidados:
//  - A conta roda numa "thread" separada com tempo limite, assim uma
//    integral impossível não trava o bot.
//  - A biblioteca às vezes erra limites (ex.: |x|/x em 0). Por isso o bot
//    sempre confere com números perto do ponto e avisa se não bater.
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "CALCULO" no index.js (e rode "npm uninstall nerdamer").
// ============================================================

const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const SEGUNDOS_LIMITE = 8;

// ------------------------------------------------------------
//  PARTE 1: roda no bot (manda a conta pra thread e espera)
// ------------------------------------------------------------
if (isMainThread) {
    const AJUDA =
        '🧮 *CALCULADORA* (grátis, sem IA)\n\n' +
        '*Limite*\n' +
        '• !calc lim sen(x)/x x->0\n' +
        '• !calc lim 1/x x->0+  _(0+ direita, 0- esquerda)_\n' +
        '• !calc lim (1+1/x)^x x->inf\n\n' +
        '*Derivada*\n' +
        '• !calc derivada x^3*sen(x)\n' +
        '• !calc derivada segunda x^4\n\n' +
        '*Integral*\n' +
        '• !calc integral x*e^x\n' +
        '• !calc integral x^2 de 0 a 3\n\n' +
        '*Equação*\n' +
        '• !calc x^2-5x+6=0\n\n' +
        '_Use ^ pra potência, * pra multiplicar, sqrt() pra raiz, ln() e log() (base 10), pi e e._';

    const ultimoUso = new Map();

    function calcular(texto) {
        return new Promise((resolve) => {
            const worker = new Worker(__filename, { workerData: texto });
            const timer = setTimeout(() => {
                worker.terminate();
                resolve('⏱️ Essa conta é pesada demais pra mim (passou de ' + SEGUNDOS_LIMITE + ' s). Tenta simplificar.');
            }, SEGUNDOS_LIMITE * 1000);
            worker.once('message', (r) => { clearTimeout(timer); worker.terminate(); resolve(r); });
            worker.once('error', (e) => { clearTimeout(timer); resolve('❌ Não entendi a conta: ' + String(e.message || e).slice(0, 120)); });
        });
    }

    async function comandoCalc(msg, texto) {
        if (!texto.trim()) return msg.reply(AJUDA).catch(() => {});
        const agora = Date.now();
        if (agora - (ultimoUso.get(msg.from) || 0) < 3000) return; // anti-flood
        ultimoUso.set(msg.from, agora);
        const resposta = await calcular(texto.slice(0, 300));
        return msg.reply(resposta).catch(() => {});
    }

    module.exports = { comandoCalc, calcular };
    return;
}

// ------------------------------------------------------------
//  PARTE 2: roda na thread separada (faz a conta de verdade)
// ------------------------------------------------------------
const nerdamer = require('nerdamer');

// ---------- Traduz o jeito que a gente escreve pro jeito da biblioteca ----------
function traduzir(expr) {
    return expr
        .replace(/[−–]/g, '-')
        .replace(/[×·]/g, '*').replace(/÷/g, '/')
        .replace(/²/g, '^2').replace(/³/g, '^3')
        .replace(/π/g, 'pi')
        .replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([a-z0-9]+)/g, 'sqrt($1)')
        .replace(/\braiz\s*\(/g, 'sqrt(')
        .replace(/\bsen\s*\(/g, 'sin(').replace(/\btg\s*\(/g, 'tan(').replace(/\bcotg\s*\(/g, 'cot(')
        .replace(/\barc(sin|sen|cos|tan|tg)\s*\(/g, (_, f) => 'a' + ({ sen: 'sin', tg: 'tan' }[f] || f) + '(')
        .replace(/\blog\s*\(/g, 'log10(')            // log no Brasil = base 10
        .replace(/\bln\s*\(/g, 'log(')               // ln = natural (na biblioteca é "log")
        .replace(/(∞|\binfinito\b|\binf\b)/g, 'Infinity')
        .replace(/\s+/g, '');
}

// ---------- Deixa a resposta bonita pro WhatsApp ----------
function bonito(texto) {
    return String(texto)
        .replace(/\blog10\(/g, 'log(').replace(/\blog\(/g, 'ln(')
        .replace(/\ba(sin|cos|tan)\(/g, 'arc$1(')
        .replace(/\bsin\(/g, 'sen(').replace(/\btan\(/g, 'tg(')
        .replace(/\bInf(inity)?\b/g, '∞')
        .replace(/\(1\/2\)\*/g, '½·')
        .replace(/(^|[^\^\d.])(\d+)\*([a-z(])/g, '$1$2$3')   // 3*x → 3x (mas x^3*sen fica x^3·sen)
        .replace(/\*\(\(([^()]*(?:\([^()]*\))*[^()]*)\)\^-(\d+)\)$/, ' / ($1)^$2')
        .replace(/\b([a-z])\^-1\b/g, '1/$1')
        .replace(/\*/g, '·')
        .replace(/\+-/g, '-')
        .replace(/\^\(1\/2\)/g, '^½');
}

// Texto da biblioteca → número ("1/4" → 0.25, "Infinity" → Infinity)
function paraNumero(r) {
    r = String(r).trim();
    if (/^-?Inf/i.test(r)) return r.startsWith('-') ? -Infinity : Infinity;
    const f = r.match(/^(-?[\d.]+)\/([\d.]+)$/);
    const v = f ? Number(f[1]) / Number(f[2]) : Number(r);
    return Number.isFinite(v) ? v : NaN;
}

// Valor numérico (ou NaN)
function numero(expr, x, valor) {
    try {
        return paraNumero(nerdamer(expr, { [x]: String(valor) }).evaluate().text('decimals'));
    } catch {
        return NaN;
    }
}

function texto(simb) { return bonito(nerdamer(simb).toString()); }
function decimal(simb) {
    try {
        const v = paraNumero(nerdamer(simb).evaluate().text('decimals'));
        return Number.isFinite(v) ? v : null;
    } catch { return null; }
}
function comDecimal(simb) {
    const t = texto(simb);
    const d = decimal(simb);
    if (d === null || String(d) === t || !/[a-zπ√½/]/i.test(t)) return t;
    return `${t}  _(≈ ${Number(d.toPrecision(6))})_`;
}

// Acha a variável: x se tiver; senão a primeira letra sozinha (t, y...)
function variavelDe(expr) {
    if (/(^|[^a-z])x([^a-z]|$)/.test(expr)) return 'x';
    const m = expr.match(/(?:^|[^a-z])([a-df-z])(?=[^a-z(]|$)/);
    return m ? m[1] : 'x';
}

// Divide "A/B" no nível de fora (fora dos parênteses). Devolve [A, B] ou null.
function separarFracao(expr) {
    let nivel = 0;
    let ultima = -1;
    for (let i = 0; i < expr.length; i++) {
        const c = expr[i];
        if (c === '(') nivel++;
        else if (c === ')') nivel--;
        else if (c === '/' && nivel === 0) {
            if (ultima >= 0) return null; // mais de uma barra: deixa pra lá
            ultima = i;
        } else if ((c === '+' || c === '-') && nivel === 0 && i > 0) return null; // "a/b + c" não é uma fração só
    }
    if (ultima < 0) return null;
    const tira = (s) => (s.startsWith('(') && s.endsWith(')') && fechaNoFim(s) ? s.slice(1, -1) : s);
    return [tira(expr.slice(0, ultima)), tira(expr.slice(ultima + 1))];
}
function fechaNoFim(s) {
    let nivel = 0;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '(') nivel++;
        else if (s[i] === ')') { nivel--; if (nivel === 0 && i < s.length - 1) return false; }
    }
    return true;
}

const zero = (v) => Number.isFinite(v) && Math.abs(v) < 1e-12;
const infinito = (v) => v === Infinity || v === -Infinity || (Number.isFinite(v) && Math.abs(v) > 1e12);
const valorTexto = (v) => (v === Infinity ? '∞' : v === -Infinity ? '-∞' : String(Number(v.toPrecision(8))));
const naoAvaliou = (r) => /limit|integrate|diff\(/.test(r);

// ---------- LIMITE ----------
function limite(entrada) {
    const m = entrada.match(/([a-z])->(-?[^,]+?)(\+|-)?$/) || entrada.match(/^([a-z])->(-?[a-z0-9.]+|-?Infinity|-?pi)(\+|-)?/);
    if (!m) return '🧮 Faltou dizer pra onde vai. Ex.: *!calc lim sen(x)/x x->0*';
    const [trecho, x, alvo, lado] = m;
    const expr = entrada.replace(trecho, '').replace(/^,|,$/g, '');
    if (!expr) return '🧮 Faltou a função. Ex.: *!calc lim sen(x)/x x->0*';

    const linhas = [`🧮 *Limite*  ${bonito(expr)}  quando ${x} → ${bonito(alvo)}${lado || ''}`, ''];
    let depoisDoPrimeiro = null;
    const noInfinito = /Infinity/.test(alvo);
    const a = noInfinito ? (alvo.startsWith('-') ? -Infinity : Infinity) : decimal(alvo);
    if (a === null) return '🧮 Não entendi o ponto do limite.';

    const lim = (dir) => nerdamer(`limit(${expr},${x},${alvo}${dir ? ',' + dir : ''})`).toString();
    let passo = 1;
    const p = (t) => linhas.push(`${['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'][passo++ - 1] || '▪️'} ${t}`);

    // Passo: substituir direto
    if (!noInfinito) {
        const direto = numero(expr, x, a);
        const fr = separarFracao(expr);
        if (Number.isFinite(direto)) {
            p(`Substituindo ${x} = ${bonito(alvo)}: dá *${valorTexto(direto)}* (a função é contínua aí)`);
        } else if (fr) {
            const [cima, baixo] = fr;
            const vc = numero(cima, x, a);
            const vb = numero(baixo, x, a);
            if (zero(vc) && zero(vb)) {
                p(`Substituindo ${x} = ${bonito(alvo)}: dá *0/0* → indeterminação, precisa de outro jeito`);
                depoisDoPrimeiro = linhas.length;
                try {
                    const dc = nerdamer(`diff(${cima},${x})`).toString();
                    const db = nerdamer(`diff(${baixo},${x})`).toString();
                    p(`L'Hôpital: deriva em cima e embaixo → (${bonito(dc)}) / (${bonito(db)})`);
                    const v2 = numero(`(${dc})/(${db})`, x, a);
                    if (Number.isFinite(v2)) p(`Substituindo de novo: dá *${valorTexto(v2)}*`);
                    else p('Ainda indeterminado: aplicaria L\'Hôpital de novo (ou simplificar antes)');
                } catch { /* sem L'Hôpital */ }
            } else if (zero(vb) && Number.isFinite(vc)) {
                p(`Substituindo ${x} = ${bonito(alvo)}: dá *${valorTexto(vc)}/0* → o limite vai pra ±∞ (olhar o sinal de cada lado)`);
            }
        }
    } else {
        const fr = separarFracao(expr);
        if (fr) p(`${x} → ${bonito(alvo)}: compara quem cresce mais rápido, em cima (${bonito(fr[0])}) ou embaixo (${bonito(fr[1])})`);
    }

    // Resultado: se pediu um lado só, faz só ele. Senão confere os dois lados.
    let resposta;
    if (lado) {
        resposta = lim(lado === '+' ? 'right' : 'left');
    } else if (noInfinito) {
        resposta = lim();
    } else {
        const esq = lim('left');
        const dir = lim('right');
        if (!naoAvaliou(esq) && !naoAvaliou(dir) && nerdamer(`(${esq})-(${dir})`).toString() !== '0' && esq !== dir) {
            if (depoisDoPrimeiro !== null) { linhas.length = depoisDoPrimeiro; passo = 2; }
            p(`Pela esquerda (${x}→${bonito(alvo)}⁻) dá *${bonito(esq)}*, pela direita (${x}→${bonito(alvo)}⁺) dá *${bonito(dir)}*`);
            linhas.push('', '❌ *O limite NÃO EXISTE* (os limites laterais são diferentes)');
            return linhas.join('\n');
        }
        resposta = naoAvaliou(esq) ? lim() : esq;
    }
    if (naoAvaliou(resposta)) {
        linhas.push('', '🤔 Não consegui calcular esse limite (talvez ele não exista, tipo sen(1/x) em 0, que fica oscilando).');
        return linhas.join('\n');
    }

    // Conferência com números perto do ponto
    const L = decimal(resposta) ?? (/^-Inf/.test(resposta) ? -Infinity : /^Inf/.test(resposta) ? Infinity : null);
    const testes = noInfinito
        ? [a > 0 ? 1e6 : -1e6]
        : lado === '+' ? [a + 1e-6] : lado === '-' ? [a - 1e-6] : [a - 1e-6, a + 1e-6];
    let confere = true;
    if (L !== null) {
        for (const t of testes) {
            const v = numero(expr, x, t);
            if (!Number.isFinite(v) && !infinito(v)) continue;
            if (infinito(L)) { if (!(Math.abs(v) > 1e3 && Math.sign(v) === Math.sign(L))) confere = false; }
            else if (Math.abs(v - L) > 1e-2 * Math.max(1, Math.abs(L))) confere = false;
        }
    }
    linhas.push('', `✅ *Resposta: ${comDecimal(resposta)}*`);
    if (!confere) linhas.push('⚠️ _Conferi com números perto do ponto e não bateu. Desconfia dessa resposta e confere no caderno!_');
    return linhas.join('\n');
}

// ---------- DERIVADA ----------
function derivada(entrada, ordem) {
    const expr = entrada.replace(/^de/, '');
    if (!expr) return '🧮 Faltou a função. Ex.: *!calc derivada x^3*sen(x)*';
    const x = variavelDe(expr);
    const linhas = [`🧮 *Derivada${ordem > 1 ? ` de ordem ${ordem}` : ''}* de ${bonito(expr)} (em ${x})`, ''];

    // Dica da regra (olhando o "formato" da função por fora)
    const fr = separarFracao(expr);
    let nivel = 0;
    let produto = false;
    let soma = false;
    for (let i = 0; i < expr.length; i++) {
        const c = expr[i];
        if (c === '(') nivel++;
        else if (c === ')') nivel--;
        else if (nivel === 0 && c === '*') produto = true;
        else if (nivel === 0 && (c === '+' || c === '-') && i > 0) soma = true;
    }
    const regras = [];
    if (soma) regras.push('deriva cada parte da soma separado');
    if (fr && !soma && new RegExp(x).test(fr[1])) regras.push('*regra do quociente*: (f/g)\' = (f\'·g − f·g\') / g²');
    if (produto && !soma && !fr) regras.push('*regra do produto*: (f·g)\' = f\'·g + f·g\'');
    if (/(sin|cos|tan|log|log10|sqrt|e\^|\)\^)\(?[^)]*[a-z0-9]*[*+\-^/][^)]*\)?/.test(expr) || /\)\^/.test(expr)) regras.push('*regra da cadeia*: deriva a de fora e multiplica pela derivada de dentro');
    if (regras.length) linhas.push('📌 ' + regras.join('\n📌 '), '');

    let atual = expr;
    for (let i = 1; i <= ordem; i++) {
        atual = nerdamer(`diff(${atual},${x})`).toString();
        if (ordem > 1) linhas.push(`${i}ª derivada: ${bonito(atual)}`);
    }
    let simples = atual;
    try { simples = nerdamer(`simplify(${atual})`).toString(); } catch { /* deixa como está */ }
    const final = simples.length < atual.length ? simples : atual;
    linhas.push(`✅ *Resposta: ${bonito(final)}*`);
    return linhas.join('\n');
}

// ---------- INTEGRAL ----------
function integral(entrada) {
    let expr = entrada.replace(/^de/, '').replace(/d([a-z])$/, '');
    let a = null;
    let b = null;
    const lim = expr.match(/de(-?[^a]+?)(?:a|até|ate)(-?.+)$/);
    if (lim) {
        [a, b] = [lim[1], lim[2]];
        expr = expr.slice(0, lim.index);
    }
    if (!expr) return '🧮 Faltou a função. Ex.: *!calc integral x^2 de 0 a 3*';
    const x = variavelDe(expr);
    const F = nerdamer(`integrate(${expr},${x})`).toString();
    if (naoAvaliou(F)) {
        return `🧮 *Integral* de ${bonito(expr)}\n\n🤔 Não consegui achar a primitiva dessa (algumas, tipo e^(x²), nem têm fórmula com funções comuns).` +
            (a !== null ? `\n${valorNumerico(expr, x, a, b)}` : '');
    }

    // Confere: derivando F tem que voltar na função (testa em alguns pontos)
    let confere = true;
    for (const t of [0.37, 1.3, 2.1]) {
        const v1 = numero(`diff(${F},${x})`, x, t);
        const v2 = numero(expr, x, t);
        if (Number.isFinite(v1) && Number.isFinite(v2) && Math.abs(v1 - v2) > 1e-6 * Math.max(1, Math.abs(v2))) confere = false;
    }

    const linhas = [`🧮 *Integral* de ${bonito(expr)} d${x}${a !== null ? ` de ${bonito(a)} a ${bonito(b)}` : ''}`, ''];
    linhas.push(`1️⃣ Primitiva: F(${x}) = ${bonito(F)}`);
    if (a === null) {
        linhas.push('', `✅ *Resposta: ${bonito(F)} + C*`);
    } else {
        const Fb = nerdamer(F, { [x]: b }).toString();
        const Fa = nerdamer(F, { [x]: a }).toString();
        linhas.push(`2️⃣ Teorema Fundamental: F(${bonito(b)}) − F(${bonito(a)}) = (${bonito(Fb)}) − (${bonito(Fa)})`);
        const res = nerdamer(`(${Fb})-(${Fa})`).toString();
        linhas.push('', `✅ *Resposta: ${comDecimal(res)}*`);
        // Confere com a conta numérica (área aproximada)
        const aprox = simpson(expr, x, decimal(a), decimal(b));
        const exato = decimal(res);
        if (aprox !== null && exato !== null && Math.abs(aprox - exato) > 1e-3 * Math.max(1, Math.abs(exato))) confere = false;
    }
    if (!confere) linhas.push('⚠️ _Conferi a conta e não bateu. Desconfia dessa resposta e confere no caderno!_');
    return linhas.join('\n');
}

// Área aproximada (regra de Simpson) pra conferir integrais definidas
function simpson(expr, x, a, b, n = 400) {
    if (a === null || b === null) return null;
    const h = (b - a) / n;
    let soma = 0;
    for (let i = 0; i <= n; i++) {
        const v = numero(expr, x, a + i * h);
        if (!Number.isFinite(v)) return null;
        soma += v * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2);
    }
    return (soma * h) / 3;
}
function valorNumerico(expr, x, a, b) {
    const v = simpson(expr, x, decimal(a), decimal(b));
    return v === null ? '' : `Mas o valor aproximado de ${bonito(a)} a ${bonito(b)} é *≈ ${Number(v.toPrecision(6))}*`;
}

// ---------- EQUAÇÃO ----------
function equacao(entrada) {
    const [esq, dir] = entrada.split('=');
    const x = variavelDe(esq + (dir || ''));
    const raizes = nerdamer(`solve((${esq})-(${dir || 0}),${x})`).toString().replace(/^\[|\]$|^\{|\}$/g, '');
    const linhas = [`🧮 *Equação* ${bonito(esq)} = ${bonito(dir || '0')}`, ''];
    if (!raizes) linhas.push('🤔 Não achei solução (talvez não tenha solução real).');
    else {
        const lista = raizes.split(',').map((r) => `${x} = ${comDecimal(r)}`);
        const complexas = raizes.split(',').every((r) => /(^|[^a-z])i([^a-z]|$)/.test(r));
        linhas.push(`✅ *Resposta:*\n${lista.join('\n')}`);
        if (complexas) linhas.push('_(não tem raiz real: essas são complexas, com i = √-1)_');
    }
    return linhas.join('\n');
}

// ---------- Escolhe o que fazer pela primeira palavra ----------
function resolver(textoOriginal) {
    const texto = textoOriginal.toLowerCase().replace(/→/g, '->').replace(/∫/g, 'integral ').trim();
    const m = texto.match(/^(\S+)(?:\s+(segunda|terceira|2ª?|3ª?)(?=\s))?\s*(.*)$/);
    const palavra = m[1];
    const resto = traduzir(m[3] || '');
    if (/^(lim|limite)$/.test(palavra)) return limite(resto);
    if (/^(d\/dx|deriva(da|r)?|derive|deriv)$/.test(palavra)) {
        const ordem = { segunda: 2, 2: 2, '2ª': 2, terceira: 3, 3: 3, '3ª': 3 }[m[2]] || 1;
        return derivada(resto, ordem);
    }
    if (/^(integral|integre|integrar|int)$/.test(palavra)) return integral(traduzir((m[2] ? m[2] + ' ' : '') + m[3]));
    if (/^(resolver|resolva|raizes|raízes)$/.test(palavra)) return equacao(traduzir((m[2] || '') + m[3]));
    const tudo = traduzir(texto);
    if (tudo.includes('=')) return equacao(tudo);
    return `🧮 ${bonito(tudo)} = *${comDecimal(nerdamer(`simplify(${tudo})`).toString())}*`;
}

try {
    parentPort.postMessage(resolver(workerData).replace(/\n{3,}/g, '\n\n'));
} catch (erro) {
    parentPort.postMessage('❌ Não entendi a conta. Confere se os parênteses estão certos e usa * pra multiplicar.\nManda *!calc* sozinho pra ver exemplos.');
}
