import type { AgentResult, SessionContext } from '@/types/agent';
import { randomUUID } from 'crypto';

// 日程事件
export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  location?: string;
  attendees?: string[];
  reminders?: number[]; // 分钟
}

// 日程提取结果
interface ExtractedSchedule {
  title: string;
  startTime: Date;
  endTime?: Date;
  location?: string;
  attendees?: string[];
}

export class CalendarAgent {
  /**
   * 从用户输入中提取日程信息
   */
  extractSchedule(userInput: string): ExtractedSchedule | null {
    // 提取标题
    const titlePatterns = [
      /(.+?)的会议/,
      /(.+?)会议/,
      /开会(.+?)/,
      /(.+?)安排/,
    ];
    let title = '会议';
    for (const pattern of titlePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        title = match[1] || title;
        break;
      }
    }

    // 提取时间
    const timePatterns = [
      // 明天下午3点
      /明天下午(\d{1,2})点/,
      // 今天下午3点
      /今天下午(\d{1,2})点/,
      // 后天下午3点
      /后天下午(\d{1,2})点/,
      // 3月15日下午3点
      /(\d{1,2})月(\d{1,2})日.*?(\d{1,2})点/,
      // 2024年3月15日下午3点
      /(\d{4})年(\d{1,2})月(\d{1,2})日.*?(\d{1,2})点/,
    ];

    let startTime = new Date();
    for (const pattern of timePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        if (match[0].includes('明天')) {
          startTime.setDate(startTime.getDate() + 1);
        } else if (match[0].includes('后天')) {
          startTime.setDate(startTime.getDate() + 2);
        }

        const hour = parseInt(match[1] || match[match.length - 1], 10);
        startTime.setHours(hour, 0, 0, 0);
        break;
      }
    }

    // 提取地点
    const locationPatterns = [
      /在(.+?)开会/,
      /在(.+?)会议/,
      /(.+?)会议室/,
    ];
    let location: string | undefined;
    for (const pattern of locationPatterns) {
      const match = userInput.match(pattern);
      if (match) {
        location = match[1];
        break;
      }
    }

    // 提取参会人
    const attendeePatterns = [
      /和(.+?)一起/,
      /与(.+?)的会议/,
    ];
    let attendees: string[] | undefined;
    for (const pattern of attendeePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        attendees = match[1].split(/、|和/).map(s => s.trim());
        break;
      }
    }

    // 计算结束时间 (默认1小时)
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

    return {
      title,
      startTime,
      endTime,
      location,
      attendees,
    };
  }

  /**
   * 创建日历事件
   */
  async createEvent(event: CalendarEvent): Promise<string> {
    // 实际应该调用日历 API (如 Google Calendar, Microsoft Graph, 飞书日历等)
    // 这里简化实现
    console.log('Creating calendar event:', event);
    return event.id || randomUUID();
  }

  /**
   * 处理用户输入，创建日程
   */
  async handleCreateSchedule(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;

    const extracted = this.extractSchedule(userInput);
    if (!extracted) {
      return {
        isSuccess: false,
        errorCode: 'SCHEDULE_EXTRACTION_FAILED',
        message: '无法从您的输入中提取日程信息，请提供具体的时间',
      };
    }

    const event: CalendarEvent = {
      id: randomUUID(),
      title: extracted.title,
      startTime: extracted.startTime,
      endTime: extracted.endTime || new Date(extracted.startTime.getTime() + 60 * 60 * 1000),
      location: extracted.location,
      attendees: extracted.attendees,
    };

    try {
      const eventId = await this.createEvent(event);
      const timeStr = `${extracted.startTime.getMonth() + 1}月${extracted.startTime.getDate()}日 ${extracted.startTime.getHours()}点`;

      return {
        isSuccess: true,
        taskId: eventId,
        message: `已为您安排"${extracted.title}"，时间是${timeStr}${extracted.location ? `，地点在${extracted.location}` : ''}`,
        data: { eventId, event },
      };
    } catch (error) {
      return {
        isSuccess: false,
        errorCode: 'CALENDAR_CREATE_FAILED',
        message: `创建日程失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 查询日程
   */
  async querySchedule(
    _context: SessionContext,
    _startDate: Date,
    _endDate: Date
  ): Promise<AgentResult> {
    // 实际应该调用日历 API 查询
    return {
      isSuccess: true,
      message: '查询日程功能开发中',
      data: { events: [] },
    };
  }
}

export const calendarAgent = new CalendarAgent();
