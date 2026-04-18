import { getKafkaProducer, TOPICS } from '@/lib/kafka';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';
import { HitlException } from '@/server/common/exceptions';
import type { RiskLevel, HitlStatus } from '@/types/api';
import type { TaskExecutionContext } from '@/types/agent';

// 风险等级阈值
const RISK_LEVEL_THRESHOLDS: Record<RiskLevel, number> = {
  L1: 1,
  L2: 2,
  L3: 3,
  L4: 4,
};

// HITL 审批过期时间 (分钟)
const HITL_EXPIRE_MINUTES = 30;

export interface HitlApprovalRequest {
  executionLogId: string;
  taskContext: TaskExecutionContext;
  riskLevel: RiskLevel;
  reason: string;
}

export interface HitlApprovalResult {
  approved: boolean;
  comment?: string;
  operatorId?: string;
}

export class HitlService {
  private log = logger.child({ module: 'HitlService' });

  needsApproval(riskLevel: RiskLevel): boolean {
    return RISK_LEVEL_THRESHOLDS[riskLevel] >= RISK_LEVEL_THRESHOLDS.L3;
  }

  getApprovalLevel(riskLevel: RiskLevel): number {
    return RISK_LEVEL_THRESHOLDS[riskLevel];
  }

  async createApprovalRequest(request: HitlApprovalRequest): Promise<string> {
    const { executionLogId, taskContext, riskLevel, reason } = request;

    const expiresAt = new Date(Date.now() + HITL_EXPIRE_MINUTES * 60 * 1000);

    const approval = await prisma.hitl_approval.create({
      data: {
        execution_log_id: executionLogId,
        risk_level: riskLevel,
        action: 'pending',
        expires_at: expiresAt,
      },
    });

    await prisma.agent_execution_log.update({
      where: { id: executionLogId },
      data: { hitl_status: 'pending' },
    });

    try {
      const producer = await getKafkaProducer();
      await producer.send({
        topic: TOPICS.HITL_APPROVAL,
        messages: [
          {
            key: executionLogId,
            value: JSON.stringify({
              approvalId: approval.id,
              executionLogId,
              taskContext,
              riskLevel,
              reason,
              expiresAt: expiresAt.toISOString(),
              platform: taskContext.sessionId,
            }),
          },
        ],
      });
    } catch (error) {
      this.log.error({ error, executionLogId }, 'Failed to send HITL notification');
    }

    this.log.info({
      executionLogId,
      approvalId: approval.id,
      riskLevel,
    }, 'HITL approval request created');

    return approval.id;
  }

  async processApproval(
    approvalId: string,
    result: HitlApprovalResult
  ): Promise<void> {
    const approval = await prisma.hitl_approval.findUnique({
      where: { id: approvalId },
    });

    if (!approval) {
      throw new Error(`Approval ${approvalId} not found`);
    }

    if (approval.action !== 'pending') {
      throw new Error(`Approval ${approvalId} already processed`);
    }

    if (new Date() > approval.expires_at) {
      throw new Error(`Approval ${approvalId} expired`);
    }

    await prisma.hitl_approval.update({
      where: { id: approvalId },
      data: {
        action: result.approved ? 'approve' : 'reject',
        operator_id: result.operatorId,
        comment: result.comment,
      },
    });

    await prisma.agent_execution_log.update({
      where: { id: approval.execution_log_id },
      data: {
        hitl_status: result.approved ? 'approved' : 'rejected',
      },
    });

    this.log.info({
      approvalId,
      executionLogId: approval.execution_log_id,
      approved: result.approved,
      operatorId: result.operatorId,
    }, 'HITL approval processed');
  }

  async checkApproval(executionLogId: string): Promise<HitlStatus> {
    const log = await prisma.agent_execution_log.findUnique({
      where: { id: executionLogId },
    });

    if (!log) {
      throw new Error(`Execution log ${executionLogId} not found`);
    }

    return (log.hitl_status as HitlStatus) ?? 'pending';
  }

  async waitForApproval(
    executionLogId: string,
    timeoutMs: number = HITL_EXPIRE_MINUTES * 60 * 1000
  ): Promise<HitlStatus> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const status = await this.checkApproval(executionLogId);

      if (status !== 'pending') {
        return status;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    throw new HitlException('Approval timeout', 'pending');
  }

  async cleanupExpiredApprovals(): Promise<number> {
    const result = await prisma.hitl_approval.updateMany({
      where: {
        action: 'pending',
        expires_at: { lt: new Date() },
      },
      data: {
        action: 'expired',
      },
    });

    if (result.count > 0) {
      this.log.info({ count: result.count }, 'Cleaned up expired approvals');
    }

    return result.count;
  }
}

export const hitlService = new HitlService();
