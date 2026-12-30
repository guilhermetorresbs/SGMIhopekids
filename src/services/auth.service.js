export function createAuthService({ repository, initialAdminEmail = null }) {
  if (!repository) return null;
  return Object.freeze({
    getProfile(id) { return repository.findById(id); },
    ensureProfile(user) { return repository.ensureProfileAndBootstrap(user, initialAdminEmail); },
    listPending() { return repository.findPending(); },
    approve(input) { return repository.approvePending(input); },
  });
}
