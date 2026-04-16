const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  ScanCommand,
  UpdateCommand,
} = require("@aws-sdk/lib-dynamodb");

const TICKET_TABLE = process.env.TICKET_TABLE;

const client = new DynamoDBClient();
const docClient = DynamoDBDocumentClient.from(client);

// Map ClickUp status names to our status values
const toTicketStatus = (clickupStatus = "") => {
  const s = clickupStatus.toLowerCase();
  if (s === "in progress" || s === "in-progress") return "in-progress";
  if (s === "complete" || s === "completed" || s === "closed" || s === "done")
    return "closed";
  return "open";
};

exports.handler = async (event) => {
  const body = JSON.parse(event.body || "{}");
  const { event: eventType, task_id: clickupId, history_items } = body;

  console.log(`[webhook] Received event: ${eventType}, task: ${clickupId}`);

  if (eventType !== "taskStatusUpdated") {
    console.log(`[webhook] Ignoring event type: ${eventType}`);
    return { statusCode: 200, body: JSON.stringify({ received: true }) };
  }

  const statusChange = history_items?.find((h) => h.field === "status");
  if (!statusChange) {
    console.log("[webhook] No status change found in history_items");
    return { statusCode: 200, body: JSON.stringify({ received: true }) };
  }

  const newStatus = toTicketStatus(statusChange.after?.status);
  console.log(
    `[webhook] Mapping ClickUp status "${statusChange.after?.status}" -> "${newStatus}"`,
  );

  // Find the ticket by clickupId
  const { Items = [] } = await docClient.send(
    new ScanCommand({
      TableName: TICKET_TABLE,
      FilterExpression: "clickupId = :clickupId",
      ExpressionAttributeValues: { ":clickupId": clickupId },
    }),
  );

  if (Items.length === 0) {
    console.warn(`[webhook] No ticket found for clickupId: ${clickupId}`);
    return { statusCode: 200, body: JSON.stringify({ received: true }) };
  }

  const ticket = Items[0];
  console.log(
    `[webhook] Updating ticket ${ticket.id} status to "${newStatus}"`,
  );

  await docClient.send(
    new UpdateCommand({
      TableName: TICKET_TABLE,
      Key: { id: ticket.id },
      UpdateExpression: "SET #status = :status, updatedAt = :updatedAt",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: {
        ":status": newStatus,
        ":updatedAt": new Date().toISOString(),
      },
    }),
  );

  console.log(`[webhook] Ticket ${ticket.id} updated successfully`);
  return { statusCode: 200, body: JSON.stringify({ received: true }) };
};
