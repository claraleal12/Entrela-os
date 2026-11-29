'use strict';
const { DynamoDBClient, PutItemCommand, GetItemCommand, DeleteItemCommand, UpdateItemCommand } = require('@aws-sdk/client-dynamodb');
const { ApiGatewayManagementApiClient, PostToConnectionCommand, DeleteConnectionCommand } = require('@aws-sdk/client-apigatewaymanagementapi');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
const ddb = new DynamoDBClient({});
const secrets = new SecretsManagerClient({});
let secret, secretAt = 0;
async function geminiKey() {
  if (!secret || Date.now() - secretAt > 60000) {
    const value = await secrets.send(new GetSecretValueCommand({ SecretId: process.env.GEMINI_SECRET_ARN }));
    const parsed = JSON.parse(value.SecretString || '{}');
    if (typeof parsed.GEMINI_API_KEY !== 'string' || !parsed.GEMINI_API_KEY.trim()) throw new Error('GEMINI_NOT_CONFIGURED');
    secret = parsed.GEMINI_API_KEY.trim(); secretAt = Date.now();
  }
  return secret;
}
exports.handler = async event => {
  const context = event.requestContext || {};
  const id = context.connectionId;
  if (!id || !['$connect', '$disconnect', '$default'].includes(context.routeKey)) return { statusCode: 400 };
  const key = { connectionId: { S: id } };
  const table = process.env.CONNECTION_TABLE;
  if (context.routeKey === '$connect') {
    const expires = Number(context.authorizer?.expiresAt);
    if (!context.authorizer?.subject || !Number.isInteger(expires) || expires <= Date.now() / 1000) return { statusCode: 401 };
    await ddb.send(new PutItemCommand({ TableName: table, Item: { ...key, expiresAt: { N: String(expires) }, subject: { S: context.authorizer.subject } } }));
    console.log(JSON.stringify({ event: 'connected', routeKey: '$connect', connectionId: id, requestId: context.requestId }));
    return { statusCode: 200 };
  }
  if (context.routeKey === '$disconnect') {
    await ddb.send(new DeleteItemCommand({ TableName: table, Key: key }));
    return { statusCode: 200 };
  }
  const endpoint = `https://${process.env.API_ID}.execute-api.${process.env.AWS_REGION}.amazonaws.com/${process.env.API_STAGE}`;
  const management = new ApiGatewayManagementApiClient({ endpoint });
  async function send(payload) {
    try { await management.send(new PostToConnectionCommand({ ConnectionId: id, Data: Buffer.from(JSON.stringify(payload)) })); }
    catch (error) { if (error.name !== 'GoneException') throw error; await ddb.send(new DeleteItemCommand({ TableName: table, Key: key })); }
  }
  let requestId = context.requestId;
  try {
    const record = (await ddb.send(new GetItemCommand({ TableName: table, Key: key, ConsistentRead: true }))).Item;
    if (!record || Number(record.expiresAt.N) <= Date.now() / 1000) {
      await send({ error: 'Sua sessão expirou. Entre novamente.' });
      await management.send(new DeleteConnectionCommand({ ConnectionId: id }));
      return { statusCode: 200 };
    }
    const payload = JSON.parse(event.body || '{}');
    if (typeof payload.requestId === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(payload.requestId)) requestId = payload.requestId;
    if (typeof payload.message !== 'string' || !payload.message.trim() || payload.message.length > 4000) { await send({ error: 'Envie uma pergunta com até 4.000 caracteres.', requestId }); return { statusCode: 200 }; }
    const now = Date.now();
    try {
      await ddb.send(new UpdateItemCommand({ TableName: table, Key: key, UpdateExpression: 'SET lastRequest = :now', ConditionExpression: 'attribute_exists(connectionId) AND (attribute_not_exists(lastRequest) OR lastRequest < :minimum)', ExpressionAttributeValues: { ':now': { N: String(now) }, ':minimum': { N: String(now - 3000) } } }));
    } catch (error) { if (error.name !== 'ConditionalCheckFailedException') throw error; await send({ error: 'Aguarde alguns segundos antes de enviar outra pergunta.', requestId }); return { statusCode: 200 }; }
    console.log(JSON.stringify({ event: 'message_received', routeKey: '$default', requestId, connectionId: id }));

      // Encaminhar a mensagem para o Strands
      const { LambdaClient, InvokeCommand } =
        require('@aws-sdk/client-lambda');

      const lambda = new LambdaClient({});

      const resposta = await lambda.send(
        new InvokeCommand({
          FunctionName: 'entrelacos-clara-strands',
          InvocationType: 'Event',
          Payload: Buffer.from(JSON.stringify({
            subject: record.subject.S,
            connectionId: id,
            requestId: requestId,
            message: payload.message.trim()
          }))
        })
      );

      if (resposta.StatusCode !== 202) {
        throw new Error('STRANDS_QUEUE_FAILED');
      }

      console.log(JSON.stringify({
        event: 'message_dispatched',
        requestId,
        connectionId: id
      }));
  } catch (error) {
    const message = error.message === 'GEMINI_NOT_CONFIGURED' ? 'A chave do Gemini ainda não foi configurada pelo responsável da plataforma.' : error instanceof SyntaxError ? 'Formato de mensagem inválido.' : 'Não foi possível consultar o assistente agora. Tente novamente em instantes.';
    console.warn(JSON.stringify({ event: 'message_failed', requestId, errorType: error.name }));
    await send({ error: message, requestId });
  }
	  return { statusCode: 200 };
};
