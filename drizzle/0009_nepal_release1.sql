CREATE TABLE "fee_concessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer DEFAULT 1 NOT NULL,
	"student_id" integer,
	"fee_category_id" integer,
	"fee_structure_id" integer,
	"academic_year_id" integer,
	"title" text NOT NULL,
	"reason" text NOT NULL,
	"notes" text,
	"discount_type" varchar(10) NOT NULL,
	"discount_value" integer NOT NULL,
	"max_discount_paisa" integer,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"status" varchar(12) DEFAULT 'pending' NOT NULL,
	"requested_by_id" integer,
	"approved_by_id" integer,
	"approved_at" timestamp with time zone,
	"cancelled_by_id" integer,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_concessions_type_check" CHECK ("fee_concessions"."discount_type" in ('fixed', 'percent')),
	CONSTRAINT "fee_concessions_value_check" CHECK ("fee_concessions"."discount_value" > 0 and ("fee_concessions"."discount_type" <> 'percent' or "fee_concessions"."discount_value" <= 10000)),
	CONSTRAINT "fee_concessions_cap_check" CHECK ("fee_concessions"."max_discount_paisa" is null or "fee_concessions"."max_discount_paisa" > 0),
	CONSTRAINT "fee_concessions_scope_check" CHECK ("fee_concessions"."student_id" is not null or "fee_concessions"."fee_category_id" is not null),
	CONSTRAINT "fee_concessions_effective_check" CHECK ("fee_concessions"."effective_to" is null or "fee_concessions"."effective_from" <= "fee_concessions"."effective_to"),
	CONSTRAINT "fee_concessions_status_check" CHECK ("fee_concessions"."status" in ('pending', 'approved', 'rejected', 'cancelled', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "fee_invoice_concessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer DEFAULT 1 NOT NULL,
	"invoice_id" integer NOT NULL,
	"fee_concession_id" integer,
	"title" text NOT NULL,
	"discount_type" varchar(10) NOT NULL,
	"discount_value" integer NOT NULL,
	"amount_paisa" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_entitlements" (
	"id" serial PRIMARY KEY NOT NULL,
	"plan_id" integer NOT NULL,
	"feature_key" varchar(60) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"limit_value" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic_years" ADD COLUMN "start_ad" date;--> statement-breakpoint
ALTER TABLE "academic_years" ADD COLUMN "end_ad" date;--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD COLUMN "grace_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD COLUMN "enforcement_exempt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD COLUMN "exempt_reason" text;--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD COLUMN "exempt_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD COLUMN "updated_by_id" integer;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_fee_category_id_fee_categories_id_fk" FOREIGN KEY ("fee_category_id") REFERENCES "public"."fee_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_fee_structure_id_fee_structures_id_fk" FOREIGN KEY ("fee_structure_id") REFERENCES "public"."fee_structures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_cancelled_by_id_users_id_fk" FOREIGN KEY ("cancelled_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_invoice_concessions" ADD CONSTRAINT "fee_invoice_concessions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_invoice_concessions" ADD CONSTRAINT "fee_invoice_concessions_invoice_id_fee_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fee_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_invoice_concessions" ADD CONSTRAINT "fee_invoice_concessions_fee_concession_id_fee_concessions_id_fk" FOREIGN KEY ("fee_concession_id") REFERENCES "public"."fee_concessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_entitlements" ADD CONSTRAINT "plan_entitlements_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_fee_concessions_school_status" ON "fee_concessions" USING btree ("school_id","status","effective_from","effective_to");--> statement-breakpoint
CREATE INDEX "idx_fee_concessions_student" ON "fee_concessions" USING btree ("school_id","student_id");--> statement-breakpoint
CREATE INDEX "idx_fee_concessions_category" ON "fee_concessions" USING btree ("school_id","fee_category_id");--> statement-breakpoint
CREATE INDEX "idx_fee_concessions_structure" ON "fee_concessions" USING btree ("school_id","fee_structure_id");--> statement-breakpoint
CREATE INDEX "idx_fee_invoice_concessions_invoice" ON "fee_invoice_concessions" USING btree ("school_id","invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_plan_entitlement" ON "plan_entitlements" USING btree ("plan_id","feature_key");--> statement-breakpoint
CREATE INDEX "idx_plan_entitlements_plan" ON "plan_entitlements" USING btree ("plan_id");--> statement-breakpoint
ALTER TABLE "school_subscriptions" ADD CONSTRAINT "school_subscriptions_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_ad_range_check" CHECK ("academic_years"."start_ad" is null or "academic_years"."end_ad" is null or "academic_years"."start_ad" <= "academic_years"."end_ad");