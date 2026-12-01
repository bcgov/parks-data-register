const { createDB, deleteDB, getHashedText } = require('../../../../__tests__/settings');
const { MockData } = require('../../../../__tests__/mock_data');

const data = new MockData;
let dbClient;

describe('All Park Names GET', () => {
  const OLD_ENV = process.env;
  beforeEach(async () => {
    jest.resetModules();
    const hash = getHashedText(expect.getState().currentTestName);
    process.env.TABLE_NAME = hash;
    dbClient = await createDB(data.allData(), hash);
  });

  afterEach(async () => {
    deleteDB(process.env.TABLE_NAME);
    process.env = OLD_ENV; // Restore old environment
  });

  test('Unauthorized', async () => {
    const lambda = require('../GET/index');
    const event = {
      httpMethod: 'GET'
    }
    const res = await lambda.handler(event, null);
    expect(res.statusCode).toBe(400);
  });

  test('No query params provided', async () => {
    const lambda = require('../GET/index');
    const event = {
      httpMethod: 'GET',
      requestContext: {
        authorizer: {
          isAdmin: true
        }
      }
    }
    const res = await lambda.handler(event, null);
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toBe('Insufficient parameters.')
  });

  test('Get all current park names', async () => {
    const lambda = require('../GET/index');
    const event = {
      httpMethod: 'GET',
      queryStringParameters: {
        status: 'established'
      },
      requestContext: {
        authorizer: {
          isAdmin: true
        }
      }
    }
    const res = await lambda.handler(event, null);
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.data.items.length).toBe(4);
  });

  test('Search all park names by legal name', async () => {
    const lambda = require('../GET/index');
    const event = {
      httpMethod: 'GET',
      queryStringParameters: {
        legalName: 'Old Park 1'
      },
      requestContext: {
        authorizer: {
          isAdmin: true
        }
      }
    }
    const res = await lambda.handler(event, null);
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.data.items.length).toBe(1);
    expect(body.data.items[0].legalName).toEqual('Old Park 1');
  });

  test('Search all park names by legal name and status', async () => {
    const lambda = require('../GET/index');
    const event1 = {
      httpMethod: 'GET',
      queryStringParameters: {
        legalName: 'Old Park 1',
        status: 'established'
      },
      requestContext: {
        authorizer: {
          isAdmin: true
        }
      }
    }
    const event2 = {
      httpMethod: 'GET',
      queryStringParameters: {
        legalName: 'Test Park 1',
        status: 'established'
      },
      requestContext: {
        authorizer: {
          isAdmin: true
        }
      }
    }
    const res1 = await lambda.handler(event1, null);
    const body1 = JSON.parse(res1.body);
    expect(res1.statusCode).toBe(200);
    expect(body1.data.items.length).toBe(0);
    const res2 = await lambda.handler(event2, null);
    const body2 = JSON.parse(res2.body);
    expect(res2.statusCode).toBe(200);
    expect(body2.data.items.length).toBe(1);
  });

  test('CSV route returns established names without auth, ignoring query params', async () => {
    await createDB({ pk: '9', sk: 'Details', legalName: 'Park, "The" 9', status: 'established' }, process.env.TABLE_NAME);
    const lambda = require('../GET/index');
    const event = {
      httpMethod: 'GET',
      resource: '/parks/names/csv',
      queryStringParameters: {
        status: 'pending'
      }
    }
    const res = await lambda.handler(event, null);
    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['Cache-Control']).toBe('no-cache');
    const lines = res.body.trim().split('\r\n');
    expect(lines[0]).toBe('pk,displayId,legalName,displayName,phoneticName,type,status,effectiveDate');
    expect(lines.length).toBe(6);
    expect(lines).toContain('9,,"Park, ""The"" 9",,,,established,');
    expect(res.body).not.toContain('pending');
    expect(res.body).not.toContain('some notes');
  });

  test('Public user', async () => {
    const lambda = require('../GET/index');
    const event = {
      httpMethod: 'GET',
      pathParameters: {
        identifier: '1'
      },
      requestContext: {
        authorizer: {
          isAdmin: false
        }
      },
      queryStringParameters: {
        status: 'current'
      }
    }
    const res = await lambda.handler(event, null);
    expect(res.statusCode).toBe(200);
    event.queryStringParameters.status = 'pending';
    const res2 = await lambda.handler(event, null);
    expect(res2.statusCode).toBe(400);
  });

});