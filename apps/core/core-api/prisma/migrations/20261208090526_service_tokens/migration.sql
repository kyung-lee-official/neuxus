-- CreateTable
CREATE TABLE "app_service_tokens" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_service_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_service_tokens_name_key" ON "app_service_tokens"("name");

-- CreateIndex
CREATE UNIQUE INDEX "app_service_tokens_token_key" ON "app_service_tokens"("token");
