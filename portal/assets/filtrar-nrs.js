(() => {
  const filtro = document.querySelector('#legislacao-nrs-filtro');
  const campo = filtro.querySelector('input');
  const resultado = filtro.querySelector('[role="status"]');
  const lista = document.querySelector('#legislacao-nrs-lista');

  const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase().trim().replace(/\s+/g, ' ');

  const normas = Array.from(lista.querySelectorAll('li'), linha => ({
    linha,
    numero: Number(linha.querySelector('.legislacao-nrs-numero').textContent.slice(3)),
    texto: normalizar(linha.textContent)
  }));

  for (const { linha } of normas) {
    const link = linha.querySelector('a');
    const nome = link.querySelector('span:nth-child(2)');
    link.title = nome.textContent.trim();
  }

  campo.addEventListener('input', () => {
    const consulta = normalizar(campo.value);
    const buscaNumerica = consulta.match(/^(?:nr\s*-?\s*)?(\d+)$/);
    let visiveis = 0;

    for (const norma of normas) {
      const corresponde = buscaNumerica
        ? norma.numero === Number(buscaNumerica[1])
        : norma.texto.includes(consulta);
      norma.linha.hidden = !corresponde;
      visiveis += Number(corresponde);
    }

    lista.hidden = visiveis === 0;
    resultado.textContent = !consulta ? '' : visiveis === 0 ? 'Nenhuma norma encontrada.'
      : visiveis === 1 ? '1 norma encontrada.' : visiveis + ' normas encontradas.';
  });

  lista.hidden = false;
  filtro.hidden = false;
})();
