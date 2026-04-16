const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, GetCommand } = require("@aws-sdk/lib-dynamodb");

const TICKET_TABLE = process.env.TICKET_TABLE;

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  const id = event.pathParameters?.id;

  if (!id) {
    return json(400, { error: "id path parameter is required" });
  }

  console.log(`[getTicketById] Fetching ticket ${id}`);

  const { Item } = await docClient.send(
    new GetCommand({ TableName: TICKET_TABLE, Key: { id } }),
  );

  if (!Item) {
    console.log(`[getTicketById] Ticket ${id} not found`);
    return json(404, { error: "Ticket not found" });
  }

  console.log(`[getTicketById] Returning ticket ${id}`);
  return json(200, Item);
};
