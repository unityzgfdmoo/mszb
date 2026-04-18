// PII 脱敏服务

export interface RegexPatternConfig {
  name: string;
  pattern: RegExp;
  maskChar: string;
  preserveStart: number;
  preserveEnd: number;
  format?: 'grouped' | 'simple';
}

export class RegexPattern {
  constructor(private config: RegexPatternConfig) {}

  mask(input: string): string {
    return input.replace(this.config.pattern, (match) => {
      const { preserveStart, preserveEnd, maskChar, format } = this.config;

      if (format === 'grouped') {
        // 分组格式化，如银行卡 **** **** **** 1234
        const preserved = match.slice(-preserveEnd);
        const masked = maskChar.repeat(match.length - preserveStart - preserveEnd);
        return masked + preserved;
      }

      // 简单格式: 138****5678
      const start = match.slice(0, preserveStart);
      const end = match.slice(-preserveEnd);
      return start + maskChar + end;
    });
  }
}

export class PiiMaskService {
  private patterns: RegexPattern[];

  constructor(patterns: RegexPatternConfig[]) {
    this.patterns = patterns.map((config) => new RegexPattern(config));
  }

  mask(input: string): string {
    let result = input;
    for (const pattern of this.patterns) {
      result = pattern.mask(result);
    }
    return result;
  }

  maskObject(obj: unknown): unknown {
    if (typeof obj === 'string') {
      return this.mask(obj);
    }
    if (Array.isArray(obj)) {
      return obj.map((item) => this.maskObject(item));
    }
    if (obj && typeof obj === 'object') {
      const masked: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(obj)) {
        masked[key] = this.maskObject(value);
      }
      return masked;
    }
    return obj;
  }
}

// 内置 PII 模式
export const builtInPiiPatterns: RegexPatternConfig[] = [
  {
    name: '手机号',
    pattern: /\b(1[3-9]\d{9})\b/g,
    maskChar: '****',
    preserveStart: 3,
    preserveEnd: 4,
  },
  {
    name: '身份证',
    pattern: /\b(\d{1})\d{13}(\d{4})\b/g,
    maskChar: '****',
    preserveStart: 1,
    preserveEnd: 4,
  },
  {
    name: '银行卡',
    pattern: /\b(\d{4})\d{8}(\d{4})\b|\b(\d{4})\d{11}(\d{4})\b/g,
    maskChar: '****',
    preserveStart: 0,
    preserveEnd: 4,
    format: 'grouped',
  },
  {
    name: '邮箱',
    pattern: /\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
    maskChar: '****',
    preserveStart: 2,
    preserveEnd: 3,
    format: 'simple',
  },
];

// 默认 PII 脱敏服务实例
export const defaultPiiMaskService = new PiiMaskService(builtInPiiPatterns);

// 便捷函数
export function maskPii(input: string): string {
  return defaultPiiMaskService.mask(input);
}

export function maskPiiInObject(obj: unknown): unknown {
  return defaultPiiMaskService.maskObject(obj);
}
