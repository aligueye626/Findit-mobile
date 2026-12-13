// Supabase Edge Function: send-push
// Triggered by a Supabase Database Webhook on INSERT into `public.notifications`.
// Reads recipient device push tokens via SUPABASE_SERVICE_ROLE_KEY, dispatches
// remote push notifications via Expo Push Service (Android FCM V1 & iOS APNs),
// and cleans up unregistered/invalid tokens automatically.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';

interface NotificationRecord {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  related_item_id?: string | null;
  related_claim_id?: string | null;
  related_conversation_id?: string | null;
}

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema?: string;
  record: NotificationRecord;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

interface PushTokenRow {
  id: string;
  token: string;
  provider: string;
}

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_REGEX = /^Expo(nent)?PushToken\[.+\]$/;
const EXPO_BATCH_SIZE = 100;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    // Fail closed: require PUSH_WEBHOOK_SECRET so public callers cannot trigger pushes
    const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
    if (!webhookSecret) {
      return jsonResponse(
        { error: 'Server misconfigured: PUSH_WEBHOOK_SECRET is not set' },
        500,
      );
    }

    const providedSecret = req.headers.get('x-webhook-secret');
    if (!providedSecret || providedSecret !== webhookSecret) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const payload = (await req.json()) as WebhookPayload;
    if (
      payload.type !== 'INSERT' ||
      payload.table !== 'notifications' ||
      !payload.record?.user_id
    ) {
      return jsonResponse({ skipped: true }, 200);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Missing Supabase server credentials' }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: tokens, error } = await supabase
      .from('push_tokens')
      .select('id, token, provider')
      .eq('user_id', payload.record.user_id)
      .returns<PushTokenRow[]>();

    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }

    if (!tokens || tokens.length === 0) {
      return jsonResponse({ sent: 0, removedInvalidTokens: 0 }, 200);
    }

    const validTokens: PushTokenRow[] = [];
    const invalidTokenIds: string[] = [];

    for (const row of tokens) {
      if (row.provider === 'expo' && EXPO_TOKEN_REGEX.test(row.token.trim())) {
        validTokens.push(row);
      } else {
        invalidTokenIds.push(row.id);
      }
    }

    let sentCount = 0;
    let failedCount = 0;

    if (validTokens.length > 0) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
      if (expoAccessToken) {
        headers.Authorization = `Bearer ${expoAccessToken}`;
      }

      for (let i = 0; i < validTokens.length; i += EXPO_BATCH_SIZE) {
        const batch = validTokens.slice(i, i + EXPO_BATCH_SIZE);
        const messages = batch.map((t) => ({
          to: t.token,
          title: payload.record.title,
          body: payload.record.body,
          sound: 'default',
          priority: 'high',
          channelId: payload.record.type === 'new_message' ? 'chat_messages' : 'default',
          data: {
            notificationId: payload.record.id,
            type: payload.record.type,
            relatedItemId: payload.record.related_item_id ?? null,
            relatedClaimId: payload.record.related_claim_id ?? null,
            relatedConversationId: payload.record.related_conversation_id ?? null,
          },
        }));

        const pushRes = await fetch(EXPO_PUSH_ENDPOINT, {
          method: 'POST',
          headers,
          body: JSON.stringify(messages),
        });

        if (!pushRes.ok) {
          failedCount += batch.length;
          continue;
        }

        const result = (await pushRes.json()) as { data?: ExpoTicket[] };
        const tickets = Array.isArray(result.data) ? result.data : [];

        tickets.forEach((ticket, idx) => {
          if (ticket.status === 'ok') {
            sentCount += 1;
          } else {
            failedCount += 1;
            if (ticket.details?.error === 'DeviceNotRegistered' && batch[idx]?.id) {
              invalidTokenIds.push(batch[idx].id);
            }
          }
        });
      }
    }

    if (invalidTokenIds.length > 0) {
      await supabase.from('push_tokens').delete().in('id', invalidTokenIds);
    }

    return jsonResponse({
      sent: sentCount,
      failed: failedCount,
      removedInvalidTokens: invalidTokenIds.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return jsonResponse({ error: message }, 500);
  }
});
