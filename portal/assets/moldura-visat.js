(() => {
  const cabecalho = document.querySelector('[data-visat-moldura="cabecalho"]');
  const raiz = cabecalho?.shadowRoot;
  if (!raiz) return;
  const abrir = raiz.querySelector('.nav-toggle');
  const menu = raiz.querySelector('.nav');
  const barra = abrir?.closest('.bar');
  if (!barra || !menu) return;

  const aviso = raiz.querySelector('.notice');
  function ajustarTopo() {
    cabecalho.style.setProperty('--altura-aviso', (aviso?.offsetHeight || 0) + 'px');
    document.documentElement.style.scrollPaddingTop = (barra.offsetHeight + 8) + 'px';
  }
  const dimensoes = new ResizeObserver(ajustarTopo);
  if (aviso) dimensoes.observe(aviso);
  dimensoes.observe(barra);
  ajustarTopo();

  for (const link of menu.querySelectorAll('a')) {
    if (link.textContent.trim() === 'Plano de melhorias') link.remove();
  }

  const linkPagina = arquivo => Array.from(menu.querySelectorAll('a')).find(
    link => new URL(link.href).pathname.endsWith('/' + arquivo)
  );
  const acidente = linkPagina('acidentes.html');
  if (acidente) acidente.textContent = 'Acidente de trabalho';

  const amplo = matchMedia('(min-width: 1120px)');
  const extras = ['dados.html', 'conheca.html'].map(linkPagina).filter(Boolean);
  if (extras.length) {
    const secao = document.createElement('div');
    secao.className = 'nav-secao';
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.textContent = 'Mais';
    const filhas = document.createElement('div');
    filhas.className = 'nav-filhas';
    filhas.id = 'menu-mais';
    botao.setAttribute('aria-controls', filhas.id);
    menu.append(secao);
    secao.append(botao, filhas);
    filhas.append(...extras);

    function expandir(aberto) {
      filhas.hidden = amplo.matches && !aberto;
      botao.setAttribute('aria-expanded', String(aberto));
    }

    botao.addEventListener('click', () => expandir(filhas.hidden));
    document.addEventListener('click', evento => {
      if (!evento.composedPath().includes(secao)) expandir(false);
    });
    secao.addEventListener('keydown', evento => {
      if (amplo.matches && evento.key === 'Escape' && !filhas.hidden) {
        evento.stopPropagation();
        expandir(false);
        botao.focus();
      }
    });
    amplo.addEventListener('change', () => expandir(false));
    expandir(false);
  }
  function mostrar(aberto) {
    menu.hidden = !aberto;
    abrir.setAttribute('aria-expanded', String(aberto));
  }
  abrir.addEventListener('click', () => mostrar(menu.hidden));
  document.addEventListener('click', evento => {
    if (!amplo.matches && !evento.composedPath().includes(barra)) mostrar(false);
  });
  barra.addEventListener('keydown', evento => {
    if (!amplo.matches && evento.key === 'Escape') {
      mostrar(false);
      abrir.focus();
    }
  });
  amplo.addEventListener('change', () => mostrar(amplo.matches));
  mostrar(amplo.matches);
})();
