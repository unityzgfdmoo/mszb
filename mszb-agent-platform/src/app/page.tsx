import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { StreamingChat } from './components/StreamingChat';
import Link from 'next/link';

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <div className="text-center max-w-md p-8">
          <h1 className="text-3xl font-bold mb-4">智能办公助手 Agent 平台</h1>
          <p className="text-gray-600 mb-8">
            基于 MCP 协议的多 Agent 协作办公平台，支持日程管理、数据查询、文档生成等功能。
          </p>
          <div className="space-y-4">
            <Link
              href="/api/auth/signin"
              className="block w-full px-6 py-3 bg-blue-500 text-white text-center rounded-lg hover:bg-blue-600 transition"
            >
              登录 / 演示
            </Link>
            <p className="text-sm text-gray-400">
              使用演示账号登录，体验完整功能
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <StreamingChat />;
}
