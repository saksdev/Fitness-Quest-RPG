/**
 * Applies `.lean()` to a Mongoose query when supported, while remaining safe
 * for lightweight mocked query objects used in unit tests.
 */
function leanIfSupported(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

module.exports = { leanIfSupported };
