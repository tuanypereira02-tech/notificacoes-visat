(() => {
  const cabecalho = document.querySelector('[data-visat-moldura="cabecalho"]');
  const raiz = cabecalho?.shadowRoot;
  if (!raiz) return;
  const abrir = raiz.querySelector('.nav-toggle');
  const menu = raiz.querySelector('.nav');
  const barra = abrir?.closest('.bar');
  if (!barra || !menu) return;

  for (const link of menu.querySelectorAll('a')) {
    if (link.textContent.trim() === 'Plano de melhorias') link.remove();
  }

  const linkPagina = arquivo => Array.from(menu.querySelectorAll('a')).find(
    link => new URL(link.href).pathname.endsWith('/' + arquivo)
  );
  const comoNotificar = linkPagina('como-notificar.html');
  const acidente = linkPagina('acidentes.html');
  const doencas = linkPagina('doencas.html');
  if (comoNotificar && acidente && doencas) {
    const secao = document.createElement('div');
    secao.className = 'nav-secao';
    const filhas = document.createElement('div');
    filhas.className = 'nav-filhas';
    filhas.id = 'menu-agravos';
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.setAttribute('aria-controls', filhas.id);
    botao.setAttribute('aria-label', 'Subpáginas de Como notificar');
    comoNotificar.before(secao);
    secao.append(comoNotificar, botao, filhas);
    acidente.textContent = 'Acidente de trabalho';
    filhas.append(acidente, doencas);
    function expandir(aberto) {
      filhas.hidden = !aberto;
      botao.setAttribute('aria-expanded', String(aberto));
    }
    botao.addEventListener('click', () => expandir(filhas.hidden));
    expandir(false);
    document.addEventListener('click', evento => {
      if (!evento.composedPath().includes(secao)) expandir(false);
    });
    secao.addEventListener('keydown', evento => {
      if (evento.key === 'Escape' && !filhas.hidden) {
        evento.stopPropagation();
        expandir(false);
        botao.focus();
      }
    });
  }

  const amplo = matchMedia('(min-width: 1120px)');
  function mostrar(aberto) {
    menu.hidden = !aberto;
    abrir.setAttribute('aria-expanded', String(aberto));
  }
  abrir.addEventListener('click', () => mostrar(menu.hidden));
  menu.addEventListener('keydown', evento => {
    if (!amplo.matches && evento.key === 'Escape') {
      mostrar(false);
      abrir.focus();
    }
  });
  amplo.addEventListener('change', () => mostrar(amplo.matches));
  mostrar(amplo.matches);
})();
