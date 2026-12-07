/* A consulta habitual abre em página inteira. O link de uma observação preserva o marcador. */
(() => {
  'use strict';
  const oficial = window.VisatModo === 'oficial';
  const link = document.querySelector(oficial ? '[data-fichas-oficial]' : '[data-fichas-replica]');
  if (!link) return;
  const destino = new URL(link.getAttribute('href'), document.baseURI);
  // Os parâmetros de pré-seleção podem vir no link de entrada da página “Como notificar”.
  const entrada = new URLSearchParams(location.search);
  ['ficha', 'agravo', 'perfil'].forEach((nome) => {
    const valor = entrada.get(nome);
    if (valor) destino.searchParams.set(nome, valor);
  });
  if (!oficial) destino.searchParams.set('homologacao', '1');
  if (!oficial && /^#obs-\d+$/.test(location.hash)) {
    destino.hash = location.hash;
  }
  location.replace(destino.href);
})();
