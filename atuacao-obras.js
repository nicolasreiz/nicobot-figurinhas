// ============================================================
//  🎬 Obras da carreira de ator/atriz (!atuar)
//
//  Cada tipo de papel tem uma lista de obras. A pessoa escolhe uma
//  ("!atuar hollywood duna") ou deixa o bot sortear ("!atuar hollywood").
//  "!atuar hollywood lista" mostra as opções.
//
//  Formato: [nome, frase quando passa no teste, dificuldade]
//    dificuldade: 'facil'   = mais fácil de passar, paga menos (filme "camp")
//                 'dificil' = mais difícil, paga e dá mais fama ("oscar bait")
//                 nada      = normal
//
//  REGRA: só títulos e marcas. NUNCA nome de ator/atriz ou pessoa real.
// ============================================================

const DIFICULDADE = {
    facil: { chance: 0.12, ganho: 0.8, fama: 0.8, rotulo: '🟢 fácil' },
    normal: { chance: 0, ganho: 1, fama: 1, rotulo: '🟡 normal' },
    dificil: { chance: -0.1, ganho: 1.5, fama: 1.3, rotulo: '🔴 difícil' },
};

const OBRAS = {
    comercial: [
        ['Coca-Cola', 'Abriu a garrafa no comercial de Natal e o caminhão iluminado passou atrás de você', 'facil'],
        ["McDonald's", 'Mordeu o hambúrguer 41 vezes até o diretor aprovar a cara de felicidade'],
        ['Nike', 'Correu 12 km na chuva pro comercial e no final só usaram 2 segundos'],
        ['Havaianas', 'Fez o comercial na praia e todo mundo agora te chama de "o(a) do chinelo"', 'facil'],
        ['Guaraná Antarctica', 'Gritou "pipoca e guaraná" com tanta emoção que viralizou'],
        ['Nubank', 'Fez o comercial roxinho e ganhou um cartão de brinde (sem limite, claro)'],
        ['iFood', 'Fez o entregador que chega antes do pedido sair da cozinha'],
        ['Doritos', 'Comeu 14 pacotes no set e ficou com os dedos laranja por uma semana'],
        ['Casas Bahia', 'Gritou "quer pagar quanto?" e acordou o prédio inteiro', 'facil'],
        ['margarina', 'Sorriu comendo pão com margarina 38 vezes até a família perfeita ficar pronta', 'facil'],
    ],
    teatro: [
        ['Wicked', 'Voou pendurado(a) numa vassoura cantando no agudo e a plateia levantou', 'dificil'],
        ['O Fantasma da Ópera', 'O lustre caiu na hora certa e você cantou de máscara sem errar uma nota', 'dificil'],
        ['O Rei Leão (musical)', 'Levantou o filhote no alto da pedra e o teatro inteiro chorou'],
        ['Hamilton', 'Fez rap sobre história por 2 horas e meia sem tomar água'],
        ['Les Misérables', 'Cantou na barricada com uma bandeira na mão e ninguém segurou o choro', 'dificil'],
        ['Romeu e Julieta', 'Fez a cena da sacada e a plateia gritou "não toma o veneno!"'],
        ['O Auto da Compadecida (peça)', 'Fez o João Grilo e quando perguntaram como, respondeu "não sei, só sei que foi assim"', 'facil'],
        ['Hamlet', 'Segurou a caveira, perguntou "ser ou não ser" e um tio na plateia respondeu "ser"'],
        ['Peça da escola', 'Fez a árvore nº 3 e mesmo assim roubou a cena', 'facil'],
    ],
    webserie: [
        ['Esquete de comédia', 'Fez o "amigo que sempre se ferra" e virou meme no grupo da família', 'facil'],
        ['Série de terror no TikTok', 'Gravou no escuro com a lanterna do celular e 3 milhões tomaram susto'],
        ['Novelinha vertical', 'Fez a mocinha(o) traída(o) em 80 episódios de 1 minuto'],
        ['Pegadinha no YouTube', 'Fingiu ser estátua na praça e assustou 200 pessoas', 'facil'],
        ['Websérie de RPG', 'Narrou uma campanha inteira de dragão com voz de mago velho'],
    ],
    dublagem: [
        ['Naruto', 'Gritou "RASENGAN" por 4 minutos e ficou sem voz até o Ano Novo'],
        ['Dragon Ball', 'Carregou um Kamehameha por 3 episódios seguidos', 'dificil'],
        ['Bob Esponja', 'Fez a risada do Bob tão perfeita que o estúdio teve que dar pausa', 'facil'],
        ['Shrek', 'Dublou o burro falando sem parar e ninguém conseguiu te interromper'],
        ['One Piece', 'Gritou "EU VOU SER O REI DOS PIRATAS" e o vizinho chamou a polícia'],
        ['Pokémon (anime)', 'Dublou o Pikachu: só falou "pika pika" e ganhou cachê cheio', 'facil'],
        ['Toy Story', 'Gritou "ao infinito e além" e todo adulto no estúdio voltou a ter 7 anos'],
        ['Divertida Mente', 'Fez a voz da Ansiedade tão bem que o diretor precisou deitar'],
    ],
    reality: [
        ['BBB', 'Brigou na prova do líder, fez discurso no paredão e virou o assunto do país', 'dificil'],
        ['A Fazenda', 'Tratou das galinhas às 5 da manhã e ainda arrumou treta com o peão'],
        ['Casamento às Cegas', 'Noivou com alguém que nunca viu e no altar disse "aceito... eu acho"'],
        ['MasterChef', 'Fez um risoto e o jurado provou em silêncio por 30 segundos', 'dificil'],
        ['De Férias com o Ex', 'Encontrou 4 ex na mesma mansão e sobreviveu'],
        ['Ilha da Tentação', 'Resistiu à tentação por 3 episódios (o recorde da temporada)', 'facil'],
    ],
    novela: [
        ['Avenida Brasil', 'Fez a vilã(o) e o país parou pra ver você ser desmascarada(o)', 'dificil'],
        ['O Clone', 'Disse "não é brinquedo não" e virou bordão nacional'],
        ['Senhora do Destino', 'Fez a cena do bebê roubado e o Brasil inteiro chorou'],
        ['Pantanal', 'Gravou no rio com onça de verdade por perto. Cachê de insalubridade'],
        ['Vale Tudo', 'Seu personagem deu golpe em todo mundo e fugiu de jatinho. Audiência recorde'],
        ['Caminho das Índias', 'Dançou com uma jarra na cabeça e disse "are baba" em todas as cenas', 'facil'],
        ['Novela das 6 de época', 'Usou peruca empoada e vestido de 15 kg num calor de 38 graus'],
    ],
    serie: [
        ['Stranger Things', 'Brigou com um monstro do Mundo Invertido usando só um walkie-talkie'],
        ['Round 6', 'Passou no "batatinha frita 1, 2, 3" sem mexer um cílio', 'dificil'],
        ['La Casa de Papel', 'Usou macacão vermelho e máscara e cantou "Bella Ciao" no cofre'],
        ['Wandinha', 'Dançou aquela dança estranha no baile e travou a internet', 'facil'],
        ['The Last of Us', 'Fugiu de fungo-zumbi carregando uma mochila de 20 kg', 'dificil'],
        ['Bridgerton', 'Dançou valsa em 14 bailes e foi a fofoca da temporada'],
        ['The Boys', 'Fez o super-herói que parece bonzinho mas não é'],
        ['Sintonia', 'Fez o MC da quebrada e a música da série virou hit de verdade'],
    ],
    filme: [
        ['Cidade de Deus', 'Fez a cena da galinha fugindo e virou cena clássica', 'dificil'],
        ['Tropa de Elite', 'Gritou "pede pra sair" tão alto que o figurante pediu mesmo', 'dificil'],
        ['Central do Brasil', 'Fez a cena na estação e todo mundo saiu do cinema chorando', 'dificil'],
        ['O Auto da Compadecida', 'Fez o Chicó e contou a história do cavalo bento sem rir', 'facil'],
        ['Minha Mãe é uma Peça', 'Fez a mãe barraqueira e os cinemas ficaram lotados no feriado', 'facil'],
        ['Ainda Estou Aqui', 'Fez uma cena de silêncio de 3 minutos e ganhou prêmio na França', 'dificil'],
        ['Bacurau', 'Defendeu a cidade no sertão e a crítica gringa pirou'],
        ['Que Horas Ela Volta?', 'Entrou na piscina proibida e o cinema inteiro aplaudiu'],
        ['Filme de terror nacional', 'Gritou tão bem que quebraram o microfone', 'facil'],
    ],
    hollywood: [
        ["Five Nights at Freddy's", 'Fez o segurança nº 2 e passou o filme inteiro fugindo de um urso animatrônico', 'facil'],
        ['Barbie', 'Fez a versão brasileira: rosa da cabeça aos pés, e o figurino era tudo', 'facil'],
        ['Vingadores: Ultimato', 'Apareceu na batalha final por 3 segundos e o cinema gritou'],
        ['Homem-Aranha', 'Ficou pendurado(a) de cabeça pra baixo 6 horas pra cena do beijo'],
        ['Titanic', 'Abriu os braços na ponta do navio e ninguém conseguiu soltar a porta', 'dificil'],
        ['Avatar', 'Ficou 9 horas pintado(a) de azul e aprendeu a língua dos Na\'vi'],
        ['Duna', 'Ficou 8 horas enterrado(a) na areia esperando o verme gigante passar'],
        ['Duna: Parte Dois', 'Atravessou o deserto montado(a) num verme gigante', 'dificil'],
        ['A Odisseia', 'Passou 10 anos voltando pra casa (no set). Já falam em Oscar', 'dificil'],
        ['Interestelar', 'Fez o astronauta que vê 23 anos de mensagens chegando e chorou em todas', 'dificil'],
        ['Oppenheimer', 'Encarou a explosão sem piscar. A Academia já separou sua estatueta', 'dificil'],
        ['A Origem', 'Entrou num sonho dentro de um sonho e até agora ninguém sabe se o pião parou'],
        ['Uma Batalha Após a Outra', 'Rodou o filme inteiro de roupão. Crítica: "a atuação do ano"', 'dificil'],
        ['Batman: O Cavaleiro das Trevas', 'Fez o vilão e a plateia aplaudiu de pé', 'dificil'],
        ['Tenet', 'Gravou de trás pra frente e decorou as falas ao contrário'],
        ['Wicked (filme)', 'Cantou voando de vassoura e quebrou a bilheteria'],
    ],
    oscar: [
        ['Melhor Atuação', 'Subiu no palco, tropeçou no vestido(terno) e mesmo assim levou a estatueta 🏆', 'dificil'],
        ['Melhor Atuação Coadjuvante', 'Roubou a cena do protagonista e levou o Oscar pra casa 🏆'],
        ['Melhor Elenco', 'Subiu com o elenco inteiro e agradeceu ao Orelha no discurso 🏆', 'facil'],
        ['Melhor Filme (como produtor)', 'Abriu o envelope, era o seu filme, e a plateia ficou 10 minutos de pé 🏆', 'dificil'],
    ],
};

// Acha a obra pelo nome (ou parte dele, sem acento). Devolve o índice ou -1.
const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
function acharObra(tipo, texto) {
    const lista = OBRAS[tipo] || [];
    const busca = semAcento(texto).replace(/(2|parte2)$/, 'partedois'); // "duna 2" → Duna: Parte Dois
    if (!busca) return -1;
    let i = lista.findIndex(([nome]) => semAcento(nome) === busca);
    if (i < 0) i = lista.findIndex(([nome]) => semAcento(nome).includes(busca));
    return i;
}
const dificuldadeDe = (obra) => DIFICULDADE[obra[2] || 'normal'];

// Perdeu o Oscar: frase própria (as do teste normal não combinam com a cerimônia)
const FRASES_PERDEU_OSCAR = [
    'Perdeu pra um filme que ninguém do grupo assistiu',
    'Leram o envelope errado, você subiu no palco... e tiveram que te tirar de lá',
    'Bateu palma sorrindo pro vencedor, mas por dentro tava chorando',
    'Seu discurso de 12 minutos já estava pronto no bolso. Fica pra próxima',
];

module.exports = { OBRAS, DIFICULDADE, acharObra, dificuldadeDe, FRASES_PERDEU_OSCAR };
