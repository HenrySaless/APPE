import { formatCourseDateTime } from './date-utils.js';
import { clearChildren, el } from './dom.js';
import { EMENTAS_RESUMO, findCourseSummary, normalizeSummaryQuery } from './ementas-resumo.js';
import { callPortalAuth } from './portal-auth.js';

const searchForm = document.getElementById('course-search-form');
const searchInput = document.getElementById('course-search');
const resultsList = document.getElementById('course-results');
const resultsCount = document.getElementById('results-count');
const catalogStatus = document.getElementById('catalog-status');
const retryCatalogButton = document.getElementById('retry-catalog');
const detailContainer = document.getElementById('course-details');

let catalogEntries = [];
let filteredEntries = [];
let selectedId = null;

function formatModality(value) {
  if (value === 'online') return 'Online';
  if (value === 'presencial') return 'Presencial';
  if (value === 'ambos') return 'Online e presencial';
  return String(value || 'A definir');
}

function getCourseUrlId() {
  return new URLSearchParams(window.location.search).get('curso') || '';
}

function setCourseUrlId(id) {
  if (!window.history?.replaceState) return;
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('curso', id);
  else url.searchParams.delete('curso');
  window.history.replaceState({}, '', url);
}

function setCatalogStatus(message = '', allowRetry = false) {
  if (!message) {
    catalogStatus.textContent = '';
    catalogStatus.hidden = true;
    retryCatalogButton.hidden = true;
    return;
  }

  catalogStatus.hidden = false;
  catalogStatus.textContent = message;
  retryCatalogButton.hidden = !allowRetry;
}

function buildEntryFromCatalogCourse(course) {
  const matched = findCourseSummary(course.title);
  const statusOpen = course.status === 'aberto';
  return {
    id: course.id,
    slug: course.slug || '',
    matchedSummaryId: matched?.id || null,
    title: course.title,
    statusLabel: statusOpen ? 'Inscrições abertas' : 'Inscrições encerradas',
    statusTone: statusOpen ? 'open' : 'closed',
    modalityLabel: formatModality(course.modality),
    workloadLabel: course.workload_hours ? `${course.workload_hours}h` : (matched?.formato || 'Conforme turma'),
    dateLabel: course.starts_at ? formatCourseDateTime(course.starts_at) : '',
    locationLabel: course.location || '',
    instructorLabel: course.instructors || course.instructor_name || '',
    publico: course.target_audience || matched?.publico || 'Policiais Penais e servidores do Sistema Penitenciário.',
    resumo: matched?.resumo || course.summary || course.description || 'Consulte a turma para mais detalhes.',
    topicos: matched?.topicos || [],
    objectiveGeneral: course.objective_general || '',
    programContent: course.program_content || '',
    isCatalogCourse: true,
    searchableText: normalizeSummaryQuery([
      course.title,
      matched?.title,
      matched?.resumo,
      ...(matched?.topicos || []),
      course.summary,
      course.description,
      course.modality,
    ].filter(Boolean).join(' ')),
  };
}

function buildEntryFromSummaryOnly(summary) {
  return {
    id: summary.id,
    slug: '',
    matchedSummaryId: summary.id,
    title: summary.title,
    statusLabel: 'Catálogo APPE',
    statusTone: 'neutral',
    modalityLabel: summary.formato,
    workloadLabel: '',
    dateLabel: '',
    locationLabel: '',
    instructorLabel: '',
    publico: summary.publico,
    resumo: summary.resumo,
    topicos: summary.topicos || [],
    objectiveGeneral: '',
    programContent: '',
    isCatalogCourse: false,
    searchableText: normalizeSummaryQuery([
      summary.title,
      summary.resumo,
      summary.publico,
      summary.formato,
      ...(summary.topicos || []),
      ...(summary.aliases || []),
    ].join(' ')),
  };
}

function renderEmptyDetail(title, text) {
  clearChildren(detailContainer);
  detailContainer.appendChild(
    el('div', { className: 'detail-empty' }, [
      el('div', { className: 'document-mark', text: 'E', attrs: { 'aria-hidden': 'true' } }),
      el('h2', { text: title }),
      el('p', { text }),
    ]),
  );
}

function createStatusBadge(entry) {
  const toneClass = entry.statusTone === 'open'
    ? 'status-open'
    : entry.statusTone === 'closed'
      ? 'status-closed'
      : 'status-neutral';
  return el('span', {
    className: `status-chip ${toneClass}`,
    text: entry.statusLabel,
  });
}

function renderSelectedEntry(entry) {
  if (!entry) {
    renderEmptyDetail(
      'Escolha um curso para ver o resumo',
      'Clique em qualquer curso da lista ou use a busca para conhecer o objetivo, o formato e os principais tópicos.',
    );
    return;
  }

  clearChildren(detailContainer);

  const facts = [
    el('span', {}, [el('strong', { text: 'Formato: ' }), entry.modalityLabel]),
  ];
  if (entry.workloadLabel && !entry.modalityLabel.includes(entry.workloadLabel)) {
    facts.push(el('span', {}, [el('strong', { text: 'Carga horária: ' }), entry.workloadLabel]));
  }
  if (entry.dateLabel) {
    facts.push(el('span', {}, [el('strong', { text: 'Início: ' }), entry.dateLabel]));
  }
  if (entry.locationLabel) {
    facts.push(el('span', {}, [el('strong', { text: 'Local: ' }), entry.locationLabel]));
  }
  if (entry.instructorLabel) {
    facts.push(el('span', {}, [el('strong', { text: 'Instrutor(es): ' }), entry.instructorLabel]));
  }

  const contentBlocks = [
    el('div', { className: 'summary-card' }, [
      el('h3', { text: 'O que é o curso' }),
      el('p', { text: entry.resumo }),
    ]),
    el('div', { className: 'summary-card' }, [
      el('h3', { text: 'Quem pode fazer' }),
      el('p', { text: entry.publico }),
    ]),
  ];

  if (entry.topicos.length) {
    contentBlocks.push(
      el('div', { className: 'summary-card' }, [
        el('h3', { text: 'Principais tópicos' }),
        el(
          'ul',
          { className: 'summary-topics' },
          entry.topicos.map((topic) => el('li', { text: topic })),
        ),
      ]),
    );
  }

  if (entry.objectiveGeneral) {
    contentBlocks.push(
      el('div', { className: 'summary-card' }, [
        el('h3', { text: 'Objetivo da turma' }),
        el('p', { text: entry.objectiveGeneral }),
      ]),
    );
  }

  if (entry.programContent) {
    contentBlocks.push(
      el('div', { className: 'summary-card' }, [
        el('h3', { text: 'Conteúdo programático' }),
        el('p', { text: entry.programContent }),
      ]),
    );
  }

  const ctaHref = entry.slug ? `curso.html?slug=${encodeURIComponent(entry.slug)}` : 'index.html#catalogo';
  const ctaText = entry.slug
    ? 'Ver página da turma e horários'
    : 'Ver turmas disponíveis no catálogo';

  detailContainer.appendChild(
    el('article', { className: 'course-detail' }, [
      el('div', { className: 'detail-topline' }, [
        createStatusBadge(entry),
        el('p', { text: 'Resumo informativo da capacitação' }),
      ]),
      el('h2', { text: entry.title }),
      el('div', { className: 'course-facts' }, facts),
      el('div', { className: 'summary-highlights' }, contentBlocks),
      el('div', { className: 'summary-cta' }, [
        el('a', { href: ctaHref, className: 'summary-link-btn', text: ctaText }),
      ]),
    ]),
  );
}

function renderResults() {
  clearChildren(resultsList);
  const count = filteredEntries.length;
  resultsCount.textContent = count === 1 ? '1 curso' : `${count} cursos`;

  if (!count) {
    resultsList.appendChild(
      el('li', {}, [
        el('p', {
          className: 'catalog-status',
          text: 'Nenhum curso encontrado com esse termo. Tente outro nome ou limpe a busca.',
        }),
      ]),
    );
    return;
  }

  for (const entry of filteredEntries) {
    const isSelected = entry.id === selectedId;
    const button = el(
      'button',
      {
        type: 'button',
        className: 'course-option',
        attrs: { 'aria-pressed': isSelected ? 'true' : 'false' },
      },
      [
        el('span', { className: 'course-option-title', text: entry.title }),
        el('span', { className: 'course-option-meta' }, [
          el('span', { text: entry.modalityLabel }),
          createStatusBadge(entry),
        ]),
      ],
    );

    button.addEventListener('click', () => {
      selectedId = entry.id;
      setCourseUrlId(entry.id);
      renderResults();
      renderSelectedEntry(entry);
    });

    resultsList.appendChild(el('li', {}, [button]));
  }
}

function applySearchFilter(queryText = searchInput.value) {
  const normalized = normalizeSummaryQuery(queryText);
  filteredEntries = normalized
    ? catalogEntries.filter((entry) => entry.searchableText.includes(normalized))
    : [...catalogEntries];

  if (!filteredEntries.some((entry) => entry.id === selectedId)) {
    selectedId = filteredEntries[0]?.id || null;
  }

  renderResults();
  renderSelectedEntry(filteredEntries.find((entry) => entry.id === selectedId) || null);
}

async function loadCatalog() {
  setCatalogStatus('Carregando cursos e resumos...');
  let remoteCourses = [];
  let offlineFallback = false;

  try {
    const payload = await callPortalAuth({ action: 'list_courses' });
    remoteCourses = Array.isArray(payload.courses) ? payload.courses : [];
  } catch {
    offlineFallback = true;
  }

  const catalogBuilt = remoteCourses.map(buildEntryFromCatalogCourse);
  const matchedSummaryIds = new Set(catalogBuilt.map((item) => item.matchedSummaryId).filter(Boolean));
  const remainingSummaries = EMENTAS_RESUMO
    .filter((summary) => !matchedSummaryIds.has(summary.id))
    .map(buildEntryFromSummaryOnly);

  catalogEntries = [...catalogBuilt, ...remainingSummaries];

  const requestedId = getCourseUrlId();
  if (requestedId && catalogEntries.some((entry) => entry.id === requestedId)) {
    selectedId = requestedId;
  } else if (!selectedId || !catalogEntries.some((entry) => entry.id === selectedId)) {
    selectedId = catalogEntries[0]?.id || null;
  }

  if (offlineFallback) {
    setCatalogStatus('Exibindo o catálogo resumido da APPE. Não foi possível consultar as turmas abertas agora.', true);
  } else {
    setCatalogStatus('');
  }

  applySearchFilter(searchInput.value);
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  applySearchFilter();
});

searchInput.addEventListener('input', () => {
  applySearchFilter();
});

retryCatalogButton.addEventListener('click', loadCatalog);

loadCatalog();
