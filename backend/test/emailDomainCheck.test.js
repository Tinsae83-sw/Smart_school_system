const test = require('node:test');
const assert = require('node:assert/strict');
const {
  domainCanReceiveMail,
  clearDomainCache,
} = require('../src/utils/emailDomainCheck');
const { assertMailAccepted } = require('../src/config/mailer');

test('rejects valid-format email with nonexistent domain (no MX or A/AAAA)', async () => {
  clearDomainCache();
  const mockResolver = {
    resolveMx: async () => {
      const err = new Error('queryMx ENOTFOUND');
      err.code = 'ENOTFOUND';
      throw err;
    },
    resolve: async () => {
      const err = new Error('queryA ENOTFOUND');
      err.code = 'ENOTFOUND';
      throw err;
    },
  };
  const ok = await domainCanReceiveMail('test@thisdomainshouldnotexist12345.com', {
    resolver: mockResolver,
    useCache: true,
  });
  assert.equal(ok, false);
});

test('accepts real domain with MX records even without mailbox verification', async () => {
  clearDomainCache();
  let calls = 0;
  const mockResolver = {
    resolveMx: async (domain) => {
      calls += 1;
      assert.equal(domain, 'gmail.com');
      return [{ exchange: 'gmail-smtp-in.l.google.com', priority: 5 }];
    },
    resolve: async () => {
      throw new Error('should not fall back to A when MX exists');
    },
  };
  assert.equal(await domainCanReceiveMail('someone@gmail.com', { resolver: mockResolver }), true);
  // Second call hits 10-minute cache
  assert.equal(await domainCanReceiveMail('other@gmail.com', { resolver: mockResolver }), true);
  assert.equal(calls, 1);
});

test('falls back gracefully on DNS timeout and transient errors without crashing', async () => {
  clearDomainCache();
  const slowResolver = {
    resolveMx: () => new Promise(() => {}), // never settles
    resolve: () => new Promise(() => {}),
  };
  const timedOut = await domainCanReceiveMail('user@slow.example', {
    resolver: slowResolver,
    timeoutMs: 30,
    useCache: true,
  });
  assert.equal(timedOut, true);

  const transientResolver = {
    resolveMx: async () => {
      const err = new Error('temporary failure');
      err.code = 'EAI_AGAIN';
      throw err;
    },
    resolve: async () => [],
  };
  const transient = await domainCanReceiveMail('user@transient.example', {
    resolver: transientResolver,
    timeoutMs: 50,
    useCache: true,
  });
  assert.equal(transient, true);
});

test('assertMailAccepted throws EMAIL_REJECTED when Nodemailer info.rejected is non-empty', () => {
  assert.throws(
    () => assertMailAccepted({ accepted: [], rejected: ['bad@domain.invalid'] }),
    (error) => {
      assert.equal(error.code, 'EMAIL_REJECTED');
      assert.deepEqual(error.rejected, ['bad@domain.invalid']);
      assert.match(error.message, /rejected/i);
      return true;
    },
  );

  const okInfo = { accepted: ['good@gmail.com'], rejected: [] };
  assert.equal(assertMailAccepted(okInfo), okInfo);
});

test('forgotPassword with undeliverable domain returns neutral unknown-account response without revealing existence', async () => {
  let recoveryCalled = false;
  const replaceModule = (relativePath, exportsObj) => {
    const resolved = require.resolve(relativePath);
    const previous = require.cache[resolved];
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: exportsObj };
    return () => {
      if (previous) require.cache[resolved] = previous;
      else delete require.cache[resolved];
    };
  };

  const restores = [
    replaceModule('../src/utils/emailDomainCheck', {
      domainCanReceiveMail: async () => false,
    }),
    replaceModule('../src/services/passwordRecoveryService', {
      requestTemporaryPassword: async () => {
        recoveryCalled = true;
        return { status: 200, code: 'TEMPORARY_PASSWORD_SENT' };
      },
    }),
    replaceModule('../src/config/prisma', {}),
    replaceModule('../src/config/jwt', { JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: '1h' }),
    replaceModule('../src/config/mailer', { sendOtpEmail: async () => {}, sendTemporaryPasswordEmail: async () => {} }),
  ];

  delete require.cache[require.resolve('../src/controllers/authController')];
  const authController = require('../src/controllers/authController');

  try {
    const res = {
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };
    await authController.forgotPassword(
      { body: { email: 'test@thisdomainshouldnotexist12345.com' } },
      res,
    );
    assert.equal(recoveryCalled, false);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, 'ACCOUNT_NOT_REGISTERED');
    assert.equal(res.body.error, 'No account is registered with this email address.');
  } finally {
    for (const restore of restores) restore();
    delete require.cache[require.resolve('../src/controllers/authController')];
  }
});
