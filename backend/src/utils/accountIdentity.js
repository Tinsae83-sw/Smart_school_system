const ETHIOPIAN_PHONE_RE = /^\+251[79]\d{8}$/;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeEthiopianPhone(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  const digits = value.trim().replace(/\D/g, '');
  let nationalNumber;
  if (/^251[79]\d{8}$/.test(digits)) {
    nationalNumber = digits.slice(3);
  } else if (/^0[79]\d{8}$/.test(digits)) {
    nationalNumber = digits.slice(1);
  } else if (/^[79]\d{8}$/.test(digits)) {
    nationalNumber = digits;
  } else {
    return null;
  }

  const normalized = `+251${nationalNumber}`;
  return ETHIOPIAN_PHONE_RE.test(normalized) ? normalized : null;
}

async function findAccountIdentityConflict(client, { email, phone_number }, excludeUserId) {
  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail) {
    const existingEmail = await client.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' },
        ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}),
      },
      select: { user_id: true },
    });
    if (existingEmail) return { field: 'email', message: 'Email already registered.' };
  }

  const normalizedPhone = normalizeEthiopianPhone(phone_number);
  if (normalizedPhone) {
    // The final four digits remain contiguous in common legacy phone formats
    // such as "+251 91-234-5678"; normalize candidates before comparing them.
    const phoneSuffix = normalizedPhone.slice(-4);
    const matchingPhones = await client.user.findMany({
      where: {
        phone_number: { contains: phoneSuffix },
        ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}),
      },
      select: { user_id: true, phone_number: true },
    });
    if (matchingPhones.some((user) => normalizeEthiopianPhone(user.phone_number) === normalizedPhone)) {
      return { field: 'phone_number', message: 'Phone number already registered.' };
    }
  }

  return null;
}

module.exports = {
  normalizeEmail,
  normalizeEthiopianPhone,
  findAccountIdentityConflict,
};
