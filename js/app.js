/* Portfolio de Abril Moyano. El contenido vive en contenido/contenido.js:
   no hace falta tocar este archivo para agregar trabajos. */
(function () {
  'use strict';
  var C, S;
  var main = document.getElementById('contenido');
  var filtros = { foto: 'Todo', prod: 'Todo' };

  // Se pide con un número distinto cada vez para que los cambios se vean enseguida.
  var carga = document.createElement('script');
  carga.src = 'contenido/contenido.js?t=' + Date.now();
  carga.onload = function () { C = window.CONTENIDO; S = C.sitio; iniciar(); };
  carga.onerror = function () { main.innerHTML = '<p class="aviso">No se pudo cargar el contenido. Probá recargar la página.</p>'; };
  document.head.appendChild(carga);

  function e(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function parrafos(t) {
    return String(t || '').split(/\n\s*\n/).filter(Boolean)
      .map(function (p) { return '<p>' + e(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  function fecha(f) {
    if (!f) return '';
    var d = new Date(f + 'T12:00:00');
    return isNaN(d) ? f : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function img(f, alt, grande, prioridad) {
    return '<img src="' + e(grande ? f.g : f.c) + '" width="' + (+f.w || 4) + '" height="' + (+f.h || 3) +
      '" alt="' + e(alt) + '"' + (prioridad ? '' : ' loading="lazy"') + ' decoding="async">';
  }
  function visibles(lista) { return (lista || []).filter(function (x) { return x.visible !== false; }); }
  function portadaDe(x) { return x.portada || (x.fotos || [])[0] || null; }
  function destello(clase) {
    return '<svg class="destello ' + clase + '" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0z"/></svg>';
  }

  /* ---------- Portada y secciones ---------- */
  function inicio() {
    var p = S.portada || [];
    var marcos = [0, 1, 2].map(function (i) {
      return '<div class="marco marco-' + i + (p[i] ? '' : ' vacio') + '">' +
        (p[i] ? img(p[i], 'Fotografía de ' + S.nombre, i === 0, true) : '') + '</div>';
    }).join('');
    var partes = S.nombre.split(' ');
    return '<section id="inicio" class="portada">' +
      '<div class="portada-texto">' +
        '<h1><span>' + e(partes[0]) + '</span> <span>' + e(partes.slice(1).join(' ')) + '</span></h1>' +
        '<p class="oficio">' + e(S.titulo) + '</p>' +
        '<p class="estudio">' + e(S.estudio) + '</p>' +
        '<div class="botones"><a class="boton" href="#fotografia">Ver fotografía</a>' +
        '<a class="boton" href="#produccion">Ver producción</a></div>' +
      '</div><div class="collage">' + marcos + destello('d1') + destello('d2') + destello('d3') + '</div></section>';
  }

  function sobreMi() {
    return '<section id="sobre-mi" class="seccion sobre revelar">' +
      '<div class="retrato' + (S.retrato ? '' : ' vacio') + '">' +
        (S.retrato ? img(S.retrato, 'Retrato de ' + S.nombre, true) : '<span aria-hidden="true">AM</span>') +
        destello('d4') + '</div>' +
      '<div><h2>Sobre mí</h2><p class="saludo">' + e(S.saludo) + '</p>' + parrafos(S.sobreMi) +
      '<ul class="intereses">' + (S.intereses || []).map(function (i) { return '<li>' + e(i) + '</li>'; }).join('') +
      '</ul></div></section>';
  }

  function tarjeta(x, tipo) {
    var p = portadaDe(x);
    var meta = tipo === 'foto' ? [x.categoria, fecha(x.fecha)] : [x.categoria, x.anio];
    return '<a class="tarjeta" href="#/' + (tipo === 'foto' ? 'album' : 'proyecto') + '/' + encodeURIComponent(x.id) + '">' +
      '<div class="tapa' + (p ? '' : ' vacio') + '">' + (p ? img(p, '') : '') + '</div>' +
      '<h3>' + e(x.titulo) + '</h3><p>' + e(meta.filter(Boolean).join(' · ')) + '</p></a>';
  }

  function coleccion(tipo) {
    var foto = tipo === 'foto';
    var todos = visibles(foto ? C.albumes : C.proyectos);
    var categorias = (foto ? C.categoriasFoto : C.categoriasProd) || [];
    var usadas = categorias.filter(function (c) { return todos.some(function (x) { return x.categoria === c; }); });
    todos.forEach(function (x) { if (x.categoria && usadas.indexOf(x.categoria) < 0) usadas.push(x.categoria); });
    var actual = usadas.indexOf(filtros[tipo]) >= 0 ? filtros[tipo] : 'Todo';
    var cuerpo;
    if (todos.length) {
      var lista = todos.filter(function (x) { return actual === 'Todo' || x.categoria === actual; });
      cuerpo = (usadas.length > 1 ? '<div class="filtros" data-tipo="' + tipo + '">' + ['Todo'].concat(usadas).map(function (c) {
        return '<button aria-pressed="' + (c === actual) + '" data-cat="' + e(c) + '">' + e(c) + '</button>';
      }).join('') + '</div>' : '') +
        '<div class="grilla">' + lista.map(function (x) { return tarjeta(x, tipo); }).join('') + '</div>';
    } else {
      cuerpo = '<div class="proximamente">' + destello('d5') + '<p>' +
        (foto ? 'Muy pronto, los primeros álbumes.' : 'Muy pronto, los primeros proyectos.') + '</p><ul class="intereses">' +
        categorias.map(function (c) { return '<li>' + e(c) + '</li>'; }).join('') + '</ul></div>';
    }
    return '<section id="' + (foto ? 'fotografia' : 'produccion') + '" class="seccion revelar">' +
      '<h2>' + (foto ? 'Fotografía' : 'Producción audiovisual') + '</h2>' + cuerpo + '</section>';
  }

  function contacto() {
    var ig = String(S.instagram || '').replace(/^@/, '');
    return '<section id="contacto" class="seccion contacto revelar">' + destello('d6') +
      '<h2>Contacto</h2><p class="invitacion">' + e(S.invitacion) + '</p><div class="botones">' +
      (ig ? '<a class="boton lleno" target="_blank" rel="noopener" href="https://www.instagram.com/' + encodeURIComponent(ig) + '/">Instagram @' + e(ig) + '</a>' : '') +
      (S.email ? '<a class="boton" href="mailto:' + e(S.email) + '">' + e(S.email) + '</a>' : '') +
      '</div></section>';
  }

  /* ---------- Páginas de álbum y proyecto ---------- */
  function galeria(fotos, titulo) {
    return '<div class="galeria">' + (fotos || []).map(function (f, i) {
      return '<button data-i="' + i + '" aria-label="Ampliar foto ' + (i + 1) + '">' + img(f, titulo + ', foto ' + (i + 1)) + '</button>';
    }).join('') + '</div>';
  }
  function video(v) {
    var u;
    try { u = new URL(v.url); } catch (_) { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';
    var host = u.hostname.replace(/^(www|m)\./, ''), src = '', m;
    if (host === 'youtu.be') src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(u.pathname.slice(1));
    else if (host === 'youtube.com') {
      m = u.pathname.match(/^\/(shorts|live|embed)\/([\w-]+)/);
      var id = u.searchParams.get('v') || (m && m[2]);
      if (id) src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id);
    } else if (host === 'vimeo.com' && (m = u.pathname.match(/^\/(\d+)(?:\/(\w+))?/))) {
      src = 'https://player.vimeo.com/video/' + m[1] + (m[2] ? '?h=' + m[2] : '');
    }
    var enlace = '<a target="_blank" rel="noopener" href="' + e(u.href) + '">' + e(v.titulo || 'Ver video') + ' ↗</a>';
    return '<div class="video">' + (src ? '<iframe loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" title="' +
      e(v.titulo || 'Video') + '" src="' + e(src) + '"></iframe>' : '') + '<p>' + enlace + '</p></div>';
  }

  function detalle(x, foto) {
    var p = portadaDe(x);
    var volver = foto ? '<a class="volver" href="#fotografia">← Volver a Fotografía</a>'
      : '<a class="volver" href="#produccion">← Volver a Producción audiovisual</a>';
    var datos = foto ? [['Categoría', x.categoria], ['Fecha', fecha(x.fecha)]]
      : [['Año', x.anio], ['Tipo de producción', x.categoria], ['Mi rol', x.rol]];
    var html = '<article class="detalle">' + volver +
      (p ? '<div class="cabecera">' + img(p, x.titulo, true, true) + '</div>' : '') +
      '<h1>' + e(x.titulo) + '</h1><dl>' + datos.filter(function (d) { return d[1]; }).map(function (d) {
        return '<div><dt>' + d[0] + '</dt><dd>' + e(d[1]) + '</dd></div>';
      }).join('') + '</dl><div class="descripcion">' + parrafos(x.descripcion) + '</div>';
    if (!foto) {
      var vids = (x.videos || []).map(video).join('');
      if (vids) html += '<h2>Videos</h2><div class="videos">' + vids + '</div>';
    }
    if ((x.fotos || []).length) html += (foto ? '' : '<h2>Detrás de escena</h2>') + galeria(x.fotos, x.titulo);
    if (!foto && (x.equipo || []).length) {
      html += '<h2>Equipo</h2><ul class="equipo">' + x.equipo.map(function (m) {
        return '<li><strong>' + e(m.nombre) + '</strong><span>' + e(m.rol) + '</span></li>';
      }).join('') + '</ul>';
    }
    return html + volver + '</article>';
  }

  /* ---------- Navegación ---------- */
  var fotosActuales = [], tituloActual = '', enDetalle = null;
  function mostrar() {
    var h = location.hash, m = h.match(/^#\/(album|proyecto)\/(.+)$/);
    cerrarMenu();
    if (visor.open) visor.close();
    if (m) {
      var foto = m[1] === 'album', id;
      try { id = decodeURIComponent(m[2]); } catch (_) { id = ''; }
      var x = visibles(foto ? C.albumes : C.proyectos).filter(function (y) { return y.id === id; })[0];
      if (x) {
        enDetalle = true; fotosActuales = x.fotos || []; tituloActual = x.titulo;
        main.innerHTML = detalle(x, foto);
        document.title = x.titulo + ' — ' + S.nombre;
        window.scrollTo({ top: 0, behavior: 'instant' });
        marcar(foto ? 'fotografia' : 'produccion');
        return;
      }
    }
    if (enDetalle !== false) {
      main.innerHTML = inicio() + sobreMi() + coleccion('foto') + coleccion('prod') + contacto();
      enDetalle = false;
      document.title = S.nombre + ' — Fotógrafa y productora audiovisual';
      observar();
      var d = h.length > 1 && !m && document.getElementById(h.slice(1));
      if (d) d.scrollIntoView({ behavior: 'instant' }); else window.scrollTo({ top: 0, behavior: 'instant' });
      espiar();
    }
  }

  var observador, espia;
  function observar() {
    var els = main.querySelectorAll('.revelar');
    if (!('IntersectionObserver' in window)) return;
    if (observador) observador.disconnect();
    observador = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('visto'); observador.unobserve(x.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (el) { el.classList.add('espera'); observador.observe(el); });
  }
  function espiar() {
    if (!('IntersectionObserver' in window)) return;
    if (espia) espia.disconnect();
    espia = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting && !enDetalle) marcar(x.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    main.querySelectorAll('section').forEach(function (s) { espia.observe(s); });
  }
  function marcar(id) {
    document.querySelectorAll('#menu a').forEach(function (a) {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }

  var btn = document.querySelector('.menu-btn'), barra = document.querySelector('.barra');
  function cerrarMenu() { barra.classList.remove('abierta'); btn.setAttribute('aria-expanded', 'false'); }
  btn.addEventListener('click', function () {
    btn.setAttribute('aria-expanded', String(barra.classList.toggle('abierta')));
  });
  document.getElementById('menu').addEventListener('click', cerrarMenu);

  /* ---------- Visor de fotos ---------- */
  var visor = document.querySelector('.visor'), vImg = visor.querySelector('img'), vPie = visor.querySelector('figcaption'), n = 0;
  function ver(i) {
    var t = fotosActuales.length;
    n = (i + t) % t;
    vImg.src = fotosActuales[n].g;
    vImg.alt = tituloActual + ', foto ' + (n + 1);
    vPie.textContent = (n + 1) + ' / ' + t;
    [n + 1, n - 1].forEach(function (k) { new Image().src = fotosActuales[(k + t) % t].g; });
  }
  visor.querySelector('.v-cerrar').onclick = function () { visor.close(); };
  visor.querySelector('.v-ant').onclick = function () { ver(n - 1); };
  visor.querySelector('.v-sig').onclick = function () { ver(n + 1); };
  visor.addEventListener('click', function (ev) { if (ev.target === visor || ev.target.tagName === 'FIGURE') visor.close(); });
  visor.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowLeft') ver(n - 1);
    if (ev.key === 'ArrowRight') ver(n + 1);
  });
  var x0 = null;
  visor.addEventListener('touchstart', function (ev) { x0 = ev.touches.length === 1 ? ev.touches[0].clientX : null; }, { passive: true });
  visor.addEventListener('touchend', function (ev) {
    if (x0 === null) return;
    var dx = ev.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 45) ver(n + (dx < 0 ? 1 : -1));
    x0 = null;
  });
  visor.addEventListener('close', function () { document.body.classList.remove('sin-scroll'); });

  function iniciar() {
    main.addEventListener('click', function (ev) {
      var f = ev.target.closest('.galeria button'), c = ev.target.closest('.filtros button');
      if (f) { ver(+f.dataset.i); visor.showModal(); document.body.classList.add('sin-scroll'); }
      if (c) {
        var tipo = c.parentNode.dataset.tipo;
        filtros[tipo] = c.dataset.cat;
        var seccion = c.closest('section'), caja = document.createElement('div');
        caja.innerHTML = coleccion(tipo);
        var nueva = caja.firstChild;
        nueva.classList.remove('revelar');
        seccion.replaceWith(nueva);
        espiar();
      }
    });
    document.querySelector('.pie').innerHTML = '© ' + new Date().getFullYear() + ' ' + e(S.nombre);
    // El enlace "Saltar al contenido" no debe volver a dibujar la página.
    document.querySelector('.saltar').addEventListener('click', function (ev) { ev.preventDefault(); main.focus(); });
    window.addEventListener('hashchange', mostrar);
    mostrar();
  }
})();
