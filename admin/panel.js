/* Panel de administración. Guarda los cambios en el repositorio de GitHub donde
   está publicada la web, usando la API oficial. No usa servicios de terceros. */
(function () {
  'use strict';
  var API = 'https://api.github.com';
  var RUTA = 'contenido/contenido.js';
  var app = document.getElementById('app'), estado = document.getElementById('estado');
  var cfg = {}, C = null, original = '', nuevos = {}, vista = { tab: 'albumes', id: null }, ocupado = false;

  /* ---------- utilidades ---------- */
  function h(tag, props) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'class') el.className = props[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), props[k]);
      else el[k] = props[k];
    });
    [].slice.call(arguments, 2).forEach(function poner(c) {
      if (Array.isArray(c)) c.forEach(poner);
      else if (c != null && c !== false) el.append(c);
    });
    return el;
  }
  var reloj;
  function aviso(t, breve) {
    clearTimeout(reloj); estado.textContent = t || ''; estado.hidden = !t;
    if (breve) reloj = setTimeout(function () { estado.hidden = true; }, 5000);
  }
  estado.onclick = function () { if (!ocupado) aviso(''); };
  function bloquear(si) { ocupado = si; document.body.classList.toggle('ocupado', si); }
  function serializar(o) { return 'window.CONTENIDO = ' + JSON.stringify(o, null, 2) + ';\n'; }
  function interpretar(t) { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); }
  function cambios() { return C && serializar(C) !== original; }
  function pausa(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function guardado(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (_) { return null; }
  }
  window.addEventListener('beforeunload', function (ev) { if (cambios()) { ev.preventDefault(); ev.returnValue = ''; } });

  /* ---------- GitHub ---------- */
  async function gh(ruta, opciones) {
    opciones = opciones || {};
    for (var intento = 0; ; intento++) {
      var r = await fetch(API + '/repos/' + cfg.usuario + '/' + cfg.repo + ruta, {
        method: opciones.method || 'GET', cache: 'no-store',
        headers: {
          Authorization: 'Bearer ' + cfg.token,
          Accept: opciones.crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json'
        },
        body: opciones.body ? JSON.stringify(opciones.body) : undefined
      });
      if (r.ok) return opciones.crudo ? r.text() : r.json();
      var detalle = (await r.json().catch(function () { return {}; })).message || '';
      // GitHub limita cuántos archivos se suben por minuto: esperar y reintentar.
      if ((r.status === 429 || (r.status === 403 && /rate limit/i.test(detalle))) && intento < 4) {
        var seg = +r.headers.get('retry-after') || 60;
        aviso('GitHub pide una pausa. Sigo solo en ' + seg + ' segundos, no cierres la página.');
        await pausa(seg * 1000);
        continue;
      }
      var error = new Error(
        r.status === 401 ? 'La clave no es válida o venció. Generá una nueva (ver la guía).' :
        r.status === 403 ? 'La clave no tiene permiso para guardar. Revisá que tenga "Contents: Read and write".' :
        r.status === 404 ? 'No encontré el repositorio. Revisá usuario, nombre y que la clave tenga acceso a él.' :
        'GitHub respondió ' + r.status + ': ' + detalle);
      error.status = r.status;
      throw error;
    }
  }
  async function cabeza() {
    var ref = await gh('/git/ref/heads/' + cfg.rama);
    return ref.object.sha;
  }
  async function leer(sha) { return gh('/contents/' + RUTA + '?ref=' + sha, { crudo: true }); }

  async function entrar() {
    bloquear(true); aviso('Entrando…');
    try {
      var repo = await gh('');
      cfg.rama = repo.default_branch;
      C = interpretar(await leer(await cabeza()));
      original = serializar(C);
      aviso(''); dibujar();
    } catch (err) { C = null; aviso(err.message); pantallaEntrada(); }
    bloquear(false);
  }

  function rutas(obj, salida) {
    if (Array.isArray(obj)) obj.forEach(function (x) { rutas(x, salida); });
    else if (obj && typeof obj === 'object') {
      if (typeof obj.g === 'string') { salida[obj.g] = 1; salida[obj.c] = 1; }
      else Object.keys(obj).forEach(function (k) { rutas(obj[k], salida); });
    }
    return salida;
  }

  async function publicar() {
    var vacio = C.albumes.concat(C.proyectos).filter(function (x) { return !x.titulo.trim(); });
    if (vacio.length) return aviso('Hay un álbum o proyecto sin nombre. Completalo antes de publicar.');
    bloquear(true);
    try {
      var base = await cabeza();
      var remoto = serializar(interpretar(await leer(base)));
      if (remoto !== original) throw new Error('La web se modificó desde otro dispositivo. Recargá el panel y volvé a hacer este cambio.');
      var usadas = rutas(C, {}), antes = rutas(interpretar(original), {});
      var subir = Object.keys(usadas).filter(function (p) { return nuevos[p]; });
      var arbol = [];
      for (var i = 0; i < subir.length; i++) {
        var n = nuevos[subir[i]];
        aviso('Subiendo fotos: ' + (i + 1) + ' de ' + subir.length + '. No cierres la página.');
        if (!n.sha) {
          n.sha = (await gh('/git/blobs', { method: 'POST', body: { content: await base64(n.blob), encoding: 'base64' } })).sha;
          await pausa(cfg.pausa);
        }
        arbol.push({ path: subir[i], mode: '100644', type: 'blob', sha: n.sha });
      }
      aviso('Publicando…');
      var commit = await gh('/git/commits/' + base);
      var borrar = Object.keys(antes).filter(function (p) { return !usadas[p] && p.indexOf('contenido/fotos/') === 0; });
      if (borrar.length) {
        var existentes = {};
        (await gh('/git/trees/' + commit.tree.sha + '?recursive=1')).tree.forEach(function (t) { existentes[t.path] = 1; });
        borrar.forEach(function (p) { if (existentes[p]) arbol.push({ path: p, mode: '100644', type: 'blob', sha: null }); });
      }
      var texto = serializar(C);
      arbol.push({ path: RUTA, mode: '100644', type: 'blob', content: texto });
      var t = await gh('/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: arbol } });
      var c = await gh('/git/commits', { method: 'POST', body: { message: 'Actualizar portfolio desde el panel', tree: t.sha, parents: [base] } });
      await gh('/git/refs/heads/' + cfg.rama, { method: 'PATCH', body: { sha: c.sha } });
      original = texto;
      dibujar();
      aviso('¡Publicado! En unos minutos se ve en la web.', true);
    } catch (err) {
      aviso('No se publicó: ' + err.message + ' Tus cambios siguen acá; podés volver a intentar.');
    }
    bloquear(false);
  }

  /* ---------- fotos: achicar antes de subir ---------- */
  function base64(blob) {
    return new Promise(function (ok, mal) {
      var r = new FileReader();
      r.onload = function () { ok(r.result.split(',')[1]); };
      r.onerror = mal;
      r.readAsDataURL(blob);
    });
  }
  function cargarImagen(archivo) {
    return new Promise(function (ok, mal) {
      var url = URL.createObjectURL(archivo), i = new Image();
      i.onload = function () { URL.revokeObjectURL(url); ok(i); };
      i.onerror = function () { URL.revokeObjectURL(url); mal(new Error('formato')); };
      // data/blob están permitidos por la política de seguridad del panel
      i.src = url;
    });
  }
  function escalar(i, lado, calidad) {
    var k = Math.min(1, lado / Math.max(i.naturalWidth, i.naturalHeight));
    var c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    var x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(i, 0, 0, c.width, c.height);
    function aBlob(tipo) { return new Promise(function (ok) { c.toBlob(ok, tipo, calidad); }); }
    return aBlob('image/webp').then(function (b) {
      // Algunos navegadores (Safari) no generan WebP: en ese caso, JPG.
      return b && b.type === 'image/webp' ? b : aBlob('image/jpeg');
    }).then(function (b) { return { blob: b, w: c.width, h: c.height }; });
  }
  async function procesar(archivos) {
    var listas = [], fallidas = [];
    bloquear(true);
    for (var k = 0; k < archivos.length; k++) {
      aviso('Optimizando foto ' + (k + 1) + ' de ' + archivos.length + '…');
      try {
        var i = await cargarImagen(archivos[k]);
        var g = await escalar(i, 1800, 0.82), c = await escalar(i, 720, 0.78);
        var ext = g.blob.type === 'image/webp' ? '.webp' : '.jpg';
        var id = 'contenido/fotos/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
        var foto = { g: id + ext, c: id + '-m' + ext, w: g.w, h: g.h };
        nuevos[foto.g] = { blob: g.blob, url: URL.createObjectURL(g.blob) };
        nuevos[foto.c] = { blob: c.blob, url: URL.createObjectURL(c.blob) };
        listas.push(foto);
      } catch (_) { fallidas.push(archivos[k].name); }
    }
    bloquear(false);
    aviso(fallidas.length ? 'No pude abrir: ' + fallidas.join(', ') + '. Exportalas como JPG y probá de nuevo.' : '');
    return listas;
  }
  function src(foto) { return nuevos[foto.c] ? nuevos[foto.c].url : '../' + foto.c; }

  /* ---------- formularios ---------- */
  function campo(texto, obj, clave, opc) {
    opc = opc || {};
    var el = h(opc.area ? 'textarea' : 'input', { value: obj[clave] || '', oninput: function () { obj[clave] = el.value; barra(); } });
    if (opc.tipo) el.type = opc.tipo;
    return h('label', {}, texto, opc.ayuda && h('small', {}, opc.ayuda), el);
  }
  function selector(texto, obj, clave, opciones) {
    var lista = opciones.slice();
    if (obj[clave] && lista.indexOf(obj[clave]) < 0) lista.push(obj[clave]);
    var el = h('select', { onchange: function () { obj[clave] = el.value; barra(); } },
      lista.map(function (o) { return h('option', { value: o }, o); }));
    el.value = obj[clave];
    return h('label', {}, texto, el);
  }
  function mover(lista, i, paso) {
    var j = i + paso;
    if (j < 0 || j >= lista.length) return;
    lista.splice(j, 0, lista.splice(i, 1)[0]);
    dibujar();
  }
  function subidor(texto, varias, alTerminar) {
    var input = h('input', {
      type: 'file', accept: 'image/*', multiple: varias, hidden: true,
      onchange: async function () {
        var fotos = await procesar([].slice.call(input.files));
        if (fotos.length) { alTerminar(fotos); dibujar(); }
      }
    });
    return h('span', {}, input, h('button', { type: 'button', class: 'principal', onclick: function () { input.click(); } }, texto));
  }
  function fotoUnica(obj, clave, titulo, ayuda) {
    var f = obj[clave];
    return [h('h2', {}, titulo), h('p', { class: 'ayuda' }, ayuda),
      f && h('div', { class: 'fotos' }, h('div', { class: 'foto' }, h('img', { src: src(f), alt: '' }))),
      h('div', { class: 'fila' }, subidor(f ? 'Cambiar foto' : 'Elegir foto', false, function (n) { obj[clave] = n[0]; }),
        f && h('button', { onclick: function () { obj[clave] = null; dibujar(); } }, 'Quitar'))];
  }

  function editor(x, foto) {
    var lista = foto ? C.albumes : C.proyectos;
    var fotos = x.fotos;
    var partes = [
      h('button', { onclick: function () { vista.id = null; dibujar(); } }, '← Volver a la lista'),
      h('h1', {}, foto ? 'Álbum' : 'Proyecto'),
      campo(foto ? 'Nombre del evento o trabajo' : 'Nombre del proyecto', x, 'titulo'),
      selector(foto ? 'Categoría' : 'Tipo de producción', x, 'categoria', foto ? C.categoriasFoto : C.categoriasProd),
      foto ? campo('Fecha', x, 'fecha', { tipo: 'date' }) : campo('Año', x, 'anio'),
      campo('Descripción', x, 'descripcion', { area: true }),
      !foto && campo('Mi rol en el proyecto', x, 'rol'),
      h('label', {}, h('input', { type: 'checkbox', checked: x.visible !== false, onchange: function (ev) { x.visible = ev.target.checked; barra(); } }),
        'Visible en la web', h('small', {}, 'Destildalo para guardarlo como borrador.')),
      h('h2', {}, foto ? 'Fotos del álbum' : 'Fotos del detrás de escena'),
      h('p', { class: 'ayuda' }, 'Podés elegir muchas a la vez. Se achican solas. ★ elige la portada; las flechas cambian el orden.'),
      subidor('+ Agregar fotos', true, function (n) { n.forEach(function (f) { fotos.push(f); }); }),
      h('div', { class: 'fotos' }, fotos.map(function (f, i) {
        var esPortada = x.portada ? x.portada.g === f.g : i === 0 && foto;
        return h('div', { class: 'foto' + (esPortada ? ' es-portada' : '') }, h('img', { src: src(f), alt: 'Foto ' + (i + 1) }),
          h('div', { class: 'fila' },
            h('button', { title: 'Mover antes', onclick: function () { mover(fotos, i, -1); } }, '←'),
            h('button', { title: 'Usar como portada', onclick: function () { x.portada = f; dibujar(); } }, '★'),
            h('button', { title: 'Mover después', onclick: function () { mover(fotos, i, 1); } }, '→'),
            h('button', { title: 'Quitar foto', class: 'peligro', onclick: function () {
              fotos.splice(i, 1); if (x.portada && x.portada.g === f.g) x.portada = null; dibujar();
            } }, '✕')));
      })),
      fotoUnica(x, 'portada', 'Portada', 'Es la imagen que se ve en la lista. Podés usar ★ en una foto o subir una aparte.')
    ];
    if (!foto) {
      partes.push(h('h2', {}, 'Videos'), h('p', { class: 'ayuda' }, 'Pegá el enlace. YouTube y Vimeo se ven dentro de la página; el resto aparece como enlace.'),
        filas(x.videos, [['titulo', 'Título'], ['url', 'https://…']], '+ Agregar video'),
        h('h2', {}, 'Equipo'), h('p', { class: 'ayuda' }, 'Opcional.'),
        filas(x.equipo, [['nombre', 'Nombre'], ['rol', 'Rol']], '+ Agregar integrante'));
    }
    partes.push(h('h2', {}, 'Eliminar'), h('button', { class: 'peligro', onclick: function () {
      if (!confirm('¿Eliminar "' + (x.titulo || 'sin nombre') + '" y sus fotos?')) return;
      lista.splice(lista.indexOf(x), 1); vista.id = null; dibujar();
    } }, foto ? 'Eliminar álbum' : 'Eliminar proyecto'));
    return partes;
  }
  function filas(lista, campos, texto) {
    return [lista.map(function (item, i) {
      return h('div', { class: 'par' }, campos.map(function (c) {
        var el = h('input', { value: item[c[0]] || '', placeholder: c[1], oninput: function () { item[c[0]] = el.value.trim() === '' ? '' : el.value; barra(); } });
        el.setAttribute('aria-label', c[1]);
        return el;
      }), h('button', { class: 'peligro', title: 'Quitar', onclick: function () { lista.splice(i, 1); dibujar(); } }, '✕'));
    }), h('button', { onclick: function () {
      var o = {}; campos.forEach(function (c) { o[c[0]] = ''; }); lista.push(o); dibujar();
    } }, texto)];
  }

  function listado(foto) {
    var lista = foto ? C.albumes : C.proyectos;
    return [
      h('button', { class: 'principal', onclick: function () {
        var x = { id: (foto ? 'a-' : 'p-') + Date.now().toString(36), titulo: '', categoria: (foto ? C.categoriasFoto : C.categoriasProd)[0],
          descripcion: '', portada: null, fotos: [], visible: true };
        if (foto) x.fecha = '';
        else { x.anio = String(new Date().getFullYear()); x.rol = ''; x.videos = []; x.equipo = []; }
        lista.unshift(x); vista.id = x.id; dibujar(); window.scrollTo(0, 0);
      } }, foto ? '+ Nuevo álbum' : '+ Nuevo proyecto'),
      !lista.length && h('p', { class: 'ayuda' }, 'Todavía no hay ninguno.'),
      lista.map(function (x, i) {
        var p = x.portada || x.fotos[0];
        return h('div', { class: 'item' }, p ? h('img', { src: src(p), alt: '' }) : h('span', { class: 'sin' }),
          h('div', {}, h('strong', {}, x.titulo || '(sin nombre)'),
            h('small', {}, x.categoria + ' · ' + x.fotos.length + ' fotos' + (x.visible === false ? ' · oculto' : ''))),
          h('button', { title: 'Subir', onclick: function () { mover(lista, i, -1); } }, '↑'),
          h('button', { title: 'Bajar', onclick: function () { mover(lista, i, 1); } }, '↓'),
          h('button', { onclick: function () { vista.id = x.id; dibujar(); window.scrollTo(0, 0); } }, 'Editar'));
      })
    ];
  }

  function lineas(texto, obj, clave) {
    var el = h('textarea', { value: obj[clave].join('\n'), onchange: function () {
      obj[clave] = el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); barra();
    } });
    return h('label', {}, texto, h('small', {}, 'Una por línea.'), el);
  }
  function datos() {
    var s = C.sitio;
    return [
      h('h2', {}, 'Fotos de la portada'), h('p', { class: 'ayuda' }, 'Tres fotos. La primera es la grande del centro (mejor verticales).'),
      [0, 1, 2].map(function (i) {
        var f = s.portada[i];
        return h('div', { class: 'item' }, f ? h('img', { src: src(f), alt: '' }) : h('span', { class: 'sin' }),
          h('div', {}, ['Centro (grande)', 'Izquierda', 'Derecha'][i]),
          subidor(f ? 'Cambiar' : 'Elegir', false, function (n) { s.portada[i] = n[0]; }),
          f && h('button', { onclick: function () { s.portada[i] = null; dibujar(); } }, 'Quitar'));
      }),
      fotoUnica(s, 'retrato', 'Tu foto de "Sobre mí"', 'Mejor vertical.'),
      h('h2', {}, 'Textos'),
      campo('Nombre', s, 'nombre'), campo('Presentación breve', s, 'titulo'), campo('Estudios', s, 'estudio'),
      campo('Saludo de "Sobre mí"', s, 'saludo'),
      campo('Sobre mí', s, 'sobreMi', { area: true, ayuda: 'Dejá una línea en blanco entre párrafos.' }),
      lineas('Intereses', s, 'intereses'),
      h('h2', {}, 'Contacto'),
      campo('Correo electrónico', s, 'email', { tipo: 'email', ayuda: 'Si queda vacío, no se muestra.' }),
      campo('Instagram (sin @)', s, 'instagram'), campo('Invitación', s, 'invitacion', { area: true }),
      h('h2', {}, 'Categorías'),
      lineas('Categorías de fotografía', C, 'categoriasFoto'), lineas('Categorías de producción', C, 'categoriasProd')
    ];
  }

  var botonPublicar, textoPublicar;
  function barra() {
    if (!botonPublicar) return;
    var c = cambios();
    botonPublicar.disabled = !c;
    textoPublicar.textContent = c ? 'Hay cambios sin publicar' : 'Todo publicado';
  }
  function dibujar() {
    var contenido, actual = null;
    if (vista.id) actual = (vista.tab === 'albumes' ? C.albumes : C.proyectos).filter(function (x) { return x.id === vista.id; })[0];
    if (actual) contenido = editor(actual, vista.tab === 'albumes');
    else {
      vista.id = null;
      contenido = [h('h1', {}, 'Panel del portfolio'),
        h('div', { class: 'pestanas' }, [['albumes', 'Fotografía'], ['proyectos', 'Producción'], ['datos', 'Mis datos y portada']].map(function (t) {
          var b = h('button', { onclick: function () { vista.tab = t[0]; dibujar(); } }, t[1]);
          b.setAttribute('aria-pressed', vista.tab === t[0]);
          return b;
        })),
        vista.tab === 'datos' ? datos() : listado(vista.tab === 'albumes'),
        h('h2', {}, 'Otros'),
        h('div', { class: 'fila' }, h('a', { class: 'btn', href: '../', target: '_blank' }, 'Ver la web'),
          h('a', { class: 'btn', href: 'guia.html', target: '_blank' }, 'Guía de uso'),
          h('button', { onclick: salir }, 'Cerrar sesión'))];
    }
    botonPublicar = h('button', { class: 'principal', onclick: publicar }, 'Publicar cambios');
    textoPublicar = h('span', {});
    app.replaceChildren(h('div', { class: 'caja' }, contenido), h('div', { class: 'publicar' }, textoPublicar, botonPublicar));
    barra();
  }
  function salir() {
    if (cambios() && !confirm('Hay cambios sin publicar. ¿Salir igual?')) return;
    guardado('panel-clave', null);
    C = null; cfg.token = ''; botonPublicar = null; pantallaEntrada();
  }

  function pantallaEntrada() {
    var enPages = location.hostname.match(/^([^.]+)\.github\.io$/);
    var carpeta = location.pathname.split('/')[1];
    var d = {
      usuario: guardado('panel-usuario') || (enPages ? enPages[1] : ''),
      repo: guardado('panel-repo') || (enPages ? (carpeta && carpeta !== 'admin' ? carpeta : enPages[1] + '.github.io') : ''),
      token: ''
    };
    var recordar = h('input', { type: 'checkbox' });
    botonPublicar = null;
    app.replaceChildren(h('form', { class: 'caja', onsubmit: function (ev) {
      ev.preventDefault();
      cfg.usuario = encodeURIComponent(d.usuario.trim()); cfg.repo = encodeURIComponent(d.repo.trim()); cfg.token = d.token.trim();
      guardado('panel-usuario', d.usuario.trim()); guardado('panel-repo', d.repo.trim());
      guardado('panel-clave', recordar.checked ? cfg.token : null);
      entrar();
    } },
      h('h1', {}, 'Panel del portfolio'),
      campo('Usuario de GitHub', d, 'usuario'), campo('Nombre del repositorio', d, 'repo'),
      campo('Clave de acceso (token)', d, 'token', { tipo: 'password', ayuda: 'La que generaste siguiendo la guía.' }),
      h('label', {}, recordar, 'Recordar en este dispositivo', h('small', {}, 'Solo en tu computadora o celular personal.')),
      h('div', { class: 'fila' }, h('button', { class: 'principal', type: 'submit' }, 'Entrar'), h('a', { href: 'guia.html' }, 'Guía de uso'))));
  }

  cfg.pausa = 800;
  var clave = guardado('panel-clave');
  if (clave && guardado('panel-usuario') && guardado('panel-repo')) {
    cfg.usuario = encodeURIComponent(guardado('panel-usuario')); cfg.repo = encodeURIComponent(guardado('panel-repo')); cfg.token = clave;
    entrar();
  } else pantallaEntrada();
})();
