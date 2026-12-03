// Dados de balanceamento do protótipo "Porto do Farol".
// Todos os valores de produção são POR MINUTO de jogo.

export const TW = 64;   // largura do losango do tile (px de mundo)
export const TH = 32;   // altura do losango do tile
export const MAP = 30;  // mapa 30x30 tiles (ilha principal + ilhas para expandir)

export const ILHA = { min: 4, max: 19 };                      // terra firme
export const AREA_INICIAL = { x0: 9, y0: 9, x1: 19, y1: 19 }; // começa liberada

// Terrenos para expandir (custo cresce 1,8x a cada lote comprado)
// Os 3 primeiros ficam na ilha principal (custo 1000 x 1,8^k, 1 por nível da Prefeitura).
// Os demais são ILHAS novas, separadas por um canal de água (assim a costa antiga continua costa):
//   ponte: onde fica a ponte (2x2 sobre o canal) que liga a ilha, ao ser explorada
//   ilha: true -> o próprio lote é terra firme · custo/tempo fixos · req: exigências mínimas
export const LOTES = [
  { id: 'oeste', nome: 'Falésias do Oeste', x0: 4, y0: 9, x1: 8, y1: 19 },
  { id: 'leste', nome: 'Platô dos Canhões', x0: 9, y0: 4, x1: 19, y1: 8 },
  { id: 'corvos', nome: 'Enseada dos Corvos', x0: 4, y0: 4, x1: 8, y1: 8 },
  { id: 'baia', ponte: { x: 20, y: 14, eixo: 'x' }, nome: 'Baía dos Navios', ilha: true, x0: 22, y0: 9, x1: 27, y1: 19,
    custo: { moedas: 2500, madeira: 300 }, tempo: 1800, req: { pf: 2, pop: 30 }, dica: 'Costa aberta: bom lugar para a Bateria de Canhões.' },
  { id: 'sal', ponte: { x: 14, y: 20, eixo: 'y' }, nome: 'Ilhota do Sal', ilha: true, x0: 9, y0: 22, x1: 19, y1: 26,
    custo: { moedas: 3000, madeira: 350 }, tempo: 2400, req: { pf: 2, pop: 40 }, dica: 'Ilha comprida, boa para indústria e alambiques.' },
  { id: 'boemia', ponte: { x: 20, y: 24, eixo: 'x' }, nome: 'Bairro da Boêmia', ilha: true, x0: 22, y0: 22, x1: 27, y1: 27,
    custo: { moedas: 6000, madeira: 600 }, tempo: 3600, req: { pf: 3, pop: 60 }, dica: 'Afastado das casas: ideal para a vida noturna.' },
  { id: 'gaivotas', ponte: { x: 20, y: 5, eixo: 'x' }, nome: 'Cabo das Gaivotas', ilha: true, x0: 22, y0: 3, x1: 27, y1: 7,
    custo: { moedas: 8000, madeira: 800 }, tempo: 5400, req: { pf: 3, pop: 80 }, dica: 'Ponta mais distante do arquipélago.' },
];

// Prédios de lazer (o Alambique aumenta o lucro deles)
export const LAZER = ['taverna', 'casa_de_jogos', 'casa_de_shows', 'bar_velho'];

// Ordem do menu de construção
export const MENU = ['casebre', 'cais', 'serraria', 'feira', 'moinho', 'estaleiro', 'taverna', 'bar_velho', 'clinica', 'guarda', 'igreja', 'pista', 'farol',
  'quartel', 'fronteira', 'prisao', 'termas', 'alambique', 'casa_de_jogos', 'teatro', 'casa_de_shows', 'bateria_de_canhoes',
  'arvore', 'pinheiro_alto', 'arvore_frutas', 'sebe', 'estufa', 'lampiao', 'calcada', 'barris', 'corvo', 'boneco', 'natal', 'criancas', 'chafariz'];

// max: quantidade permitida por nível da Prefeitura [PF1, PF2, PF3]
export const B = {
  prefeitura: {
    nome: 'Prefeitura', size: 3, emoji: '🏛️', imgs: ['prefeitura_1', 'prefeitura_2', 'prefeitura_3'],
    parede: '#c9cfe6', lado: '#9aa3c7', telhado: '#5a6fb0', altura: 46, jobs: 2,
    niveis: [
      { custo: {}, tempo: 0 },
      { custo: { moedas: 1500, madeira: 150 }, tempo: 1800 },
      { custo: { moedas: 5000, madeira: 400 }, tempo: 7200 },
    ],
    desc: 'Coração da cidade. Junta os impostos e destrava novos prédios a cada nível.',
  },
  casebre: {
    nome: ['Casebre', 'Casa', 'Sobrado'], size: 2, emoji: '🏠', imgs: ['casebre', 'casa', 'casa'],
    parede: '#b58560', lado: '#8a6246', telhado: '#7a4a3a', altura: 24,
    custo: { moedas: 50 }, tempo: 10, pop: [8, 18, 30], unlock: 1, max: [4, 8, 14],
    resumo: '+8 moradores', desc: 'Moradia. Traz população, que trabalha e paga impostos.',
  },
  cais: {
    nome: 'Cais de pesca', size: 2, emoji: '🎣', img: 'cais_pesca', agua: true,
    parede: '#8a6246', lado: '#6b4a33', telhado: null, altura: 6,
    custo: { moedas: 80, madeira: 10 }, tempo: 30, jobs: 4, prod: { peixe: 5 }, poluicao: 1, unlock: 1, max: [1, 2, 3],
    resumo: '+5 peixe/min · precisa de água', desc: 'Pesca o peixe que alimenta a cidade. Precisa ficar encostado no mar.',
  },
  serraria: {
    nome: 'Serraria', size: 2, emoji: '🪚', img: 'serraria',
    parede: '#a9744c', lado: '#7e5536', telhado: '#5b3b2a', altura: 26,
    custo: { moedas: 120 }, tempo: 60, jobs: 5, prod: { madeira: 6 }, poluicao: 4, unlock: 1, max: [1, 2, 3],
    resumo: '+6 madeira/min · polui', desc: 'Produz madeira para obras. Gera empregos, mas reduz o Ambiente.',
  },
  feira: {
    nome: 'Feira', size: 2, emoji: '🛒', img: 'feira',
    parede: '#e9dcc2', lado: '#c7b694', telhado: '#c0473f', listrado: true, altura: 18,
    custo: { moedas: 200, madeira: 20 }, tempo: 120, jobs: 6, prod: { moedas: 8 }, fel: 3, unlock: 1, max: [1, 2, 3],
    resumo: '+8 moedas/min · +Felicidade', desc: 'Comércio que gera moedas e anima a população.',
  },
  taverna: {
    nome: 'Taverna', size: 2, emoji: '🍺', img: 'taverna',
    parede: '#d8b98a', lado: '#a98a5c', telhado: '#6a3f6e', altura: 30,
    custo: { moedas: 350, madeira: 40 }, tempo: 300, jobs: 5, prod: { moedas: 12 }, fel: 5, seg: -3, unlock: 2, max: [0, 1, 2],
    resumo: '+12 moedas/min · +Felicidade · −Segurança', desc: 'Dá dinheiro e alegria, mas atrai confusão: reduz a Segurança.',
  },
  clinica: {
    nome: 'Clínica', size: 2, emoji: '🏥', img: 'clinica', cobre: 'saude', raio: 6, manut: 2,
    parede: '#f2f4fb', lado: '#c9cfe6', telhado: '#3b6fd1', cruz: true, altura: 30,
    custo: { moedas: 500, madeira: 60 }, tempo: 600, jobs: 6, unlock: 2, max: [0, 1, 2],
    resumo: 'Saúde em raio de 6 · custa 2 moedas/min', desc: 'Protege a saúde das casas ao redor (raio 6). Evita epidemias.',
  },
  guarda: {
    nome: 'Torre da guarda', size: 2, emoji: '🛡️', img: 'guarda', cobre: 'seguranca', raio: 6, manut: 2, defesa: 1,
    parede: '#9aa3b5', lado: '#727b90', telhado: '#2e3a5c', altura: 34,
    custo: { moedas: 500, madeira: 60 }, tempo: 600, jobs: 5, unlock: 2, max: [0, 1, 2],
    resumo: 'Segurança em raio de 6 · custa 2 moedas/min', desc: 'Protege as casas ao redor (raio 6) contra roubos.',
  },
  moinho: {
    nome: 'Moinho', size: 2, emoji: '🌾', img: 'moinho', comida: 0.2,
    parede: '#e9e4d8', lado: '#bfb8a8', telhado: '#5b3b2a', altura: 34,
    custo: { moedas: 300, madeira: 60 }, tempo: 600, jobs: 3, unlock: 2, max: [0, 1, 2],
    resumo: '−20% no consumo de peixe', desc: 'Faz pão para a vila: a população passa a comer menos peixe (até −40% com dois moinhos).',
  },
  estaleiro: {
    nome: 'Estaleiro', size: 2, emoji: '⛵', img: 'estaleiro', agua: true,
    parede: '#8a6246', lado: '#6b4a33', telhado: '#5b3b2a', altura: 22,
    custo: { moedas: 400, madeira: 80 }, tempo: 900, jobs: 6, prod: { moedas: 10 }, poluicao: 2, unlock: 2, max: [0, 1, 2],
    resumo: '+10 moedas/min · precisa de água', desc: 'Constrói e conserta barcos para vender. Precisa ficar encostado no mar.',
  },
  igreja: {
    nome: 'Igreja', size: 2, emoji: '⛪', img: 'igreja', manut: 1,
    parede: '#e9e4d8', lado: '#bfb8a8', telhado: '#a8473c', altura: 32,
    custo: { moedas: 600, madeira: 80 }, tempo: 1200, jobs: 2, fel: 6, unlock: 2, max: [0, 1, 1],
    resumo: '+Felicidade · custa 1 moeda/min', desc: 'Reúne a comunidade e deixa a vila mais feliz.',
  },
  pista: {
    nome: 'Pista de patinação', size: 3, emoji: '⛸️', img: 'pista_gelo', manut: 2,
    parede: '#bfe3f5', lado: '#8fb9d1', telhado: null, altura: 8,
    custo: { moedas: 1500, madeira: 150 }, tempo: 3600, jobs: 2, fel: 9, unlock: 3, max: [0, 0, 1],
    resumo: '+Felicidade · custa 2 moedas/min', desc: 'Diversão de inverno para todas as idades. Grande alegria para a vila.',
  },
  farol: {
    nome: 'Farol', size: 1, emoji: '🗼', img: 'farol', agua: true,
    parede: '#f2f4fb', lado: '#c9cfe6', telhado: '#c0473f', farol: true, altura: 64,
    custo: { moedas: 2500, madeira: 100 }, tempo: 7200, jobs: 4, fel: 6, unlock: 3, max: [0, 0, 1],
    resumo: '+Felicidade · marco da cidade', desc: 'O orgulho do porto. Atrai visitantes e anima a cidade. Precisa ficar na costa.',
  },
  // ---------- expansão: fronteira, lazer, ordem e defesa ----------
  // campos novos: saude (+/− no indicador) · consome: {recurso: por minuto} (para sem estoque) · lazer
  // defesa (contra piratas) · contem (fração das brigas que a prisão segura) · precisaSeg (pune se não houver guarda perto)
  bar_velho: {
    nome: 'Bar Velho', size: 2, emoji: '🍻', img: 'bar_velho',
    parede: '#b58560', lado: '#8a6246', telhado: '#7a6a5a', altura: 22,
    custo: { moedas: 150, madeira: 20 }, tempo: 120, jobs: 3, prod: { moedas: 5 }, fel: 4, seg: -2, saude: -1, unlock: 1, max: [1, 2, 3],
    resumo: '+5 moedas/min · +Felicidade · −Segurança e Saúde leve', desc: 'Lazer barato e popular: alegria rápida, um pouco de dinheiro e algumas brigas.',
  },
  fronteira: {
    nome: 'Guarita de Fronteira', size: 2, emoji: '🛂', img: 'fronteira', agua: true, manut: 1,
    parede: '#9aa3b5', lado: '#727b90', telhado: '#2e3a5c', altura: 26,
    custo: { moedas: 400, madeira: 80 }, tempo: 900, jobs: 3, seg: 2, unlock: 2, max: [0, 1, 1],
    resumo: 'Controla imigrantes · precisa de água', desc: 'Decide quem desembarca: aceitar todos, triagem com quarentena (Clínica + Guarda) ou recusar.',
  },
  prisao: {
    nome: 'Prisão', size: 2, emoji: '⛓️', img: 'prisao', manut: 3, contem: 0.5,
    parede: '#6f6a66', lado: '#4f4b48', telhado: '#2e2a28', altura: 32,
    custo: { moedas: 1200, madeira: 200 }, tempo: 2400, jobs: 5, seg: 8, unlock: 2, max: [0, 1, 1],
    resumo: '+Segurança · segura metade das brigas do lazer', desc: 'Mantém a ordem: aumenta a Segurança e reduz pela metade o efeito negativo das áreas boêmias.',
  },
  termas: {
    nome: 'Casa de Banhos', size: 2, emoji: '♨️', img: 'termas', consome: { madeira: 3 },
    parede: '#d8b98a', lado: '#a98a5c', telhado: '#5b3b2a', altura: 28,
    custo: { moedas: 800, madeira: 100 }, tempo: 1800, jobs: 4, fel: 5, saude: 8, unlock: 2, max: [0, 1, 2],
    resumo: '+Saúde e Felicidade · queima 3 madeira/min', desc: 'Banhos quentes no inverno. Só funciona enquanto houver madeira para aquecer a água.',
  },
  alambique: {
    nome: 'Alambique', size: 2, emoji: '🥃', img: 'alambique', alambique: true,
    parede: '#b58560', lado: '#8a6246', telhado: '#5b3b2a', altura: 28,
    custo: { moedas: 700, madeira: 120 }, tempo: 1800, jobs: 5, prod: { moedas: 6 }, poluicao: 2, unlock: 2, max: [0, 1, 1],
    resumo: 'Lazer rende +30% · −Saúde sem Clínica', desc: 'Destila bebidas para tavernas e casas de lazer (+30% de lucro). Sem uma Clínica, a bebedeira derruba a Saúde.',
  },
  casa_de_jogos: {
    nome: 'Casa de Jogos', size: 2, emoji: '🎲', img: 'casa_de_jogos',
    parede: '#8a6246', lado: '#6b4a33', telhado: '#3b2415', altura: 30,
    custo: { moedas: 900, madeira: 120 }, tempo: 1800, jobs: 6, prod: { moedas: 25 }, fel: 6, seg: -6, unlock: 2, max: [0, 1, 2],
    resumo: '+25 moedas/min · +Felicidade · −Segurança', desc: 'Muito dinheiro e diversão, mas atrai trapaceiros: reduz bastante a Segurança.',
  },
  teatro: {
    nome: 'Teatro Colonial', size: 2, emoji: '🎭', img: 'teatro', manut: 5,
    parede: '#e9e4d8', lado: '#bfb8a8', telhado: '#a8473c', altura: 36,
    custo: { moedas: 2500, madeira: 300 }, tempo: 5400, jobs: 6, fel: 12, unlock: 3, max: [0, 0, 1],
    resumo: '+Felicidade alta sem −Segurança · custa 5 moedas/min', desc: 'Cultura para a vila: grande alegria sem confusão. Caro para construir e manter.',
  },
  casa_de_shows: {
    nome: 'Casa de Shows', size: 2, emoji: '🎻', img: 'casa_de_shows', precisaSeg: true,
    parede: '#8a6246', lado: '#6b4a33', telhado: '#3b2415', altura: 30,
    custo: { moedas: 1500, madeira: 200 }, tempo: 2700, jobs: 8, prod: { moedas: 30 }, fel: 10, seg: -8, unlock: 3, max: [0, 0, 1],
    resumo: '+30 moedas/min (+50% à noite) · −Segurança', desc: 'Música até de madrugada. Rende mais à noite e precisa de uma Torre da guarda ou Prisão por perto.',
  },
  bateria_de_canhoes: {
    nome: 'Bateria de Canhões', size: 2, emoji: '💣', img: 'bateria_de_canhoes', agua: true, defesa: 3, manut: 3,
    parede: '#6f6a66', lado: '#4f4b48', telhado: null, altura: 18,
    custo: { moedas: 1800, madeira: 250 }, tempo: 3600, jobs: 6, seg: 4, unlock: 3, max: [0, 0, 2],
    resumo: 'Defesa forte contra piratas · precisa de água', desc: 'Canhões na costa: repelem ataques piratas com muito mais chance.',
  },
  // ---------- verde: limpam o ar (+Ambiente) ----------
  pinheiro_alto: {
    nome: 'Pinheiro alto', size: 1, emoji: '🌲', img: 'pinheiro_alto', deco: true, verde: 3,
    custo: { moedas: 60 }, tempo: 10, unlock: 1, max: [6, 12, 20],
    resumo: '+3 Ambiente', desc: 'Pinheiro grande: limpa mais o ar que o pinheiro comum.',
  },
  arvore_frutas: {
    nome: 'Azevinho', size: 1, emoji: '🌳', img: 'arvore_frutas', deco: true, verde: 3, fel: 0.5,
    custo: { moedas: 80 }, tempo: 10, unlock: 1, max: [4, 8, 14],
    resumo: '+3 Ambiente · +Felicidade leve', desc: 'Árvore de frutinhas vermelhas: limpa o ar e alegra a rua.',
  },
  sebe: {
    nome: 'Sebe viva', size: 2, emoji: '🌿', img: 'sebe', deco: true, verde: 5,
    custo: { moedas: 120 }, tempo: 20, unlock: 2, max: [0, 6, 12],
    resumo: '+5 Ambiente', desc: 'Cerca de arbustos: filtra a fumaça das fábricas e serrarias.',
  },
  estufa: {
    nome: 'Estufa', size: 2, emoji: '🪴', img: 'estufa', verde: 10, saude: 2, comida: 0.1,
    parede: '#cfe8d8', lado: '#9fc7b0', telhado: '#3b2415', altura: 24,
    custo: { moedas: 600, madeira: 80 }, tempo: 1200, jobs: 3, unlock: 2, max: [0, 1, 2],
    resumo: '+10 Ambiente · +Saúde · −10% peixe', desc: 'Plantas o ano todo: limpa muito o ar, dá verduras (a vila come menos peixe) e melhora a saúde.',
  },
  quartel: {
    nome: 'Quartel', size: 2, emoji: '🏰', img: 'quartel', manut: 2,
    parede: '#8f8a84', lado: '#6a6560', telhado: '#7a3b2e', altura: 30,
    custo: { moedas: 600, madeira: 120 }, tempo: 1200, jobs: 4, seg: 3, unlock: 2, max: [0, 1, 1],
    resumo: 'Treina soldados, arqueiros e mosqueteiros', desc: 'Treina as tropas da arena. Cada nível do Quartel deixa as tropas mais fortes e aumenta a capacidade.',
  },
  arvore: {
    nome: 'Pinheiro', size: 1, emoji: '🌲', img: 'arvore', deco: true, verde: 2,
    custo: { moedas: 30 }, tempo: 5, unlock: 1, max: [10, 20, 30],
    resumo: '+Ambiente', desc: 'Decoração que melhora o Ambiente.',
  },
  lampiao: {
    nome: 'Lampião', size: 1, emoji: '🏮', img: 'lampiao', deco: true, seg: 1,
    custo: { moedas: 40 }, tempo: 5, unlock: 1, max: [6, 12, 20],
    resumo: '+1 Segurança', desc: 'Ilumina as ruas: um pouco mais de Segurança.',
  },
  calcada: {
    nome: 'Calçada', size: 1, emoji: '🧱', img: 'calcada', deco: true, piso: true,
    custo: { moedas: 15 }, tempo: 3, unlock: 1, max: [20, 40, 60],
    resumo: 'Caminho de pedra', desc: 'Calçada de pedra para ligar os prédios. Os moradores passeiam por ela.',
  },
  barris: {
    nome: 'Barris', size: 1, emoji: '🛢️', img: 'barris', deco: true,
    custo: { moedas: 40 }, tempo: 5, unlock: 1, max: [3, 6, 10],
    resumo: '+Felicidade (decoração)', desc: 'Barris e caixotes do porto.',
  },
  corvo: {
    nome: 'Cerca do corvo', size: 1, emoji: '🐦‍⬛', img: 'corvo_cerca', deco: true,
    custo: { moedas: 30 }, tempo: 5, unlock: 1, max: [3, 6, 10],
    resumo: '+Felicidade (decoração)', desc: 'Um corvo curioso que vigia a vila.',
  },
  boneco: {
    nome: 'Boneco de neve', size: 1, emoji: '⛄', img: 'boneco_neve', deco: true, fel: 1,
    custo: { moedas: 60 }, tempo: 5, unlock: 1, max: [2, 4, 6],
    resumo: '+1 Felicidade', desc: 'As crianças adoram.',
  },
  natal: {
    nome: 'Árvore de Natal', size: 1, emoji: '🎄', img: 'arvore_natal', deco: true, fel: 2,
    custo: { moedas: 150 }, tempo: 10, unlock: 1, max: [1, 2, 3],
    resumo: '+2 Felicidade', desc: 'Enfeitada e cheia de presentes.',
  },
  criancas: {
    nome: 'Guerra de neve', size: 1, emoji: '❄️', img: 'criancas_neve', deco: true, fel: 2,
    custo: { moedas: 120 }, tempo: 10, unlock: 2, max: [0, 2, 3],
    resumo: '+2 Felicidade', desc: 'Crianças brincando na neve: sinal de uma vila feliz.',
  },
  chafariz: {
    nome: 'Chafariz', size: 2, emoji: '⛲', img: 'chafariz', deco: true, fel: 3, verde: 2,
    custo: { moedas: 400, madeira: 20 }, tempo: 60, unlock: 2, max: [0, 1, 2],
    resumo: '+3 Felicidade · +Ambiente', desc: 'Um chafariz congelado no centro da praça.',
  },
};

// Moradores que passeiam pela vila: aparecem quando existe o prédio de onde eles vêm.
// olha: 1 = a arte olha para a direita; −1 = para a esquerda. alt = altura em px de mundo.
export const MORADORES = [
  { img: 'npc_lenhador', de: 'serraria', alt: 40, olha: -1, vel: 0.55 },
  { img: 'npc_pescadora', de: 'cais', alt: 38, olha: 1, vel: 0.6 },
  { img: 'npc_pescador', de: 'estaleiro', alt: 38, olha: -1, vel: 0.6 },
  { img: 'npc_medica', de: 'clinica', alt: 38, olha: 1, vel: 0.65 },
  { img: 'npc_cachorro', pop: 12, alt: 20, olha: -1, vel: 1.1 },
];

// Cidades fictícias para o ranking do protótipo
// ind: [economia, saude, seguranca, felicidade, ambiente]
export const NPC = [
  { nome: 'Vila Nova do Mar', pop: 140, ind: [66, 72, 61, 68, 58], renda: 95 },
  { nome: 'Porto das Gaivotas', pop: 95, ind: [58, 64, 70, 62, 66], renda: 60 },
  { nome: 'Baía do Bacalhau', pop: 210, ind: [74, 55, 52, 57, 44], renda: 160 },
  { nome: 'São Jacinto da Costa', pop: 60, ind: [50, 68, 75, 71, 72], renda: 34 },
  { nome: 'Ilha da Bruma', pop: 33, ind: [45, 60, 64, 63, 80], renda: 18 },
  { nome: 'Recife dos Corsários', pop: 120, ind: [70, 48, 35, 55, 50], renda: 110 },
  { nome: 'Cais do Norte', pop: 18, ind: [40, 55, 58, 56, 74], renda: 9 },
  { nome: 'Vila do Sal', pop: 75, ind: [55, 62, 60, 60, 60], renda: 45 },
];

export const PACOTES = [
  { nome: 'Punhado', gemas: 80, preco: 'R$ 5,90' },
  { nome: 'Saco', gemas: 450, preco: 'R$ 27,90', bonus: '+12%' },
  { nome: 'Baú', gemas: 950, preco: 'R$ 54,90', bonus: '+19%' },
  { nome: 'Cofre', gemas: 2000, preco: 'R$ 109,90', bonus: '+25%' },
];

// ---------- eventos marítimos (pop-ups de decisão) ----------
// prazo: segundos de jogo até a consequência automática, se ninguém decidir
// ---------- tropas (treinadas no Quartel) ----------
// atk/def/vida por unidade · nivel do Quartel multiplica: +25% por nível · quartel: nível mínimo do Quartel
export const TROPAS = {
  soldado: { nome: 'Soldado', emoji: '🗡️', img: 'tropa_soldado', custo: { moedas: 30, peixe: 5 }, tempo: 30, atk: 3, def: 2, vida: 10, quartel: 1 },
  arqueiro: { nome: 'Arqueiro', emoji: '🏹', img: 'tropa_arqueiro', custo: { moedas: 50, madeira: 10 }, tempo: 60, atk: 4, def: 1, vida: 6, quartel: 1 },
  mosqueteiro: { nome: 'Mosqueteiro', emoji: '🔫', img: 'tropa_mosqueteiro', custo: { moedas: 120, madeira: 20 }, tempo: 180, atk: 8, def: 3, vida: 14, quartel: 2 },
};
export const VAGAS_QUARTEL = 20; // vagas por nível do Quartel

export const EVENTOS = {
  pirata: { titulo: 'Piratas à vista!', img: 'navio_pirata', prazo: 180 },
  imigrantes: { titulo: 'Navio de imigrantes', img: 'navio_imigrantes', prazo: 240 },
  negreiro: { titulo: 'Um navio negreiro no porto', img: 'navio_negreiro', prazo: 240 },
};
