const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  PutCommand,
  UpdateCommand,
} = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require("crypto");
const { setupWebhook } = require("./clickupWebhook");

const TICKET_TABLE = process.env.TICKET_TABLE;
const CLICKUP_TOKEN = process.env.CLICKUP_TOKEN;
const CLICKUP_LIST_ID = process.env.CLICKUP_LIST_ID;

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  // Ensure our webhook is registered in ClickUp for this deployment
  await setupWebhook(event).catch((err) =>
    console.error("[createTicket] Webhook setup error:", err.message),
  );

  const body = JSON.parse(event.body || "{}");
  const { name, email, subject, message } = body;

  if (!name || !email || !subject || !message) {
    return json(400, {
      error: "name, email, subject, and message are required",
    });
  }

  const now = new Date().toISOString();
  const id = randomUUID();

  const ticket = {
    id,
    name,
    email,
    subject,
    message,
    status: "open",
    clickupId: "",
    createdAt: now,
    updatedAt: now,
  };

  console.log(`[createTicket] Saving ticket ${id} to DynamoDB`);
  await docClient.send(
    new PutCommand({ TableName: TICKET_TABLE, Item: ticket }),
  );

  console.log(`[createTicket] Creating ClickUp task for ticket ${id}`);
  const clickupRes = await fetch(
    `https://api.clickup.com/api/v2/list/${CLICKUP_LIST_ID}/task`,
    {
      method: "POST",
      headers: {
        Authorization: CLICKUP_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: subject,
        description: `From: ${name} <${email}>\n\n${message}`,
      }),
    },
  );

  if (!clickupRes.ok) {
    const errText = await clickupRes.text();
    console.error(
      `[createTicket] ClickUp API error ${clickupRes.status}: ${errText}`,
    );
    return json(201, ticket);
  }

  const { id: clickupId } = await clickupRes.json();
  console.log(`[createTicket] ClickUp task created: ${clickupId}`);

  await docClient.send(
    new UpdateCommand({
      TableName: TICKET_TABLE,
      Key: { id },
      UpdateExpression: "SET clickupId = :clickupId, updatedAt = :updatedAt",
      ExpressionAttributeValues: {
        ":clickupId": clickupId,
        ":updatedAt": new Date().toISOString(),
      },
    }),
  );

  ticket.clickupId = clickupId;
  console.log(`[createTicket] Ticket ${id} fully created`);
  return json(201, ticket);
};
