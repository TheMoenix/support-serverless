const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  ScanCommand,
} = require("@aws-sdk/lib-dynamodb");

const TICKET_TABLE = process.env.TICKET_TABLE;

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

exports.handler = async () => {
  console.log("[getTickets] Fetching all tickets");

  const { Items = [] } = await docClient.send(
    new ScanCommand({ TableName: TICKET_TABLE }),
  );

  console.log(`[getTickets] Returned ${Items.length} tickets`);

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Items),
  };
};
