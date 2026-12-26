// ============================================================
//  Diagnóstico da hospedagem (rode UMA vez no servidor e copie o resultado)
//
//  No painel: coloque este arquivo como arquivo principal (ex.: "diagnostico-servidor.js")
//  e clique em Iniciar. Ele NÃO liga o bot e NÃO mexe no WhatsApp: só testa o que o
//  servidor tem (Chrome, FFmpeg, fontes, internet) e mostra no Console.
//  Depois volte o arquivo principal pra "index.js".
// ============================================================
const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');

const linha = (ok, texto) => console.log(`${ok ? '✅' : '❌'} ${texto}`);
const rodar = (cmd) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).toString().trim(); } catch { return ''; } };
const achar = (nome) => rodar(`which ${nome}`);

(async () => {
    console.log('\n========== DIAGNÓSTICO DO SERVIDOR ==========');
    console.log(`Sistema: ${os.platform()} ${os.release()} · Node ${process.version} · RAM livre ${Math.round(os.freemem() / 1e6)} MB de ${Math.round(os.totalmem() / 1e6)} MB · pasta ${process.cwd()}`);
    const distro = rodar('cat /etc/os-release | head -2');
    if (distro) console.log(distro.replace(/\n/g, ' · '));

    // Chrome do sistema
    const chromes = ['chromium-browser', 'chromium', 'google-chrome', 'google-chrome-stable'].map(achar).filter(Boolean);
    linha(chromes.length, `Chrome/Chromium do sistema: ${chromes[0] || 'não tem'}`);

    // Chrome que o próprio puppeteer baixa (precisa de bibliotecas do sistema pra abrir)
    let pup = null;
    try { pup = require('puppeteer'); } catch { /* sem puppeteer ainda */ }
    if (!pup) linha(false, 'puppeteer não instalado (rode o npm install antes)');
    for (const caminho of [chromes[0], pup && (() => { try { return pup.executablePath(); } catch { return null; } })()].filter(Boolean)) {
        if (!fs.existsSync(caminho)) { linha(false, `Chrome em ${caminho} não existe (download pulado?)`); continue; }
        try {
            const b = await pup.launch({ executablePath: caminho, headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] });
            const p = await b.newPage();
            await p.goto('https://web.whatsapp.com', { waitUntil: 'domcontentloaded', timeout: 30000 });
            linha(true, `Chrome ABRE e carregou o WhatsApp Web (${caminho})`);
            await b.close();
        } catch (e) {
            linha(false, `Chrome em ${caminho} NÃO abriu: ${String(e.message).split('\n').slice(0, 3).join(' | ')}`);
            const faltando = rodar(`ldd "${caminho}" | grep "not found"`);
            if (faltando) console.log('   Bibliotecas faltando:\n   ' + faltando.split('\n').slice(0, 12).join('\n   '));
        }
    }

    // FFmpeg (figurinhas)
    const ff = achar('ffmpeg');
    let ffStatic = null;
    try { ffStatic = require('ffmpeg-static'); } catch { /* sem pacote */ }
    linha(ff || ffStatic, `FFmpeg: ${ff || (ffStatic ? 'do pacote ffmpeg-static (' + ffStatic + ')' : 'não tem')}`);
    if (ffStatic && fs.existsSync(ffStatic)) linha(!!rodar(`"${ffStatic}" -version | head -1`), 'FFmpeg do pacote roda');

    // Outros programas
    linha(!!achar('python3'), `Python3 (pra baixar vídeos): ${achar('python3') || 'não tem'}`);
    linha(!!achar('yt-dlp'), `yt-dlp: ${achar('yt-dlp') || 'não tem'}`);
    const fontes = rodar('fc-list 2>/dev/null | wc -l');
    linha(Number(fontes) > 0 || fs.existsSync('/usr/share/fonts'), `Fontes do sistema: ${fontes || '0'} (o bot também tem as dele na pasta fontes/)`);

    // Internet
    for (const url of ['https://web.whatsapp.com', 'https://api.groq.com', 'https://raw.githubusercontent.com']) {
        try { const r = await fetch(url, { signal: AbortSignal.timeout(10000) }); linha(true, `Internet: ${url} (HTTP ${r.status})`); } catch (e) { linha(false, `Internet: ${url} (${e.message})`); }
    }
    console.log('=============================================\nCopie tudo acima e mande pro Claude.\n');
    process.exit(0);
})();
