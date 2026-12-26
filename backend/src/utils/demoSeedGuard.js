/**
 * The seed scripts create accounts whose password is published in the README,
 * and reset that password on accounts that already exist. Stop them on a
 * production server unless the operator asks for it explicitly.
 */
function assertDemoSeedAllowed(env = process.env) {
  if (env.NODE_ENV === 'production' && env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Demo accounts are not created in production because their password is public. '
      + 'Set ALLOW_DEMO_SEED=true to seed anyway, then change every demo password.'
    );
  }
}

module.exports = { assertDemoSeedAllowed };
