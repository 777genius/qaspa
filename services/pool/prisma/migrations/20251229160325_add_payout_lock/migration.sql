-- CreateTable
CREATE TABLE "blocks" (
    "id" SERIAL NOT NULL,
    "block_hash" VARCHAR(255) NOT NULL,
    "daa_score" BIGINT NOT NULL,
    "blue_score" BIGINT,
    "miner_id" VARCHAR(255) NOT NULL,
    "worker_name" VARCHAR(255),
    "reward_amount" BIGINT NOT NULL,
    "fee_amount" BIGINT NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "confirmation_count" INTEGER NOT NULL DEFAULT 0,
    "maturity_daa_score" BIGINT,
    "found_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(6),
    "rewards_distributed" BOOLEAN DEFAULT false,
    "rewards_distributed_at" TIMESTAMPTZ(6),
    "error_message" TEXT,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "miners_balance" (
    "id" SERIAL NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "worker_name" VARCHAR(255),
    "balance" BIGINT NOT NULL DEFAULT 0,
    "total_paid" BIGINT NOT NULL DEFAULT 0,
    "total_earned" BIGINT NOT NULL DEFAULT 0,
    "is_stealth" BOOLEAN NOT NULL DEFAULT false,
    "stealth_scan_pubkey" BYTEA,
    "stealth_spend_pubkey" BYTEA,
    "payout_address" VARCHAR(255),
    "first_seen_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_share_at" TIMESTAMP(6),
    "last_reward_at" TIMESTAMPTZ(6),
    "payout_locked" BOOLEAN NOT NULL DEFAULT false,
    "payout_locked_at" TIMESTAMPTZ(6),

    CONSTRAINT "miners_balance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shares" (
    "id" BIGSERIAL NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "worker_name" VARCHAR(255),
    "job_id" VARCHAR(64) NOT NULL,
    "nonce" VARCHAR(32) NOT NULL,
    "difficulty" DOUBLE PRECISION NOT NULL,
    "share_diff" DOUBLE PRECISION NOT NULL,
    "is_valid" BOOLEAN NOT NULL DEFAULT true,
    "is_block" BOOLEAN NOT NULL DEFAULT false,
    "block_hash" VARCHAR(255),
    "block_daa_score" BIGINT,
    "block_reward" BIGINT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reward_distributions" (
    "id" BIGSERIAL NOT NULL,
    "block_hash" VARCHAR(255) NOT NULL,
    "block_id" INTEGER,
    "strategy_name" VARCHAR(50) NOT NULL,
    "block_reward" BIGINT NOT NULL,
    "pool_fee_amount" BIGINT NOT NULL,
    "total_distributed" BIGINT NOT NULL,
    "dust_amount" BIGINT NOT NULL DEFAULT 0,
    "miner_count" INTEGER NOT NULL,
    "share_count" INTEGER,
    "window_difficulty" BIGINT,
    "calculation_time_ms" DOUBLE PRECISION,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reward_distributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "miner_rewards" (
    "id" BIGSERIAL NOT NULL,
    "distribution_id" BIGINT NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "amount" BIGINT NOT NULL,
    "share_count" INTEGER,
    "share_difficulty" BIGINT,
    "share_percentage" DECIMAL(8,4),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "miner_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regular_payouts" (
    "id" SERIAL NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "worker_name" VARCHAR(255),
    "address" VARCHAR(255) NOT NULL,
    "amount" BIGINT NOT NULL,
    "transaction_id" VARCHAR(255),
    "output_index" INTEGER,
    "block_hash" VARCHAR(255),
    "block_daa_score" BIGINT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "error_message" TEXT,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "regular_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stealth_payouts" (
    "id" SERIAL NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "worker_name" VARCHAR(255),
    "amount" BIGINT NOT NULL,
    "ephemeral_pubkey" BYTEA NOT NULL,
    "view_tag" SMALLINT NOT NULL,
    "destination_pubkey" BYTEA NOT NULL,
    "transaction_id" VARCHAR(255),
    "output_index" INTEGER,
    "block_hash" VARCHAR(255),
    "block_daa_score" BIGINT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "error_message" TEXT,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stealth_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pool_stats" (
    "id" SERIAL NOT NULL,
    "network_id" VARCHAR(50) NOT NULL,
    "network_hashrate" DOUBLE PRECISION,
    "network_difficulty" DOUBLE PRECISION,
    "pool_hashrate" DOUBLE PRECISION NOT NULL,
    "connected_miners" INTEGER NOT NULL,
    "active_workers" INTEGER NOT NULL,
    "shares_accepted" INTEGER NOT NULL DEFAULT 0,
    "shares_rejected" INTEGER NOT NULL DEFAULT 0,
    "blocks_found" INTEGER NOT NULL DEFAULT 0,
    "blocks_confirmed" INTEGER NOT NULL DEFAULT 0,
    "total_paid" BIGINT NOT NULL DEFAULT 0,
    "recorded_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pool_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hashrate_history" (
    "id" BIGSERIAL NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "hashrate" DOUBLE PRECISION NOT NULL,
    "reported_hashrate" DOUBLE PRECISION,
    "active_workers" INTEGER NOT NULL DEFAULT 1,
    "shares_count" INTEGER NOT NULL DEFAULT 0,
    "recorded_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "period_minutes" INTEGER NOT NULL DEFAULT 5,

    CONSTRAINT "hashrate_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worker_stats" (
    "id" SERIAL NOT NULL,
    "miner_id" VARCHAR(255) NOT NULL,
    "worker_name" VARCHAR(255) NOT NULL,
    "hashrate" DOUBLE PRECISION NOT NULL,
    "reported_hashrate" DOUBLE PRECISION,
    "shares_accepted" INTEGER NOT NULL DEFAULT 0,
    "shares_rejected" INTEGER NOT NULL DEFAULT 0,
    "current_difficulty" DOUBLE PRECISION NOT NULL,
    "is_online" BOOLEAN NOT NULL DEFAULT true,
    "last_share_at" TIMESTAMP(6),
    "recorded_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schema_migrations" (
    "id" SERIAL NOT NULL,
    "version" VARCHAR(50) NOT NULL,
    "applied_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schema_migrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "blocks_block_hash_key" ON "blocks"("block_hash");

-- CreateIndex
CREATE INDEX "idx_blocks_daa" ON "blocks"("daa_score");

-- CreateIndex
CREATE INDEX "idx_blocks_miner" ON "blocks"("miner_id");

-- CreateIndex
CREATE INDEX "idx_blocks_miner_found" ON "blocks"("miner_id", "found_at" DESC);

-- CreateIndex
CREATE INDEX "idx_blocks_status" ON "blocks"("status");

-- CreateIndex
CREATE UNIQUE INDEX "miners_balance_miner_id_key" ON "miners_balance"("miner_id");

-- CreateIndex
CREATE INDEX "idx_miners_balance_last_share" ON "miners_balance"("last_share_at");

-- CreateIndex
CREATE INDEX "idx_shares_created" ON "shares"("created_at");

-- CreateIndex
CREATE INDEX "idx_shares_miner" ON "shares"("miner_id");

-- CreateIndex
CREATE UNIQUE INDEX "reward_distributions_block_hash_key" ON "reward_distributions"("block_hash");

-- CreateIndex
CREATE INDEX "idx_reward_distributions_created" ON "reward_distributions"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_reward_distributions_strategy" ON "reward_distributions"("strategy_name");

-- CreateIndex
CREATE INDEX "idx_miner_rewards_distribution" ON "miner_rewards"("distribution_id");

-- CreateIndex
CREATE INDEX "idx_miner_rewards_miner" ON "miner_rewards"("miner_id");

-- CreateIndex
CREATE INDEX "idx_miner_rewards_miner_created" ON "miner_rewards"("miner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_regular_payouts_address" ON "regular_payouts"("address");

-- CreateIndex
CREATE INDEX "idx_regular_payouts_miner" ON "regular_payouts"("miner_id");

-- CreateIndex
CREATE INDEX "idx_regular_payouts_miner_created" ON "regular_payouts"("miner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_regular_payouts_status" ON "regular_payouts"("status");

-- CreateIndex
CREATE INDEX "idx_stealth_payouts_created" ON "stealth_payouts"("created_at");

-- CreateIndex
CREATE INDEX "idx_stealth_payouts_miner" ON "stealth_payouts"("miner_id");

-- CreateIndex
CREATE INDEX "idx_stealth_payouts_miner_created" ON "stealth_payouts"("miner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_stealth_payouts_status" ON "stealth_payouts"("status");

-- CreateIndex
CREATE INDEX "idx_pool_stats_recorded" ON "pool_stats"("recorded_at");

-- CreateIndex
CREATE INDEX "idx_hashrate_history_lookup" ON "hashrate_history"("miner_id", "recorded_at", "period_minutes");

-- CreateIndex
CREATE INDEX "idx_hashrate_history_miner" ON "hashrate_history"("miner_id");

-- CreateIndex
CREATE INDEX "idx_hashrate_history_miner_time" ON "hashrate_history"("miner_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "idx_hashrate_history_recorded" ON "hashrate_history"("recorded_at");

-- CreateIndex
CREATE INDEX "idx_worker_stats_miner" ON "worker_stats"("miner_id");

-- CreateIndex
CREATE INDEX "idx_worker_stats_recorded" ON "worker_stats"("recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "worker_stats_miner_id_worker_name_recorded_at_key" ON "worker_stats"("miner_id", "worker_name", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "schema_migrations_version_key" ON "schema_migrations"("version");

-- AddForeignKey
ALTER TABLE "reward_distributions" ADD CONSTRAINT "reward_distributions_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "blocks"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "miner_rewards" ADD CONSTRAINT "miner_rewards_distribution_id_fkey" FOREIGN KEY ("distribution_id") REFERENCES "reward_distributions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
