-- PostgreSQL cannot use a new enum value in the transaction that adds it, so
-- it gets a migration of its own.
ALTER TYPE "ContractStatus" ADD VALUE 'scheduled';
