import { clearChildren, el } from './dom.js';

export function normalizeSearchText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripTrailingDot(name) {
  return String(name || '').replace(/\.+$/, '').trim();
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

    detailContainer.appendChild(
      el('div', { className: 'course-detail' }, [
        el('h2', { id: 'detail-title', text: course.displayName }),
        el('div', { className: 'summary-highlights' }, blocks),
      ]),
    );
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

      allCourses = sortCoursesAlphabetically(rawCourses).map((course) => {
        const displayName = stripTrailingDot(course.nome);
        return {
          ...course,
          displayName,
          normalizedName: normalizeSearchText(displayName),
        };
      });

      setCatalogStatus('');

      const hashId = getCourseHashId();
      const matchedFromHash = hashId ? allCourses.find((c) => c.id === hashId) : null;
      selectedId = matchedFromHash ? matchedFromHash.id : null;

      applySearchFilter(searchInput.value);
      renderSelectedCourse(matchedFromHash || null);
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
}

if (typeof document !== 'undefined') {
  initEmentasPage();
}
