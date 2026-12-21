ALTER TABLE "fee_invoices" ADD COLUMN "voided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fee_invoices" ADD COLUMN "voided_by_id" integer;--> statement-breakpoint
ALTER TABLE "fee_invoices" ADD COLUMN "void_reason" text;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD COLUMN "status" varchar(15) DEFAULT 'completed' NOT NULL;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD COLUMN "reversed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD COLUMN "reversed_by_id" integer;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD COLUMN "reversal_reason" text;--> statement-breakpoint
ALTER TABLE "fee_invoices" ADD CONSTRAINT "fee_invoices_voided_by_id_users_id_fk" FOREIGN KEY ("voided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_reversed_by_id_users_id_fk" FOREIGN KEY ("reversed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_created_global" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_fee_invoice_status" ON "fee_invoices" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "idx_fee_payment_status" ON "fee_payments" USING btree ("school_id","invoice_id","status");