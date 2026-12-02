/* A consulta habitual abre em página inteira. O link de uma observação preserva o marcador. */
(() => {
  'use strict';
  const oficial = window.VisatModo === 'oficial';
  const link = document.querySelector(oficial ? '[data-fichas-oficial]' : '[data-fichas-replica]');
  if (!link) return;
  const destino = new URL(link.getAttribute('href'), document.baseURI);
  // Os parâmetros do fluxo atual são preservados. A cópia de teste impõe
  // homologação e remove o envio independentemente da query string.
  if (!oficial) destino.searchParams.set('homologacao', '1');
  if (!oficial && /^#obs-\d+$/.test(location.hash)) {
    // As ferramentas de revisão ficam no documento externo. O formulário mantém sua própria CSP.
    const quadro = document.createElement('iframe');
    quadro.title = 'Como notificar — consulta da réplica';
    quadro.style.cssText = 'display:block;width:100%;border:0;height:100dvh';
    const paragrafo = link.closest('p');
    paragrafo.hidden = true;
    document.body.style.margin = '0';
    quadro.addEventListener('load', () => {
      let doc;
      try { doc = quadro.contentDocument; } catch { return; }
      if (!doc?.body) return;
      const sincronizar = () => {
        const preenchendo = doc.body.classList.contains('modo-formulario-acidente');
        document.body.classList.toggle('modo-formulario-acidente', preenchendo);
        // No formulário, a rolagem pertence à ficha. Na consulta, pertence à página.
        document.documentElement.style.overflow = preenchendo ? 'hidden' : '';
        quadro.style.height = preenchendo ? '100dvh' : Math.ceil(doc.body.getBoundingClientRect().height) + 'px';
        if (preenchendo) window.scrollTo(0,0);
      };
      if (doc.defaultView.ResizeObserver) new doc.defaultView.ResizeObserver(sincronizar).observe(doc.body);
      new MutationObserver(sincronizar).observe(doc.body,{attributes:true,attributeFilter:['class']});
      sincronizar();
    });
    quadro.src=destino.href;
    paragrafo.after(quadro);
    return;
  }
  location.replace(destino.href);
})();
