/*
  Warnings:

  - You are about to drop the `app_admins` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "AppMemberRole" AS ENUM ('admin', 'moderator');

-- DropTable
DROP TABLE "app_admins";

-- CreateTable
CREATE TABLE "app_members" (
    "account_user_id" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "role" "AppMemberRole" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_members_pkey" PRIMARY KEY ("account_user_id")
);

-- CreateIndex
CREATE INDEX "app_members_role_idx" ON "app_members"("role");
