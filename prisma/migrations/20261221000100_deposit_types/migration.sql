-- New enum values commit on their own: PostgreSQL cannot use a value in the
-- transaction that adds it, and the next migration refers to them.

ALTER TYPE "PaymentMethod" ADD VALUE 'security_deposit';
ALTER TYPE "LedgerEntryType" ADD VALUE 'deposit_forfeit';
ALTER TYPE "LedgerEntryType" ADD VALUE 'deposit_reversal';
