import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'mszb-agent-platform',
  brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  logLevel: logLevel.WARN,
  retry: {
    initialRetryTime: 100,
    retries: 8,
  },
});

let producer: Producer | null = null;
let consumer: Consumer | null = null;

export async function getKafkaProducer(): Promise<Producer> {
  if (!producer) {
    producer = kafka.producer({
      allowAutoTopicCreation: true,
      transactionTimeout: 30000,
    });
    await producer.connect();
  }
  return producer;
}

export async function getKafkaConsumer(groupId: string): Promise<Consumer> {
  if (!consumer) {
    consumer = kafka.consumer({ groupId });
    await consumer.connect();
  }
  return consumer;
}

export async function disconnectKafka(): Promise<void> {
  if (producer) {
    await producer.disconnect();
    producer = null;
  }
  if (consumer) {
    await consumer.disconnect();
    consumer = null;
  }
}

// Kafka Topic 定义
export const TOPICS = {
  AGENT_TASK: 'agent.tasks',
  AGENT_RESULT: 'agent.results',
  HITL_APPROVAL: 'hitl.approvals',
  AUDIT_LOG: 'audit.logs',
  SANDBOX_EXECUTE: 'sandbox.execute',
} as const;

export default kafka;
