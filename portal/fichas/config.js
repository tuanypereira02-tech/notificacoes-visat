// Configuração da Ficha Digital v2 (alterar aqui, sem mexer no restante do código).
window.NOTIFICA_CONFIG = {
  versaoModelo: "v2.0",
  emailDestino: "saudetrab.sms.pmf@gmail.com", // homologação; trocar pelo e-mail oficial após a portaria
  urlEnvio: "https://script.google.com/macros/s/AKfycbyT7I18rzRqG0kdet4uyyZ1KMXqMfRX5vXrw6r0YCpuBC1YVx2VX9wsMHmNnbq8-6C3_Q/exec",  // serviço de protocolo da VISAT (Apps Script)
  dados: "data",
  receita: /\.github\.io$/.test(location.hostname) ? "../../site-visat/data/cnpj-floripa" : "https://tuanypereira02-tech.github.io/notificacoes-visat/site-visat/data/cnpj-floripa" // base regional da Receita Federal (Grande Florianópolis), em partes
};
