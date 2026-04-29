document.addEventListener('DOMContentLoaded', () => {
  const runtime = window.labArchiveSupabase || {};
  const supabase = runtime.client;
  const isConfigured = Boolean(runtime.configured);
  const storageBucket = runtime.config?.storageBucket || 'lab-files';
  const SORT_DEFAULT = 'fecha-desc';

  const state = {
    session: null,
    user: null,
    profile: null,
    laboratorios: [],
    favoritos: new Set(),
    soloFavoritos: false,
    cargandoLista: false,
    editandoLaboratorio: null,
    authModalOpen: false,
    previewObjectUrl: null
  };

  const refs = {
    navLoginButton: document.getElementById('nav-login-button'),
    navLogoutButton: document.getElementById('nav-logout-button'),
    navUploadLink: document.getElementById('nav-upload-link'),
    navUserChip: document.getElementById('nav-user-chip'),
    navUserName: document.getElementById('nav-user-name'),
    navUserRole: document.getElementById('nav-user-role'),
    publicLanding: document.getElementById('public-landing'),
    appShell: document.getElementById('app-shell'),
    landingLoginBtn: document.getElementById('landing-login-btn'),
    heroEyebrow: document.getElementById('hero-eyebrow-text'),
    heroDescription: document.getElementById('hero-description'),
    heroCta: document.getElementById('hero-cta'),
    contadorLabs: document.getElementById('contador-laboratorios'),
    contadorCategorias: document.getElementById('contador-categorias'),
    sessionBar: document.getElementById('session-bar'),
    sessionBarEyebrow: document.getElementById('session-bar-eyebrow'),
    sessionBarTitle: document.getElementById('session-bar-title'),
    sessionBarDescription: document.getElementById('session-bar-description'),
    sessionBarAction: document.getElementById('session-bar-action'),
    filterBar: document.querySelector('.filter-bar'),
    resultsBar: document.querySelector('.results-bar'),
    inputBuscar: document.getElementById('buscar-nombre'),
    selectCategoria: document.getElementById('filtrar-categoria'),
    selectOrden: document.getElementById('ordenar-por'),
    toggleFavoritos: document.getElementById('toggle-favoritos'),
    limpiarFiltros: document.getElementById('limpiar-filtros'),
    resultadosTotal: document.getElementById('resultados-total'),
    resultadosContexto: document.getElementById('resultados-contexto'),
    favoritosTotal: document.getElementById('favoritos-total'),
    ordenActivoLabel: document.getElementById('orden-activo-label'),
    contenedorLista: document.getElementById('laboratorios-lista'),
    contenedorVacio: document.getElementById('laboratorios-vacio'),
    teacherAccessState: document.getElementById('teacher-access-state'),
    teacherAccessEyebrow: document.getElementById('teacher-access-eyebrow'),
    teacherAccessTitle: document.getElementById('teacher-access-title'),
    teacherAccessDescription: document.getElementById('teacher-access-description'),
    teacherAccessLogin: document.getElementById('teacher-access-login'),
    teacherFormSection: document.getElementById('teacher-form-section'),
    formLaboratorio: document.getElementById('form-laboratorio'),
    formEyebrow: document.getElementById('form-eyebrow-text'),
    formTitulo: document.getElementById('titulo-registro'),
    formDescripcion: document.getElementById('form-descripcion'),
    formBanner: document.getElementById('form-mode-banner'),
    formBannerCopy: document.getElementById('form-mode-copy'),
    formSubmitButton: document.getElementById('form-submit-button'),
    formCancelLink: document.getElementById('form-cancel-link'),
    campoNombre: document.getElementById('nombre'),
    campoAutor: document.getElementById('autor'),
    campoCategoria: document.getElementById('categoria'),
    campoDescripcion: document.getElementById('descripcion'),
    campoArchivo: document.getElementById('archivo'),
    archivoAyuda: document.getElementById('archivo-ayuda'),
    archivoActual: document.getElementById('archivo-actual'),
    campoIsVisible: document.getElementById('is_visible'),
    campoPublishAt: document.getElementById('publish_at')
  };

  const isIndexPage = Boolean(refs.contenedorLista);
  const isFormPage = Boolean(refs.formLaboratorio);

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(value) {
    if (!value) return 'Sin fecha';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(date);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return '';
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sanitizeFileName(name) {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9.\-_]+/g, '-')
      .replace(/-+/g, '-');
  }

  function getRoleLabel() {
    if (state.profile?.role === 'teacher') return 'Docente';
    if (state.profile?.role === 'student') return 'Alumno';
    return 'Sin rol';
  }

  function isTeacher() {
    return state.profile?.role === 'teacher';
  }

  // Calcula el estado de visibilidad de un laboratorio
  // Retorna: 'published' | 'scheduled' | 'hidden'
  function getLabStatus(lab) {
    if (!lab.is_visible) return 'hidden';
    if (lab.publish_at && new Date(lab.publish_at) > new Date()) return 'scheduled';
    return 'published';
  }

  function getInitials(name) {
    if (!name) return '?';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(w => w[0]?.toUpperCase() || '')
      .join('');
  }

  function getDisplayName() {
    return state.profile?.full_name || state.user?.email || 'Usuario';
  }

  function getFavoritesStorageKey() {
    return state.user ? `labarchive_favoritos:${state.user.id}` : 'labarchive_favoritos:guest';
  }

  function loadFavoritos() {
    if (!state.user) {
      state.favoritos = new Set();
      return;
    }

    try {
      const raw = localStorage.getItem(getFavoritesStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      state.favoritos = new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
      state.favoritos = new Set();
    }
  }

  function saveFavoritos() {
    if (!state.user) return;
    localStorage.setItem(getFavoritesStorageKey(), JSON.stringify([...state.favoritos]));
  }

  function showToast(message, type = 'exito') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => toast.classList.add('toast-visible'));
    });

    setTimeout(() => {
      toast.classList.remove('toast-visible');
      setTimeout(() => toast.remove(), 350);
    }, 2800);
  }

  function setCounters(labs = []) {
    if (refs.contadorLabs) {
      refs.contadorLabs.textContent = state.user ? String(labs.length) : '--';
    }

    if (refs.contadorCategorias) {
      refs.contadorCategorias.textContent = state.user
        ? String(new Set(labs.map(lab => lab.categoria)).size)
        : '--';
    }
  }

  function getFileMeta(lab) {
    const extension = (lab.file_name?.split('.').pop() || '').toLowerCase();

    if (extension === 'pdf') {
      return {
        extension,
        label: 'PDF',
        typeClass: 'pdf',
        icon: `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <path d="M8 13h3"></path>
            <path d="M8 17h2"></path>
          </svg>
        `
      };
    }

    if (extension === 'doc' || extension === 'docx') {
      return {
        extension,
        label: 'WORD',
        typeClass: 'word',
        icon: `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <path d="M8 13h1l2 5 2-5h1"></path>
          </svg>
        `
      };
    }

    return {
      extension,
      label: extension ? extension.toUpperCase() : 'OTRO',
      typeClass: 'other',
      icon: `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="8" y1="13" x2="16" y2="13"></line>
          <line x1="8" y1="17" x2="14" y2="17"></line>
        </svg>
      `
    };
  }

  function getCurrentSortLabel() {
    if (!refs.selectOrden) return 'Mas reciente';
    return refs.selectOrden.options[refs.selectOrden.selectedIndex]?.text || 'Mas reciente';
  }

  function setHeroCta(label, href) {
    if (!refs.heroCta) return;
    refs.heroCta.href = href;
    refs.heroCta.innerHTML = `${escapeHTML(label)} <span aria-hidden="true">→</span>`;
  }

  function setFiltersDisabled(disabled) {
    refs.inputBuscar?.toggleAttribute('disabled', disabled);
    refs.selectCategoria?.toggleAttribute('disabled', disabled);
    refs.selectOrden?.toggleAttribute('disabled', disabled);
    refs.toggleFavoritos?.toggleAttribute('disabled', disabled);
    refs.limpiarFiltros?.toggleAttribute('disabled', disabled);
  }

  function updateViewLayer() {
    if (!isIndexPage) return; // Solo index tiene landing
    if (!refs.publicLanding || !refs.appShell) return;

    if (state.user) {
      refs.publicLanding.hidden = true;
      refs.appShell.hidden = false;
      document.body.classList.add('app-mode');
    } else {
      refs.publicLanding.hidden = false;
      refs.appShell.hidden = true;
      document.body.classList.remove('app-mode');
    }
  }

  function updateNav() {
    const teacher = isTeacher();
    console.log('[LabArchive] updateNav — pagina:', isIndexPage ? 'index' : 'subir', '| user:', state.user?.email || 'sin sesion', '| role:', state.profile?.role || 'sin perfil', '| isTeacher:', teacher);

    if (refs.navUploadLink) {
      refs.navUploadLink.hidden = !teacher;
      console.log('[LabArchive] nav-upload-link hidden =', !teacher);
    }
    if (refs.navLoginButton) refs.navLoginButton.hidden = Boolean(state.user);
    if (refs.navLogoutButton) refs.navLogoutButton.hidden = !state.user;
    if (refs.navUserChip) refs.navUserChip.hidden = !state.user;
    if (refs.navUserName) refs.navUserName.textContent = getDisplayName();
    if (refs.navUserRole) refs.navUserRole.textContent = getRoleLabel();
  }

  function updateHero() {
    if (!refs.heroCta) return;

    if (!isConfigured) {
      if (refs.heroEyebrow) refs.heroEyebrow.textContent = 'Configuracion requerida';
      if (refs.heroDescription) {
        refs.heroDescription.textContent = 'Completa js/supabase-config.js con tu URL y anon key de Supabase para activar autenticacion, base de datos y storage.';
      }
      setHeroCta('Completar configuracion', '#session-bar');
      return;
    }

    if (!state.user) {
      if (refs.heroEyebrow) refs.heroEyebrow.textContent = 'Acceso protegido por rol';
      if (refs.heroDescription) {
        refs.heroDescription.textContent = 'LabArchive usa Supabase Auth, Database y Storage para que docentes y alumnos entren con permisos reales.';
      }
      setHeroCta('Iniciar sesion', '#');
      return;
    }

    if (isTeacher()) {
      if (refs.heroEyebrow) refs.heroEyebrow.textContent = 'Sesion docente activa';
      if (refs.heroDescription) {
        refs.heroDescription.textContent = 'Puedes crear, editar, eliminar y publicar archivos reales. Todo el acceso esta protegido con RLS.';
      }
      setHeroCta('Registrar laboratorio', 'subir.html');
      return;
    }

    if (refs.heroEyebrow) refs.heroEyebrow.textContent = 'Sesion alumno activa';
    if (refs.heroDescription) {
      refs.heroDescription.textContent = 'Puedes consultar, buscar, filtrar, abrir y descargar laboratorios publicados por tus docentes.';
    }
    setHeroCta('Explorar laboratorios', '#titulo-listado');
  }

  function updateSessionBar() {
    if (!refs.sessionBar) return;

    refs.sessionBar.hidden = false;

    if (!isConfigured) {
      refs.sessionBarEyebrow.textContent = 'Supabase no configurado';
      refs.sessionBarTitle.textContent = 'Falta conectar el proyecto con tu backend.';
      refs.sessionBarDescription.textContent = 'Edita js/supabase-config.js con tu URL y tu publishable/anon key.';
      refs.sessionBarAction.hidden = true;
      return;
    }

    if (!state.user) {
      refs.sessionBarEyebrow.textContent = 'Acceso protegido';
      refs.sessionBarTitle.textContent = 'Inicia sesion para ver el repositorio.';
      refs.sessionBarDescription.textContent = 'Los laboratorios se leen desde Supabase y los permisos se aplican con RLS en base de datos y storage.';
      refs.sessionBarAction.hidden = false;
      refs.sessionBarAction.textContent = 'Iniciar sesion';
      refs.sessionBarAction.onclick = openAuthModal;
      return;
    }

    refs.sessionBarEyebrow.textContent = isTeacher() ? 'Rol activo: teacher' : 'Rol activo: student';
    refs.sessionBarTitle.textContent = isTeacher()
      ? 'Tienes permisos completos de gestion.'
      : 'Tienes acceso de consulta y descarga.';
    refs.sessionBarDescription.textContent = isTeacher()
      ? 'Puedes publicar laboratorios y gestionar archivos reales del bucket privado.'
      : 'Puedes buscar, filtrar, abrir y descargar los materiales autorizados.';

    if (isTeacher()) {
      refs.sessionBarAction.hidden = false;
      refs.sessionBarAction.textContent = 'Nuevo laboratorio';
      refs.sessionBarAction.onclick = () => {
        window.location.href = 'subir.html';
      };
      return;
    }

    refs.sessionBarAction.hidden = true;
  }

  function updateTeacherAccessState() {
    if (!isFormPage || !refs.teacherAccessState || !refs.teacherFormSection) return;

    console.log('[LabArchive] updateTeacherAccessState — user:', state.user?.email || 'sin sesion', '| role:', state.profile?.role || 'sin perfil', '| isTeacher:', isTeacher());

    if (!isConfigured) {
      refs.teacherAccessState.hidden = false;
      refs.teacherFormSection.hidden = true;
      refs.teacherAccessEyebrow.textContent = 'Supabase no configurado';
      refs.teacherAccessTitle.textContent = 'Falta conectar LabArchive con Supabase.';
      refs.teacherAccessDescription.textContent = 'Completa js/supabase-config.js y vuelve a cargar la pagina.';
      refs.teacherAccessLogin.hidden = true;
      console.log('[LabArchive] subir.html → acceso-restringido visible (sin configuracion), formulario oculto');
      return;
    }

    if (!state.user) {
      refs.teacherAccessState.hidden = false;
      refs.teacherFormSection.hidden = true;
      refs.teacherAccessEyebrow.textContent = 'Acceso restringido';
      refs.teacherAccessTitle.textContent = 'Inicia sesion como docente.';
      refs.teacherAccessDescription.textContent = 'Solo los usuarios con rol teacher pueden crear, editar o subir laboratorios.';
      refs.teacherAccessLogin.hidden = false;
      console.log('[LabArchive] subir.html → acceso-restringido visible (sin sesion), formulario oculto');
      return;
    }

    if (!isTeacher()) {
      refs.teacherAccessState.hidden = false;
      refs.teacherFormSection.hidden = true;
      refs.teacherAccessEyebrow.textContent = 'Permiso insuficiente';
      refs.teacherAccessTitle.textContent = 'Tu cuenta no tiene acceso de edicion.';
      refs.teacherAccessDescription.textContent = 'El rol student puede consultar y descargar laboratorios, pero no crear ni modificar contenido.';
      refs.teacherAccessLogin.hidden = true;
      console.log('[LabArchive] subir.html → acceso-restringido visible (student), formulario oculto');
      return;
    }

    refs.teacherAccessState.hidden = true;
    refs.teacherFormSection.hidden = false;
    console.log('[LabArchive] subir.html → acceso-restringido OCULTO, formulario VISIBLE (teacher OK)');
  }

  function setResultSummary(list) {
    if (!refs.resultadosTotal || !refs.resultadosContexto || !refs.favoritosTotal || !refs.ordenActivoLabel) {
      return;
    }

    const visibleLabel = list.length === 1 ? 'laboratorio visible' : 'laboratorios visibles';
    refs.resultadosTotal.textContent = `${list.length} ${visibleLabel}`;

    const context = [];
    const search = refs.inputBuscar?.value.trim();
    const category = refs.selectCategoria?.value;

    if (search) context.push(`busqueda "${search}"`);
    if (category) context.push(`categoria "${category}"`);
    if (state.soloFavoritos) context.push('solo favoritos');

    refs.resultadosContexto.textContent = context.length
      ? `Filtros activos: ${context.join(' · ')}.`
      : 'Mostrando todos los laboratorios disponibles.';

    const favCount = state.favoritos.size;
    refs.favoritosTotal.textContent = `${favCount} ${favCount === 1 ? 'favorito' : 'favoritos'}`;
    refs.ordenActivoLabel.textContent = `Orden: ${getCurrentSortLabel()}`;
  }

  function renderEmptyState(message) {
    if (!refs.contenedorLista || !refs.contenedorVacio) return;
    refs.contenedorLista.innerHTML = '';
    refs.contenedorLista.hidden = true;
    refs.contenedorVacio.hidden = false;
    refs.contenedorVacio.textContent = message;
  }

  function orderLabs(list) {
    const sort = refs.selectOrden?.value || SORT_DEFAULT;
    const copy = [...list];

    copy.sort((a, b) => {
      if (sort === 'fecha-desc' || sort === 'fecha-asc') {
        const timeA = new Date(a.created_at).getTime();
        const timeB = new Date(b.created_at).getTime();
        return sort === 'fecha-asc' ? timeA - timeB : timeB - timeA;
      }

      if (sort === 'nombre-asc' || sort === 'nombre-desc') {
        const compare = a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
        return sort === 'nombre-asc' ? compare : -compare;
      }

      if (sort === 'categoria') {
        const categoryCompare = a.categoria.localeCompare(b.categoria, 'es', { sensitivity: 'base' });
        if (categoryCompare !== 0) return categoryCompare;
        return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
      }

      return 0;
    });

    return copy;
  }

  function getProcessedLabs() {
    const search = (refs.inputBuscar?.value || '').toLowerCase().trim();
    const category = refs.selectCategoria?.value || '';

    let filtered = state.laboratorios.filter(lab => {
      const matchesName = lab.nombre.toLowerCase().includes(search);
      const matchesCategory = !category || lab.categoria === category;
      return matchesName && matchesCategory;
    });

    if (state.soloFavoritos) {
      filtered = filtered.filter(lab => state.favoritos.has(String(lab.id)));
    }

    return orderLabs(filtered);
  }

  function createCard(lab, index) {
    const fileMeta = getFileMeta(lab);
    const isFavorite = state.favoritos.has(String(lab.id));
    const article = document.createElement('article');
    const status = getLabStatus(lab);

    article.className = `lab-card${isFavorite ? ' is-fav-card' : ''}`;
    article.style.setProperty('--card-index', index);
    article.dataset.labId = lab.id;

    // Badge de estado (solo teacher lo ve; student nunca ve labs ocultos/programados)
    const statusBadge = isTeacher() ? (() => {
      const labels = { published: 'Publicado', scheduled: 'Programado', hidden: 'Oculto' };
      return `<span class="status-badge status-${status}">${labels[status]}</span>`;
    })() : '';

    // Texto del botón de toggle
    const toggleLabel = lab.is_visible ? 'Ocultar' : 'Publicar';

    const teacherActions = isTeacher()
      ? `
          <button class="edit-button" type="button" data-action="edit" data-id="${escapeHTML(lab.id)}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
            </svg>
            Editar
          </button>
          <button class="toggle-visibility-button" type="button" data-action="toggle-visibility" data-id="${escapeHTML(lab.id)}" aria-label="${toggleLabel} laboratorio">
            ${toggleLabel}
          </button>
          <button class="delete-button" type="button" data-action="delete" data-id="${escapeHTML(lab.id)}" aria-label="Eliminar ${escapeHTML(lab.nombre)}">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6M14 11v6"></path>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
            </svg>
          </button>
        `
      : '';

    article.innerHTML = `
      <header class="lab-card-header">
        <div class="lab-card-header-row">
          <span class="category-badge">${escapeHTML(lab.categoria)}</span>
          <span class="file-type-badge type-${escapeHTML(fileMeta.typeClass)}">
            ${fileMeta.icon}
            <span>${escapeHTML(fileMeta.label)}</span>
          </span>
          ${statusBadge}
        </div>
        <h3>${escapeHTML(lab.nombre)}</h3>
      </header>
      <div class="lab-card-body">
        <dl class="lab-meta">
          <div>
            <dt>Autor</dt>
            <dd>${escapeHTML(lab.autor)}</dd>
          </div>
          <div>
            <dt>Fecha</dt>
            <dd>${escapeHTML(formatDate(lab.created_at))}</dd>
          </div>
        </dl>
        <p>${escapeHTML(lab.descripcion)}</p>
      </div>
      <footer class="lab-card-footer">
        <div class="card-actions-primary">
          <button class="preview-button" type="button" data-action="preview" data-id="${escapeHTML(lab.id)}">Ver</button>
          <button class="download-button" type="button" data-action="download" data-id="${escapeHTML(lab.id)}">Descargar</button>
        </div>
        <div class="card-actions-secondary">
          <button
            class="fav-button${isFavorite ? ' is-fav' : ''}"
            type="button"
            data-action="favorite"
            data-id="${escapeHTML(lab.id)}"
            aria-pressed="${isFavorite ? 'true' : 'false'}"
            aria-label="${isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
            ${isFavorite ? 'Favorito' : 'Guardar'}
          </button>
          <button class="detail-button" type="button" data-action="detail" data-id="${escapeHTML(lab.id)}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"></path>
              <circle cx="12" cy="12" r="2.8"></circle>
            </svg>
            Detalle
          </button>
          ${teacherActions}
        </div>
      </footer>
    `;

    return article;
  }

  function renderIndex() {
    if (!isIndexPage) return;

    updateSessionBar();

    if (!isConfigured) {
      setFiltersDisabled(true);
      refs.filterBar.hidden = true;
      refs.resultsBar.hidden = true;
      setCounters([]);
      renderEmptyState('Falta configurar Supabase. Edita js/supabase-config.js para conectar Auth, Database y Storage.');
      return;
    }

    if (!state.user || !state.profile) {
      setFiltersDisabled(true);
      refs.filterBar.hidden = true;
      refs.resultsBar.hidden = true;
      setCounters([]);
      renderEmptyState('Inicia sesion para ver los laboratorios protegidos por rol.');
      return;
    }

    refs.filterBar.hidden = false;
    refs.resultsBar.hidden = false;
    setFiltersDisabled(false);
    if (refs.toggleFavoritos) {
      refs.toggleFavoritos.setAttribute('aria-pressed', String(state.soloFavoritos));
      refs.toggleFavoritos.classList.toggle('active', state.soloFavoritos);
    }
    setCounters(state.laboratorios);

    if (state.cargandoLista) {
      renderEmptyState('Cargando laboratorios desde Supabase...');
      return;
    }

    const processed = getProcessedLabs();
    setResultSummary(processed);

    refs.contenedorLista.innerHTML = '';

    if (!processed.length) {
      const search = refs.inputBuscar?.value.trim();
      const category = refs.selectCategoria?.value;
      const filters = [];

      if (state.soloFavoritos) filters.push('favoritos');
      if (search) filters.push(`nombre "${search}"`);
      if (category) filters.push(`categoria "${category}"`);

      renderEmptyState(
        filters.length
          ? `No hay laboratorios que coincidan con ${filters.join(' y ')}.`
          : 'No hay laboratorios publicados todavia.'
      );
      return;
    }

    refs.contenedorLista.hidden = false;
    refs.contenedorVacio.hidden = true;
    processed.forEach((lab, index) => refs.contenedorLista.appendChild(createCard(lab, index)));
  }

  function clearFieldErrors() {
    if (!refs.formLaboratorio) return;
    refs.formLaboratorio.querySelectorAll('.field-error').forEach(node => node.remove());
    refs.formLaboratorio.querySelectorAll('.input-error').forEach(node => node.classList.remove('input-error'));
  }

  function markFieldError(fieldId, message) {
    const input = document.getElementById(fieldId);
    if (!input) return;

    input.classList.add('input-error');
    const helper = document.createElement('span');
    helper.className = 'field-error';
    helper.textContent = message;
    input.parentElement.appendChild(helper);
  }

  function updateFormMode() {
    if (!isFormPage || !refs.formTitulo) return;

    if (!state.editandoLaboratorio) {
      refs.formEyebrow.textContent = 'Registro de laboratorio';
      refs.formTitulo.textContent = 'Registrar laboratorio';
      refs.formDescripcion.textContent = 'Organiza la informacion principal de una practica academica para mantener una presentacion clara dentro de LabArchive.';
      refs.formBanner.hidden = true;
      refs.formSubmitButton.textContent = 'Registrar';
      refs.formCancelLink.textContent = 'Cancelar';
      refs.archivoAyuda.textContent = 'Adjunta el archivo final del laboratorio en PDF, Word, PowerPoint o ZIP.';
      refs.archivoActual.hidden = true;
      return;
    }

    refs.formEyebrow.textContent = 'Edicion de laboratorio';
    refs.formTitulo.textContent = 'Editar laboratorio';
    refs.formDescripcion.textContent = 'Actualiza el contenido del laboratorio y, si hace falta, reemplaza el archivo real guardado en Supabase Storage.';
    refs.formBanner.hidden = false;
    refs.formBannerCopy.textContent = `Estas editando "${state.editandoLaboratorio.nombre}".`;
    refs.formSubmitButton.textContent = 'Guardar cambios';
    refs.formCancelLink.textContent = 'Volver al listado';
    refs.archivoAyuda.textContent = 'Puedes dejar este campo vacio si deseas conservar el archivo actual.';
    refs.archivoActual.hidden = false;
    refs.archivoActual.textContent = `Archivo actual: ${state.editandoLaboratorio.file_name}${state.editandoLaboratorio.file_size ? ` · ${formatBytes(state.editandoLaboratorio.file_size)}` : ''}`;
  }

  async function fetchProfile() {
    if (!supabase || !state.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, bio, area_estudio, intereses, especialidad, cursos, created_at')
      .eq('id', state.user.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  }

  async function fetchLaboratorios() {
    if (!supabase) return [];

    const { data, error } = await supabase
      .from('laboratorios')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async function fetchLaboratorioById(id) {
    const { data, error } = await supabase
      .from('laboratorios')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  // Guard: evita ejecuciones concurrentes de refreshSession que causan
  // race conditions donde state.profile queda en null mientras se carga.
  let _refreshing = false;

  async function refreshSession() {
    if (_refreshing) return;
    _refreshing = true;

    try {
      if (!isConfigured || !supabase) {
        updateViewLayer();
        updateNav();
        updateHero();
        updateSessionBar();
        updateTeacherAccessState();
        renderIndex();
        return;
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        showToast('No fue posible recuperar la sesion actual.', 'error');
        return;
      }

      state.session = sessionData.session;
      state.user = sessionData.session?.user || null;
      state.profile = null;
      state.laboratorios = [];
      state.soloFavoritos = false;

      if (state.user) {
        try {
          state.profile = await fetchProfile();
          loadFavoritos();
        } catch (error) {
          console.error(error);
          showToast('No se pudo cargar el perfil del usuario. Revisa profiles y sus politicas RLS.', 'error');
        }
      } else {
        state.favoritos = new Set();
      }

      updateViewLayer();
      updateNav();
      updateHero();
      updateSessionBar();
      updateTeacherAccessState();

      if (isIndexPage && state.user && state.profile) {
        await loadAndRenderLaboratorios();
      } else if (isIndexPage) {
        renderIndex();
      }

      if (isFormPage) {
        await prepareFormPage();
      }
    } finally {
      _refreshing = false;
    }
  }

  async function loadAndRenderLaboratorios() {
    if (!isIndexPage || !state.user || !state.profile) {
      renderIndex();
      return;
    }

    state.cargandoLista = true;
    renderIndex();

    try {
      state.laboratorios = await fetchLaboratorios();
    } catch (error) {
      console.error(error);
      showToast('No se pudieron cargar los laboratorios desde Supabase.', 'error');
      state.laboratorios = [];
    } finally {
      state.cargandoLista = false;
      renderIndex();
    }
  }

  function createAuthModal() {
    if (document.getElementById('auth-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'auth-overlay';
    overlay.className = 'modal-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'auth-title');

    overlay.innerHTML = `
      <div class="modal-caja auth-caja">
        <header class="auth-header">
          <div>
            <p class="detail-kicker">Supabase Auth</p>
            <h3 id="auth-title" class="modal-titulo">Iniciar sesion</h3>
            <p class="modal-desc">Accede con tu email y contrasena para entrar a LabArchive.</p>
          </div>
          <button id="auth-close" class="modal-btn-cerrar" aria-label="Cerrar autenticacion">&times;</button>
        </header>
        <form id="auth-form" class="auth-form">
          <div class="auth-field">
            <label for="auth-email">Email</label>
            <input id="auth-email" name="email" type="email" autocomplete="email" required>
          </div>
          <div class="auth-field">
            <label for="auth-password">Contrasena</label>
            <div class="auth-password-wrap">
              <input id="auth-password" name="password" type="password" autocomplete="current-password" required>
              <button id="auth-eye" class="auth-eye-btn" type="button" aria-label="Mostrar u ocultar contrasena">
                <svg id="auth-eye-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>
            <button id="auth-forgot" class="auth-forgot-btn" type="button">¿Olvidaste tu contrasena?</button>
          </div>
          <p id="auth-error" class="auth-error" hidden></p>
          <div class="auth-actions">
            <button id="auth-submit" class="primary-button" type="submit">Entrar</button>
            <button id="auth-cancel" class="modal-btn modal-btn-cancelar" type="button">Cancelar</button>
          </div>
        </form>
        <p class="auth-note">Los roles se leen desde public.profiles y la seguridad real depende de RLS.</p>
      </div>
    `;

    document.body.appendChild(overlay);

    const form = document.getElementById('auth-form');
    const emailInput = document.getElementById('auth-email');
    const passwordInput = document.getElementById('auth-password');
    const eyeButton = document.getElementById('auth-eye');
    const eyeIcon = document.getElementById('auth-eye-icon');
    const forgotButton = document.getElementById('auth-forgot');
    const submitButton = document.getElementById('auth-submit');
    const cancelButton = document.getElementById('auth-cancel');
    const closeButton = document.getElementById('auth-close');
    const errorBox = document.getElementById('auth-error');

    // SVG: ojo abierto vs cerrado
    const EYE_OPEN = '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/>';
    const EYE_SHUT = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';

    eyeButton.addEventListener('click', () => {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      eyeIcon.innerHTML = isPassword ? EYE_SHUT : EYE_OPEN;
      eyeButton.setAttribute('aria-label', isPassword ? 'Ocultar contrasena' : 'Mostrar contrasena');
    });

    forgotButton.addEventListener('click', async () => {
      const email = emailInput.value.trim();
      if (!email) {
        errorBox.hidden = false;
        errorBox.textContent = 'Escribe tu email arriba antes de recuperar la contrasena.';
        emailInput.focus();
        return;
      }
      if (!isConfigured || !supabase) {
        errorBox.hidden = false;
        errorBox.textContent = 'Supabase no esta configurado.';
        return;
      }
      forgotButton.disabled = true;
      forgotButton.textContent = 'Enviando...';
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + '/index.html'
      });
      forgotButton.disabled = false;
      forgotButton.textContent = '¿Olvidaste tu contrasena?';
      if (error) {
        errorBox.hidden = false;
        errorBox.textContent = error.message;
      } else {
        errorBox.hidden = true;
        showToast('Revisa tu email: te enviamos un enlace de recuperacion.');
      }
    });

    const closeModal = () => {
      overlay.hidden = true;
      state.authModalOpen = false;
      errorBox.hidden = true;
      errorBox.textContent = '';
      form.reset();
      passwordInput.type = 'password';
      eyeIcon.innerHTML = EYE_OPEN;
      overlay.removeEventListener('click', handleBackdrop);
      document.removeEventListener('keydown', handleEscape);
    };

    const handleBackdrop = event => {
      if (event.target === overlay) closeModal();
    };

    const handleEscape = event => {
      if (event.key === 'Escape') closeModal();
    };

    closeButton.addEventListener('click', closeModal);
    cancelButton.addEventListener('click', closeModal);

    form.addEventListener('submit', async event => {
      event.preventDefault();

      if (!isConfigured || !supabase) {
        errorBox.hidden = false;
        errorBox.textContent = 'Completa js/supabase-config.js antes de iniciar sesion.';
        return;
      }

      submitButton.disabled = true;
      submitButton.textContent = 'Entrando...';
      errorBox.hidden = true;
      errorBox.textContent = '';

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      const { error } = await supabase.auth.signInWithPassword({ email, password });

      submitButton.disabled = false;
      submitButton.textContent = 'Entrar';

      if (error) {
        errorBox.hidden = false;
        errorBox.textContent = error.message;
        return;
      }

      closeModal();
      showToast('Sesion iniciada correctamente.');
    });

    overlay.openAuthModal = () => {
      overlay.hidden = false;
      state.authModalOpen = true;
      errorBox.hidden = true;
      errorBox.textContent = '';
      emailInput.focus();
      overlay.addEventListener('click', handleBackdrop);
      document.addEventListener('keydown', handleEscape);
    };
  }

  function openAuthModal() {
    if (!isConfigured) {
      showToast('Completa js/supabase-config.js antes de iniciar sesion.', 'error');
      return;
    }

    createAuthModal();
    const overlay = document.getElementById('auth-overlay');
    overlay?.openAuthModal?.();
  }

  function createConfirmModal() {
    if (document.getElementById('confirm-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'confirm-overlay';
    overlay.className = 'modal-overlay';
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="modal-caja">
        <p class="modal-titulo">Eliminar laboratorio</p>
        <p class="modal-desc">Esta accion tambien intentara eliminar el archivo asociado del bucket privado.</p>
        <div class="modal-acciones">
          <button id="confirm-no" class="modal-btn modal-btn-cancelar">Cancelar</button>
          <button id="confirm-yes" class="modal-btn modal-btn-eliminar">Eliminar</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  function confirmDelete() {
    createConfirmModal();

    return new Promise(resolve => {
      const overlay = document.getElementById('confirm-overlay');
      const yes = document.getElementById('confirm-yes');
      const no = document.getElementById('confirm-no');

      overlay.hidden = false;
      yes.focus();

      const close = result => {
        overlay.hidden = true;
        yes.removeEventListener('click', handleYes);
        no.removeEventListener('click', handleNo);
        overlay.removeEventListener('click', handleBackdrop);
        document.removeEventListener('keydown', handleEscape);
        resolve(result);
      };

      const handleYes = () => close(true);
      const handleNo = () => close(false);
      const handleBackdrop = event => {
        if (event.target === overlay) close(false);
      };
      const handleEscape = event => {
        if (event.key === 'Escape') close(false);
      };

      yes.addEventListener('click', handleYes);
      no.addEventListener('click', handleNo);
      overlay.addEventListener('click', handleBackdrop);
      document.addEventListener('keydown', handleEscape);
    });
  }

  function createPreviewModal() {
    if (document.getElementById('preview-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'preview-overlay';
    overlay.className = 'modal-overlay';
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="modal-caja preview-caja">
        <header class="preview-header">
          <h3 id="preview-title" class="modal-titulo">Vista previa</h3>
          <button id="preview-close" class="modal-btn-cerrar" aria-label="Cerrar vista previa">&times;</button>
        </header>
        <div id="preview-body" class="preview-body"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeButton = document.getElementById('preview-close');
    const body = document.getElementById('preview-body');

    const close = () => {
      overlay.hidden = true;
      body.innerHTML = '';
      body.className = 'preview-body';
      if (state.previewObjectUrl) {
        URL.revokeObjectURL(state.previewObjectUrl);
        state.previewObjectUrl = null;
      }
      overlay.removeEventListener('click', handleBackdrop);
      document.removeEventListener('keydown', handleEscape);
    };

    const handleBackdrop = event => {
      if (event.target === overlay) close();
    };
    const handleEscape = event => {
      if (event.key === 'Escape') close();
    };

    closeButton.addEventListener('click', close);
    overlay.closePreview = close;
    overlay.bindPreviewHandlers = () => {
      overlay.addEventListener('click', handleBackdrop);
      document.addEventListener('keydown', handleEscape);
    };
  }

  function createDetailModal() {
    if (document.getElementById('detail-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'detail-overlay';
    overlay.className = 'modal-overlay';
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="modal-caja detail-caja">
        <header class="detail-header">
          <div>
            <p id="detail-kicker" class="detail-kicker">Detalle del laboratorio</p>
            <h3 id="detail-title" class="modal-titulo">Laboratorio</h3>
            <p id="detail-subtitle" class="detail-subtitle"></p>
          </div>
          <button id="detail-close" class="modal-btn-cerrar" aria-label="Cerrar detalle">&times;</button>
        </header>
        <div id="detail-body" class="detail-body"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeButton = document.getElementById('detail-close');
    const close = () => {
      overlay.hidden = true;
      overlay.removeEventListener('click', handleBackdrop);
      document.removeEventListener('keydown', handleEscape);
    };
    const handleBackdrop = event => {
      if (event.target === overlay) close();
    };
    const handleEscape = event => {
      if (event.key === 'Escape') close();
    };

    closeButton.addEventListener('click', close);
    overlay.closeDetail = close;
    overlay.bindDetailHandlers = () => {
      overlay.addEventListener('click', handleBackdrop);
      document.addEventListener('keydown', handleEscape);
    };
  }

  async function downloadLaboratorio(lab) {
    try {
      const { data, error } = await supabase.storage.from(storageBucket).download(lab.storage_path);
      if (error) throw error;

      const objectUrl = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = lab.file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (error) {
      console.error(error);
      showToast('No se pudo descargar el archivo.', 'error');
    }
  }

  async function previewLaboratorio(lab) {
    createPreviewModal();

    try {
      const { data, error } = await supabase.storage.from(storageBucket).download(lab.storage_path);
      if (error) throw error;

      const fileMeta = getFileMeta(lab);
      const overlay = document.getElementById('preview-overlay');
      const title = document.getElementById('preview-title');
      const body = document.getElementById('preview-body');

      overlay.closePreview?.();

      title.textContent = lab.file_name;
      body.innerHTML = '';
      body.className = 'preview-body';

      state.previewObjectUrl = URL.createObjectURL(data);

      if (fileMeta.extension === 'pdf') {
        const iframe = document.createElement('iframe');
        iframe.className = 'preview-iframe';
        iframe.src = state.previewObjectUrl;
        iframe.title = `Vista previa de ${lab.file_name}`;
        body.appendChild(iframe);
      } else {
        body.classList.add('is-word');
        body.innerHTML = `
          <div class="word-preview-icon">${fileMeta.icon}</div>
          <h4 class="word-preview-title">${escapeHTML(lab.file_name)}</h4>
          <p class="word-preview-desc">El formato .${escapeHTML(fileMeta.extension || 'archivo')} no tiene vista previa segura en navegador. Puedes descargar el archivo real desde el boton inferior.</p>
          <button id="preview-download" class="primary-button" type="button">Descargar archivo</button>
        `;

        document.getElementById('preview-download')?.addEventListener('click', () => {
          const link = document.createElement('a');
          link.href = state.previewObjectUrl;
          link.download = lab.file_name;
          document.body.appendChild(link);
          link.click();
          link.remove();
        });
      }

      overlay.hidden = false;
      overlay.bindPreviewHandlers?.();
    } catch (error) {
      console.error(error);
      showToast('No se pudo abrir el archivo seleccionado.', 'error');
    }
  }

  function openDetail(lab) {
    createDetailModal();

    const fileMeta = getFileMeta(lab);
    const overlay = document.getElementById('detail-overlay');
    const kicker = document.getElementById('detail-kicker');
    const title = document.getElementById('detail-title');
    const subtitle = document.getElementById('detail-subtitle');
    const body = document.getElementById('detail-body');
    const favorite = state.favoritos.has(String(lab.id));

    overlay.closeDetail?.();

    kicker.textContent = favorite ? 'Detalle del laboratorio favorito' : 'Detalle del laboratorio';
    title.textContent = lab.nombre;
    subtitle.textContent = `${lab.categoria} · ${formatDate(lab.created_at)}`;

    body.innerHTML = `
      <div class="detail-summary">
        <span class="category-badge">${escapeHTML(lab.categoria)}</span>
        <span class="file-type-badge type-${escapeHTML(fileMeta.typeClass)}">
          ${fileMeta.icon}
          <span>${escapeHTML(fileMeta.label)}</span>
        </span>
        ${favorite ? '<span class="detail-pill">Favorito</span>' : ''}
      </div>
      <div class="detail-description">
        <p>${escapeHTML(lab.descripcion)}</p>
      </div>
      <dl class="detail-grid">
        <div>
          <dt>Autor</dt>
          <dd>${escapeHTML(lab.autor)}</dd>
        </div>
        <div>
          <dt>Fecha de publicacion</dt>
          <dd>${escapeHTML(formatDate(lab.created_at))}</dd>
        </div>
        <div>
          <dt>Archivo</dt>
          <dd>${escapeHTML(lab.file_name)}</dd>
        </div>
        <div>
          <dt>Tamano</dt>
          <dd>${escapeHTML(formatBytes(lab.file_size) || 'No disponible')}</dd>
        </div>
      </dl>
      <section class="detail-file-panel" aria-label="Archivo asociado">
        <div class="detail-file-copy">
          <p class="detail-file-label">Acciones disponibles</p>
          <strong>${escapeHTML(lab.file_name)}</strong>
          <span>El archivo se descarga desde un bucket privado protegido por RLS.</span>
        </div>
        <div class="detail-actions">
          <button id="detail-preview" class="preview-button" type="button">Ver archivo</button>
          <button id="detail-download" class="download-button" type="button">Descargar</button>
          ${isTeacher() ? '<button id="detail-edit" class="edit-button" type="button">Editar</button>' : ''}
        </div>
      </section>
    `;

    document.getElementById('detail-preview')?.addEventListener('click', () => previewLaboratorio(lab));
    document.getElementById('detail-download')?.addEventListener('click', () => downloadLaboratorio(lab));
    document.getElementById('detail-edit')?.addEventListener('click', () => {
      window.location.href = `subir.html?editar=${encodeURIComponent(lab.id)}`;
    });

    overlay.hidden = false;
    overlay.bindDetailHandlers?.();
  }

  function toggleFavorite(labId) {
    const id = String(labId);

    if (state.favoritos.has(id)) {
      state.favoritos.delete(id);
      showToast('Laboratorio quitado de favoritos.');
    } else {
      state.favoritos.add(id);
      showToast('Laboratorio agregado a favoritos.');
    }

    saveFavoritos();
    renderIndex();
  }

  async function deleteLaboratorio(lab) {
    const confirmed = await confirmDelete();
    if (!confirmed) return;

    try {
      const { error: deleteRowError } = await supabase
        .from('laboratorios')
        .delete()
        .eq('id', lab.id);

      if (deleteRowError) throw deleteRowError;

      const { error: storageError } = await supabase.storage.from(storageBucket).remove([lab.storage_path]);
      if (storageError) {
        console.error(storageError);
      }

      state.favoritos.delete(String(lab.id));
      saveFavoritos();
      showToast('Laboratorio eliminado correctamente.');
      await loadAndRenderLaboratorios();
    } catch (error) {
      console.error(error);
      showToast('No se pudo eliminar el laboratorio.', 'error');
    }
  }

  async function handleCardAction(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;

    const action = button.dataset.action;
    const labId = button.dataset.id;
    const lab = state.laboratorios.find(item => String(item.id) === String(labId));

    if (!lab) return;

    if (action === 'favorite') {
      toggleFavorite(lab.id);
      return;
    }

    if (action === 'detail') {
      openDetail(lab);
      return;
    }

    if (action === 'preview') {
      await previewLaboratorio(lab);
      return;
    }

    if (action === 'download') {
      await downloadLaboratorio(lab);
      return;
    }

    if (action === 'edit' && isTeacher()) {
      window.location.href = `subir.html?editar=${encodeURIComponent(lab.id)}`;
      return;
    }

    if (action === 'toggle-visibility' && isTeacher()) {
      const newVisible = !lab.is_visible;
      try {
        const { error } = await supabase
          .from('laboratorios')
          .update({ is_visible: newVisible })
          .eq('id', lab.id);
        if (error) throw error;
        // Actualizar localmente sin recargar toda la lista
        lab.is_visible = newVisible;
        showToast(newVisible ? 'Laboratorio publicado.' : 'Laboratorio ocultado.');
        renderIndex();
      } catch (err) {
        console.error(err);
        showToast('No se pudo cambiar la visibilidad.', 'error');
      }
      return;
    }

    if (action === 'delete' && isTeacher()) {
      await deleteLaboratorio(lab);
    }
  }

  async function prepareFormPage() {
    if (!isFormPage) return;

    updateTeacherAccessState();

    if (!isConfigured || !state.user || !isTeacher()) {
      return;
    }

    updateFormMode();

    const params = new URLSearchParams(window.location.search);
    const editingId = params.get('editar');

    if (!editingId) {
      state.editandoLaboratorio = null;
      updateFormMode();
      refs.campoArchivo.required = true;
      // Valores por defecto para nuevo laboratorio
      if (refs.campoIsVisible) refs.campoIsVisible.checked = true;
      if (refs.campoPublishAt) refs.campoPublishAt.value = '';
      return;
    }

    try {
      state.editandoLaboratorio = await fetchLaboratorioById(editingId);

      if (!state.editandoLaboratorio) {
        showToast('No se encontro el laboratorio solicitado.', 'error');
        state.editandoLaboratorio = null;
        updateFormMode();
        return;
      }

      refs.campoNombre.value    = state.editandoLaboratorio.nombre;
      refs.campoAutor.value     = state.editandoLaboratorio.autor;
      refs.campoCategoria.value = state.editandoLaboratorio.categoria;
      refs.campoDescripcion.value = state.editandoLaboratorio.descripcion;
      refs.campoArchivo.required  = false;

      // Rellenar campos de visibilidad al editar
      if (refs.campoIsVisible) {
        refs.campoIsVisible.checked = state.editandoLaboratorio.is_visible !== false;
      }
      if (refs.campoPublishAt && state.editandoLaboratorio.publish_at) {
        // Convertir UTC a formato datetime-local (YYYY-MM-DDTHH:MM)
        const dt = new Date(state.editandoLaboratorio.publish_at);
        const pad = n => String(n).padStart(2, '0');
        refs.campoPublishAt.value = `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
      } else if (refs.campoPublishAt) {
        refs.campoPublishAt.value = '';
      }

      updateFormMode();
    } catch (error) {
      console.error(error);
      showToast('No se pudo cargar el laboratorio para edicion.', 'error');
    }
  }

  async function uploadFile(file) {
    const path = `${state.user.id}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const { data, error } = await supabase.storage.from(storageBucket).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined
    });

    if (error) throw error;
    return data.path;
  }

  async function handleFormSubmit(event) {
    event.preventDefault();

    if (!isTeacher()) {
      showToast('Tu cuenta no tiene permisos para publicar laboratorios.', 'error');
      return;
    }

    clearFieldErrors();

    const nombre     = refs.campoNombre.value.trim();
    const autor      = refs.campoAutor.value.trim();
    const categoria  = refs.campoCategoria.value;
    const descripcion = refs.campoDescripcion.value.trim();
    const archivo    = refs.campoArchivo.files[0];
    const requiresFile = !state.editandoLaboratorio;

    // Visibilidad
    const isVisible  = refs.campoIsVisible ? refs.campoIsVisible.checked : true;
    const publishAtRaw = refs.campoPublishAt?.value || '';
    const publishAt  = publishAtRaw ? new Date(publishAtRaw).toISOString() : null;

    const invalidFields = [
      { id: 'nombre',      valid: Boolean(nombre),      message: 'Este campo es obligatorio.' },
      { id: 'autor',       valid: Boolean(autor),        message: 'Este campo es obligatorio.' },
      { id: 'categoria',   valid: Boolean(categoria),    message: 'Este campo es obligatorio.' },
      { id: 'descripcion', valid: Boolean(descripcion),  message: 'Este campo es obligatorio.' },
      { id: 'archivo',     valid: !requiresFile || Boolean(archivo), message: 'Adjunta un archivo real para continuar.' }
    ].filter(item => !item.valid);

    if (invalidFields.length) {
      invalidFields.forEach(field => markFieldError(field.id, field.message));
      return;
    }

    refs.formSubmitButton.disabled = true;
    refs.formSubmitButton.textContent = state.editandoLaboratorio ? 'Guardando...' : 'Registrando...';

    let uploadedPath = null;

    try {
      if (archivo) {
        uploadedPath = await uploadFile(archivo);
      }

      if (state.editandoLaboratorio) {
        const payload = {
          nombre, autor, categoria, descripcion,
          is_visible: isVisible,
          publish_at: publishAt
        };

        if (uploadedPath) {
          payload.file_name    = archivo.name;
          payload.storage_path = uploadedPath;
          payload.mime_type    = archivo.type || null;
          payload.file_size    = archivo.size || null;
        }

        const { error: updateError } = await supabase
          .from('laboratorios')
          .update(payload)
          .eq('id', state.editandoLaboratorio.id);

        if (updateError) throw updateError;

        if (uploadedPath && state.editandoLaboratorio.storage_path) {
          const { error: removeOldError } = await supabase.storage
            .from(storageBucket)
            .remove([state.editandoLaboratorio.storage_path]);
          if (removeOldError) console.error(removeOldError);
        }

        sessionStorage.setItem('labarchive_feedback', 'Laboratorio actualizado correctamente.');
        window.location.href = 'index.html';
        return;
      }

      const { error: insertError } = await supabase
        .from('laboratorios')
        .insert({
          nombre, autor, categoria, descripcion,
          file_name:    archivo.name,
          storage_path: uploadedPath,
          mime_type:    archivo.type || null,
          file_size:    archivo.size || null,
          is_visible:   isVisible,
          publish_at:   publishAt
        });

      if (insertError) throw insertError;

      sessionStorage.setItem('labarchive_feedback', 'Laboratorio registrado correctamente.');
      window.location.href = 'index.html';
    } catch (error) {
      console.error(error);

      if (uploadedPath) {
        await supabase.storage.from(storageBucket).remove([uploadedPath]);
      }

      showToast('No se pudo guardar el laboratorio en Supabase.', 'error');
      refs.formSubmitButton.disabled = false;
      refs.formSubmitButton.textContent = state.editandoLaboratorio ? 'Guardar cambios' : 'Registrar';
    }
  }

  function consumeFeedback() {
    const message = sessionStorage.getItem('labarchive_feedback');
    if (!message) return;
    sessionStorage.removeItem('labarchive_feedback');
    showToast(message);
  }

  /* ================================================================
     MODAL DE PERFIL
     ================================================================ */

  function createProfileModal() {
    if (document.getElementById('profile-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'profile-overlay';
    overlay.className = 'modal-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'profile-title');

    overlay.innerHTML = `
      <div class="modal-caja profile-caja">
        <header class="profile-header">
          <div class="profile-avatar-block">
            <div class="profile-avatar" id="profile-avatar" aria-hidden="true">?</div>
            <div>
              <p class="detail-kicker" id="profile-kicker">Mi perfil</p>
              <h3 id="profile-title" class="modal-titulo">Usuario</h3>
              <p id="profile-subtitle" class="detail-subtitle"></p>
            </div>
          </div>
          <button id="profile-close" class="modal-btn-cerrar" aria-label="Cerrar perfil">&times;</button>
        </header>

        <div class="profile-stats" aria-label="Estadisticas del usuario">
          <div>
            <strong id="profile-stat-labs">--</strong>
            <span id="profile-stat-labs-label">laboratorios</span>
          </div>
          <div>
            <strong id="profile-stat-favs">0</strong>
            <span>favoritos</span>
          </div>
          <div>
            <strong id="profile-stat-since">--</strong>
            <span>miembro desde</span>
          </div>
        </div>

        <form id="profile-form" class="profile-form">
          <section class="profile-section">
            <h4 class="profile-section-title">Informacion general</h4>
            <div class="auth-field">
              <label for="profile-fullname">Nombre visible</label>
              <input id="profile-fullname" name="fullname" type="text" autocomplete="name" placeholder="Tu nombre completo">
            </div>
            <div class="auth-field">
              <label for="profile-bio">Biografia corta</label>
              <textarea id="profile-bio" name="bio" rows="3" placeholder="Cuéntanos algo sobre ti..."></textarea>
            </div>
          </section>

          <section id="profile-student-section" class="profile-section" hidden>
            <h4 class="profile-section-title">Perfil de alumno</h4>
            <div class="auth-field">
              <label for="profile-area">Carrera / area de estudio</label>
              <input id="profile-area" name="area" type="text" placeholder="Ej. Ingenieria en Sistemas">
            </div>
            <div class="auth-field">
              <label for="profile-intereses">Intereses academicos</label>
              <input id="profile-intereses" name="intereses" type="text" placeholder="Ej. redes, ciberseguridad, bases de datos">
              <p class="field-help">Separa los intereses con comas. Se mostraran como etiquetas.</p>
            </div>
          </section>

          <section id="profile-teacher-section" class="profile-section" hidden>
            <h4 class="profile-section-title">Perfil de docente</h4>
            <div class="auth-field">
              <label for="profile-especialidad">Area de especialidad</label>
              <input id="profile-especialidad" name="especialidad" type="text" placeholder="Ej. Redes y telecomunicaciones">
            </div>
            <div class="auth-field">
              <label for="profile-cursos">Cursos que imparte</label>
              <input id="profile-cursos" name="cursos" type="text" placeholder="Ej. Redes, Base de Datos, Cloud Computing">
              <p class="field-help">Separa los cursos con comas. Se mostraran como etiquetas.</p>
            </div>
          </section>

          <p id="profile-error" class="auth-error" hidden></p>

          <div class="auth-actions">
            <button id="profile-save" class="primary-button" type="submit">Guardar cambios</button>
            <button id="profile-cancel" class="modal-btn modal-btn-cancelar" type="button">Cancelar</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(overlay);

    const form      = document.getElementById('profile-form');
    const closeBtn  = document.getElementById('profile-close');
    const cancelBtn = document.getElementById('profile-cancel');
    const errorBox  = document.getElementById('profile-error');

    const close = () => {
      overlay.hidden = true;
      errorBox.hidden = true;
      overlay.removeEventListener('click', handleBackdrop);
      document.removeEventListener('keydown', handleEscape);
    };
    const handleBackdrop = e => { if (e.target === overlay) close(); };
    const handleEscape   = e => { if (e.key === 'Escape') close(); };

    closeBtn.addEventListener('click', close);
    cancelBtn.addEventListener('click', close);

    form.addEventListener('submit', async event => {
      event.preventDefault();
      await saveProfile(errorBox);
    });

    overlay.openProfileModal = () => {
      overlay.hidden = false;
      populateProfileModal();
      overlay.addEventListener('click', handleBackdrop);
      document.addEventListener('keydown', handleEscape);
    };
  }

  function populateProfileModal() {
    const p    = state.profile;
    const user = state.user;
    const name = p?.full_name || user?.email || 'Usuario';

    // Avatar con iniciales
    const avatarEl = document.getElementById('profile-avatar');
    if (avatarEl) avatarEl.textContent = getInitials(name);

    // Header
    const titleEl = document.getElementById('profile-title');
    if (titleEl) titleEl.textContent = name;

    const subtitleEl = document.getElementById('profile-subtitle');
    if (subtitleEl) {
      subtitleEl.textContent = `${user?.email || ''} · ${getRoleLabel()}`;
    }

    // Campos comunes
    const fnEl  = document.getElementById('profile-fullname');
    const bioEl = document.getElementById('profile-bio');
    if (fnEl)  fnEl.value  = p?.full_name || '';
    if (bioEl) bioEl.value = p?.bio || '';

    // Campos por rol
    const studentSection = document.getElementById('profile-student-section');
    const teacherSection = document.getElementById('profile-teacher-section');

    if (isTeacher()) {
      if (studentSection) studentSection.hidden = true;
      if (teacherSection) teacherSection.hidden = false;
      const espEl   = document.getElementById('profile-especialidad');
      const cursEl  = document.getElementById('profile-cursos');
      if (espEl)  espEl.value  = p?.especialidad || '';
      if (cursEl) cursEl.value = p?.cursos || '';
    } else {
      if (teacherSection) teacherSection.hidden = true;
      if (studentSection) studentSection.hidden = false;
      const areaEl = document.getElementById('profile-area');
      const intEl  = document.getElementById('profile-intereses');
      if (areaEl) areaEl.value = p?.area_estudio || '';
      if (intEl)  intEl.value  = p?.intereses || '';
    }

    // Estadisticas
    const labsStat  = document.getElementById('profile-stat-labs');
    const favsStat  = document.getElementById('profile-stat-favs');
    const sinceStat = document.getElementById('profile-stat-since');
    const labsLabel = document.getElementById('profile-stat-labs-label');

    if (isTeacher()) {
      if (labsStat)  labsStat.textContent  = state.laboratorios.length;
      if (labsLabel) labsLabel.textContent = 'publicados';
    } else {
      if (labsStat)  labsStat.textContent  = '--';
      if (labsLabel) labsLabel.textContent = 'laboratorios';
    }
    if (favsStat)  favsStat.textContent  = state.favoritos.size;
    if (sinceStat) sinceStat.textContent = p?.created_at ? formatDate(p.created_at) : '--';
  }

  async function saveProfile(errorBox) {
    const saveBtn = document.getElementById('profile-save');
    if (!saveBtn || !supabase || !state.user) return;

    const payload = {
      full_name: (document.getElementById('profile-fullname')?.value || '').trim(),
      bio:       (document.getElementById('profile-bio')?.value || '').trim()
    };

    if (isTeacher()) {
      payload.especialidad = (document.getElementById('profile-especialidad')?.value || '').trim();
      payload.cursos       = (document.getElementById('profile-cursos')?.value || '').trim();
    } else {
      payload.area_estudio = (document.getElementById('profile-area')?.value || '').trim();
      payload.intereses    = (document.getElementById('profile-intereses')?.value || '').trim();
    }

    saveBtn.disabled    = true;
    saveBtn.textContent = 'Guardando...';
    if (errorBox) { errorBox.hidden = true; errorBox.textContent = ''; }

    try {
      const { error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', state.user.id);

      if (error) throw error;

      // Actualizar estado local (role no se toca)
      state.profile = { ...state.profile, ...payload };

      // Refrescar el chip del navbar
      updateNav();

      // Refrescar el header del modal con el nuevo nombre
      const newName = payload.full_name || state.user.email;
      const titleEl  = document.getElementById('profile-title');
      const avatarEl = document.getElementById('profile-avatar');
      if (titleEl)  titleEl.textContent  = newName;
      if (avatarEl) avatarEl.textContent = getInitials(newName);

      showToast('Perfil actualizado correctamente.');
    } catch (err) {
      console.error('[LabArchive] saveProfile error:', err);
      if (errorBox) {
        errorBox.hidden = false;
        errorBox.textContent = err.message || 'No se pudo guardar el perfil.';
      } else {
        showToast('No se pudo guardar el perfil.', 'error');
      }
    } finally {
      saveBtn.disabled    = false;
      saveBtn.textContent = 'Guardar cambios';
    }
  }

  function openProfileModal() {
    if (!state.user) return;
    createProfileModal();
    document.getElementById('profile-overlay')?.openProfileModal?.();
  }

  function bindEvents() {
    refs.navLoginButton?.addEventListener('click', openAuthModal);
    refs.landingLoginBtn?.addEventListener('click', openAuthModal);
    refs.navLogoutButton?.addEventListener('click', async () => {
      if (!supabase) return;

      const { error } = await supabase.auth.signOut();
      if (error) {
        showToast('No se pudo cerrar la sesion.', 'error');
        return;
      }

      showToast('Sesion cerrada correctamente.');
    });
    refs.teacherAccessLogin?.addEventListener('click', openAuthModal);

    // Chip de usuario: abre el modal de perfil al hacer click
    refs.navUserChip?.addEventListener('click', openProfileModal);

    refs.heroCta?.addEventListener('click', event => {
      if (!isConfigured) return;
      if (!state.user) {
        event.preventDefault();
        openAuthModal();
      }
    });

    refs.inputBuscar?.addEventListener('input', renderIndex);
    refs.selectCategoria?.addEventListener('change', renderIndex);
    refs.selectOrden?.addEventListener('change', renderIndex);
    refs.toggleFavoritos?.addEventListener('click', () => {
      state.soloFavoritos = !state.soloFavoritos;
      refs.toggleFavoritos.setAttribute('aria-pressed', String(state.soloFavoritos));
      refs.toggleFavoritos.classList.toggle('active', state.soloFavoritos);
      renderIndex();
    });
    refs.limpiarFiltros?.addEventListener('click', () => {
      if (refs.inputBuscar) refs.inputBuscar.value = '';
      if (refs.selectCategoria) refs.selectCategoria.value = '';
      if (refs.selectOrden) refs.selectOrden.value = SORT_DEFAULT;
      state.soloFavoritos = false;
      if (refs.toggleFavoritos) {
        refs.toggleFavoritos.setAttribute('aria-pressed', 'false');
        refs.toggleFavoritos.classList.remove('active');
      }
      renderIndex();
    });

    refs.contenedorLista?.addEventListener('click', event => {
      void handleCardAction(event);
    });

    refs.formLaboratorio?.addEventListener('submit', event => {
      void handleFormSubmit(event);
    });

    refs.formLaboratorio?.querySelectorAll('input, select, textarea').forEach(element => {
      const clearError = () => {
        element.classList.remove('input-error');
        element.parentElement.querySelector('.field-error')?.remove();
      };

      element.addEventListener('input', clearError);
      element.addEventListener('change', clearError);
    });
  }

  bindEvents();
  consumeFeedback();
  createAuthModal();

  // onAuthStateChange dispara inmediatamente con la sesion actual y luego
  // en cada cambio (login / logout). Es la unica fuente de verdad para
  // inicializar y actualizar el estado. Se elimina la llamada directa a
  // refreshSession() para evitar la race condition que dejaba state.profile
  // en null y mostraba estados de UI incorrectos segun rol.
  if (isConfigured && supabase) {
    supabase.auth.onAuthStateChange((_event, _session) => {
      setTimeout(() => {
        void refreshSession();
      }, 50);
    });
  } else {
    // Sin Supabase: render inmediato en modo sin configuracion
    void refreshSession();
  }
});
