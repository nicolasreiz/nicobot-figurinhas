// ============================================================
//  Prepara o Chrome na hospedagem (rode UMA vez no servidor)
//
//  Hospedagens de bot (tipo Pterodactyl) não deixam instalar programas, e o Chrome
//  precisa de umas bibliotecas do sistema que não vêm na imagem. Este script baixa
//  essas bibliotecas do site oficial do Debian (deb.debian.org), extrai na pasta
//  "sistema/" e no fim roda o diagnóstico pra ver se o Chrome abriu.
//  O iniciar.js aponta o Chrome pra essa pasta sozinho, toda vez que o bot liga.
//
//  No painel: Argumentos adicionais = preparar-chrome.js → Iniciar → ver o Console.
// ============================================================
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const PASTA = path.join(__dirname, 'sistema');
const ESPELHO = 'https://deb.debian.org/debian';
const DISTRO = 'bookworm'; // Debian 12, o mesmo do servidor

// Bibliotecas que o Chrome usa (as que já existirem no servidor são puladas)
const QUERO = [
    'libatk1.0-0', 'libatk-bridge2.0-0', 'libatspi2.0-0', 'libcups2', 'libxcomposite1', 'libxdamage1',
    'libxrandr2', 'libxfixes3', 'libxext6', 'libxkbcommon0', 'libgbm1', 'libdrm2', 'libasound2',
    'libpango-1.0-0', 'libcairo2', 'libnss3', 'libnspr4', 'libdbus-1-3', 'libx11-6', 'libx11-xcb1',
    'libxcb1', 'libxshmfence1', 'libglib2.0-0', 'libexpat1', 'libfontconfig1', 'libxi6', 'libxtst6',
    'libxrender1', 'libxss1', 'libwayland-client0', 'libudev1',
];
// Pacotes de sistema que nunca precisam vir (base do Debian / não fazem diferença pro Chrome)
const PULAR = new Set(['libc6', 'libgcc-s1', 'libstdc++6', 'debconf', 'dpkg', 'perl-base', 'adduser', 'lsb-base', 'sensible-utils', 'init-system-helpers']);

async function baixar(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
    return Buffer.from(await r.arrayBuffer());
}

// Lê o índice de pacotes do Debian: nome → { arquivo, depende, fornece }
function lerIndice(texto) {
    const pacotes = new Map();
    const fornecidos = new Map();
    for (const bloco of texto.split(/\n\n+/)) {
        const campo = (nome) => (bloco.match(new RegExp(`^${nome}: (.*)$`, 'm')) || [])[1] || '';
        const nome = campo('Package');
        if (!nome) continue;
        const info = { arquivo: campo('Filename'), depende: [campo('Pre-Depends'), campo('Depends')].filter(Boolean).join(', ') };
        pacotes.set(nome, info);
        for (const f of campo('Provides').split(',').map((x) => x.trim().split(/\s/)[0]).filter(Boolean)) if (!fornecidos.has(f)) fornecidos.set(f, nome);
    }
    return { pacotes, fornecidos };
}

// O que já está instalado no servidor (lido do registro do próprio Debian)
function instalados() {
    try {
        const status = fs.readFileSync('/var/lib/dpkg/status', 'utf8');
        const lista = new Set();
        for (const bloco of status.split(/\n\n+/)) {
            const nome = (bloco.match(/^Package: (.*)$/m) || [])[1];
            if (nome && /^Status: .* installed$/m.test(bloco)) lista.add(nome);
        }
        return lista;
    } catch { return new Set(); }
}

// Junta o que precisa baixar: as bibliotecas da lista + tudo que elas precisam, menos o que já tem
function resolver({ pacotes, fornecidos }, jaTem) {
    const baixar = new Set();
    const fila = [...QUERO];
    while (fila.length) {
        let nome = fila.shift();
        if (!pacotes.has(nome) && fornecidos.has(nome)) nome = fornecidos.get(nome);
        if (!pacotes.has(nome) || jaTem.has(nome) || PULAR.has(nome) || baixar.has(nome)) continue;
        baixar.add(nome);
        for (const parte of pacotes.get(nome).depende.split(',')) {
            const opcoes = parte.split('|').map((x) => x.trim().split(/[\s(:]/)[0]).filter(Boolean);
            if (!opcoes.length || opcoes.some((o) => jaTem.has(o) || baixar.has(o))) continue;
            fila.push(opcoes[0]);
        }
    }
    return [...baixar];
}

const pastasDeBibliotecas = () => [path.join(PASTA, 'usr/lib/x86_64-linux-gnu'), path.join(PASTA, 'lib/x86_64-linux-gnu')];

async function preparar() {
    console.log('\n========== PREPARANDO O CHROME ==========');
    console.log('📥 Baixando o índice de pacotes do Debian 12...');
    const indice = lerIndice(zlib.gunzipSync(await baixar(`${ESPELHO}/dists/${DISTRO}/main/binary-amd64/Packages.gz`)).toString('utf8'));
    const jaTem = instalados();
    console.log(`   ${indice.pacotes.size} pacotes no índice · ${jaTem.size} já instalados no servidor`);
    const lista = resolver(indice, jaTem);
    console.log(`📦 Vou baixar ${lista.length} pacote(s): ${lista.join(', ')}`);
    fs.mkdirSync(PASTA, { recursive: true });
    const tmp = path.join(PASTA, '.baixando');
    fs.mkdirSync(tmp, { recursive: true });
    let ok = 0;
    for (const nome of lista) {
        try {
            const deb = path.join(tmp, `${nome}.deb`);
            fs.writeFileSync(deb, await baixar(`${ESPELHO}/${indice.pacotes.get(nome).arquivo}`));
            execFileSync('dpkg-deb', ['-x', deb, PASTA]); // só EXTRAI os arquivos na pasta, não instala nada no sistema
            fs.unlinkSync(deb);
            ok++;
        } catch (e) {
            console.log(`   ⚠️ ${nome}: ${String(e.message).split('\n')[0]}`);
        }
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`✅ ${ok} de ${lista.length} pacotes extraídos em ${PASTA}`);

    // Aponta pra pasta nova e confere se ainda falta alguma biblioteca pro Chrome
    process.env.LD_LIBRARY_PATH = [...pastasDeBibliotecas(), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
    try {
        const chrome = require('puppeteer').executablePath();
        let faltando = '';
        try { faltando = execFileSync('sh', ['-c', `ldd "${chrome}" | grep "not found" || true`], { env: process.env }).toString().trim(); } catch { /* sem ldd */ }
        console.log(faltando ? `❌ Ainda faltam:\n   ${faltando.split('\n').join('\n   ')}` : '✅ Nenhuma biblioteca faltando pro Chrome!');
    } catch (e) {
        console.log(`⚠️ Não consegui conferir o Chrome: ${e.message}`);
    }
    console.log('=========================================\n');
}

// Baixa a versão Linux do yt-dlp (vídeos/músicas) e do Piper (voz dos áudios)
async function prepararProgramas() {
    console.log('========== PROGRAMAS EXTRAS ==========');
    try {
        const bin = path.join(PASTA, 'bin');
        fs.mkdirSync(bin, { recursive: true });
        const ytdlp = path.join(bin, 'yt-dlp');
        fs.writeFileSync(ytdlp, await baixar('https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux'));
        fs.chmodSync(ytdlp, 0o755);
        process.env.PATH = bin + ':' + process.env.PATH; // pro diagnóstico achar ele
        console.log('✅ yt-dlp: ' + execFileSync(ytdlp, ['--version']).toString().trim());
    } catch (e) {
        console.log(`⚠️ yt-dlp: ${String(e.message).split('\n')[0]}`);
    }
    try {
        const vozes = path.join(__dirname, 'vozes');
        fs.mkdirSync(vozes, { recursive: true });
        const tar = path.join(vozes, 'piper-linux.tar.gz');
        fs.writeFileSync(tar, await baixar('https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz'));
        execFileSync('tar', ['-xzf', tar, '-C', vozes]); // cria vozes/piper/piper (junto do piper.exe do Windows, se tiver)
        fs.unlinkSync(tar);
        fs.chmodSync(path.join(vozes, 'piper', 'piper'), 0o755);
        console.log('✅ Piper (voz) baixado em vozes/piper');
    } catch (e) {
        console.log(`⚠️ Piper: ${String(e.message).split('\n')[0]}`);
    }
    console.log('======================================\n');
}

preparar()
    .catch((e) => console.log(`❌ Deu erro preparando: ${e.message}`))
    .then(prepararProgramas)
    .catch((e) => console.log(`❌ Deu erro nos programas: ${e.message}`))
    .then(() => require('./diagnostico-servidor')); // no fim, roda o diagnóstico pra ver se o Chrome abre // no fim, roda o diagnóstico pra ver se o Chrome abre
