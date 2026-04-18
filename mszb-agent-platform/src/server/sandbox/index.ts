import { spawn } from 'child_process';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import logger from '@/lib/logger';
import { SandboxException } from '@/server/common/exceptions';

// Sandbox 配置
interface SandboxConfig {
  dockerHost: string;
  cpuLimit: number;
  memoryLimit: string;
  timeoutMs: number;
  diskLimit: string;
}

const config: SandboxConfig = {
  dockerHost: process.env.SANDBOX_DOCKER_HOST ?? 'unix:///var/run/docker.sock',
  cpuLimit: parseInt(process.env.SANDBOX_CPU_LIMIT ?? '1', 10),
  memoryLimit: process.env.SANDBOX_MEMORY_LIMIT ?? '512m',
  timeoutMs: parseInt(process.env.SANDBOX_TIMEOUT_MS ?? '30000', 10),
  diskLimit: '100m',
};

// 代码执行结果
export interface ExecutionResult {
  success: boolean;
  output?: string;
  error?: string;
  exitCode: number;
  duration: number;
  memoryUsed?: string;
}

// 代码执行请求
export interface ExecutionRequest {
  code: string;
  language: 'python' | 'javascript' | 'typescript';
  timeout?: number;
  environment?: Record<string, string>;
}

export class SandboxManager {
  private logger = logger.child({ module: 'SandboxManager' });
  private workDir: string;

  constructor() {
    this.workDir = path.join(process.cwd(), '.sandbox');
    this.ensureWorkDir();
  }

  private async ensureWorkDir(): Promise<void> {
    try {
      await fs.mkdir(this.workDir, { recursive: true });
    } catch {
      // 目录已存在
    }
  }

  /**
   * 在沙盒中执行代码
   */
  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    const { code, language, timeout = config.timeoutMs, environment = {} } = request;
    const executionId = randomUUID();
    const startTime = Date.now();

    this.logger.info({
      executionId,
      language,
      codeLength: code.length,
    }, 'Starting sandbox execution');

    try {
      // 创建临时文件
      const ext = language === 'python' ? 'py' : language === 'typescript' ? 'ts' : 'js';
      const filename = `exec_${executionId}.${ext}`;
      const filepath = path.join(this.workDir, filename);

      await fs.writeFile(filepath, code, 'utf-8');

      // 构建 Docker 命令
      const dockerArgs = [
        'run',
        '--rm',
        '--network=none',
        '--memory', config.memoryLimit,
        '--memory-swap', config.memoryLimit,
        '--cpus', config.cpuLimit.toString(),
        '--pids-limit', '50',
        '--read-only',
        '--tmpfs', '/tmp:rw,noexec,nosuid,size=50m',
        '-v', `${filepath}:/code/${filename}:ro`,
        'sandbox-runner:latest',
        language,
        `/code/${filename}`,
      ];

      const result = await this.runDockerCommand(dockerArgs, timeout);

      // 清理临时文件
      await fs.unlink(filepath).catch(() => {});

      const duration = Date.now() - startTime;

      this.logger.info({
        executionId,
        success: result.exitCode === 0,
        duration,
        exitCode: result.exitCode,
      }, 'Sandbox execution completed');

      return {
        success: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr,
        exitCode: result.exitCode,
        duration,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      this.logger.error({
        executionId,
        error: errorMessage,
        duration,
      }, 'Sandbox execution failed');

      // 清理临时文件 (重构 filepath 以便在 catch 块中访问)
      const ext = language === 'python' ? 'py' : language === 'typescript' ? 'ts' : 'js';
      const filename = `exec_${executionId}.${ext}`;
      const filepath = path.join(this.workDir, filename);
      await fs.unlink(filepath).catch(() => {});

      throw new SandboxException(errorMessage);
    }
  }

  /**
   * 运行 Docker 命令
   */
  private runDockerCommand(
    args: string[],
    timeoutMs: number
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    return new Promise((resolve, reject) => {
      const proc = spawn('docker', args);
      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        proc.kill('SIGKILL');
        reject(new Error('Execution timeout'));
      }, timeoutMs);

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          stdout,
          stderr,
          exitCode: code ?? -1,
        });
      });

      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });

      if (timedOut) {
        reject(new Error('Execution timeout'));
      }
    });
  }

  /**
   * 检查沙盒健康状态
   */
  async healthCheck(): Promise<boolean> {
    try {
      const proc = spawn('docker', ['info']);
      return await new Promise((resolve) => {
        proc.on('close', (code) => {
          resolve(code === 0);
        });
        proc.on('error', () => {
          resolve(false);
        });
      });
    } catch {
      return false;
    }
  }

  /**
   * 获取资源使用统计
   */
  async getResourceStats(): Promise<{
    memoryUsage: string;
    cpuUsage: number;
    activeContainers: number;
  }> {
    // 简化实现，实际应查询 Docker stats
    return {
      memoryUsage: config.memoryLimit,
      cpuUsage: config.cpuLimit,
      activeContainers: 0,
    };
  }
}

// 导出单例
export const sandboxManager = new SandboxManager();
