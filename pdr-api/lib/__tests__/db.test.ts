const mockSend = jest.fn();
const mockConnect = jest.fn();
const mockEnd = jest.fn();

jest.mock('@aws-sdk/client-secrets-manager', () => ({
  SecretsManagerClient: jest.fn(() => ({ send: mockSend })),
  GetSecretValueCommand: jest.fn()
}));
jest.mock('pg', () => ({ Client: jest.fn(() => ({ connect: mockConnect, end: mockEnd })) }));

// Fresh module state (no cached credentials) for each test.
const load = () => require('../db') as typeof import('../db');

beforeEach(() => {
  jest.resetModules();
  mockSend.mockReset().mockResolvedValue({ SecretString: JSON.stringify({ username: 'u', password: 'p' }) });
  mockConnect.mockReset().mockResolvedValue(undefined);
  mockEnd.mockReset().mockResolvedValue(undefined);
});

test('opens and closes a connection per call, reading the secret once', async () => {
  const { withDb } = load();
  await Promise.all([withDb(async () => 'a'), withDb(async () => 'b')]);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockConnect).toHaveBeenCalledTimes(2);
  expect(mockEnd).toHaveBeenCalledTimes(2);
});

test('re-reads the secret and retries once when the password was rotated', async () => {
  const { withDb } = load();
  mockConnect.mockRejectedValueOnce({ code: '28P01' });
  const fn = jest.fn().mockResolvedValue('ok');
  await expect(withDb(fn)).resolves.toBe('ok');
  expect(fn).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledTimes(2);
});

test('rethrows other errors without retrying and still closes the connection', async () => {
  const { withDb } = load();
  const fn = jest.fn().mockRejectedValue({ code: '23505' });
  await expect(withDb(fn)).rejects.toEqual({ code: '23505' });
  expect(fn).toHaveBeenCalledTimes(1);
  expect(mockEnd).toHaveBeenCalledTimes(1);
});
