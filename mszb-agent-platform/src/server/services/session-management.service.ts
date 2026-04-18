import { randomUUID } from 'crypto';
import { redis, SESSION_PREFIX, SNAPSHOT_PREFIX, SESSION_EXPIRE_SECONDS, SNAPSHOT_EXPIRE_SECONDS } from '@/lib/redis';
import prisma from '@/lib/prisma';
import type { SessionSnapshot, ChatMessage } from '@/types/agent';
import logger from '@/lib/logger';

export interface SessionData {
  id: string;
  userId: string;
  platform: string;
  context: {
    history: ChatMessage[];
    metadata?: Record<string, unknown>;
  };
}

export class SessionManagementService {
  private log = logger.child({ module: 'SessionManagementService' });

  async getOrCreateSession(
    userId: string,
    platform: string,
    externalSessionId: string
  ): Promise<string> {
    let conversation = await prisma.conversation.findUnique({
      where: { session_id: externalSessionId },
    });

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          id: randomUUID(),
          user_id: userId,
          platform,
          session_id: externalSessionId,
          status: 'active',
        },
      });

      this.log.info({
        conversationId: conversation.id,
        externalSessionId,
        userId,
        platform,
      }, 'New conversation created');
    } else if (conversation.deleted) {
      conversation = await prisma.conversation.update({
        where: { id: conversation.id },
        data: { deleted: false, status: 'active' },
      });
    }

    await this.updateSessionCache(conversation.id, {
      id: conversation.id,
      userId: conversation.user_id,
      platform: conversation.platform,
      context: { history: [] },
    });

    return conversation.id;
  }

  async getSessionContext(conversationId: string): Promise<SessionData | null> {
    const cacheKey = `${SESSION_PREFIX}${conversationId}`;
    const cached = await redis.get(cacheKey);

    if (cached) {
      return JSON.parse(cached) as SessionData;
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation || conversation.deleted) {
      return null;
    }

    const messages = await prisma.message.findMany({
      where: { conversation_id: conversationId },
      orderBy: { created_at: 'asc' },
    });

    const sessionData: SessionData = {
      id: conversation.id,
      userId: conversation.user_id,
      platform: conversation.platform,
      context: {
        history: messages.map((m) => ({
          role: m.role as ChatMessage['role'],
          content: m.content,
          metadata: m.metadata as Record<string, unknown> | undefined,
          createdAt: m.created_at,
        })),
      },
    };

    await this.updateSessionCache(conversationId, sessionData);

    return sessionData;
  }

  async addMessage(
    conversationId: string,
    role: ChatMessage['role'],
    content: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await prisma.message.create({
      data: {
        id: randomUUID(),
        conversation_id: conversationId,
        role,
        content,
        metadata: metadata as any,
      },
    });

    const sessionData = await this.getSessionContext(conversationId);
    if (sessionData) {
      sessionData.context.history.push({
        role,
        content,
        metadata,
        createdAt: new Date(),
      });
      await this.updateSessionCache(conversationId, sessionData);
    }
  }

  async saveSnapshot(snapshot: SessionSnapshot): Promise<void> {
    const cacheKey = `${SNAPSHOT_PREFIX}${snapshot.taskId}`;

    await redis.setex(
      cacheKey,
      SNAPSHOT_EXPIRE_SECONDS,
      JSON.stringify(snapshot)
    );

    this.log.info({
      taskId: snapshot.taskId,
      milestone: snapshot.milestone,
    }, 'Snapshot saved');
  }

  async getSnapshot(taskId: string): Promise<SessionSnapshot | null> {
    const cacheKey = `${SNAPSHOT_PREFIX}${taskId}`;
    const cached = await redis.get(cacheKey);

    if (cached) {
      return JSON.parse(cached) as SessionSnapshot;
    }

    return null;
  }

  async deleteSnapshot(taskId: string): Promise<void> {
    const cacheKey = `${SNAPSHOT_PREFIX}${taskId}`;
    await redis.del(cacheKey);
  }

  async closeSession(conversationId: string): Promise<void> {
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { status: 'closed' },
    });

    const cacheKey = `${SESSION_PREFIX}${conversationId}`;
    await redis.del(cacheKey);

    this.log.info({ conversationId }, 'Session closed');
  }

  private async updateSessionCache(conversationId: string, data: SessionData): Promise<void> {
    const cacheKey = `${SESSION_PREFIX}${conversationId}`;
    await redis.setex(cacheKey, SESSION_EXPIRE_SECONDS, JSON.stringify(data));
  }

  async getUserConversations(userId: string, limit = 20): Promise<{
    id: string;
    sessionId: string;
    platform: string;
    status: string;
    lastMessage?: string;
    updatedAt: Date;
  }[]> {
    const conversations = await prisma.conversation.findMany({
      where: { user_id: userId, deleted: false },
      orderBy: { updated_at: 'desc' },
      take: limit,
      include: {
        messages: {
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });

    return conversations.map((c) => ({
      id: c.id,
      sessionId: c.session_id,
      platform: c.platform,
      status: c.status,
      lastMessage: c.messages[0]?.content,
      updatedAt: c.updated_at,
    }));
  }
}

export const sessionManagementService = new SessionManagementService();
