import Redis from 'ioredis';

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function createRedisClient(): Redis {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';

  return new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy(times) {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  });
}

export const redis = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis;
}

// 会话缓存键前缀
export const SESSION_PREFIX = 'session:';
export const SNAPSHOT_PREFIX = 'snapshot:';
export const PREFERENCE_PREFIX = 'preference:';

// 缓存过期时间 (秒)
export const SESSION_EXPIRE_SECONDS = 7 * 24 * 60 * 60; // 7天
export const SNAPSHOT_EXPIRE_SECONDS = 7 * 24 * 60 * 60; // 7天

export default redis;
