import { clearChildren, el } from './dom.js';
import { callPortalAuth } from './portal-auth.js';

const COURSE_MATCH_ALIASES = {
  'procedimentos-na-atencao-a-populacao-lgbti-no-sistema-prisional': [
    'atencao a populacao lgbti',
    'populacao lgbti',
    'lgbti',
  ],
  'atendimento-pre-hospitalar-tatico-aph-tatico': [
    'aph tatico',
    'atendimento pre-hospitalar tatico',
    'atendimento pre hospitalar tatico',
  ],
  'operador-de-calibre-12-basico': ['calibre 12', 'cal12', 'operador de calibre 12'],
  'carabina-calibre-40-modelo-ctt-40-taurus': ['ctt 40', 'carabina ctt'],
  'combate-em-ambiente-confinado-cqb': ['cqb', 'combate em ambiente confinado'],
  'curso-de-condutor-de-viatura-policial-nivel-i': ['condutor de viatura policial'],
  'fluxo-dos-presos-com-transtorno-mental': ['fluxo de presos tm', 'presos com transtorno mental'],
  'tecnica-em-manutencao-de-armas-de-fogo-de-uso-policial-calibres-de-pistola': [
    'manutencao de armas de fogo',
  ],
  'pistola-glock-g22': ['pistola g22', 'glock g22'],
  'alinhamento-tecnico-prisional': ['alinhamento tecnico profissional'],
  'procedimentos-intersetoriais-na-seap': ['sei basico', 'procedimentos intersetoriais'],
  'projetos-e-convenios-no-sistema-penal': ['projetos e convenios penal', 'projetos e convenios'],
  'sistema-integrado-de-administracao-prisional-siap': ['siap'],
  'tecnicas-de-operacoes-prisionais-ctop': ['ctop', 'operacoes prisionais'],
};

export function normalizeSearchText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\-/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripTrailingDot(name) {
  return String(name || '').replace(/\.+$/, '').trim();
}

export function slugifyEmentaId(name) {
  return stripTrailingDot(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseSpecificObjectivesInput(rawText) {
  return String(rawText || '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[•●▪\-*]\s*/, '').trim())
    .filter(Boolean);
}

export function normalizeEmentaRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const nome = stripTrailingDot(record.nome || record.title || '');
  const id = String(record.id || slugifyEmentaId(nome)).trim();
  if (!id || !nome) return null;

  const ementa = String(record.ementa || '').trim();
  const objetivoGeral = String(record.objetivoGeral ?? record.objetivo_geral ?? '').trim();
  const intro = String(
    record.objetivosEspecificos?.intro ??
      record.objetivos_especificos_intro ??
      'Ao final do curso, o aluno será capaz de:',
  ).trim();
  const rawItens =
    record.objetivosEspecificos?.itens ??
    record.objetivos_especificos_itens ??
    [];
  const itens = Array.isArray(rawItens)
    ? rawItens.map((item) => String(item || '').trim()).filter(Boolean)
    : [];

  return {
    id,
    nome,
    ementa,
    objetivoGeral,
    objetivosEspecificos: {
      intro,
      itens,
    },
  };
}

export function mergeEmentasCatalog(staticCourses = [], dynamicCourses = []) {
  const byId = new Map();
  for (const item of staticCourses || []) {
    const normalized = normalizeEmentaRecord(item);
    if (normalized) byId.set(normalized.id, normalized);
  }
  for (const item of dynamicCourses || []) {
    const normalized = normalizeEmentaRecord(item);
    if (normalized) byId.set(normalized.id, normalized);
  }
  return sortCoursesAlphabetically([...byId.values()]);
}

export function formatCourseTitleWithTurma(baseTitle, turmaNumber) {
  const num = Number.parseInt(String(turmaNumber ?? '').trim(), 10);
  if (!Number.isInteger(num) || num < 1) {
    throw new Error('Informe um número de turma válido.');
  }
  return `${stripTrailingDot(baseTitle)} - Turma ${num}`;
}

export function extractTurmaNumber(title) {
  const match = String(title || '').match(/\b(?:turma|t)\s*(\d+)\b/i);
  return match ? match[1] : '';
}

export function getNextTurmaNumber(ementaCourse, existingCourses) {
  if (!ementaCourse || !Array.isArray(existingCourses) || existingCourses.length === 0) {
    return 1;
  }

  let maxTurma = 0;
  for (const existing of existingCourses) {
    const matched = findEmentaCourseForTitle(existing?.title, [ementaCourse]);
    if (!matched) continue;
    const rawNum = extractTurmaNumber(existing?.title);
    const num = rawNum ? Number.parseInt(rawNum, 10) : 1;
    if (Number.isInteger(num) && num > maxTurma) {
      maxTurma = num;
    }
  }

  return maxTurma + 1;
}

export function stripTurmaSuffix(normalizedText) {
  return String(normalizedText || '')
    .replace(/\b(turma|t)\s*\d+\b/g, '')
    .replace(/\bmodulo\s+(i|ii|iii|iv|1|2|3|4)\b/g, '')
    .replace(/\bnivel\s+(i|ii|1|2)\b/g, '')
    .replace(/\s*[-–]\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForMatch(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchRemoteCoursesForEmenta(ementaCourse, remoteCourses) {
  if (!ementaCourse || !Array.isArray(remoteCourses) || remoteCourses.length === 0) {
    return [];
  }

  const baseNormalized = stripTurmaSuffix(normalizeForMatch(stripTrailingDot(ementaCourse.nome)));
  const aliases = (COURSE_MATCH_ALIASES[ementaCourse.id] || []).map(normalizeForMatch).filter(Boolean);
  const candidates = [baseNormalized, ...aliases].filter(Boolean);

  return remoteCourses.filter((remote) => {
    const remoteTitle = stripTurmaSuffix(normalizeForMatch(remote?.title));
    if (!remoteTitle) return false;

    return candidates.some((candidate) => {
      if (remoteTitle === candidate) return true;
      if (candidate.length >= 6 && remoteTitle.includes(candidate)) return true;
      if (remoteTitle.length >= 6 && candidate.includes(remoteTitle)) return true;
      if (candidate.length >= 3 && new RegExp(`(?:^| )${candidate}(?:$| )`).test(remoteTitle)) return true;
      return false;
    });
  });
}

export function computeCourseAvailability(matchedRemoteCourses) {
  const openTurmas = [];

  for (const course of matchedRemoteCourses || []) {
    if (course?.status !== 'aberto') continue;

    const enrolledCount = Math.max(0, Number(course.enrolled_count || 0));
    const rawLimit = course.capacity_limit;
    const capacityLimit = rawLimit != null && Number(rawLimit) > 0 ? Number(rawLimit) : null;
    const remainingSeats = capacityLimit !== null ? Math.max(0, capacityLimit - enrolledCount) : null;

    if (capacityLimit !== null && remainingSeats <= 0) {
      continue;
    }

    openTurmas.push({
      id: course.id,
      title: course.title || '',
      slug: course.slug || '',
      remainingSeats,
      capacityLimit,
      enrolledCount,
    });
  }

  const totalRemainingSeats = openTurmas.every((t) => t.remainingSeats === null)
    ? null
    : openTurmas.reduce((sum, t) => sum + (t.remainingSeats ?? 0), 0);

  return {
    hasOpenCourse: openTurmas.length > 0,
    openTurmas,
    totalRemainingSeats,
  };
}

export function buildCourseSyllabusPayload(ementaCourse) {
  if (!ementaCourse) {
    throw new Error('Selecione um curso valido da ementa.');
  }
  const title = stripTrailingDot(ementaCourse.nome);
  const summary = String(ementaCourse.ementa || '').trim();
  const objectiveGeneral = String(ementaCourse.objetivoGeral || '').trim();
  const intro = String(ementaCourse.objetivosEspecificos?.intro || '').trim();
  const itens = Array.isArray(ementaCourse.objetivosEspecificos?.itens)
    ? ementaCourse.objetivosEspecificos.itens.map((item) => `• ${String(item).trim()}`)
    : [];
  const programParts = [];
  if (intro) programParts.push(intro);
  if (itens.length) programParts.push(...itens);
  const programContent = programParts.join('\n') || summary;

  return {
    title,
    description: summary,
    summary,
    objectiveGeneral,
    programContent,
  };
}

export function findEmentaCourseForTitle(title, ementaCourses) {
  const cleanTitle = stripTrailingDot(title);
  if (!cleanTitle || !Array.isArray(ementaCourses) || ementaCourses.length === 0) {
    return null;
  }

  const normalizedTarget = normalizeForMatch(cleanTitle);
  const exact = ementaCourses.find(
    (c) => normalizeForMatch(stripTrailingDot(c.nome)) === normalizedTarget,
  );
  if (exact) return exact;

  const targetStub = [{ title: cleanTitle }];
  return ementaCourses.find((c) => matchRemoteCoursesForEmenta(c, targetStub).length > 0) || null;
}

export function sortCoursesAlphabetically(courses) {
  return [...courses].sort((a, b) =>
    stripTrailingDot(a.nome).localeCompare(stripTrailingDot(b.nome), 'pt-BR', { sensitivity: 'base' }),
  );
}

export function filterCourses(courses, queryText) {
  const normalizedQuery = normalizeSearchText(queryText);
  if (!normalizedQuery) return [...courses];
  return courses.filter((course) => {
    const normalizedName = course.normalizedName ?? normalizeSearchText(stripTrailingDot(course.nome));
    return normalizedName.includes(normalizedQuery);
  });
}

function initEmentasPage() {
  const searchForm = document.getElementById('course-search-form');
  const searchInput = document.getElementById('course-search');
  const resultsList = document.getElementById('course-results');
  const resultsCount = document.getElementById('results-count');
  const catalogStatus = document.getElementById('catalog-status');
  const retryCatalogButton = document.getElementById('retry-catalog');
  const detailContainer = document.getElementById('course-details');

  if (!searchForm || !searchInput || !resultsList || !resultsCount || !catalogStatus || !detailContainer) {
    return;
  }

  let allCourses = [];
  let filteredCourses = [];
  let selectedId = null;
  let remoteCourses = [];
  let remoteStatus = 'loading';

  function getCourseHashId() {
    const raw = window.location.hash.replace(/^#/, '').trim();
    if (!raw) return '';
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  function setCourseHashId(id) {
    const targetHash = id ? `#${encodeURIComponent(id)}` : '';
    if (window.location.hash === targetHash) return;
    if (window.history?.replaceState) {
      const url = new URL(window.location.href);
      url.hash = targetHash;
      window.history.replaceState(null, '', url);
    } else {
      window.location.hash = targetHash;
    }
  }

  function setCatalogStatus(message = '', allowRetry = false) {
    if (!message) {
      catalogStatus.textContent = '';
      catalogStatus.hidden = true;
      if (retryCatalogButton) retryCatalogButton.hidden = true;
      return;
    }
    catalogStatus.hidden = false;
    catalogStatus.textContent = message;
    if (retryCatalogButton) retryCatalogButton.hidden = !allowRetry;
  }

  function renderEmptyDetail() {
    clearChildren(detailContainer);
    detailContainer.appendChild(
      el('div', { className: 'detail-empty' }, [
        el('span', { className: 'document-mark', text: 'E', attrs: { 'aria-hidden': 'true' } }),
        el('h2', { id: 'detail-title', text: 'Encontre uma ementa' }),
        el('p', {
          text: 'Pesquise pelo nome do curso e selecione um resultado para ver de forma resumida o que o curso aborda.',
        }),
      ]),
    );
  }

  function renderSelectedCourse(course) {
    if (!course) {
      renderEmptyDetail();
      return;
    }

    clearChildren(detailContainer);
    const blocks = [];

    if (course.ementa) {
      blocks.push(
        el('section', { className: 'summary-card' }, [
          el('h3', { text: 'Ementa' }),
          el('p', { text: course.ementa }),
        ]),
      );
    }

    if (course.objetivoGeral) {
      blocks.push(
        el('section', { className: 'summary-card' }, [
          el('h3', { text: 'Objetivo geral' }),
          el('p', { text: course.objetivoGeral }),
        ]),
      );
    }

    const itens = course.objetivosEspecificos?.itens || [];
    if (itens.length > 0) {
      const cardChildren = [el('h3', { text: 'Objetivos específicos' })];
      if (course.objetivosEspecificos?.intro) {
        cardChildren.push(el('p', { className: 'summary-intro', text: course.objetivosEspecificos.intro }));
      }
      cardChildren.push(
        el(
          'ul',
          { className: 'summary-topics' },
          itens.map((item) => el('li', { text: item })),
        ),
      );
      blocks.push(el('section', { className: 'summary-card' }, cardChildren));
    }

    blocks.push(buildAvailabilityCard(course));

    detailContainer.appendChild(
      el('div', { className: 'course-detail' }, [
        el('h2', { id: 'detail-title', text: course.displayName }),
        el('div', { className: 'summary-highlights' }, blocks),
      ]),
    );
  }

  function formatRemainingSeats(remainingSeats) {
    if (remainingSeats === null) return 'vagas disponíveis';
    return remainingSeats === 1 ? '1 vaga restante' : `${remainingSeats} vagas restantes`;
  }

  function buildAvailabilityCard(course) {
    const children = [el('h3', { text: 'Situação das inscrições' })];

    if (remoteStatus === 'loading') {
      children.push(el('p', { text: 'Verificando disponibilidade de turmas...' }));
      return el('section', { className: 'summary-card availability-card' }, children);
    }

    if (remoteStatus === 'error') {
      children.push(el('p', { text: 'Não foi possível verificar se há turmas abertas no momento.' }));
      return el('section', { className: 'summary-card availability-card' }, children);
    }

    const matched = matchRemoteCoursesForEmenta(course, remoteCourses);
    const availability = computeCourseAvailability(matched);

    if (!availability.hasOpenCourse) {
      children.push(
        el('div', { className: 'availability-header' }, [
          el('span', { className: 'status-chip status-closed', text: 'Sem turma aberta' }),
        ]),
      );
      children.push(el('p', { text: 'Não há inscrições abertas para este curso no momento.' }));
      return el('section', { className: 'summary-card availability-card' }, children);
    }

    children.push(
      el('div', { className: 'availability-header' }, [
        el('span', { className: 'status-chip status-open', text: 'Inscrições abertas' }),
      ]),
    );

    if (availability.openTurmas.length === 1) {
      const turma = availability.openTurmas[0];
      const seatsText = turma.remainingSeats !== null
        ? `Há turma aberta — ${formatRemainingSeats(turma.remainingSeats)}.`
        : 'Há turma aberta com vagas disponíveis.';
      children.push(el('p', { className: 'availability-seats', text: seatsText }));

      const href = turma.slug ? `curso.html?slug=${encodeURIComponent(turma.slug)}` : 'index.html#cursos';
      children.push(
        el('a', { className: 'availability-link', href, text: 'Ver turma e inscrições' }),
      );
    } else {
      children.push(
        el(
          'ul',
          { className: 'availability-list' },
          availability.openTurmas.map((turma) => {
            const label = `${turma.title} — ${formatRemainingSeats(turma.remainingSeats)}`;
            if (turma.slug) {
              return el('li', {}, [
                el('span', { text: `${label} ` }),
                el('a', {
                  className: 'availability-link',
                  href: `curso.html?slug=${encodeURIComponent(turma.slug)}`,
                  text: 'Ver turma',
                }),
              ]);
            }
            return el('li', { text: label });
          }),
        ),
      );
    }

    return el('section', { className: 'summary-card availability-card' }, children);
  }

  function scrollToDetailsOnMobile() {
    if (window.matchMedia?.('(max-width: 850px)').matches) {
      detailContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function selectCourse(course, { scrollMobile = false } = {}) {
    if (!course) return;
    selectedId = course.id;
    setCourseHashId(course.id);
    renderResults();
    renderSelectedCourse(course);
    if (scrollMobile) {
      scrollToDetailsOnMobile();
    }
  }

  function updateResultsCount(count, hasActiveQuery) {
    if (hasActiveQuery) {
      resultsCount.textContent = count === 1 ? '1 curso encontrado' : `${count} cursos encontrados`;
    } else {
      resultsCount.textContent = count === 1 ? '1 curso' : `${count} cursos`;
    }
  }

  function renderResults() {
    clearChildren(resultsList);
    const rawTerm = searchInput.value.trim();
    const hasActiveQuery = normalizeSearchText(rawTerm).length > 0;
    const count = filteredCourses.length;

    updateResultsCount(count, hasActiveQuery);

    if (count === 0) {
      if (allCourses.length > 0) {
        const emptyMsg = rawTerm
          ? `Nenhum curso encontrado para '${rawTerm}'.`
          : 'Nenhum curso encontrado.';
        resultsList.appendChild(
          el('li', { attrs: { role: 'none' } }, [
            el('p', { className: 'course-empty-item', text: emptyMsg }),
          ]),
        );
      }
      return;
    }

    for (const course of filteredCourses) {
      const isSelected = course.id === selectedId;
      const optionButton = el(
        'button',
        {
          type: 'button',
          className: 'course-option',
          attrs: {
            role: 'option',
            'aria-selected': isSelected ? 'true' : 'false',
          },
          dataset: { courseId: course.id },
        },
        [el('span', { className: 'course-option-title', text: course.displayName })],
      );

      optionButton.addEventListener('click', () => {
        selectCourse(course, { scrollMobile: true });
      });

      resultsList.appendChild(el('li', { attrs: { role: 'none' } }, [optionButton]));
    }
  }

  function applySearchFilter(queryText = searchInput.value) {
    filteredCourses = filterCourses(allCourses, queryText);
    renderResults();
  }

  function handleListKeydown(event) {
    const options = Array.from(resultsList.querySelectorAll('.course-option'));
    if (options.length === 0) return;

    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = -1;

    if (event.key === 'ArrowDown') {
      nextIndex = currentIndex < 0 ? 0 : Math.min(currentIndex + 1, options.length - 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = currentIndex < 0 ? options.length - 1 : Math.max(currentIndex - 1, 0);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = options.length - 1;
    }

    if (nextIndex !== -1) {
      event.preventDefault();
      options[nextIndex].focus();
    }
  }

  async function loadRemoteAvailability() {
    remoteStatus = 'loading';
    try {
      const payload = await callPortalAuth({ action: 'list_courses' });
      remoteCourses = Array.isArray(payload?.courses) ? payload.courses : [];
      remoteStatus = 'loaded';
    } catch {
      remoteCourses = [];
      remoteStatus = 'error';
    }

    if (selectedId) {
      const current = allCourses.find((c) => c.id === selectedId);
      if (current) renderSelectedCourse(current);
    }
  }

  let staticRawCourses = [];

  function hydrateAllCourses(mergedList) {
    allCourses = mergedList.map((course) => {
      const displayName = stripTrailingDot(course.nome);
      return {
        ...course,
        displayName,
        normalizedName: normalizeSearchText(displayName),
      };
    });

    const hashId = getCourseHashId();
    const matchedFromHash = hashId ? allCourses.find((c) => c.id === hashId) : null;
    if (matchedFromHash) {
      selectedId = matchedFromHash.id;
    } else if (selectedId && !allCourses.some((c) => c.id === selectedId)) {
      selectedId = null;
    }

    applySearchFilter(searchInput.value);
    const currentSelected = selectedId ? allCourses.find((c) => c.id === selectedId) : null;
    renderSelectedCourse(currentSelected || null);
  }

  async function loadDynamicEmentas() {
    try {
      const payload = await callPortalAuth({ action: 'list_ementas' });
      const dynamicList = Array.isArray(payload?.ementas) ? payload.ementas : [];
      if (dynamicList.length > 0 && staticRawCourses.length > 0) {
        hydrateAllCourses(mergeEmentasCatalog(staticRawCourses, dynamicList));
      }
    } catch {
      // Mantem os 32 cursos estaticos de data/cursos.json sem erro na UI
    }
  }

  async function loadCatalog() {
    setCatalogStatus('Carregando cursos...');
    try {
      const response = await fetch('data/cursos.json', { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const rawCourses = await response.json();
      if (!Array.isArray(rawCourses)) {
        throw new Error('Formato de catalogo invalido');
      }

      staticRawCourses = rawCourses;
      setCatalogStatus('');
      hydrateAllCourses(mergeEmentasCatalog(staticRawCourses, []));
      loadDynamicEmentas();
    } catch {
      allCourses = [];
      filteredCourses = [];
      renderResults();
      renderEmptyDetail();
      setCatalogStatus('Não foi possível carregar o catálogo de ementas.', true);
    }
  }

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    applySearchFilter(searchInput.value);
    if (filteredCourses.length === 1) {
      selectCourse(filteredCourses[0], { scrollMobile: true });
    }
  });

  searchInput.addEventListener('input', () => {
    applySearchFilter(searchInput.value);
  });

  resultsList.addEventListener('keydown', handleListKeydown);

  window.addEventListener('hashchange', () => {
    const hashId = getCourseHashId();
    const matched = hashId ? allCourses.find((c) => c.id === hashId) : null;
    selectedId = matched ? matched.id : null;
    renderResults();
    renderSelectedCourse(matched || null);
  });

  if (retryCatalogButton) {
    retryCatalogButton.addEventListener('click', loadCatalog);
  }

  loadCatalog();
  loadRemoteAvailability();
}

if (typeof document !== 'undefined') {
  initEmentasPage();
}
