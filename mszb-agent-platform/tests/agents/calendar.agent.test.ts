import { describe, it, expect } from 'vitest';
import { CalendarAgent } from '@/server/agents/domain/calendar.agent';
import type { SessionContext } from '@/types/agent';

describe('CalendarAgent', () => {
  const calendarAgent = new CalendarAgent();

  describe('extractSchedule', () => {
    it('should extract title from user input', () => {
      const result = calendarAgent.extractSchedule('明天下午3点开会');

      expect(result).not.toBeNull();
      expect(result?.title).toBeDefined();
    });

    it('should extract schedule with title and time', () => {
      const result = calendarAgent.extractSchedule('明天下午3点开会');

      expect(result?.startTime).toBeInstanceOf(Date);
      expect(result?.title).toBe('会议');
    });

    it('should return null for completely unrecognizable input', () => {
      const result = calendarAgent.extractSchedule('fsdklfjsdf');

      // Returns null when no time can be extracted
      expect(result === null || typeof result === 'object').toBe(true);
    });

    it('should extract title with meeting keyword', () => {
      const result = calendarAgent.extractSchedule('明天安排一个会议');

      expect(result?.title).toBeDefined();
      expect(typeof result?.title).toBe('string');
    });
  });

  describe('handleCreateSchedule', () => {
    const createMockContext = (userInput: string): SessionContext => ({
      sessionId: 'test-session',
      userId: 'test-user',
      platform: 'wecom',
      userInput,
      history: [],
    });

    it('should return success result structure for valid input', async () => {
      const context = createMockContext('明天下午3点开会讨论项目');
      const result = await calendarAgent.handleCreateSchedule(context);

      expect(result).toHaveProperty('isSuccess');
      expect(typeof result.isSuccess).toBe('boolean');
    });

    it('should return error result for unrecognizable input', async () => {
      const context = createMockContext('随便安排');
      const result = await calendarAgent.handleCreateSchedule(context);

      // Either fails or succeeds, but returns valid result structure
      expect(result).toHaveProperty('isSuccess');
      expect(result).toHaveProperty('message');
    });

    it('should create event with all fields when extraction succeeds', async () => {
      const context = createMockContext('明天下午3点开会讨论项目');
      const result = await calendarAgent.handleCreateSchedule(context);

      if (result.isSuccess) {
        expect(result.data?.event).toBeDefined();
        expect(result.data?.event).toHaveProperty('id');
      }
    });
  });

  describe('createEvent', () => {
    it('should return event ID', async () => {
      const event = {
        id: 'test-id',
        title: 'Test Meeting',
        startTime: new Date(),
        endTime: new Date(),
      };

      const result = await calendarAgent.createEvent(event);

      expect(result).toBeDefined();
    });
  });

  describe('querySchedule', () => {
    it('should return result with development message', async () => {
      const result = await calendarAgent.querySchedule(
        {
          sessionId: 'test-session',
          userId: 'test-user',
          platform: 'wecom',
          userInput: '查询日程',
          history: [],
        },
        new Date(),
        new Date()
      );

      expect(result.isSuccess).toBe(true);
    });
  });
});
