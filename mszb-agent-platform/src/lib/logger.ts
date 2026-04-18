import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: {
    pid: process.pid,
  },
});

export default logger;

// 结构化日志辅助函数
export function createContextLogger(context: Record<string, unknown>) {
  return logger.child(context);
}
