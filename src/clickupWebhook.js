const CLICKUP_TOKEN = process.env.CLICKUP_TOKEN;
const CLICKUP_TEAM_ID = process.env.CLICKUP_TEAM_ID;

const clickupHeaders = {
  Authorization: CLICKUP_TOKEN,
  "Content-Type": "application/json",
};

async function getWebhooks() {
  const res = await fetch(
    `https://api.clickup.com/api/v2/team/${CLICKUP_TEAM_ID}/webhook`,
    { headers: clickupHeaders },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ClickUp getWebhooks failed ${res.status}: ${text}`);
  }
  const data = await res.json();
  return data.webhooks || [];
}

async function createWebhook(webhookUrl) {
  const res = await fetch(
    `https://api.clickup.com/api/v2/team/${CLICKUP_TEAM_ID}/webhook`,
    {
      method: "POST",
      headers: clickupHeaders,
      body: JSON.stringify({
        endpoint: webhookUrl,
        events: ["taskStatusUpdated"],
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ClickUp createWebhook failed ${res.status}: ${text}`);
  }
  return res.json();
}

async function deleteWebhook(webhookId) {
  const res = await fetch(
    `https://api.clickup.com/api/v2/webhook/${webhookId}`,
    { method: "DELETE", headers: clickupHeaders },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ClickUp deleteWebhook failed ${res.status}: ${text}`);
  }
}

/**
 * Ensures the webhook for this deployment is registered in ClickUp.
 * Derives the URL from the incoming API Gateway event's domain.
 */
async function setupWebhook(event) {
  const domain = event.requestContext?.domainName;
  if (!domain) {
    console.warn("[setupWebhook] No domain found in event — skipping");
    return;
  }

  const webhookUrl = `https://${domain}/tickets/webhook`;
  console.log(`[setupWebhook] Checking webhook for: ${webhookUrl}`);

  const webhooks = await getWebhooks();

  const alreadyExists = webhooks.some((w) => w.endpoint === webhookUrl);
  if (alreadyExists) {
    console.log("[setupWebhook] Webhook already registered — nothing to do");
    return;
  }

  console.log("[setupWebhook] Registering new webhook...");
  await createWebhook(webhookUrl);
  console.log("[setupWebhook] Webhook registered successfully");
}

module.exports = { setupWebhook, getWebhooks, createWebhook, deleteWebhook };
