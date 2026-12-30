export function errorHandler(error, _req, res, _next) {
  // Não registrar corpo da requisição, tokens, senhas, e-mails nem strings de conexão.
  const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error('Erro interno da aplicação:', error?.name ?? 'UnknownError');
  const message = status < 500 ? error.message : 'Não foi possível concluir a solicitação.';
  res.status(status).render('pages/error', { title: status === 500 ? 'Erro' : 'Confira os dados', message });
}
