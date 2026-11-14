-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('TECHNICIAN', 'PLANNER', 'REVIEWER', 'MANAGER');

-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CLOSED');

-- CreateEnum
CREATE TYPE "WorkOrderPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "RcaStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "RcaMethod" AS ENUM ('FIVE_WHYS', 'FISHBONE', 'FAULT_TREE');

-- CreateEnum
CREATE TYPE "FishboneCategory" AS ENUM ('MAN', 'MACHINE', 'METHOD', 'MATERIAL', 'MEASUREMENT', 'ENVIRONMENT');

-- CreateEnum
CREATE TYPE "FailureCodeType" AS ENUM ('MODE', 'MECHANISM', 'CAUSE');

-- CreateEnum
CREATE TYPE "FaultTreeNodeType" AS ENUM ('TOP_EVENT', 'INTERMEDIATE', 'BASIC');

-- CreateEnum
CREATE TYPE "FaultTreeGate" AS ENUM ('AND', 'OR');

-- CreateEnum
CREATE TYPE "ActionType" AS ENUM ('CORRECTIVE', 'PREVENTIVE');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('APPROVED', 'CHANGES_REQUESTED');

-- CreateEnum
CREATE TYPE "AiFeature" AS ENUM ('PROBLEM_STATEMENT', 'METHOD_RECOMMENDATION', 'NEXT_WHY', 'FISHBONE_CAUSES', 'FAULT_TREE_EVENTS', 'FAILURE_CODES', 'ACTIONS', 'SIMILAR_CASES', 'QUALITY_CHECK', 'MANAGER_SUMMARY');

-- CreateEnum
CREATE TYPE "AiOutcome" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Location" (
    "id" UUID NOT NULL,
    "site" TEXT NOT NULL,
    "building" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetClass" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AssetClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" UUID NOT NULL,
    "tag" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "assetClassId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "installedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FailureCode" (
    "id" UUID NOT NULL,
    "type" "FailureCodeType" NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FailureCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assetId" UUID NOT NULL,
    "priority" "WorkOrderPriority" NOT NULL,
    "status" "WorkOrderStatus" NOT NULL,
    "technicianId" UUID,
    "technicianNotes" TEXT,
    "reportedAt" TIMESTAMPTZ(6) NOT NULL,
    "startedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "downtimeMinutes" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rca" (
    "id" UUID NOT NULL,
    "sequence" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "workOrderId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "method" "RcaMethod" NOT NULL DEFAULT 'FIVE_WHYS',
    "status" "RcaStatus" NOT NULL DEFAULT 'DRAFT',
    "problemWhat" TEXT,
    "problemWhere" TEXT,
    "occurredAt" TIMESTAMPTZ(6),
    "impact" TEXT,
    "peopleAffected" INTEGER,
    "downtimeMinutes" INTEGER,
    "problemStatement" TEXT,
    "rootCause" TEXT,
    "rootCauseCategory" "FishboneCategory",
    "failureModeId" UUID,
    "failureMechanismId" UUID,
    "failureCauseId" UUID,
    "verificationCriteria" TEXT,
    "verifyBy" TIMESTAMPTZ(6),
    "verifiedAt" TIMESTAMPTZ(6),
    "verificationResult" TEXT,
    "managerSummary" TEXT,
    "submittedAt" TIMESTAMPTZ(6),
    "approvedAt" TIMESTAMPTZ(6),
    "closedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "searchVector" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('english'::regconfig, coalesce("title", '')), 'A') ||
        setweight(to_tsvector('english'::regconfig, coalesce("rootCause", '')), 'A') ||
        setweight(to_tsvector('english'::regconfig, coalesce("problemStatement", '')), 'B') ||
        setweight(to_tsvector('english'::regconfig, coalesce("problemWhat", '') || ' ' || coalesce("impact", '')), 'C')
    ) STORED,

    CONSTRAINT "Rca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimelineEvent" (
    "id" UUID NOT NULL,
    "rcaId" UUID NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "description" TEXT NOT NULL,
    "source" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TimelineEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhyStep" (
    "id" UUID NOT NULL,
    "rcaId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "evidence" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "WhyStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FishboneCause" (
    "id" UUID NOT NULL,
    "rcaId" UUID NOT NULL,
    "category" "FishboneCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "evidence" TEXT,
    "isRootCause" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FishboneCause_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaultTreeNode" (
    "id" UUID NOT NULL,
    "rcaId" UUID NOT NULL,
    "parentId" UUID,
    "type" "FaultTreeNodeType" NOT NULL,
    "gate" "FaultTreeGate",
    "label" TEXT NOT NULL,
    "evidence" TEXT,
    "isRootCause" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FaultTreeNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CapaAction" (
    "id" UUID NOT NULL,
    "rcaId" UUID NOT NULL,
    "type" "ActionType" NOT NULL,
    "description" TEXT NOT NULL,
    "successCriterion" TEXT,
    "ownerId" UUID NOT NULL,
    "dueDate" TIMESTAMPTZ(6) NOT NULL,
    "status" "ActionStatus" NOT NULL DEFAULT 'OPEN',
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CapaAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RcaReview" (
    "id" UUID NOT NULL,
    "rcaId" UUID NOT NULL,
    "reviewerId" UUID NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "comments" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RcaReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiInteraction" (
    "id" UUID NOT NULL,
    "rcaId" UUID,
    "feature" "AiFeature" NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "request" JSONB NOT NULL,
    "response" JSONB,
    "errorMessage" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "cacheReadTokens" INTEGER,
    "cacheCreationTokens" INTEGER,
    "latencyMs" INTEGER,
    "outcome" "AiOutcome" NOT NULL DEFAULT 'PENDING',
    "wasEdited" BOOLEAN,
    "decidedById" UUID,
    "decidedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "AiInteraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AssetClassToFailureCode" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_AssetClassToFailureCode_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Location_site_building_area_key" ON "Location"("site", "building", "area");

-- CreateIndex
CREATE UNIQUE INDEX "AssetClass_code_key" ON "AssetClass"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_tag_key" ON "Asset"("tag");

-- CreateIndex
CREATE INDEX "Asset_assetClassId_idx" ON "Asset"("assetClassId");

-- CreateIndex
CREATE INDEX "Asset_locationId_idx" ON "Asset"("locationId");

-- CreateIndex
CREATE UNIQUE INDEX "FailureCode_type_code_key" ON "FailureCode"("type", "code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_number_key" ON "WorkOrder"("number");

-- CreateIndex
CREATE INDEX "WorkOrder_assetId_idx" ON "WorkOrder"("assetId");

-- CreateIndex
CREATE INDEX "WorkOrder_status_idx" ON "WorkOrder"("status");

-- CreateIndex
CREATE INDEX "WorkOrder_reportedAt_idx" ON "WorkOrder"("reportedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Rca_sequence_key" ON "Rca"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Rca_workOrderId_key" ON "Rca"("workOrderId");

-- CreateIndex
CREATE INDEX "Rca_status_idx" ON "Rca"("status");

-- CreateIndex
CREATE INDEX "Rca_ownerId_idx" ON "Rca"("ownerId");

-- CreateIndex
CREATE INDEX "Rca_searchVector_idx" ON "Rca" USING GIN ("searchVector");

-- CreateIndex
CREATE INDEX "TimelineEvent_rcaId_occurredAt_idx" ON "TimelineEvent"("rcaId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhyStep_rcaId_position_key" ON "WhyStep"("rcaId", "position");

-- CreateIndex
CREATE INDEX "FishboneCause_rcaId_category_idx" ON "FishboneCause"("rcaId", "category");

-- CreateIndex
CREATE INDEX "FaultTreeNode_rcaId_idx" ON "FaultTreeNode"("rcaId");

-- CreateIndex
CREATE INDEX "FaultTreeNode_parentId_idx" ON "FaultTreeNode"("parentId");

-- CreateIndex
CREATE INDEX "CapaAction_rcaId_idx" ON "CapaAction"("rcaId");

-- CreateIndex
CREATE INDEX "CapaAction_status_dueDate_idx" ON "CapaAction"("status", "dueDate");

-- CreateIndex
CREATE INDEX "RcaReview_rcaId_idx" ON "RcaReview"("rcaId");

-- CreateIndex
CREATE INDEX "AiInteraction_rcaId_createdAt_idx" ON "AiInteraction"("rcaId", "createdAt");

-- CreateIndex
CREATE INDEX "AiInteraction_feature_outcome_idx" ON "AiInteraction"("feature", "outcome");

-- CreateIndex
CREATE INDEX "_AssetClassToFailureCode_B_index" ON "_AssetClassToFailureCode"("B");

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_assetClassId_fkey" FOREIGN KEY ("assetClassId") REFERENCES "AssetClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rca" ADD CONSTRAINT "Rca_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rca" ADD CONSTRAINT "Rca_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rca" ADD CONSTRAINT "Rca_failureModeId_fkey" FOREIGN KEY ("failureModeId") REFERENCES "FailureCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rca" ADD CONSTRAINT "Rca_failureMechanismId_fkey" FOREIGN KEY ("failureMechanismId") REFERENCES "FailureCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rca" ADD CONSTRAINT "Rca_failureCauseId_fkey" FOREIGN KEY ("failureCauseId") REFERENCES "FailureCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimelineEvent" ADD CONSTRAINT "TimelineEvent_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhyStep" ADD CONSTRAINT "WhyStep_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FishboneCause" ADD CONSTRAINT "FishboneCause_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaultTreeNode" ADD CONSTRAINT "FaultTreeNode_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaultTreeNode" ADD CONSTRAINT "FaultTreeNode_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "FaultTreeNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapaAction" ADD CONSTRAINT "CapaAction_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapaAction" ADD CONSTRAINT "CapaAction_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RcaReview" ADD CONSTRAINT "RcaReview_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RcaReview" ADD CONSTRAINT "RcaReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiInteraction" ADD CONSTRAINT "AiInteraction_rcaId_fkey" FOREIGN KEY ("rcaId") REFERENCES "Rca"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiInteraction" ADD CONSTRAINT "AiInteraction_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AssetClassToFailureCode" ADD CONSTRAINT "_AssetClassToFailureCode_A_fkey" FOREIGN KEY ("A") REFERENCES "AssetClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AssetClassToFailureCode" ADD CONSTRAINT "_AssetClassToFailureCode_B_fkey" FOREIGN KEY ("B") REFERENCES "FailureCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
