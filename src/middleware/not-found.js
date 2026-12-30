export function notFound(_req, res) {
  res.status(404).render('pages/not-found', { title: 'Página não encontrada' });
}
