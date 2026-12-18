-- AlterTable
ALTER TABLE "agent_runs" ADD COLUMN     "attachments" JSONB;

-- AlterTable
ALTER TABLE "app_messages" ADD COLUMN     "attachments" JSONB;
