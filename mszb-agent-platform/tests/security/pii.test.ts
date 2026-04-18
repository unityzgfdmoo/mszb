import { describe, it, expect } from 'vitest';
import {
  RegexPattern,
  PiiMaskService,
  maskPii,
  maskPiiInObject,
  builtInPiiPatterns,
} from '@/server/security/pii';

describe('PiiMaskService', () => {
  describe('mask', () => {
    it('should mask phone number correctly', () => {
      const service = new PiiMaskService([
        {
          name: '手机号',
          pattern: /\b(1[3-9]\d{9})\b/g,
          maskChar: '****',
          preserveStart: 3,
          preserveEnd: 4,
        },
      ]);

      const result = service.mask('联系电话是13812345678');
      expect(result).toBe('联系电话是138****5678');
    });

    it('should mask ID card number correctly', () => {
      const service = new PiiMaskService([
        {
          name: '身份证',
          pattern: /\b(\d{3})\d{11}(\d{4})\b/g,
          maskChar: '****',
          preserveStart: 3,
          preserveEnd: 4,
        },
      ]);

      const result = service.mask('身份证号是110101199001011234');
      // 110 + 11 asterisks + 1234 = 18 characters total
      expect(result).toBe('身份证号是110****1234');
    });

    it('should mask bank card with grouped format', () => {
      const service = new PiiMaskService([
        {
          name: '银行卡',
          pattern: /\b(\d{4})\d+(\d{4})\b/g,
          maskChar: '****',
          preserveStart: 0,
          preserveEnd: 4,
          format: 'grouped',
        },
      ]);

      const result = service.mask('银行卡号是6222021234567890123');
      // Should mask and preserve last 4 digits
      expect(result).toContain('0123');
    });

    it('should mask email correctly', () => {
      const service = new PiiMaskService([
        {
          name: '邮箱',
          pattern: /\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
          maskChar: '****',
          preserveStart: 2,
          preserveEnd: 3,
          format: 'simple',
        },
      ]);

      const result = service.mask('邮箱是john.doe@example.com');
      // Email masking should preserve parts but mask middle
      expect(result).toContain('****');
      expect(result).not.toContain('john.doe');
    });

    it('should mask multiple PII types in one string', () => {
      const result = maskPii('手机13812345678，身份证110101199001011234');
      expect(result).toContain('138****5678');
      expect(result).toContain('1****1234');
    });
  });

  describe('maskObject', () => {
    it('should mask all string values in object', () => {
      const input = {
        name: '张三',
        phone: '13812345678',
        email: 'zhangsan@example.com',
      };

      const result = maskPiiInObject(input) as Record<string, string>;

      expect(result.name).toBe('张三'); // Not PII
      expect(result.phone).toBe('138****5678');
      expect(result.email).toContain('****');
    });

    it('should handle arrays', () => {
      const input = {
        phones: ['13812345678', '13987654321'],
      };

      const result = maskPiiInObject(input) as { phones: string[] };

      expect(result.phones[0]).toBe('138****5678');
      expect(result.phones[1]).toBe('139****4321');
    });

    it('should return non-objects unchanged', () => {
      expect(maskPiiInObject(123)).toBe(123);
      expect(maskPiiInObject(true)).toBe(true);
      expect(maskPiiInObject(null)).toBeNull();
    });
  });

  describe('built-in patterns', () => {
    it('should have all required patterns defined', () => {
      expect(builtInPiiPatterns.length).toBeGreaterThanOrEqual(4);

      const patternNames = builtInPiiPatterns.map(p => p.name);
      expect(patternNames).toContain('手机号');
      expect(patternNames).toContain('身份证');
      expect(patternNames).toContain('银行卡');
      expect(patternNames).toContain('邮箱');
    });
  });

  describe('maskPii convenience function', () => {
    it('should mask phone using default patterns', () => {
      const result = maskPii('我的手机是13812345678');
      expect(result).toBe('我的手机是138****5678');
    });

    it('should mask bank card using default patterns', () => {
      const result = maskPii('卡号6222021234567890123');
      expect(result).toContain('****');
    });
  });
});

describe('RegexPattern', () => {
  it('should mask correctly with simple format', () => {
    // Pattern matches 9 digits total: 3 preserved + 2 masked + 4 preserved
    const pattern = new RegexPattern({
      name: '测试',
      pattern: /\b(\d{3})\d{2}(\d{4})\b/g,
      maskChar: '*',
      preserveStart: 3,
      preserveEnd: 4,
      format: 'simple',
    });

    const result = pattern.mask('123456789');
    // Preserves 3 from start (123) and 4 from end (6789), masks middle
    expect(result).toBe('123*6789');
  });

  it('should mask correctly with grouped format', () => {
    const pattern = new RegexPattern({
      name: '测试',
      pattern: /\b(\d{4})\d+(\d{4})\b/g,
      maskChar: '****',
      preserveStart: 0,
      preserveEnd: 4,
      format: 'grouped',
    });

    const result = pattern.mask('1234567890123');
    // Grouped format: preserves end characters and prepends mask
    expect(result).toContain('0123');
  });
});
