/* Gerado: modo de teste obrigatório, antes dos demais scripts. */
(function () {
  'use strict';
  window.VISAT_REPLICA_SEM_ENVIO = true;
  window.VISAT_MODELO_FINAL_TODAS = true;
  var url = new URL(window.location.href);
  if (url.origin === 'https://01a21622-b3d6-40e8-d434-347e3a615066.share.connect.posit.cloud' &&
      url.pathname === '/fichas/consulta-sites.html' && !url.searchParams.getAll('modo').includes('oficial')) {
    document.documentElement.dataset.envioProtocolo = 'replica';
  } else if (url.origin === 'https://tuanypereira02-tech.github.io' &&
      url.pathname === '/notificacoes-visat/portal/fichas/consulta-sites.html' &&
      url.searchParams.get('modo') === 'oficial') {
    document.documentElement.dataset.envioProtocolo = 'oficial';
  }
  url.searchParams.set('escopo', 'visat');
  url.searchParams.set('homologacao', '1');
  if (url.href === window.location.href) return;
  try { window.history.replaceState(null, '', url.href); }
  catch (erro) { window.location.replace(url.href); }
})();
