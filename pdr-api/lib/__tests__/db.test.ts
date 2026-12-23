const mockSend = jest.fn().mockResolvedValue({ SecretString: JSON.stringify({ username: 'u', password: 'p' }) });

jest.mock('@aws-sdk/client-secrets-manager', () => ({
  SecretsManagerClient: jest.fn(() => ({ send: mockSend })),
  GetSecretValueCommand: jest.fn()
}));
jest.mock('pg', () => ({ Pool: jest.fn(() => ({ on: jest.fn(), end: jest.fn().mockResolvedValue(undefined) })) }));

// Fresh module state (no cached pool) for each test.
const load = () => require('../db') as typeof import('../db');

beforeEach(() => {
  jest.resetModules();
  mockSend.mockClear();
});

test('reuses the connection across calls', async () => {
  const { withDb } = load();
  await withDb(async () => 'a');
  await withDb(async () => 'b');
  expect(mockSend).toHaveBeenCalledTimes(1);
});

test('re-reads the secret and retries once when the password was rotated', async () => {
  const { withDb } = load();
  const fn = jest
    .fn()
    .mockRejectedValueOnce({ code: '28P01' })
    .mockResolvedValueOnce('ok');
  await expect(withDb(fn)).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(2);
  expect(mockSend).toHaveBeenCalledTimes(2);
});

test('rethrows other errors without retrying', async () => {
  const { withDb } = load();
  const fn = jest.fn().mockRejectedValue({ code: '23505' });
  await expect(withDb(fn)).rejects.toEqual({ code: '23505' });
  expect(fn).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledTimes(1);
});
