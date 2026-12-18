ALTER TABLE "invoices" ADD COLUMN "proforma_number" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "proforma_date" date;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "public_token" text;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "cash_accounting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_public_token_unique" UNIQUE("public_token");