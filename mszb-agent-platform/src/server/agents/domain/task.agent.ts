import type { AgentResult, SessionContext } from '@/types/agent';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';

// 任务状态
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';

// 任务优先级
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

// 任务创建配置
interface CreateTaskConfig {
  title: string;
  description?: string;
  assignee?: string;
  dueDate?: Date;
  priority: TaskPriority;
}

// 任务查询配置
interface QueryTaskConfig {
  status?: TaskStatus;
  assignee?: string;
  dueBefore?: Date;
  dueAfter?: Date;
}

export class TaskAgent {
  private log = logger.child({ module: 'TaskAgent' });

  /**
   * 从用户输入中提取任务参数 (使用 LLM)
   */
  async extractTaskParams(userInput: string): Promise<CreateTaskConfig> {
    const prompt = `从用户输入中提取任务信息，返回 JSON 格式：

{
  "title": "任务标题（必填）",
  "description": "任务描述（可选）",
  "assignee": "责任人姓名（可选）",
  "dueDate": "YYYY-MM-DD 格式的截止日期（可选，没有则不填）",
  "priority": "low | medium | high | urgent（默认 medium）"
}

注意：
- 只返回 JSON，不要有其他文字
- 如果用户只是查询任务（如"我的任务"、"查询任务"），title 填 "QUERY_ONLY"
- 截止日期如果没有明确说明就不填`;

    try {
      const { chat } = await import('@/lib/llm');
      const response = await chat([
        { role: 'system', content: prompt },
        { role: 'user', content: userInput },
      ], { temperature: 0.3, maxTokens: 500 });

      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const params = JSON.parse(jsonMatch[0]);
        return {
          title: params.title || '新任务',
          description: params.description || undefined,
          assignee: params.assignee || undefined,
          dueDate: this.validateDueDate(params.dueDate),
          priority: ['low', 'medium', 'high', 'urgent'].includes(params.priority) ? params.priority : 'medium',
        };
      }
    } catch (error) {
      this.log.warn({ error }, 'Failed to extract task params with LLM, using basic extraction');
    }

    // 回退到基础解析
    return this.extractTaskParamsBasic(userInput);
  }

  /**
   * 基础参数提取 (关键词匹配)
   */
  private extractTaskParamsBasic(userInput: string): CreateTaskConfig {
    const config: CreateTaskConfig = {
      title: '新任务',
      priority: 'medium',
    };

    // 提取任务标题
    const titlePatterns = [
      /创建(.+?)任务/,
      /新建(.+?)任务/,
      /(.+?)任务/,
      /安排(.+?)给我/,
    ];
    for (const pattern of titlePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        config.title = match[1] || config.title;
        break;
      }
    }

    if (!config.title || config.title.length < 2) {
      const simplePatterns = [
        /帮我(.+?)$/,
        /(.+?)一下/,
      ];
      for (const pattern of simplePatterns) {
        const match = userInput.match(pattern);
        if (match) {
          config.title = match[1];
          break;
        }
      }
    }

    // 提取描述
    if (userInput.includes('描述')) {
      const descMatch = userInput.match(/描述[是为]*(.+?)$/);
      if (descMatch) {
        config.description = descMatch[1];
      }
    }

    // 提取责任人
    const assigneePatterns = [
      /分配给(.+?)(?:，|,|$)/,
      /交给(.+?)(?:，|,|$)/,
      /由(.+?)负责/,
    ];
    for (const pattern of assigneePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        config.assignee = match[1];
        break;
      }
    }

    // 提取截止日期
    const dueDatePatterns = [
      /(?:截止|截至|完成于)?(\d{1,2})月(\d{1,2})日/,
      /(?:截止|截至|完成于)?(\d{1,2})日/,
      /最晚(.+?)(?:完成|提交)/,
    ];
    for (const pattern of dueDatePatterns) {
      const match = userInput.match(pattern);
      if (match) {
        const now = new Date();
        if (match[2]) {
          const month = parseInt(match[1], 10);
          const day = parseInt(match[2], 10);
          config.dueDate = new Date(now.getFullYear(), month - 1, day);
        } else {
          const day = parseInt(match[1], 10);
          config.dueDate = new Date(now.getFullYear(), now.getMonth(), day);
        }
        break;
      }
    }

    // 提取优先级
    if (userInput.includes('紧急') || userInput.includes('urgent')) {
      config.priority = 'urgent';
    } else if (userInput.includes('高优先级') || userInput.includes('重要')) {
      config.priority = 'high';
    } else if (userInput.includes('低优先级') || userInput.includes('次要')) {
      config.priority = 'low';
    }

    return config;
  }

  /**
   * 验证截止日期 (忽略过去日期)
   */
  private validateDueDate(dueDateStr: string | undefined): Date | undefined {
    if (!dueDateStr) return undefined;

    const date = new Date(dueDateStr);
    if (isNaN(date.getTime())) return undefined;

    // 忽略过去日期（允许今天和未来）
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) {
      this.log.warn({ dueDate: dueDateStr }, 'LLM returned past date, ignoring');
      return undefined;
    }

    // 忽略过远的未来（超过2年）
    const twoYearsLater = new Date();
    twoYearsLater.setFullYear(twoYearsLater.getFullYear() + 2);
    if (date > twoYearsLater) {
      this.log.warn({ dueDate: dueDateStr }, 'LLM returned too far future date, ignoring');
      return undefined;
    }

    return date;
  }

  /**
   * 创建任务
   */
  async createTask(config: CreateTaskConfig): Promise<{ id: string; title: string; description?: string; assignee?: string; dueDate?: Date; priority: string; status: string; createdAt: Date }> {
    const task = await prisma.task.create({
      data: {
        title: config.title,
        description: config.description,
        assignee: config.assignee,
        due_date: config.dueDate,
        priority: config.priority,
        status: 'pending',
      },
    });

    return {
      id: task.id,
      title: task.title,
      description: task.description || undefined,
      assignee: task.assignee || undefined,
      dueDate: task.due_date || undefined,
      priority: task.priority,
      status: task.status,
      createdAt: task.created_at,
    };
  }

  /**
   * 查询任务
   */
  async queryTasks(config: QueryTaskConfig): Promise<Array<{ id: string; title: string; description?: string; assignee?: string; dueDate?: Date; priority: string; status: string; createdAt: Date }>> {
    const where: Record<string, unknown> = {};

    if (config.status) {
      where.status = config.status;
    }
    if (config.assignee) {
      where.assignee = config.assignee;
    }
    if (config.dueBefore) {
      where.due_date = { ...(where.due_date as object || {}), lte: config.dueBefore };
    }
    if (config.dueAfter) {
      where.due_date = { ...(where.due_date as object || {}), gte: config.dueAfter };
    }

    const tasks = await prisma.task.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: 50,
    });

    return tasks.map(task => ({
      id: task.id,
      title: task.title,
      description: task.description || undefined,
      assignee: task.assignee || undefined,
      dueDate: task.due_date || undefined,
      priority: task.priority,
      status: task.status,
      createdAt: task.created_at,
    }));
  }

  /**
   * 更新任务状态
   */
  async updateTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
    await prisma.task.update({
      where: { id: taskId },
      data: { status },
    });
  }

  /**
   * 发送催办提醒 (模拟)
   */
  async sendReminder(taskId: string): Promise<void> {
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (task) {
      this.log.info({ taskId: task.id, title: task.title, assignee: task.assignee }, 'Sending reminder (simulated)');
      // 实际应该调用企微/飞书/钉钉 SDK 发送消息
    }
  }

  /**
   * 处理任务创建请求
   */
  async handleCreateTask(context: SessionContext): Promise<AgentResult> {
    const { userInput, userId } = context;

    try {
      const config = await this.extractTaskParams(userInput);

      // 检查是否是查询请求
      if (config.title === 'QUERY_ONLY' || userInput.includes('查询') || userInput.includes('我的任务')) {
        return this.handleQueryTask(context);
      }

      if (!config.title || config.title.length < 2) {
        return {
          isSuccess: false,
          errorCode: 'TASK_TITLE_TOO_SHORT',
          message: '任务标题太短，请提供更具体的任务描述',
        };
      }

      const task = await this.createTask({ ...config, created_by: userId });

      const dueDateStr = config.dueDate ? `，截止日期为 ${config.dueDate.toLocaleDateString('zh-CN')}` : '';
      const assigneeStr = config.assignee ? `，分配给 ${config.assignee}` : '';

      return {
        isSuccess: true,
        message: `已为您创建任务"${config.title}"${dueDateStr}${assigneeStr}，优先级为${this.getPriorityLabel(config.priority as TaskPriority)}`,
        data: { task },
      };
    } catch (error) {
      this.log.error({ error }, 'Create task failed');
      return {
        isSuccess: false,
        errorCode: 'TASK_CREATE_FAILED',
        message: `创建任务失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理任务查询请求
   */
  async handleQueryTask(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;

    try {
      const config = await this.extractTaskParams(userInput);

      // 检查是否是创建请求
      if (config.title !== 'QUERY_ONLY' && (userInput.includes('创建') || userInput.includes('新建') || userInput.includes('添加任务'))) {
        return this.handleCreateTask(context);
      }

      // 解析查询条件
      let status: TaskStatus | undefined;
      const statusMatch = userInput.match(/状态是?(.+?)(?:的|的)?任务/);
      if (statusMatch) {
        const statusStr = statusMatch[1];
        if (['待办', 'pending'].includes(statusStr)) status = 'pending';
        else if (['进行中', 'in_progress'].includes(statusStr)) status = 'in_progress';
        else if (['已完成', 'completed'].includes(statusStr)) status = 'completed';
        else if (['已逾期', 'overdue'].includes(statusStr)) status = 'overdue';
      }

      const tasks = await this.queryTasks({ status, assignee: config.assignee });

      if (tasks.length === 0) {
        return {
          isSuccess: true,
          message: '没有找到符合条件的任务',
          data: { tasks: [] },
        };
      }

      const taskList = tasks.map(t =>
        `- ${t.title} [${this.getStatusLabel(t.status as TaskStatus)}]${t.assignee ? ` - 负责人: ${t.assignee}` : ''}${t.dueDate ? ` - 截止: ${new Date(t.dueDate).toLocaleDateString('zh-CN')}` : ''}`
      ).join('\n');

      return {
        isSuccess: true,
        message: `找到 ${tasks.length} 个任务：\n${taskList}`,
        data: { tasks },
      };
    } catch (error) {
      this.log.error({ error }, 'Query task failed');
      return {
        isSuccess: false,
        errorCode: 'TASK_QUERY_FAILED',
        message: `查询任务失败: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 处理任务操作请求 (创建或查询)
   */
  async handleTask(context: SessionContext): Promise<AgentResult> {
    const { userInput } = context;

    // 判断是创建还是查询
    if (userInput.includes('创建') || userInput.includes('新建') || userInput.includes('添加') || userInput.includes('安排')) {
      return this.handleCreateTask(context);
    }

    return this.handleQueryTask(context);
  }

  /**
   * 获取优先级标签
   */
  private getPriorityLabel(priority: TaskPriority): string {
    const labels: Record<TaskPriority, string> = {
      urgent: '紧急',
      high: '高',
      medium: '中',
      low: '低',
    };
    return labels[priority] || '中';
  }

  /**
   * 获取状态标签
   */
  private getStatusLabel(status: TaskStatus): string {
    const labels: Record<TaskStatus, string> = {
      pending: '待办',
      in_progress: '进行中',
      completed: '已完成',
      overdue: '已逾期',
      cancelled: '已取消',
    };
    return labels[status] || status;
  }
}

export const taskAgent = new TaskAgent();
