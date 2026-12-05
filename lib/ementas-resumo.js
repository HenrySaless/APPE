function normalizeLookupText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripTurmaSuffix(normalizedTitle) {
  return normalizedTitle
    .replace(/\b(turma|t)\s*\d+\b/g, '')
    .replace(/\bmodulo\s+(i|ii|iii|iv|1|2|3|4)\b/g, '')
    .replace(/\bnivel\s+(i|ii|1|2)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const EMENTAS_RESUMO = [
  {
    id: 'atencao-populacao-lgbti',
    title: 'Procedimentos na Atenção à População LGBTI no Sistema Prisional',
    aliases: ['atencao a populacao lgbti', 'populacao lgbti', 'lgbti'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Policiais Penais e servidores do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Capacitação sobre direitos humanos, diversidade sexual e de gênero para padronizar o atendimento e prevenir a LGBTIfobia institucional nas unidades prisionais.',
    topicos: [
      'Conceitos de sexualidade, orientação sexual e identidade de gênero.',
      'Protocolos da Nota Técnica nº 60/2019-DEPEN/MJ e BI nº 25/19-SERES/PE.',
      'Procedimentos na porta de entrada, revista pessoal, saúde e assistências.',
    ],
  },
  {
    id: 'aph-tatico',
    title: 'Atendimento Pré-Hospitalar Tático – APH TÁTICO',
    aliases: ['aph tatico', 'atendimento pre hospitalar tatico'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais de Pernambuco (servidor da ativa)',
    resumo: 'Treinamento emergencial de suporte de vida para autoatendimento e socorro a colegas feridos em ambientes hostis ou sob confronto armado até a evacuação.',
    topicos: [
      'Protocolo TCCC/TC3 e mnemônico M.A.R.C.H. (hemorragias, vias aéreas, respiração, choque, hipotermia).',
      'Atendimento em 3 fases: confronto armado, campo tático e evacuação.',
      'Prática com torniquetes táticos, arrasto, maca tática e simulação em viatura.',
    ],
  },
  {
    id: 'operador-calibre-12',
    title: 'Operador de Calibre 12 Básico',
    aliases: ['calibre 12', 'operador de calibre 12'],
    formato: 'Presencial · 8h (cronograma 16h/a)',
    publico: 'Policiais Penais e forças de segurança em plenas condições físicas e mentais',
    resumo: 'Curso técnico e tático para funcionamento mecânico, manutenção de 1º escalão, normas de segurança e emprego operacional da espingarda calibre 12.',
    topicos: [
      'Fundamentos legais e níveis do Uso Diferenciado da Força (UDF).',
      'Desmontagem, limpeza em 1º escalão, tipos de cartuchos e solução de panes.',
      'Condução, transição com arma curta via bandoleira, recargas e tiro real.',
    ],
  },
  {
    id: 'carabina-ctt-40',
    title: 'Carabina Calibre .40 Modelo CTT 40/TAURUS',
    aliases: ['ctt 40', 'carabina ctt', 'ctt.40'],
    formato: 'Presencial · 8h',
    publico: 'Policiais Penais com aptidão física/mental e apresentação da chefia',
    resumo: 'Capacitação prática e teórica para manuseio seguro, manutenção básica, solução de panes e tiro policial com a carabina Taurus CTT .40.',
    topicos: [
      'Nomenclatura de peças e desmontagem/montagem de 1º escalão.',
      'Procedimentos de Municiar, Alimentar e Carregar (MAC) e uso de bandoleira.',
      'Posições fundamentais de tiro e avaliação prática em estande (mínimo 60%).',
    ],
  },
  {
    id: 'carabina-t4',
    title: 'Carabina T4',
    aliases: ['carabina t4', 't4 5 56'],
    formato: 'Presencial · 8h',
    publico: 'Policiais Penais de PE sem restrição para arma de fogo e com anuência da chefia',
    resumo: 'Habilitação técnica para manutenção de 1º escalão, normas de segurança e emprego operacional da Carabina T4 calibre 5,56mm.',
    topicos: [
      'Regras de segurança em estande e especificidades da munição 5,56mm.',
      'Fundamentos do tiro policial e desmontagem/montagem em bancada.',
      'Solução das panes mais comuns e prática de disparos reais.',
    ],
  },
  {
    id: 'cqb-ambiente-confinado',
    title: 'Combate em Ambiente Confinado – CQB',
    aliases: ['combate em ambiente confinado', 'cqb'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais de Pernambuco (servidor da ativa)',
    resumo: 'Treinamento tático avançado de combate em espaços fechados (celas, corredores, escadas e pavilhões) focado em entradas táticas e contenção de ameaças.',
    topicos: [
      'Leitura de ângulos, abertura de portas/janelas e deslocamento com menor exposição.',
      'Imobilização tática, algemação e retenção de armas curtas e longas.',
      'Uso de armas de fogo e menos letais em espaços reduzidos e noções de APH.',
    ],
  },
  {
    id: 'combate-tatico-policial',
    title: 'Combate Tático Policial',
    aliases: ['combate tatico policial'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais e forças de segurança voluntários em plenas condições físicas/mentais',
    resumo: 'Capacitação em defesa pessoal policial, imobilizações, algemação e técnicas de retenção e contrarretenção de armas de fogo curtas e longas.',
    topicos: [
      'Uso Progressivo da Força, ciclo OODA, Combat Mindset e controle de estresse.',
      'Defesa pessoal, quedas controladas e algemação em pé e no solo.',
      'Retenção de arma no coldre e contrarretenção sob ataques em múltiplos ângulos.',
    ],
  },
  {
    id: 'condutor-viatura-policial',
    title: 'Curso de Condutor de Viatura Policial – Nível I',
    aliases: ['condutor de viatura', 'viatura policial'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais e forças de segurança com CNH categoria B ou superior válida',
    resumo: 'Formação técnica e prática para condução segura, defensiva, ofensiva e evasiva de viaturas oficiais, reduzindo sinistros e protegendo vidas.',
    topicos: [
      'Mecânica básica, sistemas críticos e check-list operacional da viatura.',
      'Legislação de trânsito aplicada a veículos de emergência e prioridades.',
      'Prática de slalom, corredor grego, garagem em K, derrapagem 90° e comboio.',
    ],
  },
  {
    id: 'conselho-disciplinar',
    title: 'Conselho Disciplinar',
    aliases: ['conselho disciplinar'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores das áreas meio e fim do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Curso jurídico-administrativo sobre instauração, processamento e julgamento de faltas disciplinares cometidas por pessoas privadas de liberdade.',
    topicos: [
      'Estrutura e funcionamento do Conselho Disciplinar Local e Permanente.',
      'Classificação típica das faltas, sanções, atenuantes e agravantes.',
      'Rito processual, prazos, contraditório e ampla defesa (LEP e Lei PE nº 15.755/16).',
    ],
  },
  {
    id: 'direito-policial-seguranca-juridica',
    title: 'Direito Policial e Segurança Jurídica-Administrativa',
    aliases: ['direito policial', 'seguranca juridica administrativa'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais de Pernambuco (servidor da ativa)',
    resumo: 'Estudo jurídico aplicado à atividade penitenciária para mitigar riscos de responsabilização cível, penal e administrativa nas ações operacionais.',
    topicos: [
      'Juridicidade, discricionariedade funcional e margem de apreciação policial.',
      'Conexão entre procedimento operacional (POP/uso da força) e respaldo legal.',
      'Redação de relatórios operacionais e boletins com retaguarda jurídica sólida.',
    ],
  },
  {
    id: 'direitos-humanos',
    title: 'Direitos Humanos',
    aliases: ['direitos humanos'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Policiais Penais e servidores do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Formação sobre fundamentos históricos, constitucionais e internacionais dos Direitos Humanos aplicados à custódia prisional e a grupos vulneráveis.',
    topicos: [
      'Dignidade da Pessoa Humana, DUDH/1948, Pacto de San José e CF/1988.',
      'Proteção a grupos vulneráveis (Idosos, PcD, Mulheres, ECA, Igualdade Racial, LGBTQIA+).',
      'Direitos na LEP, Lei de Tortura e regras sobre uso de algemas (SV nº 11).',
    ],
  },
  {
    id: 'drogadicao-dependencia-quimica',
    title: 'Drogadição e Dependência Química',
    aliases: ['drogadicao', 'dependencia quimica'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores das áreas meio e fim do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Capacitação sobre substâncias psicoativas, efeitos no organismo, estágios da dependência e estratégias de prevenção e redução de danos no sistema prisional.',
    topicos: [
      'Classificação das drogas (depressoras, estimulantes e perturbadoras do SNC).',
      'Diferença entre experimentação, uso, abuso e dependência química.',
      'Estratégias de prevenção e política de redução de danos no cárcere.',
    ],
  },
  {
    id: 'escolta-conducao-prisional',
    title: 'Escolta e Condução Prisional',
    aliases: ['escolta e conducao prisional', 'escolta prisional', 'conducao prisional'],
    formato: 'Presencial · 24h',
    publico: 'Policiais Penais / Agentes de Segurança Penitenciária (sem pré-requisito)',
    resumo: 'Treinamento operacional presencial sobre técnicas de algemação, imobilização tática, condução de presos e escolta armada externa.',
    topicos: [
      'Algemação e condução em pé, de joelhos e deitado; tecnologias menos letais.',
      'Composição da equipe de escolta, níveis de risco e contraemboscada.',
      'Imobilizações táticas, uso de tonfa PR-24 e simulação de escolta para audiências.',
    ],
  },
  {
    id: 'fluxo-presos-transtorno-mental',
    title: 'Fluxo dos Presos com Transtorno Mental',
    aliases: ['transtorno mental', 'presos com transtorno mental'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores das áreas meio e fim do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Curso sobre a Política Antimanicomial do Judiciário e os fluxos interinstitucionais de identificação e encaminhamento de custodiados com transtorno mental.',
    topicos: [
      'Diretrizes da Resolução CNJ nº 487/2023 e Lei Antimanicomial (Lei nº 10.216/01).',
      'Triagem preliminar e encaminhamento para exames de higidez mental.',
      'Articulação entre SEAP, TJPE, MP, Defensoria, RAPS, SUAS e EAP-Desinst.',
    ],
  },
  {
    id: 'gerenciamento-de-crises',
    title: 'Gerenciamento de Crises',
    aliases: ['gerenciamento de crises'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Policiais Penais (sem pré-requisito)',
    resumo: 'Estudo da doutrina estadual e nacional de gestão de eventos críticos, negociação policial e resposta a rebeliões em estabelecimentos prisionais.',
    topicos: [
      'Classificação de riscos, perímetros de segurança e as 4 alternativas táticas.',
      'Fundamentos da negociação, perfil do negociador e síndromes de Estocolmo/Londres.',
      'Gabinete de Crises (Decreto nº 33.782/09), POP em rebeliões e estudos de caso.',
    ],
  },
  {
    id: 'lei-abuso-de-autoridade',
    title: 'Lei de Abuso de Autoridade',
    aliases: ['abuso de autoridade', 'lei de abuso de autoridade'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores públicos do Sistema Prisional de Pernambuco',
    resumo: 'Análise técnico-jurídica da Lei nº 13.869/2019 e seus reflexos diretos nas rotinas de custódia, disciplina e execução penal.',
    topicos: [
      'Sujeitos ativo e passivo, dolo específico e tipificação dos crimes.',
      'Repercussões penais, civis e administrativas e efeitos da condenação.',
      'Procedimentos de investigação e processamento no CPP e Juizados Especiais.',
    ],
  },
  {
    id: 'lei-de-tortura',
    title: 'Lei de Tortura',
    aliases: ['lei de tortura'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores públicos do Sistema Prisional de Pernambuco',
    resumo: 'Capacitação jurídica e preventiva sobre a Lei nº 9.455/1997 para coibir práticas ilícitas e formar multiplicadores no combate à tortura.',
    topicos: [
      'Vedação constitucional à tortura e a tratamentos cruéis ou degradantes.',
      'Tipificação (inclusive tortura por omissão e tortura-castigo), sujeitos e penas.',
      'Distinção prática entre a Lei de Tortura e a Lei de Abuso de Autoridade.',
    ],
  },
  {
    id: 'manutencao-armas-de-fogo',
    title: 'Técnica em Manutenção de Armas de Fogo de Uso Policial (Calibres de Pistola)',
    aliases: ['manutencao de armas', 'armas de fogo'],
    formato: 'Presencial · 40h',
    publico: 'Policiais Penais de Pernambuco (servidor da ativa · 12 vagas)',
    resumo: 'Curso avançado de armeiro para diagnóstico de desgaste, desmontagem e manutenção de pistolas e carabinas em calibre de pistola usadas pela PPPE.',
    topicos: [
      'Mecânica de armas, balística interna, tribologia e limpeza química.',
      'Bancada prática em Glock, Taurus 24/7, Beretta 92 (PT940/PT100) e CTT40.',
      'Diagnóstico de desgaste de peças e teste de funcionamento em estande.',
    ],
  },
  {
    id: 'monitoramento-eletronico',
    title: 'Monitoramento Eletrônico de Pessoas',
    aliases: ['monitoramento eletronico', 'tornozeleira'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais de Pernambuco (sem pré-requisito)',
    resumo: 'Formação sobre legislação, funcionamento técnico das tornozeleiras eletrônicas e gestão do sistema de monitoração da Polícia Penal de PE.',
    topicos: [
      'Normativos: LEP, CPP, Maria da Penha, Decreto nº 7.627/11 e Res. CNJ nº 412/21.',
      'Perfis monitorados: execução penal, medidas cautelares e protetivas.',
      'Demonstração física de equipamentos, operação do software e integração policial.',
    ],
  },
  {
    id: 'pistola-glock-g22',
    title: 'Pistola Glock G22',
    aliases: ['glock g22', 'pistola glock'],
    formato: 'Presencial · 8h',
    publico: 'Policiais Penais de PE sem restrição para porte/uso de arma e com anuência da chefia',
    resumo: 'Curso técnico de habilitação para manuseio seguro, desmontagem, manutenção em 1º escalão e tiro policial com a Pistola Glock G22 calibre .40.',
    topicos: [
      'Regras de segurança no manuseio/estande e munições .40 da PPPE.',
      'Fundamentos do tiro policial (empunhadura, visada, gatilho e respiração).',
      'Desmontagem de 1º escalão, solução de panes e disparos reais em estande.',
    ],
  },
  {
    id: 'policia-penal-seguranca-publica',
    title: 'Polícia Penal e a Segurança Pública',
    aliases: ['policia penal e a seguranca publica', 'seguranca publica'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Policiais Penais (sem pré-requisito)',
    resumo: 'Curso institucional sobre o papel constitucional da Polícia Penal, sua inserção na defesa social e análise de políticas e estatísticas de segurança.',
    topicos: [
      'Institucionalização da Polícia Penal (EC nº 104/2019) e Sistema Penal.',
      'Políticas públicas em PE e integração entre órgãos federais, estaduais e municipais.',
      'Leitura crítica de indicadores de violência, criminalidade e encarceramento.',
    ],
  },
  {
    id: 'procedimentos-intersetoriais-seap',
    title: 'Procedimentos Intersetoriais na SEAP',
    aliases: ['procedimentos intersetoriais', 'sei', 'seap'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais de Pernambuco (sem pré-requisito)',
    resumo: 'Capacitação administrativa sobre a estrutura organizacional da SEAP/PE, fluxos documentais e operação prática do Sistema Eletrônico de Informações (SEI).',
    topicos: [
      'Organograma da SEAP, competências setoriais e aplicação da LGPD.',
      'Operação prática no SEI-PE: abertura, tramitação e conclusão de processos.',
      'Redação oficial de comunicações internas, ofícios e despachos.',
    ],
  },
  {
    id: 'procedimentos-operacionais-padrao',
    title: 'Procedimentos Operacionais Padrão (POP)',
    aliases: ['procedimentos operacionais padrao', 'pop'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Policiais Penais (sem pré-requisito)',
    resumo: 'Estudo detalhado do Regimento Interno da SERES, portarias normativas e dos 27 Procedimentos Operacionais Padrão que regem a rotina prisional.',
    topicos: [
      'Atribuições de plantonistas, supervisores, apoios e setores administrativos.',
      'Rotinas de recepção, revistas, visitas, uso de algemas e uso da força.',
      'Protocolos de escoltas especiais e ações em fuga, motim e rebelião.',
    ],
  },
  {
    id: 'projetos-convenios-sistema-penal',
    title: 'Projetos e Convênios no Sistema Penal',
    aliases: ['projetos e convenios'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Policiais Penais em funções administrativas/financeiras e chefias (ativa)',
    resumo: 'Curso de gestão pública voltado à captação de recursos, elaboração de projetos, planos de trabalho, execução e prestação de contas de parcerias.',
    topicos: [
      'Diagnóstico institucional baseado em evidências e ciclo de vida de projetos.',
      'Diferenças entre convênio, ACT, contrato de repasse e repasse fundo a fundo.',
      'Oficina prática de Plano de Trabalho, empenho, notas fiscais e prestação de contas.',
    ],
  },
  {
    id: 'promocao-protecao-saude',
    title: 'Promoção e Proteção à Saúde',
    aliases: ['promocao e protecao a saude', 'saude do servidor'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores das áreas meio e fim do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Capacitação voltada ao autocuidado integral, saúde mental, prevenção de doenças ocupacionais e enfrentamento ao assédio no trabalho penitenciário.',
    topicos: [
      'Determinantes saúde-doença e impactos físicos/psicológicos do trabalho prisional.',
      'Prevenção ao assédio laboral, saúde mental e abordagem a álcool e drogas.',
      'Acesso aos serviços da UNIASPE e Práticas Integrativas e Complementares (PICs).',
    ],
  },
  {
    id: 'racismo-institucional',
    title: 'Racismo Institucional',
    aliases: ['racismo institucional'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores das áreas meio e fim do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Formação histórica, jurídica e social para identificar e desconstruir práticas discriminatórias e o racismo institucional no atendimento prisional.',
    topicos: [
      'Raízes históricas do racismo estrutural, eugenia e seletividade penal.',
      'Estatuto da Igualdade Racial e Programa de Combate ao Racismo Institucional.',
      'Práticas antirracistas no atendimento a custodiados, familiares e servidores.',
    ],
  },
  {
    id: 'siap-sistema-integrado',
    title: 'Sistema Integrado de Administração Prisional – SIAP',
    aliases: ['siap', 'sistema integrado de administracao prisional'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores da SEAP em exercício ativo',
    resumo: 'Curso técnico operacional sobre infraestrutura tecnológica, coleta biométrica e rotinas de cadastro de internos e visitantes no sistema SIAP.',
    topicos: [
      'Noções de TI, segurança da informação e conformidade com a LGPD.',
      'Arquitetura do SIAP: kit biométrico, coletor de íris, servidor local e catracas.',
      'Operação do módulo Collect e cadastro biométrico/informacional.',
    ],
  },
  {
    id: 'ctop-operacoes-prisionais',
    title: 'Técnicas de Operações Prisionais – CTOP',
    aliases: ['ctop', 'tecnicas de operacoes prisionais', 'operacoes prisionais'],
    formato: 'Presencial · 124h (12 dias)',
    publico: 'Policiais Penais de PE, outros órgãos e Forças Armadas com plena aptidão física/mental',
    resumo: 'Curso intensivo tático e doutrinário para habilitar operadores aos Grupos Operativos da PPPE: GOS (Operações e Segurança) ou UNOC (Operações com Cães).',
    topicos: [
      'Semana Básica (64h): marcha 8 km, tiro policial, CQB, APH-Tático e menos letais.',
      'Especialização GOS (60h): cal. 12, intervenção em alas/pátios, crises e escolta de alto risco.',
      'Especialização UNOC (60h): cinotecnia policial, faro/detecção e intervenção com cão.',
    ],
  },
  {
    id: 'patrulhamento-abordagem-policial',
    title: 'Técnicas de Patrulhamento e Abordagem Policial',
    aliases: ['patrulhamento e abordagem', 'abordagem policial'],
    formato: 'Presencial · 16h',
    publico: 'Policiais Penais de Pernambuco (servidor da ativa)',
    resumo: 'Capacitação técnico-tática e jurídica para execução segura de patrulhamento ostensivo no entorno prisional e abordagens a pessoas e veículos.',
    topicos: [
      'Uso Diferenciado da Força (Lei nº 13.060/14) e princípios da abordagem policial.',
      'Verbalização, postura de segurança e busca pessoal preliminar/minuciosa.',
      'Conduta de patrulha, abordagem veicular e simulação prática com viatura.',
    ],
  },
  {
    id: 'violencia-de-genero',
    title: 'Violência de Gênero',
    aliases: ['violencia de genero'],
    formato: 'EaD síncrono (Teams) · 16h',
    publico: 'Servidores das áreas meio e fim do Sistema Penitenciário (sem pré-requisito)',
    resumo: 'Capacitação normativa e humanizada sobre violência doméstica, familiar e institucional contra a mulher no atendimento com perspectiva de gênero.',
    topicos: [
      'Conceitos de sexo, gênero e papel social da mulher.',
      'Lei Maria da Penha, Lei do Feminicídio e Protocolo de Feminicídio de PE.',
      'Rede de Enfrentamento à Mulher e atuação junto a presas, visitantes e servidoras.',
    ],
  },
];

export function findCourseSummary(courseTitle) {
  const normalized = normalizeLookupText(courseTitle);
  if (!normalized) return null;
  const stripped = stripTurmaSuffix(normalized);

  for (const item of EMENTAS_RESUMO) {
    const itemNorm = normalizeLookupText(item.title);
    if (normalized === itemNorm || stripped === itemNorm) return item;
    if (stripped && (itemNorm.includes(stripped) || stripped.includes(itemNorm))) return item;
    for (const alias of item.aliases || []) {
      const aliasNorm = normalizeLookupText(alias);
      if (normalized.includes(aliasNorm) || stripped.includes(aliasNorm)) {
        return item;
      }
    }
  }

  return null;
}

export function normalizeSummaryQuery(value) {
  return normalizeLookupText(value);
}
