import { query, queryOne } from '../db/postgres';

export interface Conversation {
  id: string;
  user_id: string | null;
  title: string | null;
  provider: string;
  model: string;
  status: 'active' | 'cancelled' | 'archived';
  message_count: number;
  total_tokens: number;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  token_count: number | null;
  created_at: string;
  sequence_number: number;
}

export interface ConversationWithMessages extends Conversation {
  messages: Message[];
}

export async function listConversations(
  limit: number,
  offset: number,
  status?: string
): Promise<{ conversations: Conversation[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIdx = 1;

  if (status) {
    conditions.push(`status = $${paramIdx++}`);
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await queryOne<{ count: string }>(
    `SELECT COUNT(*) as count FROM conversations ${whereClause}`,
    params
  );

  const total = parseInt(countResult?.count ?? '0', 10);

  const conversations = await query<Conversation>(
    `SELECT * FROM conversations ${whereClause} ORDER BY updated_at DESC LIMIT $${paramIdx++} OFFSET $${paramIdx++}`,
    [...params, limit, offset]
  );

  return { conversations, total };
}

export async function getConversationById(id: string): Promise<ConversationWithMessages | null> {
  const conversation = await queryOne<Conversation>(
    'SELECT * FROM conversations WHERE id = $1',
    [id]
  );

  if (!conversation) return null;

  const messages = await query<Message>(
    'SELECT * FROM messages WHERE conversation_id = $1 ORDER BY sequence_number ASC',
    [id]
  );

  return { ...conversation, messages };
}

export async function createConversation(data: {
  provider: string;
  model: string;
  title?: string;
  userId?: string;
}): Promise<Conversation> {
  const result = await queryOne<Conversation>(
    `INSERT INTO conversations (provider, model, title, user_id)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [data.provider, data.model, data.title ?? null, data.userId ?? null]
  );

  if (!result) throw new Error('Failed to create conversation');
  return result;
}

export async function cancelConversation(id: string): Promise<Conversation | null> {
  return queryOne<Conversation>(
    `UPDATE conversations
     SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id]
  );
}

export async function resumeConversation(id: string): Promise<Conversation | null> {
  return queryOne<Conversation>(
    `UPDATE conversations
     SET status = 'active', cancelled_at = NULL, updated_at = NOW()
     WHERE id = $1 AND status = 'cancelled'
     RETURNING *`,
    [id]
  );
}

export async function getLastMessages(
  conversationId: string,
  limit: number
): Promise<Message[]> {
  return query<Message>(
    `SELECT * FROM messages
     WHERE conversation_id = $1
     ORDER BY sequence_number DESC
     LIMIT $2`,
    [conversationId, limit]
  ).then((rows) => rows.reverse());
}

export async function addMessage(data: {
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tokenCount?: number;
}): Promise<Message> {
  // Get next sequence number
  const seqResult = await queryOne<{ max: string | null }>(
    'SELECT MAX(sequence_number) as max FROM messages WHERE conversation_id = $1',
    [data.conversationId]
  );
  const nextSeq = (parseInt(seqResult?.max ?? '0', 10) || 0) + 1;

  const result = await queryOne<Message>(
    `INSERT INTO messages (conversation_id, role, content, token_count, sequence_number)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [data.conversationId, data.role, data.content, data.tokenCount ?? null, nextSeq]
  );

  if (!result) throw new Error('Failed to add message');
  return result;
}

export async function updateConversationStats(
  conversationId: string,
  additionalTokens: number
): Promise<void> {
  await query(
    `UPDATE conversations
     SET message_count = message_count + 2,
         total_tokens = total_tokens + $1,
         updated_at = NOW()
     WHERE id = $2`,
    [additionalTokens, conversationId]
  );
}
