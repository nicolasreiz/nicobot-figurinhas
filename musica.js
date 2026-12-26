// ============================================================
//  Indicação de música
//
//  !musica            → uma música pop internacional famosa
//  !musica funk       → uma música do gênero escolhido
//  !musica aleatoria  → gênero surpresa
//
//  O link abre o Spotify já pesquisando a música (o link "direto"
//  de cada faixa exigiria uma chave de desenvolvedor do Spotify).
//
//  Pode adicionar músicas à vontade: ['Artista', 'Nome da música'],
//
//  PELO WHATSAPP (só o dono, veja dono.js):
//    !addmusica latina Bad Bunny - DtMF   → adiciona no gênero
//    !addmusica latina <link de uma música do Spotify>
//    !addplaylist funk <link de uma playlist do Spotify> → adiciona todas
//    !tirarmusica  (respondendo uma indicação do bot) → tira da lista
//    !tirarmusica DtMF                    → tira pelo nome
//  As mudanças feitas pelo WhatsApp ficam em dados/musicas.json.
//
//  Para remover: apague este arquivo e as linhas marcadas com
//  "MÚSICA" no index.js.
// ============================================================

const { podeResponder, sortear, lerDados, salvarDados } = require('./util');
const { ehDono } = require('./dono');
const { consertarId } = require('./midia');

const COMANDOS = ['!musica', '!música', '!musicas', '!músicas'];
const GENERO_PADRAO = 'pop';

const GENEROS = {
    pop: {
        nome: '🌍 Pop internacional',
        musicas: [
            ['The Weeknd', 'Blinding Lights'], ['Dua Lipa', 'Levitating'], ['Harry Styles', 'As It Was'],
            ['Taylor Swift', 'Anti-Hero'], ['Taylor Swift', 'Shake It Off'], ['Billie Eilish', 'Birds of a Feather'],
            ['Sabrina Carpenter', 'Espresso'], ['Olivia Rodrigo', 'drivers license'], ['Ed Sheeran', 'Shape of You'],
            ['Mark Ronson, Bruno Mars', 'Uptown Funk'], ['Lady Gaga, Bruno Mars', 'Die With A Smile'], ['Miley Cyrus', 'Flowers'],
            ['Ariana Grande', '7 rings'], ['Chappell Roan', 'Good Luck, Babe!'], ['Charli xcx', '360'],
            ['Doja Cat', 'Say So'], ['Justin Bieber', 'Peaches'], ['Rihanna', 'Diamonds'],
            ['Katy Perry', 'Firework'], ['Lady Gaga', 'Bad Romance'],['Chappell Roan', 'My Kink is Karma'],
            // Indicações do Nico
            ['Sabrina Carpenter', 'Manchild'], ['Sabrina Carpenter', 'Nobody\'s Son'], ['Charli xcx', 'Claws'],
            ['Charli xcx', 'Camera'], ['Slayyyter', 'hey boyyy'], ['Adéla', 'Nicole Kidman'], ['Lady Gaga', 'Just Dance'],
            ['Olivia Rodrigo', 'maggots for brains'], ['Olivia Rodrigo', 'what\'s wrong with me'],
            ['Tate McRae', 'Housewife'], ['', 'Beauty and the Beast'],
        ],
    },
    funk: {
        nome: '🔊 Funk',
        musicas: [
            ['Anitta', 'Envolver'], ['Anitta', 'Show das Poderosas'], ['Anitta', 'Vai Malandra'],
            ['MC Kevinho', 'Olha a Explosão'], ['Pedro Sampaio', 'Galopa'], ['Ludmilla', 'Rainha da Favela'],
            ['MC Fioti', 'Bum Bum Tam Tam'], ['MC Livinho', 'Fazer Falta'],
            // Indicações do Nico (mandelão)
            ['Pedro Sampaio, Melody, MC Meno K', 'JETSKI'], ['', 'Daily de Homem'], ['', 'OnlyFans x Fogosa'],
            ['', 'Cai de Boca na Xt Molhada'],
            // Playlist Só Mandelão - Funk Mandelão 2026 (Spotify) - o 3º item é o código da música, para o link direto
            ['DJ KELVINHO DA ZS, Iraqui ZL', 'Sobe Na Moto Roubadona', '55X6DSZ3CEWeIQrVxMOR9h'],
            ['Mc Lysa, MC Neguinho ITR', 'Automotivo Vem Preparada', '37YvfFzPRGl51ocdJAlPYy'],
            ['Kaue Mc, WR Original', 'Pique Anos 80', '2cIvKoAOC7w5eltdvf9ZXP'],
            ['Jhow, MC Makauli', 'Tipo Insta do Buzeira', '2kap2PwtaXA1OeDBlNw5wZ'],
            ['DJ MARCÃO', 'FAMOSO IMÃ ,O PODEROSO (Tamborzão RJ)', '763zAul7TbYhGNOngYQ0cH'],
            ['Dj Clei, DJ LL', 'Submundo Bailão', '2Av6ghr9BqFzdnO9SXqjQT'],
            ['BK2P, MC Leona', 'LÁ LÁ LÁ LÁ LÁLÁLÁ EM MENOS DE DEZ SEGUNDOS', '57kR1FsptHTGZIIYu4gvmr'],
            ['DJ HM ZL, MC MAYAH', 'O Tbt Que Ele Quer', '5s4j3EtFF9P0f1KkqYzcT5'],
            ['DJ Biel Divulga, DJ Dozabri', 'Fica De Quatão', '7KTYk6K4TSK56iNecGe2R2'],
            ['DJ Arana, Mc Diguinho', 'Senta Olhando Pra Mim', '64dVFcA71XYsuqTYgIWzqf'],
            ['Jhow, Leejack', '2026', '0Ou9oOoAsOYULeemku9Cj9'],
            ['LUDMILLA, HITMAKER', 'Bi Festinha', '4TODvJGQ6l1HmtpgyPrGbl'],
            ['MC Dalemanha, DJ WG DO MIRIAMBI O PORRADEIRO', 'Prepara pra Mim Byd', '7pKWfHlOo9xIvztzwgGtU0'],
            ['DJ Zigão, MC Roger', 'Tô na Brasilia com o Zigão', '4l2Fyw7EYB5XjcKwqcwuHQ'],
            ['th4ys, DJ Caio Santos', 'CYPHER DA BOLHA 2', '3c49xG6l5s6D6Azb6Kui5b'],
            ['DJ LKS 067, Yuri Redicopa', 'Coração Grandão DanceHall', '511jBVbNO2FnzeLhIycEYY'],
            ['DJ Kennedy OBraboo, mc vuk vuk', 'Tudo pra Você Vs Pega no Cipo', '2Fg6VWdbHzsdjpudM0KoKu'],
            ['DJ YUZAK, MC BN', 'Montagem Sarra Sarra', '5YG4rxeltvw2KmOy0dW4z9'],
            ['Mc Neguinho do Morro, MC Donzela', 'BEBIDA DROGA E SEXO', '7FEn48e1p6CW7th59pyM2h'],
            ['Dj Tchouzen, Ygor Bueno', 'O BUENO É O CACIQUE x VAI TOMAR FLECHADA', '1dEfbx1cOjvPHl13hagEDV'],
            ['Dj Gustomares, MC Flavinho', 'Bandido problemático', '4bioqBfAE9nhxwecok2cYB'],
            ['MC Braz, MC Zaquin', 'Eu Catuquei', '74jsAF3net7epGv6R8gGvd'],
            ['DJ MALVADÃO ORIGINAL, DJ LZ 011', 'Mega Montagem Automotiva - Paredão do Alemão', '7veUZbWV8eVoRSWdA24OlV'],
            ['DJ ALEH DA CT, Iraqui ZL', 'Os D Da Tira 2', '5Zij8uetuj8nSaILFqLyQz'],
            ['DJ CZ, DJ Katrip', 'Construção de Amor', '5HE0pAUxO6poQvNVtCFd06'],
            ['Dj Chipoka, Mc Otávio da 9', 'Automotivo Ajoelha Cai de Boca', '586rzKlKumOzWf5bMwkHha'],
            ['Nakama, ΣP', 'DIA DELÍCIA', '094IjHeVUviN4aBnSXYsuj'],
            ['Dj Tchouzen, Mc Rodrigo do CN', 'Cada Vez Mais Gostosa', '6v6MmJlw7elqJUty23mvS4'],
            ['Dj Guuh, Mc Rodrigo do CN', 'VAI NO CHÃO BANDIDA', '5bPVaf87iW31GGfmk2yqsd'],
            ['Dj Aguilar, Dj Tchouzen', 'Deixa Eu Mandar Meu Passinho', '1uYHfa5rjM1oUpKgst7U8F'],
            ['PAPI, DJ Fefo', 'SE ACALMA GAROTA', '4IZqvdpPDqn5s4Z0P1B0zS'],
            ['THEUZZIN, 2L Motta', 'BOA NOITE (CHEGUEI)', '7gqB5ul2pZhMA80pX1orVZ'],
            ['DJVAVAT, Mc Morena', 'PUTARIA VS MELODIA', '125dO5HFcETgqhlwTHgV1o'],
            ['Mc Gimenes, MC BN', 'Salienciazinha', '5LHyeNTaqBd8yhj4s7TbmD'],
            ['ANARA', 'AUTOMOTIVO', '27OcOBMQx2Os1WVkKhGvVd'],
            ['Dj Hb Smith, WB', 'VOU TE BOTAR SEM DÓ', '5ESJz9DyyMy1M2a7vZVc8U'],
            ['Mc Delux, DJ Guih Da ZO', 'Chama o Coveiro', '2ErR4TJGUg3pRZZpUmWhiB'],
            ['DJ Biel Divulga, DJ Dozabri', 'Tipo Nino Vs Kabrinha', '1jxQFCC0ukN7AaUwXWK0N8'],
            ['DJ Douglinhas, DJ Miller Oficial', 'Puta É Só um Detalhe', '58g8XjpC5Yj3jCOUVMqAfb'],
            ['MC Dricka, DJ S2K', 'Vou Raspar Seu Bigodin', '6dBNHXIJLpsgPlLroF4tf1'],
            ['DJ Bill', 'FICA DE 4 DIZ QUEM TE PEGOU', '5aex2mHlIOQGwpE8ln84hl'],
            ['Mc Rd, Encontro de MC\'s', 'Piui Tic Tac', '3eHjgv9N0Qoybq667HfNHt'],
            ['DJ Gouveia, DJ Dozabri', 'Tipo Nino Abravanel', '6XXqPj8USz1oebSmMPCBLC'],
            ['DJ Vini ZS', 'Automotivo do Fode Fode', '61G4jzhO8e8rvH5S24R5Cy'],
            ['MC CAROL 011, djfuryzl', 'AUTOMOTIVO DE ANDROMEDA (feat. MC LCKaiique, DJ Mandrake 100% Original, DJ Sagaz)', '0CUNf5qYkPP78SYVMSrBgy'],
            ['Mc Waguinho Caxangá, Mc Vitinho', 'Festa do Pente e Rala', '68e18mpSvyer7voHANAuxT'],
            ['DJ QUINHAS, Mc Gw', 'Choro Igual Neguin do Corte', '2bs2t2YTKgOLeqfuDMoRJv'],
            ['DJ BRUNINHO 17, DJ RIICK ORIGINAL', 'SACODE AUTOMOTIVO', '09L86iWuxm6WJy2gXWNsQt'],
            ['Felipe Morais, Mc Sapinha', 'Santinha', '6uAz1QA2iJn1RsnbkNYHn8'],
            ['DJ VH SAGAZ, Mc Gw', 'AUTOMOTIVO QUER CARALHO', '0c78JkxPYMNYhJQ0EGwV8D'],
            ['DJ GUDOG', 'BEAT MÁGICO QUE MEXE COM A SUA MENTE', '6nluwwQLiTI2ExXtWm81w6'],
            ['DJ NINOW 013, DJ Miller Oficial', 'Automotivo do Chevete Escuro', '7jDoO1UoecWu3OGUtnMbMc'],
            ['DJ T10, MC MN', 'Hoje Ta Maior Lazer', '0b9USuJSmKL6Y26L9BOAEf'],
            ['MC LZ, DJ Dalmata', 'Não Me Confunde', '5O2aNB9Wk3t4D88vP89A0f'],
            ['mc lipzl', 'SEQUÊNCIA DE RITMADA 7', '4Wne024Ehu3CftuKsaHBkr'],
            ['GUI 07, Mc Gw', 'Proposta Indecente', '38cD2OYt6OLyfDbvAYhwn3'],
            ['DJ BRIZY, Mc Rodrigo do CN', 'Teu Preferido', '58d1Gf3p4FWKNnGuq00wXT'],
            ['th4ys, Yuri Redicopa', 'CYPHER DA BOLHA', '34PG3lgs1DzruiNb3vRsWD'],
            ['Mc Rodrigo do CN, DJ Denilson o clínico', 'Joga na Frequência do Radio', '2VIGJXghjdKbUtd5rbBvOp'],
            ['mc lipzl', 'SEQUÊNCIA DE RITMADA 4', '0Z7MzAnehkhuOtEpViuKH2'],
            ['DJ ALEH DA CT, MC Pele JS', 'Os D da Tira', '31odCNbnJf9eszNpnQ9FM8'],
            ['MC BN, DJ YUZAK', 'Montagem Atari Mistery / Balança o Pepeitin', '0RqXD0xvLhHtIVKWyB9T9X'],
            ['MC Caja, MC BN', 'Montagem Totally Strange', '5K79Sqmi1GcFB0rjrzoVXf'],
            ['Mc Patrick, DJ DANN ORIGINAL', 'Automotivo Sensacional', '6luJUjYCCZTqJjLvidMnt7'],
            ['DJ CR Original, MC Donzela', 'Ela Vem Sentando por Cima', '6OtW76eCFrt5lHSUV2e5lH'],
            ['MC BF, DJ YUZAK', 'Montagem essencial', '6aVFW86yZuECeQQcvsUmIy'],
            ['DJ MP7 013, DJ YUZAK', 'MONTAGEM SHIRT BLUE', '5O4b8wzYe4mrrMwlU89aLT'],
            ['DJ ROD, DJ MIKAEL PEREIRA', 'Tira a Boca do Pod', '3PLJ4iZItinfbumqKevmw7'],
            ['DJ Marcão 019, Mc RN Original', 'COISAS ABSURDAS', '4bspjkhiEQgU49RjLBgCm6'],
            ['DJ V.D.S Mix', 'Automotivo Fode no Pau Perigosa Vs Bct de X-Tudo', '1PW71a5GF0exvWEseR5oDD'],
            ['DJ Jeeh FDC, NGKS', 'Sedução Auditiva', '4LdwQGLTOSxsKHNz0bOkID'],
            ['MC Menor MT, DJ Guih Da ZO', 'Ela É Sensacional', '0aMjyaq1cQj0HBMMJvYwW8'],
            ['DJ Guh mdk, DJ Mandrake 100% Original', 'Montagem Iluminati', '75qNYXuhf0q6zFCq6JVw9r'],
            ['DJ GUSTAVO DA VS, Mc G3', 'Cocota Feia Pra Caralho', '0kymJ1t3GNc1AXVMZJQoKB'],
            ['MC Zudo Boladão, Igor vilão', 'Vira Mortal na Piroca', '5GMBPVnT9bOgGjsKNvdz5m'],
            ['MC LD, DJ Mandrake 100% Original', 'Ritmada 2', '0Zux4orfv0qjK8SazTNRYW'],
            ['DJ EXE, CACAU CHUU', 'TOMA NO CU (Maria Gasolina)', '6xi41eSOTp4o5N84iIyUs8'],
        ],
    },
    sertanejo: {
        nome: '🤠 Sertanejo',
        musicas: [
            ['Marília Mendonça', 'Infiel'], ['Marília Mendonça', 'Supera'], ['Henrique & Juliano', 'Liberdade Provisória'],
            ['Gusttavo Lima', 'Balada'], ['Jorge & Mateus', 'Propaganda'], ['Ana Castela', 'Pipoco'],
            ['Luan Santana', 'Meteoro'], ['Zé Neto & Cristiano', 'Notificação Preferida'], ['Maiara & Maraisa', '10%'],
            ['Michel Teló', 'Ai Se Eu Te Pego'], ['Felipe e Rodrigo', 'Caos de Alguém (Ao Vivo)'],
        ],
    },
    rap: {
        nome: '🎤 Rap / Trap',
        musicas: [
            ['Matuê', 'Quer Voar'], ['Racionais MC\'s', 'Negro Drama'], ['Emicida', 'AmarElo'],
            ['Drake', 'God\'s Plan'], ['Kendrick Lamar', 'Not Like Us'], ['Travis Scott', 'SICKO MODE'],
            ['Eminem', 'Lose Yourself'], ['Kanye West', 'Stronger'], ['Kanye West', 'Runaway'],
            // Faixas de álbum do Kendrick
            ['Kendrick Lamar, SZA', 'luther'], ['Kendrick Lamar', 'squabble up'], ['Kendrick Lamar', 'tv off'],
            ['Kendrick Lamar', 'HUMBLE.'], ['Kendrick Lamar', 'DNA.'], ['Kendrick Lamar', 'Money Trees'],
            ['Kendrick Lamar', 'Alright'], ['Kendrick Lamar', 'Swimming Pools (Drank)'],
        ],
    },
    rock: {
        nome: '🎸 Rock',
        musicas: [
            ['Queen', 'Bohemian Rhapsody'], ['Nirvana', 'Smells Like Teen Spirit'], ['Arctic Monkeys', 'Do I Wanna Know?'],
            ['Guns N\' Roses', 'Sweet Child O\' Mine'], ['Linkin Park', 'Numb'], ['AC/DC', 'Back In Black'],
            ['Legião Urbana', 'Tempo Perdido'], ['Charlie Brown Jr.', 'Zóio de Lula'], ['Capital Inicial', 'Primeiros Erros'],
            ['The Killers', 'Mr. Brightside'], ['Red Hot Chili Peppers', 'Californication'],
            // My Chemical Romance
            ['My Chemical Romance', 'Cancer'], ['My Chemical Romance', 'I\'m Not Okay (I Promise)'],
            ['My Chemical Romance', 'Teenagers'], ['My Chemical Romance', 'Famous Last Words'],
            ['My Chemical Romance', 'The Ghost of You'], ['My Chemical Romance', 'Welcome to the Black Parade'],
            // Playlist Rocks melancólicos (Spotify)
            ['Three Days Grace', 'I Hate Everything About You', '6rUp7v3l8yC4TKxAAR5Bmx'],
            ['The Goo Goo Dolls', 'Iris', '6Qyc6fS4DsZjB2mRW9DsQs'],
            ['The Goo Goo Dolls', 'Before It\'s Too Late', '4kmGRW1BgoKendL6V7cz29'],
            ['3 Doors Down', 'Here Without You', '3NLrRZoMF0Lx6zTlYqeIo4'],
            ['Nickelback', 'How You Remind Me', '0gmbgwZ8iqyMPmXefof8Yf'],
            ['Nickelback', 'Never Gonna Be Alone', '7aySoZnwt7c6lA54qVVUOk'],
            ['Nickelback', 'Far Away', '0ADZ5dmXhlfzjMw6lefoPl'],
            ['Coldplay', 'In My Place', '2nvC4i2aMo4CzRjRflysah'],
            ['Robbie Williams', 'Sexed Up', '6xwsfXjIXJgJjumbxdJiLi'],
            ['Keane', 'Somewhere Only We Know', '0ll8uFnc0nANY35E0Lfxvg'],
            ['Jet', 'Look What You\'ve Done', '0ZSmRnXnP5fdANtVlCok1g'],
            ['Pilot Speed', 'Alright', '4RAD3M8lvHgcufj3WuJ05J'],
            ['Counting Crows', 'Colorblind', '2a7NRfaVMfob2BvkBmOxA0'],
            ['Lenny Kravitz', 'Calling All Angels', '2nxzEMUmIhSJeGBaXgh30x'],
            ['The Cranberries', 'Linger', '0gEyKnHvgkrkBM6fbeHdwK'],
            ['Robbie Williams', 'Advertising Space', '3EY1sjf2Xq86pQN0L4hEnU'],
            ['Lenny Kravitz', 'Again', '5c1QJAiC3773EwiZLwHf5x'],
            ['Snow Patrol', 'Open Your Eyes', '55fg1bDXyNUsY2KaSMNFpA'],
            ['Damien Rice', 'The Blower\'s Daughter', '5yyRH93h4Pm6tXXYTxt7ea'],
            ['Evanescence', 'Everybody\'s Fool', '0tWEB6BxbI48XN79QE1JbT'],
            ['Evanescence', 'Lithium', '5YaLFRpqpUzgLLDcukNn0H'],
            ['Hoobastank', 'The Reason', '77loZpT5Y5PRP1S451P9Yz'],
            ['Simple Plan', 'Perfect', '4j3X4KX8rURekAVIFUhI23'],
            ['Creed', 'One Last Breath', '42T2QQv3xgBlpQxaSP7lnK'],
            ['Creed', 'With Arms Wide Open - New Version With Strings', '0s8OMEGJQJIUr9VFwNEH1v'],
            ['Creed', 'My Sacrifice', '2VSbEXqs6NbNiZSTcHlIDR'],
            ['Creed', 'Don\'t Stop Dancing', '4FzrCRil9uGpGGsnnM0vkE'],
            ['Slipknot', 'Vermilion, Pt. 2', '0O7lENhqOySbsL743G7PqD'],
            ['Evanescence', 'My Immortal', '4UzVcXufOhGUwF56HT7b8M'],
            ['Seether, Amy Lee', 'Broken', '507bYMYfbm6sUS9iEAaeSd'],
            ['The Calling', 'Adrienne', '0QVf7U1E5qxHHill6UnYtE'],
            ['Incubus', 'Drive', '7nnWIPM5hwE3DaUBkvOIpy'],
            ['The Cranberries', 'Zombie', '7EZC6E7UjZe63f1jRmkWxt'],
            ['The Verve', 'Bitter Sweet Symphony', '57iDDD9N9tTWe75x6qhStw'],
            ['Creed', 'With Arms Wide Open - Acoustic Version', '1BTMXVSnuRPRhsuReHDwKc'],
            ['Extreme', 'More Than Words', '5agRdN48WN57DGLja3klwV'],
            ['Green Day', 'Boulevard of Broken Dreams (feat. John Gallagher Jr., Rebecca Naomi Jones, Stark Sands, The American Idiot Broadway Company)', '41pFyxOpS119Pb8JEzhx0w'],
            ['Green Day', 'Wake Me up When September Ends', '3ZffCQKLFLUvYM59XKLbVm'],
            ['Paramore', 'The Only Exception', '7JIuqL4ZqkpfGKQhYlrirs'],
            ['Paramore', 'Decode - Acoustic Version', '5JxZgmOjx6j1StzrOq85HK'],
            ['Silverchair', 'Miss You Love', '7Bz8EMztiuSJeHIjrBw7pw'],
            ['The Beatles', 'I Want To Hold Your Hand', '4pbG9SUmWIvsROVLF0zF9s'],
            ['Limp Bizkit', 'Behind Blue Eyes', '1MTQHCpraD4S8g5PAFKzoj'],
            ['The Cranberries', 'When You\'re Gone', '2Qdnk7tbc4onLOIPd1eSNE'],
            ['Guns N\' Roses', 'Patience', '1OEoNpiyqBghuEUaT6Je6U'],
            ['Radiohead', 'Creep', '70LcF31zb1H0PyJoS1Sx1r'],
            ['System Of A Down', 'Lonely Day', '1VNWaY3uNfoeWqb5U8x2QX'],
            ['No Doubt', 'Don\'t Speak', '7H8zey5My6uNdD2TxeCb9F'],
            ['Pearl Jam', 'Last Kiss', '0QnONzv3TvHAWk294h6DaQ'],
            ['Queen', 'Love Of My Life', '4YJUTdZ0Pgl0ZeNyHYXeLd'],
            ['Aerosmith', 'Fly Away From Here', '4QB2cdh2v5zeRD1khGF9A5'],
            ['My Chemical Romance', 'Helena', '5dTHtzHFPyi8TlTtzoz1J9'],
            ['Counting Crows', 'Accidentally In Love', '6mOdbqSh2fLyfVMudAqH3J'],
            ['Kings of Leon', 'The End', '1T76pppCs1bFBcVpRCWzxS'],
            ['Phantom Planet', 'California - Tchad Blake Mix', '5me8l6N4UI1mwK4yiHKPRO'],
            ['Radiohead', 'Creep - Acoustic', '6JpjIy1M7oxvPJ3uVdUKTe'],
            ['Keane', 'Everybody\'s Changing', '0yac0FPhLRH9i9lOng3f81'],
            ['Silverchair', 'Ana\'s Song (Open Fire)', '2VL5StiQKN8tNYSSDbjvIc'],
            ['The Calling', 'For You', '7bC7Yexs57PBrp73s9pZ7Q'],
        ],
    },
    numetal: {
        nome: '⛓️ Nu Metal',
        musicas: [
            // Nu Metal
            // Playlist Nu Metal Era (Spotify)
            ['Limp Bizkit', 'My Generation', '6holGuk1jKHTdWyWBOZi8l'],
            ['Korn', 'Freak On a Leash', '6W21LNLz9Sw7sUSNWMSHRu'],
            ['Linkin Park', 'One Step Closer', '3K4HG9evC7dg3N0R9cYqk4'],
            ['System Of A Down', 'Chop Suey!', '2DlHlPMa4M17kufBvI2lEN'],
            ['Drowning Pool', 'Bodies', '1cqWEQ6TRfYr3SBNh7Ni2w'],
            ['Slipknot', 'Duality', '61mWefnWQOLf90gepjOCb3'],
            ['Evanescence', 'Going Under', '07EeNeSCYJajyJW5U7Q3Wd'],
            ['Linkin Park', 'In the End', '60a0Rd6pjrkxjPbaKzXjfq'],
            ['System Of A Down', 'Toxicity', '0snQkGI5qnAmohLE7jTsTn'],
            ['Limp Bizkit', 'Rollin\' (Air Raid Vehicle)', '3IV4swNduIRunHREK80owz'],
            ['Deftones', 'My Own Summer (Shove It)', '1158ckiB5S4cpsdYHDB9IF'],
            ['Papa Roach', 'Last Resort', '5eek2X5459T1HoYJk2CKXv'],
            ['Linkin Park', 'What I\'ve Done', '18lR4BzEs7e3qzc0KVkTpU'],
            ['Slipknot', 'Before I Forget', '6wqJeItl3Vc3az4ZicSQAB'],
            ['Limp Bizkit', 'My Way', '2gSVKxPDww9Eep5rdvtdem'],
            ['Deftones', 'Be Quiet and Drive (Far Away)', '4Uiw0Sl9yskBaC6P4DcdVD'],
            ['Korn', 'Blind', '1pr9TZGOXeJUggIal1Wq3R'],
            ['Linkin Park', 'Somewhere I Belong', '3fjmSxt0PskST13CSdBUFx'],
            ['Finger Eleven', 'Paralyzer', '28IEbk5a7twNTbUEvWslUb'],
            ['Limp Bizkit', 'Nookie', '1TEZWG1FdjzDdercCguTwj'],
            ['Trapt', 'Headstrong', '1AEYT6VxrxXPMoQUxsY0E4'],
            ['Korn', 'Falling Away from Me', '2F6FfZ4w8z3eJpSxPotVO5'],
            ['Limp Bizkit', 'Break Stuff', '2YC6ET3q1F29B0V7UcPV70'],
            ['Linkin Park', 'Papercut', '1Vej0qeQ3ioKwpI6FUbRv1'],
            ['System Of A Down', 'I-E-A-I-A-I-O', '3RgDvs9Jpvn3kUuaTek1R5'],
            ['Crazy Town', 'Butterfly', '4BggEwLhGfrbrl7JBhC8EC'],
            ['Korn', 'Got the Life', '6nJPHXRpKYv2yqtalEjKy5'],
            ['P.O.D.', 'Youth of the Nation', '0UrWr7Jnu1heq1o99ZwUd0'],
            ['Staind', 'Mudshovel', '6264zKFgXM13JuRBX4MMyD'],
            ['Papa Roach', 'Between Angels And Insects', '24z528iI9kZu5LbkLainjI'],
            ['Deftones', '7 Words', '6DoXuH326aAYEN8CnlLmhP'],
            ['Mudvayne', 'Happy?', '0INUE1K7cEiE8VH63Rv5RJ'],
            ['Korn', 'Y\'all Want a Single', '2WSWm0zlL3CJRACHS5KXbB'],
            ['Kid Rock', 'Bawitdaba', '0f37VQs969vZUL4gVfHRV9'],
            ['P.O.D.', 'Boom', '5DooySfCD1xCJ49gQm9rx7'],
            ['Slipknot', 'Wait and Bleed', '2gscB6kDOmrv1P6qs2KXE3'],
            ['Static-X', 'Push It', '6O7pihLJgeqxUnG7u9oYL2'],
            ['Orgy', 'Blue Monday', '5267gVdYWrLoz6ClOhlqmE'],
            ['Earshot', 'Wait', '45R6DmpsaoqLujIn6qPTPH'],
            ['Guano Apes', 'Open Your Eyes', '5oxpT46KeiEuckYnChgFFT'],
            ['Slipknot', 'Left Behind', '4l3Vmsw0KO8HJqFtnbqaqu'],
            ['Static-X', 'The Only', '35ZmCVnfYRdK1iLGCxNhMa'],
            ['Skindred', 'Nobody', '581mukhDjta60CCwpvnjL9'],
            ['Dope', 'Die MF Die', '5bU4KX47KqtDKKaLM4QCzh'],
            ['Godsmack', 'Whatever', '6PHn6aXuM2FkzonGWJxY28'],
            ['Deftones', 'Back to School (Mini Maggit)', '0Qrb3L8JgreLBW8g4qyan9'],
            ['Papa Roach', 'She Loves Me Not', '1eRgyfyizDWISeS99kwLNC'],
            ['Mudvayne', 'Dig', '7vrLphPq4yjaX7jiDdd2Nc'],
            ['Disturbed', 'Down with the Sickness', '4ImIJRZNJhNQLLdUFSYJoS'],
            ['Nonpoint', 'Bullet With a Name', '50OsF8Rbv8VQS0WAP0uB3i'],
            ['Incubus', 'New Skin', '2peJ2zSVyENaSIvA6k3c6M'],
            ['System Of A Down', 'Sugar', '1Ym3JWJG8HFJU2NbXavZ6a'],
            ['Sevendust', 'Denial', '12nGRgtkjrqb3mvsEp4yKj'],
            ['Disturbed', 'Stupify', '5IvKtrcNWBkvyW2yXZ2Y40'],
            ['Fear Factory', 'Linchpin', '4qjvr0qMFUo26SxwC4VygS'],
            ['Soulfly', 'Jumpdafuckup', '1UwwbPgKGOoSbqqHm9Xxzn'],
            ['Flyleaf', 'I\'m So Sick', '3v0ylYF51SKkgAi4PrfKTq'],
            ['Sevendust', 'Black', '5DoTRJlzMaGAMHPTDrfvfW'],
            ['P.O.D.', 'Southtown', '5tJjQIhH6mH3PhG1DjW3gD'],
            ['Godsmack', 'I Stand Alone', '6eYUbXmncekAKMYZcsSkyD'],
            ['Taproot', 'Poem', '7mQwxVogsnpR3h6AJLQLlR'],
            ['Snot', 'Stoopid', '3lvMZTPh9snQKo4OiP13CU'],
            ['Ill Niño', 'I Am Loco', '3jmelhU4kuytaLPLeiAerH'],
            ['Primer 55', 'Loose', '5u07rgQcg8F2xIZp90lm3p'],
            ['Mudvayne', 'Death Blooms', '3Y4rNagSf2IukhcOTWYJuV'],
            ['Incubus', 'Vitamin', '7fceKgGxIE3s6yGZ0vduQa'],
            ['Spineshank', 'New Disease', '5xqi4X6J5PHwndSJc7YLYH'],
            ['Coal Chamber', 'Sway', '19bAcl8m0DEUzteLSBDnzH'],
            ['Orgy', 'Stitches', '5Y76U25W2UAZF9AwfrFAoJ'],
            ['Cold', 'Stupid Girl', '40u9RFyKQfXwpPjFzK1bGO'],
            ['Incubus', 'A Certain Shade of Green', '2e3BZM6rOrUpF0SvvhV8WR'],
            ['Dry Kill Logic', 'Rot', '78SOBkauu6CnXV2OtpDrHK'],
            ['P.O.D.', 'Alive', '3IRovqSVYx3CNtDWRebsET'],
            ['Adema', 'The Way You Like It', '6adhpSbrhat9S0WEVjf4HP'],
            ['Staind', 'Price to Play', '6WV1sNIE0gG9cIdQ27vuvI'],
            ['Soulfly', 'Bleed', '5dOA0yswTUbMiiPCTQfnsx'],
            ['Lo-Pro', 'Sunday', '3OUqz6I3Q8Kjz3PFeZA78e'],
            ['Taproot', 'Calling', '5OWHDcyCInbwVO0XXTIRj1'],
            ['Adema', 'Giving In', '1OGFtaUgHAQjtSk7mhDwr9'],
            ['Crazy Town', 'Drowning', '6UI5070fXjclDkp1obCmFm'],
        ],
    },
    metal: {
        nome: '🤘 Heavy Metal',
        musicas: [
            // Poppy
            ['Poppy', 'I Disagree'], ['Poppy', 'Concrete'], ['Poppy', 'BLOODMONEY'],
            ['Poppy', 'new way out'], ['Poppy, FEVER 333', 'Scary Mask'],
            // Playlist 100 melhores do Heavy Metal (Spotify)
            ['Iron Maiden', 'Hallowed Be Thy Name', '469rBLYJUZHMJLtq2Wch3h'],
            ['Black Sabbath', 'War Pigs', '0W35nxtHtFlseSojmygEsf'],
            ['Judas Priest', 'Beyond the Realms of Death', '3Rtv6zRNKpeSygXoaF9kCm'],
            ['Black Sabbath', 'Iron Man', '0TI8TP4FitVPoEHPTySx48'],
            ['Metallica', 'Master Of Puppets', '2MuWTIM3b0YEAskbeeFE1i'],
            ['Judas Priest', 'Victim of Changes', '5sbnkx75lFhuLm491ezaSw'],
            ['Iron Maiden', 'The Trooper', '4OROzZUy6gOWN4UGQVaZMF'],
            ['Motörhead', 'Ace of Spades', '6EPRKhUOdiFSQwGBRBbvsZ'],
            ['Iron Maiden', 'The Number of the Beast', '3nlGByvetDcS1uomAoiBmy'],
            ['Black Sabbath', 'N.I.B.', '62oNfnQqObaqARM0DTibAL'],
            ['Judas Priest', 'You\'ve Got Another Thing Comin\'', '4f3RDq9nYPBeR1yMSgnmBm'],
            ['Rainbow', 'Stargazer', '1aDNYyeU62BuQsBAY18i48'],
            ['Slayer', 'Angel Of Death', '5ohfpKB5tt275f4Y4lQ9F7'],
            ['Black Sabbath', 'Black Sabbath', '1udmPvJoBnqitbeYKKc9mc'],
            ['Black Sabbath', 'Paranoid', '1jzDzZWeSDBg5fhNc3tczV'],
            ['Iron Maiden', 'Rime of the Ancient Mariner', '6K8ROjiPJqyHDJS0sA0dwH'],
            ['Metallica', 'One', '5IX4TbIR5mMHGE4wiWwKW0'],
            ['Ozzy Osbourne', 'Crazy Train', '7ACxUo21jtTHzy7ZEV56vU'],
            ['Slayer', 'Raining Blood', '4fiOTntQKr24p07FvQDHZE'],
            ['Metallica', 'Fade To Black', '5nekfiTN45vlxG0eNJQQye'],
            ['Diamond Head', 'Am I Evil?', '1bqxO1wuMODj6x7fiCCovB'],
            ['Judas Priest', 'Painkiller', '0L7zm6afBEtrNKo6C6Gj08'],
            ['Megadeth', 'Holy Wars...The Punishment Due', '5LyRtsQLhcXmy50VXhQXXS'],
            ['Van Halen', 'Runnin\' with the Devil', '3KhF2YiNpJvGpfiCW45R6D'],
            ['Pantera', 'Cemetery Gates', '5yahjXIZBkm9xu0asR3KTe'],
            ['Metallica', 'Seek & Destroy', '28WmNsclKsrVmdv3tDmoYU'],
            ['Black Sabbath', 'Symptom of the Universe', '7vE1qmmpaWt6Z5caFGBObe'],
            ['Guns N\' Roses', 'Welcome To The Jungle', '0bVtevEgtDIeRjCJbK3Lmv'],
            ['Black Sabbath', 'Children of the Grave', '3ZuVfQriS93y6ofwbIf7lp'],
            ['Iron Maiden', '2 Minutes to Midnight', '2SrVGpjv0mqCR6j9EZPSm2'],
            ['Ozzy Osbourne', 'Mr. Crowley', '2ov8L95QD25TLpZAZPYWXL'],
            ['Iron Maiden', 'Run to the Hills', '4Zc7TCHzuNwL0AFBlyLdyr'],
            ['Judas Priest', 'Breaking the Law', '2RaA6kIcvomt77qlIgGhCT'],
            ['Dio', 'Holy Diver', '54yLLvpezvPO1lA3GspiZj'],
            ['Iron Maiden', 'Aces High', '3wFGRek61NIF330UwJCI52'],
            ['Megadeth', 'Peace Sells', '5a2hIQWInPjqkkFiUEgxoX'],
            ['Judas Priest', 'The Hellion / Electric Eye', '4LPCfppIoBx8tpW9LrLtWj'],
            ['Queensrÿche', 'Queen Of The Reich', '1CLTuG0I0iUf68kCIyXP44'],
            ['Megadeth', 'Hangar 18', '6b6uLZsoGhObYexIxnRbIb'],
            ['Anthrax', 'Caught In A Mosh', '0c6p9QomOhNU9uzujLjtsD'],
            ['Queensrÿche', 'Take Hold Of The Flame', '5wLwgbE3MLPiVKoylRCoNn'],
            ['Metallica', 'For Whom The Bell Tolls', '2dXsILW8gzkosqleHAvl0v'],
            ['Testament', 'Souls of Black', '5zAN2OQJsmcBVG1oO5QroD'],
            ['Pantera', 'Cowboys from Hell', '2SgbR6ttzoNlCRGQOKjrop'],
            ['Judas Priest', 'Hell Bent for Leather', '0SEd8AUWG3j4YFsFEVmGjW'],
            ['Iron Maiden', 'Powerslave', '70wXUzmg3tk3Ci2Ixg1YwO'],
            ['Megadeth', 'Symphony Of Destruction', '51TG9W3y9qyO8BY5RXKgnZ'],
            ['Black Sabbath', 'Sabbath Bloody Sabbath', '2CzKVfVA9U7OKbIpAVPZOk'],
            ['Metallica', 'Creeping Death', '4CLRLdxUDPNeO1xCW0U2zC'],
            ['Queensrÿche', 'Eyes Of A Stranger', '1OHNBBNgDsHdmSg7T9iIqq'],
            ['Black Sabbath', 'Heaven and Hell', '3HzWxmvpQU3QHQ59zw1X4V'],
            ['KISS', 'Rock And Roll All Nite', '6KTv0Z8BmVqM7DPxbGzpVC'],
            ['Slayer', 'War Ensemble', '1E0yt5XSdjE9NOu897RilW'],
            ['Queensrÿche', 'Revolution Calling', '0GoQdU4T7AwJrrhE1WKFww'],
            ['Black Sabbath', 'Into the Void', '4chUb38ZUuvL1OST3aa063'],
            ['Megadeth', 'Tornado Of Souls', '4E5xVW505akJX0wcKj8Mpd'],
            ['KISS', 'Detroit Rock City', '2jz6rWGqVCYsymwxGoaON4'],
            ['Van Halen', 'Panama', '05RgAMGypEvqhNs5hPCbMS'],
            ['Iron Maiden', 'Fear of the Dark', '6p8eFfPw3nQkf37aT3AkmK'],
            ['Metallica', 'The Four Horsemen', '2YTwVDQOSGclX2N3AKetOP'],
            ['Ozzy Osbourne', 'Diary of a Madman', '6joOV9D7y7TzWQprwrInUh'],
            ['Black Sabbath', 'Fairies Wear Boots', '6Kfyg9nl3TWbtrUFEF4yr5'],
            ['Iron Maiden', 'Phantom of the Opera', '14H2fE4WEdkEem0kjVeODT'],
            ['Scorpions', 'Rock You Like A Hurricane', '58XWGx7KNNkKneHdprcprX'],
            ['Black Sabbath', 'Sweet Leaf', '663YE60YdyYlI5lcHG3Noz'],
            ['Rainbow', 'Gates Of Babylon', '76SEZdYnMNnUqi43anI14r'],
            ['Def Leppard', 'Rock Of Ages', '2AmEv442DGwSxMGZ9XEvBA'],
            ['Metallica', 'Enter Sandman', '5sICkBXVmaCQk5aISGR3x1'],
            ['Helloween', 'Halloween', '0F03VDveab1EdJgsLmOyXX'],
            ['Ozzy Osbourne', 'Flying High Again', '3VPcxdwwo9TcjAOYZa5ZrP'],
            ['Anthrax', 'Indians', '1fcyfC1KLSWVCIvALR5AxS'],
            ['Metallica', 'Battery', '0Na8RwiAjgxLBOswuqcTGS'],
            ['Judas Priest', 'Living After Midnight', '0IXpUl1fn2QZcBavfuq0H4'],
            ['Twisted Sister', 'I Wanna Rock', '70Z9t1qhytWtG4cCmmi7mU'],
            ['Soundgarden', 'Jesus Christ Pose', '2UoHjfejHhemj0KSWCOV2A'],
            ['Metallica', 'Welcome Home (Sanitarium)', '1FPSkRkDlthbAceSIIWc4C'],
            ['Symphony X', 'The Divine Wings of Tragedy', '6pStbAcWY0MndSKyJQl4Lc'],
            ['Pantera', '5 Minutes Alone', '5SAEMjVQbmin3g7b0RG6me'],
            ['Dio', 'Rainbow In The Dark', '5qFxuUIAwJlzO60vqOiL7y'],
            ['Fates Warning', 'The Ivory Gate of Dreams', '7N40gz7NnIxwL8OFM1uAbr'],
            ['Helloween', 'Keeper of the Seven Keys', '6Zq6oIx5tOhNNFS9olrSP4'],
            ['Black Sabbath', 'Electric Funeral', '39eKdJcCdYYRdKEZRfKJDJ'],
            ['Twisted Sister', 'We\'re Not Gonna Take It', '1hlveB9M6ijHZRbzZ2teyh'],
            ['Iced Earth', 'Dante\'s Inferno', '2G99JtIngAKV9LnMBzQUXG'],
            ['Venom', 'Witching Hour', '4G20PYZNuL37a8zaaUV7Km'],
            ['Mötley Crüe', 'Shout At The Devil', '1hqrYSqvNc9x3BETX1cZhk'],
            ['Black Sabbath', 'Wicked World', '0DAwAUbGa2ilY49D0JyRyW'],
            ['Venom', 'At War With Satan - Full Re-edit', '0QMvoKnfiDAMB50NDTKRjU'],
            ['Iron Maiden', 'Wasted Years', '1HM7Vp84E4SMzdrZONg6bH'],
            ['Accept', 'Fast as a Shark', '204523f9MSgEfc0oDJycNS'],
            ['Dio', 'The Last In Line', '5fIZDuxfuM4tANRHZ8Btju'],
            ['Rainbow', 'Kill The King', '7hVivPlFPhtiLU2uli9j66'],
            ['Quiet Riot', 'Metal Health (Bang Your Head)', '28clONjZmul6FjfO6tZQDE'],
            ['Scorpions', 'Blackout', '60yO3pbORvvgl69He3KR45'],
            ['Judas Priest', 'A Touch of Evil', '08hn5vq1XnVmVQI4mfzsXa'],
            ['Dream Theater', 'Metropolis - Part I: "The Miracle and the Sleeper"', '6nRCTb5b0N5zp8WTeY6xFZ'],
            ['Manowar', 'Warriors of the World United', '02zclmxRto3GAUBdtV7D8i'],
            ['Manowar', 'Blood of My Enemies', '0D7uy5jL3bRU6M4X5LzC3S'],
        ],
    },
    mpb: {
        nome: '🇧🇷 MPB',
        musicas: [
            ['Caetano Veloso', 'Sozinho'], ['Djavan', 'Oceano'], ['Tim Maia', 'Gostava Tanto de Você'],
            ['Gilberto Gil', 'Andar com Fé'], ['Marisa Monte', 'Ainda Bem'], ['Elis Regina', 'Como Nossos Pais'],
            ['Chico Buarque', 'Construção'], ['Anavitória, Tiago Iorc', 'Trevo (Tu)'], ['Tiago Iorc', 'Amei Te Ver'],
        ],
    },
    pagode: {
        nome: '🥁 Pagode / Samba',
        musicas: [
            ['Sorriso Maroto', 'Assim Você Mata o Papai'], ['Péricles', 'Até Que Durou'], ['Ferrugem', 'Pirata e Tesouro'],
            ['Menos É Mais', 'Melhor Eu Ir'], ['Grupo Revelação', 'Deixa Acontecer'], ['Exaltasamba', 'Livre Pra Voar'],
            ['Raça Negra', 'Cheia de Manias'], ['Dilsinho', 'Péssimo Negócio'],
        ],
    },
    kpop: {
        nome: '💜 K-pop',
        musicas: [
            ['BTS', 'Dynamite'], ['BLACKPINK', 'How You Like That'], ['NewJeans', 'Super Shy'],
            ['Stray Kids', 'S-Class'], ['TWICE', 'FANCY'], ['ROSÉ, Bruno Mars', 'APT.'],
            ['Jung Kook', 'Seven'], ['aespa', 'Supernova'], ['PSY', 'Gangnam Style'], ['LE SSERAFIM', 'ANTIFRAGILE'],
            ['ENHYPEN', 'Bite Me'], ['ENHYPEN', 'Drunk-Dazed'], ['ENHYPEN', 'Polaroid Love'],
            ['ENHYPEN', 'Given-Taken'], ['ENHYPEN', 'Sweet Venom'], ['ENHYPEN', 'XO (Only If You Say Yes)'],
            ['ENHYPEN', 'Fever'],
        ],
    },
    country: {
        nome: '🤠 Country',
        musicas: [
            ['Ella Langley', 'Choosin\' Texas'], ['Taylor Swift', 'I Knew It, I Knew You'],
            ['Shaboozey', 'A Bar Song (Tipsy)'], ['Beyoncé', 'TEXAS HOLD \'EM'], ['Morgan Wallen', 'Last Night'],
            ['Zach Bryan', 'Something in the Orange'], ['Luke Combs', 'Fast Car'], ['Dolly Parton', 'Jolene'],
            ['Chris Stapleton', 'Tennessee Whiskey'], ['Post Malone, Morgan Wallen', 'I Had Some Help'],
            ['Lainey Wilson', 'Watermelon Moonshine'], ['Taylor Swift', 'Love Story'],
            ['Carrie Underwood', 'Before He Cheats'],
        ],
    },
    eletronica: {
        nome: '🎧 Eletrônica',
        musicas: [
            ['Avicii', 'Wake Me Up'], ['Calvin Harris', 'Summer'], ['David Guetta', 'Titanium'],
            ['Alok', 'Hear Me Now'], ['Martin Garrix', 'Animals'], ['Daft Punk', 'Get Lucky'],
            ['Swedish House Mafia', 'Don\'t You Worry Child'], ['Kygo', 'Firestone'], ['The Chainsmokers', 'Closer'],
            ['Calvin Harris, Dua Lipa', 'One Kiss'],
        ],
    },
    latina: {
        nome: '💃 Latina / Reggaeton',
        musicas: [
            ['Bad Bunny', 'Tití Me Preguntó'], ['Luis Fonsi', 'Despacito'], ['Shakira', 'Hips Don\'t Lie'],
            ['KAROL G, Shakira', 'TQG'], ['J Balvin', 'Mi Gente'], ['Daddy Yankee', 'Gasolina'],
            ['ROSALÍA', 'DESPECHÁ'], ['Eslabon Armado, Peso Pluma', 'Ella Baila Sola'], ['Shakira', 'Waka Waka'],
            // Indicações do Nico
            ['Emmanuel Cortes', 'Amor'], ['FloyyMenor, Cris MJ', 'Gata Only'], ['Fuerza Regida, Grupo Frontera', 'Me Jalo'],
            ['Fuerza Regida, Grupo Frontera', 'Coqueta'], ['Tainy, Bad Bunny', 'MOJABI GHOST'], ['KAROL G', 'Ivonny Bonita'],
            ['Bad Bunny', 'DtMF'], ['KAROL G, Feid', 'Verano Rosa'], ['KAROL G', 'Si Antes Te Hubiera Conocido'],
            ['Bad Bunny', 'BAILE INoLVIDABLE'], ['Romeo Santos', 'Imitadora'], ['Romeo Santos', 'Eres Mía'],
            ['Rauw Alejandro, Romeo Santos', 'Khé?'], ['ROSALÍA', 'Berghain'], ['Romeo Santos, Prince Royce', 'Lokita Por Mí'],
            ['Romeo Santos, Santana', 'Necio'], ['Eslabon Armado, DannyLux', 'Jugaste y Sufrí'],
            ['Oscar Maydon, Fuerza Regida', 'Tu Boda'], ['KAROL G, Maldy', 'Gatúbela'],
            ['KAROL G, Romeo Santos', 'X SI VOLVEMOS'], ['Romeo Santos', 'Llévame Contigo'],
            ['Carla Morrison', 'Disfruto'], ['Manu Chao', 'Me Gustas Tú'],
        ],
    },
    rnb: {
        nome: '🌙 R&B',
        musicas: [
            ['SZA', 'Kill Bill'], ['Frank Ocean', 'Thinkin Bout You'], ['Beyoncé', 'Crazy In Love'],
            ['Usher', 'Yeah!'], ['Daniel Caesar', 'Best Part'], ['Alicia Keys', 'No One'],
            ['Silk Sonic', 'Leave The Door Open'], ['Giveon', 'Heartbreak Anniversary'],
        ],
    },
    indie: {
        nome: '🌿 Indie / Alternativo',
        musicas: [
            ['Arctic Monkeys', '505'], ['Tame Impala', 'The Less I Know The Better'], ['The Neighbourhood', 'Sweater Weather'],
            ['Lana Del Rey', 'Summertime Sadness'], ['Cigarettes After Sex', 'Apocalypse'], ['Glass Animals', 'Heat Waves'],
            ['Lorde', 'Royals'], ['Florence + The Machine', 'Dog Days Are Over'], ['Phoebe Bridgers', 'Motion Sickness'],
            // Mais recentes (2025/2026)
            ['Charli xcx', 'Camera'], ['Charli xcx', 'Von dutch'], ['Charli xcx', 'Apple'], ['Charli xcx', 'Guess'],
            ['Slayyyter', 'hey boyyy'], ['Slayyyter', 'brand new chanel$'], ['Slayyyter', 'i think he\'s got a girl'],
            ['Phoebe Bridgers', 'Lost Boys'], ['Phoebe Bridgers', 'Kill Me'], ['Phoebe Bridgers', 'Haunted'],
            ['Phoebe Bridgers', 'Lost Weekend'], ['Phoebe Bridgers', 'Kyoto'], ['Phoebe Bridgers', 'Garden Song'],
            // Oasis, as mais famosas
            ['Oasis', 'Wonderwall'], ['Oasis', 'Don\'t Look Back in Anger'], ['Oasis', 'Champagne Supernova'],
            ['Oasis', 'Live Forever'], ['Oasis', 'Stop Crying Your Heart Out'],
        ],
    },

    // ---------- Por HUMOR (misturam gêneros) ----------
    triste: {
        nome: '😢 Pra chorar no banho',
        musicas: [
            ['Olivia Rodrigo', 'drivers license'], ['Olivia Rodrigo', 'what\'s wrong with me'], ['Adele', 'Someone Like You'],
            ['Lewis Capaldi', 'Someone You Loved'], ['Marília Mendonça', 'Infiel'], ['Marília Mendonça', 'Supera'],
            ['Felipe e Rodrigo', 'Caos de Alguém (Ao Vivo)'], ['Lana Del Rey', 'Summertime Sadness'],
            ['Phoebe Bridgers', 'Motion Sickness'], ['Cigarettes After Sex', 'Apocalypse'], ['Giveon', 'Heartbreak Anniversary'],
            ['Kanye West', 'Runaway'], ['Frank Ocean', 'Thinkin Bout You'], ['Legião Urbana', 'Tempo Perdido'],
            ['Coldplay', 'Fix You'], ['Taylor Swift', 'All Too Well'], ['Péricles', 'Até Que Durou'],
            ['Henrique & Juliano', 'Liberdade Provisória'], ['Billie Eilish', 'when the party\'s over'],
        ],
    },
    feliz: {
        nome: '😄 Pra ficar animado',
        musicas: [
            ['Mark Ronson, Bruno Mars', 'Uptown Funk'], ['Taylor Swift', 'Shake It Off'], ['Dua Lipa', 'Levitating'],
            ['Sabrina Carpenter', 'Espresso'], ['Chappell Roan', 'Good Luck, Babe!'], ['Daft Punk', 'Get Lucky'],
            ['Avicii', 'Wake Me Up'], ['Pharrell Williams', 'Happy'], ['BTS', 'Dynamite'],
            ['Pedro Sampaio', 'Galopa'], ['Pedro Sampaio, Melody, MC Meno K', 'JETSKI'], ['Slayyyter', 'hey boyyy'],
            ['Lady Gaga', 'Just Dance'], ['Charli xcx', '360'], ['The Killers', 'Mr. Brightside'],
            ['Shakira', 'Waka Waka'], ['Anitta', 'Envolver'], ['Katy Perry', 'Firework'],
        ],
    },
    apaixonado: {
        nome: '💘 Pra quem tá apaixonado',
        musicas: [
            ['Lady Gaga, Bruno Mars', 'Die With A Smile'], ['Billie Eilish', 'Birds of a Feather'], ['Daniel Caesar', 'Best Part'],
            ['Ed Sheeran', 'Perfect'], ['Silk Sonic', 'Leave The Door Open'], ['Anavitória, Tiago Iorc', 'Trevo (Tu)'],
            ['Tiago Iorc', 'Amei Te Ver'], ['Ferrugem', 'Pirata e Tesouro'], ['Luan Santana', 'Meteoro'],
            ['Taylor Swift', 'Lover'], ['Tim Maia', 'Gostava Tanto de Você'], ['Marisa Monte', 'Ainda Bem'],
            ['Beyoncé', 'Crazy In Love'], ['Bruno Mars', 'Just The Way You Are'], ['Olivia Rodrigo', 'maggots for brains'],
        ],
    },
    natal: {
        nome: '🎄 Natal',
        musicas: [
            ['Sabrina Carpenter', 'Santa Doesn\'t Know You Like I Do'], ['Sabrina Carpenter', 'Cindy Lou Who'],
            ['Olivia Rodrigo', 'take me home (4 christmas)'], ['Taylor Swift', 'Christmas Tree Farm'],
            ['Ariana Grande', 'Santa Tell Me'], ['Mariah Carey', 'All I Want for Christmas Is You'], ['Wham!', 'Last Christmas'],
            ['Michael Bublé', 'It\'s Beginning to Look a Lot Like Christmas'], ['Brenda Lee', 'Rockin\' Around the Christmas Tree'],
            ['Simone', 'Então É Natal'], ['Kelly Clarkson', 'Underneath the Tree'], ['Justin Bieber', 'Mistletoe'],
        ],
    },

    raiva: {
        nome: '😤 Pra extravasar (ou bater a cabeça na parede)',
        musicas: [
            ['System Of A Down', 'Chop Suey!'], ['Slipknot', 'Duality'], ['Rage Against the Machine', 'Killing in the Name'],
            ['Linkin Park', 'Given Up'], ['Limp Bizkit', 'Break Stuff'], ['Olivia Rodrigo', 'good 4 u'],
            ['Olivia Rodrigo', 'brutal'], ['Paramore', 'Misery Business'], ['Evanescence', 'Bring Me To Life'],
            ['My Chemical Romance', 'Welcome to the Black Parade'], ['Nirvana', 'Smells Like Teen Spirit'],
            ['Slayyyter', 'hey boyyy'], ['Pitty', 'Me Adora'], ['CPM 22', 'Um Minuto Para o Fim do Mundo'],
        ],
    },

    // ---------- Por SITUAÇÃO ----------
    date: {
        nome: '🍷 Pra um date',
        musicas: [
            ['Silk Sonic', 'Leave The Door Open'], ['Bruno Mars', 'Versace on the Floor'], ['Daniel Caesar', 'Get You'],
            ['SZA', 'Snooze'], ['Sabrina Carpenter', 'Espresso'], ['Doja Cat', 'Streets'],
            ['Arctic Monkeys', 'I Wanna Be Yours'], ['Frank Ocean', 'Pink + White'], ['Beyoncé', 'Drunk in Love'],
            ['Lana Del Rey', 'Video Games'], ['Ariana Grande', 'pov'], ['Rihanna', 'Kiss It Better'],
            ['The Weeknd', 'Earned It'], ['Anitta', 'Envolver'], ['Marisa Monte', 'Amor I Love You'],
            ['Lady Gaga, Bruno Mars', 'Die With A Smile'], ['Chappell Roan', 'My Kink is Karma'],
        ],
    },
    treino: {
        nome: '💪 Pra treinar',
        musicas: [
            ['Eminem', 'Till I Collapse'], ['Kanye West', 'Stronger'], ['Survivor', 'Eye of the Tiger'],
            ['Travis Scott', 'SICKO MODE'], ['Kendrick Lamar', 'HUMBLE.'], ['Matuê', 'Quer Voar'],
            ['Imagine Dragons', 'Believer'], ['Stray Kids', 'S-Class'], ['Beyoncé', 'Run the World (Girls)'],
            ['AC/DC', 'Thunderstruck'], ['Linkin Park', 'Faint'], ['Pedro Sampaio', 'Galopa'],
            ['ENHYPEN', 'Bite Me'], ['Charli xcx', '360'],
        ],
    },
    estudar: {
        nome: '📚 Pra estudar / relaxar',
        musicas: [
            ['Billie Eilish', 'ocean eyes'], ['Norah Jones', 'Don\'t Know Why'], ['Mac DeMarco', 'Chamber of Reflection'],
            ['Claude Debussy', 'Clair de Lune'], ['Erik Satie', 'Gymnopédie No. 1'], ['Cigarettes After Sex', 'Apocalypse'],
            ['Frank Ocean', 'Pink + White'], ['Djavan', 'Oceano'], ['Caetano Veloso', 'Sozinho'],
            ['Jack Johnson', 'Banana Pancakes'], ['Tame Impala', 'Let It Happen'],
        ],
    },
    viagem: {
        nome: '🚗 Pra pegar a estrada',
        musicas: [
            ['Fleetwood Mac', 'Dreams'], ['Tame Impala', 'The Less I Know The Better'], ['Harry Styles', 'Watermelon Sugar'],
            ['Red Hot Chili Peppers', 'Californication'], ['Arctic Monkeys', 'Do I Wanna Know?'], ['Charlie Brown Jr.', 'Zóio de Lula'],
            ['Queen', 'Don\'t Stop Me Now'], ['Journey', 'Don\'t Stop Believin\''], ['Kygo', 'Firestone'],
            ['Glass Animals', 'Heat Waves'], ['Lana Del Rey', 'West Coast'], ['Capital Inicial', 'Primeiros Erros'],
            ['Ella Langley', 'Choosin\' Texas'],
        ],
    },
};

// ---------- Pesquisa livre: "!musica pra sair à noite num date" ----------
// O bot procura palavras-chave na frase, NESTA ORDEM (a primeira que achar ganha).
// Assim "date à noite" vira date (e não festa), porque date vem antes.
const PALAVRAS_CHAVE = [
    [/date|encontro|crush|jantar|ficante|sedu|sexy|romance a dois/, 'date'],
    [/natal|papai noel|christmas|ceia/, 'natal'],
    [/raiva|odio|estress|caos|grit|quebr|bater|cabeca|parede|surt|explod|socar|briga|irrit|pistol|nervos|odeio|desist|cansad|exaust|morr/, 'raiva'],
    [/termin|t[eé]rmino|\bex\b|chifre|saudade|chorar|chorando|triste|tristeza|sofr|bad|deprê|depre|sozinh|coração partido/, 'triste'],
    [/academia|treino|treinar|malhar|correr|corrida|gym|maromba/, 'treino'],
    [/estud|prova|foco|concentr|trabalh|ler|leitura|dormir|relax|calm|chuva/, 'estudar'],
    [/viag|estrada|carro|dirigir|road ?trip|praia/, 'viagem'],
    [/apaixon|namor|amor|romant|casal|declara/, 'apaixonado'],
    [/festa|balada|noite|rol[eê]|sexta|sabado|sábado|esquenta|dançar|dancar|feliz|anima|alegr/, 'feliz'],
    [/cowboy|rodeio|fazenda/, 'country'],
];

function generoPelaFrase(frase) {
    // 1) A frase cita um gênero pelo nome? ("um funk pra festa" → funk)
    for (const palavra of frase.split(/\s+/)) {
        const chave = APELIDOS[palavra] || palavra;
        if (GENEROS[chave] && !['date', 'treino', 'estudar', 'viagem'].includes(chave)) return chave;
    }
    // 2) Senão, procura palavras-chave de situação ou humor
    const achou = PALAVRAS_CHAVE.find(([regra]) => regra.test(frase));
    return achou ? achou[1] : null;
}

// Outros jeitos de escrever o mesmo gênero
const APELIDOS = {
    internacional: 'pop', trap: 'rap', hiphop: 'rap', 'hip-hop': 'rap', sertaneja: 'sertanejo',
    samba: 'pagode', 'k-pop': 'kpop', eletro: 'eletronica', edm: 'eletronica', latino: 'latina',
    reggaeton: 'latina', 'r&b': 'rnb', alternativo: 'indie', alternativa: 'indie',
    // humores
    caos: 'raiva', surto: 'raiva', extravasar: 'raiva', odio: 'raiva',
    heavymetal: 'metal', heavy: 'metal', thrash: 'metal', metaleiro: 'metal',
    'nu-metal': 'numetal', numetaleiro: 'numetal',
    sad: 'triste', tristeza: 'triste', chorar: 'triste', sofrencia: 'triste', bad: 'triste', deprê: 'triste', depre: 'triste',
    alegre: 'feliz', animado: 'feliz', animada: 'feliz', festa: 'feliz', happy: 'feliz',
    apaixonada: 'apaixonado', romantica: 'apaixonado', romantico: 'apaixonado', amor: 'apaixonado', love: 'apaixonado',
    christmas: 'natal', natalina: 'natal',
    cowboy: 'country', faroeste: 'country', countrypop: 'country',
    // situações
    encontro: 'date', academia: 'treino', malhar: 'treino', gym: 'treino', estudo: 'estudar',
    estudando: 'estudar', relaxar: 'estudar', estrada: 'viagem', roadtrip: 'viagem',
};

const FRASES = [
    'O Godobertho recomenda:', 'Meus fones de robô estão tocando isso:', 'Coloca essa pra tocar:',
    'Indicação do dia, confia:', 'Essa aqui é boa demais:', 'Meus circuitos dançam com essa:',
];

// Quando o bot não entendeu a frase e chutou uma música
const FRASES_CHUTE = [
    'Não entendi nada, mas confia que essa combina:',
    'Meus circuitos bugaram com esse pedido, então toma essa:',
    'Não sei o que isso significa, mas sei que você precisa ouvir isso:',
    'Processando... processando... resultado aleatório, mas com carinho:',
    'Pedido complexo demais pra um robô. Vai essa aqui mesmo:',
];

// ---------- Músicas adicionadas/tiradas pelo WhatsApp ----------
// { adicionadas: { genero: [['Artista', 'Música'], ...] }, removidas: ['música|artista', ...] }
const mudancas = lerDados('musicas', { adicionadas: {}, removidas: [] });
const chaveDa = (artista, nome) => `${nome}|${artista}`.toLowerCase().trim();

// A lista de um gênero = as do arquivo + as adicionadas, menos as removidas
function listaDo(genero) {
    return [...GENEROS[genero].musicas, ...(mudancas.adicionadas[genero] || [])]
        .filter(([artista, nome]) => !mudancas.removidas.includes(chaveDa(artista, nome)));
}

function acharGenero(palavra) {
    const limpa = (palavra || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const chave = APELIDOS[limpa] || limpa;
    return GENEROS[chave] ? chave : null;
}

// ---------- Ler links do Spotify ----------
// "https://open.spotify.com/playlist/37i9...?si=..." → { tipo: 'playlist', id: '37i9...' }
function linkDoSpotify(texto) {
    const m = (texto || '').match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|track)\/([A-Za-z0-9]+)/);
    return m ? { tipo: m[1], id: m[2] } : null;
}

// A página "embed" (a que aparece quando um site incorpora o Spotify) é pública
// e já traz os dados da playlist/música, sem precisar de chave.
async function lerSpotify({ tipo, id }) {
    const resposta = await fetch(`https://open.spotify.com/embed/${tipo}/${id}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(15000),
    });
    const html = await resposta.text();
    const json = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s);
    if (!json) throw new Error('o Spotify não mostrou os dados (playlist privada?)');
    return JSON.parse(json[1]).props.pageProps.state.data.entity;
}

// "The Trooper - 2015 Remaster" → "The Trooper"
const limparTitulo = (t) => t.replace(/\s+-\s+((\d{4}\s+)?(Remaster(ed)?|Remix)(\s+\d{4})?|Remastered.*)$/i, '').trim();
// Só os 2 primeiros artistas (algumas músicas têm 6 e a mensagem fica enorme)
const doisArtistas = (lista) => lista.slice(0, 2).join(', ');

// Coloca uma música no gênero (se ainda não estiver). Devolve true se adicionou.
function guardarMusica(genero, artista, nome, codigo) {
    mudancas.removidas = mudancas.removidas.filter((k) => k !== chaveDa(artista, nome)); // se tinha sido tirada, volta
    const jaTem = listaDo(genero).some(([a, n, c]) => chaveDa(a, n) === chaveDa(artista, nome) || (codigo && c === codigo));
    if (jaTem) return false;
    const item = codigo ? [artista, nome, codigo] : [artista, nome];
    (mudancas.adicionadas[genero] = mudancas.adicionadas[genero] || []).push(item);
    return true;
}

// !addplaylist funk https://open.spotify.com/playlist/...
async function adicionarPlaylist(msg, resto) {
    const genero = acharGenero(resto[0]);
    const link = linkDoSpotify(resto[1]);
    if (!genero || !link || link.tipo !== 'playlist') {
        return msg.reply(
            '🎵 Use assim: *!addplaylist funk https://open.spotify.com/playlist/...*\n' +
            `Gêneros: ${Object.keys(GENEROS).join(', ')}`,
        );
    }
    const playlist = await lerSpotify(link);
    let novas = 0;
    for (const faixa of playlist.trackList || []) {
        const artistas = doisArtistas(faixa.subtitle.split(',').map((a) => a.trim()));
        if (guardarMusica(genero, artistas, limparTitulo(faixa.title), faixa.uri.split(':').pop())) novas++;
    }
    salvarDados('musicas', mudancas);
    const total = (playlist.trackList || []).length;
    console.log(`🎵 Playlist "${playlist.name}" adicionada em ${genero}: ${novas} novas de ${total}`);
    return msg.reply(
        `✅ Playlist *${playlist.name}* adicionada em ${GENEROS[genero].nome}!\n` +
        `🎵 ${novas} músicas novas` + (total - novas ? ` (${total - novas} já estavam na lista)` : ''),
    );
}

// !addmusica latina Bad Bunny - DtMF   ou   !addmusica latina <link da música>
async function adicionarMusica(msg, resto) {
    const genero = acharGenero(resto[0]);
    const texto = resto.slice(1).join(' ').trim();
    if (!genero || !texto) {
        return msg.reply(
            '🎵 Use assim: *!addmusica latina Bad Bunny - DtMF*\n' +
            'ou com o link: *!addmusica latina https://open.spotify.com/track/...*\n' +
            `Gêneros: ${Object.keys(GENEROS).join(', ')}`,
        );
    }

    // Mandou o link de uma música do Spotify? Pega nome, artistas e o código (link direto)
    const link = linkDoSpotify(texto);
    if (link && link.tipo === 'track') {
        const faixa = await lerSpotify(link);
        const artistaLink = doisArtistas((faixa.artists || []).map((a) => a.name));
        const nomeLink = limparTitulo(faixa.name || faixa.title);
        if (!guardarMusica(genero, artistaLink, nomeLink, link.id)) {
            return msg.reply(`🎵 *${nomeLink}* já está em ${GENEROS[genero].nome}.`);
        }
        salvarDados('musicas', mudancas);
        console.log(`🎵 Música adicionada: ${artistaLink} - ${nomeLink} (${genero})`);
        return msg.reply(`✅ Adicionei *${nomeLink}* (${artistaLink}) em ${GENEROS[genero].nome}!`);
    }
    if (link) return msg.reply('🎵 Esse é link de playlist. Use *!addplaylist* pra adicionar playlist inteira.');

    const separador = texto.indexOf(' - ');
    const artista = separador > 0 ? texto.slice(0, separador).trim() : '';
    const nome = separador > 0 ? texto.slice(separador + 3).trim() : texto;

    if (!guardarMusica(genero, artista, nome)) {
        return msg.reply(`🎵 *${nome}* já está em ${GENEROS[genero].nome}.`);
    }
    salvarDados('musicas', mudancas);
    console.log(`🎵 Música adicionada: ${artista} - ${nome} (${genero})`);
    return msg.reply(`✅ Adicionei *${nome}*${artista ? ` (${artista})` : ''} em ${GENEROS[genero].nome}!`);
}

// !tirarmusica (respondendo uma indicação) ou !tirarmusica Nome da Música
async function tirarMusica(msg, resto) {
    let nome = resto.join(' ').trim();
    let artista = null;

    // Respondendo uma indicação do bot: lê o nome e o artista da mensagem
    if (!nome && msg.hasQuotedMsg) {
        const citada = consertarId(await msg.getQuotedMessage());
        const corpo = citada.body || '';
        nome = (corpo.match(/🎧 \*(.+?)\*/) || [])[1] || '';
        artista = (corpo.match(/👤 (.+)/) || [])[1] || '';
    }
    if (!nome) {
        return msg.reply('🗑️ Responda uma indicação do bot com *!tirarmusica*, ou mande *!tirarmusica Nome da Música*');
    }

    // Procura em todos os gêneros (a mesma música pode estar em vários, ex.: pop e feliz)
    const achadas = new Set();
    for (const genero of Object.keys(GENEROS)) {
        for (const [a, n] of listaDo(genero)) {
            const mesmoNome = n.toLowerCase() === nome.toLowerCase();
            const mesmoArtista = artista === null || a.toLowerCase() === artista.toLowerCase();
            if (mesmoNome && mesmoArtista) achadas.add(chaveDa(a, n));
        }
    }
    if (!achadas.size) return msg.reply(`🗑️ Não achei *${nome}* na lista.`);

    mudancas.removidas.push(...achadas);
    // Se tinha sido adicionada pelo WhatsApp, apaga de lá também
    for (const genero of Object.keys(mudancas.adicionadas)) {
        mudancas.adicionadas[genero] = mudancas.adicionadas[genero].filter(([a, n]) => !achadas.has(chaveDa(a, n)));
    }
    salvarDados('musicas', mudancas);
    console.log(`🗑️ Música tirada da lista: ${nome}`);
    return msg.reply(`🗑️ Tirei *${nome}* da lista. Não indico mais!`);
}

// Evita repetir as últimas músicas indicadas
const recentes = [];
function sortearMusica(lista) {
    const opcoes = lista.filter((m) => !recentes.includes(m));
    const escolhida = sortear(opcoes.length ? opcoes : lista);
    recentes.push(escolhida);
    if (recentes.length > 20) recentes.shift();
    return escolhida;
}

async function musica(msg) {
    const [primeira, ...resto] = (msg.body || '').trim().split(/\s+/);
    const comando = (primeira || '').toLowerCase();

    // Comandos do dono: mexer na lista
    if (comando === '!addmusica' || comando === '!tirarmusica' || comando === '!addplaylist') {
        if (!ehDono(msg)) {
            msg.reply('🔒 Só o dono do bot pode mexer na lista de músicas.').catch(() => {});
            return true;
        }
        try {
            if (comando === '!addmusica') await adicionarMusica(msg, resto);
            else if (comando === '!addplaylist') await adicionarPlaylist(msg, resto);
            else await tirarMusica(msg, resto);
        } catch (erro) {
            console.error(`Erro no ${comando}:`, erro);
            msg.reply('😵 Deu erro ao mexer na lista.').catch(() => {});
        }
        return true;
    }

    if (!COMANDOS.includes(comando)) return false;
    if (!podeResponder(msg.from)) return true; // anti-spam

    // "Eletrônica" → "eletronica", "K-Pop" → "k-pop"
    const frase = resto.join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 120);
    let pedido = resto.join('').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const pedidoDigitado = pedido; // antes dos apelidos ("heavymetal" continua "heavymetal" aqui)
    pedido = APELIDOS[pedido] || pedido;
    if (['aleatoria', 'aleatorio', 'qualquer', 'surpresa'].includes(pedido)) pedido = sortear(Object.keys(GENEROS));
    if (!pedido) pedido = GENERO_PADRAO;

    // Não é o nome exato de um gênero? Então é uma frase: tenta entender
    let pesquisaLivre = false;
    let chute = false;
    if (!GENEROS[pedido]) {
        pedido = generoPelaFrase(frase);
        pesquisaLivre = true;
        // Não achou nada na frase? Arrisca um gênero surpresa (melhor que "não entendi")
        if (!pedido) {
            pedido = sortear(Object.keys(GENEROS).filter((g) => g !== 'natal'));
            chute = true;
        }
    }

    // Palavras que puxam vários gêneros juntos: "!musica metal" sorteia heavy metal E nu metal
    // ("!musica heavy metal" continua só o clássico). Sorteia primeiro QUAL dos gêneros,
    // proporcional ao tamanho de cada lista, assim a mensagem mostra o nome certo.
    const JUNTOS = { metal: ['metal', 'numetal'] };
    const grupo = JUNTOS[pedidoDigitado];
    if (grupo) {
        const tamanhos = grupo.map((g) => listaDo(g).length);
        let sorteio = Math.random() * tamanhos.reduce((a, b) => a + b, 0);
        pedido = grupo.find((_, i) => (sorteio -= tamanhos[i]) < 0) || pedido;
    }

    const genero = GENEROS[pedido];
    if (!genero) {
        msg.reply(
            '🎵 Não entendi esse pedido 😅 Tente, por exemplo:\n' +
            '*!musica pra um date* · *!musica pra treinar* · *!musica triste*\n' +
            `Ou um gênero: *${Object.keys(GENEROS).slice(0, 13).join(', ')}*`,
        ).catch(() => {});
        return true;
    }

    // O 3º item (opcional) é o código da música no Spotify → link direto.
    // Sem ele, o link abre o Spotify já pesquisando a música.
    const [artista, nome, codigoSpotify] = sortearMusica(listaDo(pedido));
    // "Calvin Harris, Dua Lipa" → "Calvin Harris Dua Lipa" (a pesquisa do Spotify fica mais limpa)
    const pesquisa = `${artista} ${nome}`.replace(/[,&]/g, ' ').replace(/\s+/g, ' ').trim();
    const link = codigoSpotify
        ? `https://open.spotify.com/track/${codigoSpotify}`
        : `https://open.spotify.com/search/${encodeURIComponent(pesquisa)}`;
    await msg.reply(
        `🎵 *${chute ? sortear(FRASES_CHUTE) : sortear(FRASES)}*\n\n` +
        `🎧 *${nome}*\n` +
        (artista ? `👤 ${artista}\n` : '') + // música sem artista na lista: não mostra a linha
        `🏷️ ${genero.nome}\n` +
        (pesquisaLivre ? `🔎 _Você pediu: ${resto.join(' ').slice(0, 80)}_\n` : '') +
        '\n' +
        `▶️ ${link}\n\n` +
        '_Gêneros: *!musica funk*, *sertanejo*, *rock*, *kpop*..._\n' +
        '_Humor: *!musica triste*, *feliz*, *apaixonado*, *natal*_\n' +
        '_Ou peça do seu jeito: *!musica pra um date*_',
    ).catch(() => {});
    console.log(`🎵 Música indicada para ${msg.from}`);
    return true;
}

module.exports = { musica };
