import type { Query, Schema } from 'mongoose';

const GUARDED_OPS = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'findOneAndDelete',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
  'countDocuments',
] as const;

/**
 * Enforces mandatory multi-tenant isolation on every query for tenant-scoped collections.
 * Any accidental query missing `companyId` immediately throws unless `_allowUnscoped` is explicitly set.
 */
export function tenantIsolationPlugin(schema: Schema): void {
  for (const op of GUARDED_OPS) {
    schema.pre(op, function (this: Query<unknown, unknown>) {
      const options = this.getOptions() as { _allowUnscoped?: boolean };
      if (options._allowUnscoped) {
        return;
      }
      const filter = this.getFilter();
      if (!filter || filter.companyId === undefined || filter.companyId === null) {
        throw new Error(
          `[TenantIsolationError] Refused unscoped "${op}" query on tenant collection without companyId.`,
        );
      }
    });
  }
}
